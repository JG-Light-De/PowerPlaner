// PowerPlaner – Service Worker: macht die App offline nutzbar.
// Beim Installieren werden alle Dateien der aktuellen Version gespeichert.
// Die Startseite wird zuerst aus dem Netz geholt (damit Updates ankommen), ohne Netz aus dem Speicher.
// Alle übrigen Dateien tragen ?v=<Version> und ändern sich nie, deshalb zuerst aus dem Speicher.
// Bei jedem Release wird ?v= hier mit hochgezählt (siehe README).

const V = "?v=0.15.4";
const CACHE = "powerplaner-" + V.slice(3);
const FILES = [
  "./",
  "./index.html",
  "./hilfe.html",
  "./hilfe/PowerPlaner-Quick-Start.pdf",
  "./hilfe/PowerPlaner-Handbuch.pdf",
  "./manifest.webmanifest",
  "./css/style.css" + V,
  "./js/app.js" + V,
  "./js/model.js" + V,
  "./js/storage.js" + V,
  "./js/transfer.js" + V,
  "./js/dom.js" + V,
  "./js/pdf.js" + V,
  "./js/schema.js" + V,
  "./js/starter-devices.js" + V,
  "./js/starter-distros.js" + V,
  "./js/picker.js" + V,
  "./js/vendor/jspdf.umd.min.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("powerplaner-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nur die Seiten der App selbst (Startseite, Hilfe) gesondert behandeln. Andere Aufrufe, z. B. ein
  // geöffnetes Hilfe-PDF, dürfen nicht als Startseite gespeichert werden.
  const scope = new URL(self.registration.scope).pathname;
  const isApp = url.pathname === scope || url.pathname === scope + "index.html";
  const isHelp = url.pathname === scope + "hilfe.html";
  if (req.mode === "navigate" && (isApp || isHelp)) {
    // Startseite bzw. Hilfe: Netz zuerst (höchstens 4 Sekunden warten), sonst gespeicherte Version.
    const page = isHelp ? "./hilfe.html" : "./index.html";
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await withTimeout(fetch(req, { cache: "no-cache" }), 4000);
        if (res.ok) cache.put(page, res.clone());
        return res;
      } catch {
        return (await cache.match(page)) || (await cache.match("./")) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === "basic") {
      const cache = await caches.open(CACHE);
      cache.put(req, res.clone());
    }
    return res;
  })());
});
