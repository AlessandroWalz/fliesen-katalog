// QR-Etiketten für die Ausstellung: der Code enthält den App-Link mit der Artikelkennung (#artikel=…).
// Mit der Handykamera gescannt, öffnet die App direkt diese Fliese. Kein Preis auf dem Etikett, die App zeigt immer den aktuellen Stand.
import qrcode from '../vendor/qrcode.mjs';

export const APP_ADRESSE = 'https://alessandrowalz.github.io/fliesen-katalog/';
export const link = id => APP_ADRESSE + '#artikel=' + id;
// Kennung aus der Adresse lesen (#artikel=…), sonst null
export const ausAdresse = hash => (String(hash || '').match(/^#artikel=([a-z0-9-]+)/i) || [])[1]?.toLowerCase() || null;

// Maße wie Avery Zweckform L7160 / 3x7 Etiketten 63,5 × 38,1 mm (geht auch auf normalem Papier)
export const BREITE = 63.5, HOEHE = 38.1;

// QR als Vektor-Rechtecke zeichnen (scharf beim Druck)
function qrZeichnen(doc, text, x, y, groesse, ecl = 'M') {
  const q = qrcode(0, ecl); q.addData(text); q.make();
  const n = q.getModuleCount(), rand = 2, m = groesse / (n + 2 * rand);
  doc.setFillColor(255, 255, 255); doc.rect(x, y, groesse, groesse, 'F');
  doc.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!q.isDark(r, c)) { c++; continue; }
      const s = c; while (c < n && q.isDark(r, c)) c++;
      doc.rect(x + (rand + s) * m, y + (rand + r) * m, (c - s) * m + 0.01, m + 0.01, 'F');
    }
  }
}

function etikett(doc, t, x, y, nurCode) {
  doc.setLineDashPattern([1, 1], 0); doc.setDrawColor(170); doc.setLineWidth(0.2);
  doc.rect(x, y, BREITE, HOEHE);  // Schnittlinie
  doc.setLineDashPattern([], 0);
  const q = nurCode ? 34 : 30;
  if (nurCode) { qrZeichnen(doc, link(t.id), x + (BREITE - q) / 2, y + (HOEHE - q) / 2, q); return; }
  qrZeichnen(doc, link(t.id), x + 1.5, y + (HOEHE - q) / 2, q);
  const tx = x + q + 2.5, tw = BREITE - q - 4.5;
  let ty = y + 6;
  const zeile = (text, size, fett, farbe = 20) => {
    doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(farbe);
    for (const l of doc.splitTextToSize(String(text), tw).slice(0, 2)) { doc.text(l, tx, ty); ty += size * 0.42; }
  };
  zeile('MARMOR WALZ', 6.5, true, 110); ty += 1.2;
  zeile(t.s, 8, false, 60);
  zeile(t.n, 10, true); ty += 0.8;
  zeile(t.h, 7, false, 90);
  const st = [...new Set(t.fm.filter(f => !f.e && f.st).map(f => f.st))].sort((a, b) => a - b);
  if (st.length) zeile(st.map(s => String(s).replace('.', ',')).join(' / ') + ' mm', 7, false, 90);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.setTextColor(110);
  doc.text('Scannen für Details', tx, y + HOEHE - 3);
}

// Etiketten auf A4 (3 × 7 wie L7160, oben links beginnend), gibt ein PDF-Blob zurück
export function erstelle(liste, nurCode = false) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const sp = 3, zeilen = 7, rx = 7.2, ry = 15.1, lx = 2.5;
  liste.forEach((t, i) => {
    const p = i % (sp * zeilen);
    if (i && !p) doc.addPage();
    etikett(doc, t, rx + (p % sp) * (BREITE + lx), ry + Math.floor(p / sp) * HOEHE, nurCode);
  });
  return doc.output('blob');
}

// DYMO LabelWriter 25 × 25 mm (S0929120): je Etikett eine Seite, QR über das ganze Etikett, Nummer mittig (hohe Fehlerkorrektur)
export const DYMO = 25;
export function dymo(liste) {   // liste: [{ t, nr }]
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: [DYMO, DYMO], compress: true });
  liste.forEach(({ t, nr }, i) => {
    if (i) doc.addPage([DYMO, DYMO]);
    const q = 23, x = (DYMO - q) / 2;
    qrZeichnen(doc, link(t.id), x, x, q, 'H');
    if (!nr) return;
    doc.setFont('helvetica', 'bold');
    let pt = 12.5; doc.setFontSize(pt);
    const maxB = q * 0.42;
    while (doc.getTextWidth(nr) > maxB && pt > 6) doc.setFontSize(--pt);
    const b = doc.getTextWidth(nr) + 1.6, h = pt * 0.3528 * 0.72 + 1.8;
    doc.setFillColor(255, 255, 255); doc.rect((DYMO - b) / 2, (DYMO - h) / 2, b, h, 'F');
    doc.setTextColor(0); doc.text(nr, DYMO / 2, DYMO / 2, { align: 'center', baseline: 'middle' });
  });
  return doc.output('blob');
}

// Kundenblatt: nur unsere Nummer, Farbe, Optik und lieferbare Formate. Ohne Hersteller, ohne Originalnamen, ohne Preise
// (Preise schreibt der Berater bei Bedarf von Hand in die leere Spalte).
async function logoPng() {
  const svg = await (await fetch('icons/logo-walz.svg')).text();
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas'); c.width = 851 * 1.5; c.height = 248 * 1.5;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
export async function kundenblatt(t, nr) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const L = 20, R = 190;
  const txt = (s, x, y, size = 10, fett = false, farbe = 30, o = {}) => { doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(farbe); doc.text(String(s), x, y, o); };
  try { doc.addImage(await logoPng(), 'PNG', L, 16, 48, 14); } catch { txt('MARMOR WALZ', L, 25, 16, true); }
  txt('Marmor Walz · Hornbachstraße 3 · 76879 Bornheim', R, 20, 8.5, false, 90, { align: 'right' });
  txt(new Date().toLocaleDateString('de-DE'), R, 25, 8.5, false, 90, { align: 'right' });
  doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(L, 36, R, 36);
  txt((t.art === 'Terrasse' ? 'Terrassenplatte' : 'Fliese') + ' Nr. ' + nr, L, 52, 22, true, 20);
  txt([t.farbe && 'Farbe ' + t.farbe, t.optik].filter(Boolean).join(' · '), L, 60, 11, false, 90);
  const sp = [L + 3, L + 50, L + 75, L + 115, R - 3];
  let y = 74;
  ['FORMAT (CM)', 'STÄRKE', 'OBERFLÄCHE', 'RUTSCHHEMMUNG'].forEach((k, i) => txt(k, sp[i], y, 8, true, 90));
  txt('PREIS', sp[4], y, 8, true, 90, { align: 'right' });
  y += 3; doc.line(L, y, R, y);
  for (const f of t.fm) {
    if (y > 250) { doc.addPage(); y = 25; }
    y += 7.5;
    txt((f.typ ? f.typ + ' ' : '') + f.f, sp[0], y, 10.5);
    txt(f.st ? String(f.st).replace('.', ',') + ' mm' : '–', sp[1], y, 10.5);
    txt(f.ob || '–', sp[2], y, 10.5);
    txt(f.r || '–', sp[3], y, 10.5);
    doc.setDrawColor(150); doc.line(R - 35, y + 1, R - 3, y + 1);   // Linie für den Preis von Hand
    y += 3; doc.setDrawColor(220); doc.line(L, y, R, y);
  }
  y += 12;
  doc.setLineDashPattern([1, 1], 0); doc.setDrawColor(170); doc.rect(L, y, R - L, 28); doc.setLineDashPattern([], 0);
  txt('Notiz Ihres Beraters', L + 3, y + 5, 8.5, false, 150);
  y += 42;
  doc.setDrawColor(200); doc.line(L, y, R, y);
  txt(`Bitte nennen Sie uns bei Rückfragen einfach die Nummer ${nr}.`, L, y + 7, 10.5);
  txt('Unsere Berater stehen Ihnen gerne zur Verfügung.', L, y + 13, 10.5);
  return doc.output('blob');
}
