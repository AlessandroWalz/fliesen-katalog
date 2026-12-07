# Fliesen-Katalog (Marmor-Walz)

Web-App (PWA) für PC, Tablet und Handy: alle Fliesen und Terrassenplatten aus den Lieferanten-Preislisten mit
offiziellem VK (brutto, netto klein daneben), unserem EK (netto), Formaten, Stärken, Oberflächen und Ausstellungs-Nummern.
Aufbau wie das Notizbuch: läuft im Browser, offline nutzbar, Microsoft-Anmeldung, Daten aus OneDrive. Aussehen und Logo wie das Notizbuch.

## Stand: Version 1.0.0
- Suche (Name, Serie, Hersteller, Art.-Nr., Ausstellungs-Nr.) und Filter: Art, Hersteller, Serie, Farbe, Format, Stärke, Optik,
  Oberfläche, Rutschhemmung, Preis. Bei jedem Filter steht, wie viele Fliesen übrig bleiben.
- Ausstellungs-Nummer: „Fliese“ (Wand W…, Ständer S…, Ausstellung z. B. 11 F) oder „Terrassenplatte“ (Nr. 1 …) wählen, Nummer eingeben.
- 2-cm-Material: gelbes Schild „2 cm“ oben links auf der Karte, in der Formattabelle und im Warenkorb.
- „EK sichtbar / EK ausgeblendet“: blendet EK und Marge aus, wenn ein Kunde mitschaut.
- Warenkorb mit m² je Format, Frachtrechner (Spedition Rieder ab Sassuolo, Ariostea ab Vetschau), Kundendaten,
  Angebots-PDF auf dem Firmenpapier (wie Kaminofen-App). Das PDF wird gespeichert/geteilt und in OneDrive unter
  „MW Fliesen-Angebote“ abgelegt. Kunden werden auf dem Gerät gemerkt und beim Tippen vorgeschlagen.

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
Wie beim Notizbuch, es kann dieselbe App-Registrierung genutzt werden:
1. https://entra.microsoft.com › App-Registrierungen › Notizbuch (oder neu „Fliesen-Katalog“, nur dieses Verzeichnis).
2. Authentifizierung › Single-Page-Anwendung › Umleitungs-URI `https://alessandrowalz.github.io/fliesen-katalog/` hinzufügen.
3. API-Berechtigungen › Microsoft Graph › Delegiert: `Files.ReadWrite.All`, `offline_access`, `User.Read`, Administratorzustimmung erteilen.
4. Anwendungs-ID (Client) in der App unter Einstellungen eintragen oder fest in `js/onedrive.js` (`STANDARD_CLIENT_ID`).

## Tests
`node test/smoke.mjs` (Playwright + Chrome): Suche, Filter, Nummern, 2 cm, Warenkorb, Fracht, Angebots-PDF. Nur erfundene Testdaten.
