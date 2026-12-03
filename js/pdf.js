// PowerPlaner – Stecklisten als PDF.
// Ein Dokument: Seite 1 Gesamtübersicht, danach pro Einspeisung und pro Verteiler eine Seite
// mit allen Abgängen, ihrer Phase und den angeschlossenen Geräten.
// Gestaltet für draußen beim Aufbau: große Schrift, klare Tabellen, Phasen immer als Text
// (zusätzlich mit Rahmenmuster), damit es auch in Schwarz-Weiß eindeutig ist.

import {
  PHASES, CONNECTORS, safeSettings, childrenOf, ancestors, getNode, groupBlocks, effectiveBlockPhase,
  suppliedPhases, structureIssues, formatWatts, formatAmps, deviceWatts,
} from "./model.js?v=0.15.4";

const PAGE_W = 210, PAGE_H = 297, M = 14, CW = PAGE_W - 2 * M;
const PT = 0.3528; // mm pro Punkt
const COLORS = { L1: [211, 47, 47], L2: [242, 183, 5], L3: [30, 99, 198] };
const TINT = { L1: [251, 228, 228], L2: [253, 243, 205], L3: [225, 235, 249] };

let jspdfPromise = null;

// jsPDF liegt im Ordner js/vendor und wird erst beim ersten PDF geladen.
export function loadJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  if (!jspdfPromise) {
    jspdfPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = new URL("./vendor/jspdf.umd.min.js", import.meta.url).href;
      s.onload = () => window.jspdf ? resolve(window.jspdf) : reject(new Error("PDF-Bibliothek nicht geladen."));
      s.onerror = () => { jspdfPromise = null; reject(new Error("PDF-Bibliothek konnte nicht geladen werden.")); };
      document.head.append(s);
    });
  }
  return jspdfPromise;
}

// Zeichen, die die eingebaute PDF-Schrift nicht kennt, ersetzen.
function clean(str) {
  return String(str ?? "")
    .replace(/φ/g, "phi").replace(/→/g, "->").replace(/[„“”]/g, '"').replace(/[‚‘’]/g, "'")
    .replace(/[^\x20-\x7E -ÿ€–—…·•]/g, "");
}

class Writer {
  constructor(doc, title) {
    this.doc = doc;
    this.title = title;
    this.y = M;
  }
  font(size, style = "normal", color = [0, 0, 0]) {
    this.doc.setFont("helvetica", style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
  }
  lineH(size) { return size * PT * 1.3; }
  space(mm) { this.y += mm; }
  room() { return PAGE_H - M - 10 - this.y; }
  ensure(h) { if (h > this.room()) this.newPage(); }
  newPage() {
    this.doc.addPage();
    this.y = M;
    if (this.onNewPage) this.onNewPage();
  }
  text(str, size = 12, style = "normal", opts = {}) {
    const x = opts.x ?? M;
    const w = opts.w ?? CW - (x - M);
    this.font(size, style, opts.color);
    const lines = this.doc.splitTextToSize(clean(str), w);
    const lh = this.lineH(size);
    this.ensure(lines.length * lh);
    this.doc.text(lines, x, this.y + size * PT);
    this.y += lines.length * lh;
  }
  rule(weight = 0.4, gray = 0) {
    this.doc.setDrawColor(gray); this.doc.setLineWidth(weight);
    this.doc.line(M, this.y, PAGE_W - M, this.y);
  }
}

// Phasen-Kästchen: Farbe + Text + Rahmenmuster (L1 durchgezogen, L2 gestrichelt, L3 gepunktet)
function phaseBox(doc, x, y, phase, w = 13, h = 7.5) {
  doc.setFillColor(...TINT[phase]);
  doc.setDrawColor(...COLORS[phase]);
  doc.setLineWidth(0.9);
  if (phase === "L2") doc.setLineDashPattern([1.6, 0.9], 0);
  if (phase === "L3") doc.setLineDashPattern([0.4, 0.8], 0);
  doc.rect(x, y, w, h, "FD");
  doc.setLineDashPattern([], 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text(phase, x + w / 2, y + h / 2 + 1.5, { align: "center" });
}

function usageText(amps, fuse) {
  if (!fuse) return formatAmps(amps);
  return `${formatAmps(amps)}  (${Math.round((amps / fuse) * 100)} %)`;
}

function levelWord(r) {
  return r.worst === "error" ? "PROBLEM" : r.worst === "warn" ? "Warnung" : "OK";
}

// Lastbalken pro Phase
function loadBlock(w, r, settings) {
  const doc = w.doc;
  const shown = PHASES.filter(p => r.phases.includes(p) || r.watts[p] > 0);
  const rowH = 9;
  w.ensure(shown.length * rowH + 2);
  const barX = M + 17, barW = 95, scale = 1.2;
  for (const p of shown) {
    const y = w.y;
    phaseBox(doc, M, y, p);
    doc.setDrawColor(80); doc.setLineWidth(0.3); doc.setLineDashPattern([], 0);
    doc.rect(barX, y + 1, barW, 5.5);
    const use = r.fuse ? r.amps[p] / r.fuse : 0;
    if (r.fuse) {
      doc.setFillColor(...COLORS[p]);
      doc.rect(barX, y + 1, Math.min(barW, (use / scale) * barW), 5.5, "F");
      // Reserve (gestrichelt) und Absicherung (dick)
      const rx = barX + (settings.reserve / scale) * barW, fx = barX + (1 / scale) * barW;
      doc.setDrawColor(0); doc.setLineWidth(0.3); doc.setLineDashPattern([0.8, 0.8], 0);
      doc.line(rx, y - 0.2, rx, y + 7.7);
      doc.setLineDashPattern([], 0); doc.setLineWidth(0.8);
      doc.line(fx, y - 0.2, fx, y + 7.7);
    }
    const over = r.fuse && use > 1, warn = r.fuse && use > settings.reserve;
    w.font(12, over || warn ? "bold" : "normal");
    doc.text(clean(`${usageText(r.amps[p], r.fuse)}  ·  ${formatWatts(r.watts[p])}${over ? "  ÜBERLAST" : ""}`), barX + barW + 4, y + 5.6);
    w.y += rowH;
  }
}

// Text für alles, was an einem Abgang (oder direkt an einer Einspeisung) hängt
function connectedLines(project, parent) {
  const lines = [];
  for (const c of childrenOf(project, parent.id)) {
    if (c.type === "distro") {
      lines.push({ text: `Unterverteilung "${c.name}" (eigene Seite)`, bold: true });
    } else if (c.type === "group") {
      if (c.single) {
        const d = (c.devices || [])[0];
        const b = groupBlocks(c)[0];
        const ph = b ? effectiveBlockPhase(project, c, b) : null;
        lines.push({ text: d ? `${d.qty}x ${d.name}  (${formatWatts(deviceWatts(d))})` : c.name, phase: ph, bold: true });
      } else {
        const blocks = groupBlocks(c).filter(b => b.devices.length);
        lines.push({ text: `${c.name}`, bold: true, phase: blocks.length === 1 ? effectiveBlockPhase(project, c, blocks[0]) : undefined });
        for (const b of blocks) {
          const devs = b.devices.map(d => `${d.qty}x ${d.name}`).join(", ");
          const label = (c.circuits || []).length ? `${b.name}: ` : "";
          lines.push({ text: `${label}${devs}  (${formatWatts(b.watts)})`, indent: true, phase: blocks.length > 1 ? effectiveBlockPhase(project, c, b) : undefined });
        }
        if (!blocks.length) lines.push({ text: "(noch keine Geräte)", indent: true });
      }
    }
  }
  return lines;
}

function pathText(project, node) {
  return ancestors(project, node).map(a => a.name).join(" > ");
}

// Tabelle: Abgang | Phase | Absicherung | Angeschlossen | Last
function outletTable(w, project, rows, loads) {
  const doc = w.doc;
  const col = { name: M, phase: M + 44, fuse: M + 66, conn: M + 84, load: M + 150 };
  const head = () => {
    w.ensure(12);
    doc.setFillColor(235); doc.rect(M, w.y, CW, 8, "F");
    w.font(11, "bold");
    const y = w.y + 5.5;
    doc.text("Abgang", col.name + 1, y);
    doc.text("Phase", col.phase + 1, y);
    doc.text("Sich.", col.fuse + 1, y);
    doc.text("Angeschlossen", col.conn + 1, y);
    doc.text("Last", col.load + 1, y);
    w.y += 9;
  };
  head();
  w.onNewPage = () => { w.text(`${w.pageTitle} (Fortsetzung)`, 13, "bold"); w.space(2); head(); };

  rows.forEach((row, idx) => {
    const r = loads.get(row.node.id);
    const conn = row.lines;
    // Höhe berechnen
    w.font(11, "normal");
    const connW = col.load - col.conn - 4;
    const connLines = conn.map(l => ({ ...l, wrapped: doc.splitTextToSize(clean(l.text), connW - (l.indent ? 4 : 0) - (l.phase ? 15 : 0)) }));
    const connH = connLines.reduce((s, l) => s + Math.max(l.phase ? 8.5 : 0, l.wrapped.length * 5.2), 0) || 6;
    const nameLines = doc.splitTextToSize(clean(row.node.name), col.phase - col.name - 2);
    const typeLines = doc.splitTextToSize(clean(row.typeText), col.phase - col.name - 2);
    const loadLines = row.loadLines;
    const h = Math.max(connH, nameLines.length * 5.8 + typeLines.length * 4.6, row.phases.length * 9, loadLines.length * 5.2) + 4;
    w.ensure(h);
    const y0 = w.y;
    if (idx % 2 === 1) { doc.setFillColor(248); doc.rect(M, y0, CW, h, "F"); }
    // Name + Typ
    w.font(13, "bold"); doc.text(nameLines, col.name + 1, y0 + 5.5);
    w.font(9.5, "normal", [70, 70, 70]); doc.text(typeLines, col.name + 1, y0 + 5.5 + nameLines.length * 5.8);
    // Phase(n)
    row.phases.forEach((p, i) => phaseBox(doc, col.phase + 1, y0 + 1.5 + i * 9, p, 13, 7.5));
    // Absicherung
    // Absicherung in der schmalen Spalte: Wert oben, „FI“ darunter (sonst ragt der Text in „Angeschlossen“)
    w.font(11, "bold"); doc.text(clean(row.fuseText), col.fuse + 1, y0 + 6);
    if (row.fuseNote) { w.font(10, "bold"); doc.text(row.fuseNote, col.fuse + 1, y0 + 11); }
    // Angeschlossen
    let cy = y0 + 1.5;
    for (const l of connLines) {
      let x = col.conn + 1 + (l.indent ? 4 : 0);
      if (l.phase) { phaseBox(doc, x, cy, l.phase, 12, 7); x += 14; }
      else if (l.phase === null) { w.font(9, "bold", [190, 0, 0]); doc.text("ohne Phase", x, cy + 4.5); x += 18; }
      w.font(11, l.bold ? "bold" : "normal");
      doc.text(l.wrapped, x, cy + 4.6);
      cy += Math.max(l.phase ? 8.5 : 0, l.wrapped.length * 5.2);
    }
    if (!conn.length) { w.font(11, "italic", [120, 120, 120]); doc.text("frei", col.conn + 1, y0 + 6); }
    // Last
    loadLines.forEach((t, i) => {
      w.font(11, t.bold ? "bold" : "normal", t.alert ? [180, 0, 0] : [0, 0, 0]);
      doc.text(clean(t.text), col.load + 1, y0 + 6 + i * 5.2);
    });
    doc.setDrawColor(190); doc.setLineWidth(0.2); doc.setLineDashPattern([], 0);
    doc.line(M, y0 + h, PAGE_W - M, y0 + h);
    w.y += h;
    void r;
  });
  w.onNewPage = null;
}

function loadLinesFor(r, settings) {
  if (!r || !r.totalWatts) return [{ text: "–" }];
  return PHASES.filter(p => r.phases.includes(p) && (r.watts[p] > 0 || r.phases.length === 1)).map(p => {
    const use = r.fuse ? r.amps[p] / r.fuse : 0;
    return { text: `${r.phases.length > 1 ? p + " " : ""}${formatAmps(r.amps[p])}${r.fuse ? ` ${Math.round(use * 100)}%` : ""}`,
             bold: use > settings.reserve, alert: use > 1 };
  });
}

function issueList(w, issues) {
  if (!issues.length) return;
  w.space(3);
  w.text("Hinweise", 13, "bold");
  for (const i of issues) {
    w.text(`${i.level === "error" ? "PROBLEM: " : "Warnung: "}${i.text}`, 11, i.level === "error" ? "bold" : "normal",
      { color: i.level === "error" ? [170, 0, 0] : [0, 0, 0] });
  }
}

export async function buildStecklisten(project, loads, appVersion) {
  const { jsPDF } = await loadJsPDF();
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const s = safeSettings(project.settings);
  const w = new Writer(doc, project.name);

  // Reihenfolge der Seiten: jede Einspeisung, danach ihre Verteiler (in Baum-Reihenfolge)
  const pages = [];
  const walk = n => {
    if (n.type === "feed" || n.type === "distro") pages.push(n);
    for (const c of childrenOf(project, n.id)) walk(c);
  };
  for (const f of childrenOf(project, null)) walk(f);

  // ---------- Seite 1: Gesamtübersicht ----------
  w.text("Stecklisten", 24, "bold");
  w.text(project.name || "Projekt", 18, "bold");
  const meta = [project.date ? String(project.date).split("-").reverse().join(".") : "", project.location].filter(Boolean).join("  ·  ");
  if (meta) w.text(meta, 13);
  w.text(`Gerechnet mit ${s.voltage} V pro Phase, cos phi ${String(s.cosPhi).replace(".", ",")}, Gleichzeitigkeit ${Math.round(s.simultaneity * 100)} %, Warnung ab ${Math.round(s.reserve * 100)} % der Absicherung.`, 10, "normal", { color: [80, 80, 80] });
  w.space(4);
  w.text("Gesamtübersicht", 16, "bold");
  w.space(1);

  // Übersichtstabelle
  const ocol = { name: M, fuse: M + 62, l: [M + 82, M + 112, M + 142], st: M + 168 };
  doc.setFillColor(235); doc.rect(M, w.y, CW, 8, "F");
  w.font(11, "bold");
  doc.text("Verteiler", ocol.name + 1, w.y + 5.5);
  doc.text("Sich.", ocol.fuse + 1, w.y + 5.5);
  PHASES.forEach((p, i) => doc.text(p, ocol.l[i] + 1, w.y + 5.5));
  doc.text("Status", ocol.st + 1, w.y + 5.5);
  w.y += 9;
  for (const n of pages) {
    const r = loads.get(n.id);
    const depth = ancestors(project, n).filter(a => a.type !== "outlet").length;
    w.ensure(10);
    const y = w.y;
    w.font(12, n.type === "feed" ? "bold" : "normal");
    const name = doc.splitTextToSize(clean((depth ? "  ".repeat(depth) : "") + n.name), ocol.fuse - ocol.name - 2)[0];
    doc.text(name, ocol.name + 1, y + 6);
    doc.text(`${n.fuse} A`, ocol.fuse + 1, y + 6);
    PHASES.forEach((p, i) => {
      if (!r || !r.phases.includes(p)) { w.font(11, "normal", [150, 150, 150]); doc.text("–", ocol.l[i] + 1, y + 6); return; }
      const use = r.fuse ? r.amps[p] / r.fuse : 0;
      w.font(11, use > s.reserve ? "bold" : "normal", use > 1 ? [180, 0, 0] : [0, 0, 0]);
      doc.text(clean(`${formatAmps(r.amps[p])} ${Math.round(use * 100)}%`), ocol.l[i] + 1, y + 6);
    });
    w.font(11, "bold", r && r.worst === "error" ? [180, 0, 0] : [0, 0, 0]);
    doc.text(r ? levelWord(r) : "", ocol.st + 1, y + 6);
    doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(M, y + 9, PAGE_W - M, y + 9);
    w.y += 9.5;
  }

  // alle Hinweise im Projekt
  const all = [];
  for (const n of project.nodes) {
    for (const i of structureIssues(project, n)) all.push({ ...i, text: `${n.name}: ${i.text}` });
    const r = loads.get(n.id);
    for (const i of (r ? r.issues : [])) {
      if (i.code === "unassigned" && n.type !== "group") continue;
      all.push({ ...i, text: `${n.name}: ${i.text}` });
    }
  }
  all.sort((a, b) => (a.level === "error" ? 0 : 1) - (b.level === "error" ? 0 : 1));
  if (all.length) issueList(w, all);
  else { w.space(3); w.text("Keine Warnungen. Alle Absicherungen und Phasen sind im grünen Bereich.", 12, "bold"); }

  // ---------- Pro Einspeisung / Verteiler eine Seite ----------
  for (const n of pages) {
    w.newPage();
    const r = loads.get(n.id);
    const conn = CONNECTORS[n.connector];
    w.pageTitle = n.name;
    w.text(n.type === "feed" ? "EINSPEISUNG" : "VERTEILER", 10, "bold", { color: [90, 90, 90] });
    w.text(n.name, 22, "bold");
    const path = pathText(project, n);
    w.text([conn ? conn.label : "", `Absicherung ${n.fuse} A`, path ? `hängt an: ${path}` : ""].filter(Boolean).join("  ·  "), 12);
    if (n.note) w.text(n.note, 11, "italic");
    w.space(3);
    if (r) loadBlock(w, r, s);
    w.space(3);

    const kids = childrenOf(project, n.id);
    const rows = [];
    if (n.type === "distro") {
      for (const o of kids.filter(k => k.type === "outlet")) {
        const oc = CONNECTORS[o.connector];
        rows.push({
          node: o,
          typeText: oc ? oc.label : "",
          phases: suppliedPhases(project, o),
          fuseText: `${o.characteristic || ""}${o.fuse} A`, fuseNote: o.rcd ? "FI" : "",
          lines: connectedLines(project, o),
          loadLines: loadLinesFor(loads.get(o.id), s),
        });
      }
    } else {
      // Einspeisung: was direkt dran hängt
      const lines = connectedLines(project, n);
      if (lines.length) {
        rows.push({ node: { id: n.id, name: "direkt" }, typeText: "an der Einspeisung", phases: suppliedPhases(project, n),
                    fuseText: `${n.fuse} A`, lines, loadLines: loadLinesFor(r, s) });
      }
    }
    if (rows.length) {
      w.text(n.type === "distro" ? "Abgänge" : "Angeschlossen", 15, "bold");
      w.space(1);
      outletTable(w, project, rows, loads);
    } else {
      w.text("Hier hängt nichts.", 12, "italic");
    }

    const own = [];
    for (const x of [n, ...kids]) {
      const rr = loads.get(x.id);
      for (const i of structureIssues(project, x)) own.push({ ...i, text: `${x.name}: ${i.text}` });
      for (const i of (rr ? rr.issues : [])) {
        if (i.code === "unassigned" && x !== n) continue;
        own.push({ ...i, text: `${x.name}: ${i.text}` });
      }
    }
    issueList(w, own);
  }

  // Fußzeile auf jeder Seite
  const total = doc.getNumberOfPages();
  const stamp = new Date().toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90);
    doc.setDrawColor(180); doc.setLineWidth(0.2); doc.line(M, PAGE_H - M - 5, PAGE_W - M, PAGE_H - M - 5);
    doc.text(clean(`${project.name} · Stecklisten · Stand ${stamp}`), M, PAGE_H - M);
    doc.text(`Seite ${i} von ${total}`, PAGE_W - M, PAGE_H - M, { align: "right" });
  }
  doc.setProperties({ title: clean(`Stecklisten ${project.name}`), creator: `PowerPlaner ${appVersion}` });
  return doc;
}
