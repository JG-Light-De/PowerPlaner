// PowerPlaner – Einstieg. Wird in Schritt 1 durch die eigentliche App ersetzt.
const APP_VERSION = "0.0.1";

document.getElementById("version").textContent = "Version " + APP_VERSION;

const wide = window.matchMedia("(min-width: 900px)").matches;
document.getElementById("device").textContent =
  "Erkannte Ansicht: " + (wide ? "Laptop/Desktop" : "Handy");
