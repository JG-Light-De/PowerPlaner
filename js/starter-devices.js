// PowerPlaner – Startliste für die Gerätebibliothek.
// Werte aus Herstellerdatenblättern (recherchiert am 3.12.2026), Quelle steht in note.
// estimated: true = Schätzwert, weil das Datenblatt keinen Netzwert nennt.
// Ton: Werte für typischen Betrieb laut Hersteller (L-Acoustics: 1/3 Leistung, RCF HDL: Dauerstrom).

export const STARTER_DEVICES = [
 {
  "manufacturer": "Ayrton",
  "name": "Bora-S",
  "watts": 1150,
  "category": "Licht",
  "note": "≈ Schätzwert: Ayrton-Katalog 2019, Wert noch nicht genau geprüft · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf",
  "estimated": true
 },
 {
  "manufacturer": "Ayrton",
  "name": "Cobra",
  "watts": 480,
  "category": "Licht",
  "note": "Datenblatt: max, Inrush @230V · https://www.procom-me.com/cdn/shop/files/COBRA-Specification-Sheet-V10.pdf",
  "inrushA": 4.17
 },
 {
  "manufacturer": "Ayrton",
  "name": "Diablo-S",
  "watts": 550,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Diablo-TC",
  "watts": 550,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Domino Profile",
  "watts": 1800,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/produit/domino/"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Ghibli-S",
  "watts": 800,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Huracán-X",
  "watts": 1400,
  "category": "Licht",
  "note": "≈ Schätzwert: Ayrton-Katalog 2019, Wert noch nicht genau geprüft · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf",
  "estimated": true
 },
 {
  "manufacturer": "Ayrton",
  "name": "Khamsin-S",
  "watts": 1150,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Khamsin-TC",
  "watts": 1150,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Levante-S",
  "watts": 550,
  "category": "Licht",
  "note": "≈ Schätzwert: Ayrton-Katalog 2019, Wert noch nicht genau geprüft · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf",
  "estimated": true
 },
 {
  "manufacturer": "Ayrton",
  "name": "Merak-CS",
  "watts": 400,
  "category": "Licht",
  "note": "≈ Schätzwert: Ayrton-Katalog 2019, Wert noch nicht genau geprüft · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf",
  "estimated": true
 },
 {
  "manufacturer": "Ayrton",
  "name": "Mistral-S",
  "watts": 450,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Mistral-TC",
  "watts": 450,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf"
 },
 {
  "manufacturer": "Ayrton",
  "name": "NandoBeam-S6",
  "watts": 650,
  "category": "Licht",
  "note": "≈ Schätzwert: Ayrton-Katalog 2019, Wert noch nicht genau geprüft · https://www.ayrton.eu/wp-content/uploads/2019/05/AYRTON-2019.pdf",
  "estimated": true
 },
 {
  "manufacturer": "Ayrton",
  "name": "Perseo Profile",
  "watts": 800,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ayrton.eu/produit/perseo/"
 },
 {
  "manufacturer": "Ayrton",
  "name": "Rivale Profile",
  "watts": 750,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.ampco-flashlight.com/wp-content/uploads/2023/05/RivaleProfile.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Maverick Storm 1 Beam",
  "watts": 467,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/MAVERICKSTORM1BEAM.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Maverick Storm 1 Hybrid",
  "watts": 647,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/MAVERICKSTORM1HYBRID.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Maverick Storm 1 Spot",
  "watts": 704,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/MAVERICKSTORM1SPOT.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Maverick Storm 1 Wash",
  "watts": 461,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/MAVERICKSTORM1WASH.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Rogue R1X Wash",
  "watts": 299,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/ROGUER1XWASH.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Rogue R2X Beam",
  "watts": 382,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/ROGUER2XBEAM.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Rogue R2X Spot",
  "watts": 481,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/ROGUER2XSPOT.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Rogue R2X Wash",
  "watts": 344,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/ROGUER2XWASH.pdf"
 },
 {
  "manufacturer": "Chauvet Professional",
  "name": "Rogue R3X Wash",
  "watts": 650,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://chauvetprofessional.com/wp-content/uploads/pdf/en/ROGUER3XWASH.pdf"
 },
 {
  "manufacturer": "ETC",
  "name": "Source Four 750 W",
  "watts": 750,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung (HPL 750 W), kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "GLP",
  "name": "JDC Burst 1",
  "watts": 1400,
  "category": "Licht",
  "note": "Datenblatt: max @230V · https://glp.de/files/products/jdc-burst-1-product-data/JDC-Burst-1_Datasheet-Rev20250703.pdf"
 },
 {
  "manufacturer": "GLP",
  "name": "JDC Line 1000",
  "watts": 1600,
  "category": "Licht",
  "note": "Datenblatt: max · https://glp.de/files/products/jdc-line-500-product-data/GLP_JDC-Line.pdf"
 },
 {
  "manufacturer": "GLP",
  "name": "JDC Line 500",
  "watts": 800,
  "category": "Licht",
  "note": "Datenblatt: max · https://glp.de/files/products/jdc-line-500-product-data/GLP_JDC-Line.pdf"
 },
 {
  "manufacturer": "GLP",
  "name": "impression X4",
  "watts": 350,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://goknight.com/content/documentation/61574-ImpressionX4Datasheet%20(1).pdf"
 },
 {
  "manufacturer": "GLP",
  "name": "impression X4 Bar 20",
  "watts": 400,
  "category": "Licht",
  "note": "Datenblatt: typisch @230V, kein Max angegeben · https://glp.de/en/component/content/article/impression-x4-bar-20-product-data?catid=55"
 },
 {
  "manufacturer": "GLP",
  "name": "impression X4 S",
  "watts": 350,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://fullcompass.com/common/files/61190-ImpressionX4SDatasheet.pdf"
 },
 {
  "manufacturer": "GLP",
  "name": "impression X4 XL",
  "watts": 1200,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://www.fullcompass.com/common/files/61578-impressionX4XLDatasheet.pdf"
 },
 {
  "manufacturer": "Generisch",
  "name": "Blinder 2-Lite (DWE 650 W)",
  "watts": 1300,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung 2x 650 W, kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "Generisch",
  "name": "Blinder 4-Lite (DWE 650 W)",
  "watts": 2600,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung 4x 650 W, kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "Generisch",
  "name": "PAR 64 1000 W",
  "watts": 1000,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung, kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "Generisch",
  "name": "Stufenlinse 1 kW",
  "watts": 1000,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung, kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "Generisch",
  "name": "Stufenlinse 2 kW",
  "watts": 2000,
  "category": "Licht",
  "note": "Leuchtmittel-Nennleistung, kein Herstellerdatenblatt"
 },
 {
  "manufacturer": "Martin",
  "name": "MAC Aura",
  "watts": 260,
  "category": "Licht",
  "note": "Datenblatt: max 260 W (typ 228 W @230V) · https://www.fullcompass.com/common/files/37536-MACAuraDataSheet.pdf"
 },
 {
  "manufacturer": "Martin",
  "name": "MAC Encore Performance",
  "watts": 580,
  "category": "Licht",
  "note": "Datenblatt: typisch 580 W @230V, kein Max angegeben · https://goknight.com/content/documentation/MAC_Encore_SpecSheet.pdf",
  "inrushA": 10.3
 },
 {
  "manufacturer": "Martin",
  "name": "MAC Ultra Performance",
  "watts": 1450,
  "category": "Licht",
  "note": "Datenblatt: max 1450 W · https://www.fullcompass.com/common/files/86988-MACUltraPerformanceDatasheet.pdf",
  "inrushA": 17.0
 },
 {
  "manufacturer": "Martin",
  "name": "MAC Viper Profile",
  "watts": 1186,
  "category": "Licht",
  "note": "Datenblatt: typisch 1186 W @230V, kein Max angegeben · https://www.fullcompass.com/common/files/17102-MACViperSpecificationSheet.pdf",
  "inrushA": 16.2
 },
 {
  "manufacturer": "Robe",
  "name": "BMFL Blade",
  "watts": 2000,
  "category": "Licht",
  "note": "Datenblatt: max @200-240V · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "BMFL FollowSpot",
  "watts": 2000,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://cdn.aws.robe.cz/print/en_product_637.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "BMFL Spot",
  "watts": 2000,
  "category": "Licht",
  "note": "Datenblatt: max @200-240V · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "BMFL WashBeam",
  "watts": 2000,
  "category": "Licht",
  "note": "Datenblatt: max @200-240V · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Esprite",
  "watts": 950,
  "category": "Licht",
  "note": "Datenblatt: max High-Power-Modus (Standard 870 W) · https://cdn.aws.robe.cz/print/en_product_651.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "FORTE",
  "watts": 1250,
  "category": "Licht",
  "note": "Datenblatt: max · https://cdn.aws.robe.cz/print/en_product_4220.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "LEDBeam 150",
  "watts": 220,
  "category": "Licht",
  "note": "Datenblatt: max · https://cdn.aws.robe.cz/print/en_product_668.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "MegaPointe",
  "watts": 670,
  "category": "Licht",
  "note": "Datenblatt: max · https://cdn.aws.robe.cz/print/en_product_635.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Pointe",
  "watts": 470,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://cdn.aws.robe.cz/print/en_product_2.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Spiider",
  "watts": 660,
  "category": "Licht",
  "note": "Datenblatt: max (Datenblatt 2026) · https://cdn.aws.robe.cz/print/en_product_667.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Tarrantula",
  "watts": 1000,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Tetra2",
  "watts": 600,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "TetraX",
  "watts": 320,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "Viva CMY",
  "watts": 500,
  "category": "Licht",
  "note": "Datenblatt: max · https://www.robe.cz/res/downloads/catalogues/ROBE_Product_Guide_2022.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "iEsprite",
  "watts": 950,
  "category": "Licht",
  "note": "Datenblatt: max High-Power-Modus (Standard 870 W) · https://cdn.aws.robe.cz/print/en_product_5438.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "iFORTE",
  "watts": 1250,
  "category": "Licht",
  "note": "Datenblatt: max · https://cdn.aws.robe.cz/print/en_product_5260.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "iPointe",
  "watts": 550,
  "category": "Licht",
  "note": "Datenblatt: max · https://cdn.aws.robe.cz/print/en_product_621.pdf"
 },
 {
  "manufacturer": "Robe",
  "name": "miniPointe",
  "watts": 260,
  "category": "Licht",
  "note": "Datenblatt: @230V · https://cdn.aws.robe.cz/print/en_product_636.pdf"
 },
 {
  "manufacturer": "L-Acoustics",
  "name": "LA12X (Controller)",
  "watts": 4200,
  "category": "Ton",
  "note": "Datenblatt: 1/3 Leistung (-5 dB) an 4 Ohm @230V; 1/8: 1850 W; Leerlauf 160 W; Hersteller-Planwert 16 A; Sicherung C16 · https://www.babbel-haeger.de/fileadmin/babbel-haeger/downloads/LA12X_UM_EN.pdf"
 },
 {
  "manufacturer": "L-Acoustics",
  "name": "LA2Xi (Controller)",
  "watts": 1020,
  "category": "Ton",
  "note": "Datenblatt: 1/3 Leistung an 4 Ohm @230V; 1/8: 440 W; C10 empfohlen (Tabelle nur aus Zusammenfassung) · https://l-acoustics.com/documentation/ELECTRONICS/LA2Xi/EN/Owner's%20Manual/LA2Xi_OM_EN.pdf"
 },
 {
  "manufacturer": "L-Acoustics",
  "name": "LA4X (Controller)",
  "watts": 1600,
  "category": "Ton",
  "note": "Datenblatt: 1/3 Leistung (-5 dB) @230V; 1/8: 750 W; Leerlauf 60 W · https://mcgrp.ru/files/viewer/1008030/45"
 },
 {
  "manufacturer": "L-Acoustics",
  "name": "LA7.16i (Controller)",
  "watts": 4300,
  "category": "Ton",
  "note": "Datenblatt: 1/3 Leistung an 4 Ohm @230V; 1/8: 2900 W; C16 (Tabelle nur aus Zusammenfassung) · https://l-acoustics.com/documentation/ELECTRONICS/LA7.16i/EN/Owner's%20Manual/LA7.16i_OM_EN.pdf"
 },
 {
  "manufacturer": "RCF",
  "name": "ART 735-A MK5",
  "watts": 420,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 1400 W Peak Verstärkerleistung · https://leisuretec.co.uk/cdn/shop/files/RCF_ART_735-A_MK5_DataSheet.pdf",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "ART 745-A MK5",
  "watts": 420,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 1400 W Peak Verstärkerleistung · https://www.rcf.it/en/products/product-detail/art-745-a",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "ART 912-A",
  "watts": 630,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 2100 W Peak Verstärkerleistung · https://leisuretec.co.uk/cdn/shop/files/RCF_ART_912-A_DataSheet.pdf",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "HDL 20-A",
  "watts": 420,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 700 W RMS Verstärkerleistung (kein Netzwert im Datenblatt) · https://www.markertek.com/Attachments/Specifications/RCF/HDL20-A-Specifications.pdf",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "HDL 28-A",
  "watts": 660,
  "category": "Ton",
  "note": "Datenblatt: Dauerstrom 3,2 A @230V laut Handbuch; max. 6 Stück pro Powercon-Kette · https://mcgrp.ru/files/viewer/989719/7"
 },
 {
  "manufacturer": "RCF",
  "name": "HDL 30-A",
  "watts": 660,
  "category": "Ton",
  "note": "Datenblatt: Dauerstrom 3,2 A @230V laut Handbuch; max. 6 Stück pro Powercon-Kette · https://www.soundpro.com/content/product-documents/10307581-USERMANUAL-HDL30-A.pdf"
 },
 {
  "manufacturer": "RCF",
  "name": "HDL 6-A",
  "watts": 650,
  "category": "Ton",
  "note": "Datenblatt: Dauerstrom 3,15 A @230V laut Handbuch; max. 6 Stück pro Powercon-Kette · https://leisuretec.co.uk/cdn/shop/files/RCF_HDL_6-A_Owners_Manual.pdf"
 },
 {
  "manufacturer": "RCF",
  "name": "SUB 8006-AS",
  "watts": 1500,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 2500 W RMS Verstärkerleistung · https://rcf.it/en/products/product-detail/sub-8006-as",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "SUB 9006-AS",
  "watts": 2150,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 3600 W RMS Verstärkerleistung · https://leisuretec.co.uk/cdn/shop/files/RCF_SUB_9006-AS_DataSheet.pdf",
  "estimated": true
 },
 {
  "manufacturer": "RCF",
  "name": "SUB 9007-AS",
  "watts": 2150,
  "category": "Ton",
  "note": "≈ Schätzwert: Schätzung aus 3600 W RMS Verstärkerleistung · https://rcf.it/en/products/product-detail/sub-9007-as",
  "estimated": true
 }
];
