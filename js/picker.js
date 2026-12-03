// PowerPlaner – Geräteauswahl.
// Am Handy als Vollbild, am Laptop als Fenster. Suche (auch Teilwörter), Filter nach Kategorie und Hersteller,
// Favoriten und zuletzt genutzte Geräte oben, Mehrfachauswahl mit Stückzahl.

import { h, clear } from "./dom.js?v=0.15.2";
import { libraryDisplayName, formatWatts, createLibraryDevice } from "./model.js?v=0.15.2";
import { loadLibrary, saveLibrary } from "./storage.js?v=0.15.2";

const RECENT_KEY = "powerplaner.v1.recentDevices";
export const CATEGORIES = ["Licht", "Ton", "Catering", "Sonstiges"];
const OTHERS = "Aus deinen Projekten";

function readRecent() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function rememberRecent(keys) {
  const list = [...keys, ...readRecent().filter(k => !keys.includes(k))].slice(0, 15);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* egal */ }
}

export const categoryOf = d => CATEGORIES.includes(d.category) ? d.category : "Sonstiges";

// Ein Wort im Suchfeld muss irgendwo in Hersteller, Name oder Alias vorkommen (Groß/klein egal).
function matches(item, query) {
  const hay = `${item.manufacturer} ${item.name} ${(item.aliases || []).join(" ")}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w));
}

/**
 * Öffnet die Auswahl. Ergebnis: Liste [{ name, watts, qty, typeId }] oder null (abgebrochen).
 * opts.title     Überschrift
 * opts.single    true = nur ein Gerät wählen (Antippen wählt sofort)
 * opts.known     weitere bekannte Geräte [{name, watts}] (z. B. aus anderen Projekten)
 * opts.actionLabel  Text auf dem Knopf unten (Standard „Hinzufügen“)
 */
export function openDevicePicker(opts = {}) {
  return new Promise(resolve => {
    const lib = loadLibrary();
    const libNames = new Set(lib.devices.map(d => libraryDisplayName(d).toLowerCase()));
    const items = [
      ...lib.devices.map(d => ({
        key: d.id, typeId: d.id, manufacturer: d.manufacturer || "Ohne Hersteller", name: d.name,
        label: libraryDisplayName(d), watts: Number(d.watts) || 0, category: categoryOf(d),
        favorite: !!d.favorite, estimated: !!d.estimated, aliases: d.aliases, lib: d,
      })),
      ...(opts.known || []).filter(k => !libNames.has(String(k.name).toLowerCase())).map((k, i) => ({
        key: "known-" + i, typeId: null, manufacturer: OTHERS, name: k.name, label: k.name,
        watts: Number(k.watts) || 0, category: "Sonstiges", favorite: false,
      })),
    ];
    const byKey = new Map(items.map(i => [i.key, i]));
    const recent = readRecent().filter(k => byKey.has(k));
    const sel = new Map();   // key -> Stückzahl
    let query = "", cat = null, man = null;
    let customCount = 0;

    const done = result => {
      backdrop.remove();
      document.body.classList.remove("picker-open");
      document.removeEventListener("keydown", onKey);
      resolve(result);
    };
    const onKey = e => { if (e.key === "Escape") done(null); };

    const finish = () => {
      const out = [...sel].filter(([, q]) => q > 0).map(([k, q]) => {
        const it = byKey.get(k);
        return { name: it.label, watts: it.watts, qty: q, typeId: it.typeId };
      });
      if (!out.length) return;
      rememberRecent([...sel.keys()].filter(k => byKey.get(k).typeId));
      done(out);
    };

    // ---------- Aufbau ----------
    const search = h("input", {
      type: "search", class: "picker-search", placeholder: "Suchen, z. B. mega", "aria-label": "Gerät suchen",
      oninput: e => { query = e.target.value; drawList(); },
    });
    const chipsCat = h("div", { class: "chip-row", role: "group", "aria-label": "Kategorie" });
    const chipsMan = h("div", { class: "chip-row chip-scroll", role: "group", "aria-label": "Hersteller" });
    const list = h("div", { class: "picker-list" });
    const customBox = h("div", { class: "pick-custom", hidden: true });
    const customBtn = h("button", { type: "button", class: "btn small pick-custom-btn", "aria-expanded": "false", onclick: () => toggleCustom() }, "+ Eigenes Gerät");
    const footer = h("div", { class: "picker-footer" });

    const panel = h("div", { class: "picker", role: "dialog", "aria-modal": "true", "aria-label": opts.title || "Geräte auswählen" },
      h("div", { class: "picker-head" },
        h("strong", {}, opts.title || "Geräte auswählen"),
        h("button", { class: "icon-btn picker-close", "aria-label": "Schließen", onclick: () => done(null) }, "✕")),
      h("div", { class: "picker-filters" }, h("div", { class: "picker-searchrow" }, search, customBtn), customBox, chipsCat, chipsMan),
      list,
      footer,
    );
    const backdrop = h("div", { class: "picker-backdrop", onclick: e => { if (e.target === backdrop) done(null); } }, panel);

    // ---------- Filter-Chips ----------
    function drawChips() {
      clear(chipsCat);
      const catCount = c => items.filter(i => i.category === c).length;
      chipsCat.append(
        chip("Alle", cat === null, () => { cat = null; man = null; drawChips(); drawList(); }),
        ...CATEGORIES.map(c => chip(`${c} (${catCount(c)})`, cat === c, () => {
          cat = cat === c ? null : c; man = null; drawChips(); drawList();
        })),
      );
      clear(chipsMan);
      const mans = [...new Set(items.filter(i => !cat || i.category === cat).map(i => i.manufacturer))]
        .sort((a, b) => a === OTHERS ? 1 : b === OTHERS ? -1 : a.localeCompare(b, "de"));
      chipsMan.append(...mans.map(m => chip(m, man === m, () => { man = man === m ? null : m; drawChips(); drawList(); })));
      chipsMan.hidden = mans.length < 2;
    }
    function chip(text, on, onclick) {
      return h("button", { type: "button", class: "chip" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false", onclick }, text);
    }

    // ---------- Liste ----------
    function row(it) {
      const q = sel.get(it.key) || 0;
      const star = it.lib
        ? h("button", {
            type: "button", class: "fav" + (it.favorite ? " on" : ""), title: it.favorite ? "Favorit entfernen" : "Als Favorit markieren",
            "aria-label": it.favorite ? "Favorit entfernen" : "Als Favorit markieren", "aria-pressed": it.favorite ? "true" : "false",
            onclick: e => {
              e.stopPropagation();
              it.favorite = !it.favorite;
              it.lib.favorite = it.favorite;
              saveLibrary(lib);
              drawList();
            },
          }, it.favorite ? "★" : "☆")
        : h("span", { class: "fav-spacer" });
      const info = h("div", { class: "pick-info" },
        h("span", { class: "pick-name" }, it.name),
        h("span", { class: "pick-meta" }, [it.manufacturer !== "Ohne Hersteller" ? it.manufacturer : "", `${it.estimated ? "≈ " : ""}${formatWatts(it.watts)}`].filter(Boolean).join(" · ")));
      if (opts.single) {
        return h("button", { type: "button", class: "pick-row single", onclick: () => {
          if (it.typeId) rememberRecent([it.key]);
          done([{ name: it.label, watts: it.watts, qty: 1, typeId: it.typeId }]);
        } }, star, info);
      }
      const set = v => { if (v > 0) sel.set(it.key, v); else sel.delete(it.key); drawList(); drawFooter(); };
      const ctrl = q > 0
        ? h("div", { class: "qty" },
            h("button", { type: "button", class: "qty-btn", "aria-label": "Eins weniger", onclick: e => { e.stopPropagation(); set(q - 1); } }, "−"),
            h("input", { type: "number", min: 0, inputmode: "numeric", value: q, "aria-label": "Stück",
              onclick: e => e.stopPropagation(),
              onchange: e => set(Math.max(0, Math.round(Number(e.target.value) || 0))) }),
            h("button", { type: "button", class: "qty-btn", "aria-label": "Eins mehr", onclick: e => { e.stopPropagation(); set(q + 1); } }, "+"))
        : h("button", { type: "button", class: "qty-btn add", "aria-label": `${it.label} hinzufügen`, onclick: e => { e.stopPropagation(); set(1); } }, "+");
      return h("div", { class: "pick-row" + (q > 0 ? " picked" : ""), onclick: () => { if (!q) set(1); } }, star, info, ctrl);
    }

    function section(title, rows) {
      if (!rows.length) return null;
      return h("section", { class: "pick-section" }, h("h3", {}, title), ...rows);
    }

    function drawList() {
      const scroll = list.scrollTop;
      clear(list);
      const filtered = items.filter(i => (!cat || i.category === cat) && (!man || i.manufacturer === man) && (!query.trim() || matches(i, query)));
      const plain = !query.trim() && !cat && !man;
      const blocks = [];
      const chosenCustom = items.filter(i => i.custom && sel.get(i.key));
      if (chosenCustom.length) blocks.push(section("Eigene Geräte", chosenCustom.map(row)));
      if (plain) {
        blocks.push(section("★ Favoriten", items.filter(i => i.favorite).map(row)));
        blocks.push(section("Zuletzt genutzt", recent.map(k => byKey.get(k)).filter(i => i && !i.favorite).slice(0, 8).map(row)));
      } else if (!filtered.length) {
        blocks.push(h("p", { class: "muted pick-empty" }, "Nichts gefunden. Mit „+ Eigenes Gerät“ oben trägst du es selbst ein."));
      }
      const groups = new Map();
      for (const it of filtered.filter(i => !i.custom)) {
        if (!groups.has(it.manufacturer)) groups.set(it.manufacturer, []);
        groups.get(it.manufacturer).push(it);
      }
      const names = [...groups.keys()].sort((a, b) => a === OTHERS ? 1 : b === OTHERS ? -1 : a.localeCompare(b, "de"));
      for (const m of names) {
        blocks.push(section(m, groups.get(m).sort((a, b) => a.name.localeCompare(b.name, "de")).map(row)));
      }
      if (!items.length) blocks.push(h("p", { class: "muted pick-empty" }, "Deine Bibliothek ist noch leer. Unter Bibliothek → Geräte kannst du die Startliste laden. Oder trag oben mit „+ Eigenes Gerät“ selbst eins ein."));
      list.append(...blocks.filter(Boolean));
      list.scrollTop = scroll;
    }

    // ---------- Eigenes Gerät ----------
    function toggleCustom(force) {
      const open = force ?? customBox.hidden;
      customBox.hidden = !open;
      customBtn.setAttribute("aria-expanded", open ? "true" : "false");
      customBtn.classList.toggle("on", open);
      clear(customBox);
      if (open) { customBox.append(...customForm()); customBox.querySelector("input").focus(); }
    }

    function customForm() {
      const name = h("input", { type: "text", placeholder: "Name, z. B. Hazer", "aria-label": "Name" });
      const watts = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "Watt", "aria-label": "Watt je Stück" });
      const category = h("select", { "aria-label": "Kategorie" }, CATEGORIES.map(c => h("option", { value: c, selected: c === (cat || "Licht") }, c)));
      const keep = h("input", { type: "checkbox", checked: true });
      if (query.trim()) name.value = query.trim();
      const add = () => {
        if (!name.value.trim()) { name.focus(); return; }
        if (!watts.value) { watts.focus(); return; }
        let it;
        if (keep.checked) {
          const d = createLibraryDevice({ name: name.value, watts: watts.value });
          d.category = category.value;
          lib.devices.push(d);
          saveLibrary(lib);
          it = { key: d.id, typeId: d.id, manufacturer: "Ohne Hersteller", name: d.name, label: d.name, watts: d.watts, category: d.category, favorite: false, lib: d, custom: true };
        } else {
          it = { key: "custom-" + (++customCount), typeId: null, manufacturer: "Ohne Hersteller", name: name.value.trim(), label: name.value.trim(), watts: Number(watts.value) || 0, category: category.value, custom: true };
        }
        items.push(it); byKey.set(it.key, it);
        if (opts.single) { done([{ name: it.label, watts: it.watts, qty: 1, typeId: it.typeId }]); return; }
        sel.set(it.key, 1);
        query = ""; search.value = "";
        toggleCustom(false);
        drawChips(); drawList(); drawFooter();
        list.scrollTop = 0;
      };
      [name, watts].forEach(el => el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } }));
      return [
        h("div", { class: "pick-custom-row" }, name, watts, category),
        h("div", { class: "pick-custom-actions" },
          h("label", { class: "check" }, keep, " Auch in der Bibliothek speichern"),
          h("button", { type: "button", class: "btn primary small", onclick: add }, opts.single ? "Übernehmen" : "Zur Auswahl")),
      ];
    }

    function drawFooter() {
      clear(footer);
      if (opts.single) {
        footer.append(h("button", { class: "btn", onclick: () => done(null) }, "Abbrechen"));
        return;
      }
      const chosen = [...sel].filter(([, q]) => q > 0);
      const pieces = chosen.reduce((s, [, q]) => s + q, 0);
      const watts = chosen.reduce((s, [k, q]) => s + byKey.get(k).watts * q, 0);
      footer.append(...[
        h("span", { class: "pick-sum" }, chosen.length ? `${chosen.length} ${chosen.length === 1 ? "Gerätetyp" : "Gerätetypen"} · ${pieces} Stück · ${formatWatts(watts)}` : "Noch nichts ausgewählt"),
        chosen.length > 0 && h("button", { class: "btn small", onclick: () => { sel.clear(); drawList(); drawFooter(); } }, "Leeren"),
        h("button", { class: "btn primary", disabled: !chosen.length, onclick: finish }, opts.actionLabel || "Hinzufügen"),
      ].filter(Boolean));
    }

    drawChips(); drawList(); drawFooter();
    if (!items.length) toggleCustom(true);
    document.body.append(backdrop);
    document.body.classList.add("picker-open");
    document.addEventListener("keydown", onKey);
    // Am Handy nicht sofort die Tastatur aufklappen, am Laptop direkt tippen können.
    if (window.matchMedia("(min-width: 700px)").matches) search.focus();
  });
}
