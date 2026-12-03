// PowerPlaner – Speichern im Browser (localStorage).
// Jedes Projekt liegt unter einem eigenen Schlüssel, damit ein kaputtes Projekt nicht alle anderen mitreißt.

import { normalizeProject } from "./model.js?v=0.15.2";

const PREFIX = "powerplaner.v1.";
const INDEX_KEY = PREFIX + "projects";
const projectKey = id => PREFIX + "project." + id;

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error("Speichern fehlgeschlagen", err);
    return false;
  }
}

export function storageAvailable() {
  try {
    const k = PREFIX + "test";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function readIndex() {
  const idx = read(INDEX_KEY);
  return Array.isArray(idx) ? idx : [];
}

export function listProjects() {
  return readIndex()
    .map(id => read(projectKey(id)))
    .filter(Boolean)
    .map(p => ({ id: p.id, name: p.name, date: p.date, location: p.location, updatedAt: p.updatedAt,
                 nodeCount: (p.nodes || []).length }))
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

export function loadProject(id) {
  const p = read(projectKey(id));
  return p ? normalizeProject(p) : null;
}

export function saveProject(project) {
  const ok = write(projectKey(project.id), project);
  const idx = readIndex();
  if (!idx.includes(project.id)) {
    idx.push(project.id);
    write(INDEX_KEY, idx);
  }
  return ok;
}

export function deleteProject(id) {
  try { localStorage.removeItem(projectKey(id)); } catch { /* ignorieren */ }
  write(INDEX_KEY, readIndex().filter(x => x !== id));
}

// ---------- Eigene Verteiler (Vorlagen) ----------

const TEMPLATES_KEY = PREFIX + "templates";

export function listTemplates() {
  const list = read(TEMPLATES_KEY);
  return (Array.isArray(list) ? list : []).sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export function saveTemplate(tpl) {
  const list = listTemplates().filter(t => t.id !== tpl.id);
  list.push(tpl);
  return write(TEMPLATES_KEY, list);
}

export function deleteTemplate(id) {
  write(TEMPLATES_KEY, listTemplates().filter(t => t.id !== id));
}

// ---------- Gerätebibliothek ----------

const LIBRARY_KEY = PREFIX + "library";

export function loadLibrary() {
  const lib = read(LIBRARY_KEY) || {};
  return { schema: 1, devices: Array.isArray(lib.devices) ? lib.devices : [] };
}

export function saveLibrary(lib) {
  return write(LIBRARY_KEY, lib);
}

export function getTemplate(id) {
  return listTemplates().find(t => t.id === id) || null;
}

// ---------- Datei-Sicherung ----------

const BACKUP_KEY = PREFIX + "lastBackup";

export function getLastBackup() {
  try { return localStorage.getItem(BACKUP_KEY); } catch { return null; }
}

export function setLastBackup(iso = new Date().toISOString()) {
  try { localStorage.setItem(BACKUP_KEY, iso); } catch { /* ignorieren */ }
}

export function replaceTemplates(list) {
  return write(TEMPLATES_KEY, list);
}
