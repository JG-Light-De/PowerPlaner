// PowerPlaner – Oberfläche.
// Seiten (über die Adresse nach dem #, damit „Zurück“ im Browser funktioniert):
//   #/                    Projektliste
//   #/p/<projekt>         Projekt (Einstellungen und Einspeisungen)
//   #/p/<projekt>/n/<id>  ein Element im Stromnetz-Baum

import {
  PHASES, CONNECTORS, CHARACTERISTICS, NODE_TYPES,
  createProject, duplicateProject, getNode, childrenOf, ancestors, descendants,
  suppliedPhases, parentPhases, connectorPhaseCount, structureIssues, hasIssuesBelow,
  addNode, addOutlets, updateNode, removeNode, moveNode, nodeSummary, touch,
  templateFromDistro, addDistroFromTemplate, templateSummary,
  groupBlocks, groupWatts, groupDeviceCount, deviceWatts, ampsFor, formatWatts, formatAmps,
  addDevice, updateDevice, removeDevice, addCircuit, updateCircuit, removeCircuit, splitGroup, mergeGroup,
  computeLoads, effectiveBlockPhase, setBlockPhase, optNumber,
  autoDistribute, isBlockPinned, setBlockPinned, snapshotPhases, restorePhases,
  knownDevices, libraryDisplayName, createLibraryDevice, sortLibrary,
  createTemplate, templatePhases, addTemplateOutlets,
  outletPhase, POOL_ID, poolItems, isInPool, allOutlets, isOutletFree, plugInto, autoPlace, snapshotNodes, restoreNodes,
} from "./model.js?v=0.15.4";
import {
  listProjects, loadProject, saveProject, deleteProject, storageAvailable,
  listTemplates, saveTemplate, deleteTemplate, getTemplate, loadLibrary, saveLibrary,
  getLastBackup, setLastBackup, replaceTemplates,
} from "./storage.js?v=0.15.4";
import {
  buildProjectFile, buildLibraryFile, buildBackupFile, fileName, parseFile, mergeLibrary, mergeTemplates, asCopy,
} from "./transfer.js?v=0.15.4";
import { openDevicePicker, CATEGORIES, categoryOf } from "./picker.js?v=0.15.4";
import { h, clear, phaseBadges, formatDate } from "./dom.js?v=0.15.4";

const APP_VERSION = "0.15.4";
const root = document.getElementById("app");

let project = null;      // aktuell geöffnetes Projekt
let saveTimer = null;
let treeOpen = false;
let loads = new Map();   // berechnete Lasten pro Element (wird bei jedem Neuzeichnen aktualisiert)    // Handy: Baum-Übersicht eingeblendet

// ---------- Speichern ----------

function scheduleSave() {
  if (!project) return;
  touch(project);
  setSaveState("…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
}

function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!project) return;
  const ok = saveProject(project);
  setSaveState(ok ? "Gespeichert" : "Speichern fehlgeschlagen", !ok);
}

function setSaveState(text, isError = false) {
  const el = document.getElementById("save-state");
  if (!el) return;
  el.textContent = text;
  el.classList.toggle("error", isError);
}

window.addEventListener("beforeunload", () => { if (saveTimer) flushSave(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && saveTimer) flushSave();
});

// ---------- Navigation ----------

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "p" && parts[1]) {
    if (parts[2] === "schema") return { view: "schema", projectId: parts[1] };
    return { view: "project", projectId: parts[1], nodeId: parts[2] === "n" ? parts[3] : null };
  }
  if (parts[0] === "bib") {
    return { view: "library", tab: parts[1] === "verteiler" ? "distros" : "devices", templateId: parts[1] === "verteiler" ? parts[2] : null };
  }
  return { view: "list" };
}

let renderedHash = null;

// Wechselt die Seite und zeichnet sofort neu (nicht erst beim späteren hashchange-Ereignis),
// damit Eingaben direkt nach dem Antippen im richtigen Feld landen.
function go(hash) {
  if (location.hash !== hash) location.hash = hash;
  treeOpen = false;
  render();
}

const projectHash = (pid, nid) => nid ? `#/p/${pid}/n/${nid}` : `#/p/${pid}`;

window.addEventListener("hashchange", () => {
  if (location.hash === renderedHash) return;
  treeOpen = false;
  render();
});

function render() {
  const samePage = renderedHash === location.hash;
  renderedHash = location.hash;
  const route = parseRoute();
  if (saveTimer) flushSave();
  if (route.view === "schema") {
    if (!project || project.id !== route.projectId) project = loadProject(route.projectId);
    if (!project) { go("#/"); return; }
    renderSchema();
  } else if (route.view === "project") {
    if (!project || project.id !== route.projectId) project = loadProject(route.projectId);
    if (!project) { go("#/"); return; }
    const node = route.nodeId ? getNode(project, route.nodeId) : null;
    if (route.nodeId && !node) { go(projectHash(project.id)); return; }
    renderProject(node);
  } else if (route.view === "library") {
    project = null;
    if (route.templateId) renderTemplateEditor(route.templateId);
    else renderLibrary(route.tab);
  } else {
    project = null;
    renderList();
  }
  if (!samePage) window.scrollTo(0, 0);
}

// Kurze Rückmeldung unten am Bildschirm.
function toast(text, action) {
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const el = h("div", { class: "toast", role: "status" }, h("span", {}, text),
    action && h("button", { class: "toast-action", onclick: () => { el.remove(); action.run(); } }, action.label));
  document.body.append(el);
  const ms = action ? 8000 : 2200;
  setTimeout(() => el.classList.add("hide"), ms);
  setTimeout(() => el.remove(), ms + 600);
}

// ---------- Automatisch verteilen ----------

function distributeButton(extraClass = "") {
  return h("button", { class: `btn primary distribute ${extraClass}`, onclick: runAutoDistribute }, "⚡ Automatisch verteilen");
}

function runAutoDistribute() {
  if (poolItems(project).some(g => groupWatts(g) > 0)) { runAutoPlace(); return; }
  const snap = snapshotPhases(project);
  const owner = project;
  const res = autoDistribute(project);
  flushSave();
  render();
  if (!res.distributed) {
    toast(res.fixed ? "Alles ist festgepinnt oder hat nur eine mögliche Phase. Nichts zu verteilen." : "Noch nichts zu verteilen. Trag zuerst Geräte ein.");
    return;
  }
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const text = `${n(res.distributed, "Block", "Blöcke")} verteilt` + (res.changed ? `, ${res.changed} davon geändert` : ", nichts geändert")
    + (res.fixed === 1 ? ". 1 festgepinnter blieb, wo er ist." : res.fixed ? `. ${res.fixed} festgepinnte blieben, wo sie sind.` : ".");
  toast(text, { label: "Rückgängig", run: () => {
    // Nur im selben Projekt rückgängig machen (der Hinweis bleibt auch beim Seitenwechsel kurz stehen).
    if (project !== owner) { toast("Rückgängig geht nur im selben Projekt."); return; }
    restorePhases(project, snap); flushSave(); render(); toast("Verteilung rückgängig gemacht.");
  } });
}

// Erst die Geräte aus der Liste einstecken, dann alle Phasen ausgleichen. Ein Rückgängig für beides.
function runAutoPlace() {
  const snap = snapshotNodes(project);
  const owner = project;
  const res = autoPlace(project);
  const dist = autoDistribute(project);
  flushSave();
  render();
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  let text = res.placed.length
    ? `${n(res.placed.length, "Gerät bzw. Gruppe", "Geräte bzw. Gruppen")} eingesteckt`
    : "Nichts eingesteckt";
  if (res.split) text += ` (${n(res.split, "Gruppe", "Gruppen")} dafür in 3 Kreise geteilt)`;
  text += `, Phasen ausgeglichen.`;
  if (res.unplaced.length) text += ` ${n(res.unplaced.length, "passt", "passen")} nirgends: ${res.unplaced.map(g => g.name).join(", ")}.`;
  void dist;
  toast(text, { label: "Rückgängig", run: () => {
    if (project !== owner) { toast("Rückgängig geht nur im selben Projekt."); return; }
    restoreNodes(project, snap); flushSave(); render(); toast("Einstecken und Verteilen rückgängig gemacht.");
  } });
}

// ---------- Kopfzeile ----------

function topbar({ title, back, right }) {
  return h("header", { class: "topbar" },
    back ? h("a", { class: "icon-btn", href: back, "aria-label": "Zurück" }, "‹") : h("span", { class: "logo" }, "⚡"),
    h("div", { class: "topbar-title" }, title),
    right || h("span", { class: "version" }, "v" + APP_VERSION),
    h("a", { class: "help-btn", href: "hilfe.html", title: "Hilfe und Handbuch", "aria-label": "Hilfe und Handbuch" }, "?"),
  );
}

// ---------- Projektliste ----------

function renderList() {
  clear(root);
  const projects = listProjects();
  root.append(
    topbar({ title: "PowerPlaner" }),
    h("main", { class: "page list-page" },
      !storageAvailable() && h("div", { class: "notice error" },
        "Dein Browser erlaubt gerade kein Speichern (z. B. privates Fenster). Änderungen gehen beim Schließen verloren."),
      backupReminder(projects),
      h("div", { class: "list-head" },
        h("h1", {}, "Projekte"),
        h("div", { class: "head-actions" },
          h("button", { class: "btn", onclick: openFile }, "📂 Datei öffnen"),
          h("button", { class: "btn primary", onclick: newProject }, "+ Neues Projekt"),
        ),
      ),
      projects.length === 0
        ? h("div", { class: "empty" },
            h("p", {}, "Noch keine Projekte."),
            h("p", { class: "muted" }, "Leg ein Projekt an und bau darin dein Stromnetz auf: Einspeisung, Unterverteilungen, Abgänge und Gruppen."),
            h("p", {}, h("a", { class: "btn", href: "hilfe.html#quickstart" }, "❓ Neu hier? Quick-Start lesen")))
        : h("ul", { class: "project-list" }, projects.map(projectCard)),
      renderLibraryCard(),
      renderBackupSection(projects),
      installHint(),
      h("p", { class: "muted small footer-note" },
        "Alle Daten bleiben in diesem Browser auf diesem Gerät. Zum Wechseln zwischen Handy und Laptop: Datei speichern, rüberschicken (z. B. AirDrop, Mail, Cloud) und dort mit „Datei öffnen“ laden."),
    ),
  );
}

// ---------- Offline und „App installieren“ ----------

let installPrompt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installPrompt = e;
  if (parseRoute().view === "list") render();
});
window.addEventListener("appinstalled", () => { installPrompt = null; });

const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const HINT_KEY = "powerplaner.v1.installHintHidden";

function installHint() {
  if (!("serviceWorker" in navigator)) return null;
  if (isStandalone()) {
    return h("p", { class: "muted small footer-note" }, "✓ Als App installiert. Der PowerPlaner läuft auch ohne Internet.");
  }
  let hidden = false;
  try { hidden = localStorage.getItem(HINT_KEY) === "1"; } catch { /* egal */ }
  if (hidden) return null;
  const hide = () => { try { localStorage.setItem(HINT_KEY, "1"); } catch { /* egal */ } render(); };
  let body;
  if (installPrompt) {
    body = [
      h("p", {}, "Installier den PowerPlaner als App. Dann hat er ein eigenes Symbol und läuft auch ohne Internet, z. B. auf dem Gelände."),
      h("button", { class: "btn primary", onclick: async () => {
        const e = installPrompt; installPrompt = null;
        e.prompt();
        try { await e.userChoice; } catch { /* egal */ }
        render();
      } }, "📲 Als App installieren"),
    ];
  } else if (isIOS()) {
    body = [h("p", {}, "Tipp: In Safari unten auf das Teilen-Symbol tippen und „Zum Home-Bildschirm“ wählen. Dann hat der PowerPlaner ein eigenes Symbol und läuft auch ohne Internet.")];
  } else {
    body = [h("p", {}, "Der PowerPlaner läuft nach dem ersten Öffnen auch ohne Internet. In Chrome und Edge kannst du ihn über das Installieren-Symbol in der Adresszeile als App einrichten.")];
  }
  return h("section", { class: "notice info install-hint" },
    ...body,
    h("button", { class: "btn small link-btn", onclick: hide }, "Ausblenden"));
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("./sw.js").catch(err => console.warn("Offline-Modus nicht verfügbar", err));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) toast("Neue Version ist da.", { label: "Neu laden", run: () => location.reload() });
  });
  // Bitten, die Daten nicht automatisch zu löschen (vor allem Safari räumt sonst nach Wochen auf).
  navigator.storage?.persist?.().catch(() => {});
}

function renderLibraryCard() {
  const lib = loadLibrary();
  const tpls = listTemplates();
  return h("section", { class: "templates" },
    h("div", { class: "list-head" }, h("h1", {}, "Bibliothek")),
    h("div", { class: "lib-cards" },
      h("a", { class: "project-card lib-card", href: "#/bib/geraete" },
        h("strong", {}, "Geräte"),
        h("span", { class: "muted" }, lib.devices.length ? `${lib.devices.length} Gerätetypen mit Leistung` : "Scheinwerfer und Verbraucher mit Watt anlegen"),
        h("span", { class: "chevron" }, "›")),
      h("a", { class: "project-card lib-card", href: "#/bib/verteiler" },
        h("strong", {}, "Meine Verteiler"),
        h("span", { class: "muted" }, tpls.length ? `${tpls.length} Verteiler` : "Deine Stromverteiler mit allen Abgängen anlegen"),
        h("span", { class: "chevron" }, "›")),
    ),
  );
}

function projectCard(p) {
  const meta = [p.date ? formatDate(p.date) : "", p.location].filter(Boolean).join(" · ");
  return h("li", { class: "project-card" },
    h("a", { class: "project-main", href: projectHash(p.id) },
      h("strong", {}, p.name || "Ohne Namen"),
      meta && h("span", { class: "muted" }, meta),
      h("span", { class: "muted small" }, `${p.nodeCount} Elemente · geändert ${formatDate(p.updatedAt)}`),
    ),
    h("div", { class: "project-actions" },
      h("button", { class: "btn small", onclick: () => duplicate(p.id) }, "Duplizieren"),
      h("button", { class: "btn small", onclick: () => exportProject(loadProject(p.id)) }, "💾 Als Datei"),
      h("button", { class: "btn small danger", onclick: () => removeProject(p) }, "Löschen"),
    ),
  );
}

function newProject() {
  const p = createProject();
  saveProject(p);
  project = p;
  go(projectHash(p.id));
}

function duplicate(id) {
  const src = loadProject(id);
  if (!src) return;
  saveProject(duplicateProject(src));
  renderList();
}

function removeProject(p) {
  if (!confirm(`Projekt „${p.name}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
  deleteProject(p.id);
  renderList();
}

// ---------- Projektansicht ----------

function renderProject(node) {
  clear(root);
  loads = computeLoads(project, loadLibrary().devices);
  const workspace = h("div", { class: "workspace" + (treeOpen ? " tree-open" : "") },
    h("aside", {
      class: "tree-pane", "aria-label": "Stromnetz",
      // Handy: Antippen des schon geöffneten Elements schließt nur die Übersicht.
      onclick: e => {
        const a = e.target.closest("a");
        if (a && treeOpen && a.getAttribute("href") === location.hash) { e.preventDefault(); toggleTree(); }
      },
    }, renderTree(node)),
    h("section", { class: "detail-pane" },
      breadcrumb(node),
      node ? renderNodeDetail(node) : renderProjectDetail(),
    ),
  );
  const parent = node ? (node.parentId && node.parentId !== POOL_ID ? projectHash(project.id, node.parentId) : projectHash(project.id)) : "#/";
  root.append(
    topbar({
      title: h("span", { id: "project-title" }, project.name || "Ohne Namen"),
      back: parent,
      right: h("div", { class: "topbar-right" },
        h("span", { id: "save-state", class: "save-state" }, "Gespeichert"),
        h("button", { class: "btn small tree-toggle", onclick: toggleTree }, treeOpen ? "Schließen" : "Übersicht"),
      ),
    }),
    workspace,
  );
}

function toggleTree() {
  treeOpen = !treeOpen;
  const ws = document.querySelector(".workspace");
  ws.classList.toggle("tree-open", treeOpen);
  document.querySelector(".tree-toggle").textContent = treeOpen ? "Schließen" : "Übersicht";
  if (treeOpen) window.scrollTo(0, 0);
}

function breadcrumb(node) {
  const trail = node ? [...ancestors(project, node), node] : [];
  return h("nav", { class: "breadcrumb", id: "breadcrumb" },
    h("a", { href: projectHash(project.id) }, "Projekt"),
    isInPool(node) && [h("span", { class: "sep" }, "›"), h("span", {}, "Ohne Steckplatz")],
    trail.map((n, i) => [
      h("span", { class: "sep" }, "›"),
      i === trail.length - 1
        ? h("span", { class: "current" }, n.name)
        : h("a", { href: projectHash(project.id, n.id) }, n.name),
    ]),
  );
}

// ---------- Baum (Laptop links, Handy über „Übersicht“) ----------

function renderTree(selected) {
  const feeds = childrenOf(project, null);
  return h("div", { class: "tree", id: "tree" },
    h("a", { class: "tree-root" + (!selected ? " selected" : ""), href: projectHash(project.id) },
      h("span", { class: "tree-name" }, project.name || "Ohne Namen")),
    feeds.length
      ? h("ul", {}, feeds.map(f => treeItem(f, selected)))
      : h("p", { class: "muted small tree-empty" }, "Noch keine Einspeisung."),
    poolItems(project).length > 0 && h("div", { class: "tree-pool" },
      h("div", { class: "tree-pool-head" }, `Ohne Steckplatz (${poolItems(project).length})`),
      h("ul", {}, poolItems(project).map(g => treeItem(g, selected)))),
  );
}

function treeItem(node, selected) {
  const kids = childrenOf(project, node.id);
  const issues = structureIssues(project, node);
  const err = issues.some(i => i.level === "error");
  return h("li", {},
    h("a", {
      class: `tree-item type-${node.type}` + (selected && selected.id === node.id ? " selected" : ""),
      href: projectHash(project.id, node.id),
      dataset: { id: node.id },
    },
      h("span", { class: "tree-type" }, typeIcon(node.type, node)),
      h("span", { class: "tree-name" }, node.name),
      err && h("span", { class: "issue-dot", title: "Problem" }, "!"),
      statusDot(node),
      phaseBadges(suppliedPhases(project, node)),
    ),
    kids.length ? h("ul", {}, kids.map(k => treeItem(k, selected))) : null,
  );
}

function typeIcon(type, node) {
  if (node && node.single) return "•";
  return { feed: "E", distro: "V", outlet: "A", group: "G" }[type] || "?";
}

function nodeLabel(node) {
  return node.single ? "Gerät" : NODE_TYPES[node.type].label;
}

function convertToGroupButton(node) {
  return h("section", { class: "children" },
    h("p", { class: "muted small" }, "Sollen an dieser Stelle doch mehrere Geräte hängen? Dann mach eine Gruppe daraus."),
    h("button", { class: "btn small", onclick: () => {
      updateNode(project, node.id, { single: false });
      scheduleSave(); render();
      toast("Ist jetzt eine Gruppe. Weitere Geräte kannst du unten eintragen.");
    } }, "In Gruppe umwandeln"),
  );
}

function refreshTree() {
  const tree = document.getElementById("tree");
  if (!tree) return;
  loads = computeLoads(project, loadLibrary().devices);
  const route = parseRoute();
  const node = route.nodeId ? getNode(project, route.nodeId) : null;
  tree.replaceWith(renderTree(node));
}

// ---------- Projekt-Startseite ----------

function renderProjectDetail() {
  const s = project.settings;
  const feeds = childrenOf(project, null);
  return h("div", { class: "detail" },
    h("div", { class: "detail-head" },
      h("span", { class: "type-label" }, "Projekt"),
    ),
    projectOverview(),
    h("div", { class: "form" },
      textField("Name", project.name, v => {
        project.name = v; scheduleSave();
        document.getElementById("project-title").textContent = v || "Ohne Namen";
        refreshTree();
      }, { big: true }),
      h("div", { class: "row-2" },
        field("Datum", h("input", { type: "date", value: project.date,
          onchange: e => { project.date = e.target.value; scheduleSave(); } })),
        textField("Ort", project.location, v => { project.location = v; scheduleSave(); }),
      ),
      textArea("Notiz", project.note, v => { project.note = v; scheduleSave(); }),
    ),

    renderPool(),

    h("section", { class: "children" },
      h("div", { class: "section-head" },
        h("h2", {}, "Einspeisungen"),
      ),
      feeds.length
        ? h("ul", { class: "child-list" }, feeds.map(childRow))
        : h("p", { class: "muted" }, "Leg zuerst eine Einspeisung an, z. B. den 63-A-CEE-Anschluss der Halle oder einzelne Schuko-Stromkreise."),
      h("div", { class: "add-row" },
        h("button", { class: "btn primary", onclick: () => addAndOpen("feed", null) }, "+ Einspeisung"),
      ),
    ),

    h("details", { class: "settings" },
      h("summary", {}, "Rechen-Einstellungen"),
      h("p", { class: "muted small" }, "Gelten für die Lastberechnung in diesem Projekt."),
      h("div", { class: "row-2" },
        numberField("Spannung pro Phase (V)", s.voltage, v => { s.voltage = v; scheduleSave(); render(); }, { min: 100, max: 400, step: 1 }),
        numberField("Leistungsfaktor cos φ", s.cosPhi, v => { s.cosPhi = v; scheduleSave(); render(); }, { min: 0.5, max: 1, step: 0.01 }),
        percentField("Gleichzeitigkeit", s.simultaneity, v => { s.simultaneity = v; scheduleSave(); render(); }),
        percentField("Warnung ab Auslastung", s.reserve, v => { s.reserve = v; scheduleSave(); render(); }),
        percentField("Schieflast-Warnung ab", s.imbalance, v => { s.imbalance = v; scheduleSave(); render(); }),
      ),
    ),

    h("div", { class: "danger-zone" },
      h("button", { class: "btn", onclick: exportStecklisten }, "📄 Stecklisten als PDF"),
      h("a", { class: "btn", href: `#/p/${project.id}/schema` }, "🗺️ Schema ansehen"),
      h("button", { class: "btn", onclick: () => { flushSave(); exportProject(project); } }, "💾 Projekt als Datei speichern"),
      h("a", { class: "btn", href: "#/" }, "Zur Projektliste"),
    ),
  );
}

// ---------- Element-Detail ----------

function renderNodeDetail(node) {
  const type = { ...NODE_TYPES[node.type], label: nodeLabel(node) };
  const issues = structureIssues(project, node);
  const supplied = suppliedPhases(project, node);

  return h("div", { class: `detail type-${node.type}` },
    h("div", { class: "detail-head" },
      h("span", { class: `type-label type-${node.type}` }, type.label),
      h("span", { class: "head-phases" }, node.type === "group" ? "Nutzbar:" : "Liefert:", phaseBadges(supplied, false)),
    ),
    loadPanel(node),
    (issues.length > 0 || loadIssuesOf(node).length > 0) && h("ul", { class: "issues" },
      [...issues, ...loadIssuesOf(node)].map(i => h("li", { class: `notice ${i.level}` }, i.text))),
    node.type === "group" && plugPanel(node),
    h("div", { class: "form" }, nodeFields(node)),
    node.type === "group" ? (node.single ? convertToGroupButton(node) : renderDevices(node)) : renderChildren(node),
    h("div", { class: "danger-zone" },
      h("button", { class: "btn small", onclick: () => { moveNode(project, node.id, -1); scheduleSave(); render(); } }, "↑ Nach oben"),
      h("button", { class: "btn small", onclick: () => { moveNode(project, node.id, 1); scheduleSave(); render(); } }, "↓ Nach unten"),
      node.type === "distro" && h("button", { class: "btn small", onclick: () => saveAsTemplate(node) }, "★ Als meinen Verteiler speichern"),
      node.type === "group" && !isInPool(node) && h("button", { class: "btn small", onclick: () => {
        plugInto(project, node.id, POOL_ID); scheduleSave(); render();
        toast(`„${node.name}“ ausgesteckt. Es steht jetzt in der Liste „Ohne Steckplatz“.`);
      } }, "↩ Ausstecken"),
      h("button", { class: "btn small danger", onclick: () => deleteNode(node) }, `${type.label} löschen`),
    ),
  );
}

function saveAsTemplate(distro) {
  const name = prompt("Unter welchem Namen soll der Verteiler gespeichert werden?", distro.name);
  if (!name || !name.trim()) return;
  const existing = listTemplates().find(t => t.name.toLowerCase() === name.trim().toLowerCase());
  if (existing && !confirm(`„${existing.name}“ gibt es schon. Überschreiben?`)) return;
  const tpl = templateFromDistro(project, distro.id, name.trim());
  if (existing) tpl.id = existing.id;
  saveTemplate(tpl);
  toast(`„${tpl.name}“ gespeichert. Du findest ihn jetzt in der Bibliothek unter „Meine Verteiler“.`);
  render();
}

function nodeFields(node) {
  const set = (changes, rerender = false) => {
    updateNode(project, node.id, changes);
    scheduleSave();
    if (rerender) render(); else refreshTree();
  };
  const nameField = textField("Name", node.name, v => {
    set({ name: v });
    const cur = document.querySelector("#breadcrumb .current");
    if (cur) cur.textContent = v;
  }, { big: true });

  const connectorSelect = (label, allowed) => field(label,
    h("select", { onchange: e => set({ connector: e.target.value }, true) },
      Object.entries(CONNECTORS)
        .filter(([key]) => !allowed || allowed.includes(key))
        .map(([key, c]) => h("option", { value: key, selected: node.connector === key }, c.label))));

  const fuseField = numberField("Absicherung (A)", node.fuse, v => set({ fuse: v }, true), { min: 0, max: 1000, step: 1 });

  const phaseSelect = (options) => field("Phase",
    h("div", { class: "phase-picker" },
      PHASES.map(p => h("button", {
        type: "button",
        class: `phase-btn ${p.toLowerCase()}` + ((node.type === "outlet" ? outletPhase(project, node) : node.phase) === p ? " active" : ""),
        disabled: options && !options.includes(p),
        onclick: () => set({ phase: p }, true),
      }, p))));

  const note = textArea("Notiz", node.note, v => set({ note: v }));

  switch (node.type) {
    case "feed":
      return [
        nameField,
        h("div", { class: "row-2" }, connectorSelect("Anschluss"), fuseField),
        connectorPhaseCount(node) === 1 && phaseSelect(),
        note,
      ];
    case "distro":
      return [
        nameField,
        h("div", { class: "row-2" }, connectorSelect("Eingang"), fuseField),
        note,
      ];
    case "outlet": {
      const avail = parentPhases(project, node);
      return [
        nameField,
        h("div", { class: "row-2" }, connectorSelect("Typ"), fuseField),
        connectorPhaseCount(node) === 1 && phaseSelect(avail),
        h("div", { class: "row-2" },
          field("Charakteristik",
            h("select", { onchange: e => set({ characteristic: e.target.value }) },
              CHARACTERISTICS.map(c => h("option", { value: c, selected: (node.characteristic || "") === c }, c || "–")))),
          field("FI-Schutz",
            h("label", { class: "check" },
              h("input", { type: "checkbox", checked: node.rcd, onchange: e => set({ rcd: e.target.checked }) }),
              " FI vorgeschaltet")),
        ),
        note,
      ];
    }
    case "group": {
      const avail = parentPhases(project, node);
      return [
        node.single ? renderSingleDevice(node) : nameField,
        field(node.single ? "Mögliche Phasen" : "Phasen an dieser Gruppe",
          h("div", { class: "phase-picker" },
            PHASES.map(p => {
              const on = (node.phases || []).includes(p);
              return h("button", {
                type: "button",
                class: `phase-btn ${p.toLowerCase()}` + (on ? " active" : ""),
                disabled: !avail.includes(p) && !on,
                "aria-pressed": on ? "true" : "false",
                onclick: () => {
                  const next = on ? node.phases.filter(x => x !== p) : PHASES.filter(x => x === p || node.phases.includes(x));
                  set({ phases: next }, true);
                },
              }, p);
            })),
          h("span", { class: "muted small" }, "Antippen zum An- und Abwählen. Nur Phasen, die am Abgang anliegen, sind wählbar.")),
        note,
      ];
    }
    default:
      return [nameField, note];
  }
}

function renderChildren(node) {
  const allowed = NODE_TYPES[node.type].children;
  if (!allowed.length) return null;
  const kids = childrenOf(project, node.id);
  const title = node.type === "distro" ? "Abgänge" : "Daran angeschlossen";

  return h("section", { class: "children" },
    h("div", { class: "section-head" }, h("h2", {}, title)),
    kids.length
      ? h("ul", { class: "child-list" }, kids.map(childRow))
      : h("p", { class: "muted" }, emptyText(node.type)),
    node.type === "distro"
      ? outletAdder(node)
      : [
          h("div", { class: "add-row" },
            allowed.includes("distro") && h("button", { class: "btn", onclick: () => addAndOpen("distro", node.id) }, "+ Leere Unterverteilung"),
            allowed.includes("group") && h("button", { class: "btn", onclick: () => addSingleAndOpen(node.id) }, "+ Gerät"),
            allowed.includes("group") && h("button", { class: "btn", onclick: () => addAndOpen("group", node.id) }, "+ Gruppe"),
          ),
          allowed.includes("distro") && templatePicker(node),
        ],
  );
}

function templatePicker(parent) {
  const templates = listTemplates();
  if (!templates.length) {
    return h("p", { class: "muted small" }, "Tipp: Leg deine eigenen Verteiler einmal in der Bibliothek unter „Meine Verteiler“ an. Dann steckst du sie hier mit einem Tipp ein.");
  }
  const select = h("select", {},
    h("option", { value: "" }, "Verteiler auswählen …"),
    templates.map(t => h("option", { value: t.id }, `${t.name} (${templateSummary(t)})`)));
  return h("div", { class: "adder" },
    h("div", { class: "adder-title" }, "Einen meiner Verteiler einstecken"),
    select,
    h("button", { class: "btn primary", onclick: () => {
      const tpl = templates.find(t => t.id === select.value);
      if (!tpl) { select.focus(); return; }
      const d = addDistroFromTemplate(project, parent.id, tpl);
      flushSave();
      go(projectHash(project.id, d.id));
      toast(`„${tpl.name}“ mit ${tpl.outlets.length} Abgängen eingefügt.`);
    } }, "+ Einfügen"),
  );
}

// ---------- Geräte einer Gruppe ----------

// Vorschlagsliste beim Eintippen: erst Bibliothek, dann Geräte aus Projekten.
function knownDatalist() {
  const lib = sortLibrary(loadLibrary().devices);
  const libNames = new Set(lib.map(libraryDisplayName));
  const known = knownDevices([project, ...listProjects().filter(p => p.id !== project.id).map(p => loadProject(p.id)).filter(Boolean)])
    .filter(k => !libNames.has(k.name));
  return h("datalist", { id: "known-devices" },
    lib.map(t => h("option", { value: libraryDisplayName(t), dataset: { lib: t.id, watts: t.watts } }, `${t.watts} W · Bibliothek`)),
    known.map(k => h("option", { value: k.name, dataset: { watts: k.watts } }, `${k.watts} W`)));
}

function findKnownOption(name) {
  return [...document.querySelectorAll("#known-devices option")].find(o => o.value === String(name).trim()) || null;
}

// ---------- Lastanzeige ----------

function loadIssuesOf(node) {
  const r = loads.get(node.id);
  return r ? r.issues : [];
}

function statusDot(node) {
  const r = loads.get(node.id);
  if (!r || !r.totalWatts && r.worst === "ok") return null;
  const label = { ok: "in Ordnung", warn: "Warnung", error: "Problem" }[r.worst];
  return h("span", { class: `status-dot ${r.worst}`, title: label, "aria-label": label });
}

function usePill(node) {
  const r = loads.get(node.id);
  if (!r || (!r.totalWatts && r.worst === "ok")) return null;
  const text = r.fuse ? Math.round(r.maxUse * 100) + " %" : formatWatts(r.totalWatts);
  return h("span", { class: `use-pill ${r.worst}` }, text);
}

// Balken pro Phase. Mit Absicherung: Länge = Auslastung, Strich bei der Reserve. Ohne (Gruppe): relativ zur stärksten Phase.
function loadBars(node, r, compact = false) {
  const s = project.settings;
  const shown = PHASES.filter(p => r.phases.includes(p) || r.watts[p] > 0);
  const maxA = Math.max(...shown.map(p => r.amps[p]), 0.0001);
  return h("div", { class: "load-bars" + (compact ? " compact" : "") },
    shown.map(p => {
      const use = r.fuse ? r.amps[p] / r.fuse : r.amps[p] / maxA;
      const level = !r.fuse ? "ok" : use > 1 ? "error" : use > s.reserve ? "warn" : "ok";
      return h("div", { class: `load-row ${level}` },
        h("span", { class: `phase-badge small ${p.toLowerCase()}` }, p),
        h("div", { class: "bar" },
          h("div", { class: `fill ${p.toLowerCase()}`, style: `width:${Math.min(100, use * (r.fuse ? 100 / 1.2 : 100))}%` }),
          r.fuse > 0 ? h("div", { class: "marker reserve", style: `left:${(s.reserve * 100) / 1.2}%`, title: "Reserve" }) : null,
          r.fuse > 0 ? h("div", { class: "marker limit", style: `left:${100 / 1.2}%`, title: "Absicherung" }) : null,
        ),
        h("span", { class: "load-text" },
          h("strong", {}, formatAmps(r.amps[p])),
          compact ? null : h("span", { class: "muted" }, ` · ${formatWatts(r.watts[p])}`),
          r.fuse ? h("span", { class: `pct ${level}` }, ` ${Math.round(use * 100)} %`) : null),
      );
    }),
  );
}

function loadPanel(node) {
  const r = loads.get(node.id);
  if (!r) return null;
  const s = project.settings;
  return h("section", { class: "load-panel" },
    h("div", { class: "load-head" },
      h("strong", {}, "Last"),
      h("span", { class: "muted small" },
        r.fuse ? `Absicherung ${r.fuse} A · Reserve ${Math.round(s.reserve * 100)} %` : "ohne eigene Absicherung"),
      h("span", { class: "load-total" }, formatWatts(r.totalWatts)),
    ),
    r.totalWatts || r.unassigned ? loadBars(node, r) : h("p", { class: "muted small" }, "Noch keine Last angeschlossen."),
    (r.totalWatts || r.unassigned) ? h("div", { class: "load-actions" }, distributeButton("small")) : null,
  );
}

function pinnedCount() {
  let k = 0;
  for (const g of project.nodes.filter(n => n.type === "group")) {
    for (const b of groupBlocks(g)) if (b.watts && isBlockPinned(g, b) && effectiveBlockPhase(project, g, b) && suppliedPhases(project, g).length > 1) k++;
  }
  return k;
}

function projectOverview() {
  const feeds = childrenOf(project, null);
  if (!feeds.length) return null;
  const pool = poolItems(project);
  // Alle Hinweise im Projekt. „Ohne Phase“ nur bei der Gruppe selbst, nicht noch einmal bei jedem Verteiler darüber.
  const all = [];
  for (const n of project.nodes) {
    for (const i of structureIssues(project, n)) all.push({ node: n, ...i });
    for (const i of loadIssuesOf(n)) {
      if (i.code === "unassigned" && n.type !== "group") continue;
      all.push({ node: n, ...i });
    }
  }
  all.sort((a, b) => (a.level === "error" ? 0 : 1) - (b.level === "error" ? 0 : 1));
  const distros = project.nodes.filter(n => n.type === "distro");
  return h("section", { class: "overview" },
    h("div", { class: "section-head" }, h("h2", {}, "Übersicht")),
    h("div", { class: "overview-actions" },
      distributeButton("wide"),
      h("button", { class: "btn wide-secondary", onclick: exportStecklisten }, "📄 Stecklisten als PDF"),
      h("a", { class: "btn wide-secondary", href: `#/p/${project.id}/schema` }, "🗺️ Schema"),
    ),
    h("p", { class: "muted small" }, "Steckt Geräte ohne Steckplatz in freie, passende Abgänge und verteilt dann alle Stromkreise, Gruppen und Einzelgeräte so gleichmäßig wie möglich. Was du selbst eingesteckt oder angetippt hast (📌), bleibt, wo es ist."),
    pinnedCount() > 0 && h("button", { class: "btn small", onclick: () => {
      if (!confirm(`Alle ${pinnedCount()} festgepinnten Phasen lösen? Die Phasen bleiben, dürfen aber wieder automatisch verschoben werden.`)) return;
      for (const g of project.nodes.filter(n => n.type === "group")) {
        g.pinned = false;
        for (const c of g.circuits || []) c.pinned = false;
      }
      scheduleSave(); render(); toast("Alle Fixierungen gelöst.");
    } }, `📌 Alle ${pinnedCount()} Fixierungen lösen`),
    pool.length > 0 && h("div", { class: "notice warn" },
      `${pool.length} ${pool.length === 1 ? "Gerät bzw. Gruppe ist" : "Geräte bzw. Gruppen sind"} noch nicht eingesteckt. „Automatisch verteilen“ steckt sie in freie, passende Abgänge.`),
    all.length
      ? h("ul", { class: "issues" }, all.map(i => h("li", { class: `notice ${i.level}` },
          h("a", { href: projectHash(project.id, i.node.id), class: "issue-link" }, i.node.name), ": ", i.text)))
      : h("div", { class: "notice ok" }, "Keine Warnungen. Alle Absicherungen und Phasen sind im grünen Bereich."),
    h("div", { class: "overview-cards" },
      [...feeds, ...distros].map(n => {
        const r = loads.get(n.id);
        return h("a", { class: `overview-card ${r ? r.worst : ""}`, href: projectHash(project.id, n.id) },
          h("div", { class: "overview-title" },
            h("span", { class: `type-chip type-${n.type}` }, typeIcon(n.type, n)),
            h("strong", {}, n.name),
            h("span", { class: "muted small" }, `${n.fuse} A · ${formatWatts(r ? r.totalWatts : 0)}`)),
          r && loadBars(n, r, true));
      })),
  );
}

function blockPhasePicker(group, block) {
  if (!block.watts && !block.devices.length) return null;
  if (isInPool(group)) return h("span", { class: "muted small" }, "noch nicht eingesteckt");
  const avail = suppliedPhases(project, group);
  const current = effectiveBlockPhase(project, group, block);
  if (avail.length <= 1) {
    return avail.length ? h("span", { class: "phase-badges", title: "Phase" }, h("span", { class: `phase-badge small ${avail[0].toLowerCase()}` }, avail[0])) : null;
  }
  // Von Hand gewählte Phase = festgepinnt: „Automatisch verteilen“ lässt sie in Ruhe.
  const cid = block.circuit ? block.circuit.id : null;
  const pinned = isBlockPinned(group, block) && !!current;
  return h("div", { class: "mini-phase-picker", role: "group", "aria-label": "Phase" },
    avail.map(p => h("button", {
      type: "button",
      class: `mini-phase ${p.toLowerCase()}` + (current === p ? " active" : "") + (current === p && pinned ? " pinned" : ""),
      "aria-pressed": current === p ? "true" : "false",
      title: current === p ? (pinned ? `Fest auf ${p}. Antippen zum Lösen.` : `Liegt auf ${p} (automatisch). Antippen zum Festpinnen.`) : `Fest auf ${p} legen`,
      onclick: () => {
        if (current === p) {
          setBlockPinned(project, group.id, cid, !pinned);
          toast(pinned ? `Gelöst. Die automatische Verteilung darf diesen Block wieder verschieben.` : `Fest auf ${p}. Die automatische Verteilung lässt ihn hier.`);
        } else {
          setBlockPhase(project, group.id, cid, p);
          setBlockPinned(project, group.id, cid, true);
        }
        scheduleSave(); render();
      },
    }, p, current === p && pinned ? h("span", { class: "pin", "aria-hidden": "true" }, "📌") : null)));
}

// ---------- Geräteliste ohne Steckplatz ----------

function renderPool() {
  const pool = poolItems(project);
  return h("section", { class: "children pool", id: "pool" },
    h("div", { class: "section-head" }, h("h2", {}, "Geräte ohne Steckplatz")),
    h("p", { class: "muted small" }, "Trag hier ein, was mitkommt. „⚡ Automatisch verteilen“ steckt es dann in freie, passende Abgänge und gleicht die Phasen aus. Du kannst Geräte auch selbst einstecken: Gerät öffnen und „Eingesteckt in“ wählen."),
    pool.length ? h("ul", { class: "child-list" }, pool.map(childRow)) : null,
    h("div", { class: "add-row pool-adder" },
      h("button", { class: "btn primary", onclick: async () => {
        const picked = await openDevicePicker({ title: "Geräte ohne Steckplatz", known: knownList(), actionLabel: "In die Liste" });
        if (!picked) return;
        const nodes = addPickedAsNodes(POOL_ID, picked);
        scheduleSave(); render();
        toast(`${nodes.length} ${nodes.length === 1 ? "Eintrag" : "Einträge"} in der Liste.`);
      } }, "+ Geräte auswählen"),
    ),
    h("div", { class: "add-row" },
      h("button", { class: "btn small", onclick: () => addAndOpen("group", POOL_ID) }, "+ Gruppe mit mehreren Geräten"),
      pool.length > 0 && childrenOf(project, null).length > 0 && distributeButton("small"),
    ),
  );
}

// „Eingesteckt in“: Abgang wählen oder zurück in die Liste.
function plugPanel(group) {
  const parent = group.parentId && group.parentId !== POOL_ID ? getNode(project, group.parentId) : null;
  if (parent && parent.type !== "outlet") return null;   // z. B. Gruppe direkt an einer Einspeisung
  const outlets = allOutlets(project);
  const label = x => {
    const ph = suppliedPhases(project, x.node);
    const busy = x.node.id !== group.parentId && !isOutletFree(project, x.node);
    return `${x.path} (${ph.join("/") || "keine Phase"}, ${x.node.fuse} A)${busy ? " · belegt" : ""}`;
  };
  return h("section", { class: "plug-panel" + (isInPool(group) ? " in-pool" : "") },
    field("Eingesteckt in", h("select", {
      onchange: e => {
        plugInto(project, group.id, e.target.value);
        scheduleSave(); render();
        toast(e.target.value === POOL_ID ? "Ausgesteckt." : "Eingesteckt.");
      },
    },
      h("option", { value: POOL_ID, selected: isInPool(group) }, "– noch nicht eingesteckt –"),
      outlets.map(x => h("option", { value: x.node.id, selected: x.node.id === group.parentId }, label(x)))),
    isInPool(group)
      ? h("span", { class: "muted small" }, outlets.length ? "Selbst wählen oder in der Projektübersicht „Automatisch verteilen“ tippen." : "Im Projekt gibt es noch keine Abgänge.")
      : null),
  );
}

// ---------- Einzelgerät (direkt am Abgang, z. B. Nebelmaschine) ----------
// Intern eine Gruppe mit genau einem Geräteeintrag (single: true). So gilt dieselbe Rechnung wie für Gruppen.

function renderSingleDevice(node) {
  const d = (node.devices || [])[0];
  if (!d) return null;
  const s = project.settings;
  const total = deviceWatts(d);
  const upd = (changes, rerender) => {
    updateDevice(project, node.id, d.id, changes);
    if ("name" in changes) { node.name = changes.name; refreshTree(); const cur = document.querySelector("#breadcrumb .current"); if (cur) cur.textContent = changes.name; }
    scheduleSave();
    if (rerender) render();
  };
  const name = h("input", { type: "text", class: "big", value: d.name, list: "known-devices", "aria-label": "Gerät",
    oninput: e => {
      const opt = findKnownOption(e.target.value);
      const changes = { name: e.target.value };
      if (opt) { changes.watts = Number(opt.dataset.watts); changes.typeId = opt.dataset.lib || null; }
      upd(changes, !!opt);
      if (opt) {
        // Nach dem Neuzeichnen weiter im Namensfeld tippen können.
        const el = document.querySelector('input[list="known-devices"].big');
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
      }
    } });
  return [
    knownDatalist(),
    field("Gerät", name, h("span", { class: "muted small" }, "Name frei änderbar. Zum Wechseln des Geräts aus der Bibliothek:")),
    h("button", { class: "btn small", onclick: async () => {
      const picked = await openDevicePicker({ title: "Anderes Gerät wählen", single: true, known: knownList() });
      if (!picked) return;
      const p = picked[0];
      upd({ name: p.name, watts: p.watts, typeId: p.typeId }, true);
    } }, "📋 Aus der Bibliothek wählen"),
    h("div", { class: "row-3" },
      numberField("Watt je Stück", d.watts, v => upd({ watts: v }, true), { min: 0, step: 1 }),
      numberField("Stück", d.qty, v => upd({ qty: v }, true), { min: 1, step: 1 }),
      field("Gesamt", h("div", { class: "total-box" }, `${formatWatts(total)} · ${formatAmps(ampsFor(total, s))}`)),
    ),
    field("Liegt auf Phase", h("div", { class: "single-phase" },
      blockPhasePicker(node, groupBlocks(node)[0]) || h("span", { class: "muted" }, "–"),
      h("span", { class: "muted small" }, isInPool(node) ? "" : suppliedPhases(project, node).length > 1 ? "Antippen, um die Phase festzulegen." : "Ergibt sich aus dem Abgang."))),
    extrasFields(d, upd),
    !d.typeId && h("button", { class: "btn small", onclick: () => addToLibrary(node, d) }, "★ In die Bibliothek übernehmen"),
  ];
}

// FI-Ableitstrom und Einschaltstrom eines Geräts. Leer = Wert aus der Bibliothek bzw. unbekannt.
function extrasFields(d, upd) {
  const t = d.typeId ? loadLibrary().devices.find(x => x.id === d.typeId) : null;
  const ph = k => t && t[k] !== null && t[k] !== undefined ? `${String(t[k]).replace(".", ",")} (Bibliothek)` : "unbekannt";
  const num = (label, key, step, hint) => field(label, h("input", {
    type: "number", min: 0, step, inputmode: "decimal", value: d[key] ?? "", placeholder: ph(key),
    onchange: e => upd({ [key]: e.target.value }, true),
  }), h("span", { class: "muted small" }, hint));
  return h("details", { class: "extras", open: d.leakageMa != null || d.inrushA != null },
    h("summary", {}, "FI-Ableitstrom und Einschaltstrom"),
    h("div", { class: "row-2" },
      num("Ableitstrom je Stück (mA)", "leakageMa", 0.1, "Für die Warnung an FI-Abgängen."),
      num("Einschaltstrom je Stück (A)", "inrushA", 1, "Spitzenstrom beim Einschalten."),
    ));
}

function renderDevices(group) {
  const blocks = groupBlocks(group);
  const circuits = group.circuits || [];
  const total = groupWatts(group);
  const s = project.settings;
  const datalist = knownDatalist();
  const changed = () => { scheduleSave(); render(); };

  const splitBtn = n => h("button", { class: "btn small", onclick: () => {
    if (circuits.length && !confirm(`Gruppe neu in ${n} Kreise aufteilen? Die bisherige Aufteilung wird ersetzt.`)) return;
    splitGroup(project, group.id, n); changed(); toast(`In ${n} Stromkreise aufgeteilt.`);
  } }, `In ${n} Kreise teilen`);

  return h("section", { class: "children devices" },
    datalist,
    h("div", { class: "section-head" },
      h("h2", {}, "Geräte"),
      h("span", { class: "sum" }, groupDeviceCount(group) ? `${groupDeviceCount(group)} Stk · ${formatWatts(total)} · ${formatAmps(ampsFor(total, s))}` : ""),
    ),
    h("div", { class: "circuit-tools" },
      h("p", { class: "muted small" }, circuits.length
        ? "Jeder Stromkreis kommt später komplett auf eine Phase."
        : "Ohne Stromkreise kommt die ganze Gruppe auf eine Phase. Willst du sie auf mehrere Phasen verteilen, teil sie in Kreise."),
      h("div", { class: "add-row compact" },
        group.devices && group.devices.length > 0 && [splitBtn(2), splitBtn(3)],
        h("button", { class: "btn small", onclick: () => { addCircuit(project, group.id); changed(); } }, "+ Stromkreis"),
        circuits.length > 0 && h("button", { class: "btn small", onclick: () => {
          if (confirm("Alle Stromkreise auflösen? Die Geräte bleiben erhalten.")) { mergeGroup(project, group.id); changed(); }
        } }, "Kreise auflösen"),
      ),
    ),
    blocks.map(b => renderBlock(group, b, circuits)),
  );
}

function renderBlock(group, block, circuits) {
  const s = project.settings;
  const changed = () => { scheduleSave(); render(); };
  const c = block.circuit;
  return h("div", { class: "block" + (c ? " circuit" : "") },
    h("div", { class: "block-head" },
      c
        ? h("input", { type: "text", class: "block-name", value: c.name, "aria-label": "Name des Stromkreises",
            oninput: e => { updateCircuit(project, group.id, c.id, { name: e.target.value }); scheduleSave(); } })
        : h("strong", { class: "block-name" }, block.name),
      h("span", { class: "block-sum" }, `${formatWatts(block.watts)} · ${formatAmps(ampsFor(block.watts, s))}`),
      blockPhasePicker(group, block),
      c && h("button", { class: "icon-del", title: "Stromkreis löschen", "aria-label": "Stromkreis löschen", onclick: () => {
        if (confirm(`„${c.name}“ löschen? Die Geräte darin bleiben in der Gruppe, nur ohne Kreis.`)) {
          removeCircuit(project, group.id, c.id); changed();
        }
      } }, "×"),
    ),
    block.devices.length
      ? h("div", { class: "device-list" }, block.devices.map(d => deviceRow(group, d, circuits)))
      : h("p", { class: "muted small block-empty" }, "Noch keine Geräte in diesem Block."),
    deviceAdder(group, c ? c.id : null),
  );
}

function deviceRow(group, d, circuits) {
  const changed = () => { scheduleSave(); render(); };
  const upd = (changes, rerender) => { updateDevice(project, group.id, d.id, changes); if (rerender) changed(); else scheduleSave(); };
  return h("div", { class: "device-row" },
    h("input", { type: "text", class: "dev-name", value: d.name, "aria-label": "Gerät", list: "known-devices",
      oninput: e => upd({ name: e.target.value }) }),
    h("label", { class: "dev-num" }, h("span", {}, "Stück"),
      h("input", { type: "number", min: 1, step: 1, inputmode: "numeric", value: d.qty, onchange: e => upd({ qty: e.target.value }, true) })),
    h("label", { class: "dev-num" }, h("span", {}, "Watt je Stück"),
      h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: d.watts, onchange: e => upd({ watts: e.target.value }, true) })),
    h("span", { class: "dev-total" }, formatWatts(deviceWatts(d))),
    circuits.length > 0 && h("label", { class: "dev-circuit" }, h("span", {}, "Kreis"),
      h("select", { onchange: e => upd({ circuitId: e.target.value || null }, true) },
        h("option", { value: "" }, "–"),
        circuits.map(c => h("option", { value: c.id, selected: d.circuitId === c.id }, c.name)))),
    h("div", { class: "dev-actions" },
      !d.typeId && h("button", { class: "icon-btn-small", title: "In die Bibliothek übernehmen", "aria-label": "In die Bibliothek übernehmen",
        onclick: () => addToLibrary(group, d) }, "★"),
      h("button", { class: "icon-del", title: "Gerät löschen", "aria-label": "Gerät löschen", onclick: () => {
        removeDevice(project, group.id, d.id); changed();
      } }, "×"),
    ),
  );
}

function addToLibrary(group, d) {
  const lib = loadLibrary();
  const existing = lib.devices.find(t => libraryDisplayName(t).toLowerCase() === d.name.trim().toLowerCase());
  if (existing) {
    updateDevice(project, group.id, d.id, { typeId: existing.id });
    toast(`„${libraryDisplayName(existing)}“ ist schon in der Bibliothek und jetzt verknüpft.`);
  } else {
    const t = createLibraryDevice({ name: d.name, watts: d.watts });
    lib.devices.push(t);
    saveLibrary(lib);
    updateDevice(project, group.id, d.id, { typeId: t.id });
    toast(`„${d.name}“ mit ${d.watts} W in die Bibliothek übernommen.`);
  }
  scheduleSave();
  render();
}

function deviceAdder(group, circuitId) {
  const circuit = circuitId ? (group.circuits || []).find(c => c.id === circuitId) : null;
  return h("div", { class: "device-adder picker-launch" },
    h("button", { class: "btn primary", onclick: async () => {
      const picked = await openDevicePicker({ title: circuit ? `Geräte für ${circuit.name}` : `Geräte für ${group.name}`, known: knownList() });
      if (!picked) return;
      for (const d of picked) addDevice(project, group.id, { ...d, circuitId });
      scheduleSave(); render();
      toast(`${picked.reduce((n, d) => n + d.qty, 0)} Stück hinzugefügt.`);
    } }, "+ Geräte auswählen"),
  );
}

// Geräte aus anderen Projekten, die (noch) nicht in der Bibliothek stehen.
function knownList() {
  return knownDevices([project, ...listProjects().filter(p => p.id !== project.id).map(p => loadProject(p.id)).filter(Boolean)]);
}

// Ausgewählte Geräte unter einen Abgang bzw. in die Liste „Ohne Steckplatz“ hängen:
// 1 Stück = Einzelgerät, mehrere Stück = Gruppe mit diesem Gerät.
function addPickedAsNodes(parentId, picked) {
  const nodes = [];
  for (const d of picked) {
    const g = addNode(project, "group", parentId, { single: d.qty === 1, name: d.qty === 1 ? d.name : `${d.qty}x ${d.name}` });
    addDevice(project, g.id, d);
    nodes.push(g);
  }
  return nodes;
}

function emptyText(type) {
  switch (type) {
    case "feed": return "Hier hängt noch nichts. Leg eine Unterverteilung an, oder steck ein einzelnes Gerät oder eine Gruppe direkt an die Einspeisung.";
    case "distro": return "Noch keine Abgänge. Füg unten die Abgänge des Verteilers hinzu.";
    case "outlet": return "Hier hängt noch nichts. Steck ein einzelnes Gerät (z. B. Nebelmaschine), eine Gruppe (z. B. eine Traverse) oder eine weitere Unterverteilung an.";
    default: return "";
  }
}

function outletAdder(distro) {
  const avail = suppliedPhases(project, distro);
  let connector = "schuko";
  const countInput = h("input", { type: "number", min: 1, max: 48, value: 1, inputmode: "numeric" });
  const fuseInput = h("input", { type: "number", min: 0, max: 1000, value: CONNECTORS[connector].fuse, inputmode: "numeric" });
  const select = h("select", {
    onchange: e => { connector = e.target.value; fuseInput.value = CONNECTORS[connector].fuse; },
  }, Object.entries(CONNECTORS)
      .filter(([, c]) => avail.length === 3 || c.phases === 1)
      .map(([key, c]) => h("option", { value: key, selected: key === connector }, c.label)));

  return h("div", { class: "adder" },
    h("div", { class: "adder-title" }, "Abgänge hinzufügen"),
    h("p", { class: "muted small" }, "Trag hier ein, welche Steckdosen der Verteiler hat. Für jeden Stecker-Typ einmal: Typ wählen, Anzahl eintragen, „Hinzufügen“ tippen. Beispiel: erst 3x Schuko, dann 1x CEE 16 A rot, dann 1x CEE 32 A rot."),
    h("div", { class: "row-3" },
      field("Typ", select),
      field("Anzahl", countInput),
      field("Absicherung (A)", fuseInput),
    ),
    h("button", {
      class: "btn primary",
      onclick: () => {
        const n = Math.max(1, Math.min(48, parseInt(countInput.value, 10) || 1));
        addOutlets(project, distro.id, connector, n, Number(fuseInput.value) || CONNECTORS[connector].fuse);
        scheduleSave();
        render();
        toast(`${n}x ${CONNECTORS[connector].label} hinzugefügt.`);
      },
    }, "+ Hinzufügen"),
    h("p", { class: "muted small" }, "Einphasige Abgänge (z. B. Schuko) werden reihum auf L1, L2, L3 gelegt. Stimmt das nicht mit der Beschriftung am Verteiler überein, tipp den Abgang oben in der Liste an und ändere die Phase."),
  );
}

function childRow(child) {
  const issues = structureIssues(project, child);
  const err = issues.some(i => i.level === "error") || hasIssuesBelow(project, child.id);
  const count = descendants(project, child.id).length;
  const summary = nodeSummary(project, child);
  return h("li", {},
    h("a", { class: `child-row type-${child.type}`, href: projectHash(project.id, child.id) },
      h("span", { class: `type-chip type-${child.type}` }, typeIcon(child.type, child)),
      h("span", { class: "child-main" },
        h("span", { class: "child-name" }, child.name, err && h("span", { class: "issue-dot" }, "!")),
        h("span", { class: "muted small" },
          [summary, count ? `${count} darunter` : ""].filter(Boolean).join(" · ") || nodeLabel(child)),
      ),
      usePill(child),
      isInPool(child) ? null : phaseBadges(suppliedPhases(project, child)),
      h("span", { class: "chevron" }, "›"),
    ),
  );
}

function addAndOpen(type, parentId) {
  const node = addNode(project, type, parentId);
  scheduleSave();
  flushSave();
  go(projectHash(project.id, node.id));
}

async function addSingleAndOpen(parentId) {
  const parent = getNode(project, parentId);
  const picked = await openDevicePicker({ title: parent ? `Geräte an ${parent.name}` : "Geräte auswählen", known: knownList() });
  if (!picked) return;
  const nodes = addPickedAsNodes(parentId, picked);
  flushSave();
  if (nodes.length === 1) go(projectHash(project.id, nodes[0].id));
  else { render(); toast(`${nodes.length} Einträge angelegt.`); }
}

function deleteNode(node) {
  const below = descendants(project, node.id).length;
  const msg = below
    ? `„${node.name}“ und ${below} Elemente darunter löschen?`
    : `„${node.name}“ löschen?`;
  if (!confirm(msg)) return;
  const parentId = node.parentId;
  removeNode(project, node.id);
  flushSave();
  go(parentId === POOL_ID ? projectHash(project.id) : projectHash(project.id, parentId));
}

// ---------- Speichern und Laden als Datei ----------

const BACKUP_REMIND_DAYS = 14;

function backupReminder(projects) {
  if (!projects.length) return null;
  const last = getLastBackup();
  const days = last ? (Date.now() - new Date(last).getTime()) / 86400000 : Infinity;
  if (days < BACKUP_REMIND_DAYS) return null;
  return h("div", { class: "notice warn backup-reminder" },
    h("span", {}, last
      ? `Deine letzte Komplett-Sicherung ist ${Math.floor(days)} Tage alt.`
      : "Du hast noch keine Komplett-Sicherung gemacht. Werden die Browserdaten gelöscht, sind deine Projekte weg."),
    h("button", { class: "btn small", onclick: exportBackup }, "Jetzt sichern"));
}

function renderBackupSection(projects) {
  const last = getLastBackup();
  return h("section", { class: "templates" },
    h("div", { class: "list-head" }, h("h1", {}, "Sicherung")),
    h("div", { class: "project-card backup-card" },
      h("p", {}, "Speichert alle Projekte und die ganze Bibliothek in einer Datei. Damit kannst du alles auf ein anderes Gerät übertragen oder aufheben."),
      h("p", { class: "muted small" }, last ? `Letzte Komplett-Sicherung: ${formatDate(last)}` : "Noch keine Komplett-Sicherung."),
      h("div", { class: "add-row" },
        h("button", { class: "btn primary", onclick: exportBackup, disabled: !projects.length && !loadLibrary().devices.length && !listTemplates().length }, "💾 Komplett-Sicherung speichern"),
        h("button", { class: "btn", onclick: openFile }, "📂 Datei öffnen"),
      ),
    ),
  );
}

// Datei an den Nutzer geben. Am Handy über das Teilen-Menü (z. B. „In Dateien sichern“, AirDrop),
// sonst als normaler Download.
async function deliverFile(data, name) {
  return deliverBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), name);
}

async function deliverBlob(blob, name) {
  const type = blob.type || "application/octet-stream";
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare && typeof File === "function") {
    const file = new File([blob], name, { type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return true;
      } catch (err) {
        if (err && err.name === "AbortError") return false;
        // sonst: weiter mit normalem Download
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: name, style: "display:none" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

async function exportStecklisten() {
  if (!project) return;
  flushSave();
  toast("PDF wird erstellt …");
  try {
    const { buildStecklisten } = await import("./pdf.js?v=0.15.4");
    const doc = await buildStecklisten(project, computeLoads(project, loadLibrary().devices), APP_VERSION);
    const name = fileName(project.name, "project").replace(/\.json$/, "_Stecklisten.pdf");
    const ok = await deliverBlob(doc.output("blob"), name);
    if (ok) toast("Stecklisten als PDF gespeichert.");
  } catch (err) {
    console.error(err);
    await choose("PDF konnte nicht erstellt werden", err.message || String(err), [{ label: "OK", value: null, primary: true }]);
  }
}

// ---------- Grafisches Schema ----------

let schemaZoom = null;

async function renderSchema() {
  clear(root);
  flushSave();
  const loadsNow = computeLoads(project, loadLibrary().devices);
  root.append(
    topbar({
      title: h("span", {}, `Schema · ${project.name || "Ohne Namen"}`),
      back: projectHash(project.id),
      right: h("div", { class: "topbar-right" },
        h("button", { class: "btn small", onclick: exportSchema }, "📄 PDF (A3)"),
      ),
    }),
  );
  const page = h("div", { class: "schema-page" });
  root.append(page);
  if (!childrenOf(project, null).length) {
    page.append(h("p", { class: "muted" }, "Noch keine Einspeisung angelegt. Lege im Projekt zuerst eine Einspeisung mit Verteilern an."));
    return;
  }
  const myHash = location.hash;
  const { layoutSchema, schemaSvg } = await import("./schema.js?v=0.15.4");
  if (location.hash !== myHash || !page.isConnected) return;
  const layout = layoutSchema(project, loadsNow);
  const holder = h("div", { class: "schema-scroll" });
  holder.innerHTML = schemaSvg(layout);
  const svg = holder.querySelector("svg");
  const baseW = (layout.width + 4) * 3.2;
  const fitZoom = () => Math.min(1, Math.max(0.35, (holder.clientWidth - 8) / baseW));
  const apply = () => {
    svg.setAttribute("width", Math.round(baseW * schemaZoom));
    svg.setAttribute("height", Math.round((layout.height + 4) * 3.2 * schemaZoom));
    zoomLabel.textContent = `${Math.round(schemaZoom * 100)} %`;
  };
  const zoomLabel = h("span", { class: "zoom-label" });
  const step = f => { schemaZoom = Math.min(3, Math.max(0.25, schemaZoom * f)); apply(); };
  page.append(
    h("div", { class: "schema-toolbar" },
      h("button", { class: "btn small", onclick: () => step(1 / 1.25), "aria-label": "Verkleinern" }, "−"),
      zoomLabel,
      h("button", { class: "btn small", onclick: () => step(1.25), "aria-label": "Vergrößern" }, "+"),
      h("button", { class: "btn small", onclick: () => { schemaZoom = fitZoom(); apply(); } }, "Einpassen"),
      h("span", { class: "muted small schema-legend" }, "L1 durchgezogen · L2 gestrichelt · L3 gepunktet. Farbige Linie = einphasiger Abgang."),
    ),
    holder,
  );
  // Handy: nicht winzig starten, lieber seitlich wischen. „Einpassen“ zeigt alles.
  schemaZoom = Math.max(fitZoom(), Math.min(1, 0.6));
  apply();
}

async function exportSchema() {
  if (!project) return;
  flushSave();
  toast("PDF wird erstellt …");
  try {
    const [{ layoutSchema, buildSchemaPdf }, { loadJsPDF }] = await Promise.all([
      import("./schema.js?v=0.15.4"), import("./pdf.js?v=0.15.4"),
    ]);
    const layout = layoutSchema(project, computeLoads(project, loadLibrary().devices));
    const doc = await buildSchemaPdf(project, layout, APP_VERSION, loadJsPDF);
    const name = fileName(project.name, "project").replace(/\.json$/, "_Schema.pdf");
    const ok = await deliverBlob(doc.output("blob"), name);
    if (ok) toast("Schema als PDF gespeichert.");
  } catch (err) {
    console.error(err);
    await choose("PDF konnte nicht erstellt werden", err.message || String(err), [{ label: "OK", value: null, primary: true }]);
  }
}

async function exportProject(p) {
  if (!p) return;
  const ok = await deliverFile(buildProjectFile(p, APP_VERSION), fileName(p.name, "project"));
  if (ok) toast(`„${p.name}“ als Datei gespeichert.`);
}

async function exportLibrary() {
  const ok = await deliverFile(buildLibraryFile(loadLibrary(), listTemplates(), APP_VERSION), fileName("PowerPlaner", "library"));
  if (ok) toast("Bibliothek als Datei gespeichert.");
}

async function exportBackup() {
  const projects = listProjects().map(p => loadProject(p.id)).filter(Boolean);
  const ok = await deliverFile(buildBackupFile(projects, loadLibrary(), listTemplates(), APP_VERSION), fileName("PowerPlaner", "backup"));
  if (ok) {
    setLastBackup();
    toast(`Komplett-Sicherung gespeichert: ${projects.length} Projekte und die Bibliothek.`);
    render();
  }
}

function openFile() {
  const input = h("input", { type: "file", accept: ".json,application/json", style: "display:none" });
  input.addEventListener("change", async () => {
    const file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    try {
      const parsed = parseFile(await file.text());
      await importParsed(parsed);
    } catch (err) {
      await choose("Datei lässt sich nicht öffnen", err.message || String(err), [{ label: "OK", value: null, primary: true }]);
    }
  });
  document.body.append(input);
  input.click();
}

async function importParsed(data) {
  const summary = [];
  if (data.kind === "project") {
    let p = data.projects[0];
    if (loadProject(p.id)) {
      const how = await choose("Projekt gibt es schon",
        `„${p.name}“ ist schon in diesem Browser. Soll es durch die Version aus der Datei ersetzt werden, oder als zusätzliche Kopie dazukommen?`,
        [{ label: "Ersetzen", value: "replace", primary: true }, { label: "Als Kopie hinzufügen", value: "copy" }, { label: "Abbrechen", value: null }]);
      if (!how) return;
      if (how === "copy") p = asCopy(p);
    }
    saveProject(p);
    project = null;
    go(projectHash(p.id));
    toast(`„${p.name}“ geöffnet.`);
    return;
  }

  if (data.kind === "backup" && data.projects.length) {
    const existing = data.projects.filter(p => loadProject(p.id));
    let mode = "replace";
    if (existing.length) {
      mode = await choose("Sicherung öffnen",
        `Die Datei enthält ${data.projects.length} Projekte, davon ${existing.length} schon in diesem Browser. Was soll mit diesen passieren?`,
        [{ label: "Durch Datei ersetzen", value: "replace", primary: true }, { label: "Behalten, Datei-Version als Kopie", value: "copy" },
         { label: "Behalten, nur neue übernehmen", value: "skip" }, { label: "Abbrechen", value: null }]);
      if (!mode) return;
    }
    let added = 0, replaced = 0, copied = 0, skipped = 0;
    for (const p of data.projects) {
      const exists = !!loadProject(p.id);
      if (!exists) { saveProject(p); added++; }
      else if (mode === "replace") { saveProject(p); replaced++; }
      else if (mode === "copy") { saveProject(asCopy(p)); copied++; }
      else skipped++;
    }
    const pr = k => `${k} ${k === 1 ? "Projekt" : "Projekte"}`;
    summary.push([added && `${pr(added)} neu`, replaced && `${pr(replaced)} ersetzt`, copied && `${pr(copied)} als Kopie`, skipped && `${pr(skipped)} übersprungen`].filter(Boolean).join(", "));
  }

  if (data.library) {
    const lib = mergeLibrary(loadLibrary(), data.library);
    saveLibrary(lib.library);
    const tpl = mergeTemplates(listTemplates(), data.templates);
    replaceTemplates(tpl.templates);
    const parts = [];
    if (lib.added) parts.push(`${lib.added} ${lib.added === 1 ? "Gerät" : "Geräte"} neu`);
    if (lib.updated) parts.push(`${lib.updated} ${lib.updated === 1 ? "Gerät" : "Geräte"} aktualisiert`);
    if (tpl.added) parts.push(`${tpl.added} Verteiler neu`);
    if (tpl.updated) parts.push(`${tpl.updated} Verteiler aktualisiert`);
    summary.push("Bibliothek: " + (parts.join(", ") || "keine Änderungen"));
  }
  render();
  await choose("Datei geöffnet", summary.filter(Boolean).join(". ") + ".", [{ label: "OK", value: true, primary: true }]);
}

// Einfaches Auswahlfenster mit Knöpfen. Liefert den Wert des gewählten Knopfs.
function choose(title, text, options) {
  return new Promise(resolve => {
    const close = value => { backdrop.remove(); resolve(value); };
    const backdrop = h("div", { class: "modal-backdrop", onclick: e => { if (e.target === backdrop) close(null); } },
      h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title },
        h("h2", {}, title),
        h("p", {}, text),
        h("div", { class: "modal-actions" },
          options.map(o => h("button", { class: "btn" + (o.primary ? " primary" : ""), onclick: () => close(o.value) }, o.label))),
      ));
    backdrop.addEventListener("keydown", e => { if (e.key === "Escape") close(null); });
    document.body.append(backdrop);
    backdrop.querySelector("button").focus();
  });
}

// ---------- Bibliothek ----------

function libraryTabs(tab) {
  return h("div", { class: "tabs", role: "tablist" },
    h("a", { class: "tab" + (tab === "devices" ? " active" : ""), href: "#/bib/geraete", role: "tab" }, "Geräte"),
    h("a", { class: "tab" + (tab === "distros" ? " active" : ""), href: "#/bib/verteiler", role: "tab" }, "Meine Verteiler"),
  );
}

function renderLibrary(tab) {
  clear(root);
  root.append(
    topbar({ title: "Bibliothek", back: "#/" }),
    h("main", { class: "page" },
      libraryTabs(tab),
      tab === "devices" ? renderLibraryDevices() : renderLibraryDistros(),
      h("div", { class: "danger-zone" },
        h("button", { class: "btn", onclick: exportLibrary }, "💾 Bibliothek als Datei speichern"),
        h("button", { class: "btn", onclick: openFile }, "📂 Datei öffnen"),
      ),
      h("p", { class: "muted small" }, "Die Datei enthält alle Geräte und alle deine Verteiler. Beim Öffnen werden gleichnamige Einträge aktualisiert, neue kommen dazu. Es wird nichts gelöscht."),
    ),
  );
}

let libFilter = "";

function renderLibraryDevices() {
  const lib = loadLibrary();
  const save = rerender => { saveLibrary(lib); if (rerender) render(); };
  const q = libFilter.trim().toLowerCase();
  const list = sortLibrary(lib.devices).filter(d => !q || libraryDisplayName(d).toLowerCase().includes(q));

  const man = h("input", { type: "text", placeholder: "Hersteller", "aria-label": "Hersteller" });
  const name = h("input", { type: "text", placeholder: "Modell / Name", "aria-label": "Name" });
  const watts = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "Watt (max.)", "aria-label": "Watt" });
  const cat = h("select", { "aria-label": "Kategorie" }, CATEGORIES.map(c => h("option", { value: c }, c)));
  const add = () => {
    if (!name.value.trim()) { name.focus(); return; }
    if (!watts.value) { watts.focus(); toast("Bitte die maximale Leistung in Watt eintragen."); return; }
    const nd = createLibraryDevice({ manufacturer: man.value, name: name.value, watts: watts.value });
    nd.category = cat.value;
    lib.devices.push(nd);
    save(true);
    toast("Gerät gespeichert.");
    setTimeout(() => document.querySelector(".lib-adder input")?.focus(), 0);
  };
  [man, name, watts].forEach(el => el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } }));

  const search = h("input", { type: "search", placeholder: "Suchen …", value: libFilter, "aria-label": "Suchen",
    oninput: e => {
      libFilter = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = document.querySelector(".lib-search");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    } });
  search.classList.add("lib-search");

  return h("div", { class: "library" },
    h("p", { class: "muted" }, "Gerätetypen mit ihrer maximalen Leistung laut Datenblatt. In einer Gruppe wählst du sie dann beim Eintippen aus, die Watt kommen automatisch mit."),
    h("p", { class: "muted small" }, "Freiwillig je Stück: „FI mA“ = Ableitstrom laut Datenblatt (warnt, wenn an einem FI-Abgang zu viel zusammenkommt). „Anlauf A“ = Einschaltstrom (warnt, wenn beim gleichzeitigen Einschalten die Sicherung fliegen kann). Leer = unbekannt, dann wird nicht gewarnt."),
    starterCard(lib),
    h("div", { class: "adder lib-adder" },
      h("div", { class: "adder-title" }, "Neues Gerät"),
      h("div", { class: "row-3 lib-row" }, man, name, watts),
      field("Kategorie", cat),
      h("button", { class: "btn primary", onclick: add }, "+ In Bibliothek speichern"),
    ),
    lib.devices.length > 6 && search,
    list.length
      ? h("div", { class: "lib-list" }, list.map(d => h("div", { class: "lib-item" },
          h("input", { type: "text", value: d.manufacturer, placeholder: "Hersteller", "aria-label": "Hersteller",
            onchange: e => { d.manufacturer = e.target.value.trim(); save(); } }),
          h("input", { type: "text", value: d.name, class: "lib-name", "aria-label": "Name",
            onchange: e => { d.name = e.target.value.trim() || d.name; save(); } }),
          h("label", { class: "dev-num" }, h("span", {}, "Watt"),
            h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: d.watts,
              onchange: e => { d.watts = Math.max(0, Number(e.target.value) || 0); save(); } })),
          h("label", { class: "dev-num", title: "Ableitstrom je Stück in mA, für die FI-Warnung. Leer lassen, wenn unbekannt." }, h("span", {}, "FI mA"),
            h("input", { type: "number", min: 0, step: 0.1, inputmode: "decimal", value: d.leakageMa ?? "", placeholder: "–",
              onchange: e => { d.leakageMa = optNumber(e.target.value); save(); } })),
          h("label", { class: "dev-num", title: "Einschaltstrom (Spitze) je Stück in A, für die Sicherungs-Warnung. Leer lassen, wenn unbekannt." }, h("span", {}, "Anlauf A"),
            h("input", { type: "number", min: 0, step: 1, inputmode: "decimal", value: d.inrushA ?? "", placeholder: "–",
              onchange: e => { d.inrushA = optNumber(e.target.value); save(); } })),
          h("button", { class: "icon-del", title: "Löschen", "aria-label": "Gerät löschen", onclick: () => {
            if (!confirm(`„${libraryDisplayName(d)}“ aus der Bibliothek löschen? In Projekten bleibt es mit seinen Watt erhalten.`)) return;
            lib.devices = lib.devices.filter(x => x.id !== d.id); save(true);
          } }, "×"),
          h("div", { class: "lib-note muted small" },
            h("select", { class: "lib-cat", "aria-label": "Kategorie", onchange: e => { d.category = e.target.value; save(); } },
              CATEGORIES.map(c => h("option", { value: c, selected: categoryOf(d) === c }, c))),
            h("button", { class: "fav-inline" + (d.favorite ? " on" : ""), title: "Favorit", "aria-label": "Favorit", "aria-pressed": d.favorite ? "true" : "false",
              onclick: () => { d.favorite = !d.favorite; save(true); } }, d.favorite ? "★ Favorit" : "☆ Favorit"),
            d.note ? h("span", {}, noteWithLink(d.note)) : null),
        )))
      : h("div", { class: "empty" }, h("p", {}, q ? "Nichts gefunden." : "Noch keine Geräte in der Bibliothek.")),
  );
}

// Startliste: gängige Geräte mit Werten aus Herstellerdatenblättern (js/starter-devices.js).
function starterCard(lib) {
  const key = d => `${(d.manufacturer || "").trim()} ${(d.name || "").trim()}`.trim().toLowerCase();
  const have = new Set(lib.devices.map(key));
  const card = h("div", { class: "notice info starter-card" },
    h("p", {}, "Startliste: gängige Scheinwerfer (Robe, Ayrton, GLP, Chauvet, Martin) und Ton (L-Acoustics, RCF) mit Leistung laut Herstellerdatenblatt."),
    h("button", { class: "btn small", onclick: async () => {
      const { STARTER_DEVICES } = await import("./starter-devices.js?v=0.15.4");
      const fresh = STARTER_DEVICES.filter(d => !have.has(key(d)));
      if (!fresh.length) { toast("Die Startliste ist schon komplett in deiner Bibliothek."); return; }
      for (const d of fresh) {
        const t = createLibraryDevice(d);
        t.estimated = !!d.estimated;
        t.category = d.category || "";
        lib.devices.push(t);
      }
      saveLibrary(lib); render();
      toast(`${fresh.length} Geräte aus der Startliste übernommen. Eigene Einträge wurden nicht verändert.`);
    } }, "📥 Startliste laden"),
  );
  return card;
}

function noteWithLink(note) {
  const m = String(note).match(/https?:\/\/\S+/);
  if (!m) return note;
  const [before, after] = [note.slice(0, m.index), note.slice(m.index + m[0].length)];
  return [before, h("a", { href: m[0], target: "_blank", rel: "noopener" }, "Datenblatt"), after];
}

function renderLibraryDistros() {
  const tpls = listTemplates();
  return h("div", { class: "library" },
    h("p", { class: "muted" }, "Deine Stromverteiler mit Eingang, Absicherung und allen Abgängen. In einem Projekt steckst du sie dann mit einem Tipp an eine Einspeisung oder einen Abgang."),
    h("div", { class: "notice info starter-card" },
      h("p", {}, "Fertige Verteiler nach Herstellerangaben (INDU Eventmaster EVM). Werden als eigene Verteiler angelegt, du kannst sie danach anpassen."),
      h("button", { class: "btn small", onclick: async () => {
        const { STARTER_DISTROS } = await import("./starter-distros.js?v=0.15.4");
        const have = new Set(tpls.map(t => t.name.toLowerCase()));
        const fresh = STARTER_DISTROS.filter(t => !have.has(t.name.toLowerCase()));
        if (!fresh.length) { toast("Die fertigen Verteiler sind schon alle da."); return; }
        for (const t of fresh) saveTemplate({ ...JSON.parse(JSON.stringify(t)), id: createTemplate().id, updatedAt: new Date().toISOString() });
        render();
        toast(`${fresh.length} Verteiler übernommen.`);
      } }, "📥 INDU-Verteiler laden"),
    ),
    h("div", { class: "add-row" },
      h("button", { class: "btn primary", onclick: () => {
        const t = createTemplate(`Verteiler ${tpls.length + 1}`);
        saveTemplate(t);
        go(`#/bib/verteiler/${t.id}`);
      } }, "+ Neuer Verteiler"),
    ),
    tpls.length
      ? h("ul", { class: "project-list" }, tpls.map(t => h("li", { class: "project-card" },
          h("a", { class: "project-main", href: `#/bib/verteiler/${t.id}` },
            h("strong", {}, t.name),
            h("span", { class: "muted" }, templateSummary(t)),
            t.note && h("span", { class: "muted small" }, t.note.replace(/\s*Quelle: https?:\/\/\S+/, ""))),
          h("div", { class: "project-actions" },
            h("button", { class: "btn small", onclick: () => {
              const copy = { ...JSON.parse(JSON.stringify(t)), id: createTemplate().id, name: t.name + " (Kopie)" };
              saveTemplate(copy); render();
            } }, "Duplizieren"),
            h("button", { class: "btn small danger", onclick: () => {
              if (confirm(`„${t.name}“ löschen? Projekte, in denen er schon steckt, bleiben unverändert.`)) { deleteTemplate(t.id); render(); }
            } }, "Löschen")),
        )))
      : h("div", { class: "empty" }, h("p", {}, "Noch keine Verteiler angelegt.")),
  );
}

function renderTemplateEditor(id) {
  const tpl = getTemplate(id);
  if (!tpl) { go("#/bib/verteiler"); return; }
  const save = rerender => { tpl.updatedAt = new Date().toISOString(); saveTemplate(tpl); if (rerender) render(); };
  const single = CONNECTORS[tpl.connector] && CONNECTORS[tpl.connector].phases === 1;
  const avail = templatePhases(tpl);

  clear(root);
  root.append(
    topbar({ title: tpl.name || "Verteiler", back: "#/bib/verteiler",
      right: h("span", { class: "save-state" }, "Gespeichert") }),
    h("main", { class: "page" },
      h("nav", { class: "breadcrumb" },
        h("a", { href: "#/bib/verteiler" }, "Meine Verteiler"), h("span", { class: "sep" }, "›"),
        h("span", { class: "current" }, tpl.name)),
      h("div", { class: "form" },
        field("Name", h("input", { type: "text", class: "big", value: tpl.name,
          oninput: e => { tpl.name = e.target.value; save(); document.querySelector(".topbar-title").textContent = tpl.name; } })),
        h("div", { class: "row-2" },
          field("Eingang", h("select", { onchange: e => { tpl.connector = e.target.value; tpl.fuse = CONNECTORS[tpl.connector].fuse; save(true); } },
            Object.entries(CONNECTORS).map(([k, c]) => h("option", { value: k, selected: tpl.connector === k }, c.label)))),
          numberField("Absicherung (A)", tpl.fuse, v => { tpl.fuse = v; save(); }, { min: 0, max: 1000, step: 1 }),
        ),
        textArea("Notiz (z. B. Inventarnummer)", tpl.note, v => { tpl.note = v; save(); }),
      ),
      h("section", { class: "children" },
        h("div", { class: "section-head" }, h("h2", {}, `Abgänge (${tpl.outlets.length})`)),
        tpl.outlets.length
          ? h("div", { class: "device-list" }, tpl.outlets.map((o, i) => templateOutletRow(tpl, o, i, avail, save)))
          : h("p", { class: "muted" }, "Noch keine Abgänge."),
        templateOutletAdder(tpl, single, save),
      ),
      h("div", { class: "danger-zone" },
        h("a", { class: "btn", href: "#/bib/verteiler" }, "Fertig"),
        h("button", { class: "btn small danger", onclick: () => {
          if (confirm(`„${tpl.name}“ löschen?`)) { deleteTemplate(tpl.id); go("#/bib/verteiler"); }
        } }, "Verteiler löschen")),
    ),
  );
}

function templateOutletRow(tpl, o, i, avail, save) {
  const isSingle = CONNECTORS[o.connector] && CONNECTORS[o.connector].phases === 1;
  return h("div", { class: "outlet-row" },
    h("input", { type: "text", class: "dev-name", value: o.name, "aria-label": "Name des Abgangs",
      oninput: e => { o.name = e.target.value; save(); } }),
    h("label", { class: "dev-circuit" }, h("span", {}, "Typ"),
      h("select", { onchange: e => { o.connector = e.target.value; o.fuse = CONNECTORS[o.connector].fuse; save(true); } },
        Object.entries(CONNECTORS).map(([k, c]) => h("option", { value: k, selected: o.connector === k }, c.label)))),
    h("label", { class: "dev-num" }, h("span", {}, "Absicherung (A)"),
      h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: o.fuse,
        onchange: e => { o.fuse = Number(e.target.value) || 0; save(); } })),
    h("div", { class: "dev-phase" }, h("span", {}, "Phase"),
      isSingle
        ? h("div", { class: "phase-picker small" }, ["L1", "L2", "L3"].map(p => h("button", {
            type: "button", class: `phase-btn ${p.toLowerCase()}` + (o.phase === p ? " active" : ""),
            disabled: !avail.includes(p), onclick: () => { o.phase = p; save(true); } }, p)))
        : phaseBadges(["L1", "L2", "L3"], false)),
    h("button", { class: "icon-del", title: "Abgang löschen", "aria-label": "Abgang löschen", onclick: () => {
      tpl.outlets.splice(i, 1); save(true);
    } }, "×"),
  );
}

function templateOutletAdder(tpl, single, save) {
  let connector = "schuko";
  const count = h("input", { type: "number", min: 1, max: 48, value: 1, inputmode: "numeric" });
  const fuse = h("input", { type: "number", min: 0, max: 1000, value: 16, inputmode: "numeric" });
  const select = h("select", { onchange: e => { connector = e.target.value; fuse.value = CONNECTORS[connector].fuse; } },
    Object.entries(CONNECTORS).filter(([, c]) => !single || c.phases === 1)
      .map(([k, c]) => h("option", { value: k, selected: k === connector }, c.label)));
  return h("div", { class: "adder" },
    h("div", { class: "adder-title" }, "Abgänge hinzufügen"),
    h("p", { class: "muted small" }, "Für jeden Stecker-Typ einmal: Typ wählen, Anzahl eintragen, „Hinzufügen“. Einphasige Abgänge kommen reihum auf L1, L2, L3. Pass die Phase danach an die Beschriftung am Verteiler an."),
    h("div", { class: "row-3" }, field("Typ", select), field("Anzahl", count), field("Absicherung (A)", fuse)),
    h("button", { class: "btn primary", onclick: () => {
      const n = Math.max(1, Math.min(48, parseInt(count.value, 10) || 1));
      addTemplateOutlets(tpl, connector, n, Number(fuse.value) || CONNECTORS[connector].fuse);
      save(true);
      toast(`${n}x ${CONNECTORS[connector].label} hinzugefügt.`);
    } }, "+ Hinzufügen"),
  );
}

// ---------- Formular-Helfer ----------

function field(label, control, hint) {
  return h("label", { class: "field" }, h("span", { class: "field-label" }, label), control, hint);
}

function textField(label, value, onInput, opts = {}) {
  return field(label, h("input", {
    type: "text", value: value || "", class: opts.big ? "big" : "",
    oninput: e => onInput(e.target.value),
  }));
}

function textArea(label, value, onInput) {
  return field(label, h("textarea", { rows: 2, oninput: e => onInput(e.target.value) }, value || ""));
}

function numberField(label, value, onChange, opts = {}) {
  return field(label, h("input", {
    type: "number", inputmode: "decimal", value: value ?? "", min: opts.min, max: opts.max, step: opts.step,
    onchange: e => {
      let v = parseFloat(String(e.target.value).replace(",", "."));
      if (isNaN(v)) return;
      if (opts.min !== undefined) v = Math.max(opts.min, v);
      if (opts.max !== undefined) v = Math.min(opts.max, v);
      if (String(v) !== e.target.value) e.target.value = v;
      onChange(v);
    },
  }));
}

function percentField(label, fraction, onChange) {
  return field(label + " (%)", h("input", {
    type: "number", inputmode: "numeric", min: 1, max: 100, step: 1, value: Math.round((fraction ?? 0) * 100),
    onchange: e => {
      const v = parseFloat(e.target.value);
      if (!isNaN(v)) onChange(Math.min(100, Math.max(1, v)) / 100);
    },
  }));
}

render();
registerServiceWorker();
