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

// Einstellungen in sinnvollen Grenzen halten (z. B. cos φ 0 würde durch null teilen).
export function safeSettings(settings) {
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  const clamp = (v, lo, hi, def) => { const n = Number(v); return isFinite(n) && n > 0 ? Math.min(hi, Math.max(lo, n)) : def; };
  s.voltage = clamp(s.voltage, 100, 400, DEFAULT_SETTINGS.voltage);
  s.cosPhi = clamp(s.cosPhi, 0.5, 1, DEFAULT_SETTINGS.cosPhi);
  s.simultaneity = clamp(s.simultaneity, 0.01, 1, DEFAULT_SETTINGS.simultaneity);
  s.reserve = clamp(s.reserve, 0.01, 1, DEFAULT_SETTINGS.reserve);
  s.imbalance = clamp(s.imbalance, 0.01, 1, DEFAULT_SETTINGS.imbalance);
  return s;
}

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
    case "group":  return { phases: [...PHASES], note: "", circuits: [], devices: [] };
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
        // Liegt am Verteiler nur eine Phase an (z. B. Schuko-Verteiler an einem L2-Abgang),
        // liefern alle seine einphasigen Abgänge genau diese Phase, egal was beim Abgang eingetragen ist.
        if (fromParent.length === 1) return [...fromParent];
        return fromParent.includes(node.phase) ? [node.phase] : [];
      }
      return fromParent.length === 3 ? fromParent : [];
    case "group":
      return PHASES.filter(ph => (node.phases || []).includes(ph) && fromParent.includes(ph));
    default:
      return fromParent;
  }
}

// Tatsächliche Phase eines einphasigen Abgangs (für Anzeige, PDF und Schema).
export function outletPhase(project, node) {
  const ph = suppliedPhases(project, node);
  return ph.length === 1 ? ph[0] : node.phase;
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
    if (connectorPhaseCount(node) === 1 && avail.length !== 1 && !avail.includes(node.phase)) {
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
    } else if (avail.length && !chosen.some(p => avail.includes(p))) {
      // Nur melden, wenn gar keine der gewählten Phasen anliegt. Zusätzlich gewählte Phasen,
      // die hier nicht anliegen, sind harmlos (z. B. Einzelgerät an einem Schuko-Abgang).
      issues.push({ level: "error", text: `Keine der gewählten Phasen (${chosen.join(", ")}) liegt am Abgang an.` });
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
  const inPool = parentId === POOL_ID;
  if (inPool && type !== "group") throw new Error("In die Geräteliste kommen nur Geräte und Gruppen.");
  if (!parent && !inPool && type !== "feed") throw new Error("Oberste Ebene ist immer eine Einspeisung.");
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
  for (const n of copy.nodes) n.parentId = n.parentId === POOL_ID ? POOL_ID : n.parentId ? map.get(n.parentId) : null;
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
      const count = groupDeviceCount(node);
      if (node.single) return `${count}x · ${formatWatts(groupWatts(node))}`;
      if (!count) return "noch keine Geräte";
      const circ = (node.circuits || []).length;
      return [`${count} Geräte`, formatWatts(groupWatts(node)), circ ? `${circ} Kreise` : ""].filter(Boolean).join(" · ");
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
  const avail = suppliedPhases(project, distro);
  for (const o of tpl.outlets || []) {
    const props = { ...o };
    if (CONNECTORS[o.connector] && CONNECTORS[o.connector].phases === 1 && avail.length === 1) props.phase = avail[0];
    addNode(project, "outlet", distro.id, props);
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


// ---------- Geräte und Stromkreise (in Gruppen) ----------
// Ein Gerät steht in genau einer Gruppe, mit Stückzahl (z. B. 8x derselbe Scheinwerfer).
// Hat die Gruppe Stromkreise, gehört jedes Gerät zu einem Kreis. Ein Kreis landet später immer komplett auf einer Phase.
// Geräte ohne Kreis bilden zusammen einen Block („ganze Gruppe“ bzw. „ohne Stromkreis“).
// Vorbereitet für später: typeId (Gerätebibliothek) und source (z. B. Capture-Import mit Original-ID).

export function formatWatts(w) {
  return Math.round(w).toLocaleString("de-DE") + " W";
}

export function formatAmps(a) {
  return a.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " A";
}

// Strom auf einer Phase: Leistung × Gleichzeitigkeit ÷ (Spannung × cos φ)
export function ampsFor(watts, settings = DEFAULT_SETTINGS) {
  const s = safeSettings(settings);
  return (watts * s.simultaneity) / (s.voltage * s.cosPhi);
}

export const deviceWatts = d => (Number(d.watts) || 0) * (Number(d.qty) || 0);

export function groupWatts(group) {
  return (group.devices || []).reduce((sum, d) => sum + deviceWatts(d), 0);
}

export function groupDeviceCount(group) {
  return (group.devices || []).reduce((sum, d) => sum + (Number(d.qty) || 0), 0);
}

// Die Blöcke einer Gruppe: jeder Stromkreis, plus ein Block für Geräte ohne Kreis (falls vorhanden).
export function groupBlocks(group) {
  const devices = group.devices || [];
  const circuits = group.circuits || [];
  const blocks = circuits.map(c => ({
    id: c.id, name: c.name, circuit: c,
    devices: devices.filter(d => d.circuitId === c.id),
  }));
  const loose = devices.filter(d => !d.circuitId || !circuits.some(c => c.id === d.circuitId));
  if (!circuits.length || loose.length) {
    blocks.push({ id: null, name: circuits.length ? "Ohne Stromkreis" : "Ganze Gruppe", circuit: null, devices: loose });
  }
  for (const b of blocks) b.watts = b.devices.reduce((s, d) => s + deviceWatts(d), 0);
  return blocks;
}

function groupNode(project, groupId) {
  const g = getNode(project, groupId);
  if (!g || g.type !== "group") throw new Error("Keine Gruppe");
  g.devices = g.devices || [];
  g.circuits = g.circuits || [];
  return g;
}

export function addDevice(project, groupId, props) {
  const g = groupNode(project, groupId);
  const d = {
    id: uid("d"),
    name: (props.name || "").trim() || "Gerät",
    watts: Math.max(0, Number(props.watts) || 0),
    qty: Math.max(1, Math.round(Number(props.qty) || 1)),
    circuitId: props.circuitId || null,
    typeId: props.typeId || null,
    source: props.source || { kind: "manual" },
    note: props.note || "",
  };
  g.devices.push(d);
  touch(project);
  return d;
}

export function updateDevice(project, groupId, deviceId, changes) {
  const g = groupNode(project, groupId);
  const d = g.devices.find(x => x.id === deviceId);
  if (!d) return null;
  if ("watts" in changes) changes.watts = Math.max(0, Number(changes.watts) || 0);
  if ("qty" in changes) changes.qty = Math.max(1, Math.round(Number(changes.qty) || 1));
  if ("leakageMa" in changes) changes.leakageMa = optNumber(changes.leakageMa);
  if ("inrushA" in changes) changes.inrushA = optNumber(changes.inrushA);
  Object.assign(d, changes);
  touch(project);
  return d;
}

export function removeDevice(project, groupId, deviceId) {
  const g = groupNode(project, groupId);
  g.devices = g.devices.filter(x => x.id !== deviceId);
  touch(project);
}

export function addCircuit(project, groupId, name) {
  const g = groupNode(project, groupId);
  const c = { id: uid("c"), name: name || `Kreis ${g.circuits.length + 1}`, phase: null };
  g.circuits.push(c);
  touch(project);
  return c;
}

export function updateCircuit(project, groupId, circuitId, changes) {
  const g = groupNode(project, groupId);
  const c = g.circuits.find(x => x.id === circuitId);
  if (c) Object.assign(c, changes);
  touch(project);
  return c;
}

// Kreis löschen: seine Geräte bleiben in der Gruppe, nur ohne Kreis.
export function removeCircuit(project, groupId, circuitId) {
  const g = groupNode(project, groupId);
  g.circuits = g.circuits.filter(c => c.id !== circuitId);
  for (const d of g.devices) if (d.circuitId === circuitId) d.circuitId = null;
  touch(project);
}

// Gruppe in n Stromkreise teilen. Die Geräte bleiben in ihrer Reihenfolge
// (z. B. 8x Spot → Kreis 1: 4x Spot, Kreis 2: 4x Spot), die Watt werden möglichst gleich verteilt.
export function splitGroup(project, groupId, n) {
  const g = groupNode(project, groupId);
  n = Math.max(1, Math.min(12, Math.round(n)));
  const units = [];
  for (const d of g.devices) {
    for (let i = 0; i < (Number(d.qty) || 0); i++) units.push(d);
  }
  const circuits = [];
  for (let i = 0; i < n; i++) circuits.push({ id: uid("c"), name: `Kreis ${i + 1}`, phase: null });
  const total = units.reduce((s, d) => s + (Number(d.watts) || 0), 0);
  const assign = [];
  let acc = 0;
  units.forEach((d, i) => {
    const w = Number(d.watts) || 0;
    // Kreis nach der Mitte des Geräts in der laufenden Summe wählen; ohne Watt nach Stückzahl.
    const pos = total > 0 ? (acc + w / 2) / total : (i + 0.5) / units.length;
    assign.push(Math.min(n - 1, Math.floor(pos * n)));
    acc += w;
  });
  // Gerätezeilen pro Kreis neu bilden
  const rows = [];
  units.forEach((d, i) => {
    const cid = circuits[assign[i]].id;
    const last = rows[rows.length - 1];
    const same = last && (last.src === d || (last.src.name === d.name && last.src.watts === d.watts && last.src.typeId === d.typeId));
    if (same && last.circuitId === cid) last.qty++;
    else rows.push({ src: d, circuitId: cid, qty: 1 });
  });
  const seen = new Set();
  g.devices = rows.map(r => {
    const keepId = !seen.has(r.src.id);
    seen.add(r.src.id);
    return { ...r.src, id: keepId ? r.src.id : uid("d"), qty: r.qty, circuitId: r.circuitId };
  });
  g.circuits = circuits;
  touch(project);
}

// Alle Stromkreise entfernen: die Gruppe ist wieder ein einziger Block.
export function mergeGroup(project, groupId) {
  const g = groupNode(project, groupId);
  g.circuits = [];
  for (const d of g.devices) d.circuitId = null;
  touch(project);
}

// Bekannte Geräte (Name → Watt) aus einem Projekt, für Vorschläge beim Eintippen.
export function knownDevices(projects) {
  const map = new Map();
  for (const p of projects) {
    for (const n of p.nodes || []) {
      for (const d of n.devices || []) {
        if (d.name && !map.has(d.name)) map.set(d.name, d.watts);
      }
    }
  }
  return [...map].map(([name, watts]) => ({ name, watts })).sort((a, b) => a.name.localeCompare(b.name, "de"));
}

// ---------- Gerätebibliothek ----------
// Ein Bibliotheks-Gerät ist ein Gerätetyp (z. B. „Robe Spiider“) mit seiner maximalen Leistung.
// Geräte in Gruppen verweisen über typeId darauf. Später ordnet der Capture-Import Gerätetypen hierüber zu.

// Zahl oder null (leeres Feld = unbekannt, nicht 0).
export function optNumber(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return isFinite(n) && n >= 0 ? n : null;
}

export function libraryDisplayName(t) {
  return [t.manufacturer, t.name].filter(Boolean).join(" ").trim() || "Gerät";
}

export function createLibraryDevice(props = {}) {
  return {
    id: uid("lib"),
    manufacturer: (props.manufacturer || "").trim(),
    name: (props.name || "").trim() || "Neues Gerät",
    watts: Math.max(0, Number(props.watts) || 0),
    leakageMa: optNumber(props.leakageMa),   // FI-Ableitstrom je Stück in mA (leer = unbekannt)
    inrushA: optNumber(props.inrushA),       // Einschaltstrom (Spitze) je Stück in A (leer = unbekannt)
    note: props.note || "",
    aliases: props.aliases || [],   // weitere Namen, z. B. wie das Gerät in Capture heißt
    createdAt: new Date().toISOString(),
  };
}

export function sortLibrary(devices) {
  return [...devices].sort((a, b) => libraryDisplayName(a).localeCompare(libraryDisplayName(b), "de"));
}

// ---------- Verteiler-Vorlagen direkt bearbeiten ----------

export function createTemplate(name = "Neuer Verteiler") {
  return { id: uid("t"), name, connector: "cee32r", fuse: 32, note: "", outlets: [], updatedAt: new Date().toISOString() };
}

export function templatePhases(tpl) {
  return connectorPhaseCount(tpl) === 1 ? ["L1"] : [...PHASES];
}

export function addTemplateOutlets(tpl, connector, count, fuse) {
  const avail = templatePhases(tpl);
  const single = tpl.outlets.filter(o => (CONNECTORS[o.connector] || {}).phases === 1).length;
  const short = CONNECTORS[connector].short;
  for (let i = 0; i < count; i++) {
    const same = tpl.outlets.filter(o => o.connector === connector).length;
    const o = { name: `${short} ${same + 1}`, connector, fuse: fuse ?? CONNECTORS[connector].fuse,
                phase: "L1", characteristic: "", rcd: false, note: "" };
    if (CONNECTORS[connector].phases === 1) o.phase = avail[(single + i) % avail.length];
    tpl.outlets.push(o);
  }
  tpl.updatedAt = new Date().toISOString();
}

// ---------- Lastberechnung (Schritt 3) ----------
// Jeder Block (Stromkreis, ganze Gruppe, Einzelgerät) liegt auf genau einer Phase.
// Liegt an der Gruppe nur eine Phase an, ist die Phase automatisch klar.
// Es gibt keine Phasendrehung: L1 unten ist L1 oben. Die Lasten werden nach oben aufsummiert.

export function effectiveBlockPhase(project, group, block) {
  const avail = suppliedPhases(project, group);
  if (avail.length === 1) return avail[0];
  const stored = block.circuit ? block.circuit.phase : group.phase;
  return avail.includes(stored) ? stored : null;
}

export function setBlockPhase(project, groupId, circuitId, phase) {
  const g = getNode(project, groupId);
  if (!g) return;
  if (circuitId) {
    const c = (g.circuits || []).find(x => x.id === circuitId);
    if (c) c.phase = phase;
  } else {
    g.phase = phase;
  }
  touch(project);
}

const emptyPhases = () => ({ L1: 0, L2: 0, L3: 0 });

// Ableitstrom und Einschaltstrom eines Geräts: eigener Wert, sonst Wert aus der Bibliothek, sonst unbekannt (null).
export function deviceExtras(d, library) {
  const t = d.typeId && library ? library.find(x => x.id === d.typeId) : null;
  const pick = k => (d[k] !== null && d[k] !== undefined && d[k] !== "") ? optNumber(d[k]) : (t ? optNumber(t[k]) : null);
  return { leakageMa: pick("leakageMa"), inrushA: pick("inrushA") };
}

// Ab welchem Strom ein Leitungsschutzschalter magnetisch (sofort) auslösen kann bzw. sicher auslöst.
export const TRIP_FACTORS = { B: [3, 5], C: [5, 10], D: [10, 20] };
export const RCD_MA = 30;            // übliche FI-Auslösung an Abgängen
export const RCD_LEAKAGE_SHARE = 0.3; // Faustregel: Ableitstrom höchstens 30 % des Bemessungsfehlerstroms

export function computeLoads(project, library = null) {
  const s = safeSettings(project.settings);
  const result = new Map();

  function visit(node) {
    const r = { watts: emptyPhases(), unassigned: 0, unassignedBlocks: 0, childWorst: "ok",
                leakage: 0, leakageMissing: 0, inrush: emptyPhases(), inrushMissing: 0 };
    if (node.type === "group") {
      for (const b of groupBlocks(node)) {
        const ph = effectiveBlockPhase(project, node, b);
        for (const d of b.devices) {
          const x = deviceExtras(d, library);
          const qty = Number(d.qty) || 0;
          if (x.leakageMa !== null) r.leakage += x.leakageMa * qty; else r.leakageMissing += qty;
          if (x.inrushA !== null) { if (ph) r.inrush[ph] += x.inrushA * qty; } else r.inrushMissing += qty;
        }
        if (!b.watts) continue;
        if (ph) r.watts[ph] += b.watts;
        else { r.unassigned += b.watts; r.unassignedBlocks++; }
      }
    }
    for (const c of childrenOf(project, node.id)) {
      const cr = visit(c);
      r.leakage += cr.leakage; r.leakageMissing += cr.leakageMissing; r.inrushMissing += cr.inrushMissing;
      for (const p of PHASES) r.inrush[p] += cr.inrush[p];
      for (const p of PHASES) r.watts[p] += cr.watts[p];
      r.unassigned += cr.unassigned;
      r.unassignedBlocks += cr.unassignedBlocks;
      r.childWorst = worse(r.childWorst, cr.worst);
    }
    r.amps = emptyPhases();
    for (const p of PHASES) r.amps[p] = ampsFor(r.watts[p], s);
    r.totalWatts = PHASES.reduce((sum, p) => sum + r.watts[p], 0);
    r.phases = suppliedPhases(project, node);
    r.fuse = node.type === "group" ? 0 : Number(node.fuse) || 0;
    r.issues = loadIssues(node, r, s);
    r.level = r.issues.some(i => i.level === "error") ? "error" : r.issues.some(i => i.level === "warn") ? "warn" : "ok";
    r.worst = worse(r.level, r.childWorst);
    r.maxUse = r.fuse ? Math.max(...r.phases.map(p => r.amps[p] / r.fuse), 0) : 0;
    result.set(node.id, r);
    return r;
  }

  for (const f of childrenOf(project, null)) visit(f);
  return result;
}

const LEVELS = ["ok", "warn", "error"];
const worse = (a, b) => LEVELS[Math.max(LEVELS.indexOf(a), LEVELS.indexOf(b))];

const pct = x => Math.round(x * 100) + " %";

function loadIssues(node, r, s) {
  const issues = [];
  if (r.fuse > 0) {
    for (const p of r.phases) {
      const use = r.amps[p] / r.fuse;
      if (use > 1) {
        issues.push({ level: "error", text: `${p} überlastet: ${formatAmps(r.amps[p])} bei ${r.fuse} A Absicherung (${pct(use)}).` });
      } else if (use > s.reserve) {
        issues.push({ level: "warn", text: `${p} bei ${pct(use)}, über der Reserve von ${pct(s.reserve)} (${formatAmps(r.amps[p])} von ${r.fuse} A).` });
      }
    }
    if (r.phases.length === 3) {
      const vals = PHASES.map(p => r.amps[p]);
      const diff = Math.max(...vals) - Math.min(...vals);
      const limit = s.imbalance * r.fuse;
      if (diff > limit && r.totalWatts > 0) {
        issues.push({ level: "warn", text: `Schieflast: ${PHASES.map(p => `${p} ${formatAmps(r.amps[p])}`).join(", ")}. Unterschied ${formatAmps(diff)}, erlaubt bis ${formatAmps(limit)}.` });
      }
    }
  }
  for (const p of PHASES) {
    if (!r.phases.includes(p) && r.watts[p] > 0) {
      issues.push({ level: "error", text: `${formatWatts(r.watts[p])} liegen auf ${p}, obwohl ${p} hier nicht anliegt.` });
    }
  }
  // FI-Ableitstrom (nur an Abgängen mit FI)
  if (node.type === "outlet" && node.rcd && r.leakage > 0) {
    const limit = RCD_MA * RCD_LEAKAGE_SHARE;
    const ma = String(Math.round(r.leakage * 10) / 10).replace(".", ",");
    if (r.leakage >= RCD_MA / 2) {
      issues.push({ level: "error", code: "leakage", text: `Ableitstrom zusammen ca. ${ma} mA. Ein ${RCD_MA}-mA-FI kann schon ab ${RCD_MA / 2} mA auslösen. Geräte auf mehrere FI-Abgänge aufteilen.` });
    } else if (r.leakage > limit) {
      issues.push({ level: "warn", code: "leakage", text: `Ableitstrom zusammen ca. ${ma} mA, mehr als ${String(limit).replace(".", ",")} mA (30 % des ${RCD_MA}-mA-FI). Gefahr von Fehlauslösungen.` });
    }
  }
  // Einschaltstrom (nur an Abgängen, dort steht die Auslösecharakteristik)
  if (node.type === "outlet" && r.fuse > 0) {
    const ch = TRIP_FACTORS[node.characteristic] ? node.characteristic : "B";
    const [lo, hi] = TRIP_FACTORS[ch];
    const guess = TRIP_FACTORS[node.characteristic] ? "" : " (Charakteristik nicht eingetragen, gerechnet wie B)";
    for (const p of r.phases) {
      const a = r.inrush[p];
      if (!a) continue;
      if (a > hi * r.fuse) {
        issues.push({ level: "error", code: "inrush", text: `${p}: Einschaltstrom zusammen ca. ${Math.round(a)} A. ${ch}${r.fuse} löst ab ${hi * r.fuse} A sicher aus${guess}. Geräte nacheinander einschalten oder aufteilen.` });
      } else if (a > lo * r.fuse) {
        issues.push({ level: "warn", code: "inrush", text: `${p}: Einschaltstrom zusammen ca. ${Math.round(a)} A. ${ch}${r.fuse} kann ab ${lo * r.fuse} A auslösen${guess}. Besser nacheinander einschalten.` });
      }
    }
  }
  if (r.unassigned > 0) {
    issues.push({ level: "warn", code: "unassigned", text: `${formatWatts(r.unassigned)} sind noch keiner Phase zugeordnet (${r.unassignedBlocks} ${r.unassignedBlocks === 1 ? "Block" : "Blöcke"}).` });
  }
  return issues;
}

// ---------- Automatische Verteilung (Schritt 4) ----------
// Idee in einfachen Worten:
// 1. Alle Blöcke sammeln (Stromkreise, ganze Gruppen, Einzelgeräte).
//    Blöcke mit nur einer möglichen Phase und von Hand festgepinnte Blöcke bleiben, wo sie sind.
// 2. Die übrigen Blöcke von groß nach klein auf die Phase legen, die für alle Ebenen darüber
//    (Abgang, Verteiler, Einspeisung) am besten passt.
// 3. Danach noch ein paar Runden nachbessern: Würde ein Block auf einer anderen Phase das Ganze
//    gleichmäßiger machen, wird er umgesetzt.
// „Am besten passt“ heißt: Summe der Auslastungen zum Quadrat über alle Ebenen möglichst klein,
// plus ein starker Aufschlag, sobald eine Phase über die Reserve kommt. Dadurch werden kleine
// Absicherungen (z. B. 16-A-Abgang) automatisch wichtiger genommen als die große Einspeisung.

export function isBlockPinned(group, block) {
  return !!(block.circuit ? block.circuit.pinned : group.pinned);
}

export function setBlockPinned(project, groupId, circuitId, pinned) {
  const g = getNode(project, groupId);
  if (!g) return;
  if (circuitId) {
    const c = (g.circuits || []).find(x => x.id === circuitId);
    if (c) c.pinned = pinned;
  } else {
    g.pinned = pinned;
  }
  touch(project);
}

// Merkt sich alle Blockphasen, um eine Verteilung rückgängig zu machen.
export function snapshotPhases(project) {
  return project.nodes.filter(n => n.type === "group").map(g => ({
    id: g.id, phase: g.phase ?? null, pinned: !!g.pinned,
    circuits: (g.circuits || []).map(c => ({ id: c.id, phase: c.phase ?? null, pinned: !!c.pinned })),
  }));
}

export function restorePhases(project, snap) {
  for (const s of snap) {
    const g = getNode(project, s.id);
    if (!g) continue;
    g.phase = s.phase; g.pinned = s.pinned;
    for (const cs of s.circuits) {
      const c = (g.circuits || []).find(x => x.id === cs.id);
      if (c) { c.phase = cs.phase; c.pinned = cs.pinned; }
    }
  }
  touch(project);
}

export function autoDistribute(project) {
  const s = safeSettings(project.settings);
  const wattsPerAmp = (s.voltage * s.cosPhi) / s.simultaneity;

  // Ebenen mit Absicherung, auf denen die Last gezählt wird
  const levels = new Map();   // id -> { cap: Watt bei voller Absicherung, load: {L1,L2,L3} }
  const levelOf = node => {
    if (!levels.has(node.id)) {
      levels.set(node.id, { cap: (Number(node.fuse) || 0) * wattsPerAmp, load: { L1: 0, L2: 0, L3: 0 } });
    }
    return levels.get(node.id);
  };

  const fixed = [];
  const free = [];
  for (const g of project.nodes.filter(n => n.type === "group" && n.parentId !== POOL_ID)) {
    const avail = suppliedPhases(project, g);
    const ups = ancestors(project, g).filter(a => a.type !== "group" && Number(a.fuse) > 0).map(levelOf);
    for (const b of groupBlocks(g)) {
      if (!b.watts) continue;
      const item = { group: g, block: b, avail, ups, watts: b.watts };
      const current = effectiveBlockPhase(project, g, b);
      if (avail.length <= 1 || (isBlockPinned(g, b) && current)) {
        item.phase = current;
        fixed.push(item);
      } else if (avail.length) {
        free.push(item);
      }
    }
  }

  const term = (w, cap) => {
    if (cap <= 0) return 0;
    const u = w / cap;
    const over = Math.max(0, u - s.reserve);
    const full = Math.max(0, u - 1);
    return u * u + 20 * over * over + 200 * full * full;
  };
  // Kostenänderung, wenn ein Block mit w Watt auf Phase p hinzukommt (w negativ = wegnehmen)
  const delta = (item, p, w) => item.ups.reduce((sum, lv) => sum + term(lv.load[p] + w, lv.cap) - term(lv.load[p], lv.cap), 0);
  const apply = (item, p, w) => { for (const lv of item.ups) lv.load[p] += w; };

  for (const f of fixed) if (f.phase) apply(f, f.phase, f.watts);

  // Größte zuerst. Bei gleicher Größe die mit weniger Auswahl zuerst.
  free.sort((a, b) => b.watts - a.watts || a.avail.length - b.avail.length);
  for (const item of free) {
    let best = null, bestCost = Infinity;
    for (const p of item.avail) {
      // kleiner Bonus für die bisherige Phase, damit sich ohne Grund nichts ändert
      const prev = effectiveBlockPhase(project, item.group, item.block);
      const c = delta(item, p, item.watts) - (p === prev ? 1e-9 : 0);
      if (c < bestCost) { bestCost = c; best = p; }
    }
    item.phase = best;
    apply(item, best, item.watts);
  }

  // Nachbessern
  for (let round = 0; round < 6; round++) {
    let improved = false;
    for (const item of free) {
      const remove = delta(item, item.phase, -item.watts);
      for (const p of item.avail) {
        if (p === item.phase) continue;
        apply(item, item.phase, -item.watts);
        const gain = remove + delta(item, p, item.watts);
        apply(item, item.phase, item.watts);
        if (gain < -1e-9) {
          apply(item, item.phase, -item.watts);
          item.phase = p;
          apply(item, p, item.watts);
          improved = true;
          break;
        }
      }
    }
    if (!improved) break;
  }

  let changed = 0;
  for (const item of free) {
    const before = effectiveBlockPhase(project, item.group, item.block);
    if (before !== item.phase) changed++;
    setBlockPhase(project, item.group.id, item.block.circuit ? item.block.circuit.id : null, item.phase);
  }
  touch(project);
  return { distributed: free.length, changed, fixed: fixed.filter(f => f.avail.length > 1).length };
}

// ---------- Geräteliste ohne Steckplatz ----------
// Geräte und Gruppen, die noch nirgends eingesteckt sind, hängen unter dem festen Elternteil POOL_ID.
// Sie zählen nicht zur Last. „Automatisch einstecken“ sucht ihnen freie, passende Abgänge.

export const POOL_ID = "pool";

export const poolItems = project => childrenOf(project, POOL_ID);
export const isInPool = node => !!node && node.parentId === POOL_ID;

// Alle Abgänge im Projekt in Baum-Reihenfolge, mit lesbarem Pfad.
export function allOutlets(project) {
  const out = [];
  const walk = (parentId, path) => {
    for (const n of childrenOf(project, parentId)) {
      if (n.type === "outlet") out.push({ node: n, path: [...path, n.name].join(" › ") });
      if (n.type !== "group") walk(n.id, n.type === "outlet" ? [...path, n.name] : [...path, n.name]);
    }
  };
  walk(null, []);
  return out;
}

export const isOutletFree = (project, outlet) => childrenOf(project, outlet.id).length === 0;

// Gruppe/Gerät in einen Abgang stecken (oder mit outletId = POOL_ID zurück in die Liste).
export function plugInto(project, groupId, outletId) {
  const g = getNode(project, groupId);
  if (!g || g.type !== "group") return;
  if (outletId === POOL_ID) {
    g.parentId = POOL_ID;
    g.order = nextOrder(project, POOL_ID);
    g.phases = [...PHASES];
    g.pinned = false; g.phase = null;
    for (const c of g.circuits || []) { c.phase = null; c.pinned = false; }
  } else {
    const o = getNode(project, outletId);
    if (!o || !NODE_TYPES[o.type].children.includes("group")) return;
    g.parentId = outletId;
    g.order = nextOrder(project, outletId);
    const avail = suppliedPhases(project, o);
    if (!(g.phases || []).some(p => avail.includes(p))) g.phases = [...avail];
  }
  touch(project);
}

// Steckt alle Geräte und Gruppen aus der Liste in freie, passende Abgänge.
// Regeln:
// - Nur freie Abgänge (an denen noch nichts hängt). Selbst gesteckte Geräte bleiben, wo sie sind.
// - Am Abgang selbst darf keine Phase über die Reserve kommen (z. B. 80 % von 16 A).
// - Einzelne Verbraucher lieber an einphasige Abgänge (Schuko, CEE blau), Gruppen mit
//   mehreren Kreisen lieber an dreiphasige. Kleinste passende Absicherung zuerst.
// - Bei mehreren passenden Abgängen gewinnt der, der die Phasen darüber am gleichmäßigsten hält.
// - Eine große Gruppe ohne Kreise wird für einen dreiphasigen Abgang bei Bedarf in 3 Kreise geteilt.
export function autoPlace(project) {
  const s = safeSettings(project.settings);
  const wattsPerAmp = (s.voltage * s.cosPhi) / s.simultaneity;
  const items = poolItems(project).filter(g => groupWatts(g) > 0);
  const empty = poolItems(project).length - items.length;
  if (!items.length) return { placed: [], unplaced: [], split: 0, empty };

  // Aktuelle Last auf allen Ebenen mit Absicherung
  const levels = new Map();
  const levelOf = node => {
    if (!levels.has(node.id)) levels.set(node.id, { cap: (Number(node.fuse) || 0) * wattsPerAmp, load: { L1: 0, L2: 0, L3: 0 } });
    return levels.get(node.id);
  };
  const upsOf = node => [...ancestors(project, node), node].filter(a => a.type !== "group" && Number(a.fuse) > 0).map(levelOf);
  for (const g of project.nodes.filter(n => n.type === "group" && n.parentId !== POOL_ID)) {
    const avail = suppliedPhases(project, g);
    const ups = upsOf(g);
    for (const b of groupBlocks(g)) {
      if (!b.watts || !avail.length) continue;
      const ph = effectiveBlockPhase(project, g, b);
      if (ph) for (const lv of ups) lv.load[ph] += b.watts;
      else for (const p of avail) for (const lv of ups) lv.load[p] += b.watts / avail.length;
    }
  }
  const term = (w, cap) => {
    if (cap <= 0) return 0;
    const u = w / cap;
    return u * u + 20 * Math.max(0, u - s.reserve) ** 2 + 200 * Math.max(0, u - 1) ** 2;
  };

  // Blöcke einer Gruppe auf die Phasen eines Abgangs legen (größte zuerst). Liefert null, wenn es am Abgang nicht passt.
  const tryPlace = (blocks, phases, ups, outletLevel, limitShare) => {
    const add = { L1: 0, L2: 0, L3: 0 };
    let cost = 0;
    for (const w of [...blocks].sort((a, b) => b - a)) {
      let best = null, bestC = Infinity;
      for (const p of phases) {
        const c = ups.filter(lv => lv !== outletLevel).reduce((sum, lv) => sum + term(lv.load[p] + add[p] + w, lv.cap) - term(lv.load[p] + add[p], lv.cap), 0);
        if (c < bestC) { bestC = c; best = p; }
      }
      add[best] += w; cost += bestC;
    }
    const limit = outletLevel.cap * limitShare;
    if (outletLevel.cap > 0 && phases.some(p => outletLevel.load[p] + add[p] > limit + 1e-6)) return null;
    return { add, cost };
  };

  // Probeweise Aufteilung in 3 Kreise (ohne das Projekt zu ändern)
  const splitBlocks = g => {
    const units = [];
    for (const d of g.devices || []) for (let i = 0; i < (Number(d.qty) || 0); i++) units.push(Number(d.watts) || 0);
    if (units.length < 2) return null;
    const total = units.reduce((a, b) => a + b, 0);
    const bins = [0, 0, 0];
    let acc = 0;
    for (const w of units) { bins[Math.min(2, Math.floor(((acc + w / 2) / total) * 3))] += w; acc += w; }
    return bins.filter(b => b > 0);
  };

  items.sort((a, b) => groupWatts(b) - groupWatts(a));
  const placed = [], unplaced = [];
  let split = 0;
  const taken = new Set();
  const outlets = allOutlets(project).map(x => x.node);

  for (const g of items) {
    const blocks = groupBlocks(g).filter(b => b.watts > 0).map(b => b.watts);
    const multi = blocks.length > 1;
    const canSplit = !(g.circuits || []).length && !g.single;
    let best = null;
    // Erst nur Abgänge, die unter der Reserve bleiben; wenn keiner passt, bis 100 % (dann gibt es eine Warnung).
    for (const limitShare of [s.reserve, 1]) {
      for (const o of outlets) {
        if (taken.has(o.id) || !isOutletFree(project, o)) continue;
        const oAvail = suppliedPhases(project, o);
        const phases = oAvail.filter(p => (g.phases || PHASES).includes(p));
        if (!phases.length) continue;
        const ups = upsOf(o);
        const outletLevel = levelOf(o);
        const three = phases.length > 1;
        let res = tryPlace(blocks, phases, ups, outletLevel, limitShare);
        let doSplit = false;
        if (!res && three && canSplit) {
          const sb = splitBlocks(g);
          if (sb && sb.length > 1) { res = tryPlace(sb, phases, ups, outletLevel, limitShare); doSplit = !!res; }
        }
        if (!res) continue;
        // Vorlieben: passender Steckertyp, dann kleinste Absicherung, dann gleichmäßige Phasen darüber
        let score = (Number(o.fuse) || 0) / 16 + res.cost;
        if (three && !multi && !doSplit) score += 3;     // Einzelverbraucher an CEE rot nur, wenn nötig
        if (!three && multi) score += 0.5;
        if (doSplit) score += 0.2;
        if (!best || score < best.score - 1e-9) best = { o, score, res, doSplit };
      }
      if (best) break;
    }
    if (!best) { unplaced.push(g); continue; }
    if (best.doSplit) { splitGroup(project, g.id, 3); split++; }
    plugInto(project, g.id, best.o.id);
    taken.add(best.o.id);
    for (const lv of upsOf(best.o)) for (const p of PHASES) lv.load[p] += best.res.add[p];
    placed.push({ group: g, outlet: best.o });
  }
  touch(project);
  return { placed, unplaced, split, empty };
}

// Ganze Momentaufnahme für „Rückgängig“ nach dem Einstecken.
export const snapshotNodes = project => JSON.stringify(project.nodes);
export function restoreNodes(project, snap) {
  project.nodes = JSON.parse(snap);
  touch(project);
}
