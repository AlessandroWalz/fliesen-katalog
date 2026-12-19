// Angebot von Marmor-Walz, Aufbau wie die Angebote aus der Warenwirtschaft (Vorlage 26-3692-AN):
// Seite 1 Anschreiben (Anschrift, Infoblock, Überschrift, Text, Grüße), ab Seite 2 die Positionen mit Übertrag,
// Preise netto, am Ende Summe, 19 % MwSt., Endsumme, Zahlungsbedingungen und Unterschriftsfeld.
// aufbau() liefert die Zeilen für die Vorschau in der App und für das PDF (jsPDF), damit beide gleich sind.
import { eur } from './fracht.js';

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
  if (zeileOrt) z.push(...(strasse ? ['', zeileOrt] : [zeileOrt]));
  return z;
}
export const beraterName = s => String(s || '').split('||')[0].trim();
export const ortOhnePlz = s => String(s || '').replace(/^\s*(D-)?\d{5}\s*/, '').trim();

// Beschreibung einer Fliese wie in der Warenwirtschaft
function beschreibung(p) {
  const fm = p.fm, f = String(fm.f).replace(/×/g, 'x'), st = fm.st ? String(fm.st).replace('.', ',') + ' mm stark' : '';
  // Name ohne Oberfläche und Kante, die stehen in eigener Zeile (wie in der Warenwirtschaft)
  const rett = /\b(rettificat[oa]|rett\.?|rektifiziert)\b/i.test(p.t.n);
  const name = p.t.n.split(/\s+/).filter(w => !/^(rettificat[oa]|rett\.?|rektifiziert)$/i.test(w) && w.toLowerCase() !== String(fm.ob || '').toLowerCase()).join(' ') || p.t.n;
  const z = [fm.e ? (fm.typ || 'Zubehör') : fm.st >= 18 ? 'Feinsteinzeug-Terrassenplatten' : 'Feinsteinzeug-Fliesen',
    `Serie/Art: ${p.t.h} ${p.t.s} ${name}`, `Format: ${f} cm${st ? ', ' + st : ''}`];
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
  const pos = (menge, einheit, text, preis, ep = false) => {
    const summe = rund(menge * preis);
    if (!ep) netto += summe;
    zeilen.push({ art: 'pos', nr: ++nr, menge, einheit, text, preis, summe, ep });
  };
  zeilen.push({ art: 'kopf', text: abholung ? 'Abholung in Bornheim von:' : `Lieferung${ort ? ' nach ' + ort : ''} bis Bordsteinkante:`, stil: 'u' });
  // Gruppenüberschrift wie „Frachtkosten“: Raum (Bad, Küche …), sonst „Fliesen“
  if (r.pos.length && !(r.pos[0].raum || '').trim()) zeilen.push({ art: 'kopf', text: 'Fliesen', stil: 'b' });
  for (const p of r.pos) {
    const rm = (p.raum || '').trim();
    if (rm && rm !== raum) zeilen.push({ art: 'kopf', text: rm, stil: 'b' });
    raum = rm || raum;
    pos(p.m2, p.fm.e || 'm²', beschreibung(p), rund(p.vkn));
  }
  const fracht = o.frMit && r.frNetto > 0, lief = !abholung && r.lfNetto > 0, ep = abholung && r.lfNetto > 0;
  if (fracht || lief) zeilen.push({ art: 'kopf', text: 'Frachtkosten', stil: 'b' });
  if (fracht) pos(1, 'psch', ['Bezugs- und Verpackungskosten', 'lt. Hersteller bis Bornheim/Pfalz'], r.frNetto);
  if (lief) pos(1, 'psch', [`Lieferung${ort ? ' nach ' + ort : ''}`, 'bis Bordsteinkante'], r.lfNetto);
  if (ep) { zeilen.push({ art: 'ep' }); pos(1, 'psch', [`Lieferung${ort ? ' nach ' + ort : ''}`, 'bis Bordsteinkante'], r.lfNetto, true); }
  netto = rund(netto);
  const mwst = rund(netto * MWST_SATZ);
  return { zeilen, netto, mwst, ende: rund(netto + mwst), abholung, kg: r.fr?.kg || 0, mengeKunde: o.mengeKunde === true };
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

// daten: { nummer, datum: Date, kunde, berater, a: aufbau(...) }; bilder: { kopf, fuss } als dataURL oder null
export function erstelle(daten, bilder) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const k = daten.kunde, a = daten.a;
  let seite = 1, y = 0;
  const text = (t, x, yy, { fett = false, size = 10, farbe = 0, rechts = false } = {}) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(farbe);
    doc.text(String(t), x, yy, rechts ? { align: 'right' } : undefined);
  };
  const umbrechen = (t, w, size = 10, fett = false) => { doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); return doc.splitTextToSize(String(t), w); };
  const linie = (x1, yy, x2, w = 0.6) => { doc.setDrawColor(0); doc.setLineWidth(w); doc.line(x1, yy, x2, yy); };
  const rahmen = () => {
    if (bilder?.kopf) doc.addImage(bilder.kopf, 'JPEG', 0, 0, B, KOPF_H, 'kopf', 'FAST');
    else { doc.setFillColor(61, 61, 61); doc.rect(0, 0, B, 70, 'F'); text('W A L Z', RECHTS, 45, { size: 22, farbe: 255, rechts: true }); }
    if (bilder?.fuss) doc.addImage(bilder.fuss, 'JPEG', 0, H - FUSS_H, B, FUSS_H, 'fuss', 'FAST');
    else text('Marmor-Walz GmbH · Hornbachstraße 3 · 76879 Bornheim · Tel. 06348 95 95 00 · info@marmor-walz.de', LINKS, H - 40, { size: 8, farbe: 100 });
    if (!bilder?.kopf) text('Marmor-Walz GmbH · Hornbachstr. 3 · 76879 Bornheim', LINKS + 13, 147, { size: 6.5, farbe: 85 });  // im Briefkopf-Bild schon enthalten
  };
  const adresse = anschrift(k);

  // ---------- Seite 1: Anschreiben ----------
  rahmen();
  adresse.forEach((z, i) => text(z, LINKS + 13, 161 + i * 11));
  text('Angebot', INFO_X, 168, { fett: true, size: 14 });
  infoblock(daten, 1).forEach(([l, w], i) => { text(l, INFO_X, 198 + i * 13); text(': ' + w, INFO_X + INFO_W, 198 + i * 13); });
  if (k.betreff) text('Referenz/BV  :  ' + k.betreff, LINKS, 264);
  text(k.ueberschrift || 'Angebot über Feinsteinzeug-Fliesen', LINKS, 345, { fett: true, size: 11 });
  y = 380;
  for (const absatz of anschreiben(k)) {
    if (!absatz) { y += 11; continue; }
    for (const z of umbrechen(absatz, RECHTS - LINKS)) { text(z, LINKS, y); y += 11; }
  }
  y += 44; text(beraterName(daten.berater), LINKS, y);

  // ---------- ab Seite 2: Positionen ----------
  const sp = { pos: LINKS, menge: 153, text: 176, preis: 485, summe: RECHTS + 2 };
  let lauf = 0;
  const kopfFolge = () => {
    doc.addPage(); seite++; rahmen();
    adresse.slice(0, 2).forEach((z, i) => text(z, LINKS + 13, 161 + i * 11));
    text('Angebotsnummer  : ' + daten.nummer, INFO_X, 161); text('Seite ' + seite, INFO_X, 174);
    linie(LINKS, 217, RECHTS);
    text('Pos.', sp.pos, 229); text('Menge', 136, 229, { rechts: true }); text('Einh.', 139, 229); text('Beschreibung', sp.text, 229);
    text('Preis', sp.preis - 2, 229, { rechts: true }); text('Summe', RECHTS, 229, { rechts: true });
    linie(LINKS, 238, RECHTS);
    text('Übertrag:  ' + eur(lauf), sp.summe, 253, { rechts: true });
    y = 280;
  };
  const platz = h => { if (y + h > H - UNTEN) kopfFolge(); };
  kopfFolge();
  for (const z of a.zeilen) {
    if (z.art === 'kopf') {
      platz(z.stil === 'b' ? 100 : 120); text(z.text, LINKS, y, { fett: z.stil === 'b' });
      if (z.stil === 'u') { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); linie(LINKS, y + 1.5, LINKS + doc.getTextWidth(z.text), 0.5); }
      y += 24; continue;
    }
    if (z.art === 'ep') { platz(70); text('Eventualposition (nicht im Angebot enthalten)', LINKS, y); y += 11; continue; }
    const zeilen = z.text.flatMap(t => umbrechen(t, 400 - sp.text));
    platz(zeilen.length * 11 + 14);
    text(String(z.nr), sp.pos, y); text(zahl(z.menge) + ' ' + z.einheit, sp.menge + 10, y, { rechts: true });
    zeilen.forEach((t, j) => text(t, sp.text, y + j * 11));
    const yp = y + (zeilen.length - 1) * 11 + 6;
    text(eur(z.preis), sp.preis, yp, { rechts: true }); text(z.ep ? 'E.P.' : eur(z.summe), sp.summe, yp, { rechts: true });
    if (!z.ep) lauf += z.summe;
    y = yp + 24;
  }

  // ---------- Summe ----------
  platz(70);
  const sx = INFO_X - 9, wx = RECHTS - 74;
  linie(wx, y - 8, RECHTS + 2);
  text('Summe', sx, y + 4); text(eur(a.netto), RECHTS + 2, y + 4, { rechts: true });
  text(zahl(MWST_SATZ * 100) + ' % MwSt.', sx, y + 16); text(eur(a.mwst), RECHTS + 2, y + 16, { rechts: true });
  linie(wx, y + 26, RECHTS + 2);
  text('Endsumme', sx, y + 44); text(eur(a.ende), RECHTS + 2, y + 44, { rechts: true });
  linie(wx, y + 50, RECHTS + 2); linie(wx, y + 52.5, RECHTS + 2);
  y += 88;

  // ---------- Bedingungen und Unterschrift ----------
  const block = [['Zahlungsbedingungen:', true], ['', false], ...ZAHLUNG.map(t => [t, false]), ['', false], ...hinweis(a.mengeKunde).map(t => [t, false]), ['', false], ...gueltig(daten.datum).map(t => [t, false]),
    ...(a.abholung ? [['', false], [abholText(a.kg), false]] : []), ['', false], [UNTERSCHRIFT, true], ['', false], ['Auftrag erteilt:', true]];
  const bz = block.flatMap(([t, f]) => t ? umbrechen(t, RECHTS - LINKS, 10, f).map(x => [x, f]) : [['', false]]);
  if (y + bz.length * 11 + 34 > H - FUSS_H - 8) kopfFolge();
  for (const [t, f] of bz) { if (t) text(t, LINKS, y, { fett: f }); y += t ? 11 : 7; }
  y += 22; linie(LINKS, y, 476, 0.5); y += 11;
  text('Ort, Datum', LINKS, y); text('Unterschrift Auftraggeber', 248, y);
  return doc.output('blob');
}
