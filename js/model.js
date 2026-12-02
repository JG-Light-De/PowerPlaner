// PowerPlaner – Datenmodell.
// Dieser Teil kennt keine Oberfläche. Er beschreibt, wie ein Projekt aufgebaut ist,
// und enthält alle Regeln dazu. Rechnung, PDF, Schema und Capture-Import bauen später hierauf auf.

export const SCHEMA_VERSION = 1;
export const PHASES = ["L1", "L2", "L3"];

// Stecker- bzw. Abgangstypen (Frage 3 im Plan).
// phases: 1 = einphasig (liegt auf genau einer Phase), 3 = dreiphasig.
export const CONNECTORS = {
  schuko:   { label: "Schuko 16 A",               short: "Schuko",     phases: 1, fuse: 16 },
  cee16b:   { label: "CEE 16 A blau (1-phasig)",  short: "CEE 16 blau", phases: 1, fuse: 16 },
  cee16r:   { label: "CEE 16 A rot",              short: "CEE 16",     phases: 3, fuse: 16 },
  cee32r:   { label: "CEE 32 A rot",              short: "CEE 32",     phases: 3, fuse: 32 },
  cee63r:   { label: "CEE 63 A rot",              short: "CEE 63",     phases: 3, fuse: 63 },
  cee125r:  { label: "CEE 125 A rot",             short: "CEE 125",    phases: 3, fuse: 125 },
  powerlock:{ label: "Powerlock",                 short: "Powerlock",  phases: 3, fuse: 400 },
  multicore:{ label: "Multicore (6 Kreise)",      short: "Multicore",  phases: 3, fuse: 16 },
  other1:   { label: "Sonstiges, 1-phasig",       short: "Sonstiges",  phases: 1, fuse: 16 },
  other3:   { label: "Sonstiges, 3-phasig",       short: "Sonstiges",  phases: 3, fuse: 32 },
};

export const CHARACTERISTICS = ["", "B", "C", "D"];

// Ebenen des Stromnetz-Baums und was jeweils darunter hängen darf.
export const NODE_TYPES = {
  feed:   { label: "Einspeisung",     plural: "Einspeisungen",     children: ["distro", "group"] },
  distro: { label: "Unterverteilung", plural: "Unterverteilungen", children: ["outlet"] },
  outlet: { label: "Abgang",          plural: "Abgänge",           children: ["distro", "group"] },
  group:  { label: "Gruppe",          plural: "Gruppen",           children: [] },
};

export const DEFAULT_SETTINGS = {
  voltage: 230,        // Volt pro Phase
  cosPhi: 0.9,         // Leistungsfaktor (Frage 6)
  simultaneity: 1.0,   // Gleichzeitigkeitsfaktor (Frage 7)
  reserve: 0.8,        // Warnung ab 80 % der Absicherung (Frage 9)
  imbalance: 0.2,      // Schieflast-Warnung ab 20 % der Absicherung (Frage 10)
};

export function uid(prefix = "n") {
  const rnd = (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return prefix + "_" + rnd;
}

export function createProject(name = "Neues Projekt") {
  const now = new Date().toISOString();
  return {
    schema: SCHEMA_VERSION,
    id: uid("p"),
    name,
    date: "",
    location: "",
    note: "",
    createdAt: now,
    updatedAt: now,
    settings: { ...DEFAULT_SETTINGS },
    nodes: [],
  };
}

// Bringt ein geladenes Projekt (z. B. aus einer älteren Version) auf den aktuellen Stand.
export function normalizeProject(p) {
  const project = { ...createProject(), ...p };
  project.settings = { ...DEFAULT_SETTINGS, ...(p.settings || {}) };
  project.nodes = (p.nodes || []).map(n => ({ ...defaultsFor(n.type), ...n }));
  project.schema = SCHEMA_VERSION;
  return project;
}

function defaultsFor(type) {
  switch (type) {
    case "feed":   return { connector: "cee63r", fuse: 63, phase: "L1", note: "" };
    case "distro": return { connector: "cee32r", fuse: 32, note: "" };
    case "outlet": return { connector: "schuko", fuse: 16, phase: "L1", characteristic: "", rcd: false, note: "" };
    case "group":  return { phases: [...PHASES], note: "", circuits: [] };
    default:       return {};
  }
}

// ---------- Baum-Abfragen ----------

export function getNode(project, id) {
  return project.nodes.find(n => n.id === id) || null;
}

export function childrenOf(project, parentId) {
  return project.nodes
    .filter(n => n.parentId === parentId)
    .sort((a, b) => a.order - b.order);
}

export function ancestors(project, node) {
  const list = [];
  let cur = node && node.parentId ? getNode(project, node.parentId) : null;
  while (cur) {
    list.unshift(cur);
    cur = cur.parentId ? getNode(project, cur.parentId) : null;
  }
  return list;
}

export function descendants(project, id) {
  const out = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    for (const c of project.nodes.filter(n => n.parentId === cur)) {
      out.push(c);
      stack.push(c.id);
    }
  }
  return out;
}

export function connectorPhaseCount(node) {
  const c = CONNECTORS[node.connector];
  return c ? c.phases : 3;
}

// Welche Phasen liefert ein Knoten an alles, was darunter hängt?
export function suppliedPhases(project, node) {
  if (!node) return [...PHASES];
  const parent = node.parentId ? getNode(project, node.parentId) : null;
  const fromParent = parent ? suppliedPhases(project, parent) : [...PHASES];
  switch (node.type) {
    case "feed":
      return connectorPhaseCount(node) === 1 ? [node.phase || "L1"] : [...PHASES];
    case "distro":
      if (connectorPhaseCount(node) === 1 && fromParent.length > 1) return [fromParent[0]];
      return fromParent;
    case "outlet":
      if (connectorPhaseCount(node) === 1) {
        return fromParent.includes(node.phase) ? [node.phase] : [];
      }
      return fromParent.length === 3 ? fromParent : [];
    case "group":
      return PHASES.filter(ph => (node.phases || []).includes(ph) && fromParent.includes(ph));
    default:
      return fromParent;
  }
}

// Phasen, die am Elternknoten anliegen (für Auswahllisten).
export function parentPhases(project, node) {
  const parent = node.parentId ? getNode(project, node.parentId) : null;
  return parent ? suppliedPhases(project, parent) : [...PHASES];
}

// ---------- Hinweise zur Struktur (noch ohne Lastrechnung) ----------

export function structureIssues(project, node) {
  const issues = [];
  const parent = node.parentId ? getNode(project, node.parentId) : null;
  const avail = parentPhases(project, node);

  if (node.type === "outlet") {
    if (connectorPhaseCount(node) === 1 && !avail.includes(node.phase)) {
      issues.push({ level: "error", text: `Phase ${node.phase} liegt am Verteiler nicht an.` });
    }
    if (connectorPhaseCount(node) === 3 && avail.length < 3) {
      issues.push({ level: "error", text: "Dreiphasiger Abgang an einem einphasigen Verteiler ist nicht möglich." });
    }
  }
  if (node.type === "distro" && connectorPhaseCount(node) === 3 && avail.length < 3) {
    issues.push({ level: "error", text: "Dreiphasiger Eingang, aber davor liegt nur eine Phase an." });
  }
  if (node.type === "group") {
    const chosen = (node.phases || []).filter(p => PHASES.includes(p));
    if (chosen.length === 0) {
      issues.push({ level: "error", text: "Keine Phase ausgewählt." });
    } else if (chosen.some(p => !avail.includes(p))) {
      const missing = chosen.filter(p => !avail.includes(p)).join(", ");
      issues.push({ level: "warn", text: `${missing} liegt am Abgang nicht an und wird ignoriert.` });
    }
  }
  if (parent && Number(node.fuse) > 0 && Number(parent.fuse) > 0 && Number(node.fuse) > Number(parent.fuse)
      && node.type !== "group") {
    issues.push({ level: "warn", text: `Absicherung (${node.fuse} A) ist höher als davor (${parent.fuse} A).` });
  }
  return issues;
}

export function hasIssuesBelow(project, id) {
  const node = getNode(project, id);
  const all = node ? [node, ...descendants(project, id)] : descendants(project, id);
  return all.some(n => structureIssues(project, n).some(i => i.level === "error"));
}

// ---------- Änderungen ----------

function nextOrder(project, parentId) {
  const sib = childrenOf(project, parentId);
  return sib.length ? Math.max(...sib.map(s => s.order)) + 1 : 0;
}

export function defaultName(project, type, parentId, connector) {
  const sib = childrenOf(project, parentId).filter(n => n.type === type);
  if (type === "outlet") {
    const short = (CONNECTORS[connector] || CONNECTORS.schuko).short;
    const same = sib.filter(n => n.connector === connector).length;
    return `${short} ${same + 1}`;
  }
  const base = { feed: "Einspeisung", distro: "Verteiler", group: "Gruppe" }[type] || "Element";
  const all = project.nodes.filter(n => n.type === type).length;
  return `${base} ${all + 1}`;
}

export function addNode(project, type, parentId, props = {}) {
  const parent = parentId ? getNode(project, parentId) : null;
  if (parent && !NODE_TYPES[parent.type].children.includes(type)) {
    throw new Error(`${NODE_TYPES[type].label} kann nicht unter ${NODE_TYPES[parent.type].label} hängen.`);
  }
  if (!parent && type !== "feed") throw new Error("Oberste Ebene ist immer eine Einspeisung.");
  const base = defaultsFor(type);
  // Eine Unterverteilung steckt im Abgang bzw. in der Einspeisung darüber: gleicher Stecker, gleiche Absicherung.
  if (type === "distro" && parent && parent.connector && !props.connector) {
    base.connector = parent.connector;
    base.fuse = parent.fuse;
  }
  const node = {
    id: uid(type.slice(0, 1)),
    type,
    parentId: parentId || null,
    order: nextOrder(project, parentId || null),
    ...base,
    ...props,
  };
  if (!props.name) node.name = defaultName(project, type, parentId || null, node.connector);
  if ("connector" in node && props.connector && props.fuse === undefined) {
    node.fuse = CONNECTORS[node.connector].fuse;
  }
  if (type === "group" && !props.phases) {
    node.phases = parent ? suppliedPhases(project, parent) : [...PHASES];
  }
  project.nodes.push(node);
  touch(project);
  return node;
}

// Mehrere Abgänge auf einmal. Einphasige Abgänge werden reihum auf die verfügbaren Phasen gelegt.
export function addOutlets(project, distroId, connector, count, fuse) {
  const distro = getNode(project, distroId);
  const avail = suppliedPhases(project, distro);
  const created = [];
  const existingSingle = childrenOf(project, distroId)
    .filter(n => n.type === "outlet" && connectorPhaseCount(n) === 1).length;
  for (let i = 0; i < count; i++) {
    const props = { connector, fuse: fuse ?? CONNECTORS[connector].fuse };
    if (CONNECTORS[connector].phases === 1) {
      props.phase = avail.length ? avail[(existingSingle + i) % avail.length] : "L1";
    }
    created.push(addNode(project, "outlet", distroId, props));
  }
  return created;
}

export function updateNode(project, id, changes) {
  const node = getNode(project, id);
  if (!node) return null;
  Object.assign(node, changes);
  if ("connector" in changes && CONNECTORS[changes.connector] && changes.fuse === undefined) {
    node.fuse = CONNECTORS[changes.connector].fuse;
  }
  touch(project);
  return node;
}

export function removeNode(project, id) {
  const ids = new Set([id, ...descendants(project, id).map(n => n.id)]);
  project.nodes = project.nodes.filter(n => !ids.has(n.id));
  touch(project);
  return ids.size;
}

export function moveNode(project, id, direction) {
  const node = getNode(project, id);
  if (!node) return;
  const sib = childrenOf(project, node.parentId);
  const idx = sib.findIndex(s => s.id === id);
  const other = sib[idx + direction];
  if (!other) return;
  [node.order, other.order] = [other.order, node.order];
  touch(project);
}

export function duplicateProject(project) {
  const copy = JSON.parse(JSON.stringify(project));
  const map = new Map();
  copy.id = uid("p");
  copy.name = project.name + " (Kopie)";
  copy.createdAt = copy.updatedAt = new Date().toISOString();
  for (const n of copy.nodes) {
    const newId = uid(n.type.slice(0, 1));
    map.set(n.id, newId);
    n.id = newId;
  }
  for (const n of copy.nodes) n.parentId = n.parentId ? map.get(n.parentId) : null;
  return copy;
}

export function touch(project) {
  project.updatedAt = new Date().toISOString();
}

// Kurze Zusammenfassung eines Knotens für Listen.
export function nodeSummary(project, node) {
  const conn = CONNECTORS[node.connector];
  switch (node.type) {
    case "feed":
    case "distro":
      return [conn ? conn.label : "", node.fuse ? `${node.fuse} A` : ""].filter(Boolean).join(" · ");
    case "outlet": {
      const parts = [conn ? conn.short : "", node.fuse ? `${node.fuse} A` : ""];
      if (node.characteristic) parts[1] = `${node.characteristic}${node.fuse}`;
      if (node.rcd) parts.push("FI");
      return parts.filter(Boolean).join(" · ");
    }
    case "group": {
      const n = childrenOf(project, node.id).length;
      return n ? `${n} Einträge` : "";
    }
    default:
      return "";
  }
}

// ---------- Eigene Verteiler (Vorlagen) ----------
// Eine Vorlage beschreibt einen Verteiler, den du besitzt: Eingang, Absicherung und seine Abgänge.
// Vorlagen gelten für alle Projekte und werden später mit der Gerätebibliothek exportiert.

const OUTLET_FIELDS = ["name", "connector", "fuse", "phase", "characteristic", "rcd", "note"];

export function templateFromDistro(project, distroId, name) {
  const d = getNode(project, distroId);
  return {
    id: uid("t"),
    name: name || d.name,
    connector: d.connector,
    fuse: d.fuse,
    note: d.note || "",
    outlets: childrenOf(project, distroId)
      .filter(n => n.type === "outlet")
      .map(o => Object.fromEntries(OUTLET_FIELDS.map(f => [f, o[f]]))),
    updatedAt: new Date().toISOString(),
  };
}

export function addDistroFromTemplate(project, parentId, tpl) {
  const distro = addNode(project, "distro", parentId, {
    name: tpl.name, connector: tpl.connector, fuse: tpl.fuse, note: tpl.note || "", templateId: tpl.id,
  });
  for (const o of tpl.outlets || []) {
    addNode(project, "outlet", distro.id, { ...o });
  }
  return distro;
}

export function templateSummary(tpl) {
  const counts = new Map();
  for (const o of tpl.outlets || []) {
    const key = (CONNECTORS[o.connector] || {}).short || o.connector;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const outs = [...counts].map(([k, n]) => `${n}x ${k}`).join(", ");
  const c = CONNECTORS[tpl.connector];
  const input = c ? c.label + (Number(tpl.fuse) !== c.fuse ? ` (${tpl.fuse} A)` : "") : "";
  return [input, outs || "keine Abgänge"].filter(Boolean).join(" → ");
}
