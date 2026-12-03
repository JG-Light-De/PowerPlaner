// Kleine Helfer zum Erzeugen von HTML-Elementen.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value);
    else if (key === "value") el.value = value;
    else if (key === "checked") el.checked = !!value;
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, value);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function clear(el) {
  // remove() statt removeChild(): wirft keinen Fehler, wenn ein Feld beim Verlassen schon selbst neu gezeichnet hat.
  while (el.firstChild) el.firstChild.remove();
  return el;
}

export function phaseBadge(phase, small = false) {
  return h("span", { class: `phase-badge ${phase.toLowerCase()}${small ? " small" : ""}` }, phase);
}

export function phaseBadges(phases, small = true) {
  if (!phases || !phases.length) return h("span", { class: "phase-badge none small" }, "keine");
  return h("span", { class: "phase-badges" }, phases.map(p => phaseBadge(p, small)));
}

export function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}
