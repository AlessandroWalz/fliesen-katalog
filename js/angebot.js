// Angebot von Marmor-Walz, Aufbau wie die Angebote aus der Warenwirtschaft (Vorlage 26-3692-AN):
// Seite 1 Anschreiben (Anschrift, Infoblock, Überschrift, Text, Grüße), ab Seite 2 die Positionen mit Übertrag,
// Preise netto, am Ende Summe, 19 % MwSt., Endsumme, Zahlungsbedingungen und Unterschriftsfeld.
// aufbau() liefert die Zeilen für die Vorschau in der App und für das PDF (jsPDF), damit beide gleich sind.
import { eur } from './fracht.js';
import qrcode from '../vendor/qrcode.mjs';

const B = 595.28, H = 841.89;
const LINKS = 58, RECHTS = B - 42, INFO_X = 364, INFO_W = 84;  // Maße aus der Vorlage 26-3692-AN
const KOPF_H = 185, FUSS_H = 87, UNTEN = 125;
export const MWST_SATZ = 0.19;
export const SEITE1 = { adr: [71, 161, 11], titel: [INFO_X, 168], info: [INFO_X, 198, 13, INFO_W], ref: [LINKS, 264], betreff: [LINKS, 345], text: [LINKS, 380, 11], breite: RECHTS - LINKS, gruss: 44, B };

const zahl = v => (Number(v) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const datum = d => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const rund = v => Math.round(v * 100) / 100;

// Kundenfelder wie im NEO-Kundenstamm: art (privat/firma), firmenname, anrede, titel, vorname, nachname, strasse, plz, ort, telefon, email
export const person = k => [k.anrede, k.titel, k.vorname, k.nachname].map(x => String(x || '').trim()).filter(Boolean).join(' ');
export const kundeName = k => k.art === 'firma' ? String(k.firmenname || '').trim() : (String(k.nachname || '').trim() ? person(k) : '');
export const plzOrt = k => [k.plz, k.ort].map(x => String(x || '').trim()).filter(Boolean).join(' ');
export function anrede(k) {
  const n = [k.titel, k.nachname].map(x => String(x || '').trim()).filter(Boolean).join(' ');
  if (!String(k.nachname || '').trim()) return 'Sehr geehrte Damen und Herren,';
  if (k.anrede === 'Herr') return `Sehr geehrter Herr ${n},`;
  if (k.anrede === 'Frau') return `Sehr geehrte Frau ${n},`;
  if (k.anrede === 'Familie') return `Sehr geehrte Familie ${n},`;
  return 'Sehr geehrte Damen und Herren,';
}
// Anschrift: Privat „Herr / Dr. Max Muster“, Unternehmen „Firma / Name / Ansprechpartner“; dann Straße, Leerzeile, D-PLZ Ort
export function anschrift(k) {
  const strasse = String(k.strasse || '').trim().replace(/([a-zäöüß.])(\d)/gi, '$1 $2');  // „Westring13“ → „Westring 13“
  const plz = String(k.plz || '').trim(), ort = plzOrt(k), zeileOrt = /^\d{5}$/.test(plz) ? 'D-' + ort : ort;
  const name = [k.titel, k.vorname, k.nachname].map(x => String(x || '').trim()).filter(Boolean).join(' ');
  const kopf = k.art === 'firma'
    ? ['Firma', String(k.firmenname || '').trim(), String(k.nachname || '').trim() ? person(k) : '']
    : [k.anrede || '', name];
  const z = [...kopf, strasse].filter(Boolean);
  if (zeileOrt) z.push('', zeileOrt);
  return z;
}
export const beraterName = s => String(s || '').split('||')[0].trim();
export const ortOhnePlz = s => String(s || '').replace(/^\s*(D-)?\d{5}\s*/, '').trim();

// Bezeichnung im Angebot: 'offiziell' = Hersteller, Serie und Originalname (wie bisher),
// 'nummer' = nur unsere Ausstellungsnummer und der Farbname (ohne Hersteller und Serie, Wunsch Alessandro 19.12.)
export function nrBezeichnung(t) {
  const n = (t.nr || [])[0];
  if (!n) return '';
  return (n.art === 'Terrasse' || t.art === 'Terrasse' ? 'Terrassenplatte' : 'Fliese') + ' Nr. ' + n.nr;
}
// Beschreibung einer Fliese wie in der Warenwirtschaft
function beschreibung(p, bez = 'offiziell') {
  const fm = p.fm, f = String(fm.f).replace(/×/g, 'x'), st = fm.st ? String(fm.st).replace('.', ',') + ' mm stark' : '';
  // Name ohne Oberfläche und Kante, die stehen in eigener Zeile (wie in der Warenwirtschaft)
  const rett = /\b(rettificat[oa]|rett\.?|rektifiziert)\b/i.test(p.t.n);
  const name = p.t.n.split(/\s+/).filter(w => !/^(rettificat[oa]|rett\.?|rektifiziert)$/i.test(w) && w.toLowerCase() !== String(fm.ob || '').toLowerCase()).join(' ') || p.t.n;
  const z = [fm.e ? (fm.typ || 'Zubehör') : fm.st >= 18 ? 'Feinsteinzeug-Terrassenplatten' : 'Feinsteinzeug-Fliesen',
    bez === 'nummer' ? [nrBezeichnung(p.t), 'Farbe: ' + name].filter(Boolean).join(', ') : `Serie/Art: ${p.t.h} ${p.t.s} ${name}`, `Format: ${f} cm${st ? ', ' + st : ''}`];
  const ob = [fm.ob ? 'Oberfläche: ' + fm.ob : '', rett ? 'Kanten: rektifiziert' : '', fm.r ? 'Rutschhemmung: ' + fm.r : ''].filter(Boolean).join(', ');
  if (ob) z.push(ob);
  if (fm.m2krt) {
    if (fm.e) z.push(`(1 Pack = ${zahl(fm.m2krt).replace(/,00$/, '')} ${fm.e})`);
    else {
      const [a, b] = f.split('x').map(x => parseFloat(x.replace(',', '.')));
      const stk = a && b ? Math.round(fm.m2krt / (a * b / 10000)) : 0;
      z.push(fm.platte ? `(1 Platte = ${zahl(fm.m2krt)} m²)` : `(1 Pack = ${zahl(fm.m2krt)} m²${stk > 0 ? ` = ${stk} Stück` : ''})`);
    }
  }
  return z;
}

// r: Ergebnis von rechnen() in main.js; opt: Fracht/Lieferung; kunde: Kundendaten
// Liefert { zeilen: [{ art: 'kopf', text, stil: 'u'|'b' } | { art: 'ep' } | { art: 'pos', nr, menge, einheit, text: [..], preis, summe, ep }], netto, mwst, ende, abholung, kg }
export function aufbau(r, o, kunde) {
  const zeilen = [], abholung = o.lief === 'abholung', ort = ortOhnePlz(kunde.ort);
  let nr = 0, netto = 0, raum = null;
  const bez = o.bez === 'nummer' ? 'nummer' : 'offiziell', ohneNr = [];
  const pos = (menge, einheit, text, preis, ep = false, bild = null) => {
    const summe = rund(menge * preis);
    if (!ep) netto += summe;
    zeilen.push({ art: 'pos', nr: ++nr, menge, einheit, text, preis, summe, ep, bild });
  };
  zeilen.push({ art: 'kopf', text: abholung ? 'Abholung in Bornheim von:' : `Lieferung${ort ? ' nach ' + ort : ''} bis Bordsteinkante:`, stil: 'u' });
  // Gruppenüberschrift wie „Frachtkosten“: Raum (Bad, Küche …), sonst „Fliesen“
  if (r.pos.length && !(r.pos[0].raum || '').trim()) zeilen.push({ art: 'kopf', text: 'Fliesen', stil: 'b' });
  for (const p of r.pos) {
    const rm = (p.raum || '').trim();
    if (rm && rm !== raum) zeilen.push({ art: 'kopf', text: rm, stil: 'b' });
    raum = rm || raum;
    if (p.z) { pos(p.m2, p.z.e || 'Stk', p.z.text?.length ? p.z.text : [p.z.name], rund(p.vkn)); continue; }  // eigene Position (Material, Lagerware)
    if (bez === 'nummer' && !nrBezeichnung(p.t) && !ohneNr.includes(p.t.id)) ohneNr.push(p.t.id);
    pos(p.m2, p.fm.e || 'm²', beschreibung(p, bez), rund(p.vkn), false, { id: p.t.id, v: p.t.img || 0 });
  }
  const fracht = o.frMit && r.frNetto > 0, lief = !abholung && r.lfNetto > 0, ep = abholung && r.lfNetto > 0;
  if (fracht || lief) zeilen.push({ art: 'kopf', text: 'Frachtkosten', stil: 'b' });
  if (fracht) pos(1, 'psch', ['Bezugs- und Verpackungskosten', 'lt. Hersteller bis Bornheim/Pfalz'], r.frNetto);
  if (lief) pos(1, 'psch', [`Lieferung${ort ? ' nach ' + ort : ''}`, 'bis Bordsteinkante'], r.lfNetto);
  if (ep) { zeilen.push({ art: 'ep' }); pos(1, 'psch', [`Lieferung${ort ? ' nach ' + ort : ''}`, 'bis Bordsteinkante'], r.lfNetto, true); }
  netto = rund(netto);
  const mwst = rund(netto * MWST_SATZ);
  return { zeilen, netto, mwst, ende: rund(netto + mwst), abholung, kg: r.fr?.kg || 0, mengeKunde: o.mengeKunde === true, bez, ohneNr, bildblatt: o.bildblatt !== false };
}

export const ZAHLUNG = ['50% Anzahlung innerhalb 8 Tagen nach Auftragsvergabe;', 'Restbetrag bei Lieferung bzw. Abholung in bar oder per EC-Karte.'];
export const MENGE_KUNDE = 'Dieses Angebot wurde anhand der Maß- bzw. Mengenangaben des Kunden erstellt.';
// Satz zu den Mengenangaben nur, wenn der Kunde die Mengen ermittelt hat (wird beim Angebot abgefragt)
export const hinweis = mengeKunde => [...(mengeKunde ? [MENGE_KUNDE] : []), 'Die Rücknahme von Bestellwaren ist ausgeschlossen.'];
// Gültigkeit vier Wochen und Hinweis auf die AGB (nur online, kein PDF anhängen)
export const gueltig = d => [`Dieses Angebot ist gültig bis ${datum(new Date(d.getTime() + 28 * 864e5))} (vier Wochen).`,
  'Es gelten unsere Allgemeinen Geschäftsbedingungen, einsehbar unter www.marmor-walz.de/agb.'];
export const UNTERSCHRIFT = 'Sollte unser Angebot Ihren Vorstellungen entsprechen, können Sie es hier unterschreiben und uns per Post, Fax oder E-Mail zusenden. Im Anschluss erhalten Sie zeitnah eine Auftragsbestätigung.';
export const abholText = kg => `Gesamtgewicht der Ware ca. ${(Math.ceil((kg || 0) / 10) * 10).toLocaleString('de-DE')} kg. Bitte kommen Sie zur Abholung mit einem dafür geeigneten Fahrzeug bzw. Anhänger.`;
export function anschreiben(k) {
  return [anrede(k), '',
    'wir bedanken uns für Ihre Anfrage und unterbreiten Ihnen zu den umseitig aufgeführten Verkaufs-, Lieferungs- und Zahlungsbedingungen (auch unter www.marmor-walz.de/agb einsehbar) unser Angebot.', '',
    ...(k.lieferzeit ? [`Die Lieferzeit erfolgt ${k.lieferzeit.trim().replace(/\.$/, '')}.`, ''] : []),
    'Bei Rückfragen stehen wir Ihnen gerne zur Verfügung.', '', 'Wir würden uns freuen, Ihren Auftrag zu erhalten.', '', 'Freundliche Grüße', '', 'Marmor-Walz GmbH'];
}
// Kundennr. und Projektnummer kommen erst mit der NEO-Anbindung (Kunde aus NEO übernehmen)
export function infoblock(d, seite) {
  const k = d.kunde;
  return [['Datum', datum(d.datum)], ['Zeichen', k.zeichen || ''], ['Seite', String(seite)], ['Angebotsnummer', d.nummer], ['Telefon-Nr.', k.telefon || '']].filter(([a, b]) => b || ['Datum', 'Seite', 'Angebotsnummer'].includes(a));
}

// Seitenaufbau einmal für PDF und Vorschau: Jede Seite ist eine Liste von Zeichenbefehlen in pt (wie die WaWi-Vorlage 26-3692-AN).
// Text: { t: 'text', s, x, y (Grundlinie), fett, size, farbe, rechts } · Linie: { t: 'linie', x1, y, x2, w } · Bilder: { t: 'kopf' } / { t: 'fuss' } / { t: 'band' }
// daten: { nummer, datum: Date, kunde, berater, a: aufbau(...) }; bilder: { kopf, fuss } als dataURL oder null
export function seiten(daten, bilder) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });  // nur zum Messen der Textbreiten
  const k = daten.kunde, a = daten.a, blaetter = [[]];
  let seite = 1, y = 0;
  const op = o => blaetter[blaetter.length - 1].push(o);
  const text = (t, x, yy, { fett = false, size = 10, farbe = 0, rechts = false } = {}) => op({ t: 'text', s: String(t), x, y: yy, fett, size, farbe, rechts });
  const breite = (t, size = 10, fett = false) => { doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(String(t)); };
  const umbrechen = (t, w, size = 10, fett = false) => { doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); return doc.splitTextToSize(String(t), w); };
  const linie = (x1, yy, x2, w = 0.6) => op({ t: 'linie', x1, y: yy, x2, w });
  const rahmen = () => {
    op({ t: bilder?.kopf ? 'kopf' : 'band' });
    if (!bilder?.kopf) text('W A L Z', RECHTS, 45, { size: 22, farbe: 255, rechts: true });
    if (bilder?.fuss) op({ t: 'fuss' });
    else text('Marmor-Walz GmbH · Hornbachstraße 3 · 76879 Bornheim · Tel. 06348 95 95 00 · info@marmor-walz.de', LINKS, H - 40, { size: 8, farbe: 100 });
    if (!bilder?.kopf) text('Marmor-Walz GmbH · Hornbachstr. 3 · 76879 Bornheim', LINKS + 13, 147, { size: 6.5, farbe: 85 });  // im Briefkopf-Bild schon enthalten
  };
  const adresse = anschrift(k);

  // ---------- Seite 1: Anschreiben ----------
  rahmen();
  adresse.forEach((z, i) => text(z, LINKS + 13, 164 + i * 11));
  text('Angebot', INFO_X, 168, { fett: true, size: 14 });
  infoblock(daten, 1).forEach(([l, w], i) => { text(l, INFO_X, 199 + i * 13); text(': ' + w, INFO_X + INFO_W, 199 + i * 13); });
  text('Referenz/BV  :  ' + (k.betreff || ''), LINKS, 264);  // steht in der Vorlage immer da
  text(k.ueberschrift || 'Angebot über Feinsteinzeug-Fliesen', LINKS, 345, { fett: true, size: 11 });
  y = 380;  // Anschreiben: Zeilenabstand 11,4 pt wie die Vorlage
  for (const absatz of daten.anschreiben || anschreiben(k)) {  // eigenes Anschreiben z. B. vom Verlegerechner
    if (!absatz) { y += 11.4; continue; }
    for (const z of umbrechen(absatz, RECHTS - LINKS)) { text(z, LINKS, y); y += 11.4; }
  }
  y += 34.2; text(beraterName(daten.berater), LINKS, y);

  // ---------- ab Seite 2: Positionen (Spalten wie Vorlage: Menge rechtsbündig bis 140, Einheit ab 142) ----------
  const sp = { pos: LINKS, menge: 140, einh: 142, text: 176, preis: 485, summe: RECHTS + 2 };
  let lauf = 0;
  const kopfFolge = () => {
    blaetter.push([]); seite++; rahmen();
    adresse.slice(0, 2).forEach((z, i) => text(z, LINKS + 13, 164 + i * 11));
    text('Angebotsnummer  : ' + daten.nummer, INFO_X, 164); text('Seite ' + seite, INFO_X, 177);
    linie(LINKS, 217, RECHTS + 2);
    text('Pos.', sp.pos, 229); text('Menge', 135, 229, { rechts: true }); text('Einh.', 144, 229); text('Beschreibung', sp.text, 229);
    text('Preis', sp.preis, 229, { rechts: true }); text('Summe', sp.summe, 229, { rechts: true });
    linie(LINKS, 238, RECHTS + 2);
    text('Übertrag:  ' + eur(lauf), sp.summe, 255, { rechts: true });
    y = 278;
  };
  const platz = h => { if (y + h > H - UNTEN) kopfFolge(); };
  kopfFolge();
  for (const z of a.zeilen) {
    if (z.art === 'kopf' && z.stil === 'n') {  // Hinweistext unter einer Überschrift (z. B. Raumbeschreibung), in der Textspalte
      const zz = umbrechen(z.text, 400 - sp.text); platz(zz.length * 11 + 40);
      zz.forEach((t, j) => text(t, sp.text, y + j * 11)); y += zz.length * 11 + 13; continue;
    }
    if (z.art === 'tsum') {  // Summe eines Titels (Verlegerechner)
      platz(40); linie(487, y - 9, sp.summe); text(z.text, sp.preis, y, { rechts: true, fett: true }); text(eur(z.summe), sp.summe, y, { rechts: true, fett: true }); y += 32; continue;
    }
    if (z.art === 'kopf') {
      platz(z.stil === 'b' ? 100 : 120); text(z.text, LINKS, y, { fett: z.stil === 'b' });
      if (z.stil === 'u') linie(LINKS, y + 1.5, LINKS + breite(z.text), 0.5);
      y += 24; continue;
    }
    if (z.art === 'ep') { platz(70); text('Eventualposition (nicht im Angebot enthalten)', LINKS, y); y += 11; continue; }
    const zeilen = z.text.flatMap(t => umbrechen(t, 400 - sp.text));
    platz(zeilen.length * 11 + 14);
    text(String(z.nr), sp.pos, y); text(zahl(z.menge), sp.menge, y, { rechts: true }); text(z.einheit, sp.einh, y);
    zeilen.forEach((t, j) => text(t, sp.text, y + j * 11));
    const yp = y + (zeilen.length - 1) * 11 + 1;
    text(eur(z.preis), sp.preis, yp, { rechts: true }); text(z.ep ? 'E.P.' : eur(z.summe), sp.summe, yp, { rechts: true });
    if (!z.ep) lauf += z.summe;
    y = yp + 23;
  }

  // ---------- Summe (wie Vorlage: Beschriftung bei 355, Linien nur über der Wertspalte, Endsumme doppelt unterstrichen) ----------
  if (a.titel?.length > 1) {  // Zusammenstellung der Titel (Verlegerechner)
    platz(a.titel.length * 13 + 100); y += 6;
    text('Zusammenstellung', LINKS, y, { fett: true }); y += 16;
    for (const [l, w] of a.titel) { text(l, LINKS, y); text(eur(w), sp.summe, y, { rechts: true }); y += 13; }
    y += 14;
  }
  platz(70);
  const sx = INFO_X - 9, wx = 487;
  y += 4;
  linie(wx, y - 9, sp.summe);
  text('Summe', sx, y); text(eur(a.netto), sp.summe, y, { rechts: true });
  text(zahl(MWST_SATZ * 100) + ' % MwSt.', sx, y + 11); text(eur(a.mwst), sp.summe, y + 11, { rechts: true });
  linie(wx, y + 20, sp.summe);
  text('Endsumme', sx, y + 33); text(eur(a.ende), sp.summe, y + 33, { rechts: true });
  linie(wx, y + 38, sp.summe); linie(wx, y + 40.5, sp.summe);
  y += 108;

  // ---------- Bedingungen und Unterschrift ----------
  const block = a.block || [['Zahlungsbedingungen:', true], ['', false], ...ZAHLUNG.map(t => [t, false]), ['', false], ...hinweis(a.mengeKunde).map(t => [t, false]), ['', false], ...gueltig(daten.datum).map(t => [t, false]),
    ...(a.abholung ? [['', false], [abholText(a.kg), false]] : []), ['', false], [UNTERSCHRIFT, true], ['', false], ['Auftrag erteilt:', true]];
  const bz = block.flatMap(([t, f]) => t ? umbrechen(t, RECHTS - LINKS, 10, f).map(x => [x, f]) : [['', false]]);
  if (y + bz.length * 12 + 34 > H - FUSS_H - 8) { kopfFolge(); y += 10; }
  for (const [t, f] of bz) { if (t) text(t, LINKS, y, { fett: f }); y += t ? 11 : 13; }
  y += 12; linie(LINKS, y, 492, 0.5); y += 11;
  text('Ort, Datum', LINKS, y); text('Unterschrift Auftraggeber', 248, y);

  // ---------- Annehmen per Mail: QR-Code + Link, öffnet beim Kunden eine fertige Mail an den Berater (keine Webseite, kein Zugang zur App) ----------
  if (daten.annehmen) {
    if (y + 100 > H - FUSS_H - 8) { kopfFolge(); y += 10; } else y += 34;
    op({ t: 'qr', text: daten.annehmen, x: LINKS, y: y - 8, g: 66 });
    text('Angebot annehmen per E-Mail', LINKS + 80, y + 6, { fett: true, size: 10.5 });
    const zz = umbrechen('QR-Code mit dem Handy scannen oder hier tippen: Es öffnet sich eine fertige E-Mail an Ihren Berater. Absenden genügt, wir melden uns mit der Auftragsbestätigung.', RECHTS - LINKS - 80, 9.5);
    zz.forEach((t, j) => op({ t: 'text', s: t, x: LINKS + 80, y: y + 20 + j * 11, fett: false, size: 9.5, farbe: 60, rechts: false, link: daten.annehmen }));
    y += 70;
  }

  // ---------- Bilderblatt: je Fliesen-Position ein Bild, darüber Pos.-Nr. und Bezeichnung wie im Angebot (3 × 2 je Seite) ----------
  const fl = a.bildblatt ? a.zeilen.filter(z => z.art === 'pos' && z.bild) : [];
  const SP = 3, ZE = 2, LUECKE = 16, W = (RECHTS + 2 - LINKS - LUECKE * (SP - 1)) / SP, TZ = 4, TS = 10, ZH = 14 + TZ * TS + W + 22;
  fl.forEach((z, i) => {
    if (i % (SP * ZE) === 0) {
      blaetter.push([]); seite++; rahmen();
      adresse.slice(0, 2).forEach((zz, j) => text(zz, LINKS + 13, 164 + j * 11));
      text('Angebotsnummer  : ' + daten.nummer, INFO_X, 164); text('Seite ' + seite, INFO_X, 177);
      text(fl.length > 1 ? 'Ihre ausgewählten Fliesen' : 'Ihre ausgewählte Fliese', LINKS, 236, { fett: true, size: 11 });
    }
    const x = LINKS + (i % SP) * (W + LUECKE), y0 = 258 + (Math.floor(i / SP) % ZE) * ZH;
    text('Pos. ' + z.nr, x, y0, { fett: true, size: 9 });
    // Bezeichnung wie im Angebot, ohne Warengruppe und Packungsangabe, höchstens TZ Zeilen
    let tz = z.text.slice(1).filter(t => !/^\(1 (Pack|Platte)/.test(t)).flatMap(t => umbrechen(t, W, 8.5));
    if (tz.length > TZ) tz = [...tz.slice(0, TZ - 1), tz[TZ - 1].replace(/.{0,2}$/, '…')];
    tz.forEach((t, j) => text(t, x, y0 + 12 + j * TS, { size: 8.5 }));
    op({ t: 'bild', id: z.bild.id, v: z.bild.v, x, y: y0 + 14 + TZ * TS - 6, w: W, h: W });
  });
  // ---------- Projektfotos (eigene verlegte Projekte), 2 × 2 je Seite ----------
  const refs = daten.refs || [];
  refs.forEach((f, i) => {
    if (i % 4 === 0) {
      blaetter.push([]); seite++; rahmen();
      adresse.slice(0, 2).forEach((zz, j) => text(zz, LINKS + 13, 164 + j * 11));
      text('Angebotsnummer  : ' + daten.nummer, INFO_X, 164); text('Seite ' + seite, INFO_X, 177);
      text('So sieht es verlegt aus: Projekte von Marmor-Walz', LINKS, 236, { fett: true, size: 11 });
    }
    const zw = (RECHTS + 2 - LINKS - 16) / 2, zh = 230, x0 = LINKS + (i % 2) * (zw + 16), y0 = 252 + (Math.floor(i / 2) % 2) * (zh + 30);
    const sk = Math.min(zw / f.b, zh / f.h), w = f.b * sk, h = f.h * sk;
    op({ t: 'foto', url: f.url, x: x0 + (zw - w) / 2, y: y0, w, h });
    if (f.titel) text(f.titel, x0, y0 + zh + 13, { size: 8.5, farbe: 80 });
  });
  return blaetter;
}
// QR als Vektor-Rechtecke (scharf beim Druck); auch für die Vorschau als SVG
export function qrModule(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; }
export function qrSvg(text) {
  const q = qrModule(text), n = q.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
export const BLATT = { B, H, KOPF_H, FUSS_H };

export function erstelle(daten, bilder) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  seiten(daten, bilder).forEach((ops, i) => {
    if (i) doc.addPage();
    for (const o of ops) {
      if (o.t === 'kopf') doc.addImage(bilder.kopf, 'JPEG', 0, 0, B, KOPF_H, 'kopf', 'FAST');
      else if (o.t === 'fuss') doc.addImage(bilder.fuss, 'JPEG', 0, H - FUSS_H, B, FUSS_H, 'fuss', 'FAST');
      else if (o.t === 'band') { doc.setFillColor(61, 61, 61); doc.rect(0, 0, B, 70, 'F'); }
      else if (o.t === 'bild') {
        const d = bilder?.fliesen?.[o.id];
        if (d) doc.addImage(d, 'JPEG', o.x, o.y, o.w, o.h, 'f-' + o.id, 'FAST');
        else { doc.setFillColor(238, 238, 238); doc.rect(o.x, o.y, o.w, o.h, 'F'); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140); doc.text('Bild folgt', o.x + o.w / 2, o.y + o.h / 2, { align: 'center' }); }
      }
      else if (o.t === 'qr') {
        const q = qrModule(o.text), n = q.getModuleCount(), m = o.g / (n + 4);
        doc.setFillColor(255, 255, 255); doc.rect(o.x, o.y, o.g, o.g, 'F'); doc.setFillColor(0, 0, 0);
        for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!q.isDark(r, c)) { c++; continue; } const s0 = c; while (c < n && q.isDark(r, c)) c++; doc.rect(o.x + (2 + s0) * m, o.y + (2 + r) * m, (c - s0) * m + 0.01, m + 0.01, 'F'); } }
        doc.link(o.x, o.y, o.g, o.g, { url: o.text });
      }
      else if (o.t === 'foto') doc.addImage(o.url, 'JPEG', o.x, o.y, o.w, o.h, undefined, 'FAST');
      else if (o.t === 'linie') { doc.setDrawColor(0); doc.setLineWidth(o.w); doc.line(o.x1, o.y, o.x2, o.y); }
      else { doc.setFont('helvetica', o.fett ? 'bold' : 'normal'); doc.setFontSize(o.size); doc.setTextColor(o.farbe); doc.text(o.s, o.x, o.y, o.rechts ? { align: 'right' } : undefined); if (o.link) doc.link(o.x, o.y - o.size, doc.getTextWidth(o.s), o.size * 1.3, { url: o.link }); }
    }
  });
  return doc.output('blob');
}
