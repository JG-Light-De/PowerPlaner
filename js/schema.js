// PowerPlaner – grafisches Schema des Stromnetzes.
// Von links nach rechts: Einspeisung → Verteiler (mit seinen Abgängen als Zeilen) → was daran hängt.
// Die Zeichnung wird einmal als Liste von Formen berechnet (in Millimetern) und dann
// entweder als SVG auf dem Bildschirm oder mit jsPDF als PDF ausgegeben.

import {
  PHASES, CONNECTORS, childrenOf, groupBlocks, effectiveBlockPhase, suppliedPhases,
  connectorPhaseCount, outletPhase, formatWatts, formatAmps,
} from "./model.js?v=0.15.4";

export const PHASE_COLORS = { L1: "#d32f2f", L2: "#f2b705", L3: "#1e63c6" };
const PHASE_TINT = { L1: "#fbe4e4", L2: "#fdf3cd", L3: "#e1ebf9" };
const DASH = { L1: null, L2: [1.6, 0.9], L3: [0.4, 0.8] };

const GAP_X = 22, GAP_Y = 6;
const W = { feed: 74, distro: 74, group: 82 };
const ROW = 8;   // Höhe einer Abgangszeile
const LINE = 6.2; // Zeilenhöhe in Gruppen

const charW = size => size * 0.52;
function fit(text, size, maxW) {
  const s = String(text ?? "");
  const max = Math.floor(maxW / charW(size));
  return s.length > max ? s.slice(0, Math.max(1, max - 1)) + "…" : s;
}

export function layoutSchema(project, loads) {
  const items = [];
  const boxes = [];
  const rect = (x, y, w, h, o = {}) => items.push({ t: "rect", x, y, w, h, ...o });
  const text = (x, y, s, o = {}) => items.push({ t: "text", x, y, s, size: 3.4, ...o });
  const phase = (x, y, p, w = 8, h = 5) => items.push({ t: "phase", x, y, p, w, h });
  const line = (pts, o = {}) => items.push({ t: "line", pts, color: "#444", sw: 0.4, ...o });

  const loadLine = (node, x, y, maxW) => {
    const r = loads.get(node.id);
    if (!r) return;
    let cx = x;
    for (const p of r.phases) {
      phase(cx, y, p, 7, 4.4);
      const use = r.fuse ? Math.round((r.amps[p] / r.fuse) * 100) : null;
      const t = `${formatAmps(r.amps[p])}${use !== null ? ` ${use}%` : ""}`;
      text(cx + 8, y + 3.4, t, { size: 2.7, bold: use !== null && use > project.settings.reserve * 100, color: use > 100 ? "#b00000" : "#111" });
      cx += (maxW - 2) / 3;
    }
  };

  function groupHeight(g) {
    if (g.single) return 15;
    const blocks = groupBlocks(g).filter(b => b.devices.length);
    return 9 + Math.max(1, blocks.length) * LINE + 2;
  }

  function drawGroup(g, x, y) {
    const h = groupHeight(g);
    const w = W.group;
    rect(x, y, w, h, { fill: "#ffffff", stroke: "#666", sw: 0.35, r: 1.5 });
    boxes.push([y, y + h]);
    if (g.single) {
      const d = (g.devices || [])[0];
      const b = groupBlocks(g)[0];
      const ph = b ? effectiveBlockPhase(project, g, b) : null;
      text(x + 2.5, y + 5.2, fit(d ? d.name : g.name, 3.4, w - 5), { bold: true });
      if (ph) phase(x + 2.5, y + 7.5, ph, 8, 5); else text(x + 2.5, y + 11, "ohne Phase", { size: 2.6, bold: true, color: "#b00000" });
      text(x + 12.5, y + 11.2, fit(`${d ? d.qty : 1}x · ${formatWatts(b ? b.watts : 0)}`, 3, w - 15), { size: 3 });
      return h;
    }
    text(x + 2.5, y + 5.4, fit(g.name, 3.6, w - 5), { bold: true, size: 3.6 });
    const blocks = groupBlocks(g).filter(b => b.devices.length);
    let cy = y + 8.5;
    if (!blocks.length) text(x + 2.5, cy + 4, "noch keine Geräte", { size: 2.8, color: "#777" });
    for (const b of blocks) {
      const ph = effectiveBlockPhase(project, g, b);
      if (ph) phase(x + 2.5, cy + 0.4, ph, 7, 4.6);
      else text(x + 2.5, cy + 3.8, "ohne", { size: 2.4, bold: true, color: "#b00000" });
      const devs = b.devices.map(d => `${d.qty}x ${d.name}`).join(", ");
      const label = (g.circuits || []).length ? `${b.name}: ` : "";
      text(x + 11, cy + 3.9, fit(`${label}${devs}`, 2.9, w - 30), { size: 2.9 });
      text(x + w - 2.5, cy + 3.9, formatWatts(b.watts), { size: 2.9, bold: true, anchor: "end" });
      cy += LINE;
    }
    return h;
  }

  function distroHeight(d) {
    const outlets = childrenOf(project, d.id).filter(o => o.type === "outlet");
    return 19 + Math.max(1, outlets.length) * ROW + 2;
  }

  // Zeichnet einen Knoten mit allem, was dranhängt. Liefert die belegte Höhe.
  function place(node, x, y) {
    if (node.type === "group") return drawGroup(node, x, y);
    if (node.type === "distro") return placeDistro(node, x, y);
    if (node.type === "feed") return placeFeed(node, x, y);
    return 0;
  }

  function placeChildren(kids, x, y, from) {
    let cy = y;
    for (const k of kids) {
      const top = cy;
      const h = place(k, x, top);
      const ty = top + (k.type === "group" ? 5 : 6);
      const mid = from.x + (x - from.x) / 2;
      line([[from.x, from.y], [mid, from.y], [mid, ty], [x, ty]], { color: from.color, sw: from.sw, dash: from.dash });
      cy += h + GAP_Y;
    }
    return cy - y - (kids.length ? GAP_Y : 0);
  }

  function placeFeed(f, x, y) {
    const w = W.feed, h = 26;
    rect(x, y, w, h, { fill: "#1b1f24", stroke: "#1b1f24", sw: 0.4, r: 2 });
    boxes.push([y, y + h]);
    text(x + 3, y + 4.6, "EINSPEISUNG", { size: 2.5, color: "#bbbbbb", bold: true });
    text(x + 3, y + 9.6, fit(f.name, 4, w - 6), { size: 4, bold: true, color: "#ffffff" });
    const c = CONNECTORS[f.connector];
    text(x + 3, y + 14, fit(`${c ? c.label : ""} · ${f.fuse} A`, 3, w - 6), { size: 3, color: "#dddddd" });
    rect(x + 1.5, y + 16.5, w - 3, 8, { fill: "#ffffff", stroke: "#ffffff", sw: 0.1, r: 1 });
    loadLine(f, x + 2.5, y + 18.3, w - 4);
    const kids = childrenOf(project, f.id);
    const used = placeChildren(kids, x + w + GAP_X, y, { x: x + w, y: y + 6, color: "#222", sw: 0.6 });
    return Math.max(h, used);
  }

  function placeDistro(d, x, y) {
    const w = W.distro;
    const outlets = childrenOf(project, d.id).filter(o => o.type === "outlet");
    const h = distroHeight(d);
    rect(x, y, w, h, { fill: "#f4f5f7", stroke: "#333", sw: 0.5, r: 2 });
    rect(x, y, w, 10.5, { fill: "#e2e5ea", stroke: "#333", sw: 0.5, r: 2 });
    boxes.push([y, y + h]);
    text(x + 3, y + 4.4, "VERTEILER", { size: 2.4, color: "#555", bold: true });
    text(x + 3, y + 8.9, fit(d.name, 3.8, w - 22), { size: 3.8, bold: true });
    text(x + w - 3, y + 8.9, `${d.fuse} A`, { size: 3.4, bold: true, anchor: "end" });
    loadLine(d, x + 2.5, y + 12, w - 4);
    let used = 0;
    let childY = y;
    outlets.forEach((o, i) => {
      const ry = y + 18 + i * ROW;
      const one = connectorPhaseCount(o) === 1;
      const oph = one ? outletPhase(project, o) : null;
      const phs = one ? [oph] : suppliedPhases(project, o);
      if (i % 2 === 0) rect(x + 0.5, ry, w - 1, ROW, { fill: "#ffffff", stroke: "none" });
      if (one) phase(x + 2, ry + 1.5, oph, 7.5, 5);
      else phs.forEach((p, k) => phase(x + 1.5 + k * 5.7, ry + 1.8, p, 5.3, 4.4));
      const c = CONNECTORS[o.connector];
      text(x + 19.5, ry + 5.4, fit(o.name, 3.2, w - 36), { size: 3.2, bold: true });
      text(x + w - 3, ry + 5.4, `${o.characteristic || ""}${o.fuse} A${o.rcd ? " FI" : ""}`, { size: 2.8, anchor: "end", color: "#444" });
      void c;
      const kids = childrenOf(project, o.id);
      if (kids.length) {
        const startY = Math.max(childY, ry - 2);
        const color = one ? PHASE_COLORS[oph] : "#333";
        const hh = placeChildren(kids, x + w + GAP_X, startY, { x: x + w, y: ry + ROW / 2, color, sw: one ? 0.8 : 0.6, dash: one ? DASH[oph] : null });
        childY = startY + hh + GAP_Y;
        used = Math.max(used, childY - GAP_Y - y);
      }
    });
    if (!outlets.length) text(x + 3, y + 23, "keine Abgänge", { size: 2.8, color: "#777" });
    return Math.max(h, used);
  }

  let y = 0;
  const feeds = childrenOf(project, null);
  for (const f of feeds) {
    y += place(f, 0, y) + GAP_Y * 3;
  }
  // Gesamtgröße
  let maxX = 0, maxY = 0;
  for (const it of items) {
    if (it.t === "line") for (const [px, py] of it.pts) { maxX = Math.max(maxX, px); maxY = Math.max(maxY, py); }
    else { maxX = Math.max(maxX, it.x + (it.w || 0)); maxY = Math.max(maxY, it.y + (it.h || 0)); }
  }
  return { items, width: maxX + 2, height: maxY + 2, boxes };
}

// ---------- Ausgabe als SVG ----------

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function schemaSvg(layout) {
  const parts = [];
  for (const it of layout.items) {
    if (it.t === "rect") {
      parts.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="${it.r || 0}" fill="${it.fill || "none"}" stroke="${it.stroke || "none"}" stroke-width="${it.sw || 0}"/>`);
    } else if (it.t === "text") {
      parts.push(`<text x="${it.x}" y="${it.y}" font-size="${it.size}" ${it.bold ? 'font-weight="700"' : ""} fill="${it.color || "#111"}" ${it.anchor === "end" ? 'text-anchor="end"' : ""}>${esc(it.s)}</text>`);
    } else if (it.t === "line") {
      parts.push(`<polyline points="${it.pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="${it.color}" stroke-width="${it.sw}" ${it.dash ? `stroke-dasharray="${it.dash.join(" ")}"` : ""}/>`);
    } else if (it.t === "phase") {
      const dash = DASH[it.p] ? `stroke-dasharray="${DASH[it.p].map(v => v * 0.8).join(" ")}"` : "";
      parts.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" rx="0.8" fill="${PHASE_TINT[it.p]}" stroke="${PHASE_COLORS[it.p]}" stroke-width="0.6" ${dash}/>`);
      parts.push(`<text x="${it.x + it.w / 2}" y="${it.y + it.h * 0.74}" font-size="${Math.min(3.2, it.h * 0.7)}" font-weight="800" text-anchor="middle" fill="#111">${it.p}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${layout.width + 4} ${layout.height + 4}" width="${(layout.width + 4) * 3.2}" height="${(layout.height + 4) * 3.2}" font-family="Helvetica, Arial, sans-serif" class="schema-svg" role="img" aria-label="Schema des Stromnetzes">${parts.join("")}</svg>`;
}

// ---------- Ausgabe als PDF (A3 quer) ----------

const hex = c => {
  let v = String(c).replace("#", "");
  if (v.length === 3) v = v.split("").map(x => x + x).join("");
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
};
const clean = s => String(s ?? "").replace(/[^\x20-\x7E -ÿ€–—…·•]/g, "");

export async function buildSchemaPdf(project, layout, appVersion, loadJsPDF) {
  const { jsPDF } = await loadJsPDF();
  const doc = new jsPDF({ unit: "mm", format: "a3", orientation: "landscape" });
  const PW = 420, PH = 297, M = 12, HEAD = 14, FOOT = 10;
  const availW = PW - 2 * M, availH = PH - 2 * M - HEAD - FOOT;
  const scale = Math.min(1, availW / layout.width);
  // Seitenumbrüche möglichst zwischen Kästen setzen, nie mitten durch einen Kasten (außer er ist größer als eine Seite)
  const cuts = [0];
  const maxSpan = availH / scale;
  let start = 0;
  while (layout.height - start > maxSpan) {
    let end = start + maxSpan;
    for (let guard = 0; guard < 50; guard++) {
      const hit = layout.boxes.find(([a, b]) => a < end - 0.01 && b > end + 0.01 && a > start + 5);
      if (!hit) break;
      end = hit[0] - 1;
    }
    if (end <= start + 5) end = start + maxSpan;
    cuts.push(end);
    start = end;
  }
  const pages = cuts.map((c, i) => [c, cuts[i + 1] ?? layout.height]);
  const stamp = new Date().toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  pages.forEach(([y0, y1], pi) => {
    if (pi > 0) doc.addPage("a3", "landscape");
    doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(0);
    doc.text(clean(`Schema · ${project.name}`), M, M + 6);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(clean("L1 durchgezogen · L2 gestrichelt · L3 gepunktet. Farbige Linie = einphasiger Abgang, schwarze Linie = dreiphasig."), PW - M, M + 6, { align: "right" });
    const ox = M, oy = M + HEAD - y0 * scale;
    for (const it of layout.items) {
      const iy = it.t === "line" ? Math.min(...it.pts.map(p => p[1])) : it.y;
      const iy2 = it.t === "line" ? Math.max(...it.pts.map(p => p[1])) : it.y + (it.h || 0);
      if (iy2 < y0 - 0.1 || iy > y1 + 0.1) continue;
      const X = v => ox + v * scale, Y = v => oy + v * scale;
      if (it.t === "rect") {
        if (it.fill && it.fill !== "none") doc.setFillColor(...hex(it.fill));
        const hasStroke = it.stroke && it.stroke !== "none";
        if (hasStroke) { doc.setDrawColor(...hex(it.stroke)); doc.setLineWidth((it.sw || 0.2) * scale); }
        doc.setLineDashPattern([], 0);
        const mode = it.fill && it.fill !== "none" ? (hasStroke ? "FD" : "F") : "S";
        if (it.r) doc.roundedRect(X(it.x), Y(it.y), it.w * scale, it.h * scale, it.r * scale, it.r * scale, mode);
        else doc.rect(X(it.x), Y(it.y), it.w * scale, it.h * scale, mode);
      } else if (it.t === "text") {
        doc.setFont("helvetica", it.bold ? "bold" : "normal");
        doc.setFontSize((it.size * scale) / 0.3528);
        doc.setTextColor(...hex(it.color || "#111111"));
        doc.text(clean(it.s), X(it.x), Y(it.y), it.anchor === "end" ? { align: "right" } : undefined);
      } else if (it.t === "line") {
        doc.setDrawColor(...hex(it.color)); doc.setLineWidth(it.sw * scale);
        doc.setLineDashPattern(it.dash ? it.dash.map(v => v * scale * 1.5) : [], 0);
        for (let k = 1; k < it.pts.length; k++) {
          doc.line(X(it.pts[k - 1][0]), Y(it.pts[k - 1][1]), X(it.pts[k][0]), Y(it.pts[k][1]));
        }
        doc.setLineDashPattern([], 0);
      } else if (it.t === "phase") {
        doc.setFillColor(...hex(PHASE_TINT[it.p])); doc.setDrawColor(...hex(PHASE_COLORS[it.p]));
        doc.setLineWidth(0.6 * scale);
        doc.setLineDashPattern(DASH[it.p] ? DASH[it.p].map(v => v * scale * 0.8) : [], 0);
        doc.rect(X(it.x), Y(it.y), it.w * scale, it.h * scale, "FD");
        doc.setLineDashPattern([], 0);
        doc.setFont("helvetica", "bold"); doc.setFontSize((Math.min(3.2, it.h * 0.7) * scale) / 0.3528); doc.setTextColor(0);
        doc.text(it.p, X(it.x + it.w / 2), Y(it.y + it.h * 0.74), { align: "center" });
      }
    }
    // Abdeckung oben/unten, damit angeschnittene Teile nicht in Kopf/Fuß ragen
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, PW, M + HEAD - 2, "F");
    doc.rect(0, PH - M - FOOT + 2, PW, M + FOOT, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(0);
    doc.text(clean(`Schema · ${project.name}`), M, M + 6);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10);
    doc.text(clean("L1 durchgezogen · L2 gestrichelt · L3 gepunktet. Farbige Linie = einphasiger Abgang, schwarze Linie = dreiphasig."), PW - M, M + 6, { align: "right" });
    doc.setFontSize(9); doc.setTextColor(90);
    doc.text(clean(`${project.name} · Schema · Stand ${stamp} · PowerPlaner ${appVersion}`), M, PH - M);
    doc.text(`Seite ${pi + 1} von ${pages.length}`, PW - M, PH - M, { align: "right" });
  });
  doc.setProperties({ title: clean(`Schema ${project.name}`) });
  return doc;
}
