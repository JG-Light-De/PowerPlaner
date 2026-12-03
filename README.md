# PowerPlaner

Stromphasenplaner für Veranstaltungen: verteilt Verbraucher auf L1, L2 und L3, prüft jede Absicherung und erstellt Stecklisten und ein Schema für den Aufbau.

**App öffnen:** https://jg-light-de.github.io/PowerPlaner/

## Technik

- Reines HTML, CSS und JavaScript, ohne Server und ohne Build-Schritt
- Gehostet über GitHub Pages (Branch `main`, Ordner `/`)
- Daten bleiben im Browser (localStorage) und lassen sich als JSON-Datei speichern und laden

## Aufbau

- `js/model.js`: Datenmodell und Regeln (ohne Oberfläche)
- `js/storage.js`: Speichern im Browser
- `js/app.js`: Oberfläche (Projektliste, Baum, Detailansicht)
- `js/dom.js`: kleine Helfer zum Erzeugen von HTML
- `js/transfer.js`: Speichern und Laden als Datei (Projekt, Bibliothek, Komplett-Sicherung)
- `js/pdf.js`: Stecklisten als PDF (A4 hoch, jsPDF liegt in `js/vendor/`)
- `js/schema.js`: grafisches Schema (Ansicht als SVG und PDF auf A3 quer)
- `hilfe.html`: Quick-Start und Handbuch (ohne JavaScript, offline verfügbar). Bei neuen Funktionen hier mit beschreiben
- `hilfe/*.pdf`: dieselben Texte als PDF. Nach jeder Änderung an `hilfe.html` neu erzeugen mit `node tools/hilfe-pdf.mjs` (braucht Playwright mit Chromium) und mit einchecken

## Neue Version veröffentlichen

Browser speichern CSS und JavaScript zwischen. Damit eine neue Version sicher ankommt, steht hinter jeder eingebundenen Datei `?v=<Version>`. Bei jeder Änderung die Versionsnummer überall gleich hochzählen (`index.html`, `sw.js`, Importe in `js/*.js` und `APP_VERSION` in `js/app.js`), z. B. `sed -i "s/?v=0.9.0/?v=0.9.1/g" index.html sw.js js/*.js`.

Offline: `sw.js` (Service Worker) speichert beim ersten Besuch alle Dateien der aktuellen Version. Neue Dateien dort in die Liste `FILES` eintragen. `manifest.webmanifest` und `icons/` machen die App installierbar.
