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
function qrZeichnen(doc, text, x, y, groesse) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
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
