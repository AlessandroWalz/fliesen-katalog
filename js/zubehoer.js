// Zubehör zur Fliese im Warenkorb vorschlagen, mit Mengen: Sockel/Stufen der Serie (aus dem Katalog) und
// Verlegematerial (Schomburg/Blizz-Z, Preise aus OneDrive App/verlegung.json wie im Verlegerechner).
// Mengen nach denselben Verbrauchswerten wie der Verlegerechner (js/verlegung-rechnen.js). Alles änderbar.
import { KLASSEN, klasse, fugeKgM2, VERBRAUCH, LVK } from './verlegung-rechnen.js';
import { xOeffnen, xZu } from './zusatz.js';

let C, preise = null, verbrauch = {}, ladeText = '';
const $ = id => document.getElementById(id);
export function binden(k) { C = k; }
async function preiseHolen() {
  if (preise) return;
  try {
    if (!(await C.od.konto())) { ladeText = 'Nicht angemeldet: Preise fürs Verlegematerial fehlen.'; preise = {}; return; }
    const r = await C.od.holeAusApp('verlegung.json', '');
    if (r.fehlt) { ladeText = 'Datei „verlegung.json“ im App-Ordner fehlt: Preise fürs Verlegematerial fehlen.'; preise = {}; return; }
    const j = JSON.parse(await r.blob.text()); preise = j.preise || {}; verbrauch = j.verbrauch || {}; ladeText = '';
  } catch (e) { ladeText = 'Preise fürs Verlegematerial nicht geladen (' + e.message + ').'; preise = {}; }
}
const laenge = f => { const z = String(f || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/); return z ? Math.max(+z[1], +z[2]) : 60; };
const rundAuf = (v, s = 1) => Math.ceil(v / s - 1e-9) * s;

let akt = null;  // { n (Index im Warenkorb), wo: 'boden'|'wand', fuge }
export async function oeffnen(n) {
  akt = { n, wo: 'boden', fuge: VERBRAUCH.fuge_breite };
  xOeffnen('<p class="leer">Zubehör wird zusammengestellt …</p>', 'zub');
  await preiseHolen();
  zeigen();
}
function vorschlaege() {
  const k = C.korb()[akt.n]; if (!k || k.z) return [];
  const t = C.T().find(x => x.id === k.id), fm = t?.fm[k.i]; if (!fm) return [];
  const m2 = k.m2, aus = [];
  // Formteile derselben Fliese, sonst der Serie
  const teile = t.fm.map((x, i) => ({ x, i, t })).filter(o => o.x.e);
  const serie = teile.length ? [] : C.T().filter(u => u.h === t.h && u.s === t.s && u.fm.some(x => x.e) && (u.n === 'Zubehör' || u.farbe === t.farbe)).flatMap(u => u.fm.map((x, i) => ({ x, i, t: u })).filter(o => o.x.e));
  const umfang = Math.round(4 * Math.sqrt(m2) * 0.9 * 10) / 10;  // grob: Raum quadratisch, 10 % Türen
  for (const o of [...teile, ...serie].slice(0, 8)) {
    const sockel = /sockel|battiscopa|skirting/i.test((o.x.typ || '') + ' ' + o.x.f);
    let menge = 0;
    if (sockel && akt.wo === 'boden') menge = o.x.e === 'lfm' ? rundAuf(umfang) : rundAuf(umfang * 100 / laenge(o.x.f));
    aus.push({ key: 'kat:' + o.t.id + ':' + o.i, art: 'kat', id: o.t.id, i: o.i, name: `${o.x.typ || 'Zubehör'} ${o.x.f} cm`, info: sockel ? (akt.wo === 'boden' ? `Raumumfang geschätzt ${C.menge(umfang)} m aus ${C.menge(m2)} m²` : 'bei Wandfliesen meist nicht nötig') : 'Menge nach Bedarf', e: o.x.e, vk: o.x.vk, menge, an: menge > 0 });
  }
  // Verlegematerial
  const V = { ...VERBRAUCH, ...verbrauch, fuge_breite: akt.fuge };
  const kleberKg = m2 * (KLASSEN[klasse(fm.f)]?.kleber || 4.5), fugeKg = m2 * fugeKgM2(fm.f, fm.st, V);
  const mat = (key, menge, info) => { const p = preise[key] || {}, lv = LVK[key] || {}; aus.push({ key, art: 'mat', name: lv.name || key, text: lv.text || [lv.name || key], e: lv.e || 'Stk', vk: p.vk != null ? Math.round(p.vk * 1.19 * 100) / 100 : null, ek: p.ek || 0, ph: !!p.ph, menge, info, an: menge > 0 && p.vk != null }); };
  mat('mat_grund_ge', rundAuf(m2 * V.grund_ge), `${V.grund_ge} l/m² auf saugendem Untergrund`);
  mat('mat_kleber', rundAuf(kleberKg / 20), `${C.menge(Math.round(kleberKg))} kg (${KLASSEN[klasse(fm.f)]?.kleber} kg/m² bei ${fm.f} cm), Sack 20 kg`);
  mat('mat_fuge', rundAuf(fugeKg, V.fuge_schritt || 5), `${C.menge(Math.round(fugeKg * 10) / 10)} kg bei ${akt.fuge} mm Fuge und ${C.mm(fm.st)} Stärke`);
  return aus;
}
let liste = [];
function zeigen() {
  const k = C.korb()[akt.n], t = k && C.T().find(x => x.id === k.id);
  liste = vorschlaege();
  xOeffnen(`<h2>Zubehör vorschlagen</h2><p class="m">${t ? `${C.esc(t.s)} ${C.esc(t.n)} · ${C.menge(k.m2)} m²` : ''}</p>
  <div class="fopt"><span>Verlegt als</span><label><input type="radio" name="zb-wo" value="boden" ${akt.wo === 'boden' ? 'checked' : ''}> Boden</label><label><input type="radio" name="zb-wo" value="wand" ${akt.wo === 'wand' ? 'checked' : ''}> Wand</label><label>Fugenbreite <input type="number" id="zb-fuge" min="1" max="10" step="0.5" value="${akt.fuge}"> mm</label></div>
  ${ladeText ? `<p class="v-warn">${C.esc(ladeText)}</p>` : ''}
  <table class="zb"><thead><tr><th></th><th>Artikel</th><th class="r">Menge</th><th class="r">VK brutto</th></tr></thead><tbody>${liste.map((z, j) => `<tr><td><input type="checkbox" data-zban="${j}" ${z.an ? 'checked' : ''} ${z.vk == null ? 'disabled' : ''} aria-label="übernehmen"></td><td><b>${C.esc(z.name)}</b>${z.ph ? ' <span class="ph">Preis prüfen</span>' : ''}<span class="u">${C.esc(z.info || '')}</span></td><td class="r"><input type="number" min="0" step="1" data-zbm="${j}" value="${z.menge}"> ${C.esc(z.e)}</td><td class="r">${z.vk == null ? '–' : C.eur(z.vk) + '/' + C.esc(z.e)}</td></tr>`).join('')}</tbody></table>
  <p class="m">Silikon, Abdichtung und Schienen gehören in den Verlegerechner. Mengen sind Richtwerte und lassen sich im Warenkorb ändern.</p>
  <div class="d-fuss"><button class="knopf an" id="zb-ok">Ausgewählte in den Warenkorb</button><button class="knopf" id="zb-ab">Abbrechen</button></div>`, 'zub');
}
export function klick(e) {
  if (!akt || !$('xdlg').classList.contains('x-zub')) return false;
  if (e.target.closest('#zb-ab')) { xZu(); return true; }
  if (e.target.closest('#zb-ok')) {
    const k = C.korb()[akt.n], raum = k?.raum || '';
    let n = 0;
    liste.forEach((z, j) => {
      if (!$('xdlg').querySelector(`[data-zban="${j}"]`)?.checked) return;
      const m = Math.max(0, parseFloat($('xdlg').querySelector(`[data-zbm="${j}"]`).value) || 0); if (!m) return;
      if (z.art === 'kat') C.korbHinzu({ id: z.id, i: z.i, m2: m, raum });
      else C.korbHinzu({ z: { key: z.key, quelle: 'material', name: z.name, text: z.text, e: z.e, vk: z.vk, ek: z.ek, ganz: true }, m2: m, raum });
      n++;
    });
    xZu(); C.toast(n ? `${n} Position${n === 1 ? '' : 'en'} hinzugefügt` : 'Nichts ausgewählt'); return true;
  }
  return false;
}
export function aenderung(e) {
  if (!akt || !$('xdlg').classList.contains('x-zub')) return false;
  if (e.target.name === 'zb-wo') { akt.wo = e.target.value; zeigen(); return true; }
  if (e.target.id === 'zb-fuge') { akt.fuge = Math.max(1, parseFloat(e.target.value) || 3); zeigen(); return true; }
  return false;
}
