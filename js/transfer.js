// PowerPlaner – Speichern und Laden als Datei (JSON).
// Drei Arten von Dateien:
//   project  – ein Projekt
//   library  – Bibliothek (Gerätetypen und eigene Verteiler)
//   backup   – alles: alle Projekte und die Bibliothek
// Jede Datei trägt app, kind und schema. So erkennt die App beim Öffnen, was drin ist,
// und kann später ältere Dateien auf den neuen Stand bringen.

import { SCHEMA_VERSION, normalizeProject, duplicateProject, uid } from "./model.js?v=0.14.1";

export const APP_ID = "PowerPlaner";

function envelope(kind, appVersion, data) {
  return { app: APP_ID, kind, schema: SCHEMA_VERSION, appVersion, exportedAt: new Date().toISOString(), ...data };
}

export function buildProjectFile(project, appVersion) {
  return envelope("project", appVersion, { project });
}

export function buildLibraryFile(library, templates, appVersion) {
  return envelope("library", appVersion, { library, templates });
}

export function buildBackupFile(projects, library, templates, appVersion) {
  return envelope("backup", appVersion, { projects, library, templates });
}

export function fileName(base, kind) {
  const d = new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const safe = String(base || "PowerPlaner").replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "_").slice(0, 60) || "PowerPlaner";
  const suffix = { project: "", library: "_Bibliothek", backup: "_Sicherung" }[kind] ?? "";
  return `${safe}${suffix}_${date}.json`;
}

// Liest eine Datei ein und prüft sie. Wirft einen Fehler mit verständlicher Meldung.
export function parseFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Die Datei ist keine gültige PowerPlaner-Datei (kein lesbares JSON).");
  }
  if (!data || data.app !== APP_ID || !["project", "library", "backup"].includes(data.kind)) {
    throw new Error("Das ist keine PowerPlaner-Datei.");
  }
  if (Number(data.schema) > SCHEMA_VERSION) {
    throw new Error("Die Datei stammt aus einer neueren Version des PowerPlaners. Bitte die Seite neu laden und es nochmal versuchen.");
  }
  const out = { kind: data.kind, exportedAt: data.exportedAt, projects: [], library: null, templates: [] };
  if (data.kind === "project") {
    if (!data.project || !Array.isArray(data.project.nodes)) throw new Error("In der Datei fehlt das Projekt.");
    out.projects = [normalizeProject(data.project)];
  }
  if (data.kind === "backup") {
    out.projects = (Array.isArray(data.projects) ? data.projects : []).filter(p => p && Array.isArray(p.nodes)).map(normalizeProject);
  }
  if (data.kind === "library" || data.kind === "backup") {
    out.library = { schema: 1, devices: Array.isArray(data.library && data.library.devices) ? data.library.devices : [] };
    out.templates = Array.isArray(data.templates) ? data.templates.filter(t => t && t.id && Array.isArray(t.outlets)) : [];
  }
  return out;
}

// Bibliothek zusammenführen: gleiche ID oder gleicher Name = wird aktualisiert, sonst neu hinzugefügt.
export function mergeLibrary(current, incoming) {
  const devices = [...current.devices];
  let added = 0, updated = 0;
  const key = d => `${(d.manufacturer || "").trim()} ${(d.name || "").trim()}`.trim().toLowerCase();
  for (const d of incoming.devices) {
    const i = devices.findIndex(x => x.id === d.id || key(x) === key(d));
    if (i >= 0) { devices[i] = { ...devices[i], ...d, id: devices[i].id }; updated++; }
    else { devices.push({ ...d, id: d.id || uid("lib") }); added++; }
  }
  return { library: { ...current, devices }, added, updated };
}

export function mergeTemplates(current, incoming) {
  const list = [...current];
  let added = 0, updated = 0;
  for (const t of incoming) {
    const i = list.findIndex(x => x.id === t.id || x.name.toLowerCase() === String(t.name).toLowerCase());
    if (i >= 0) { list[i] = { ...t, id: list[i].id }; updated++; }
    else { list.push(t); added++; }
  }
  return { templates: list, added, updated };
}

// Projekt als Kopie mit neuen IDs (wenn es schon eins mit derselben ID gibt).
export function asCopy(project) {
  const c = duplicateProject(project);
  c.name = project.name + " (importiert)";
  return c;
}
