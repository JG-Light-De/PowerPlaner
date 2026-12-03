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

## Neue Version veröffentlichen

Browser speichern CSS und JavaScript zwischen. Damit eine neue Version sicher ankommt, steht hinter jeder eingebundenen Datei `?v=<Version>`. Bei jeder Änderung die Versionsnummer überall gleich hochzählen (`index.html`, Importe in `js/*.js` und `APP_VERSION` in `js/app.js`).
