// Merkliste für Berater und Vergleich von 2–3 Fliesen.
// Merklisten liegen nur auf diesem Gerät (localStorage) und enthalten nur Fliesen und einen Namen wie „Bad OG“,
// keine Kundendaten (Vorgabe Rico 19.12.). Aus einer Merkliste wird später das Angebot.

const LS = 'merk', LS_V = 'vergleich';
let daten = laden();
function laden() {
  try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d?.listen?.length) return d; } catch { /* neu */ }
  return { listen: [{ name: 'Merkliste', ids: [] }], aktiv: 0 };
}
const sichern = () => localStorage.setItem(LS, JSON.stringify(daten));
export const aktiv = () => daten.listen[Math.min(daten.aktiv, daten.listen.length - 1)];
export const gemerkt = id => aktiv().ids.includes(id);
export const anzahl = () => aktiv().ids.length;
export function umschalten(id) {
  const l = aktiv(), i = l.ids.indexOf(id);
  i < 0 ? l.ids.push(id) : l.ids.splice(i, 1);
  sichern(); return i < 0;
}
export function entfernen(id) { const l = aktiv(); l.ids = l.ids.filter(x => x !== id); sichern(); }
export function leeren() { aktiv().ids = []; sichern(); }
export function neueListe(name) { daten.listen.push({ name: name || 'Merkliste ' + (daten.listen.length + 1), ids: [] }); daten.aktiv = daten.listen.length - 1; sichern(); }
export function waehlen(i) { daten.aktiv = Math.max(0, Math.min(+i || 0, daten.listen.length - 1)); sichern(); }
export function umbenennen(name) { if (name.trim()) { aktiv().name = name.trim().slice(0, 40); sichern(); } }
export function listeLoeschen() {
  daten.listen.splice(daten.aktiv, 1);
  if (!daten.listen.length) daten.listen.push({ name: 'Merkliste', ids: [] });
  daten.aktiv = 0; sichern();
}
export const listen = () => daten.listen.map((l, i) => ({ name: l.name, n: l.ids.length, an: i === daten.aktiv }));
// alte ids (umbenannte Fliesen) auf neue umstellen
export function umstellen(neuId) {
  for (const l of daten.listen) l.ids = [...new Set(l.ids.map(neuId))];
  vergleich = [...new Set(vergleich.map(neuId))]; sichern(); vSichern();
}

// ---------- Vergleich (höchstens 3) ----------
export const MAX_V = 3;
let vergleich = (() => { try { return JSON.parse(localStorage.getItem(LS_V) || '[]'); } catch { return []; } })();
const vSichern = () => localStorage.setItem(LS_V, JSON.stringify(vergleich));
export const imVergleich = id => vergleich.includes(id);
export const vergleichListe = () => [...vergleich];
// Liefert true (drin), false (raus) oder 'voll'
export function vergleichUmschalten(id) {
  const i = vergleich.indexOf(id);
  if (i >= 0) { vergleich.splice(i, 1); vSichern(); return false; }
  if (vergleich.length >= MAX_V) return 'voll';
  vergleich.push(id); vSichern(); return true;
}
export function vergleichRaus(id) { vergleich = vergleich.filter(x => x !== id); vSichern(); }
export function vergleichLeeren() { vergleich = []; vSichern(); }
