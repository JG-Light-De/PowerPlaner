// Erzeugt die Hilfe-PDFs aus hilfe.html (Quick-Start 1 Seite und Handbuch), A4 hoch.
// Aufruf im Repo-Ordner: node tools/hilfe-pdf.mjs   (braucht Playwright mit Chromium)
// Nach jeder Änderung an hilfe.html neu erzeugen und mit einchecken.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const src = pathToFileURL(resolve("hilfe.html")).href;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(src);
await page.emulateMedia({ media: "print", colorScheme: "light" });

const footer = title => `<div style="font-size:8px;color:#666;width:100%;padding:0 14mm;display:flex;justify-content:space-between;font-family:sans-serif">
  <span>${title}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;

async function make(mode, file, title) {
  await page.evaluate(m => { document.body.className = m; }, mode);
  await page.pdf({
    path: file, format: "A4", printBackground: true, preferCSSPageSize: true,
    displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: footer(title),
  });
  console.log("geschrieben:", file);
}

await make("only-quickstart", "hilfe/PowerPlaner-Quick-Start.pdf", "PowerPlaner · Quick-Start");
await make("only-handbook", "hilfe/PowerPlaner-Handbuch.pdf", "PowerPlaner · Handbuch");
await browser.close();
