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

## QR-Etiketten und Kundenblatt (ab Version 1.4.0)
- Knopf „QR-Etikett“: PDF für DYMO LabelWriter, Etikett 25 × 25 mm (S0929120). QR 23 mm mit hoher Fehlerkorrektur, unsere Nummer mittig im Code.
- Der Code enthält `https://alessandrowalz.github.io/fliesen-katalog/#artikel=<id>` (id = Hersteller-Serie-Name, bleibt bei neuen Preislisten gleich).
  Mit der Handykamera gescannt öffnet die App direkt die Fliese. Ohne Anmeldung (Kunde) kommt nur das Logo mit Hinweis auf die Berater.
- Nummer: bestehende Ausstellungs-Nummer (W…, S…, 11 F, Terrasse 1–155). Fliesen ohne Nummer bekommen beim ersten Druck eine Zahl ab 1001,
  gespeichert in OneDrive „MW Fliesen-Katalog/App/nummern.json“ (nur wer dort schreiben darf), die Nummernsuche findet sie.
- Knopf „Kundenblatt“: A4 mit Logo, Nummer, Farbe, Optik und Formaten, ohne Hersteller, Originalnamen und Preise (Preisspalte zum Ausfüllen von Hand).

## Hersteller-Logos und Ansprechpartner (ab Version 1.5.0)
- Startseite: über jedem Hersteller das Original-Logo (`icons/hersteller/*.png`, aus den Preislisten ausgeschnitten) im weißen Feld gleicher Höhe,
  darunter Ansprechpartner im Werk und Vertreter mit Telefon und Mail zum Antippen.
- Kontaktdaten stehen **nicht** im Repo, sondern in OneDrive „MW Fliesen-Katalog/App/kontakte.json“ (`hersteller` → `werk`/`vertreter` mit `name`, `rolle`, `tel`, `mobil`, `mail`).
  Die Datei darf von Hand geändert werden, die App holt sie beim nächsten Abgleich.

## Design NEO (ab Version 1.1.0)
- Farben **nur** über die Variablen oben in `app.css` (Werte aus walz-erp `static/css/walz.css`), nie fest im Code.
  Ausnahme: das Angebot auf Firmenpapier (`--papier…`) bleibt immer weiß, das PDF ist unverändert.
- Schieferblaue Leiste links (84 px, am Handy unten): Katalog, Nummer, Angebot, Einstellungen. Weiße Karten auf `--bg`, weiße Kopfzeile.
- Schieferblau (`--akzent`) für Hauptknöpfe, „+ Angebot“ und den aktuellen Schritt. Grün (`--primary`) nur für Links,
  Auswahl (Chips), Fokus und kleine Marken, nie für Hauptknöpfe.
- Schrift IBM Plex Sans 400–700 lokal unter `static/fonts/` (OFL-Lizenz), keine CDN.
- Hell, dunkel, automatisch: Einstellungen › Darstellung. Gespeichert im Browser (`theme`), gesetzt als
  `data-theme="hell"/"dunkel"` am html-Element vor dem ersten Zeichnen; „Automatisch“ folgt dem Gerät.

## Verlegerechner „Verlegung“ (ab Version 1.12.0)

Eigener Punkt in der Leiste links. Ablauf: **Aufmaß → Fliesen & Arbeiten → Kalkulation → Kunde → Angebot** (PDF im Layout der WaWi-Angebote, mit Titeln Material / Arbeitsleistungen / Sonstiges, Titelsummen, Zusammenstellung, Eventualpositionen).

- **Aufmaß** im gleichen Format wie der Aufmaß-Rechner im Notizbuch (Formel-Zeilen wie „(2,40+1,80)x2x1,20 - 0,80x1,20 Tür“, Markierungen Dusche/Wanne/Ablage). Übernahme: direkt aus dem Notizbuch-OneDrive (nur lesen, `Notizbuch/notizen/*.json` mit `art: 'aufmass'`), per „Text kopieren“ aus dem Notizbuch, aus einem SketchUp-Bericht (CSV mit Tag/Name und Fläche) oder per Schnellmaß (Länge, Breite, Fliesenhöhe, Dusche, Tür).
- **Material** automatisch aus Verbrauchswerten (Schomburg-Verlegewerkstoffe, Blizz-Z-Zubehör, Fliesen aus dem Katalog auf volle Kartons), **Verlegepreise** nach Formatklasse und Raumart, Zusatz-/Nebenarbeiten per Haken, eigene Positionen, Lohnanteil nach § 35a.
- **Preise** (VK/EK) stehen nur in OneDrive `MW Fliesen-Katalog/App/verlegung.json` (Format: `{ preise: { schluessel: { vk, ek, ph, q } }, verbrauch: {} }`), änderbar im Fenster „Preise“. `ph: true` = Platzhalter, wird in der Kalkulation markiert. Schlüssel siehe `LV` in `js/verlegung-rechnen.js`.
- Im Browser bleibt nur das Projekt ohne Kundendaten. Kalkulationen mit Kunde werden im eigenen OneDrive unter `MW Fliesen-Angebote/Kalkulationen/` gespeichert.
- Test: `node test/verlegung-test.mjs` (Rechenkern + Ablauf am PC und Handy).

## Beratung, Büro und Lager (ab Version 1.13.0)

- **Merkliste** je Beratung (☆ im Detail, mehrere Listen, nur auf dem Gerät, ohne Kundendaten), **Vergleich** von 2–3 Fliesen (⇄) mit Bild, Formaten, Stärken, Oberflächen, VK/EK.
- **Ähnliche Fliesen** anderer Serien und günstigere Alternativen im Detail. Grundlage: Bildmerkmale `mk` (16 Zahlen) im Katalog, erzeugt mit
  `python3 -I werkzeuge/bildmerkmale.py <katalog.json> <bilder/klein> <aus.json>` (setzt auch `optik`/`farbe`, wo sie fehlten, mit `optik_geschaetzt`/`farbe_geschaetzt`).
  **Fotosuche** (Kamera-Knopf neben der Suche): Kundenfoto wird nur im Browser ausgewertet, nichts wird hochgeladen. Optik ist Hauptfilter.
- **Beispielräume** (Bad, Wohnen, Küche, Terrasse) mit echtem Format, Verlegemuster (Kreuzfuge, Halb-, Drittelverband, Fischgrät) und Fugenfarbe/-breite.
- **Projektfotos** eigener Projekte bei der Fliese, optional als Bilderseite im Angebot. Liegen in `App/referenzen.json` + `App/referenzen/*.jpg`.
- **Zubehör mit Mengen** im Warenkorb (Sockel/Stufen der Serie, Grundierung, Kleber, Fuge; Preise aus `App/verlegung.json`), **Muster anfordern** (fertige Mail ans Werk), **Vorlagen** (Warenkorb als Vorlage speichern).
- **Lager/Restposten** (`App/lager.json`): Restmenge, Lagerplatz, Sonderpreis; „In den Warenkorb“.
- **Büro**: Angebotsliste mit Status (offen/angenommen/abgelehnt) und Erinnerung zum Nachfassen, Angebot kopieren/ändern, Auswertung (Umsatz/Marge je Hersteller, Top 10, Ausstellungs-Tipps), Bestell-PDF je Hersteller per Mail an den Innendienst.
- **Angebot annehmen**: QR-Code + Link im PDF öffnen eine fertige E-Mail an den Berater. Kunden bekommen **keinen** Zugang zur App, keine Kundendaten online.

Rechte (keine neuen Berechtigungen): `lager.json` und Projektfotos kann nur der Besitzer des App-Ordners ändern, alle anderen lesen nur.
Angebotsdaten (`MW Fliesen-Angebote/Daten/<nr>.json`) und Vorlagen (`MW Fliesen-Angebote/Vorlagen/`) liegen im eigenen OneDrive jedes Beraters.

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
4. `python3 werkzeuge/import_katalog.py <arbeitsordner> katalog.json`, danach `python3 -I werkzeuge/bildmerkmale.py katalog.json <bilder/klein> katalog.json`.
5. Änderungsliste prüfen: `python3 -I werkzeuge/preisvergleich.py <alter katalog.json> katalog.json <ausgabe>` (CSV + HTML, Änderungen über 15 % und entfallene Artikel rot).
6. Erst nach Prüfung nach OneDrive „MW Fliesen-Katalog/App“ hochladen.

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
`KATALOG=<katalog.json> BILDER=<bilder/klein> node test/zusatz-test.mjs`: Zusätze 1.13 (Ähnliche, Merkliste, Vergleich, Beispielraum, Fotosuche, Zubehör, Büro).

## Ausstellungs-Inventur (ab Version 1.14.0)

Unter „Einstellungen“ (nur für den Besitzer des App-Ordners, ab 1.14.1) startet „Ausstellungs-Inventur“ eine neue Inventur: alle Muster gelten als ungeprüft. Jede Fliese, für die ein QR-Etikett gedruckt wird (oder „Hängt da“ gedrückt wird), ist bestätigt. Die Liste „noch nicht bestätigt“ zeigt, was laut System noch ausgestellt ist; mit einem Knopf werden diese Fliesen rausgenommen (Grund „Inventur …: nicht gefunden“). Nummern bleiben unverändert. Stand in `App/Verleih/ausstellung.json`, Feld `inventur`. Test: `node test/inventur-test.mjs $PWD`.
