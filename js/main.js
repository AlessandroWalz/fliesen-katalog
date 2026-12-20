// Fliesen-Katalog Marmor-Walz: Oberfläche (Suche, Filter, Nummernsuche, Detail, Warenkorb, Angebot).
import * as db from './db.js';
import * as od from './onedrive.js';
import { bildLeser } from './bildpaket.js';
import * as fracht from './fracht.js';
import * as angebot from './angebot.js';
import * as etikett from './etikett.js';
import * as vl from './verleih.js';
import * as sprache from './sprachfenster.js';
import * as verlegung from './verlegung.js';
import * as zusatz from './zusatz.js';
import * as merk from './merkliste.js';
import * as buero from './buero.js';
import * as raum from './raum.js';
import * as zubehoer from './zubehoer.js';
import { zeichnung } from './formteile.js';

export const VERSION = '1.16.0';
const MWST = 1.19;
const SEITE = 120; // so viele Karten auf einmal zeichnen

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = fracht.eur, kurz = fracht.kurz;
const mm = st => st ? String(st).replace('.', ',') + ' mm' : '–';
const ein = x => x.e || 'm²';  // Einheit: m², Stk oder lfm
const menge = v => (Number(v) || 0).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const norm = s => String(s || '').toUpperCase().replace(/\s+/g, '');
const such = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/×/g, 'x')
  .replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s*mm\b/g, '$1mm').replace(/(\d)\s*x\s*(\d)/g, '$1x$2').replace(/[^a-z0-9.]+/g, ' ').replace(/\.(?!\d)|(?<!\d)\./g, ' ').trim();
// Hersteller-Kürzel (Mirage: EY15, GC03 …) auch getrennt oder ohne führende Null findbar: „EY 15“, „ey-15“, „gc3“
let KZ_VOR = new Set();
const kuerzel = t => [...new Set(t.fm.flatMap(x => String(x.code || '').split('-')[0].match(/[A-Z]{2}\d{2}(?!\d)/g) || []))];
const kzNorm = q => q.replace(/\b([a-z]{2}) ?(\d{1,2})\b/g, (m, a, b) => KZ_VOR.has(a) ? a + b.padStart(2, '0') : m);
const suchWoerter = () => kzNorm(such($('q').value)).split(' ').filter(Boolean);

let K = null;              // Katalog
let T = [];                // Fliesen
const sel = {};
// Filter-Format: fast gleiche Maße zusammenfassen (119,7 → 120), die Tabelle zeigt weiter das genaue Maß
const nennFormat = f => String(f).replace(/\d+(,\d+)?/g, z => { const n = parseFloat(z.replace(',', '.')); const r = Math.round(n); return n >= 100 && Math.abs(n - r) <= 0.3 ? String(r) : z; });
const FAC = [['art', 'Art'], ['h', 'Hersteller'], ['s', 'Serie'], ['farbe', 'Farbe'], ['f', 'Format'], ['st', 'Stärke'],
  ['optik', 'Optik'], ['ob', 'Oberfläche'], ['r', 'Rutschhemmung']];
// Rutschhemmung: voller Herstellerwert („R10“, „R10 A“, „R10 A+B“ …), die Unterteilung ist wichtig (Wunsch Alessandro)
const R_OHNE = 'ohne Angabe';
const rKlasse = x => String(x.r || '').trim() || R_OHNE;
// Reihenfolge: R-Zahl, dann ohne Barfußklasse vor A, B, A+B, A+B+C
const rRang = v => { const m = v.match(/R\s?(\d+)\s*(.*)/); return m ? +m[1] * 100 + ({ '': 0, A: 1, B: 2, 'A+B': 3, 'A+B+C': 4 }[m[2]] ?? 5) : 99999; };
FAC.forEach(([k]) => sel[k] = new Set());
const offen = new Set();   // Filtergruppen beim Öffnen zugeklappt
let anzahl = SEITE, nrArt = 'Fliese';
let korb = [];             // [{ id, i, m2 }] oder eigene Position [{ z: { name, text, e, vk (brutto), ek, h?, quelle }, m2 }]
// Eigene Positionen (Verlegematerial, Lagerware): als Schein-Fliese, damit Warenkorb, Angebot und PDF gleich bleiben
const zT = z => ({ id: 'z:' + (z.key || z.name), h: z.h || (z.quelle === 'lager' ? 'Lager' : 'Verlegematerial'), s: '', n: z.name, nr: [], img: 0, art: 'Fliese', fm: [] });
const zFm = z => ({ f: z.f || '', e: z.e === 'm²' ? undefined : z.e || 'Stk', ganz: !!z.ganz, m2krt: z.m2krt, vk: z.vk, ek: z.ek || 0, kgm2: z.kg || 0, typ: z.typ || '', st: z.st || 0, ob: z.ob || '', eigen: true });
export function posAus(k) { if (k.z) return { t: zT(k.z), fm: zFm(k.z) }; const t = T.find(x => x.id === k.id); return { t, fm: t?.fm[k.i] }; }
const opt = { zeit: false, avis: false, frMit: true, frNetto: null, schritt: 0, treibstoff: null,
  lief: 'lieferung', lfManuell: false, lfBetrag: null, lfOrt: '', km: null,
  bez: localStorage.getItem('angBez') === 'nummer' ? 'nummer' : 'offiziell', bildblatt: localStorage.getItem('angBild') !== '0', annehmen: localStorage.getItem('angAnn') !== '0' };  // Bezeichnung + Bilderblatt je Gerät gemerkt  // Lieferung zum Kunden bis Bordsteinkante oder Abholung
// Automatische Lieferpreise (Gewicht + km) erst einschalten, wenn eigene Preise feststehen (Entscheidung 18.12.)
const AUTO_LIEFERUNG = false;
let lieferTarif = null;    // eigener Tarif (Einstellungen), sonst katalog.fracht.lieferung, sonst Platzhalter
let kmListe = {};          // gemerkte Entfernungen je PLZ
const tarif = () => lieferTarif || K?.fracht?.lieferung || fracht.LIEFER_TARIF;
const plzAus = s => (String(s || '').match(/\b\d{5}\b/) || [''])[0];
const KUNDE_LEER = { art: 'privat', firmenname: '', anrede: 'Familie', titel: '', vorname: '', nachname: '', strasse: '', plz: '', ort: '', telefon: '', email: '', betreff: '', ueberschrift: '', berater: '' };
let kunde = { ...KUNDE_LEER };
// Alte Kundendaten (bis 1.9.x) auf die NEO-Felder umstellen: name → nachname/firmenname, „PLZ Ort“ trennen, mail → email, titel → ueberschrift
function kundeUmstellen(k) {
  if (!k || 'nachname' in k || 'firmenname' in k) return { ...KUNDE_LEER, ...k };
  const n = { ...KUNDE_LEER, ...k };
  delete n.name; delete n.mail; delete n.titel;
  n.ueberschrift = k.titel || '';
  n.email = k.mail || '';
  if (k.anrede === 'Firma') { n.art = 'firma'; n.firmenname = k.name || ''; n.anrede = ''; n.nachname = ''; }
  else n.nachname = k.name || '';
  const m = String(k.ort || '').trim().match(/^(?:D-)?(\d{5})\s*(.*)$/);
  if (m) { n.plz = m[1]; n.ort = m[2]; }
  return n;
}
let bilder = null;         // Briefpapier { kopf, fuss } als dataURL

const COL = { Beige: '#cdbb9f', Grau: '#9a9892', Weiß: '#f2f0ec', Schwarz: '#2a2a2c', Braun: '#8a603e', Anthrazit: '#4b4a4a',
  Rot: '#a65a46', Grün: '#7d8a6c', Blau: '#5f7891', Gelb: '#c9a64a', Sonstige: '#8f8a84' };

// ---------- Werte je Filter ----------
function werte(t, k) {
  if (k === 'f') return t.fm.filter(x => !x.e).map(x => nennFormat(x.f));
  if (k === 'st') return t.fm.filter(x => !x.e).map(x => mm(x.st));
  if (k === 'ob') return t.fm.map(x => x.ob || 'ohne');
  if (k === 'r') return t.fm.filter(x => !x.e).map(rKlasse);
  if (k === 'art') return t.fm.map(artFm);
  return [t[k] || 'ohne'];
}
const artFm = x => x.e ? 'Zubehör (Sockel, Stufen, Mosaik)' : x.st >= 18 ? 'Terrassenplatte' : 'Fliese';
const fmOk = x => (!sel.art.size || sel.art.has(artFm(x))) && (!sel.f.size || !x.e && sel.f.has(nennFormat(x.f))) && (!sel.st.size || !x.e && sel.st.has(mm(x.st))) && (!sel.ob.size || sel.ob.has(x.ob || 'ohne'))
  && (!sel.r.size || !x.e && sel.r.has(rKlasse(x))) && preisOk(x);
function preisOk(x) {
  const lo = parseFloat(($('pmin').value || '').replace(',', '.')), hi = parseFloat(($('pmax').value || '').replace(',', '.'));
  if (x.e) return isNaN(lo) && isNaN(hi); // Preisfilter gilt für m²-Preise
  return (isNaN(lo) || x.vk >= lo) && (isNaN(hi) || x.vk <= hi);
}
// Bereich „Ausstellung“ (eigener Knopf in der Leiste): nur Fliesen mit Muster in der Ausstellung
let nurMuster = false;
const imMuster = t => t.nr.length > 0 && !vl.istRaus(t.id);
const TT = () => nurMuster ? T.filter(imMuster) : T;
function passt(t, ohne) {
  if (nurMuster && !imMuster(t)) return false;
  const w = suchWoerter();
  if (w.length && !w.every(x => t._q.includes(' ' + x))) return false;
  for (const [k] of FAC) {
    if (k === ohne || !sel[k].size) continue;
    if (!werte(t, k).some(v => sel[k].has(v))) return false;
  }
  return t.fm.some(fmOk);
}

// ---------- Darstellung ----------
function muster(t) {
  const c = COL[t.farbe] || '#8f8a84', o = t.optik;
  let bg;
  if (o === 'Holzoptik') bg = `repeating-linear-gradient(90deg,${c} 0 9px,rgba(0,0,0,.08) 9px 11px,${c} 11px 23px,rgba(255,255,255,.07) 23px 25px),${c}`;
  else if (o === 'Marmoroptik') bg = `linear-gradient(125deg,transparent 40%,rgba(120,120,120,.35) 41%,transparent 43%),linear-gradient(60deg,transparent 62%,rgba(150,140,130,.3) 63%,transparent 64.5%),radial-gradient(circle at 30% 30%,rgba(255,255,255,.25),transparent 60%),${c}`;
  else if (o === 'Terrazzo') bg = `radial-gradient(circle at 20% 30%,#8a8580 0 3px,transparent 4px),radial-gradient(circle at 70% 60%,#5c5a58 0 4px,transparent 5px),radial-gradient(circle at 45% 80%,#c4a28f 0 3px,transparent 4px) 0 0/60px 60px,${c}`;
  else bg = `radial-gradient(ellipse at 20% 80%,rgba(255,255,255,.12),transparent 50%),radial-gradient(ellipse at 80% 20%,rgba(0,0,0,.12),transparent 55%),${c}`;
  return `background:${bg}`;
}
const bild = t => t.bild && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(t.bild) ? `<img src="${esc(t.bild)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
// ---------- Fliesenbilder ----------
// Originalbilder liegen im OneDrive-Ordner App/bilder/<art>/<id>.jpg: klein = quadratisch für die Übersicht,
// hoch = stehende Platte neben den Formaten, gross = ganze Platte für Vollbild und Handy. t.img ist die Bildversion
// (hochzählen, wenn ein Bild ersetzt wird). Einmal geladen bleiben die Bilder auf dem Gerät (IndexedDB), auch offline.
const bildUrls = {};
// pfad z. B. 'klein/<id>' oder 'teil/<name>' (Formteile wie Sockel, Mosaik), v = Bildversion
const bildTag = (pfad, v, alt = '') => `<img class="fb" data-pfad="${esc(pfad)}" data-v="${esc(v)}" alt="${esc(alt)}">`;
const tBild = (t, art) => t.img ? bildTag(art + '/' + t.id, t.img, t.s + ' ' + t.n) : '';
// Verzeichnis der Bildpakete (App/bilder/index.json), mit eTag auf dem Gerät gemerkt
let bildIdx;
async function bildIndex() {
  if (bildIdx) return bildIdx;
  const alt = await db.hole('bildindex');
  try {
    const r = await od.holeAusApp('bilder/index.json', alt?.etag);
    if (r.fehlt) return (bildIdx = { pakete: {} });
    if (!r.neu) return (bildIdx = alt.daten);
    const daten = JSON.parse(await r.blob.text());
    await db.setze('bildindex', { etag: r.etag, daten });
    return (bildIdx = daten);
  } catch (e) { return alt?.daten || { pakete: {} }; }
}
const ausPaket = bildLeser({ index: bildIndex, paketUrl: od.paketUrl, ganzHolen: od.paketGanz, melde: t => console.warn(t) });
async function bildUrl(pfad, v) {
  const key = pfad + '@' + v;
  if (bildUrls[key]) return bildUrls[key];
  if (K.bildBasis) return (bildUrls[key] = K.bildBasis + pfad + '.jpg?v=' + v);
  const dk = 'bild:' + key;
  let blob = await db.hole(dk);
  if (!blob) {
    if (!(await od.konto())) return null;
    blob = await ausPaket(pfad).catch(e => (console.warn('Bild ' + pfad, e), null)) || await od.holeBild('bilder/' + pfad + '.jpg');
    if (!blob) return null;
    if (!pfad.startsWith('gross/')) await db.setze(dk, blob);  // Vollbilder nicht dauerhaft speichern (Platz)
  }
  return (bildUrls[key] = URL.createObjectURL(blob));
}
let bildBeob;
function bilderLaden(wurzel) {
  bildBeob ??= new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const im = e.target; bildBeob.unobserve(im);
    bildUrl(im.dataset.pfad, im.dataset.v).then(u => u ? (im.src = u) : im.classList.add('fehlt'), () => im.classList.add('fehlt'));
  }), { rootMargin: '400px' });
  wurzel.querySelectorAll('img[data-pfad]:not([src])').forEach(im => bildBeob.observe(im));
}
// Vollbild: ganze Fliese (id) oder ein Formteil (teil = Name, i = Index im Format)
async function bildGross(id, i) {
  const t = T.find(x => x.id === id); if (!t) return;
  const x = i != null ? t.fm[+i] : null;
  const zg = x && !x.img ? zeichnung(t.h, x.typ) : null;
  const u = zg ? zg.src : x ? await bildUrl('teil/' + x.img, 1) : await bildUrl((matchMedia('(orientation:portrait) and (max-width:700px)').matches ? 'hoch/' : 'gross/') + id, t.img);
  if (!u) return;
  let d = $('bdlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'bdlg'; document.body.append(d); d.addEventListener('click', () => d.close()); }
  const titel = t.h + ' · ' + t.s + ' ' + t.n + (x ? ' · ' + (x.typ || '') + ' ' + x.f : '');
  d.classList.toggle('teil', !!x);
  d.innerHTML = `${zu('bzu')}<img src="${u}" alt="${esc(titel)}"><p>${esc(titel)}<span>${zg ? (zg.quelle === 'hersteller' ? 'Zeichnung aus der Preisliste ' + esc(t.h) + '. Zeigt die Form, nicht Farbe und Oberfläche.' : 'Prinzipskizze: zeigt die Art des Formteils. Genaue Kantenform laut Hersteller.') : x?.img?.endsWith('sockel') ? 'Darstellung: Streifen aus dem Fliesenbild, kein eigenes Herstellerfoto.' : 'Originalbild des Herstellers. Die Farbe kann je nach Bildschirm abweichen.'}</span></p>`;
  d.showModal();
}
// Erklärung der Rutschhemmklassen (Knopf „?“ am Filter)
const R_INFO = [['R9', '6–10°', 'Wohnräume innen, Flure, Eingänge innen'], ['R10', '10–19°', 'Bad, Küche, WC, Keller, Garage'],
  ['R11', '19–27°', 'Terrasse, Balkon, Eingänge außen, Werkstatt'], ['R12', '27–35°', 'Großküchen, Lebensmittelbetriebe'], ['R13', 'über 35°', 'Schlachtbetriebe, Ölverarbeitung']];
const BF_INFO = [['A', 'ab 12°', 'Barfußgänge, Umkleiden (meist trocken)'], ['B', 'ab 18°', 'Duschen, bodengleiche Dusche, Beckenumgang'], ['C', 'ab 24°', 'Treppen ins Wasser, Durchschreitebecken']];
function rInfo() {
  let d = $('rdlg');
  if (!d) { d = document.createElement('dialog'); d.id = 'rdlg'; document.body.append(d); d.addEventListener('click', e => { if (e.target === d || e.target.closest('.zu')) d.close(); }); }
  const tab = (kopf, z) => `<table><thead><tr><th>${kopf}</th><th>Prüfwinkel</th><th>typisch für</th></tr></thead><tbody>${z.map(([a, b, c]) => `<tr><td><b>${a}</b></td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table>`;
  d.innerHTML = `${zu('rzu')}<h3>Rutschhemmung – was bedeuten die Klassen?</h3>
  <p><b>R9 bis R13</b> = Schuhbereich (DIN 51130, heute DIN EN 16165 B). Je höher die Zahl, desto rutschfester.</p>${tab('Klasse', R_INFO)}
  <p><b>A, B, C</b> = zusätzlich barfuß im Nassen geprüft (DIN 51097, heute DIN EN 16165 A). Steht nur dabei, wenn der Hersteller das prüfen ließ.</p>${tab('Barfuß', BF_INFO)}
  <p><b>Beispiel:</b> „R10 A+B“ = im Schuhbereich R10 und barfuß für A und B geeignet, also auch für die bodengleiche Dusche. „R10“ ohne Buchstaben = nur der Schuhbereich wurde geprüft.</p>
  <p><b>ohne Angabe</b> = der Hersteller nennt keinen Wert (meist poliert, lappato, seidenmatt), daher nicht für nasse oder rutschgefährdete Böden.</p>
  <p class="u">Werte laut Hersteller (Datenblätter 2026), Richtwerte. Für Gewerbe und öffentliche Bereiche gelten die Vorgaben der DGUV/ASR.</p>`;
  d.showModal();
}
const nrText = t => t.nr.map(n => (n.art === 'Terrasse' ? 'T ' : '') + 'Nr. ' + n.nr).join(' · ');

// Alle Filter direkt sichtbar: Hauptfilter, dann Preis, dann die übrigen
const FAC_HAUPT = ['h', 's', 'optik', 'farbe', 'f'];
function facets() {
  const html = ([k, l]) => {
    const cnt = {};
    for (const t of T) if (passt(t, k)) new Set(werte(t, k)).forEach(v => cnt[v] = (cnt[v] || 0) + 1);
    const alle = [...new Set(T.flatMap(t => werte(t, k)))];
    const num = k === 'f' || k === 'st';
    alle.sort((a, b) => k === 'r' ? rRang(a) - rRang(b) || a.localeCompare(b) : num ? (parseFloat(a.replace(',', '.')) - parseFloat(b.replace(',', '.')) || a.localeCompare(b)) : a.localeCompare(b, 'de'));
    const zeigen = alle.filter(v => cnt[v] || sel[k].has(v));
    const viele = zeigen.length > 40 && !sel[k].size;
    return `<details class="f" data-k="${k}" ${offen.has(k) ? 'open' : ''}><summary><svg class="i pf" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 6 6 6-6 6"/></svg>${l}${k === 'r' ? '<span class="r-info" role="button" tabindex="0" data-rinfo aria-label="Was bedeuten die Klassen?">?</span>' : ''}<span class="n${sel[k].size ? ' gew' : ''}">${sel[k].size ? esc([...sel[k]].join(', ')) : ''}</span></summary><div class="opts">${(viele ? zeigen.filter(v => cnt[v] >= 1).slice(0, 60) : zeigen).map(v => `<button class="chip ${sel[k].has(v) ? 'an' : ''}" data-k="${k}" data-v="${esc(v)}">${k === 'farbe' ? `<span class="sw" style="background:${COL[v] || '#888'}"></span>` : ''}${esc(v)} <span class="z">${cnt[v] || 0}</span></button>`).join('')}${viele ? '<span class="z" style="padding:8px">… Suche nutzen, um weiter einzugrenzen</span>' : ''}</div></details>`;
  };
  $('facets').innerHTML = FAC.filter(([k]) => FAC_HAUPT.includes(k)).map(html).join('');
  const weitere = FAC.filter(([k]) => !FAC_HAUPT.includes(k));
  $('facets2').innerHTML = weitere.map(html).join('');
  const lo = $('pmin').value, hi = $('pmax').value;
  $('pn').textContent = lo || hi ? (lo ? 'ab ' + lo + ' €' : '') + (lo && hi ? ' ' : '') + (hi ? 'bis ' + hi + ' €' : '') : '';
  $('reset').hidden = !(FAC.some(([k]) => sel[k].size) || lo || hi);
}

// günstigstes Format: m²-Ware vor Stückartikeln
const best = t => { const f = t.fm.filter(fmOk), m = f.filter(x => !x.e); return (m.length ? m : f).sort((a, b) => a.vk - b.vk)[0]; };
const marge = x => (x.vk / MWST - x.ek) / (x.vk / MWST);

// Reihenfolge der Hersteller in der Trefferliste
const H_ORDNUNG = ['Ariostea', 'Mirage', 'Gazzini', 'Keope'];
const hRang = h => { const i = H_ORDNUNG.indexOf(h); return i < 0 ? 99 : i; };

// Hersteller-Logos (icons/hersteller/<name>.png, alle im gleichen Feld) und Ansprechpartner (kontakte.json im OneDrive-Ordner App)
const LOGOS = { Ariostea: 'ariostea', Gazzini: 'gazzini', Keope: 'keope', Mirage: 'mirage' };
const logo = h => LOGOS[h] ? `<span class="hlogo ${LOGOS[h]}"><img src="icons/hersteller/${LOGOS[h]}.png" alt="${esc(h)}"></span>` : `<span class="hlogo leer"><b>${esc(h)}</b></span>`;
let kontakte = {};
const telLink = t => t ? `<a href="tel:${esc(t.replace(/[^+\d]/g, ''))}">${esc(t)}</a>` : '';
const person = p => `<li>${p.rolle ? `<span class="rolle">${esc(p.rolle)}</span>` : ''}<b>${esc(p.name)}</b>${p.tel ? `<span><i>Tel.</i>${telLink(p.tel)}</span>` : ''}${p.mobil ? `<span><i>Mobil</i>${telLink(p.mobil)}</span>` : ''}${p.mail ? `<span><i>Mail</i><a href="mailto:${esc(p.mail)}">${esc(p.mail)}</a></span>` : ''}${p.offen ? `<span class="offen">${esc(p.offen)}</span>` : ''}</li>`;
function kontaktBlock(h) {
  const k = kontakte[h] || {};
  // Werk und Vertreter als eigene Zeilen der Karte: Vertreter stehen so bei allen Herstellern unten auf gleicher Höhe
  const teil = (cls, titel, l) => `<div class="kontakte ${cls}">${l?.length ? `<p class="kt-titel">${titel}</p><ul>${l.map(person).join('')}</ul>` : ''}</div>`;
  return teil('kt-werk', 'Ansprechpartner im Werk', k.werk) + teil('kt-vertreter', 'Vertreter', k.vertreter);
}
async function kontakteLaden() {
  const r = await od.holeAusApp('kontakte.json', (await db.hole('kontakteEtag')) || '');
  if (r.neu) { kontakte = JSON.parse(await r.blob.text()).hersteller || {}; await db.setze('kontakte', kontakte); await db.setze('kontakteEtag', r.etag); if (K) zeigen(); }
}

// Startseite ohne Filter: Hersteller → Serien → Fliesen
let alleZeigen = false;
const nurSel = (...k) => FAC.every(([x]) => k.includes(x) || !sel[x].size);
const ohnePreis = () => !$('pmin').value && !$('pmax').value;
// "ab"-Preis: nur m²-Ware vergleichen; Serien nur mit Stückartikeln zeigen den Stückpreis
const abPreis = ts => { const b = ts.map(best).filter(Boolean), m = b.filter(x => !x.e), l = (m.length ? m : b).sort((x, y) => x.vk - y.vk)[0];
  return l ? `<span class="nw">ab ${eur(l.vk)}/${l.e || 'm²'}</span>` : ''; };
function uebersicht() {
  const q = $('q').value.trim();
  if (q || !ohnePreis() || alleZeigen) return false;
  if (nurSel() ) {
    const hs = [...new Set(TT().map(t => t.h))].sort((a, b) => hRang(a) - hRang(b) || a.localeCompare(b));
    $('inhalt').innerHTML = `${nurMuster ? ausKopf() : '<h1>Hersteller</h1>'}<div class="kacheln hkacheln">${hs.map(h => { const ts = TT().filter(t => t.h === h);
      return `<div class="hkarte"><button class="kachel" data-h="${esc(h)}">${logo(h)}<b>${esc(h)}</b><span>${kurz(new Set(ts.map(t => t.s)).size)} Serien · ${kurz(ts.length)} Fliesen</span><span>${abPreis(ts)}</span></button>${kontaktBlock(h)}</div>`; }).join('')}</div>
      <p class="m" style="margin-top:18px"><button class="knopf" id="alle">Alle Fliesen anzeigen</button></p>`;
    return true;
  }
  if (nurSel('h') && sel.h.size === 1) {
    const h = [...sel.h][0], ts = TT().filter(t => t.h === h);
    const ser = [...new Set(ts.map(t => t.s))].sort((a, b) => a.localeCompare(b, 'de'));
    $('inhalt').innerHTML = `<p class="pfad"><button id="z-start">‹ Alle Hersteller</button></p><h1>${esc(h)}</h1><div class="kacheln">${ser.map(s => { const x = ts.filter(t => t.s === s);
      return `<button class="kachel" data-s="${esc(s)}"><span class="punkte">${x.slice(0, 8).map(t => `<span class="punkt" style="${muster(t)}"></span>`).join('')}</span><b>${esc(s)}</b><span>${kurz(x.length)} ${x.length === 1 ? 'Farbe' : 'Farben'} · ${abPreis(x)}</span></button>`; }).join('')}</div>`;
    return true;
  }
  return false;
}

// Serie gewählt: nächster Schritt ist die Farbe. Varianten (Matt/Reeded, 2 cm, Esagono …) unter der Farbe sammeln.
const AUSF = /^(matt|matte|glossy|lucido|reeded|rettificato|rett\.?|sfuso|lappato|lapp\.?|naturale|nat\.?|levigato|strutturato|soft|satin|grip|r\d+|esagono|hex|chevron|cross|block|dekor|decoro|\d.*|cm|mm)$/i;
function farbGruppen(ts) {
  const g = new Map();
  for (const t of ts) {
    const w = t.n.split(' '); let i = w.findIndex(x => AUSF.test(x)); if (i < 0) i = w.length;
    const farbe = w.slice(0, i).join(' ') || t.s, ausf = w.slice(i).filter(x => !/^rett/i.test(x)).join(' ');
    if (!g.has(farbe)) g.set(farbe, []);
    g.get(farbe).push({ t, ausf: ausf.replace(/(\d)x(\d)/g, '$1×$2').replace(/\bCm\b/g, 'cm') });
  }
  for (const v of g.values()) v.sort((a, b) => !a.ausf - !b.ausf ? !b.ausf - !a.ausf : 0);
  return [...g];
}
function serieSeite() {
  if (!(nurSel('h', 's') && sel.h.size === 1 && sel.s.size === 1 && !$('q').value.trim() && ohnePreis())) return false;
  const h = [...sel.h][0], s = [...sel.s][0], ts = T.filter(t => passt(t));
  if (!ts.length) return false;
  const zub = ts.filter(t => t.fm.filter(fmOk).every(x => x.e)), fl = ts.filter(t => !zub.includes(t));
  const gr = farbGruppen(fl);
  const fmt = [...new Set(fl.flatMap(t => t.fm.filter(fmOk).filter(x => !x.e).map(x => x.f)))];
  const zeile = ({ t, ausf }, allein) => { const b = best(t), n = t.fm.filter(fmOk).filter(x => !x.e).length, innen = t.fm.filter(x => !x.e && x.st < 18), aussen = t.fm.filter(x => !x.e && x.st >= 18);
    return `<button class="fw${allein ? ' allein' : ''}" data-id="${esc(t.id)}"><span class="fw-l"><b>${esc(ausf || ([...new Set((innen.length ? innen : t.fm).map(x => x.ob))].join(', ') || 'Standard').replace(/^./, c => c.toUpperCase()))}</b><span>${n === 1 ? esc(b.f + ' cm') : n + ' Formate'}${aussen.length && innen.length ? ` · <span class="aussen">auch für außen ${esc([...new Set(aussen.map(x => x.st / 10))].sort((p, q) => p - q).join(' und '))} cm</span>` : ''}${(z => z.length ? ` · <span class="nrb">${esc(nrText({ nr: z }))}</span>` : '')(t.nr.filter(z => t.fm.some(x => fmOk(x) && nrPasst(t, z, x))))}${vlMarke(t)}</span></span><span class="fw-p"><b>${n > 1 ? 'ab ' : ''}${eur(b.vk)}</b><span class="ek">EK ${eur(b.ek)}</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m9 6 6 6-6 6"/></svg></button>`; };
  $('inhalt').innerHTML = `<ol class="schritte">
    <li class="ok"><button id="z-start"><i>✓</i><span><small>Hersteller</small>${esc(h)}</span></button></li>
    <li class="ok"><button id="z-serien"><i>✓</i><span><small>Serie</small>${esc(s)}</span></button></li>
    <li class="jetzt"><span><i>3</i><span><small>Jetzt</small>Farbe wählen</span></span></li>
    <li class="spaeter"><span><i>4</i><span><small>Danach</small>Format &amp; Menge</span></span></li></ol>
  <h1 class="s-titel">${esc(s)}</h1>
  <p class="s-info">${esc(h)} · ${esc(fl[0]?.optik || ts[0].optik)} · ${gr.length} ${gr.length === 1 ? 'Farbe' : 'Farben'} · ${fmt.length} Formate (${esc(fmt.slice(0, 4).join(', '))}${fmt.length > 4 ? ' …' : ''}) · ${abPreis(fl.length ? fl : ts)}</p>
  <h2 class="s-frage">Welche Farbe? <span>Tippen öffnet Formate und Preise</span></h2>
  <div class="farben">${gr.map(([farbe, v]) => `${(() => { const mb = v.find(x => x.t.img)?.t; return `<div class="fk2${mb ? ' mit-bild' : ''}"><div class="fk2-kopf" data-id="${esc(v[0].t.id)}" role="button" tabindex="0" title="${esc(farbe)} öffnen">${mb ? `<span class="fk2-bild">${tBild(mb, 'klein')}</span>` : `<span class="fk2-muster" style="${muster(v[0].t)}"></span>`}<b>${esc(farbe)}</b></div>`; })()}${v.map(x => zeile(x, v.length === 1)).join('')}</div>`).join('')}</div>
  ${zub.length ? `<h2 class="s-frage zub">Zubehör der Serie <span>Sockel, Stufen, Mosaike, Dekore</span></h2><div class="karten">${zub.map(karte).join('')}</div>` : ''}
  <p class="beispiel">Preisstand: ${esc(K.quellen?.[h] || '')}. Preise brutto je m².</p>`;
  bilderLaden($('inhalt'));
  return true;
}

function liste() {
  if (verleihAnsicht) return verleihSeite();
  if (sonder) { $('inhalt').innerHTML = `<p class="pfad"><button id="sonder-weg">‹ Zurück zum Katalog</button></p><h1>${esc(sonder.titel)}</h1>${sonder.kopf || ''}<div class="karten">${sonder.ts.map(karte).join('')}</div>`; bilderLaden($('inhalt')); return; }
  if (uebersicht() || serieSeite()) return;
  const r = T.filter(t => passt(t));
  const s = $('sort')?.value || 'name';
  r.sort((a, b) => hRang(a.h) - hRang(b.h) || a.h.localeCompare(b.h) || innen(a, b));
  function innen(a, b) { return s === 'vk' ? best(a).vk - best(b).vk : s === 'vkd' ? best(b).vk - best(a).vk : s === 'marge' ? marge(best(b)) - marge(best(a))
    : s === 'hst' ? a.h.localeCompare(b.h) || a.s.localeCompare(b.s) || a.n.localeCompare(b.n) : (a.s + a.n).localeCompare(b.s + b.n, 'de'); }
  const ak = FAC.flatMap(([k]) => [...sel[k]].map(v => `<button class="chip" data-k="${k}" data-v="${esc(v)}">${esc(v)} ✕</button>`));
  const hs = [...sel.h], q = $('q').value.trim();
  const titel = hs.length === 1 ? hs[0] : q ? 'Suche: ' + q : sel.art.size === 1 ? (sel.art.has('Fliese') ? 'Fliesen' : 'Terrassenplatten') : 'Alle Fliesen';
  const pfad = sel.h.size === 1 && sel.s.size ? `<p class="pfad"><button id="z-start">‹ Alle Hersteller</button><button id="z-serien">‹ Serien von ${esc([...sel.h][0])}</button></p>` : alleZeigen && nurSel() && !q ? '<p class="pfad"><button id="z-start">‹ Hersteller</button></p>' : '';
  $('inhalt').innerHTML = `${pfad}<h1>${esc(sel.h.size === 1 && sel.s.size === 1 && !q ? [...sel.s][0] : titel)}</h1><div class="aktiv-f">${ak.join('')}</div>
  <div class="leiste"><span>${r.length === 1 ? '1 Fliese' : kurz(r.length) + ' Fliesen'}</span><span style="flex:1"></span><label>Sortieren <select id="sort">${[['name', 'Name'], ['vk', 'VK aufsteigend'], ['vkd', 'VK absteigend'], ['marge', 'Marge']].map(([v, l]) => `<option value="${v}" ${v === s ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  ${gruppen(r.slice(0, anzahl), r)}
  ${r.length > anzahl ? `<div class="mehr"><button class="knopf" id="mehr">Weitere ${kurz(Math.min(SEITE, r.length - anzahl))} anzeigen</button></div>` : ''}
  ${weitere(r.length)}
  ${r.length ? '' : '<p class="leer">Keine Fliese passt zu Suche und Filtern. <button class="knopf" id="reset2">Filter zurücksetzen</button></p>'}
  <p class="beispiel">Preisstand: ${esc(Object.entries(K.quellen || {}).map(([h, q]) => h + ' ' + q).join(' · '))}. Katalog vom ${esc(new Date(K.stand).toLocaleDateString('de-DE'))}.</p>`;
  bilderLaden($('inhalt'));
}

// Suche läuft innerhalb der gewählten Filter: Treffer ohne Filter anbieten
function weitere(n) {
  if (!suchWoerter().length || nurSel() && ohnePreis()) return '';
  const alle = T.filter(t => suchWoerter().every(x => t._q.includes(' ' + x))).length;
  return alle > n ? `<p class="leer">${n ? 'Weitere' : ''} ${kurz(alle - n)} ${alle - n === 1 ? 'Treffer' : 'Treffer'} ohne die gewählten Filter. <button class="knopf" id="ohnef">Überall suchen</button></p>` : '';
}

// Treffer je Hersteller mit Überschrift
function gruppen(sicht, alle) {
  const n = {}; for (const t of alle) n[t.h] = (n[t.h] || 0) + 1;
  const out = []; let h = null, buf = [];
  const zu = () => { if (h) out.push(`<h2 class="h-gruppe">${esc(h)} <span>${kurz(n[h])}</span></h2><div class="karten">${buf.join('')}</div>`); };
  for (const t of sicht) { if (t.h !== h) { zu(); h = t.h; buf = []; } buf.push(karte(t)); }
  zu();
  return out.join('');
}

// Ausstellungs-Nummer gilt für eine Ausführung (Stärke + Oberfläche, beim QR-Etikett gewählt).
// Ohne gewählte Ausführung: Fliesen-Nummer = Innenfliese, Terrassen-Nummer = 2/3-cm-Platte.
const ausfPasst = (n, x) => x.st === n.st && (!n.ob || x.ob === n.ob);
const nrPasst = (t, n, x) => !x.e && (n.st && t.fm.some(y => !y.e && ausfPasst(n, y)) ? ausfPasst(n, x) : (n.art === 'Terrasse') === (x.st >= 18));
const ausfText = n => n.st ? mm(n.st) + (n.ob ? ' ' + n.ob : '') : '';
function karte(t) {
  const b = best(t), f = t.fm.filter(fmOk).filter(x => !x.e || b.e), n = f.length, nrs = t.nr.filter(z => f.some(x => nrPasst(t, z, x)));
  return `<button class="karte${t.img ? ' mit-bild' : ''}" data-id="${esc(t.id)}">${t.img ? `<span class="k-bild">${tBild(t, 'klein')}</span>` : ''}<span class="k-text"><span class="k-kopf"><span class="punkt" style="${muster(t)}" title="${esc(t.farbe)}"></span><span class="fm">${esc(n > 1 ? n + ' Formate' : (b.typ ? b.typ + ' ' : '') + b.f + ' cm')}</span>${nrs.length ? `<span class="nrb">${esc(nrText({ nr: nrs }))}</span>` : ''}${vlMarke(t)}</span><b>${esc(t.s)} ${esc(t.n)}</b><span class="m">${esc(t.h)} · ${esc([...new Set(f.map(x => x.ob))].slice(0, 2).join(', '))}</span><span class="k-preis"><span class="vk">${n > 1 ? 'ab ' : ''}${eur(b.vk)}${b.e ? '/' + b.e : ''}<span class="netto">${eur(b.vk / MWST)} netto</span></span><span class="ek">EK ${eur(b.ek)}</span></span></span></button>`;
}

let sonder = null;          // eigene Trefferliste (Fotosuche): { titel, kopf, ts }
function sonderListe(x) { sonder = x; $('dlg').open && $('dlg').close(); verleihAnsicht = false; liste(); scrollTo(0, 0); }
function zeigen() { sonder = null; anzahl = SEITE; facets(); liste(); musterZaehlen(); zuletztZeigen(); vlZeile(); }

// Menge auf volle Kartons (bzw. Platten) aufrunden
const aufKarton = (fm, m2) => fm.e === 'Stk' || fm.ganz ? Math.max(1, Math.ceil(m2 - 1e-6)) : fm.e ? Math.round(m2 * 100) / 100 : fm.m2krt ? Math.round(Math.ceil(m2 / fm.m2krt - 1e-6) * fm.m2krt * 100) / 100 : Math.round(m2 * 100) / 100;
const kartons = (fm, m2) => fm.m2krt ? Math.round(m2 / fm.m2krt) : null;
const einheit = fm => fm.platte ? 'Platte' : 'Karton';

// Terrassenplatten: erst 2- und 3-cm-Platten, darunter die gleiche Farbe als Innenfliese
function reihen(t) {
  const z = t.fm.map((x, j) => [x, j, '']).filter(([x]) => x.e);
  if (z.length) z[0][2] = 'Zubehör: Sockel, Stufen, Mosaike und Dekore (Preis je Stück bzw. Meter)';
  return [...flaechen(t), ...z];
}
function flaechen(t) {
  const r = t.fm.map((x, j) => [x, j, '']).filter(([x]) => !x.e);
  const terr = t.art === 'Terrasse' || t.nr.some(n => n.art === 'Terrasse');
  const aussen = r.filter(([x]) => x.st >= 18), innen = r.filter(([x]) => x.st < 18);
  if (!aussen.length || !innen.length) return r;
  const cm = [...new Set(aussen.map(([x]) => x.st / 10))].sort((a, b) => a - b).join(' und ');
  if (!terr) { aussen[0][2] = 'Auch für außen: Terrassenplatten ' + cm + ' cm'; return [...innen, ...aussen]; }
  aussen[0][2] = 'Terrassenplatten (' + [...new Set(aussen.map(([x]) => x.st / 10))].sort((a, b) => a - b).join(' und ') + ' cm)';
  innen[0][2] = 'Auch als Innenfliese (' + [...new Set(innen.map(([x]) => mm(x.st)))].join(', ') + ')';
  return [...aussen, ...innen];
}
// ---------- Detail ----------
const zu = id => `<button class="zu" id="${id}" aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
// Zuletzt angesehen: die letzten 5 Fliesen (je Gerät)
let zuletzt = JSON.parse(localStorage.getItem('zuletzt') || '[]');
function zuletztZeigen() {
  const ts = zuletzt.map(id => T.find(t => t.id === id)).filter(Boolean);
  $('zuletzt').innerHTML = ts.length ? `<div class="side-kopf">Zuletzt angesehen</div>${ts.map(t => `<button class="zl" data-id="${esc(t.id)}"><span class="zl-b" style="${t.img ? '' : muster(t)}">${tBild(t, 'klein')}</span><span class="zl-t"><b>${esc(t.s)} ${esc(t.n)}</b><span>${esc(t.h)}${t.nr.length ? ' · ' + esc(nrText(t)) : ''}</span></span></button>`).join('')}` : '';
  bilderLaden($('zuletzt'));
}
// Kopf des Bereichs Ausstellung: Zahl der Muster und verliehene Muster
function ausKopf() {
  const n = T.filter(imMuster).length, o = vl.offen().length, u = vl.ueberfaellig().length;
  return `<h1>Ausstellung</h1><div class="aus-kopf"><div class="aus-z"><b>${n.toLocaleString('de-DE')}</b><span>Fliesen mit Muster in der Ausstellung</span></div><button class="aus-z aus-vl${u ? ' ue' : ''}" id="vl-zeile2"><b>${o}</b><span>${o === 1 ? 'Muster' : 'Muster'} verliehen${u ? ` · <em>${u} überfällig</em>` : ''}</span></button></div><h2 class="aus-h">Hersteller</h2>`;
}
// ---------- Ausstellungs-Inventur: starten, durch die Ausstellung gehen (QR-Etikett = bestätigt), offene rausnehmen ----------
// Starten/Beenden nur in den Einstellungen und nur für Alessandro (Besitzer des App-Ordners), damit niemand aus Versehen drückt (Wunsch 20.12.)
const invNeu = () => { if (sonder?.titel?.startsWith('Inventur')) invListe(true); else if (K && !sonder) liste(); };  // Ansicht hinter dem Fenster auffrischen
const invOffen = () => T.filter(t => imMuster(t) && !vl.istBestaetigt(t.id));
const invOk = () => T.filter(t => t.nr.length && vl.istBestaetigt(t.id)).length;
function invEinst() {
  if (!od.istBesitzer()) return '';
  const i = vl.inv();
  if (!i) return `<h3>Ausstellungs-Inventur</h3><p>Vor dem Auszeichnen starten: alle Muster gelten dann als „ungeprüft“, bis ihr QR-Etikett gedruckt wird.</p><div class="d-fuss"><button class="knopf" id="inv-start">Inventur starten …</button></div><div id="inv-frage"></div>`;
  const ok = invOk(), off = invOffen().length;
  return `<h3>Ausstellungs-Inventur</h3><p>Läuft seit ${esc(vl.datum(i.start))}: <b>${ok}</b> von ${ok + off} bestätigt, <b>${off}</b> offen.</p><div class="d-fuss"><button class="knopf an" id="inv-liste">Offene anzeigen</button><button class="knopf leise" id="inv-abbr">Inventur abbrechen</button></div>`;
}
const invFrage = () => `<div class="inv-frage"><b>Inventur neu starten?</b><p>Alle ${T.filter(imMuster).length} Muster gelten dann als „ungeprüft“. Geh durch die Ausstellung, such jede Fliese und drück „QR-Etikett“ (oder „Hängt da“): dann ist sie bestätigt. Am Ende zeigt die App, was nicht bestätigt wurde. Nummern und Verleih bleiben unverändert.</p><div class="kn"><button class="knopf an" id="inv-ja">Inventur starten</button><button class="knopf" id="inv-nein">Abbrechen</button></div></div>`;
function invListe(still) {
  const i = vl.inv(); if (!i) { zeigen(); return; }
  const ts = invOffen(), ok = invOk();
  (still ? x => { sonder = x; liste(); } : sonderListe)({ titel: 'Inventur: noch nicht bestätigt', ts, kopf: `<p class="m inv-info">Inventur seit ${esc(vl.datum(i.start))}${i.von ? ' (' + esc(i.von) + ')' : ''}: <b>${ok}</b> bestätigt, <b>${ts.length}</b> offen. Diese Fliesen stehen laut System noch in der Ausstellung, für sie wurde aber noch kein QR-Etikett gedruckt.</p><div class="kn inv-kn">${!od.istBesitzer() ? '' : (ts.length ? `<button class="knopf an" id="inv-raus">Alle ${ts.length} offenen rausnehmen und Inventur beenden</button>` : '<button class="knopf an" id="inv-ende">Inventur beenden</button>') + '<button class="knopf leise" id="inv-abbr">Inventur abbrechen (nichts rausnehmen)</button>'}</div>` });
}
async function invAktion(fn, text) {
  try { await fn(); toast(text); } catch (e) { toast(e.message); return false; }
  return true;
}
// Schalter in der Filterspalte und Knopf „Ausstellung“ in der Leiste zeigen denselben Zustand
function musterZaehlen() { $('mu-n').textContent = T.filter(imMuster).length.toLocaleString('de-DE'); $('mu').checked = nurMuster; $('mu-zeile').classList.toggle('an', nurMuster); if (!$('fdlg').open) navAktiv(nurMuster ? 'nav-aus' : 'nav-kat'); }
// ---------- Musterverleih ----------
let vlGezeigt = false;
function vlHinweis() { const u = vl.ueberfaellig().length; if (u && !vlGezeigt) { vlGezeigt = true; toast(`${u} verliehene${u === 1 ? 's Muster ist' : ' Muster sind'} überfällig`); } }
let verleihAnsicht = false;
const vlMarke = t => { const e = vl.fuer(t.id); return e ? ` <span class="nrb weg${vl.tageUeber(e) > 0 ? ' ue' : ''}">verliehen</span>` : ''; };
const tageText = n => n + ' Tag' + (n === 1 ? '' : 'e');
function vlKurz(t) {
  const r = t.nr.length && vl.rausInfo(t.id);
  if (r) return `<div class="vl-kurz raus"><div class="vl-zeile1"><span class="vl-p"></span><span class="vl-s">Nicht mehr in der Ausstellung seit ${esc(vl.datum(r.datum))}${r.von ? ' (' + esc(r.von) + ')' : ''}${r.grund ? ': ' + esc(r.grund) : ''}</span><button class="vl-mehr-b" id="d-wieder">Wieder aufnehmen</button></div></div>`;
  const e = vl.fuer(t.id); if (!e) return '';
  const ue = vl.tageUeber(e);
  return `<details class="vl-kurz${ue > 0 ? ' ue' : ''}"><summary><span class="vl-p"></span><span class="vl-s">Muster verliehen${e.kunde ? ` an <b>${esc(e.kunde)}</b>` : ''} bis ${esc(vl.datum(e.bis))}${ue > 0 ? ` · <b class="ue">${tageText(ue)} überfällig</b>` : ''}</span><span class="vl-mehr">Details</span></summary>
  <div class="vl-inhalt"><div class="g">${e.tel ? `<span>Telefon</span><a href="tel:${esc(e.tel.replace(/[^+\d]/g, ''))}">${esc(e.tel)}</a>` : ''}${e.mail ? `<span>Mail</span><a href="mailto:${esc(e.mail)}">${esc(e.mail)}</a>` : ''}<span>Ausgeliehen</span><span class="w">${esc(vl.datum(e.von))}${e.berater ? ' von ' + esc(e.berater) : ''}</span><span>Zurück bis</span><span class="w">${esc(vl.datum(e.bis))}</span></div>
  <div class="kn"><button class="p" data-vl="zurueck" data-vlid="${esc(e.id)}">Zurückgegeben</button>${e.mail ? `<a class="kn-a" href="${esc(vl.kundenMail(e))}">Erinnerung per Mail</a>` : ''}${e.tel ? `<a class="kn-a" href="tel:${esc(e.tel.replace(/[^+\d]/g, ''))}">Anrufen</a>` : ''}<button data-vl="verl" data-vlid="${esc(e.id)}">1 Woche verlängern</button></div></div></details>`;
}
function vlForm(t) {
  const bis = vl.plusTage(new Date().toISOString().slice(0, 10), 7);
  return `<form class="vl-form" id="vl-form"><b>Muster Nr. ${esc(t.nr[0].nr)} verleihen</b><div class="formular"><label class="fk breit"><span>Kunde</span><input name="kunde" required placeholder="z. B. Familie Müller, Landau" value="${esc([angebot.kundeName(kunde), kunde.ort].filter(Boolean).join(', '))}"></label><label class="fk"><span>Telefon</span><input name="tel" type="tel" value="${esc(kunde.telefon || '')}"></label><label class="fk"><span>E-Mail</span><input name="mail" type="email" value="${esc(kunde.email || '')}"></label><label class="fk"><span>Zurück bis</span><input name="bis" type="date" value="${bis}" required></label><label class="fk"><span>Berater</span><input name="berater" value="${esc(kunde.berater || '')}"></label></div><div class="kn"><button class="knopf an">Verleihen</button><button type="button" class="knopf" id="vl-ab">Abbrechen</button></div><p class="m" id="vl-msg"></p></form>`;
}
function vlZeile() {
  const o = vl.offen().length, u = vl.ueberfaellig().length, b = $('vl-zeile');
  b.hidden = !o; b.classList.toggle('ue', !!u);
  b.innerHTML = `Verliehen: <b>${o} Muster</b>${u ? `<span class="ue">${u} überfällig</span>` : '<span class="pf">›</span>'}`;
}
function verleihSeite() {
  const l = [...vl.offen()].sort((a, b) => a.bis.localeCompare(b.bis));
  $('inhalt').innerHTML = `<p class="pfad"><button id="vl-weg">‹ Zurück zum Katalog</button></p><h1>Verliehene Muster</h1>
  ${l.length ? `<div class="vl-liste">${l.map(e => { const t = T.find(x => x.id === e.fid), ue = vl.tageUeber(e);
    return `<button class="vl-row${ue > 0 ? ' ue' : ''}" data-id="${esc(e.fid)}"><span class="zl-b" style="${t && !t.img ? muster(t) : ''}">${t ? tBild(t, 'klein') : ''}</span><span class="vl-r1"><b>Nr. ${esc(e.nr)} · ${esc(e.fliese)}</b><span>${e.kunde ? esc(e.kunde) : '<i>Kunde nur online sichtbar</i>'}${e.tel ? ' · ' + esc(e.tel) : ''}${e.berater ? ' · Berater ' + esc(e.berater) : ''}</span></span><span class="vl-r2"><b>${ue > 0 ? tageText(ue) + ' überfällig' : 'bis ' + esc(vl.datum(e.bis))}</b><span>seit ${esc(vl.datum(e.von))}</span></span></button>`; }).join('')}</div>` : '<p class="leer">Zurzeit ist kein Muster verliehen.</p>'}`;
  bilderLaden($('inhalt'));
}
async function vlAktion(fn, id) {
  try { await fn(); toast('Gespeichert'); } catch (e) { toast(e.message); return; }
  vlZeile(); if ($('dlg').open) detail(id); if (K) liste();
}

function detail(id) {
  const t = T.find(x => x.id === id);
  if (!t) return;
  zuletzt = [id, ...zuletzt.filter(x => x !== id)].slice(0, 5); localStorage.setItem('zuletzt', JSON.stringify(zuletzt)); zuletztZeigen();
  if ($('dlg').dataset.id !== id || !$('dlg').open) { const g = JSON.parse(localStorage.getItem('gesehen') || '{}'); g[id] = (g[id] || 0) + 1; localStorage.setItem('gesehen', JSON.stringify(g)); }  // für die Auswertung, nur dieses Gerät
  const ab = t.fm.some(x => x.ab === 'Vetschau') ? `ab Vetschau, frei ab ${(K.fracht.vetschau.frei_ab / 1000).toLocaleString('de-DE')} t` : `ab Sassuolo ca. ${eur(fracht.kgJeM2(t.fm.find(x => !x.e) || t.fm[0]) / 1000 * (K.fracht.rieder.tonne + K.fracht.rieder.treibstoff))}/${t.fm.some(x => !x.e) ? 'm²' : t.fm[0].e}`;
  $('dlg').innerHTML = `<div class="d-wrap">${zu('dzu')}${korbKnopf()}<div class="d-grid"><div class="d-body"><div class="d-titel"><h2><span class="punkt gross" style="${muster(t)}" title="${esc(t.farbe)}"></span>${esc(t.s)} ${esc(t.n)}</h2>${zusatz.detailKopf(t)}</div><p class="m">${esc(t.h)}${t._kz?.length ? ' ' + esc(t._kz.join(', ')) : ''} · ${t.art === 'Terrasse' ? 'Terrassenplatte' : 'Fliese'}${t.nr.length ? ' · Ausstellung ' + t.nr.map(n => '<b>' + esc(n.nr) + '</b>' + (ausfText(n) ? ' (' + esc(ausfText(n)) + ')' : '')).join(', ') : ''}</p>${vlKurz(t)}
  ${t.img ? `<button class="d-banner" data-gross="${esc(t.id)}" aria-label="Bild groß anzeigen">${tBild(t, 'gross')}</button>` : ''}
  <div class="d-formate"><div class="d-tabelle"><div class="eig"><div><span>Farbe</span>${esc(t.farbe)}</div><div><span>Optik</span>${esc(t.optik)}</div><div><span>Formate</span>${t.fm.length}</div><div><span>Fracht</span>${esc(ab)}</div></div>
  <table><thead><tr><th>Format cm</th><th class="r">Stärke</th><th>Oberfläche</th><th class="r">VK</th><th class="r ekc">EK netto</th><th class="r ekc">Marge</th><th class="r">Menge</th></tr></thead><tbody>${reihen(t).map(([x, j, kopf]) => `${kopf ? `<tr class="gr"><td colspan="7">${esc(kopf)}</td></tr>` : ''}<tr><td data-l="Format"${x.img || zeichnung(t.h, x.typ) ? ' class="mit-teil"' : ''}>${x.img ? `<button class="t-bild" data-gross="${esc(t.id)}" data-i="${j}" aria-label="Bild ${esc(x.typ || '')} groß">${bildTag('teil/' + x.img, 1, x.typ || '')}</button>` : zeichnung(t.h, x.typ) ? `<button class="t-bild t-zeich" data-gross="${esc(t.id)}" data-i="${j}" aria-label="Zeichnung ${esc(x.typ || '')} groß"><img class="fb" src="${zeichnung(t.h, x.typ).src}" alt="${esc(x.typ || '')}" loading="lazy"></button>` : ''}${x.typ ? `<b>${esc(x.typ)}</b> ` : ''}${esc(x.f)}${x.code ? `<span class="ekr">${esc(x.code)}</span>` : ''}</td><td data-l="Stärke" class="r">${mm(x.st)}</td><td data-l="Oberfläche">${esc(x.ob)}${x.r ? ' · ' + esc(x.r) : ''}</td><td data-l="VK/${ein(x)}" class="r"><b>${eur(x.vk)}</b><span class="netto">je ${ein(x)} · ${eur(x.vk / MWST)} netto</span></td><td data-l="EK netto/${ein(x)}" class="r ekc" title="${esc(x.regel || '')}">${eur(x.ek)}${x.ek_pal ? `<span class="ekr">Pal. ${eur(x.ek_pal)}</span>` : ''}</td><td data-l="Marge" class="r ekc marge">${Math.round(marge(x) * 100)} %</td><td data-l="Menge" class="r"><span class="mk"><input class="mq" data-i="${j}" inputmode="decimal" placeholder="${ein(x)}" aria-label="Menge in ${ein(x)}"><button class="inkorb ${korb.some(k => k.id === t.id && k.i === j) ? 'drin' : ''}" data-i="${j}">In den Warenkorb</button></span></td></tr>`).join('')}</tbody></table></div>${t.img ? `<figure class="d-bild"><button data-gross="${esc(t.id)}" aria-label="Bild groß anzeigen">${tBild(t, 'hoch')}</button><figcaption>Originalbild ${esc(t.h)} · antippen für Vollbild</figcaption></figure>` : ''}</div>
  ${zusatz.detailAbschnitte(t)}<p class="netto ek" style="margin:8px 0 0">EK = Kommission unter 1 Palette nach Konditionen 2026 (Regel beim Überfahren). ${t.fm.some(fracht.geschaetzt) ? 'Gewicht teils geschätzt.' : ''}</p>
  <div class="d-fuss">${t.pdf ? `<a class="knopf" href="${esc(t.pdf)}" target="_blank" rel="noopener">Katalog (PDF)</a>` : ''}<button class="knopf" id="d-raum">Im Raum ansehen</button><button class="knopf" id="d-muster">Muster anfordern</button><button class="knopf" id="d-qr">QR-Etikett</button>${vl.inv() && imMuster(t) ? (vl.istBestaetigt(t.id) ? '<span class="inv-ok">✓ Inventur bestätigt</span>' : '<button class="knopf" id="d-inv">Hängt da</button>') : ''}<button class="knopf" id="d-kb">Kundenblatt</button>${imMuster(t) && !vl.fuer(t.id) ? '<button class="knopf" id="d-vl">Muster verleihen</button>' : ''}${imMuster(t) && !vl.fuer(t.id) ? '<button class="knopf leise" id="d-raus">Aus der Ausstellung nehmen</button>' : ''}<button class="knopf" id="d-fr">Zum Warenkorb</button></div><p class="m" id="d-qrmsg"></p><div id="d-vlform"></div></div></div></div>`;
  $('dlg').dataset.id = id;
  $('dlg').classList.toggle('mit-bild', !!t.img);
  if (!$('dlg').open) $('dlg').showModal();
  bilderLaden($('dlg')); zusatz.nachDetail();
}

// ---------- Warenkorb und Angebot ----------
const STEPS = ['Warenkorb', 'Kunde', 'Angebot'];
function rechnen() {
  const pos = korb.map(k => { const { t, fm } = posAus(k); if (!t || !fm) return null; const vk = k.vkb != null ? k.vkb : k.vkn != null ? Math.round(k.vkn * MWST * 100) / 100 : fm.vk; return { ...k, t, fm, vk, vkn: k.vkb == null && k.vkn != null ? k.vkn : vk / MWST, frei: k.vkb != null || k.vkn != null, kg: k.m2 * fracht.kgJeM2(fm), sum: Math.round(k.m2 * vk * 100) / 100 }; }).filter(Boolean);
  const fr = fracht.berechne(pos.filter(p => !p.z).map(p => ({ hersteller: p.t.h, ab: p.fm.ab, kg: p.kg, verp: fracht.verpackung(K.verpackung, p.t.h, p.fm, p.m2, nennFormat) })), K.fracht, { zeitfenster: opt.zeit, avis: opt.avis, pavullo: opt.pavullo, einzel: opt.einzel, treibstoff: opt.treibstoff ?? undefined });
  const frNetto = opt.frNetto != null ? opt.frNetto : Math.ceil(fr.summe);
  const ware = pos.reduce((a, p) => a + p.sum, 0), m2 = pos.reduce((a, p) => a + (p.fm.e ? 0 : p.m2), 0), zub = pos.filter(p => p.fm.e).length;
  const ekWare = Math.round(pos.reduce((a, p) => a + p.m2 * p.fm.ek, 0) * 100) / 100, ek = Math.round((ekWare + fr.summe) * 100) / 100;
  const lf = lieferung(fr.kg);
  const r = { pos, fr, frNetto, ware, m2, zub, ek, ekWare, lf, lfNetto: lf?.betrag || 0 };
  r.a = angebot.aufbau(r, opt, kunde);
  r.ges = pos.length ? r.a.ende : 0;
  return r;
}
// Lieferung zum Kunden: Abholung (0 €), Preis von Hand oder aus Tarif nach Gewicht und Entfernung
function lieferung(kg) {
  if (opt.lief === 'abholung') return opt.lfBetrag > 0 ? { betrag: opt.lfBetrag, ep: true } : null;  // Lieferung nur als Eventualposition
  const ort = opt.lfOrt || angebot.plzOrt(kunde) || '';
  if (opt.lfManuell || !AUTO_LIEFERUNG) return { betrag: opt.lfBetrag || 0, ort, text: '' };
  const b = fracht.lieferpreis(tarif(), kg, opt.km ?? kmListe[plzAus(ort)]);
  return b ? { ...b, ort } : { betrag: 0, ort, text: '', fehlt: true };
}
const LAGER = 'Hornbachstraße 3, 76879 Bornheim';
function lieferBlock(r) {
  const ab = opt.lief === 'abholung', lf = r.lf, ort = opt.lfOrt || angebot.plzOrt(kunde) || '', km = opt.km ?? kmListe[plzAus(ort)] ?? '';
  const ziel = [kunde.strasse, ort].filter(Boolean).join(', ');
  const karte = ort ? `<a class="knopf klein" href="https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(LAGER)}&destination=${encodeURIComponent(ziel + ', Deutschland')}&travelmode=driving" target="_blank" rel="noopener">Strecke in Google Maps</a>` : '';
  return `<div class="fsum lief"><p class="lbl2">Lieferung zum Kunden</p>
  <div class="seg seg2" role="radiogroup" aria-label="Abholung oder Lieferung"><label class="${ab ? 'an' : ''}"><input type="radio" name="lief" value="abholung" ${ab ? 'checked' : ''}>Abholung</label><label class="${ab ? '' : 'an'}"><input type="radio" name="lief" value="lieferung" ${ab ? '' : 'checked'}>Lieferung bis Bordsteinkante</label></div>
  ${ab ? `<p class="m">Der Kunde holt die Ware in Bornheim ab. Im Angebot stehen das Gesamtgewicht (ca. ${kurz(Math.ceil(r.fr.kg / 10) * 10)} kg) und der Hinweis auf ein geeignetes Fahrzeug.</p>
  <div class="fopt"><label>Lieferung als Eventualposition <input type="number" id="lf-betrag" min="0" step="1" inputmode="decimal" value="${opt.lfBetrag || ''}" placeholder="leer = keine"> € netto</label></div>
  <p class="m">Eine Eventualposition steht im Angebot mit „E.P.“ und zählt nicht zur Summe.</p>` : `
  ${AUTO_LIEFERUNG ? `<div class="fopt"><label><input type="radio" name="lfart" value="auto" ${opt.lfManuell ? '' : 'checked'}> Preis berechnen</label><label><input type="radio" name="lfart" value="hand" ${opt.lfManuell ? 'checked' : ''}> Preis selbst eingeben</label></div>` : ''}
  ${opt.lfManuell || !AUTO_LIEFERUNG ? `<div class="fopt"><label>Lieferung <input type="number" id="lf-betrag" min="0" step="1" inputmode="decimal" value="${opt.lfBetrag ?? ''}" placeholder="0"> € netto</label></div>` : `
  <div class="fopt"><label>PLZ und Ort <input type="text" id="lf-ort" class="lf-ort" value="${esc(ort)}" placeholder="z. B. 76829 Landau" autocomplete="off"></label><label>Entfernung <input type="number" id="lf-km" min="0" step="1" inputmode="numeric" value="${km}" placeholder="km"> km einfach</label>${karte}</div>
  ${lf?.fehlt ? '<p class="m">Entfernung eintragen, dann rechnet die App den Preis aus Gewicht und Kilometern. Die Kilometer merkt sich die App je PLZ.</p>' : `<table><tbody><tr><td>${esc(lf.text)}</td><td class="r">${eur(lf.betrag)}</td></tr></tbody></table>`}
  ${tarif() === fracht.LIEFER_TARIF ? '<p class="m warn">Platzhalter-Tarif: bitte unter Einstellungen die echten Lieferpreise eintragen.</p>' : ''}`}
  <div class="tot"><span>Lieferung netto</span><span>${eur(lf?.betrag || 0)}</span></div>`}</div>`;
}
// Warenkorb-Knopf in der Fliesen-Ansicht (neben dem X), erscheint, sobald etwas im Warenkorb liegt
const korbKnopf = () => `<button class="d-korb" id="d-korb" ${korb.length ? '' : 'hidden'} aria-label="Zum Warenkorb"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h3l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.2L21 7H6.4"/></svg><span id="d-korb-n">${korb.length}</span></button>`;
function korbKnopfAkt() { const b = $('d-korb'); if (!b) return; b.hidden = !korb.length; $('d-korb-n').textContent = korb.length; b.classList.remove('neu'); void b.offsetWidth; b.classList.add('neu'); }
// Auf dem Gerät nur Warenkorb und Einstellungen merken, KEINE Kundendaten (Vorgabe Rico 19.12.: Kundendaten nicht im Browser).
// Vom Kunden bleiben nur Berater und Zeichen (Mitarbeiterangaben); Name, Anschrift, Telefon usw. leben nur bis zum Neuladen.
const kundeFuerGeraet = () => ({ berater: kunde.berater || '', zeichen: kunde.zeichen || '' });
async function korbSpeichern() { $('fr-n').textContent = korb.length || ''; korbKnopfAkt(); const { lfOrt, ...o } = opt; await db.setze('korb', { korb, opt: o, kunde: kundeFuerGeraet() }); }

const zelle = (wert, unter, l, kl) => `<td class="${kl}" data-l="${l}"><span class="w">${wert}</span><span class="u">${unter || '&nbsp;'}</span></td>`;
let korbStufe = -1;  // Schritt der letzten Anzeige: bleibt er gleich, bleibt auch die Scrollposition
// Angebotsvorschau am Handy: Blatt in fester Breite setzen und als Ganzes verkleinern, damit nichts abgeschnitten wird
const BLATT_B = 700;
function blattSkalieren() {
  const p = $('fdlg').querySelector('.papier'); if (!p) return;
  const z = Math.min(1, p.clientWidth / BLATT_B);
  p.classList.toggle('klein', z < 1);
  p.querySelectorAll('.blatt:not(.a4)').forEach(b => { b.style.zoom = z < 1 ? z : ''; });
}
addEventListener('resize', () => { if ($('fdlg').open && opt.schritt === 2) blattSkalieren(); });
function korbZeigen() {
  if (!$('fdlg').open) return;
  const alt = $('fdlg').querySelector('.d-body'), gleich = korbStufe === opt.schritt;
  const pos = gleich ? [$('fdlg').scrollTop, alt ? alt.scrollTop : 0] : [0, 0];
  korbStufe = opt.schritt;
  const r = rechnen(), s = opt.schritt;
  const ohneEk = document.body.classList.contains('ohne-ek');
  const kopf = `<div class="fk-titel"><h2>Angebot erstellen</h2><button class="knopf sp-knopf" id="sp-auf2" title="Angebot per Sprache">${MIK_SVG}Per Sprache</button><button class="knopf ek-t2${ohneEk ? ' an' : ''}" title="EK, Aufschlag, Marge und Fracht-EK ausblenden, z. B. wenn ein Kunde mitschaut">${ohneEk ? 'EK ausgeblendet' : 'EK sichtbar'}</button></div><div class="steps">${STEPS.map((n, i) => `<button data-step="${i}" class="${i === s ? 'an' : ''}" ${i > 0 && !korb.length ? 'disabled' : ''}>${i + 1}. ${n}</button>`).join('')}</div>`;
  let inhalt = '';
  if (s === 0) {
    inhalt = r.pos.length ? `<table class="fpos"><thead><tr><th>Fliese</th><th class="r">Menge</th><th class="r ekc">EK netto</th><th class="r ekc">Aufschlag €</th><th class="r ekc">Marge</th><th class="r">VK netto</th><th class="r">VK brutto</th><th class="r">Summe brutto</th></tr></thead><tbody>${r.pos.map((p, n) => { const auf = p.vkn - p.fm.ek; return `<tr><td class="pn"><button class="add weg" data-weg="${n}" title="Entfernen" aria-label="Entfernen">✕</button><b class="fn">${esc(p.t.s)} ${esc(p.t.n)}</b><input class="raum" data-raum="${n}" value="${esc(p.raum || '')}" placeholder="Raum, z. B. Bad" aria-label="Raum">${p.z || p.fm.e ? '' : `<button class="link zb-l" data-zub="${n}" title="Sockel, Kleber, Fuge mit Mengen vorschlagen">+ Zubehör</button>`}<span class="u">${esc(p.t.h)} · ${p.fm.typ ? esc(p.fm.typ) + ' ' : ''}${esc(p.fm.f)}${p.fm.st ? ' · ' + mm(p.fm.st) : ''}${p.t.nr.length ? ' · ' + esc(nrText(p.t)) : ''}${p.fm.ab === 'Vetschau' ? ' · ab Vetschau' : ''}</span><span class="u">${p.fm.e ? (p.fm.m2krt ? `Karton = ${menge(p.fm.m2krt)} ${p.fm.e}` : '') : p.fm.m2krt ? `${kartons(p.fm, p.m2)} ${einheit(p.fm)}${kartons(p.fm, p.m2) === 1 ? '' : (p.fm.platte ? 'n' : 's')} à ${String(p.fm.m2krt).replace('.', ',')} m²` : 'Kartongröße fehlt, nicht gerundet'}</span></td>${zelle(`<input type="number" min="0" step="0.01" inputmode="decimal" value="${p.m2}" data-n="${n}" aria-label="Menge in ${ein(p.fm)}">`, ein(p.fm), 'Menge', 'r')}${zelle(eur(p.fm.ek), 'je ' + ein(p.fm), 'EK netto', 'r ekc')}${zelle(`<input type="number" step="0.01" inputmode="decimal" value="${Math.round(auf * 100) / 100}" data-auf="${n}" aria-label="Aufschlag in Euro je ${ein(p.fm)}">`, `${p.fm.ek ? kurz(Math.round(auf / p.fm.ek * 1000) / 10) : 0} % auf EK`, 'Aufschlag €', 'r ekc')}${zelle(`<input type="number" step="1" inputmode="decimal" value="${p.vkn ? Math.round(auf / p.vkn * 1000) / 10 : 0}" data-marge="${n}" aria-label="Marge in Prozent">`, '% vom VK', 'Marge', 'r ekc')}${zelle(`<input type="number" min="0" step="0.01" inputmode="decimal" value="${Math.round(p.vkn * 100) / 100}" data-vkn="${n}" aria-label="VK netto je ${ein(p.fm)}" class="${p.frei && p.vkb == null ? 'frei' : ''}">`, 'netto je ' + ein(p.fm), 'VK netto', 'r')}${zelle(`<input type="number" min="0" step="0.01" inputmode="decimal" value="${Math.round(p.vk * 100) / 100}" data-vkb="${n}" aria-label="VK brutto je ${ein(p.fm)}" class="${p.vkb != null ? 'frei' : ''}">`, 'brutto je ' + ein(p.fm), 'VK brutto', 'r')}${zelle(`<b>${eur(p.sum)}</b>`, `${eur(Math.round(p.m2 * Math.round(p.vkn * 100)) / 100)} netto</span><span class="u">${p.frei ? `<button class="liste" data-liste="${n}">Liste ${eur(p.fm.vk)}</button>` : 'Listenpreis'}`, 'Summe brutto', 'r')}</tr>`; }).join('')}</tbody></table>
    <div class="fsum"><div class="ek"><p class="lbl2">${r.fr.verpackung ? 'Fracht und Verpackung' : 'Fracht'} (unser EK, netto) · ${kurz(r.fr.kg)} kg${r.pos.some(p => fracht.geschaetzt(p.fm)) ? ' (Gewicht teils geschätzt)' : ''}</p><table><tbody>${r.fr.zeilen.map(z => `<tr><td>${esc(z.text)}</td><td class="r">${eur(z.betrag)}</td></tr>`).join('')}</tbody></table><div class="tot"><span>${r.fr.verpackung ? 'Fracht und Verpackung' : 'Fracht'} netto</span><span>${eur(r.fr.summe)}</span></div>
    <div class="fopt"><label><input type="checkbox" id="o-einzel" ${opt.einzel ? 'checked' : ''}> Einzelladung (Mindestmenge ${kurz(K.fracht.rieder.mindest_kg || 0)} kg, volle Ladestelle)</label><label><input type="checkbox" id="o-zeit" ${opt.zeit ? 'checked' : ''}> Zeitfenster Rieder (+${eur(K.fracht.rieder.zeitfenster)})</label><label><input type="checkbox" id="o-avis" ${opt.avis ? 'checked' : ''}> Avisierung Vetschau (+${eur(K.fracht.vetschau.avis)})</label>${K.fracht.rieder.pavullo ? `<label><input type="checkbox" id="o-pav" ${opt.pavullo ? 'checked' : ''}> Anfahrt Pavullo, Mirage (+${eur(K.fracht.rieder.pavullo)})</label>` : ''}<label>Treibstoff <input type="number" id="tz" step="0.5" value="${opt.treibstoff ?? K.fracht.rieder.treibstoff}"> €/t</label></div></div>
    <div class="fopt"><label><input type="checkbox" id="o-fa" ${opt.frMit ? 'checked' : ''}> ${r.fr.verpackung ? 'Fracht und Verpackung' : 'Fracht'} ins Angebot als</label><label><input type="number" id="o-fb" step="1" value="${r.frNetto}"> € netto</label></div></div>
    ${lieferBlock(r)}
    <div class="fsum"><div class="tot"><span>Angebotssumme brutto</span><span>${eur(r.ges)}</span></div><p class="m tot-netto">${eur(r.a.netto)} netto</p><p class="m" style="margin:4px 0 0">${kurz(r.m2)} m²${r.zub ? ` + ${r.zub} Zubehör-Position${r.zub === 1 ? '' : 'en'}` : ''}${opt.frMit ? `, darin Fracht ${eur(r.frNetto)} netto` : ''}${r.lf && !r.lf.ep ? `, darin Lieferung ${eur(r.lf.betrag)} netto` : ''}${r.lf?.ep ? ` · Lieferung ${eur(r.lf.betrag)} als Eventualposition` : ''}</p>
    <table class="ertrag ek"><tbody><tr><td>EK Ware netto</td><td class="r">${eur(r.ekWare)}</td></tr><tr><td>EK Fracht und Verpackung netto</td><td class="r">${eur(r.fr.summe)}</td></tr><tr class="sum"><td>EK gesamt netto</td><td class="r">${eur(r.ek)}</td></tr><tr class="sum gewinn"><td>Ertrag netto (Angebot netto − EK)</td><td class="r">${eur(r.a.netto - r.ek)} · ${r.a.netto ? kurz(Math.round((r.a.netto - r.ek) / r.a.netto * 1000) / 10) : 0} %</td></tr></tbody></table></div>
    <div class="d-fuss"><button class="knopf an" data-step="1">Weiter zu den Kundendaten</button><button class="knopf" id="leeren">Warenkorb leeren</button><button class="knopf leise" id="vorl-auf">Als Vorlage speichern</button></div><div id="vorl-form" hidden class="vorl-form"><label class="fk"><span>Name der Vorlage (z. B. Standardbad, ohne Kundendaten)</span><input id="vorl-name" maxlength="50"></label><button class="knopf an" id="vorl-ok">Speichern</button></div>`
      : '<p class="leer" style="margin:24px auto">Der Warenkorb ist leer. Tippe oben auf „Per Sprache“ oder öffne eine Fliese, trag die m² ein und tippe auf „In den Warenkorb“.</p>';
  } else if (s === 1) {
    const f = (k, l, typ = 'text', w = '', extra = '') => `<label class="fk ${w}"><span>${l}</span><input data-k="${k}" type="${typ}" value="${esc(kunde[k])}" ${extra}></label>`;
    const fa = kunde.art === 'firma', anr = fa ? ['', 'Herr', 'Frau'] : ['Herr', 'Frau', 'Familie'];
    inhalt = `<div class="formular"><div class="fk breit"><span>Kunde</span><div class="seg seg2"><label class="${fa ? '' : 'an'}"><input type="radio" name="kart" data-k="art" value="privat" ${fa ? '' : 'checked'}>Privat</label><label class="${fa ? 'an' : ''}"><input type="radio" name="kart" data-k="art" value="firma" ${fa ? 'checked' : ''}>Unternehmen</label></div></div>${fa ? f('firmenname', 'Firmenname', 'text', 'breit') : ''}${fa ? '<p class="fk breit fk-zw">Ansprechpartner (freiwillig)</p>' : ''}<label class="fk"><span>Anrede</span><select data-k="anrede">${anr.map(a => `<option value="${a}" ${a === (kunde.anrede || '') ? 'selected' : ''}>${a || '–'}</option>`).join('')}</select></label>${f('titel', 'Titel', 'text', '', 'placeholder="z. B. Dr."')}${f('vorname', 'Vorname')}${f('nachname', 'Nachname')}${f('strasse', 'Straße, Hausnummer', 'text', 'breit')}<div class="fk breit fk-plz">${f('plz', 'PLZ', 'text', '', 'inputmode="numeric" maxlength="5"')}${f('ort', 'Ort')}</div>${f('telefon', 'Telefon', 'tel')}${f('email', 'E-Mail', 'email')}<p class="fk breit fk-zw">Angebot</p>${f('betreff', 'Referenz / Bauvorhaben', 'text', 'breit')}${f('ueberschrift', 'Überschrift', 'text', 'breit', 'placeholder="Angebot über Feinsteinzeug-Fliesen"')}${f('lieferzeit', 'Lieferzeit', 'text', 'breit', 'placeholder="z. B. ca. Mitte/Ende Januar 2027 (leer = kein Satz)"')}${f('berater', 'Berater (Unterschrift)')}${f('zeichen', 'Zeichen', 'text', '', 'placeholder="z. B. WA"')}<div class="fk breit"><span>Bezeichnung der Fliesen im Angebot</span><div class="seg seg2"><label class="${opt.bez === 'offiziell' ? 'an' : ''}"><input type="radio" name="bez" value="offiziell" ${opt.bez === 'offiziell' ? 'checked' : ''}>Offizieller Name</label><label class="${opt.bez === 'nummer' ? 'an' : ''}"><input type="radio" name="bez" value="nummer" ${opt.bez === 'nummer' ? 'checked' : ''}>Unsere Nr. + Farbe</label></div><span class="netto">${opt.bez === 'nummer' ? 'z. B. „Fliese Nr. W12, Farbe: Antracite“, ohne Hersteller und Serie.' : 'z. B. „Serie/Art: Ariostea Ultra Pietre Basaltina Antracite“.'}${opt.bez === 'nummer' && r.a.ohneNr.length ? ` <b class="warn">${r.a.ohneNr.length === 1 ? '1 Fliese hat' : r.a.ohneNr.length + ' Fliesen haben'} noch keine Nummer, dort steht nur die Farbe.</b>` : ''}</span></div><label class="fk breit fk-haken"><input type="checkbox" id="o-bb" ${opt.bildblatt ? 'checked' : ''}> Bilderblatt anhängen (eigene Seite mit einem Bild je Fliese, darüber Pos.-Nr. und Bezeichnung)</label>${zusatz.refsAlle().some(f => f.ids?.some(i => korb.some(k => k.id === i))) ? `<label class="fk breit fk-haken"><input type="checkbox" id="o-refs" ${opt.refs ? 'checked' : ''}> Fotos eigener Projekte mit diesen Fliesen anhängen (bis zu 4)</label>` : ''}<label class="fk breit fk-haken"><input type="checkbox" id="o-ann" ${opt.annehmen !== false ? 'checked' : ''}> „Angebot annehmen“ per QR-Code und Link (öffnet beim Kunden eine fertige Mail an dich, keine Webseite)</label><div class="fk breit mkfrage${opt.mengeKunde == null ? ' offen' : ''}"><span>Hat der Kunde die Mengen ermittelt? Bei „Ja“ steht im Angebot: „Dieses Angebot wurde anhand der Maß- bzw. Mengenangaben des Kunden erstellt.“</span><div class="seg seg2"><label class="${opt.mengeKunde === true ? 'an' : ''}"><input type="radio" name="mk" value="ja" ${opt.mengeKunde === true ? 'checked' : ''}>Ja, Mengen vom Kunden</label><label class="${opt.mengeKunde === false ? 'an' : ''}"><input type="radio" name="mk" value="nein" ${opt.mengeKunde === false ? 'checked' : ''}>Nein</label></div></div>${f('angnr', 'Angebotsnummer', 'text', '', `placeholder="${esc(angebotsNr || 'leer = automatisch')}"`)}</div>
    <div class="d-fuss"><button class="knopf" data-step="0">Zurück</button><button class="knopf an" data-step="2">Angebot ansehen</button></div>`;
  } else {
    inhalt = `<div class="papier">${vorschau(r)}</div><div class="d-fuss"><button class="knopf an" id="pdf">PDF erstellen</button><button class="knopf" data-step="1">Zurück</button></div><p class="netto" id="pdfmsg" style="margin:8px 0 0"></p>`;
  }
  $('fdlg').classList.toggle('s3', opt.schritt === 2);  // Vorschau: X fest oben (iPhone)
  $('fdlg').innerHTML = `<div class="d-wrap">${zu('fzu')}<div class="d-body">${kopf}${inhalt}</div></div>`;
  if (s === 2) { blattSkalieren(); bilderLaden($('fdlg')); zusatz.nachDetail('#fdlg'); }
  $('fdlg').scrollTop = pos[0]; $('fdlg').querySelector('.d-body').scrollTop = pos[1];  // nicht nach oben springen
}

let angebotsNr = '';
// Angebot per Sprache: Ergebnis aus sprachfenster.js in Warenkorb, Kunde und Lieferart übernehmen
const MIK_SVG = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
function spracheOeffnen() {
  if (!K) return;
  sprache.oeffnen({ fliesen: () => T, aufKarton, korbAnzahl: () => korb.length, nummer: t => t.nr?.[0]?.nr || '',
    uebernehmen(erg, leeren) {
      if (leeren) { korb = []; opt.frNetto = null; opt.mengeKunde = null; }
      for (const p of erg.pos) {
        const fm = T.find(x => x.id === p.id).fm[p.i], k = korb.find(x => x.id === p.id && x.i === p.i);
        if (k) k.m2 = aufKarton(fm, k.m2 + p.menge); else korb.push({ id: p.id, i: p.i, m2: aufKarton(fm, p.menge) });
      }
      const kd = erg.kunde;
      if (kd.nachname || kd.firmenname) kunde = { ...KUNDE_LEER, berater: kunde.berater, ...Object.fromEntries(Object.entries(kd).filter(([, v]) => v != null && v !== '')) };
      if (kunde.art === 'firma' && kunde.anrede === 'Familie') kunde.anrede = '';
      if (erg.lief) opt.lief = erg.lief;
      angebotsNr = ''; korbSpeichern();
      opt.schritt = 0; $('fdlg').showModal(); korbZeigen();
      toast(`${erg.pos.length} Position${erg.pos.length === 1 ? '' : 'en'} übernommen${kd.nachname || kd.firmenname ? ', Kunde eingetragen' : ''}`);
    } });
}
// Vorschau = dieselben Seiten wie das PDF (angebot.seiten), maßstabsgetreu in cqw gesetzt
function vorschau(r) {
  angebotsNr = angebotsNr || nummer();
  if (!window.jspdf) { setTimeout(() => { if ($('fdlg').open && opt.schritt === 2) korbZeigen(); }, 400); return '<p class="leer" style="margin:24px auto">Vorschau wird geladen …</p>'; }
  const d = { nummer: kunde.angnr || angebotsNr, datum: new Date(), kunde, berater: kunde.berater, a: r.a, annehmen: annehmenLink(kunde.angnr || angebotsNr), refs: opt.refs ? zusatz.refsAlle().filter(f => f.ids?.some(i => korb.some(k => k.id === i))).slice(0, 4).map(f => ({ titel: f.titel, url: '', b: 4, h: 3, datei: f.datei })) : [] };
  const { B, H, KOPF_H, FUSS_H } = angebot.BLATT, u = pt => (pt / B * 100).toFixed(3) + 'cqw';
  const zeichne = o => {
    if (o.t === 'kopf') return `<img class="bk" src="${bilder.kopf}" alt="Briefkopf" style="height:${u(KOPF_H)}">`;
    if (o.t === 'fuss') return `<img class="bf" src="${bilder.fuss}" alt="Fußzeile" style="height:${u(FUSS_H)}">`;
    if (o.t === 'bild') { const t = T.find(x => x.id === o.id), st = `left:${u(o.x)};top:${u(o.y)};width:${u(o.w)};height:${u(o.h)}`; return t?.img ? `<span class="bbild" style="${st}">${bildTag('klein/' + o.id, o.v)}</span>` : `<span class="bbild leer" style="${st}">Bild folgt</span>`; }
    if (o.t === 'qr') return `<span class="bqr" style="left:${u(o.x)};top:${u(o.y)};width:${u(o.g)};height:${u(o.g)}">${angebot.qrSvg(o.text)}</span>`;
    if (o.t === 'foto') return `<span class="bbild" style="left:${u(o.x)};top:${u(o.y)};width:${u(o.w)};height:${u(o.h)}"><img alt="" data-refbild="${esc(o.datei || '')}" style="width:100%;height:100%;object-fit:cover"></span>`;
    if (o.t === 'band') return `<div class="bband" style="height:${u(70)}"></div>`;
    if (o.t === 'linie') return `<div class="bl" style="left:${u(o.x1)};top:${u(o.y - o.w / 2)};width:${u(o.x2 - o.x1)};height:${u(o.w)}"></div>`;
    const pos = o.rechts ? `right:${u(B - o.x)};text-align:right` : `left:${u(o.x)}`;
    return `<div class="bt${o.fett ? ' f' : ''}" style="${pos};top:${u(o.y - o.size * 0.93)};font-size:${u(o.size)};line-height:${u(o.size * 1.15)}${o.farbe ? `;color:rgb(${o.farbe},${o.farbe},${o.farbe})` : ''}">${esc(o.s)}</div>`;
  };
  return angebot.seiten(d, bilder).map(ops => `<div class="blatt a4">${ops.map(zeichne).join('')}</div>`).join('');
}
// „Angebot annehmen“: mailto an den angemeldeten Berater (Adresse aus dem Firmenkonto), keine Webseite, kein App-Zugang
let kontoMail = '';
function annehmenLink(nr) {
  if (opt.annehmen === false || !kontoMail) return null;
  return `mailto:${kontoMail}?subject=${encodeURIComponent('Auftrag zu Angebot ' + nr)}&body=${encodeURIComponent('Guten Tag,\n\nhiermit nehme ich Ihr Angebot ' + nr + ' an.\n\nMit freundlichen Grüßen\n')}`;
}
// Position in den Warenkorb (Fliese { id, i, m2 } oder eigene Position { z, m2 }); gleiche Position wird zusammengezählt
function korbHinzu(p) {
  const k = korb.find(x => p.z ? x.z && x.z.key === p.z.key : !x.z && x.id === p.id && x.i === p.i);
  const fm = posAus(p).fm;
  if (k) k.m2 = fm ? aufKarton(fm, k.m2 + p.m2) : k.m2 + p.m2; else korb.push({ ...p, m2: fm ? aufKarton(fm, p.m2) : p.m2 });
  angebotsNr = ''; opt.frNetto = null; korbSpeichern(); if ($('fdlg').open) korbZeigen();
}
// Warenkorb aus einem gespeicherten Angebot oder einer Vorlage übernehmen
function korbUebernehmen({ korb: kb, opt: o, kunde: ku, dazu }) {
  const neu = (kb || []).map(k => ({ ...k, id: k.id ? neuId(k.id) : k.id })).filter(k => posAus(k).fm);
  if (dazu) neu.forEach(korbHinzu); else korb = neu;
  if (!dazu && o) { const { schritt, ...rest } = o; Object.assign(opt, rest); }
  opt.frNetto = dazu ? null : opt.frNetto; angebotsNr = '';
  if (ku) kunde = kundeUmstellen({ ...ku, angnr: '' }); else if (!dazu) kunde = { ...KUNDE_LEER, berater: kunde.berater, zeichen: kunde.zeichen };
  korbSpeichern(); opt.schritt = 0; $('dlg').open && $('dlg').close(); if (!$('fdlg').open) $('fdlg').showModal(); korbZeigen();
}
function nummer() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `F-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// Bilder fürs Bilderblatt als dataURL (jsPDF braucht die Daten selbst); kleines quadratisches Bild, auf 600 px begrenzt
async function fliesenBilder(a) {
  const aus = {};
  await Promise.all([...new Set(a.zeilen.filter(z => z.bild).map(z => z.bild.id))].map(async id => {
    const t = T.find(x => x.id === id); if (!t?.img) return;
    try {
      const u = await bildUrl('klein/' + id, t.img); if (!u) return;
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode();
      const n = Math.min(600, im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = n;
      const q = Math.min(im.naturalWidth, im.naturalHeight);
      c.getContext('2d').drawImage(im, (im.naturalWidth - q) / 2, (im.naturalHeight - q) / 2, q, q, 0, 0, n, n);
      aus[id] = c.toDataURL('image/jpeg', 0.85);
    } catch (e) { console.warn('Bild für Bilderblatt', id, e); }
  }));
  return aus;
}
async function pdfErstellen() {
  const msg = $('pdfmsg');
  if (!window.jspdf) { msg.textContent = 'PDF-Baustein noch nicht geladen, bitte kurz warten.'; return; }
  if (!angebot.kundeName(kunde)) {  // Hinweis als Toast, sonst verschwindet er beim Wechsel zu den Kundendaten
    const feld = kunde.art === 'firma' ? 'firmenname' : 'nachname';
    opt.schritt = 1; korbZeigen(); toast(kunde.art === 'firma' ? 'Für das PDF fehlt noch der Firmenname.' : 'Für das PDF fehlt noch der Nachname des Kunden.');
    const f = $('fdlg').querySelector(`input[data-k="${feld}"]`); if (f) { f.closest('.fk').classList.add('fehlt'); f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); }
    return;
  }
  if (opt.mengeKunde == null) { opt.schritt = 1; korbZeigen(); toast('Bitte noch angeben, ob der Kunde die Mengen ermittelt hat.'); return; }
  const r = rechnen();
  const nr = kunde.angnr || angebotsNr;
  if (r.a.bildblatt) msg.textContent = 'Bilder werden geladen …';
  const fliesen = r.a.bildblatt ? await fliesenBilder(r.a) : {};
  const refs = opt.refs ? await zusatz.refsFuerAngebot(korb.filter(k => k.id).map(k => k.id)) : [];
  const blob = angebot.erstelle({ nummer: nr, datum: new Date(), kunde, berater: kunde.berater, a: r.a, annehmen: annehmenLink(nr), refs }, { ...bilder, fliesen });
  // Dateiname, den der Kunde in WhatsApp/Mail sieht (ohne Kundennamen, Wunsch Alessandro): „Ihr Fliesen-Angebot F-20261219-1130.pdf“
  const name = `Ihr Fliesen-Angebot ${nr}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
  const datei = new File([blob], name, { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const teilbar = !!navigator.canShare?.({ files: [datei] });
  msg.innerHTML = `<span class="pdf-fertig">PDF fertig: ${esc(name)}</span><span class="pdf-kn">${teilbar ? '<button class="knopf an" id="teilen">Senden (WhatsApp, Mail …)</button>' : ''}<a class="knopf${teilbar ? '' : ' an'}" href="${url}" download="${esc(name)}">PDF speichern</a><a class="knopf" href="${url}" target="_blank" rel="noopener">Ansehen</a></span><span id="odmsg"></span>`;
  msg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  $('teilen')?.addEventListener('click', () => navigator.share({ files: [datei], title: name.replace(/\.pdf$/, '') }).catch(() => {}));
  if (await od.konto()) {
    $('odmsg').textContent = 'Wird in OneDrive abgelegt …';
    try {
      await od.angebotSpeichern(name, blob); $('odmsg').textContent = 'In OneDrive unter „MW Fliesen-Angebote“ gespeichert.';
      const { lfOrt, schritt, ...o } = opt;
      await buero.angebotSichern({ nr, datum: new Date(), pdf: name, kunde: { ...kunde }, berater: kunde.berater, korb: korb.map(k => ({ ...k })), opt: o, r });
      $('odmsg').textContent += ' Steht jetzt auch unter Büro › Angebote.';
    }
    catch (e) { $('odmsg').textContent = 'OneDrive: ' + e.message; }
  }
}

// ---------- Nummernsuche ----------
function nummernSuche(e) {
  e.preventDefault();
  const v = norm($('nr').value);
  if (!v) return;
  const t = T.find(x => x.nr.some(n => n.art === nrArt && norm(n.nr) === v)) || T.find(x => x.nr.some(n => n.neu && norm(n.nr) === v));
  const wort = nrArt === 'Fliese' ? 'Fliese' : 'Terrassenplatte';
  if (t) { $('nrmsg').textContent = 'Gefunden: ' + t.s + ' ' + t.n; detail(t.id); return; }
  const alt = (K.nummern_ohne_treffer || []).find(n => n.art === nrArt && norm(n.nr) === v);
  if (alt) {
    $('nrmsg').innerHTML = `<span class="altnr">Nr. ${esc(alt.nr)}: ${esc(alt.name)}${alt.serie ? ' (' + esc(alt.serie) + ')' : ''}, ${esc(alt.hersteller || '')}. Nicht in den Preislisten 2026 gefunden.</span>`;
    $('q').value = alt.name.split(/\s+/)[0] || ''; zeigen();
  } else if (/[a-zäöü]{2,}/i.test($('nr').value)) {
    // Name statt Nummer eingegeben: normale Suche
    $('q').value = $('nr').value.trim(); $('nr').value = ''; $('nrmsg').textContent = 'Keine Nummer, gesucht nach Name bzw. Kürzel.';
    FAC.forEach(([x]) => sel[x].clear()); alleZeigen = false; zeigen(); document.body.classList.remove('fo');
  } else $('nrmsg').textContent = `Keine ${wort} mit Nr. ${$('nr').value.trim()}.`;
}

// ---------- Einstellungen ----------
async function einstellungen() {
  const k = od.konfig(), kt = await od.konto();
  $('edlg').innerHTML = `<div class="d-wrap">${zu('ezu')}<div class="d-body einst"><h2>Einstellungen</h2>
  <h3>Darstellung</h3><div class="seg seg3" role="group" aria-label="Darstellung">${[['auto', 'Automatisch'], ['hell', 'Hell'], ['dunkel', 'Dunkel']].map(([v, l]) => `<button data-theme-w="${v}" class="${(localStorage.getItem('theme') || 'auto') === v ? 'an' : ''}">${l}</button>`).join('')}</div>
  ${AUTO_LIEFERUNG ? `<h3>Lieferpreise (bis Bordsteinkante, brutto)</h3><p>Preis = Grundpreis + Kilometer (einfache Strecke ab Lager) × Satz, Stufe nach Gesamtgewicht. ${lieferTarif ? 'Eigene Preise dieses Geräts.' : K?.fracht?.lieferung ? 'Preise aus der Katalog-Datei.' : '<b>Noch Platzhalter-Preise.</b>'}</p>
  <table class="lt"><thead><tr><th>bis kg</th><th>Grundpreis €</th><th>€ je km</th></tr></thead><tbody>${tarif().stufen.map((x, i) => `<tr><td><input type="number" inputmode="numeric" data-lt="bis" data-i="${i}" value="${x.bis ?? ''}" placeholder="darüber"></td><td><input type="number" inputmode="decimal" step="0.5" data-lt="grund" data-i="${i}" value="${x.grund}"></td><td><input type="number" inputmode="decimal" step="0.05" data-lt="km" data-i="${i}" value="${x.km}"></td></tr>`).join('')}</tbody></table>
  <div class="d-fuss"><button class="knopf" id="e-lt">Lieferpreise speichern</button>${lieferTarif ? '<button class="knopf" id="e-lt0">Zurücksetzen</button>' : ''}</div>` : ''}
  <h3>Microsoft-Anmeldung</h3><p>${kt ? 'Angemeldet als ' + esc(kt.name || kt.konto) : 'Nicht angemeldet.'} Der Katalog kommt aus OneDrive, Ordner „MW Fliesen-Katalog/App“.</p>
  <div class="d-fuss">${kt ? '<button class="knopf" id="e-ab">Abmelden</button><button class="knopf an" id="e-neu">Katalog jetzt abgleichen</button>' : `<button class="knopf an" id="e-an" ${od.eingerichtet() ? '' : 'disabled'}>Bei Microsoft anmelden</button>`}</div>
  <details ${od.eingerichtet() ? '' : 'open'}><summary>Einrichtung</summary>
  <label>Anwendungs-ID (Client) aus Entra<input id="e-cid" value="${esc(k.clientId)}" placeholder="00000000-0000-0000-0000-000000000000"></label>
  <label>Mandant<input id="e-man" value="${esc(k.mandant)}"></label>
  <label>Freigabe-Link des Ordners „App“ (leer = eigenes OneDrive)<input id="e-link" value="${esc(k.ordnerLink)}" placeholder="https://marmorwalzgmbh-my.sharepoint.com/:f:/…"></label>
  <div class="d-fuss"><button class="knopf" id="e-save">Speichern</button></div></details>
  ${invEinst()}
  <h3>Katalog-Datei</h3><p>Stand: ${K ? esc(new Date(K.stand).toLocaleDateString('de-DE')) + ', ' + kurz(T.length) + ' Fliesen' : 'kein Katalog geladen'}.</p>
  <div class="d-fuss"><label class="knopf" style="flex-direction:row;margin:0;color:var(--text)">Katalog-Datei öffnen<input type="file" id="e-datei" accept=".json,application/json" hidden></label></div>
  <p class="beispiel">Version ${VERSION}</p></div></div>`;
  if (!$('edlg').open) $('edlg').showModal();
}

// ---------- Laden ----------
function vorbereiten(kat) {
  document.body.classList.remove('kunde');
  K = kat;
  T = kat.fliesen;
  ALT = new Map(T.flatMap(t => (t.alt || []).map(a => [a.id, { t, ab: a.ab }])));
  for (const t of T) t.n = ohneSerie(t);
  for (const t of T) { t._kz = [...new Set([...(t.kz || []), ...(t.h === 'Mirage' ? kuerzel(t) : [])])]; t._kz.forEach(k => /\d/.test(k) && KZ_VOR.add(k.slice(0, 2).toLowerCase())); }
  for (const t of T) t._q = ' ' + such([t.h, t.s, t.n, t.farbe, t.optik, t.art === 'Terrasse' ? 'Terrassenplatte' : 'Fliese', ...t.nr.map(n => n.nr), ...t._kz,
    ...t.fm.flatMap(x => [x.code, x.f, nennFormat(x.f), x.st + 'mm', x.ob, x.r, artFm(x), x.typ])].join(' ')) + ' ';
  nummernAnwenden();
  altUmstellen();
}
// Farbname ohne doppelten Seriennamen: „Astra Astra Brume“ → „Astra Brume“, „Next Next Brick“ → „Next Brick“ (id bleibt)
const nurBuchst = x => x.toLowerCase().replace(/[^a-z0-9]/g, '');
function ohneSerie(t) {
  const w = t.n.split(' '), s = nurBuchst(t.s);
  for (let k = 1; k < w.length; k++) if (nurBuchst(w.slice(0, k).join('')) === s) return w.slice(k).join(' ');
  return t.n;
}
// Zusammengelegte Fliesen (z. B. Ariostea-Outdoor jetzt unter der Serie): alte ids auf die neue Fliese umstellen
let ALT = new Map();          // alte id -> { t, ab }  (ab = Index des ersten übernommenen Formats)
const neuId = id => ALT.get(id)?.t.id || id;
function altUmstellen() {
  let geaendert = false;
  for (const k of korb) { const a = ALT.get(k.id); if (a) { k.id = a.t.id; k.i += a.ab; geaendert = true; } }
  if (geaendert) korbSpeichern();
  if (zuletzt.some(id => ALT.has(id))) { zuletzt = [...new Set(zuletzt.map(neuId))]; localStorage.setItem('zuletzt', JSON.stringify(zuletzt)); }
}
function status(text, warn = false) { const s = $('status'); s.textContent = text; s.classList.toggle('warn', warn); }
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3500); }
const alsDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

async function abgleich(laut = false) {
  const kt = await od.konto();
  if (!kt) return;
  status('Abgleich mit OneDrive …');
  try {
    const alt = (await db.hole('katalogEtag')) || '';
    const r = await od.holeAusApp('katalog.json', alt);
    if (r.fehlt) { status('Keine katalog.json im OneDrive-Ordner „App“.', true); return; }
    if (r.neu) {
      const kat = JSON.parse(await r.blob.text());
      await db.setze('katalog', kat); await db.setze('katalogEtag', r.etag);
      vorbereiten(kat); zeigen(); toast('Katalog aktualisiert'); linkOeffnen();
    } else if (laut) toast('Katalog ist aktuell');
    try { await nummernLaden(); } catch { /* nummern.json optional */ }
    try { await kontakteLaden(); } catch { /* kontakte.json optional */ }
    try { const a = await vl.rausLaden().catch(() => false); if ((await vl.laden() || a) && K) zeigen(); vlHinweis(); const n = await vl.beraterErinnern(); if (n) toast(`Erinnerung an dich verschickt: ${n} Muster überfällig`); } catch { /* verleih.json optional */ }
    for (const teil of ['kopf', 'fuss']) {
      const e = (await db.hole(teil + 'Etag')) || '';
      const b = await od.holeAusApp(teil + '.jpg', e);
      if (b.neu) { await db.setze(teil, await alsDataUrl(b.blob)); await db.setze(teil + 'Etag', b.etag); }
    }
    bilder = { kopf: await db.hole('kopf'), fuss: await db.hole('fuss') };
    status(`Katalog ${new Date(K.stand).toLocaleDateString('de-DE')} · abgeglichen ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
  } catch (e) {
    if (e instanceof od.AnmeldungNoetig) status('Anmeldung abgelaufen, hier tippen zum Anmelden.', true);
    else if (e.katalogZugriff) status(e.message, true);
    else status('Offline oder OneDrive nicht erreichbar. Gespeicherter Katalog wird genutzt.', true);
  }
}

function leerseite() {
  $('inhalt').innerHTML = `<div class="leerseite"><h1>Fliesen-Katalog</h1><p>Melde dich mit deinem Firmenkonto an. Der Katalog wird dann aus OneDrive geladen und steht danach auch offline bereit.</p><div class="reihe"><button class="neu" id="l-an" ${od.eingerichtet() ? '' : 'disabled'}>Bei Microsoft anmelden</button><button class="knopf" id="l-einst">Einstellungen</button></div>${od.eingerichtet() ? '' : '<p class="netto" style="margin-top:16px">Zuerst in den Einstellungen die Anwendungs-ID eintragen (einmalig).</p>'}</div>`;
  status('Kein Katalog geladen');
}

// ---------- QR-Link (#artikel=…) ----------
const LINK = 'fk-artikel';
function linkMerken() {
  const id = etikett.ausAdresse(location.hash);
  if (!id) return;
  sessionStorage.setItem(LINK, id);
  history.replaceState(null, '', location.pathname + location.search);
}
function linkOeffnen() {
  let id = sessionStorage.getItem(LINK);
  if (!id || !K) return;
  sessionStorage.removeItem(LINK);
  id = neuId(id);
  if (T.some(x => x.id === id)) detail(id); else toast('Diese Fliese ist nicht (mehr) im Katalog.');
}
// Wer ohne Firmenkonto scannt (Kunde), sieht nur Logo und Hinweis auf die Berater
function kundenseite() {
  document.body.classList.add('kunde');
  $('inhalt').innerHTML = `<div class="leerseite kundenseite"><img src="icons/logo-walz.svg" alt="Marmor Walz" class="k-logo"><h1>Schön, dass Sie sich für diese Fliese interessieren.</h1><p>Bitte wenden Sie sich an einen unserer Berater. Wir stehen Ihnen gerne zur Verfügung.</p><p class="k-ma"><button class="link" id="l-an" ${od.eingerichtet() ? '' : 'disabled'}>Anmeldung für Mitarbeiter</button></p></div>`;
  status('');
}
window.addEventListener('hashchange', async () => { linkMerken(); if (K) linkOeffnen(); else if (!(await od.konto())) kundenseite(); });
// ---------- Eigene Nummern (neue Fliesen ohne Ausstellungs-Nummer bekommen eine Zahl ab 1001) ----------
let nummern = {};           // id -> Nummer, Datei nummern.json im OneDrive-Ordner App
const ERSTE_NR = 1001;
let ausfListe = [];         // [{ nr, id, st, ob }]: Nummer -> genaue Ausführung (Feld "ausfuehrung" in nummern.json)
function nummernAnwenden() {
  for (const t of T) {
    const n = nummern[t.id] || (t.alt || []).map(a => nummern[a.id]).find(Boolean);
    if (n && !t.nr.some(x => x.nr === n)) { t.nr.push({ nr: n, art: t.art === 'Terrasse' ? 'Terrasse' : 'Fliese', neu: true }); t._q += such(n) + ' '; }
  }
  for (const a of ausfListe) {
    const t = T.find(x => x.id === neuId(a.id)); if (!t) continue;
    let z = t.nr.find(x => x.nr === a.nr);
    if (!z) { z = { nr: a.nr, neu: true }; t.nr.push(z); t._q += such(a.nr) + ' '; }
    Object.assign(z, { st: a.st, ob: a.ob || '', art: a.st >= 18 ? 'Terrasse' : 'Fliese' });
  }
}
const nummernDatei = (num, liste) => JSON.stringify({ hinweis: 'Von der App vergebene Nummern (id der Fliese -> Nummer) und die beim QR-Etikett gewählte Ausführung je Nummer. Nicht von Hand ändern.', nummern: num, ausfuehrung: liste }, null, 1);
async function nummernLaden(immer = false) {
  const r = await od.holeAusApp('nummern.json', immer ? '' : ((await db.hole('nummernEtag')) || ''));
  if (r.fehlt) return '';
  if (r.neu) { const j = JSON.parse(await r.blob.text()); nummern = j.nummern || {}; ausfListe = j.ausfuehrung || []; await db.setze('nummern', nummern); await db.setze('ausfListe', ausfListe); await db.setze('nummernEtag', r.etag); nummernAnwenden(); }
  return r.etag;
}
// Nummer für die Fliese: bestehende Ausstellungs-Nummer, sonst neue Zahl vergeben und in OneDrive speichern
// a = gewählte Ausführung { st, ob }: Nummer dieser Ausführung, sonst eine noch nicht festgelegte Nummer der Farbe, sonst neue Zahl
async function nummerFuer(t, a) {
  const fest = a && t.nr.find(n => n.st === a.st && (n.ob || '') === (a.ob || ''));
  if (fest) return fest.nr;
  const ohne = a ? t.nr.filter(n => !n.st && (n.art === 'Terrasse') === (a.st >= 18)) : t.nr;
  if (!a && ohne.length) return ohne[0].nr;
  if (!(await od.konto())) {
    if (ohne.length) { toast('Nicht angemeldet: Ausführung wird nicht gespeichert.'); return ohne[0].nr; }
    throw new Error('Für eine neue Nummer bitte anmelden.');
  }
  for (let versuch = 0; versuch < 3; versuch++) {
    const etag = await nummernLaden(true);
    const schon = a && ausfListe.find(x => neuId(x.id) === t.id && x.st === a.st && (x.ob || '') === (a.ob || ''));
    if (schon) return schon.nr;
    if (!a && nummern[t.id]) return nummern[t.id];
    const alleNr = [...Object.values(nummern), ...ausfListe.map(x => x.nr)].map(Number).filter(n => n > 0);
    const nr = ohne.length ? ohne[0].nr : (!a ? null : String(Math.max(ERSTE_NR - 1, ...alleNr) + 1));
    const num = !a ? { ...nummern, [t.id]: String(Math.max(ERSTE_NR - 1, ...alleNr) + 1) } : nummern;
    const liste = a ? [...ausfListe.filter(x => x.nr !== nr), { nr, id: t.id, st: a.st, ob: a.ob || '' }] : ausfListe;
    try {
      const e = await od.speichereInApp('nummern.json', nummernDatei(num, liste), etag);
      const neuVergeben = a ? !ohne.length : true;
      nummern = num; ausfListe = liste; await db.setze('nummern', nummern); await db.setze('ausfListe', ausfListe); await db.setze('nummernEtag', e); nummernAnwenden();
      const ergebnis = a ? nr : nummern[t.id];
      toast((neuVergeben ? 'Neue Nummer ' : 'Nummer ') + ergebnis + (a ? ' für ' + ausfText(a) : '') + (neuVergeben ? ' vergeben' : ' festgelegt'));
      return ergebnis;
    } catch (e) {
      if (e.status === 412 || e.status === 409) continue;   // gleichzeitig vergeben: neu lesen und nochmal
      if (e.status === 403 || e.status === 401) throw new Error('Neue Nummern kann nur vergeben, wer im Ordner App schreiben darf (Alessandro).');
      throw e;
    }
  }
  throw new Error('Nummer konnte nicht vergeben werden, bitte nochmal versuchen.');
}
// Ausführungen einer Farbe: jede Stärke + Oberfläche einmal (ohne Zubehör)
const ausfuehrungen = t => [...new Map(t.fm.filter(x => !x.e).map(x => [x.st + '|' + x.ob, { st: x.st, ob: x.ob || '' }])).values()].sort((a, b) => a.st - b.st || a.ob.localeCompare(b.ob));
async function etikettErstellen(id, art, wahl) {
  const t = T.find(x => x.id === id), msg = $('d-qrmsg');
  if (!t) return;
  if (!window.jspdf) { msg.textContent = 'PDF-Baustein noch nicht geladen, bitte kurz warten.'; return; }
  const af = ausfuehrungen(t);
  if (!wahl && af.length > 1) {   // erst fragen, welche Ausführung in der Ausstellung hängt
    msg.innerHTML = `<span class="ausf-frage">Welche Ausführung hängt in der Ausstellung?</span><span class="ausf-wahl">${af.map((a, i) => { const n = t.nr.find(z => z.st === a.st && (z.ob || '') === a.ob); return `<button class="chip${n ? ' an' : ''}" data-ausf="${i}" data-art="${art}">${esc(ausfText(a))}${n ? ' · ' + esc(n.nr) : ''}</button>`; }).join('')}</span>`;
    return;
  }
  const a = wahl || (af.length === 1 ? af[0] : null);
  let nr;
  const hatteNr = t.nr.length > 0, vorher = JSON.stringify(t.nr);
  try { msg.textContent = hatteNr ? '' : 'Neue Nummer wird vergeben …'; nr = await nummerFuer(t, a); }
  catch (e) { msg.textContent = e.message; return; }
  if (JSON.stringify(t.nr) !== vorher) detail(id);  // neue Nummer / Ausführung gleich oben anzeigen
  if (art === 'qr' && vl.inv()) vl.bestaetigen(id).then(neu => { if (!neu) return; toast('Inventur: bestätigt'); invNeu(); if ($('dlg').open && $('dlg').dataset.id === id) { const m = $('d-qrmsg').innerHTML; detail(id); $('d-qrmsg').innerHTML = m; } }).catch(e => toast(e.message));  // Etikett gedruckt = Muster hängt da
  else if (art === 'qr' && vl.istRaus(id)) vl.wiederAufnehmen(id).then(() => { toast('Wieder in der Ausstellung'); zeigen(); if ($('dlg').open && $('dlg').dataset.id === id) { const m = $('d-qrmsg').innerHTML; detail(id); $('d-qrmsg').innerHTML = m; } }).catch(() => {});  // neues Etikett = Muster hängt wieder
  const blob = art === 'kb' ? await etikett.kundenblatt(t, nr) : etikett.dymo([{ t, nr }]);
  const name = (art === 'kb' ? 'Kundenblatt Nr. ' : 'QR-Etikett Nr. ') + nr.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf';
  const url = URL.createObjectURL(blob);
  $('d-qrmsg').innerHTML = `<a class="knopf" href="${url}" target="_blank" rel="noopener">${art === 'kb' ? 'Kundenblatt' : 'Etikett'} ansehen / drucken</a> <a class="knopf" href="${url}" download="${esc(name)}">PDF speichern</a> <span class="netto">${art === 'kb' ? 'A4, ohne Hersteller, Namen und Preise.' : 'DYMO 25 × 25 mm (S0929120). Im Druckdialog den DYMO und die Etikettgröße 25 × 25 mm wählen, Skalierung 100 %.'} Nummer ${esc(nr)}.</span>`;
}

async function start() {
  linkMerken();
  const r = await od.nachAnmeldung();
  if (r && r !== 'ok') toast(r);
  const gespeichert = await db.hole('korb');
  kmListe = (await db.hole('kmliste')) || {};
  lieferTarif = (await db.hole('liefertarif')) || null;
  if (gespeichert) { korb = gespeichert.korb || []; Object.assign(opt, gespeichert.opt || {}, { schritt: 0 }); if (!['abholung', 'lieferung'].includes(opt.lief)) opt.lief = /abholung/i.test(opt.lief) ? 'abholung' : 'lieferung'; kunde = kundeUmstellen({ berater: gespeichert.kunde?.berater || '', zeichen: gespeichert.kunde?.zeichen || '' }); opt.lfOrt = ''; if (gespeichert.kunde && Object.keys(gespeichert.kunde).some(k => !['berater', 'zeichen'].includes(k))) korbSpeichern(); }  // alte gespeicherte Kundendaten vom Gerät löschen
  db.loesche('kunden').catch(() => {});  // keine eigene Kundenliste mehr (Kundenstamm nur in NEO)
  const kt = await od.konto();
  if (kt && !kunde.berater) kunde.berater = (kt.name || '').split('||')[0].trim();  // „Alessandro Walz || Marmor-Walz GmbH“ → Name
  bilder = { kopf: await db.hole('kopf'), fuss: await db.hole('fuss') };
  nummern = (await db.hole('nummern')) || {};
  ausfListe = (await db.hole('ausfListe')) || [];
  kontakte = (await db.hole('kontakte')) || {};
  kontoMail = kt?.konto || '';
  await vl.ausCache(); await vl.rausAusCache();
  const kat = await db.hole('katalog');
  if (kat) { vorbereiten(kat); zeigen(); status(`Katalog ${new Date(K.stand).toLocaleDateString('de-DE')}`); $('fr-n').textContent = korb.length || ''; linkOeffnen(); }
  else if (!kt && sessionStorage.getItem(LINK)) kundenseite();
  else leerseite();
  if (kt) abgleich().then(() => merk.umstellen(neuId));
  zusatz.refsLaden(); buero.lagerLaden().then(() => { if ($('dlg').open && $('dlg').dataset.id) detail($('dlg').dataset.id); });
  if (kt) setTimeout(() => buero.startPruefen().catch(e => console.warn('Büro', e)), 4000);  // Erinnerung Nachfassen, nach dem Katalog
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const hatteAlten = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    // neue Version übernommen: einmal neu laden, damit sie sofort sichtbar ist
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteAlten && !window.fkNeu) { window.fkNeu = true; location.reload(); } });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) abgleich(); });
}

// ---------- Ereignisse ----------
// Filter am Handy: Tippen neben die Filterspalte schließt sie (Wunsch 20.12.), ohne dahinter etwas zu öffnen
document.addEventListener('click', e => { if (document.body.classList.contains('fo') && !e.target.closest('.side,#auf-f')) { document.body.classList.remove('fo'); e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener('click', async e => {
  if (e.target.closest('[data-rinfo]')) { e.preventDefault(); rInfo(); return; }
  const kh = e.target.closest('.kachel');
  if (kh || e.target.closest('.chip,#z-start,#z-serien,#alle,#reset')) verleihAnsicht = false;
  if (kh && K) { if (kh.dataset.h) { sel.h.clear(); sel.h.add(kh.dataset.h); } else { sel.s.clear(); sel.s.add(kh.dataset.s); } zeigen(); scrollTo(0, 0); return; }
  const zid = e.target.closest('#z-start,#z-serien,#alle')?.id;
  if (zid && K) { if (zid === 'alle') alleZeigen = true; else { alleZeigen = false; sel.s.clear(); if (zid === 'z-start') sel.h.clear(); } zeigen(); scrollTo(0, 0); return; }
  const c = e.target.closest('.chip');
  if (c && K && c.dataset.k) { const s = sel[c.dataset.k]; s.has(c.dataset.v) ? s.delete(c.dataset.v) : s.add(c.dataset.v); zeigen(); return; }
  if (e.target.closest('#vl-zeile,#vl-zeile2') && K) { verleihAnsicht = true; document.body.classList.remove('fo'); liste(); scrollTo(0, 0); return; }
  if (e.target.closest('#vl-weg')) { verleihAnsicht = false; zeigen(); return; }
  if (e.target.closest('#inv-start')) { $('inv-frage').innerHTML = invFrage(); $('inv-frage').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  if (e.target.closest('#inv-nein')) { $('inv-frage').innerHTML = ''; return; }
  if (e.target.closest('#inv-ja')) { if (await invAktion(() => vl.inventurStarten(), 'Inventur gestartet: alle Muster ungeprüft')) { zeigen(); einstellungen(); } return; }
  if (e.target.closest('#inv-liste')) { $('edlg').open && $('edlg').close(); invListe(); return; }
  const ir = e.target.closest('#inv-raus');
  if (ir && !ir.dataset.sicher) { ir.dataset.sicher = '1'; ir.textContent = `Sicher? ${invOffen().length} Fliesen rausnehmen: nochmal tippen`; return; }  // Schutz gegen versehentliches Tippen
  if (e.target.closest('#inv-raus,#inv-ende')) { const ids = invOffen().map(t => t.id); if (await invAktion(() => vl.inventurBeenden(ids), ids.length ? `Inventur beendet: ${ids.length} Fliesen aus der Ausstellung genommen` : 'Inventur beendet')) zeigen(); return; }
  if (e.target.closest('#inv-abbr')) { if (await invAktion(() => vl.inventurBeenden([]), 'Inventur abgebrochen')) { zeigen(); if ($('edlg').open) einstellungen(); } return; }
  if (e.target.closest('#d-inv')) { const id = $('dlg').dataset.id; if (await invAktion(() => vl.bestaetigen(id), 'Inventur: bestätigt')) { invNeu(); detail(id); } return; }
  const k = e.target.closest('.karte,.fw,.zl,.vl-row,.fk2-kopf[data-id]');  // ganze Farbkarte (Bild + Name) öffnet die erste Ausführung
  if (k) { detail(k.dataset.id); return; }
  const id = e.target.closest('button,label')?.id;
  if (id === 'klapp') { offen.clear(); document.querySelectorAll('#side details').forEach(d => d.open = false); klappText(); return; }
  if (id === 'reset' || id === 'reset2') { alleZeigen = false; offen.clear(); document.querySelectorAll('#side details').forEach(d => d.open = false); FAC.forEach(([x]) => sel[x].clear()); $('q').value = $('pmin').value = $('pmax').value = ''; zeigen(); }
  else if (id === 'ohnef') { FAC.forEach(([x]) => sel[x].clear()); $('pmin').value = $('pmax').value = ''; zeigen(); }
  else if (id === 'mehr') { anzahl += SEITE; liste(); }
  else if (id === 'auf-f') document.body.classList.add('fo');
  else if (id === 'zu-f') document.body.classList.remove('fo');
  else if (id === 'ek-t') ekUmschalten();
  else if (id === 'sp-auf' || id === 'sp-auf3') spracheOeffnen();
  else if (id === 'fr-auf') { if (!K || Date.now() - fdlgZu < 600) return; opt.schritt = 0; $('fdlg').showModal(); korbZeigen(); }
  else if (id === 'status') { (await od.konto()) ? abgleich(true) : einstellungen(); }
  else if (id === 'l-an' || id === 'e-an') od.anmelden();
  else if (id === 'l-einst') einstellungen();
  else if (id === 'e-ab') { await od.abmelden(); einstellungen(); status('Abgemeldet'); }
  else if (id === 'e-neu') { await db.setze('katalogEtag', ''); abgleich(true); }
  else if (id === 'e-lt') {
    const st = tarif().stufen.map((x, i) => { const w = k => parseFloat($('edlg').querySelector(`[data-lt="${k}"][data-i="${i}"]`).value); const bis = w('bis'); return { bis: bis > 0 ? bis : null, name: bis > 0 ? 'bis ' + kurz(bis) + ' kg' : 'darüber', grund: w('grund') || 0, km: w('km') || 0 }; });
    lieferTarif = { stufen: st.sort((a, b) => (a.bis ?? Infinity) - (b.bis ?? Infinity)) }; await db.setze('liefertarif', lieferTarif); toast('Lieferpreise gespeichert'); einstellungen();
  }
  else if (id === 'e-lt0') { lieferTarif = null; await db.setze('liefertarif', null); toast('Lieferpreise zurückgesetzt'); einstellungen(); }
  else if (id === 'e-save') { od.setzeKonfig({ clientId: $('e-cid').value, mandant: $('e-man').value, ordnerLink: $('e-link').value }); toast('Gespeichert'); einstellungen(); if (!K) leerseite(); }
  else if (id === 'ezu') $('edlg').close();
  else if (id === 'nav-kat' || id === 'nav-aus') { $('dlg').open && $('dlg').close(); $('fdlg').open && $('fdlg').close(); alleZeigen = false; verleihAnsicht = false; nurMuster = id === 'nav-aus'; document.body.classList.toggle('aus', nurMuster); sel.s.clear(); sel.h.clear(); zeigen(); scrollTo(0, 0); navAktiv(id); }
  else if (id === 'nav-ang') { $('fr-auf').click(); }
  else if (id === 'nav-verl') verlegungOeffnen();
  else if (id === 'nav-buero') { $('dlg').open && $('dlg').close(); $('fdlg').open && $('fdlg').close(); navAktiv('nav-buero'); buero.oeffnen(); }
  else if (id === 'foto-auf') zusatz.fotoStart();
  else if (id === 'sonder-weg') { zeigen(); scrollTo(0, 0); }
  else if (id === 'nav-einst') einstellungen();
  const th = e.target.closest('[data-theme-w]');
  if (th) { const v = th.dataset.themeW; v === 'auto' ? localStorage.removeItem('theme') : localStorage.setItem('theme', v); v === 'auto' ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', v); document.querySelectorAll('[data-theme-w]').forEach(b => b.classList.toggle('an', b === th)); }
});
// Verlegerechner (eigenes Fenster, js/verlegung.js)
function verlegungOeffnen() {
  $('dlg').open && $('dlg').close(); $('fdlg').open && $('fdlg').close();
  verlegung.binden();
  verlegung.oeffnen({ fliesen: () => T, bilder: () => bilder, od, db, toast, esc, eur, ekUmschalten });
  navAktiv('nav-verl');
}
$('vdlg').addEventListener('close', () => navAktiv(nurMuster ? 'nav-aus' : 'nav-kat'));
function navAktiv(id) { document.querySelectorAll('.ln').forEach(b => b.classList.toggle('an', b.id === id)); }
document.addEventListener('toggle', e => { const d = e.target; if (d.matches?.('details.f')) { d.open ? offen.add(d.dataset.k) : offen.delete(d.dataset.k); } if (d.closest?.('#side')) klappText(); }, true);
// „Alle zuklappen“ nur zeigen, wenn eine Filtergruppe offen ist
function klappText() { const b = $('klapp'); if (b) b.hidden = !document.querySelector('#side details[open]'); }
klappText();
document.addEventListener('change', async e => {
  if (e.target.id === 'sort') { anzahl = SEITE; liste(); }
  if (e.target.id === 'e-datei' && e.target.files[0]) {
    try { const kat = JSON.parse(await e.target.files[0].text()); if (!kat.fliesen) throw new Error(); await db.setze('katalog', kat); vorbereiten(kat); zeigen(); toast('Katalog geladen'); $('edlg').close(); }
    catch { toast('Das ist keine Katalog-Datei.'); }
  }
});
['q', 'pmin', 'pmax'].forEach(i => $(i).addEventListener('input', () => K && zeigen()));
// WALZ-Logo: zur Startseite, alle Filter zurücksetzen und zuklappen
$('logo').addEventListener('click', () => {
  $('dlg').open && $('dlg').close(); $('fdlg').open && $('fdlg').close();
  alleZeigen = false; verleihAnsicht = false; nurMuster = false; document.body.classList.remove('aus');
  offen.clear(); document.querySelectorAll('#side details').forEach(d => d.open = false);
  FAC.forEach(([x]) => sel[x].clear()); $('q').value = $('pmin').value = $('pmax').value = '';
  if (K) zeigen(); scrollTo(0, 0); $('inhalt') && ($('inhalt').scrollTop = 0); navAktiv('nav-kat');
});
$('mu').addEventListener('change', e => { nurMuster = e.target.checked; verleihAnsicht = false; if (K) { zeigen(); scrollTo(0, 0); } });

$('nrf').addEventListener('submit', e => K && nummernSuche(e));
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
  nrArt = b.dataset.art;
  document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('an', x === b));
  $('nr').placeholder = nrArt === 'Fliese' ? 'z. B. W12' : 'z. B. 7';
  $('nr').placeholder = nrArt === 'Fliese' ? 'W12, S3 oder 11 F' : 'Nr. der Terrassenplatte'; $('nrmsg').textContent = '';
  $('nr').focus();
}));

$('dlg').addEventListener('click', e => {
  if (e.target === $('dlg') || e.target.closest('#dzu')) { $('dlg').close(); return; }
  const tz = T.find(x => x.id === $('dlg').dataset.id);
  if (tz && zusatz.detailKlick(e, tz)) return;
  if (tz && e.target.closest('#d-raum')) { raum.oeffnen(tz); return; }
  const g = e.target.closest('[data-gross]');
  if (g) { bildGross(g.dataset.gross, g.dataset.i); return; }
  const a = e.target.closest('.inkorb');
  if (a) {
    const id = $('dlg').dataset.id, i = +a.dataset.i, inp = $('dlg').querySelector(`.mq[data-i="${i}"]`), fm0 = () => T.find(x => x.id === id).fm[i];
    const m2 = Math.max(0.01, parseFloat((inp.value || '').replace(',', '.')) || (fm0().e ? 1 : 10));
    const k = korb.find(x => x.id === id && x.i === i);
    const fm = T.find(x => x.id === id).fm[i];
    if (k) k.m2 = aufKarton(fm, k.m2 + m2); else korb.push({ id, i, m2: aufKarton(fm, m2) });
    const neu = (k || korb[korb.length - 1]).m2;
    a.textContent = '✓ ' + neu.toLocaleString('de-DE') + ' ' + ein(fm); a.classList.add('drin'); inp.value = '';
    angebotsNr = ''; korbSpeichern();
  }
  if (e.target.closest('#d-qr')) etikettErstellen($('dlg').dataset.id, 'qr');
  const aw = e.target.closest('[data-ausf]');
  if (aw) { const id = $('dlg').dataset.id, t = T.find(x => x.id === id); etikettErstellen(id, aw.dataset.art, ausfuehrungen(t)[+aw.dataset.ausf]); }
  if (e.target.closest('#d-kb')) etikettErstellen($('dlg').dataset.id, 'kb');
  if (e.target.closest('#d-vl')) { const t = T.find(x => x.id === $('dlg').dataset.id); $('d-vlform').innerHTML = vlForm(t); $('d-vlform').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('vl-form').kunde.focus(); }
  if (e.target.closest('#vl-ab')) $('d-vlform').innerHTML = '';
  if (e.target.closest('#d-raus')) { $('d-vlform').innerHTML = `<form class="vl-form" id="raus-form"><b>Aus der Ausstellung nehmen</b><p class="m" style="color:var(--muted);margin:0 0 10px">Die Nummer bleibt erhalten. Die Fliese erscheint dann nicht mehr unter „Ausstellung“ und kann nicht mehr verliehen werden.</p><div class="formular"><label class="fk breit"><span>Grund (freiwillig)</span><input name="grund" placeholder="z. B. Fliese ausgelaufen, Muster beschädigt"></label></div><div class="kn"><button class="knopf an">Rausnehmen</button><button type="button" class="knopf" id="vl-ab">Abbrechen</button></div><p class="m" id="vl-msg"></p></form>`; $('d-vlform').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  if (e.target.closest('#d-wieder')) { const id = $('dlg').dataset.id; vlAktion(() => vl.wiederAufnehmen(id), id).then(() => zeigen()); }
  const va = e.target.closest('[data-vl]');
  if (va) { const id = $('dlg').dataset.id; vlAktion(() => va.dataset.vl === 'zurueck' ? vl.zurueck(va.dataset.vlid) : vl.verlaengern(va.dataset.vlid), id); }
  if (e.target.closest('#d-fr,#d-korb')) { $('dlg').close(); opt.schritt = 0; $('fdlg').showModal(); korbZeigen(); }
});
$('dlg').addEventListener('submit', async e => {
  if (e.target.id === 'raus-form') { e.preventDefault(); const id = $('dlg').dataset.id; await vlAktion(() => vl.rausNehmen(id, e.target.grund.value.trim()), id); zeigen(); return; }
  if (e.target.id !== 'vl-form') return;
  e.preventDefault();
  const f = e.target, id = $('dlg').dataset.id, t = T.find(x => x.id === id), kt = await od.konto();
  const daten = { fid: id, nr: t.nr[0].nr, fliese: t.s + ' ' + t.n, kunde: f.kunde.value.trim(), tel: f.tel.value.trim(), mail: f.mail.value.trim(), bis: f.bis.value, berater: f.berater.value.trim(), beraterMail: kt?.konto || '' };
  f.querySelector('button').disabled = true;
  try { await vl.verleihen(daten); toast('Muster Nr. ' + daten.nr + ' verliehen bis ' + vl.datum(daten.bis)); vlZeile(); detail(id); liste(); }
  catch (err) { $('vl-msg').textContent = err.message; f.querySelector('button').disabled = false; }
});
$('fdlg').addEventListener('click', e => {
  if (e.target === $('fdlg') || e.target.closest('#fzu')) { $('fdlg').close(); return; }
  const w = e.target.closest('[data-weg]');
  const li = e.target.closest('[data-liste]'); if (li) { delete korb[+li.dataset.liste].vkn; delete korb[+li.dataset.liste].vkb; angebotsNr = ''; korbSpeichern(); korbZeigen(); return; }
  if (w) { korb.splice(+w.dataset.weg, 1); angebotsNr = ''; korbSpeichern(); korbZeigen(); return; }
  const st = e.target.closest('[data-step]');
  if (st && !st.disabled) { opt.schritt = +st.dataset.step; korbZeigen(); $('fdlg').querySelector('.d-body').scrollTop = 0; return; }
  if (e.target.closest('#leeren')) { korb = []; opt.frNetto = null; opt.mengeKunde = null; angebotsNr = ''; korbSpeichern(); korbZeigen(); }
  if (e.target.closest('#pdf')) pdfErstellen();
  const zb = e.target.closest('[data-zub]'); if (zb) { zubehoer.oeffnen(+zb.dataset.zub); return; }
  if (e.target.closest('#vorl-auf')) { $('vorl-form').hidden = false; $('vorl-name').focus(); return; }
  if (e.target.closest('#vorl-ok')) { const b = e.target.closest('#vorl-ok'); b.disabled = true; buero.vorlageSpeichern($('vorl-name').value, korb, opt).then(() => { toast('Vorlage gespeichert (Büro › Vorlagen)'); $('vorl-form').hidden = true; }).catch(err => toast(err instanceof od.AnmeldungNoetig ? 'Für Vorlagen bitte anmelden.' : err.message)).finally(() => { b.disabled = false; }); return; }
  if (e.target.closest('#sp-auf2')) { $('fdlg').close(); spracheOeffnen(); }
});
$('fdlg').addEventListener('change', async e => {
  const g = e.target;
  if (g.id === 'o-einzel') opt.einzel = g.checked; else if (g.id === 'o-pav') opt.pavullo = g.checked; else if (g.id === 'o-zeit') opt.zeit = g.checked; else if (g.id === 'o-avis') opt.avis = g.checked; else if (g.id === 'o-fa') opt.frMit = g.checked; else if (g.name === 'mk') opt.mengeKunde = g.value === 'ja';
  else if (g.name === 'bez') { opt.bez = g.value; localStorage.setItem('angBez', g.value); }
  else if (g.id === 'o-bb') { opt.bildblatt = g.checked; localStorage.setItem('angBild', g.checked ? '1' : '0'); }
  else if (g.id === 'o-refs') opt.refs = g.checked;
  else if (g.id === 'o-ann') { opt.annehmen = g.checked; localStorage.setItem('angAnn', g.checked ? '1' : '0'); }
  else if (g.id === 'o-fb') opt.frNetto = parseFloat(g.value) || 0; else if (g.id === 'tz') opt.treibstoff = parseFloat(g.value) || 0;
  else if (g.dataset.n != null) { const k = korb[+g.dataset.n], fm = posAus(k).fm; k.m2 = fm ? aufKarton(fm, Math.max(0, parseFloat(g.value) || 0)) : Math.max(0, parseFloat(g.value) || 0); opt.frNetto = null; }
  else if (g.dataset.vkn != null) { const v = parseFloat(g.value), k = korb[+g.dataset.vkn]; delete k.vkb; k.vkn = v > 0 ? Math.round(v * 100) / 100 : undefined; angebotsNr = ''; }
  else if (g.dataset.vkb != null) { const v = parseFloat(g.value), k = korb[+g.dataset.vkb]; delete k.vkn; k.vkb = v > 0 ? Math.round(v * 100) / 100 : undefined; angebotsNr = ''; }
  else if (g.dataset.raum != null) { korb[+g.dataset.raum].raum = g.value.trim(); angebotsNr = ''; }
  else if (g.name === 'lief') { opt.lief = g.value; angebotsNr = ''; }
  else if (g.name === 'lfart') { opt.lfManuell = g.value === 'hand'; angebotsNr = ''; }
  else if (g.id === 'lf-betrag') { opt.lfBetrag = Math.max(0, parseFloat(g.value) || 0); angebotsNr = ''; }
  else if (g.id === 'lf-ort') { opt.lfOrt = g.value.trim(); if (!kunde.ort && !kunde.plz) { kunde.plz = plzAus(opt.lfOrt); kunde.ort = angebot.ortOhnePlz(opt.lfOrt); } opt.km = kmListe[plzAus(opt.lfOrt)] ?? null; angebotsNr = ''; }
  else if (g.id === 'lf-km') { const v = parseFloat(g.value); opt.km = v > 0 ? Math.round(v) : null; const plz = plzAus(opt.lfOrt || angebot.plzOrt(kunde)); if (plz && opt.km) { kmListe[plz] = opt.km; db.setze('kmliste', kmListe); } angebotsNr = ''; }
  else if (g.dataset.auf != null) { const k = korb[+g.dataset.auf], fm = posAus(k).fm, v = parseFloat(g.value); delete k.vkb; if (fm) k.vkn = Math.round((fm.ek + (v || 0)) * 100) / 100; angebotsNr = ''; }
  else if (g.dataset.marge != null) { const k = korb[+g.dataset.marge], fm = posAus(k).fm, m = parseFloat(g.value); delete k.vkb; if (fm && m < 100) k.vkn = Math.round(fm.ek / (1 - (m || 0) / 100) * 100) / 100; angebotsNr = ''; }
  else if (g.dataset.k === 'lief') opt.lief = g.value;
  else if (g.dataset.k) {
    kunde[g.dataset.k] = g.value;
    g.closest('.fk')?.classList.remove('fehlt');
    if (g.dataset.k === 'art') { if (g.value === 'firma' && kunde.anrede === 'Familie') kunde.anrede = ''; if (g.value === 'privat' && !kunde.anrede) kunde.anrede = 'Familie'; setTimeout(korbZeigen); }
    korbSpeichern();
    return;
  } else return;
  korbSpeichern(); setTimeout(korbZeigen);
});

// ---------- Zusätze (Merkliste, Vergleich, Ähnliche, Fotosuche, Raum, Zubehör, Büro, Lager, Projektfotos) ----------
const abWert = t => { const v = t.fm.filter(x => !x.e).map(x => x.vk); return v.length ? Math.min(...v) : 0; };
const C = {
  T: () => T, K: () => K, esc, eur, mm, menge, such, toast, od, db, vl, detail, tBild, bildTag, bilderLaden, bildUrl, muster,
  musterFarbe: t => COL[t.farbe] || '#8f8a84', abWert, best, marge, imMuster, nrText, kontakte: () => kontakte, bilder: () => bilder,
  korb: () => korb, korbHinzu, korbUebernehmen, istBesitzer: od.istBesitzer, berater: () => String(kunde.berater || '').split('||')[0].trim(), sonderListe,
  lager: { fuer: buero.lagerFuer }, lagerOeffnen: () => { $('dlg').open && $('dlg').close(); buero.oeffnen('lager'); },
  xKlick: e => buero.klick(e) || zubehoer.klick(e) || raum.klick(e), xAenderung: e => buero.aenderung(e) || zubehoer.aenderung(e) || raum.aenderung(e),
};
zusatz.binden(C); buero.binden(C); raum.binden(C); zubehoer.binden(C);
$('xdlg').addEventListener('close', () => { if (!$('fdlg').open && !$('vdlg').open) navAktiv(nurMuster ? 'nav-aus' : 'nav-kat'); if ($('fdlg').open) korbZeigen(); });
start();
// Farbkarte per Tastatur öffnen (Enter/Leertaste)
document.addEventListener('keydown', e => { const k = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.fk2-kopf[data-id]'); if (k) { e.preventDefault(); detail(k.dataset.id); } });
// EK ein-/ausblenden: Knopf oben in der Leiste und im Fenster „Angebot erstellen“ (Wunsch 19.12.), beide zeigen denselben Stand
function ekUmschalten() {
  const o = document.body.classList.toggle('ohne-ek');
  document.querySelectorAll('#ek-t,.ek-t2').forEach(b => { b.textContent = o ? 'EK ausgeblendet' : 'EK sichtbar'; b.classList.toggle('an', o); });
}
$('fdlg').addEventListener('click', e => { if (e.target.closest('.ek-t2')) ekUmschalten(); });
// iPhone: das X liegt über „+ Angebot“. Safari reicht den Tipp nach dem Schließen manchmal dorthin weiter und öffnet das Fenster sofort wieder.
// Deshalb kurz nach dem Schließen nicht wieder öffnen (Fehler 20.12.: „ich komm nicht mehr raus“).
let fdlgZu = 0;
$('fdlg').addEventListener('close', () => { fdlgZu = Date.now(); });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-rinfo]')) { e.preventDefault(); rInfo(); } });
