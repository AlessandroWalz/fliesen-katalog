// „Büro“: alles nach dem Angebot.
//  Angebote   Liste der eigenen Angebote (Status, Nachfassen nach X Tagen, kopieren, ändern, Bestellung)
//  Vorlagen   Warenkörbe ohne Kunde (z. B. „Standardbad“), in den Warenkorb übernehmen
//  Auswertung Zahlen je Zeitraum, je Hersteller, Top-Fliesen, Tipps für die Ausstellung
//  Lager      eigene Restposten mit Sonderpreis (Datei App/lager.json, pflegt der Besitzer des App-Ordners)
// Angebots-Daten liegen nur im eigenen Firmen-OneDrive („MW Fliesen-Angebote/Daten“), wie die PDFs. Im Browser werden
// sie nur im Arbeitsspeicher gehalten, nicht gespeichert (Vorgabe Rico: Kundendaten nicht im Browser).
import { xOeffnen, xZu, FIRMA } from './zusatz.js';

let C;
const $ = id => document.getElementById(id);
const DATEN = 'Daten', VORL = 'Vorlagen';
const heute = () => new Date().toISOString().slice(0, 10);
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const datum = d => d ? new Date(d).toLocaleDateString('de-DE') : '';
const dateiName = nr => String(nr).replace(/[\\/:*?"<>|]+/g, '-') + '.json';
export const nachfassTage = () => Math.max(1, +localStorage.getItem('nachfassTage') || 14);

let tab = 'ang', angebote = null, ladeFehler = '', zeitraum = localStorage.getItem('ausw') || '365', filterStatus = 'alle';
export function binden(k) { C = k; }

// ---------- Angebot nach dem PDF ablegen ----------
// daten: { nr, datum, pdf, kunde, berater, korb, opt, r } (r = rechnen())
export async function angebotSichern(d) {
  const r = d.r;
  const pos = r.pos.map(p => ({ id: p.z ? null : p.t.id, i: p.z ? null : p.i, z: p.z || undefined, h: p.t.h, s: p.t.s, n: p.t.n, f: p.fm.f, st: p.fm.st, ob: p.fm.ob || '', code: p.fm.code || '', e: p.fm.e || 'm²',
    typ: p.fm.typ || '', m2: p.m2, vkn: Math.round(p.vkn * 100) / 100, ek: p.fm.ek, kg: Math.round(p.kg), m2krt: p.fm.m2krt || null, platte: !!p.fm.platte, raum: p.raum || '' }));
  const alt = angebote?.find(a => a.nr === d.nr);
  const j = {
    format: 'fliesen-angebot', version: 1, nr: d.nr, datum: d.datum.toISOString(), pdf: d.pdf, berater: d.berater || '', kunde: d.kunde, korb: d.korb, opt: d.opt,
    summe: { netto: r.a.netto, brutto: r.ges, ek: r.ek, ertrag: Math.round((r.a.netto - r.ek) * 100) / 100, m2: r.m2, fracht: r.frNetto },
    pos, status: alt?.status || 'offen', nachfassen: alt?.nachfassen || plus(heute(), nachfassTage()), verlauf: [...(alt?.verlauf || []), { datum: heute(), text: alt ? 'PDF neu erstellt' : 'Angebot erstellt' }],
    bestellt: alt?.bestellt || {},
  };
  await C.od.eigenSpeichern(DATEN, dateiName(d.nr), JSON.stringify(j));
  if (angebote) { angebote = [j, ...angebote.filter(a => a.nr !== j.nr)]; }
  nav();
}

// ---------- Laden (alle Angebote, 6 gleichzeitig) ----------
export async function laden(immer = false) {
  if (angebote && !immer) return angebote;
  if (!(await C.od.konto())) { ladeFehler = 'Für die Angebotsliste bitte anmelden (Einstellungen).'; return (angebote = []); }
  try {
    const dateien = await C.od.eigenListe(DATEN), aus = [];
    for (let i = 0; i < dateien.length; i += 6) {
      await Promise.all(dateien.slice(i, i + 6).map(async f => { try { const j = await C.od.eigenLaden(DATEN, f.name); if (j?.format === 'fliesen-angebot') aus.push(j); } catch (e) { console.warn(f.name, e); } }));
    }
    angebote = aus.sort((a, b) => String(b.datum).localeCompare(a.datum)); ladeFehler = '';
  } catch (e) { ladeFehler = 'Angebote konnten nicht geladen werden: ' + e.message; angebote = []; }
  nav();
  return angebote;
}
export const nachfassen = () => (angebote || []).filter(a => a.status === 'offen' && a.nachfassen && a.nachfassen <= heute());
function nav() { const b = $('nav-buero'); if (!b) return; const n = nachfassen().length; b.querySelector('.ln-n')?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<span class="ln-n">${n}</span>`); }
// Beim Start (angemeldet): im Hintergrund laden und an überfällige Angebote erinnern
export async function startPruefen() {
  await laden(true);
  const n = nachfassen().length;
  if (n) C.toast(`${n} Angebot${n === 1 ? '' : 'e'} zum Nachfassen (Büro)`);
}
async function aendern(nr, fn) {
  const a = angebote.find(x => x.nr === nr); if (!a) return;
  fn(a); await C.od.eigenSpeichern(DATEN, dateiName(nr), JSON.stringify(a)); nav();
}

// ---------- Fenster ----------
export async function oeffnen(t) {
  if (t) tab = t;
  zeigen();
  if (tab !== 'lager' && tab !== 'vorl' && !angebote) { await laden(); zeigen(); }
  if (tab === 'vorl' && !vorlagen) { await vorlagenLaden(); zeigen(); }
}
const TABS = [['ang', 'Angebote'], ['vorl', 'Vorlagen'], ['ausw', 'Auswertung'], ['lager', 'Lager']];
function zeigen() {
  const inhalt = tab === 'ang' ? angListe() : tab === 'vorl' ? vorlListe() : tab === 'ausw' ? auswertung() : lagerListe();
  xOeffnen(`<h2>Büro</h2><div class="steps b-tabs">${TABS.map(([k, l]) => `<button data-btab="${k}" class="${k === tab ? 'an' : ''}">${l}${k === 'ang' && nachfassen().length ? ` <span class="b-n">${nachfassen().length}</span>` : ''}</button>`).join('')}</div>${inhalt}`, 'buero');
}
export function klick(e) {
  const b = e.target.closest('[data-btab]'); if (b) { oeffnen(b.dataset.btab); return true; }
  const a = e.target.closest('[data-ang]'); if (a) { angAktion(a.dataset.ang, a.dataset.nr); return true; }
  if (e.target.closest('#b-neu')) { laden(true).then(zeigen); C.toast('Wird neu geladen …'); return true; }
  const v = e.target.closest('[data-vorl]'); if (v) { vorlAktion(v.dataset.vorl, v.dataset.name); return true; }
  const l = e.target.closest('[data-lager]'); if (l) { lagerAktion(l.dataset.lager, l.dataset.nr); return true; }
  const bs = e.target.closest('[data-best]'); if (bs) { bestAktion(bs.dataset.best, bs.dataset.h); return true; }
  const s = e.target.closest('[data-such-lager]'); if (s) { lagerFliese = s.dataset.suchLager; lagerFormIdx = 0; zeigeLagerForm(); return true; }
  return false;
}
export function aenderung(e) {
  const g = e.target;
  if (g.id === 'b-tage') { localStorage.setItem('nachfassTage', Math.max(1, +g.value || 14)); zeigen(); return true; }
  if (g.id === 'b-zeit') { zeitraum = g.value; localStorage.setItem('ausw', g.value); zeigen(); return true; }
  if (g.id === 'b-stat') { filterStatus = g.value; zeigen(); return true; }
  if (g.id === 'lf-such') { lagerSuche(g.value); return true; }
  return false;
}
document.addEventListener('input', e => { if (e.target.id === 'lf-such') lagerSuche(e.target.value); });

// ---------- Angebote ----------
const STATUS = { offen: 'offen', angenommen: 'angenommen', abgelehnt: 'abgelehnt' };
function angListe() {
  if (!angebote) return '<p class="leer">Angebote werden geladen …</p>';
  const ls = angebote.filter(a => filterStatus === 'alle' || (filterStatus === 'nach' ? nachfassen().includes(a) : a.status === filterStatus));
  return `${ladeFehler ? `<p class="v-warn">${C.esc(ladeFehler)}</p>` : ''}<div class="b-leiste"><label>Zeigen <select id="b-stat">${[['alle', 'Alle'], ['nach', 'Zum Nachfassen'], ['offen', 'Offen'], ['angenommen', 'Angenommen'], ['abgelehnt', 'Abgelehnt']].map(([v, l]) => `<option value="${v}" ${v === filterStatus ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Nachfassen nach <input id="b-tage" type="number" min="1" value="${nachfassTage()}"> Tagen</label><button class="knopf" id="b-neu">Neu laden</button></div>
  <p class="m">Alle Angebote, die du als PDF erstellt hast (aus deinem OneDrive „MW Fliesen-Angebote“). Neue Angebote kommen automatisch dazu.</p>
  ${ls.length ? `<div class="b-liste">${ls.map(angZeile).join('')}</div>` : '<p class="leer">Keine Angebote.</p>'}`;
}
function angZeile(a) {
  const k = a.kunde || {}, name = k.art === 'firma' ? k.firmenname : [k.vorname, k.nachname].filter(Boolean).join(' ');
  const ue = a.status === 'offen' && a.nachfassen <= heute(), tage = Math.floor((Date.now() - Date.parse(a.datum)) / 864e5);
  const hs = [...new Set(a.pos.filter(p => p.id).map(p => p.h))];
  return `<div class="b-z${ue ? ' ue' : ''}"><div class="b-k"><b>${C.esc(a.nr)}</b> <span class="b-st ${a.status}">${STATUS[a.status] || a.status}</span>${ue ? ' <span class="b-st ue">nachfassen</span>' : ''}<span class="m">${datum(a.datum)} · vor ${tage} Tag${tage === 1 ? '' : 'en'}${a.berater ? ' · ' + C.esc(String(a.berater).split('||')[0]) : ''}</span></div>
  <div class="b-t"><b>${C.esc(name || '–')}</b><span>${C.esc([k.plz, k.ort].filter(Boolean).join(' '))}${k.betreff ? ' · ' + C.esc(k.betreff) : ''}</span><span>${a.pos.length} Position${a.pos.length === 1 ? '' : 'en'} · ${C.esc(hs.join(', '))} · ${C.menge(a.summe.m2)} m²</span></div>
  <div class="b-s"><b>${C.eur(a.summe.brutto)}</b><span class="m">${C.eur(a.summe.netto)} netto</span><span class="m ek">Ertrag ${C.eur(a.summe.ertrag)}</span></div>
  <div class="b-kn">${a.status !== 'angenommen' ? `<button class="knopf an" data-ang="angenommen" data-nr="${C.esc(a.nr)}">Angenommen</button>` : ''}${a.status === 'offen' ? `<button class="knopf" data-ang="nachgefasst" data-nr="${C.esc(a.nr)}">Nachgefasst</button><button class="knopf" data-ang="abgelehnt" data-nr="${C.esc(a.nr)}">Abgelehnt</button>` : `<button class="knopf" data-ang="offen" data-nr="${C.esc(a.nr)}">Wieder offen</button>`}
  ${a.status === 'angenommen' ? `<button class="knopf" data-ang="bestellung" data-nr="${C.esc(a.nr)}">Bestellung${Object.keys(a.bestellt || {}).length ? ' ✓' : ''}</button>` : ''}<button class="knopf" data-ang="kopie" data-nr="${C.esc(a.nr)}" title="Gleiche Fliesen und Mengen, neuer Kunde">Kopieren</button><button class="knopf" data-ang="aendern" data-nr="${C.esc(a.nr)}" title="Gleicher Kunde, neue Fassung">Ändern</button><button class="knopf leise" data-ang="pdf" data-nr="${C.esc(a.nr)}">PDF</button></div>
  ${a.verlauf?.length > 1 ? `<p class="m b-verl">${a.verlauf.slice(-3).map(v => datum(v.datum) + ' ' + C.esc(v.text)).join(' · ')}</p>` : ''}</div>`;
}
async function angAktion(was, nr) {
  const a = angebote.find(x => x.nr === nr); if (!a) return;
  try {
    if (['angenommen', 'abgelehnt', 'offen'].includes(was)) {
      await aendern(nr, x => { x.status = was; if (was === 'offen') x.nachfassen = plus(heute(), nachfassTage()); x.verlauf = [...(x.verlauf || []), { datum: heute(), text: was === 'offen' ? 'wieder offen' : was }]; });
      zeigen(); return;
    }
    if (was === 'nachgefasst') { await aendern(nr, x => { x.nachfassen = plus(heute(), nachfassTage()); x.verlauf = [...(x.verlauf || []), { datum: heute(), text: 'nachgefasst' }]; }); C.toast('Nächste Erinnerung am ' + datum(a.nachfassen)); zeigen(); return; }
    if (was === 'kopie' || was === 'aendern') { xZu(); C.korbUebernehmen({ korb: a.korb, opt: a.opt, kunde: was === 'aendern' ? a.kunde : null }); C.toast(was === 'kopie' ? 'Kopiert. Bitte neuen Kunden eintragen.' : 'Angebot geladen. Es bekommt eine neue Nummer.'); return; }
    if (was === 'pdf') { const u = await C.od.angebotLink(a.pdf); u ? window.open(u, '_blank', 'noopener') : C.toast('PDF nicht gefunden'); return; }
    if (was === 'bestellung') { bestNr = nr; bestellungZeigen(); }
  } catch (e) { C.toast('Fehler: ' + e.message); }
}

// ---------- Vorlagen ----------
let vorlagen = null;
async function vorlagenLaden() {
  if (!(await C.od.konto())) { vorlagen = []; return; }
  try { vorlagen = await Promise.all((await C.od.eigenListe(VORL)).map(async f => ({ name: f.name.replace(/\.json$/, ''), d: await C.od.eigenLaden(VORL, f.name) }))); }
  catch (e) { console.warn(e); vorlagen = []; }
}
export async function vorlageSpeichern(name, korb, opt) {
  name = String(name || '').trim().replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 50);
  if (!name) throw new Error('Bitte einen Namen eingeben');
  const o = { frMit: opt.frMit, lief: opt.lief, bez: opt.bez, bildblatt: opt.bildblatt };
  await C.od.eigenSpeichern(VORL, name + '.json', JSON.stringify({ format: 'fliesen-vorlage', name, datum: heute(), korb: korb.map(k => ({ ...k })), opt: o }));
  vorlagen = null;
}
function vorlListe() {
  if (!vorlagen) return '<p class="leer">Vorlagen werden geladen …</p>';
  return `<p class="m">Vorlagen sind Warenkörbe ohne Kunde, z. B. „Standardbad“ mit Fliese, Sockel, Kleber und Fuge. Anlegen: im Warenkorb unten „Als Vorlage speichern“.</p>
  ${vorlagen.length ? `<div class="b-liste">${vorlagen.map(v => { const n = v.d?.korb?.length || 0; return `<div class="b-z"><div class="b-t"><b>${C.esc(v.name)}</b><span>${n} Position${n === 1 ? '' : 'en'} · ${C.esc((v.d?.korb || []).map(k => k.z ? k.z.name : (C.T().find(t => t.id === k.id)?.n || '?')).slice(0, 4).join(', '))}${n > 4 ? ' …' : ''}</span></div><div class="b-kn"><button class="knopf an" data-vorl="nimm" data-name="${C.esc(v.name)}">In den Warenkorb</button><button class="knopf" data-vorl="dazu" data-name="${C.esc(v.name)}">Zum Warenkorb dazu</button><button class="knopf leise" data-vorl="weg" data-name="${C.esc(v.name)}">Löschen</button></div></div>`; }).join('')}</div>` : '<p class="leer">Noch keine Vorlagen.</p>'}`;
}
async function vorlAktion(was, name) {
  const v = vorlagen.find(x => x.name === name); if (!v) return;
  if (was === 'weg') {
    const b = document.querySelector(`[data-vorl="weg"][data-name="${CSS.escape(name)}"]`);
    if (b && b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen?'; return; }
    await C.od.eigenLoeschen(VORL, name + '.json'); vorlagen = vorlagen.filter(x => x !== v); zeigen(); return;
  }
  xZu(); C.korbUebernehmen({ korb: v.d.korb, opt: v.d.opt, kunde: null, dazu: was === 'dazu' }); C.toast(`Vorlage „${name}“ übernommen`);
}

// ---------- Auswertung ----------
function auswertung() {
  if (!angebote) return '<p class="leer">Wird geladen …</p>';
  const ab = zeitraum === 'alle' ? '' : plus(heute(), -(+zeitraum));
  const ls = angebote.filter(a => !ab || a.datum.slice(0, 10) >= ab), an = ls.filter(a => a.status === 'angenommen'), ent = ls.filter(a => a.status !== 'offen');
  const sum = (l, f) => l.reduce((s, a) => s + (f(a) || 0), 0);
  const quote = ent.length ? Math.round(an.length / ent.length * 100) : null;
  const jeH = {}, jeF = {};
  for (const a of ls) for (const p of a.pos) {
    if (!p.id) continue;
    const h = (jeH[p.h] ||= { n: new Set(), m2: 0, netto: 0, ertrag: 0, an: 0 });
    h.n.add(a.nr); if (p.e === 'm²') h.m2 += p.m2; h.netto += p.m2 * p.vkn; h.ertrag += p.m2 * (p.vkn - p.ek); if (a.status === 'angenommen') h.an += p.m2 * p.vkn;
    const f = (jeF[p.id] ||= { n: new Set(), m2: 0, an: 0 }); f.n.add(a.nr); if (p.e === 'm²') f.m2 += p.m2; if (a.status === 'angenommen') f.an++;
  }
  const T = C.T(), tf = id => T.find(t => t.id === id);
  const top = Object.entries(jeF).sort((a, b) => b[1].n.size - a[1].n.size || b[1].m2 - a[1].m2).slice(0, 10);
  const angebotIds = new Set(Object.keys(jeF));
  const ausst = T.filter(t => C.imMuster(t));
  const nie = ausst.filter(t => !angebotIds.has(t.id));
  const ohneMuster = Object.entries(jeF).filter(([id]) => { const t = tf(id); return t && !C.imMuster(t); }).sort((a, b) => b[1].n.size - a[1].n.size).slice(0, 8);
  const gesehen = Object.entries(JSON.parse(localStorage.getItem('gesehen') || '{}')).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const vlZahl = {}; for (const e of C.vl.alle()) if (!ab || (e.von || e.datum || '') >= ab) vlZahl[e.fid] = (vlZahl[e.fid] || 0) + 1;
  const vlTop = Object.entries(vlZahl).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const name = id => { const t = tf(id); return t ? `<button class="link" data-oeffne="${C.esc(id)}">${C.esc(t.s)} ${C.esc(t.n)}</button>` : C.esc(id); };
  const nrv = t => C.nrText(t);
  return `<div class="b-leiste"><label>Zeitraum <select id="b-zeit">${[['30', 'Letzte 30 Tage'], ['90', 'Letzte 3 Monate'], ['365', 'Letzte 12 Monate'], ['alle', 'Alles']].map(([v, l]) => `<option value="${v}" ${v === zeitraum ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <p class="m">Aus deinen eigenen Angeboten (dein OneDrive). „Angesehen“ zählt nur auf diesem Gerät.</p>
  <div class="aus-k"><div><span>Angebote</span><b>${ls.length}</b></div><div><span>Summe netto</span><b>${C.eur(sum(ls, a => a.summe.netto))}</b></div><div><span>Angenommen</span><b>${an.length}${quote != null ? ` <small>(${quote} %)</small>` : ''}</b></div><div><span>Umsatz angenommen netto</span><b>${C.eur(sum(an, a => a.summe.netto))}</b></div><div class="ek"><span>Ertrag angenommen</span><b>${C.eur(sum(an, a => a.summe.ertrag))}</b></div><div><span>Offen</span><b>${ls.filter(a => a.status === 'offen').length}</b></div></div>
  <h3>Je Hersteller</h3>${Object.keys(jeH).length ? `<table class="b-tab"><thead><tr><th>Hersteller</th><th class="r">Angebote</th><th class="r">m²</th><th class="r">Fliesen netto</th><th class="r">davon angenommen</th><th class="r ekc">Ertrag Ware</th></tr></thead><tbody>${Object.entries(jeH).sort((a, b) => b[1].netto - a[1].netto).map(([h, x]) => `<tr><td>${C.esc(h)}</td><td class="r">${x.n.size}</td><td class="r">${C.menge(Math.round(x.m2))}</td><td class="r">${C.eur(x.netto)}</td><td class="r">${C.eur(x.an)}</td><td class="r ekc">${C.eur(x.ertrag)}</td></tr>`).join('')}</tbody></table>` : '<p class="leer">Noch keine Angebote im Zeitraum.</p>'}
  <h3>Am häufigsten angeboten</h3>${top.length ? `<ol class="b-ol">${top.map(([id, x]) => `<li>${name(id)} <span class="m">${x.n.size}× · ${C.menge(Math.round(x.m2))} m²${x.an ? ` · ${x.an}× angenommen` : ''}${tf(id) && C.imMuster(tf(id)) ? ' · ' + C.esc(nrv(tf(id))) : ''}</span></li>`).join('')}</ol>` : '<p class="m">–</p>'}
  <h3>Tipps für die Ausstellung</h3>
  <div class="b-tipp"><b>${nie.length} von ${ausst.length} Ausstellungsmustern</b> wurden im Zeitraum nie angeboten.${nie.length ? ` Diese Plätze könnten frei werden für Fliesen, die oft angeboten werden.<details><summary>Liste zeigen</summary><ul class="b-ul">${nie.sort((a, b) => String(a.nr[0]?.nr).localeCompare(String(b.nr[0]?.nr), 'de', { numeric: true })).map(t => `<li>${C.esc(nrv(t))}: ${name(t.id)} <span class="m">${C.esc(t.h)}</span></li>`).join('')}</ul></details>` : ''}</div>
  ${ohneMuster.length ? `<div class="b-tipp"><b>Oft angeboten, aber kein Muster in der Ausstellung:</b><ul class="b-ul">${ohneMuster.map(([id, x]) => `<li>${name(id)} <span class="m">${x.n.size}×</span></li>`).join('')}</ul></div>` : ''}
  ${vlTop.length ? `<div class="b-tipp"><b>Am häufigsten verliehen:</b><ul class="b-ul">${vlTop.map(([id, n]) => `<li>${name(id)} <span class="m">${n}×</span></li>`).join('')}</ul></div>` : ''}
  ${gesehen.length ? `<div class="b-tipp"><b>Am häufigsten angesehen (dieses Gerät):</b><ul class="b-ul">${gesehen.map(([id, n]) => `<li>${name(id)} <span class="m">${n}×</span></li>`).join('')}</ul></div>` : ''}`;
}

// ---------- Bestellung beim Hersteller ----------
let bestNr = null;
const bestOpt = { lief: 'firma', adr: '', kom: '', termin: '', bem: '' };
function bestellungZeigen() {
  const a = angebote.find(x => x.nr === bestNr); if (!a) return;
  const jeH = gruppen(a);
  xOeffnen(`<h2>Bestellung zu ${C.esc(a.nr)}</h2><p class="m">Je Hersteller ein Bestellblatt (PDF) und eine fertige Mail an den Innendienst. Mengen wie im Angebot (volle Kartons/Platten). Verschickt wird nichts automatisch.</p>
  <div class="formular"><label class="fk"><span>Lieferung an</span><select data-bo="lief"><option value="firma" ${bestOpt.lief === 'firma' ? 'selected' : ''}>Marmor-Walz, Bornheim</option><option value="andere" ${bestOpt.lief === 'andere' ? 'selected' : ''}>Andere Adresse</option></select></label><label class="fk"><span>Kommission</span><input data-bo="kom" value="${C.esc(bestOpt.kom || a.nr)}"></label>${bestOpt.lief === 'andere' ? `<label class="fk breit"><span>Lieferadresse</span><textarea data-bo="adr" rows="3">${C.esc(bestOpt.adr)}</textarea></label>` : ''}<label class="fk"><span>Gewünschter Liefertermin</span><input data-bo="termin" value="${C.esc(bestOpt.termin)}" placeholder="z. B. KW 6 oder schnellstmöglich"></label><label class="fk"><span>Bemerkung</span><input data-bo="bem" value="${C.esc(bestOpt.bem)}"></label></div>
  ${Object.entries(jeH).map(([h, ps]) => { const em = innendienst(h); return `<div class="b-best"><h3>${C.esc(h)} <span class="m">${em ? 'an ' + C.esc(em.name) : 'keine Mailadresse hinterlegt'}${a.bestellt?.[h] ? ' · bestellt am ' + datum(a.bestellt[h]) : ''}</span></h3><table class="b-tab"><thead><tr><th>Art.-Nr.</th><th>Artikel</th><th class="r">Menge</th><th class="r">Pack</th></tr></thead><tbody>${ps.map(p => `<tr><td>${C.esc(p.code || '–')}</td><td>${C.esc(artikel(p))}</td><td class="r">${C.menge(p.m2)} ${C.esc(p.e)}</td><td class="r">${C.esc(packText(p))}</td></tr>`).join('')}</tbody></table>
  <div class="d-fuss"><button class="knopf an" data-best="mail" data-h="${C.esc(h)}">Mail öffnen</button><button class="knopf" data-best="pdf" data-h="${C.esc(h)}">Bestellblatt (PDF)</button>${navigator.canShare ? `<button class="knopf" data-best="teilen" data-h="${C.esc(h)}">PDF senden (Mail …)</button>` : ''}<button class="knopf leise" data-best="erledigt" data-h="${C.esc(h)}">${a.bestellt?.[h] ? 'Nicht bestellt' : 'Als bestellt markieren'}</button></div></div>`; }).join('') || '<p class="leer">Keine Hersteller-Positionen.</p>'}
  <div class="d-fuss"><button class="knopf" data-btab="ang">‹ Zurück zur Liste</button></div>`, 'buero');
}
document.addEventListener('change', e => { const k = e.target.dataset?.bo; if (!k) return; bestOpt[k] = e.target.value; if (k === 'lief') bestellungZeigen(); });
const gruppen = a => { const g = {}; for (const p of a.pos) if (p.id) (g[p.h] ||= []).push(p); return g; };
const artikel = p => `${p.s} ${p.n}, ${p.typ ? p.typ + ' ' : ''}${p.f} cm${p.st ? ', ' + String(p.st).replace('.', ',') + ' mm' : ''}${p.ob ? ', ' + p.ob : ''}`;
const packText = p => p.m2krt ? (p.e === 'm²' ? `${Math.round(p.m2 / p.m2krt)} ${p.platte ? 'Platten' : 'Kartons'}` : `${Math.ceil(p.m2 / p.m2krt)} Pack`) : '';
function innendienst(h) { const k = C.kontakte()[h] || {}; return (k.werk || []).find(p => p.mail) || (k.vertreter || []).find(p => p.mail) || null; }
const lieferAdresse = () => bestOpt.lief === 'andere' && bestOpt.adr.trim() ? bestOpt.adr.trim().split('\n') : FIRMA;
function bestellText(a, h) {
  const ps = gruppen(a)[h] || [], ber = String(a.berater || C.berater()).split('||')[0];
  return { betreff: `Bestellung ${bestOpt.kom || a.nr} – Marmor-Walz GmbH`, text: `Guten Tag,\n\nwir bestellen hiermit:\n\n${ps.map((p, i) => `${i + 1}. ${p.code ? p.code + '  ' : ''}${artikel(p)}\n   Menge: ${C.menge(p.m2)} ${p.e}${packText(p) ? ' (' + packText(p) + ')' : ''}`).join('\n')}\n\nKommission: ${bestOpt.kom || a.nr}\nLieferadresse:\n${lieferAdresse().join('\n')}${bestOpt.termin ? '\nGewünschter Liefertermin: ' + bestOpt.termin : ''}${bestOpt.bem ? '\nBemerkung: ' + bestOpt.bem : ''}\n\nBitte senden Sie uns eine Auftragsbestätigung mit Liefertermin.\n\nVielen Dank und freundliche Grüße\n${ber}\nMarmor-Walz GmbH` };
}
export function bestellPdf(a, h) {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'pt', format: 'a4' }), B = 595.28, L = 56, R = B - 56;
  const bilder = C.bilder();
  let y = 60;
  if (bilder?.kopf) { doc.addImage(bilder.kopf, 'JPEG', 0, 0, B, 120); y = 150; } else { doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.text('W A L Z', R, 50, { align: 'right' }); y = 90; }
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(h, L, y); const k = C.kontakte()[h] || {}; const p0 = innendienst(h); if (p0) doc.text('z. Hd. ' + p0.name, L, y + 13);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('Bestellung', L, y + 50);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  const info = [['Datum', new Date().toLocaleDateString('de-DE')], ['Kommission', bestOpt.kom || a.nr], ['Unser Zeichen', String(a.berater || '').split('||')[0]], ...(bestOpt.termin ? [['Liefertermin', bestOpt.termin]] : [])];
  info.forEach(([l, w], i) => { doc.text(l, 360, y + 50 + i * 13); doc.text(': ' + w, 440, y + 50 + i * 13); });
  y += 50 + info.length * 13 + 24;
  doc.setFont('helvetica', 'bold'); doc.text('Lieferadresse', L, y); doc.setFont('helvetica', 'normal');
  lieferAdresse().forEach((z, i) => doc.text(z, L, y + 13 + i * 12)); y += 13 + lieferAdresse().length * 12 + 18;
  doc.setLineWidth(0.6); doc.line(L, y, R, y); y += 13;
  doc.setFont('helvetica', 'bold'); doc.text('Pos.', L, y); doc.text('Art.-Nr.', L + 30, y); doc.text('Artikel', L + 110, y); doc.text('Menge', R - 70, y, { align: 'right' }); doc.text('Pack', R, y, { align: 'right' });
  y += 6; doc.line(L, y, R, y); y += 14; doc.setFont('helvetica', 'normal');
  (gruppen(a)[h] || []).forEach((p, i) => {
    const z = doc.splitTextToSize(artikel(p), R - 90 - (L + 110));
    if (y + z.length * 12 > 780) { doc.addPage(); y = 60; }
    doc.text(String(i + 1), L, y); doc.text(p.code || '–', L + 30, y); doc.text(z, L + 110, y);
    doc.text(`${C.menge(p.m2)} ${p.e}`, R - 70, y, { align: 'right' }); doc.text(packText(p), R, y, { align: 'right' });
    y += z.length * 12 + 8;
  });
  doc.line(L, y, R, y); y += 22;
  const hin = [...(bestOpt.bem ? ['Bemerkung: ' + bestOpt.bem] : []), 'Bitte senden Sie uns eine Auftragsbestätigung mit Liefertermin.'];
  hin.forEach(t => { doc.text(doc.splitTextToSize(t, R - L), L, y); y += 14; });
  if (bilder?.fuss) doc.addImage(bilder.fuss, 'JPEG', 0, 842 - 80, B, 80); else { doc.setFontSize(8); doc.text('Marmor-Walz GmbH · Hornbachstraße 3 · 76879 Bornheim · Tel. 06348 95 95 00 · info@marmor-walz.de', L, 810); }
  void k;
  return doc.output('blob');
}
async function bestAktion(was, h) {
  const a = angebote.find(x => x.nr === bestNr); if (!a) return;
  const name = `Bestellung ${bestOpt.kom || a.nr} ${h}`.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf';
  if (was === 'mail') { const m = bestellText(a, h), em = innendienst(h); location.href = `mailto:${encodeURIComponent(em?.mail || '')}?subject=${encodeURIComponent(m.betreff)}&body=${encodeURIComponent(m.text)}`; return; }
  if (was === 'pdf') { const u = URL.createObjectURL(bestellPdf(a, h)); const l = document.createElement('a'); l.href = u; l.download = name; l.click(); return; }
  if (was === 'teilen') { const f = new File([bestellPdf(a, h)], name, { type: 'application/pdf' }); const m = bestellText(a, h); navigator.share({ files: [f], title: m.betreff, text: m.text }).catch(() => {}); return; }
  if (was === 'erledigt') { await aendern(a.nr, x => { x.bestellt ||= {}; if (x.bestellt[h]) delete x.bestellt[h]; else { x.bestellt[h] = heute(); x.verlauf = [...(x.verlauf || []), { datum: heute(), text: 'bestellt bei ' + h }]; } }); bestellungZeigen(); }
}

// ---------- Lager / Restposten ----------
// App/lager.json: { posten: [{ nr, id?, i?, name, f, st, ob, m2, platz, vkb (Sonderpreis brutto je m²), ek (netto je m²), notiz, datum }] }
let lager = { posten: [] }, lagerEtag = '', lagerFliese = null, lagerFormIdx = 0, lagerBearb = null;
export async function lagerLaden() {
  const z = await C.db.hole('lager'); if (z?.daten) { lager = z.daten; lagerEtag = z.etag || ''; }
  if (!(await C.od.konto())) return;
  try {
    const r = await C.od.holeAusApp('lager.json', lagerEtag);
    if (r.fehlt || !r.neu) return;
    lager = JSON.parse(await r.blob.text()); lagerEtag = r.etag; await C.db.setze('lager', { daten: lager, etag: lagerEtag });
  } catch (e) { console.warn('Lager', e); }
}
export const lagerFuer = id => (lager.posten || []).filter(p => p.id === id && p.m2 > 0);
function lagerListe() {
  const ps = (lager.posten || []).filter(p => p.m2 > 0), T = C.T();
  return `<p class="m">Eigene Lagerware und Restposten mit Sonderpreis. ${C.istBesitzer() ? 'Ändern kannst du hier, alle anderen sehen die Liste.' : 'Pflegt Alessandro.'} Die Menge sinkt nicht automatisch, bitte nach Verkauf anpassen.</p>
  ${ps.length ? `<div class="b-liste">${ps.map(p => { const t = p.id && T.find(x => x.id === p.id), fm = t?.fm[p.i]; return `<div class="b-z lager"><div class="lg-b">${t?.img ? C.tBild(t, 'klein') : `<span style="${t ? C.muster(t) : ''}"></span>`}</div><div class="b-t"><b>${C.esc(p.name)}</b><span>${C.esc([p.f && p.f + ' cm', p.st && C.mm(p.st), p.ob].filter(Boolean).join(' · '))}</span><span>Lagerplatz ${C.esc(p.platz || '–')}${p.notiz ? ' · ' + C.esc(p.notiz) : ''}</span></div><div class="b-s"><b>${C.menge(p.m2)} m²</b><span><b>${C.eur(p.vkb)}</b>/m²${fm ? ` <s class="m">${C.eur(fm.vk)}</s>` : ''}</span><span class="m ek">EK ${C.eur(p.ek || 0)}</span></div><div class="b-kn"><input class="lg-m" type="number" min="0" step="0.01" placeholder="m²" aria-label="Menge" data-lgm="${p.nr}"><button class="knopf an" data-lager="korb" data-nr="${p.nr}">In den Warenkorb</button>${t ? `<button class="knopf" data-oeffne="${C.esc(t.id)}">Fliese</button>` : ''}${C.istBesitzer() ? `<button class="knopf leise" data-lager="bearb" data-nr="${p.nr}">Ändern</button>` : ''}</div></div>`; }).join('')}</div>` : '<p class="leer">Keine Lagerware eingetragen.</p>'}
  ${C.istBesitzer() ? `<div class="d-fuss"><button class="knopf" data-lager="neu">Lagerware eintragen</button></div><div id="lg-form"></div>` : ''}`;
}
function zeigeLagerForm() {
  const p = lagerBearb ? lager.posten.find(x => x.nr === lagerBearb) : null;
  const t = lagerFliese ? C.T().find(x => x.id === lagerFliese) : p?.id ? C.T().find(x => x.id === p.id) : null;
  const fms = t ? t.fm.map((x, i) => [x, i]).filter(([x]) => !x.e) : [];
  const fi = p && t && p.id === t.id ? p.i : fms[lagerFormIdx]?.[1];
  $('lg-form').innerHTML = `<form class="vl-form" id="lg-f" onsubmit="return false"><b>${p ? 'Lagerware ändern' : 'Lagerware eintragen'}</b>
  ${t ? `<p class="m">Fliese: <b>${C.esc(t.s)} ${C.esc(t.n)}</b> (${C.esc(t.h)}) <button class="link" type="button" data-lager="anderefliese">andere</button></p><label class="fk breit"><span>Format</span><select name="i">${fms.map(([x, i]) => `<option value="${i}" ${i === fi ? 'selected' : ''}>${C.esc(x.f)} cm · ${C.mm(x.st)}${x.ob ? ' · ' + C.esc(x.ob) : ''} · Liste ${C.eur(x.vk)}</option>`).join('')}</select></label>`
    : `<label class="fk breit"><span>Fliese aus dem Katalog suchen (oder freien Namen unten)</span><input id="lf-such" placeholder="Serie oder Farbe" autocomplete="off"></label><div id="lf-tr" class="lf-tr"></div><label class="fk breit"><span>Freier Name</span><input name="name" value="${C.esc(p?.name || '')}"></label><label class="fk"><span>Format cm</span><input name="f" value="${C.esc(p?.f || '')}"></label><label class="fk"><span>Stärke mm</span><input name="st" type="number" step="0.5" value="${C.esc(p?.st || '')}"></label>`}
  <div class="formular"><label class="fk"><span>Menge m²</span><input name="m2" type="number" step="0.01" value="${p?.m2 ?? ''}"></label><label class="fk"><span>Sonderpreis brutto €/m²</span><input name="vkb" type="number" step="0.01" value="${p?.vkb ?? ''}"></label><label class="fk"><span>EK netto €/m²</span><input name="ek" type="number" step="0.01" value="${p?.ek ?? (t && fi != null ? t.fm[fi].ek : '')}"></label><label class="fk"><span>Lagerplatz</span><input name="platz" value="${C.esc(p?.platz || '')}"></label><label class="fk breit"><span>Notiz (z. B. Charge, 2. Wahl)</span><input name="notiz" value="${C.esc(p?.notiz || '')}"></label></div>
  <div class="d-fuss"><button class="knopf an" data-lager="sichern" type="button">Speichern</button>${p ? '<button class="knopf leise" data-lager="loeschen" type="button">Löschen</button>' : ''}<button class="knopf leise" data-lager="ab" type="button">Abbrechen</button></div><p class="m" id="lg-msg"></p></form>`;
  $('lg-form').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function lagerSuche(q) {
  const w = C.such(q).split(' ').filter(Boolean), el = $('lf-tr'); if (!el) return;
  const tr = w.length ? C.T().filter(t => w.every(x => t._q.includes(' ' + x))).slice(0, 8) : [];
  el.innerHTML = tr.map(t => `<button type="button" class="v-tr" data-such-lager="${C.esc(t.id)}"><b>${C.esc(t.s)} ${C.esc(t.n)}</b><span class="m">${C.esc(t.h)}</span></button>`).join('');
}
async function lagerAendern(fn) {
  for (let v = 0; v < 3; v++) {
    const r = await C.od.holeAusApp('lager.json', '');
    const d = r.fehlt ? { hinweis: 'Eigene Lagerware und Restposten (App „Büro › Lager“). vkb = Sonderpreis brutto je m², ek = netto je m².', posten: [] } : JSON.parse(await r.blob.text());
    fn(d);
    try { lagerEtag = await C.od.speichereInApp('lager.json', JSON.stringify(d, null, 1), r.fehlt ? '' : r.etag); lager = d; await C.db.setze('lager', { daten: lager, etag: lagerEtag }); return; }
    catch (e) { if (e.status !== 412 && e.status !== 409) throw e; }
  }
  throw new Error('Gleichzeitig geändert, bitte nochmal.');
}
async function lagerAktion(was, nr) {
  nr = nr != null ? +nr : null;
  if (was === 'neu') { lagerBearb = null; lagerFliese = null; zeigeLagerForm(); return; }
  if (was === 'bearb') { lagerBearb = nr; lagerFliese = null; zeigeLagerForm(); return; }
  if (was === 'anderefliese') { lagerFliese = null; const p = lagerBearb && lager.posten.find(x => x.nr === lagerBearb); if (p) p._ohne = true; zeigeLagerForm(); return; }
  if (was === 'ab') { $('lg-form').innerHTML = ''; lagerBearb = lagerFliese = null; return; }
  if (was === 'korb') {
    const p = lager.posten.find(x => x.nr === nr); if (!p) return;
    const inp = document.querySelector(`[data-lgm="${nr}"]`), m = Math.min(p.m2, parseFloat((inp?.value || '').replace(',', '.')) || p.m2);
    C.korbHinzu({ z: { key: 'lager-' + p.nr, quelle: 'lager', name: p.name, f: p.f, st: p.st, e: 'm²', vk: p.vkb, ek: p.ek || 0, kg: p.st ? Math.round(p.st * 2.3 * 10) / 10 : 0, text: ['Feinsteinzeug-Fliesen, Lagerware (Restposten)', p.name, [p.f && 'Format: ' + p.f.replace(/×/g, 'x') + ' cm', p.st && String(p.st).replace('.', ',') + ' mm stark'].filter(Boolean).join(', '), ...(p.ob ? ['Oberfläche: ' + p.ob] : []), 'Nur solange Vorrat reicht'].filter(Boolean) }, m2: Math.round(m * 100) / 100 });
    C.toast(`${C.menge(m)} m² ${p.name} im Warenkorb`); return;
  }
  const f = $('lg-f'); if (!f) return;
  if (was === 'loeschen') { try { await lagerAendern(d => { d.posten = d.posten.filter(x => x.nr !== lagerBearb); }); lagerBearb = null; zeigen(); } catch (e) { $('lg-msg').textContent = e.message; } return; }
  if (was === 'sichern') {
    const alt = lagerBearb ? lager.posten.find(x => x.nr === lagerBearb) : null;
    const t = lagerFliese ? C.T().find(x => x.id === lagerFliese) : alt?.id && !alt._ohne ? C.T().find(x => x.id === alt.id) : null;
    const i = t ? +f.i.value : null, fm = t ? t.fm[i] : null, zahl = n => parseFloat(String(f[n]?.value || '').replace(',', '.'));
    const p = { id: t?.id || null, i, name: t ? `${t.s} ${t.n}` : f.name.value.trim(), f: fm ? fm.f : f.f.value.trim(), st: fm ? fm.st : zahl('st') || null, ob: fm?.ob || '', m2: zahl('m2') || 0, vkb: zahl('vkb') || 0, ek: zahl('ek') || 0, platz: f.platz.value.trim(), notiz: f.notiz.value.trim(), datum: heute() };
    if (!p.name || !p.m2 || !p.vkb) { $('lg-msg').textContent = 'Bitte Fliese/Name, Menge und Sonderpreis angeben.'; return; }
    $('lg-msg').textContent = 'Wird gespeichert …';
    try {
      await lagerAendern(d => { if (lagerBearb) d.posten = d.posten.map(x => x.nr === lagerBearb ? { ...p, nr: x.nr } : x); else d.posten.push({ ...p, nr: Math.max(0, ...d.posten.map(x => x.nr || 0)) + 1 }); });
      lagerBearb = lagerFliese = null; zeigen(); C.toast('Lager gespeichert');
    } catch (e) { $('lg-msg').textContent = e.status === 403 ? 'Nur der Besitzer des Katalog-Ordners kann das Lager ändern.' : 'Fehler: ' + e.message; }
  }
}
