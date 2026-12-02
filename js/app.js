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
} from "./model.js?v=0.1.1";
import { listProjects, loadProject, saveProject, deleteProject, storageAvailable } from "./storage.js?v=0.1.1";
import { h, clear, phaseBadges, formatDate } from "./dom.js?v=0.1.1";

const APP_VERSION = "0.1.1";
const root = document.getElementById("app");

let project = null;      // aktuell geöffnetes Projekt
let saveTimer = null;
let treeOpen = false;    // Handy: Baum-Übersicht eingeblendet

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
    return { view: "project", projectId: parts[1], nodeId: parts[2] === "n" ? parts[3] : null };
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
  renderedHash = location.hash;
  const route = parseRoute();
  if (saveTimer) flushSave();
  if (route.view === "project") {
    if (!project || project.id !== route.projectId) project = loadProject(route.projectId);
    if (!project) { go("#/"); return; }
    const node = route.nodeId ? getNode(project, route.nodeId) : null;
    if (route.nodeId && !node) { go(projectHash(project.id)); return; }
    renderProject(node);
  } else {
    project = null;
    renderList();
  }
  window.scrollTo(0, 0);
}

// ---------- Kopfzeile ----------

function topbar({ title, back, right }) {
  return h("header", { class: "topbar" },
    back ? h("a", { class: "icon-btn", href: back, "aria-label": "Zurück" }, "‹") : h("span", { class: "logo" }, "⚡"),
    h("div", { class: "topbar-title" }, title),
    right || h("span", { class: "version" }, "v" + APP_VERSION),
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
      h("div", { class: "list-head" },
        h("h1", {}, "Projekte"),
        h("button", { class: "btn primary", onclick: newProject }, "+ Neues Projekt"),
      ),
      projects.length === 0
        ? h("div", { class: "empty" },
            h("p", {}, "Noch keine Projekte."),
            h("p", { class: "muted" }, "Leg ein Projekt an und bau darin dein Stromnetz auf: Einspeisung, Unterverteilungen, Abgänge und Gruppen."))
        : h("ul", { class: "project-list" }, projects.map(projectCard)),
      h("p", { class: "muted small footer-note" },
        "Alle Daten bleiben nur in diesem Browser auf diesem Gerät. Export als Datei kommt in Schritt 5."),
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
  const parent = node ? (node.parentId ? projectHash(project.id, node.parentId) : projectHash(project.id)) : "#/";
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
      h("span", { class: "tree-type" }, typeIcon(node.type)),
      h("span", { class: "tree-name" }, node.name),
      err && h("span", { class: "issue-dot", title: "Problem" }, "!"),
      phaseBadges(suppliedPhases(project, node)),
    ),
    kids.length ? h("ul", {}, kids.map(k => treeItem(k, selected))) : null,
  );
}

function typeIcon(type) {
  return { feed: "E", distro: "V", outlet: "A", group: "G" }[type] || "?";
}

function refreshTree() {
  const tree = document.getElementById("tree");
  if (!tree) return;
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
      h("p", { class: "muted small" }, "Werden ab Schritt 3 für die Lastberechnung genutzt."),
      h("div", { class: "row-2" },
        numberField("Spannung pro Phase (V)", s.voltage, v => { s.voltage = v; scheduleSave(); }, { min: 100, max: 400, step: 1 }),
        numberField("Leistungsfaktor cos φ", s.cosPhi, v => { s.cosPhi = v; scheduleSave(); }, { min: 0.5, max: 1, step: 0.01 }),
        percentField("Gleichzeitigkeit", s.simultaneity, v => { s.simultaneity = v; scheduleSave(); }),
        percentField("Warnung ab Auslastung", s.reserve, v => { s.reserve = v; scheduleSave(); }),
        percentField("Schieflast-Warnung ab", s.imbalance, v => { s.imbalance = v; scheduleSave(); }),
      ),
    ),

    h("div", { class: "danger-zone" },
      h("a", { class: "btn", href: "#/" }, "Zur Projektliste"),
    ),
  );
}

// ---------- Element-Detail ----------

function renderNodeDetail(node) {
  const type = NODE_TYPES[node.type];
  const issues = structureIssues(project, node);
  const supplied = suppliedPhases(project, node);

  return h("div", { class: `detail type-${node.type}` },
    h("div", { class: "detail-head" },
      h("span", { class: `type-label type-${node.type}` }, type.label),
      h("span", { class: "head-phases" }, node.type === "group" ? "Nutzbar:" : "Liefert:", phaseBadges(supplied, false)),
    ),
    issues.length > 0 && h("ul", { class: "issues" },
      issues.map(i => h("li", { class: `notice ${i.level}` }, i.text))),
    h("div", { class: "form" }, nodeFields(node)),
    renderChildren(node),
    h("div", { class: "danger-zone" },
      h("button", { class: "btn small", onclick: () => { moveNode(project, node.id, -1); scheduleSave(); render(); } }, "↑ Nach oben"),
      h("button", { class: "btn small", onclick: () => { moveNode(project, node.id, 1); scheduleSave(); render(); } }, "↓ Nach unten"),
      h("button", { class: "btn small danger", onclick: () => deleteNode(node) }, `${type.label} löschen`),
    ),
  );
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
        class: `phase-btn ${p.toLowerCase()}` + (node.phase === p ? " active" : ""),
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
        nameField,
        field("Phasen an dieser Gruppe",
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
        h("div", { class: "notice info" }, "Geräte und Stromkreise trägst du hier ab Schritt 2 ein."),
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
      : h("div", { class: "add-row" },
          allowed.includes("distro") && h("button", { class: "btn", onclick: () => addAndOpen("distro", node.id) }, "+ Unterverteilung"),
          allowed.includes("group") && h("button", { class: "btn", onclick: () => addAndOpen("group", node.id) }, "+ Gruppe"),
        ),
  );
}

function emptyText(type) {
  switch (type) {
    case "feed": return "Hier hängt noch nichts. Leg eine Unterverteilung an oder häng eine Gruppe direkt an die Einspeisung.";
    case "distro": return "Noch keine Abgänge. Füg unten die Abgänge des Verteilers hinzu.";
    case "outlet": return "Hier hängt noch nichts. Häng eine Gruppe (z. B. eine Traverse) oder eine weitere Unterverteilung an.";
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
      },
    }, "+ Hinzufügen"),
    h("p", { class: "muted small" }, "Einphasige Abgänge werden reihum auf L1, L2, L3 gelegt. Pass die Phase danach an, so wie sie auf dem Verteiler beschriftet ist."),
  );
}

function childRow(child) {
  const issues = structureIssues(project, child);
  const err = issues.some(i => i.level === "error") || hasIssuesBelow(project, child.id);
  const count = descendants(project, child.id).length;
  const summary = nodeSummary(project, child);
  return h("li", {},
    h("a", { class: `child-row type-${child.type}`, href: projectHash(project.id, child.id) },
      h("span", { class: `type-chip type-${child.type}` }, typeIcon(child.type)),
      h("span", { class: "child-main" },
        h("span", { class: "child-name" }, child.name, err && h("span", { class: "issue-dot" }, "!")),
        h("span", { class: "muted small" },
          [summary, count ? `${count} darunter` : ""].filter(Boolean).join(" · ") || NODE_TYPES[child.type].label),
      ),
      phaseBadges(suppliedPhases(project, child)),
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

function deleteNode(node) {
  const below = descendants(project, node.id).length;
  const msg = below
    ? `„${node.name}“ und ${below} Elemente darunter löschen?`
    : `„${node.name}“ löschen?`;
  if (!confirm(msg)) return;
  const parentId = node.parentId;
  removeNode(project, node.id);
  flushSave();
  go(projectHash(project.id, parentId));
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
      const v = parseFloat(String(e.target.value).replace(",", "."));
      if (!isNaN(v)) onChange(v);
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
