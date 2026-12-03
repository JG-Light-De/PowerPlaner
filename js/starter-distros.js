// PowerPlaner – fertige Verteiler (Vorlagen) nach Herstellerangaben.
// Quelle: INDU-Shop distro-direct.com, gelesen am 3.12.2026.
// „≈“ im Hinweis = vom Hersteller nicht angegeben, sinnvoll angenommen.

const PH = ["L1", "L2", "L3"];

// Multicore III: 4 Multicore-Abgänge (Harting 16-polig, Belegung 1–9 nach DIN 15765),
// zusammen 24 RCBO 16 A C 30 mA. Jeder Kreis endet an der Multicore-Box als Schuko,
// deshalb ist hier jeder Kreis ein eigener einphasiger Abgang.
function multicoreIII(order) {
  const outlets = [];
  for (let mc = 1; mc <= 4; mc++) {
    for (let k = 1; k <= 6; k++) {
      outlets.push({
        name: `MC${mc} Kreis ${k}`, connector: "schuko", fuse: 16, characteristic: "C", rcd: true,
        phase: order(k), note: `Multicore ${mc}, Kanal ${k} (an der Multicore-Box Schuko ${k}). RCBO 16 A C 30 mA.`,
      });
    }
  }
  return outlets;
}

export const STARTER_DISTROS = [
  {
    name: "INDU EVM Multicore III Black Edition",
    connector: "cee63r", fuse: 63,
    note: "Eingang CEE 63 A, 4x Multicore H-B16 (1-9) mit 24x RCBO 16 A C 30 mA, je Multicore eine Box mit 6x Schuko. Phasenfolge je Multicore (von Joni bestätigt): Kreis 1–6 = L1, L2, L3, L1, L2, L3. Quelle: https://distro-direct.com/en/power-distribution/eventmaster-evm/black-edition-evm-package-3-99900019",
    outlets: multicoreIII(k => PH[(k - 1) % 3]),
  },
  {
    name: "INDU EVM 32A SE (Smart Enclosure)",
    connector: "cee32r", fuse: 32,
    note: "Eingang CEE 32 A 5-polig mit Haupt-FI 40 A 30 mA 4-polig. 2x CEE 16 A (je LS 16 A C 3-polig), 6x Schuko an 3x LS 16 A C 1-polig (je 2 Schuko an einer Sicherung). ≈ Phasen der Schuko-Paare angenommen. Quelle: https://www.distro-direct.com/en/power-distribution/eventmaster-evm/thermolene-eventmaster-evm-32a-se-11412833",
    outlets: [
      { name: "CEE 16 1", connector: "cee16r", fuse: 16, characteristic: "C", rcd: true, phase: "L1", note: "LS 16 A C 3-polig, hinter Haupt-FI" },
      { name: "CEE 16 2", connector: "cee16r", fuse: 16, characteristic: "C", rcd: true, phase: "L1", note: "LS 16 A C 3-polig, hinter Haupt-FI" },
      { name: "Schuko 1+2", connector: "schuko", fuse: 16, characteristic: "C", rcd: true, phase: "L1", note: "2 Schuko-Steckdosen an einer Sicherung (LS 16 A C), zusammen max. 16 A" },
      { name: "Schuko 3+4", connector: "schuko", fuse: 16, characteristic: "C", rcd: true, phase: "L2", note: "2 Schuko-Steckdosen an einer Sicherung (LS 16 A C), zusammen max. 16 A" },
      { name: "Schuko 5+6", connector: "schuko", fuse: 16, characteristic: "C", rcd: true, phase: "L3", note: "2 Schuko-Steckdosen an einer Sicherung (LS 16 A C), zusammen max. 16 A" },
    ],
  },
];
