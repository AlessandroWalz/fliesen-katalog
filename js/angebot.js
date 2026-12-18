// Angebots-PDF auf dem Firmenpapier von Marmor-Walz (jsPDF), Aufbau wie in der Kaminofen-App:
// Kopfbild, Anschrift links, Infoblock rechts, Betreff, Anschreiben, Positionen (Pos., Menge, Einh.,
// Beschreibung, Preis, Summe) mit Übertrag, Endsumme brutto mit enthaltener MwSt., Hinweise, Grüße, Fußbild.
// Preise brutto. Ohne Briefpapier-Bilder entsteht ein schlichter Textkopf.
import { eur } from './fracht.js';

const B = 595.28, H = 841.89;
const LINKS = 52, RECHTS = B - 42, INFO_X = 361;
const KOPF_H = 185, FUSS_H = 87;
const OBEN_FOLGE = H - 205, UNTEN = 112; // in PDF-Koordinaten von oben gerechnet: y-Werte unten umgerechnet
const MWST = 0.19;

const menge = v => (Number(v) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const datum = d => d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

export function anrede(k) {
  const n = (k.name || '').trim();
  if (k.anrede === 'Herr' && n) return `Sehr geehrter Herr ${n},`;
  if (k.anrede === 'Frau' && n) return `Sehr geehrte Frau ${n},`;
  if (k.anrede === 'Familie' && n) return `Sehr geehrte Familie ${n},`;
  return 'Sehr geehrte Damen und Herren,';
}

// daten: { nummer, datum: Date, kunde, berater, betreff, lieferart, positionen: [{menge, einheit, titel, text, preis}], hinweise: [] }
// bilder: { kopf: dataURL, fuss: dataURL } oder null
export function erstelle(daten, bilder) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  let seite = 1, y = 0;
  const text = (t, x, yy, { fett = false, size = 10, farbe = 0, rechts = false } = {}) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(farbe);
    doc.text(String(t), x, yy, rechts ? { align: 'right' } : undefined);
  };
  const breite = (t, size = 10, fett = false) => { doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); return doc.getTextWidth(t); };
  const umbrechen = (t, w, size = 10, fett = false) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size);
    return String(t).split('\n').flatMap(a => a ? doc.splitTextToSize(a, w) : ['']);
  };
  const rahmen = () => {
    if (bilder?.kopf) doc.addImage(bilder.kopf, 'JPEG', 0, 0, B, KOPF_H, 'kopf', 'FAST');
    else { doc.setFillColor(61, 61, 61); doc.rect(0, 0, B, 70, 'F'); text('W A L Z', RECHTS, 45, { size: 22, farbe: 255, rechts: true }); text('FLIESEN · NATURSTEINE · KAMINÖFEN · SCHWIMMBÄDER · WHIRLPOOLS', LINKS, 45, { size: 8, farbe: 255 }); }
    if (bilder?.fuss) doc.addImage(bilder.fuss, 'JPEG', 0, H - FUSS_H, B, FUSS_H, 'fuss', 'FAST');
    else text('Marmor-Walz GmbH · Hornbachstraße 3 · 76879 Bornheim · Tel. 06348 95 95 00 · info@marmor-walz.de', LINKS, H - 40, { size: 8, farbe: 100 });
  };
  const neueSeite = () => { doc.addPage(); seite++; rahmen(); y = H - OBEN_FOLGE; text(`Seite ${seite}`, RECHTS, y - 18, { size: 9, farbe: 85, rechts: true }); };
  let tabelle = false;
  const platz = h => { if (y + h > H - UNTEN) { if (tabelle) { uebertragUnten(); neueSeite(); kopfzeile(); uebertragOben(); } else neueSeite(); } };

  rahmen();
  // ---------- Anschrift und Infoblock ----------
  const k = daten.kunde;
  y = KOPF_H + 32;
  if (!bilder?.kopf) text('Marmor-Walz GmbH · Hornbachstr. 3 · 76879 Bornheim', LINKS, y - 18, { size: 7.5, farbe: 85 });
  const adr = [k.anrede === 'Firma' ? 'Firma' : (k.anrede || ''), [k.vorname, k.name].filter(Boolean).join(' '), k.strasse, k.ort].filter(Boolean);
  adr.forEach((z, i) => text(z, LINKS, y + 14 + i * 13));
  text('Angebot', INFO_X, y + 2, { size: 16 });
  const info = [['Datum', datum(daten.datum)], ['Angebots-Nr.', daten.nummer], ['Ihr Berater', daten.berater || ''], ['Telefon', '06348 95 95 00']];
  if (k.telefon) info.push(['Ihre Telefonnr.', k.telefon]);
  info.forEach(([a, b], i) => { text(a, INFO_X, y + 20 + i * 12, { size: 9 }); text(b, INFO_X + 78, y + 20 + i * 12, { size: 9 }); });
  y += 20 + Math.max(adr.length * 13, info.length * 12) + 26;

  // ---------- Betreff und Anschreiben ----------
  text('Angebot' + (daten.betreff ? ': ' + daten.betreff : ''), LINKS, y, { fett: true, size: 11 });
  y += 20;
  const absaetze = [anrede(k), '',
    'wir bedanken uns für Ihre Anfrage und unterbreiten Ihnen zu unseren Verkaufs-, Lieferungs- und Zahlungsbedingungen '
    + '(auch unter www.marmor-walz.de/agb einsehbar) folgendes Angebot.', ''];
  for (const a of absaetze) for (const z of umbrechen(a, RECHTS - LINKS)) { text(z, LINKS, y); y += z ? 13 : 7; }

  // ---------- Positionen ----------
  const sp = { pos: LINKS, menge: LINKS + 58, einh: LINKS + 64, text: LINKS + 100, preis: RECHTS - 78, summe: RECHTS };
  let lauf = 0;
  function kopfzeile() {
    doc.setDrawColor(0); doc.setLineWidth(0.6);
    doc.line(LINKS, y, RECHTS, y);
    y += 12;
    text('Pos.', sp.pos, y, { size: 9 }); text('Menge', sp.menge, y, { size: 9, rechts: true }); text('Einh.', sp.einh, y, { size: 9 });
    text('Beschreibung', sp.text, y, { size: 9 }); text('Preis', sp.preis, y, { size: 9, rechts: true }); text('Summe', sp.summe, y, { size: 9, rechts: true });
    y += 5; doc.line(LINKS, y, RECHTS, y); y += 14;
  }
  function uebertragUnten() { doc.setLineWidth(0.4); doc.line(sp.preis - 40, y - 4, RECHTS, y - 4); text('Übertrag', sp.preis, y + 8, { size: 9, rechts: true }); text(eur(lauf), RECHTS, y + 8, { size: 9, rechts: true }); }
  function uebertragOben() { text('Übertrag', sp.preis, y, { size: 9, rechts: true }); text(eur(lauf), RECHTS, y, { size: 9, rechts: true }); y += 16; }
  platz(60);
  kopfzeile();
  tabelle = true;
  daten.positionen.forEach((p, i) => {
    const titel = umbrechen(p.titel, sp.preis - 60 - sp.text, 10, true);
    const zus = p.text ? umbrechen(p.text, sp.preis - 60 - sp.text, 8.5) : [];
    platz(titel.length * 12 + zus.length * 10.5 + 10);
    const summe = Math.round(p.menge * p.preis * 100) / 100;
    lauf += summe;
    text(String(i + 1), sp.pos, y); text(menge(p.menge), sp.menge, y, { rechts: true }); text(p.einheit, sp.einh, y);
    text(eur(p.preis), sp.preis, y, { rechts: true }); text(eur(summe), sp.summe, y, { rechts: true });
    titel.forEach((z, j) => text(z, sp.text, y + j * 12, { fett: true }));
    y += titel.length * 12;
    zus.forEach(z => { text(z, sp.text, y, { size: 8.5, farbe: 85 }); y += 10.5; });
    y += 8;
  });

  // ---------- Summe ----------
  platz(60);
  tabelle = false;
  const sx = sp.preis - 120;
  doc.setLineWidth(0.6); doc.line(sx, y, RECHTS, y); y += 15;
  text('Endsumme', sx, y, { fett: true, size: 11 }); text(eur(lauf), RECHTS, y, { fett: true, size: 11, rechts: true });
  y += 6; doc.line(sx, y, RECHTS, y); doc.line(sx, y + 2, RECHTS, y + 2);
  y += 14;
  text(`darin enthalten 19 % MwSt.: ${eur(lauf - lauf / (1 + MWST))}`, RECHTS, y, { size: 9, farbe: 85, rechts: true });
  y += 28;

  // ---------- Hinweise und Grüße ----------
  const gueltig = new Date(daten.datum.getTime() + 28 * 864e5);
  const hinweise = [
    ...(daten.lieferart ? [daten.lieferart] : []),
    daten.karton || 'Mengen ohne Verschnitt, bitte prüfen Sie die Flächen. Lieferung nur in vollen Kartons.',
    'Farb- und Strukturabweichungen zur Ausstellungsware sind herstellungsbedingt möglich.',
    `Dieses Angebot ist gültig bis ${datum(gueltig)} (vier Wochen).`,
    ...(daten.hinweise || []),
  ];
  const zeilen = hinweise.flatMap(h => umbrechen(h, RECHTS - LINKS - 14).map((z, i) => (i ? '   ' : '•  ') + z));
  platz(20 + zeilen.length * 12);
  text('Bitte beachten Sie:', LINKS, y); doc.setLineWidth(0.4); doc.line(LINKS, y + 2, LINKS + breite('Bitte beachten Sie:'), y + 2);
  y += 15;
  zeilen.forEach(z => { text(z, LINKS, y); y += 12; });
  y += 14;
  const gruss = ['Wir würden uns freuen, Ihren Auftrag zu erhalten.', '', 'Freundliche Grüße', '', 'Marmor-Walz GmbH', '', '', daten.berater || ''];
  platz(gruss.length * 13);
  gruss.forEach(z => { text(z, LINKS, y); y += z ? 13 : 7; });

  if (seite > 1) {
    for (let s = 1; s <= seite; s++) { doc.setPage(s); text(`Seite ${s} von ${seite}`, RECHTS, H - FUSS_H - 10, { size: 8, farbe: 120, rechts: true }); }
  }
  return doc.output('blob');
}

// Positionen aus dem Warenkorb bauen (Preise brutto)
export function positionen(korb, fracht, lieferung) {
  const pos = korb.map(p => ({
    menge: p.m2, einheit: p.fm.e || 'm²', preis: p.vk ?? p.fm.vk,
    titel: `${p.t.h} ${p.t.s} ${p.t.n}${p.fm.typ ? ' ' + p.fm.typ : ''}`,
    text: [`${p.fm.f} cm${p.fm.st ? `, ${String(p.fm.st).replace('.', ',')} mm` : ''}${p.fm.st >= 18 && !p.fm.e ? ' (2 cm)' : ''}`, p.fm.ob, p.fm.r,
      p.t.nr?.length ? 'Ausstellung Nr. ' + p.t.nr.map(n => n.nr).join(', ') : '', p.fm.code ? 'Art.-Nr. ' + p.fm.code : ''].filter(Boolean).join(', '),
  }));
  if (fracht?.mit && fracht.betrag > 0) pos.push({ menge: 1, einheit: 'psch', preis: fracht.betrag, titel: fracht.titel || 'Fracht', text: fracht.text || '' });
  if (lieferung && lieferung.betrag > 0) pos.push({ menge: 1, einheit: 'psch', preis: lieferung.betrag, titel: 'Lieferung bis Bordsteinkante', text: lieferung.ort ? 'nach ' + lieferung.ort : '' });
  return pos;
}
