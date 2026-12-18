# Fliesen-Katalog (Marmor-Walz)

Web-App (PWA) für PC, Tablet und Handy: alle Fliesen und Terrassenplatten aus den Lieferanten-Preislisten mit
offiziellem VK (brutto, netto klein daneben), unserem EK (netto), Formaten, Stärken, Oberflächen und Ausstellungs-Nummern.
Aufbau wie das Notizbuch: läuft im Browser, offline nutzbar, Microsoft-Anmeldung, Daten aus OneDrive. Aussehen im WALZ-Design NEO (J11) wie walz-erp.

## Stand: Version 1.0.0
- Suche (Name, Serie, Hersteller, Art.-Nr., Ausstellungs-Nr.) und Filter: Art, Hersteller, Serie, Farbe, Format, Stärke, Optik,
  Oberfläche, Rutschhemmung, Preis. Bei jedem Filter steht, wie viele Fliesen übrig bleiben.
- Ausstellungs-Nummer: „Fliese“ (Wand W…, Ständer S…, Ausstellung z. B. 11 F) oder „Terrassenplatte“ (Nr. 1 …) wählen, Nummer eingeben.
- 2-cm-Material: gelbes Schild „2 cm“ oben links auf der Karte, in der Formattabelle und im Warenkorb.
- „EK sichtbar / EK ausgeblendet“: blendet EK und Marge aus, wenn ein Kunde mitschaut.
- Warenkorb mit m² je Format, Frachtrechner (Spedition Rieder ab Sassuolo, Ariostea ab Vetschau), Kundendaten,
  Angebots-PDF auf dem Firmenpapier (wie Kaminofen-App). Das PDF wird gespeichert/geteilt und in OneDrive unter
  „MW Fliesen-Angebote“ abgelegt. Kunden werden auf dem Gerät gemerkt und beim Tippen vorgeschlagen.

## QR-Etiketten (ab Version 1.3.0)
- Jede Fliese hat in der Detailansicht den Knopf „QR-Code“: PDF auf A4, nur der Code (3,4 cm, ohne Namen), Raster wie Avery L7160, oben links. Mit Namen: `etikett.erstelle(liste)` ohne zweiten Wert.
- Der Code enthält `https://alessandrowalz.github.io/fliesen-katalog/#artikel=<id>` (id = Hersteller-Serie-Name, bleibt bei neuen Preislisten gleich).
- Mit der Handykamera gescannt öffnet die App direkt die Fliese. Ohne Anmeldung (Kunde) kommt nur das Logo mit Hinweis auf die Berater, kein Preis.

## Design NEO (ab Version 1.1.0)
- Farben **nur** über die Variablen oben in `app.css` (Werte aus walz-erp `static/css/walz.css`), nie fest im Code.
  Ausnahme: das Angebot auf Firmenpapier (`--papier…`) bleibt immer weiß, das PDF ist unverändert.
- Schieferblaue Leiste links (84 px, am Handy unten): Katalog, Nummer, Angebot, Einstellungen. Weiße Karten auf `--bg`, weiße Kopfzeile.
- Schieferblau (`--akzent`) für Hauptknöpfe, „+ Angebot“ und den aktuellen Schritt. Grün (`--primary`) nur für Links,
  Auswahl (Chips), Fokus und kleine Marken, nie für Hauptknöpfe.
- Schrift IBM Plex Sans 400–700 lokal unter `static/fonts/` (OFL-Lizenz), keine CDN.
- Hell, dunkel, automatisch: Einstellungen › Darstellung. Gespeichert im Browser (`theme`), gesetzt als
  `data-theme="hell"/"dunkel"` am html-Element vor dem ersten Zeichnen; „Automatisch“ folgt dem Gerät.

## Wo liegen die Daten?
Preise kommen **nie** ins Repo (das Repo ist öffentlich, damit GitHub Pages kostenlos läuft).
- OneDrive „MW Fliesen-Katalog/App“: `katalog.json` (alle Fliesen), `kopf.jpg` und `fuss.jpg` (Briefpapier).
- Die App lädt diese Dateien nach der Anmeldung und hält sie auf dem Gerät (offline). Neue Fassung = neue Datei in OneDrive,
  die Geräte holen sie beim nächsten Öffnen.
- Für Mitarbeiter: Ordner „App“ in OneDrive für die Firma freigeben (Lesen) und den Freigabe-Link in den Einstellungen
  eintragen (oder fest in `js/onedrive.js`, `STANDARD_ORDNER_LINK`).

## Katalog neu bauen (neue Preisliste)
1. Neue Preisliste in den Lieferanten-Ordner in OneDrive legen.
2. Dateien in einen Arbeitsordner kopieren (Aufbau siehe Kopf von `werkzeuge/import_katalog.py`).
   Die vertraulichen Konditionen (EK-Rabatte, Nettopreise, Frachttarife) liegen als `konditionen.json` im Arbeitsordner, nie im Repo.
3. PDFs vorbereiten: `python3 werkzeuge/pdf_keope.py …` (vorher `pdftotext -layout`), `python3 werkzeuge/pdf_mirage.py …`.
4. `python3 werkzeuge/import_katalog.py <arbeitsordner> katalog.json` und die Datei nach OneDrive „MW Fliesen-Katalog/App“ hochladen.

EK-Regeln (Konditionen 2026) stehen in den Skripten: Ariostea `ariostea_ek()`, Gazzini Nettoliste DE-AT (sonst LP -50-10-3 %),
Keope Contract-Nettopreise (sonst LP -50-10 %, Annahme), Mirage LP -50-10-10 %. Palettenpreise stehen zusätzlich als „Pal.“.

## Einrichtung Microsoft (einmalig)
Eigene App-Registrierung (das Notizbuch bleibt unverändert):
1. https://entra.microsoft.com › App-Registrierungen › Neue Registrierung „Fliesen-Katalog“, nur dieses Verzeichnis.
2. Authentifizierung › Single-Page-Anwendung › Umleitungs-URI `https://alessandrowalz.github.io/fliesen-katalog/` hinzufügen.
3. API-Berechtigungen › Microsoft Graph › Delegiert: `User.Read`, `offline_access`, `Files.ReadWrite` (eigene Angebote) und `Files.Read.All` (geteilten Katalog lesen), Administratorzustimmung erteilen.
4. Client-ID und Tenant-ID stehen fest in `js/onedrive.js`.

## Tests
`node test/smoke.mjs` (Playwright + Chrome): Suche, Filter, Nummern, 2 cm, Warenkorb, Fracht, Angebots-PDF. Nur erfundene Testdaten.
