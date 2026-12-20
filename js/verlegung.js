// Verlegerechner („Verlegung“ in der Leiste links): Aufmaß → Fliesen und Arbeiten → Kalkulation → Kunde → Angebot.
// Rechnen in verlegung-rechnen.js, Angebot-Layout aus angebot.js (gleiche WaWi-Vorlage wie das Fliesen-Angebot).
// Im Browser bleibt nur das Projekt ohne Kundendaten (Rico-Vorgabe); Kundendaten nur im Angebot bzw. in der
// Kalkulations-Datei im eigenen OneDrive. Preise kommen aus OneDrive App/verlegung.json (nie ins Repo).
import * as R from './verlegung-rechnen.js';
import * as angebot from './angebot.js';

let C = null;            // { fliesen, bilder, od, db, toast, esc, eur }
let P = null;            // Projekt
let preise = {}, preisEtag = '', verbrauch = {}, preisStand = '', preisQuelle = '';
let schritt = 0, panel = null, panelDaten = {};
let kunde = null, angebotsNr = '';
const STEPS = ['Aufmaß', 'Fliesen & Arbeiten', 'Kalkulation', 'Kunde', 'Angebot'];
const KUNDE_LEER = { art: 'privat', firmenname: '', anrede: 'Familie', titel: '', vorname: '', nachname: '', strasse: '', plz: '', ort: '', telefon: '', email: '', betreff: '', ueberschrift: '', lieferzeit: '', berater: '', zeichen: '', angnr: '' };
const $ = id => document.getElementById(id);
const D = () => $('vdlg');
const esc = s => C.esc(s), eur = v => C.eur(v);
const z2 = v => R.zahl(v), z1 = v => (Number(v) || 0).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const num = s => { const v = parseFloat(String(s ?? '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) ? v : null; };
const zu = id => `<button class="zu" id="${id}" aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
const neuesProjekt = () => ({ v: 1, raeume: [], verschnitt: 10, abdichtung: 'bahn', rabatt: 0, glob: { ep_stunden: true }, frei: [], ov: {}, zahlung: 'drittel', hinweise: { ...R.HINWEISE_STD }, bez: 'offiziell' });
const finde = id => C.fliesen().find(t => t.id === id);
const speichern = () => { const { kundeArt, ...p } = P; C.db.setze('verlegung', { p, geraet: { berater: kunde.berater, zeichen: kunde.zeichen } }); };
const ohneEk = () => document.body.classList.contains('ohne-ek');

// ---------- Öffnen, Preise laden ----------
export async function oeffnen(ctx) {
  C = ctx;
  if (!P) {
    const g = await C.db.hole('verlegung');
    P = { ...neuesProjekt(), ...(g?.p || {}) };
    P.raeume = (P.raeume || []).map(R.raumFertig);
    kunde = { ...KUNDE_LEER, ...(g?.geraet || {}) };
    const pc = await C.db.hole('verlegungPreise');
    if (pc) ({ preise, etag: preisEtag, verbrauch, stand: preisStand } = { preise: pc.preise || {}, etag: pc.etag || '', verbrauch: pc.verbrauch || {}, stand: pc.stand || '' }), preisQuelle = pc.quelle || 'gespeichert';
  }
  if (!D().open) D().showModal();
  zeigen();
  preiseHolen();
}
async function preiseHolen() {
  try {
    if (!(await C.od.konto())) return;
    const r = await C.od.holeAusApp('verlegung.json', preisEtag);
    if (r.fehlt) { preisQuelle = preisQuelle || 'fehlt'; if (!Object.keys(preise).length) zeigen(); return; }
    if (!r.neu) return;
    preiseSetzen(JSON.parse(await r.blob.text()), r.etag, 'OneDrive');
    zeigen();
  } catch (e) { console.warn('Preise Verlegung', e); }
}
function preiseSetzen(d, etag, quelle) {
  preise = d.preise || {}; verbrauch = d.verbrauch || {}; preisStand = d.stand || ''; preisEtag = etag || ''; preisQuelle = quelle;
  C.db.setze('verlegungPreise', { preise, verbrauch, stand: preisStand, etag: preisEtag, quelle });
}
const rechnen = () => { P.kundeArt = kunde.art; return R.berechne(P, preise, finde, verbrauch); };

// ---------- Anzeige ----------
let zeichnet = false;
function zeigen() {
  if (!D().open || zeichnet) return;
  zeichnet = true;
  try { if (D().contains(document.activeElement)) document.activeElement.blur(); zeichnen(); } finally { zeichnet = false; }  // offene Eingabe zuerst übernehmen
}
function zeichnen() {
  const body = D().querySelector('.d-body'), pos = body ? body.scrollTop : 0, gleich = D().dataset.s === schritt + '|' + panel;
  D().dataset.s = schritt + '|' + panel;
  const erg = rechnen();
  const kopf = `<div class="fk-titel"><h2>Verlegung kalkulieren</h2><button class="knopf" data-panel="preise" title="Preise und Verbrauchswerte">Preise</button><button class="knopf ek-t2${ohneEk() ? ' an' : ''}">${ohneEk() ? 'EK ausgeblendet' : 'EK sichtbar'}</button></div>
    <div class="steps">${STEPS.map((n, i) => `<button data-vstep="${i}" class="${i === schritt && !panel ? 'an' : ''}">${i + 1}. ${n}</button>`).join('')}</div>${preisHinweis(erg)}`;
  let inhalt = panel ? panelHtml() : [aufmassHtml, leistungHtml, kalkHtml, kundeHtml, angebotHtml][schritt](erg);
  D().innerHTML = `<div class="d-wrap">${zu('vzu')}<div class="d-body vl">${kopf}${inhalt}</div></div>`;
  if (gleich) D().querySelector('.d-body').scrollTop = pos;
}
function preisHinweis(erg) {
  if (!Object.keys(preise).length) return `<p class="v-warn">Noch keine Preise geladen (Datei „verlegung.json“ im OneDrive-Ordner App fehlt oder nicht angemeldet). Alle Preise stehen auf 0 €. Unter „Preise“ eintragen oder Datei laden.</p>`;
  if (erg.platzhalter || erg.fehlend) return `<p class="v-hin">${erg.platzhalter ? `${erg.platzhalter} Position${erg.platzhalter === 1 ? '' : 'en'} mit <b class="ph">Platzhalter-Preis</b>` : ''}${erg.platzhalter && erg.fehlend ? ', ' : ''}${erg.fehlend ? `${erg.fehlend} ohne Preis` : ''}. Bitte in der Kalkulation oder unter „Preise“ prüfen.</p>`;
  return '';
}

// ---------- Schritt 1: Aufmaß ----------
const SYMBOL = { bad: '🛁', wc: '🚽', raum: '▭', treppe: '⌸' };
function aufmassHtml() {
  const knopf = `<div class="v-leiste"><button class="knopf an" data-panel="schnell">＋ Raum (Schnellmaß)</button><button class="knopf" data-neu="bad">＋ Bad</button><button class="knopf" data-neu="wc">＋ Gäste-WC</button><button class="knopf" data-neu="raum">＋ Raum</button><button class="knopf" data-neu="treppe">＋ Treppe</button></div>
    <div class="v-leiste v-import"><span>Aufmaß übernehmen:</span><button class="knopf" data-panel="notizbuch">Aus dem Notizbuch</button><button class="knopf" data-panel="text">Text einfügen</button><button class="knopf" data-panel="sketchup">SketchUp-Bericht</button><button class="knopf leise" data-panel="kalk">Kalkulation öffnen/speichern</button><button class="knopf leise" id="v-neu">Neu beginnen</button></div>`;
  if (!P.raeume.length) return knopf + `<p class="leer" style="margin:24px auto">Noch kein Raum. Am schnellsten: „Raum (Schnellmaß)“ mit Länge, Breite und Fliesenhöhe, oder das Aufmaß aus dem Notizbuch übernehmen.<br>Maße werden wie im Notizbuch geschrieben, z. B. „(2,40+1,80)x2x1,20 - 0,80x1,20 Tür“.</p>`;
  return knopf + P.raeume.map((r, ri) => raumHtml(r, ri)).join('') + `<div class="d-fuss"><button class="knopf an" data-vstep="1">Weiter zu Fliesen & Arbeiten</button></div>`;
}
function raumHtml(r, ri) {
  const typ = R.TYPEN[r.typ] || R.TYPEN.bad, w = R.raumWerte(r);
  const zeilen = k => (r.zeilen[k] || []).map((z, zi) => {
    const e = R.rechne(z.t);
    return `<div class="v-z"><input class="v-f" data-r="${ri}" data-p="${k}" data-z="${zi}" value="${esc(z.t)}" placeholder="${esc(R.POS[k].tipp || 'z. B. (2,40+1,80)x2x1,20')}" autocomplete="off" spellcheck="false"><span class="v-erg${e.fehler ? ' fehler' : ''}" data-erg="${ri}|${k}|${zi}">${e.leer ? '' : e.fehler ? '?' : z2(e.wert)}</span>${R.POS[k].marken ? `<select data-r="${ri}" data-p="${k}" data-z="${zi}" data-m="1" aria-label="Markierung"><option value="">–</option>${Object.entries(R.MARKEN).map(([m, n]) => `<option value="${m}" ${z.m === m ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}<button class="v-x" data-weg-z="${ri}|${k}|${zi}" aria-label="Zeile löschen">✕</button></div>`;
  }).join('');
  return `<details class="v-raum" open data-ri="${ri}"><summary><span class="v-sym">${SYMBOL[r.typ] || ''}</span><b>${esc(r.name)}</b><span class="v-sum">${[w.wand ? `Wand ${z1(w.wand)} m²` : '', w.boden ? `Boden ${z1(w.boden)} m²` : '', w.abdichtung ? `Abdichtung ${z1(w.abdichtung)} m²` : '', w.sockel ? `Sockel ${z1(w.sockel)} m` : '', w.tritt ? `Tritt ${z1(w.tritt)} m` : ''].filter(Boolean).join(' · ') || 'noch leer'}</span></summary>
    <div class="v-kopf"><label class="fk"><span>Name</span><input data-r="${ri}" data-rk="name" value="${esc(r.name)}"></label><label class="fk"><span>Raumart</span><select data-r="${ri}" data-rk="typ">${Object.entries(R.TYPEN).map(([k, t]) => `<option value="${k}" ${k === r.typ ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label><div class="v-kn"><button class="knopf klein" data-hoch="${ri}" ${ri ? '' : 'disabled'} title="nach oben">↑</button><button class="knopf klein" data-kopie="${ri}" title="Raum kopieren">Kopieren</button><button class="knopf klein leise" data-weg-r="${ri}">Löschen</button></div></div>
    ${typ.pos.map(k => `<div class="v-pos"><div class="v-pk"><b>${R.POS[k].name}</b><span>${z2(w[k] || 0)} ${R.POS[k].einheit}</span></div>${zeilen(k)}<button class="v-plus" data-plus="${ri}|${k}">＋ Zeile</button></div>`).join('')}
    ${typ.stk.length ? `<div class="v-stk">${typ.stk.map(k => `<label class="fk"><span>${R.STK[k]}</span><input inputmode="numeric" data-r="${ri}" data-stk="${k}" value="${r.stk?.[k] || ''}" placeholder="0"></label>`).join('')}${typ.stk.includes('bohrloecher') ? `<label class="fk-haken"><input type="checkbox" data-r="${ri}" data-rk="psch" ${r.psch ? 'checked' : ''}> Bohrlöcher pauschal</label>` : ''}</div>` : ''}
    ${typ.voranstrich || typ.abdichtung || typ.pos.includes('wand') ? `<div class="v-stk">${typ.voranstrich ? `<label class="fk"><span>Voranstrich m² (automatisch ${z2(w.voranstrichAuto)})</span><input inputmode="decimal" data-r="${ri}" data-fest="voranstrich" value="${r.fest?.voranstrich ?? ''}" placeholder="${z2(w.voranstrichAuto)}"></label>` : ''}${typ.abdichtung ? `<label class="fk"><span>Abdichtung m² (automatisch ${z2(w.abdichtungAuto)})</span><input inputmode="decimal" data-r="${ri}" data-fest="abdichtung" value="${r.fest?.abdichtung ?? ''}" placeholder="${z2(w.abdichtungAuto)}"></label>` : ''}${typ.pos.includes('wand') ? `<label class="fk"><span>Ablagen lfm (aus Zeilen „Ablage“)</span><input inputmode="decimal" data-r="${ri}" data-fest="ablage" value="${r.fest?.ablage ?? ''}" placeholder="${z2(w.ablage || 0)}"></label>` : ''}</div>` : ''}
  </details>`;
}

// ---------- Schritt 2: Fliesen & Arbeiten ----------
function fliesenWahl(ri, wo) {
  const r = P.raeume[ri], w = r.k[wo] || { q: '' }, f = R.fliese(w, finde), kl = w.kl || R.klasse(f?.f);
  const seg = [['', 'offen'], ['katalog', 'Katalog'], ['frei', 'Frei'], ['bauseits', 'Bauseits']];
  let inner = '';
  if (w.q === 'katalog') {
    if (f && f.q === 'katalog') {
      const fms = f.t.fm.map((x, i) => [x, i]).filter(([x]) => !x.e);
      inner = `<div class="v-fl"><b>${esc(f.name)}</b>${f.nr ? ` <span class="nrb">Nr. ${esc(f.nr)}</span>` : ''}<select data-r="${ri}" data-wo="${wo}" data-fw="i">${fms.map(([x, i]) => `<option value="${i}" ${i === w.i ? 'selected' : ''}>${esc(x.f)}${x.st ? ' · ' + String(x.st).replace('.', ',') + ' mm' : ''}${x.ob ? ' · ' + esc(x.ob) : ''} · ${eur(x.vk / 1.19)} netto</option>`).join('')}</select><label class="fk"><span>VK netto €/m²</span><input inputmode="decimal" data-r="${ri}" data-wo="${wo}" data-fw="vk" value="${w.vk ?? ''}" placeholder="${z2(f.fm.vk / 1.19)}"></label><span class="ekc v-ek">EK ${eur(f.ek)}${f.m2krt ? ` · Karton ${z1(f.m2krt)} m²` : ''}</span><button class="knopf klein leise" data-r="${ri}" data-wo="${wo}" data-fw="anders">Andere Fliese</button></div>`;
    } else {
      inner = `<div class="v-such"><input data-r="${ri}" data-wo="${wo}" data-fsuch="1" placeholder="Fliese suchen: Name, Serie oder Nummer" value="${esc(panelDaten['such' + ri + wo] || '')}" autocomplete="off"><div class="v-treffer" id="vt-${ri}-${wo}">${trefferHtml(ri, wo)}</div></div>`;
    }
  } else if (w.q === 'frei') {
    inner = `<div class="v-fl"><label class="fk"><span>Bezeichnung</span><input data-r="${ri}" data-wo="${wo}" data-fw="name" value="${esc(w.name || '')}" placeholder="z. B. Feinsteinzeug 60x60 nach Wahl"></label><label class="fk"><span>Format cm</span><input data-r="${ri}" data-wo="${wo}" data-fw="f" value="${esc(w.f || '')}" placeholder="60x60"></label><label class="fk"><span>VK netto €/m²</span><input inputmode="decimal" data-r="${ri}" data-wo="${wo}" data-fw="vk" value="${w.vk ?? ''}"></label><label class="fk ekc"><span>EK netto €/m²</span><input inputmode="decimal" data-r="${ri}" data-wo="${wo}" data-fw="ek" value="${w.ek ?? ''}"></label></div>`;
  } else if (w.q === 'bauseits') {
    inner = `<div class="v-fl"><label class="fk"><span>Format cm (für den Verlegepreis)</span><input data-r="${ri}" data-wo="${wo}" data-fw="f" value="${esc(w.f || '')}" placeholder="60x120"></label></div>`;
  }
  return `<div class="v-wahl"><div class="v-wk"><b>${wo === 'wand' ? 'Wandfliese' : 'Bodenfliese'}</b><div class="v-seg">${seg.map(([q, n]) => `<button class="${(w.q || '') === q ? 'an' : ''}" data-r="${ri}" data-wo="${wo}" data-q="${q}">${n}</button>`).join('')}${wo === 'boden' && r.k.wand?.q ? `<button data-r="${ri}" data-wiewand="1">wie Wand</button>` : ''}</div>
    <label class="v-kl">Verlegepreis <select data-r="${ri}" data-wo="${wo}" data-fw="kl"><option value="">automatisch: ${R.KLASSEN[R.klasse(f?.f)].name}</option>${Object.entries(R.KLASSEN).map(([k, v]) => `<option value="${k}" ${w.kl === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label></div>${inner}${!w.q ? `<p class="m v-m">Ohne Fliese: Verlegung wird mit „${R.KLASSEN[kl].name}“ gerechnet, Material ohne Fliesen.</p>` : ''}</div>`;
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/×/g, 'x');
function trefferHtml(ri, wo) {
  const q = norm(panelDaten['such' + ri + wo] || '').split(/\s+/).filter(Boolean);
  if (!q.length) return '<p class="m">Mindestens ein Wort eingeben.</p>';
  const tr = C.fliesen().filter(t => t.fm.some(x => !x.e)).filter(t => { const s = norm(`${t.h} ${t.s} ${t.n} ${t.farbe || ''} ${(t.nr || []).map(n => 'nr ' + n.nr + ' ' + n.nr).join(' ')}`); return q.every(w => s.includes(w)); }).slice(0, 12);
  if (!tr.length) return '<p class="m">Keine Fliese gefunden.</p>';
  return tr.map(t => `<button class="v-tr" data-r="${ri}" data-wo="${wo}" data-tid="${esc(t.id)}"><b>${esc(t.s)} ${esc(t.n)}</b><span>${esc(t.h)}${t.nr?.length ? ' · Nr. ' + esc(t.nr[0].nr) : ''} · ${[...new Set(t.fm.filter(x => !x.e).map(x => x.f))].slice(0, 4).map(esc).join(', ')}</span></button>`).join('');
}
function leistungHtml(erg) {
  if (!P.raeume.length) return `<p class="leer" style="margin:24px auto">Erst im Schritt „Aufmaß“ einen Raum anlegen.</p>`;
  const glob = R.LV.filter(x => x.glob);
  const raeume = P.raeume.map((r, ri) => {
    const typ = R.TYPEN[r.typ] || R.TYPEN.bad, w = R.raumWerte(r);
    const extras = R.LV.filter(x => x.raum && (r.typ === 'treppe' ? /treppe|abriss|ausgleich|kantenschutz/.test(x.key) : !/treppe/.test(x.key)) && (r.typ === 'bad' || !/dusche|rinne|gefprofil|sitzbank/.test(x.key)));
    return `<details class="v-raum" open><summary><span class="v-sym">${SYMBOL[r.typ] || ''}</span><b>${esc(r.name)}</b><span class="v-sum">${[w.wand ? `Wand ${z1(w.wand)} m²` : '', w.boden ? `Boden ${z1(w.boden)} m²` : ''].filter(Boolean).join(' · ')}</span></summary>
      ${typ.pos.includes('wand') ? fliesenWahl(ri, 'wand') : ''}${w.boden || typ.pos.includes('boden') || r.typ === 'treppe' ? fliesenWahl(ri, 'boden') : ''}
      <div class="v-stk"><label class="fk"><span>Untergrund</span><select data-r="${ri}" data-k="untergrund"><option value="saugend" ${r.k.untergrund === 'saugend' ? 'selected' : ''}>saugend: Tiefengrund</option><option value="dicht" ${r.k.untergrund === 'dicht' ? 'selected' : ''}>nicht saugend / Altfliesen: Haftgrund</option><option value="ohne" ${r.k.untergrund === 'ohne' ? 'selected' : ''}>ohne Vorbehandlung</option></select></label>
      ${w.boden ? `<label class="fk-haken"><input type="checkbox" data-r="${ri}" data-k="entkopplung" ${r.k.entkopplung ? 'checked' : ''}> Entkopplungsmatte am Boden (SANIFIN-EKB)</label>` : ''}
      <label class="fk"><span>Silikonfugen lfm</span><input inputmode="decimal" data-r="${ri}" data-k="silikon" value="${r.k.silikon ?? ''}" placeholder="geschätzt"></label></div>
      <label class="fk breit"><span>Text im Angebot unter dem Raum</span><input data-r="${ri}" data-k="text" value="${esc(r.k.text || '')}" placeholder="z. B. Wandfliesen ringsum ca. 1,20 m hoch; Duschbereich deckenhoch"></label>
      <div class="v-extra"><p class="fk-zw">Zusatz- und Nebenarbeiten</p>${extras.map(x => { const an = r.k.extra?.[x.key] != null && r.k.extra[x.key] !== false; const auto = x.auto ? w[x.auto] || 0 : x.std || 1; return `<div class="v-ex${an ? ' an' : ''}"><label class="fk-haken"><input type="checkbox" data-r="${ri}" data-ex="${x.key}" ${an ? 'checked' : ''}> ${esc(x.name)}${x.g === 'ep' ? ' <span class="m">(E.P.)</span>' : ''}</label>${an ? `<input inputmode="decimal" data-r="${ri}" data-exm="${x.key}" value="${r.k.extra[x.key] === true ? '' : r.k.extra[x.key]}" placeholder="${z1(auto)}"><span class="m">${x.e}</span>` : `<span class="m">${preise[x.key]?.vk != null ? eur(preise[x.key].vk) + ' / ' + x.e : ''}</span>`}</div>`; }).join('')}</div>
    </details>`;
  }).join('');
  const allg = `<details class="v-raum" open><summary><b>Für das ganze Angebot</b></summary>
    <div class="v-stk"><label class="fk"><span>Verschnitt Fliesen %</span><input inputmode="decimal" data-pk="verschnitt" value="${P.verschnitt}"></label><label class="fk"><span>Abdichtung im Bad</span><select data-pk="abdichtung"><option value="bahn" ${P.abdichtung === 'bahn' ? 'selected' : ''}>Abdichtungsbahn + Dichtschlämme</option><option value="fluessig" ${P.abdichtung === 'fluessig' ? 'selected' : ''}>Flüssigabdichtung (2 Lagen)</option></select></label><label class="fk"><span>Sonderrabatt auf Fliesen %</span><input inputmode="decimal" data-pk="rabatt" value="${P.rabatt || ''}" placeholder="0"></label><label class="fk"><span>Fliesen im Angebot</span><select data-pk="bez"><option value="offiziell" ${P.bez !== 'nummer' ? 'selected' : ''}>Offizieller Name</option><option value="nummer" ${P.bez === 'nummer' ? 'selected' : ''}>Unsere Nr. + Farbe</option></select></label></div>
    <div class="v-extra">${glob.map(x => { const an = P.glob?.[x.key] != null && P.glob[x.key] !== false; return `<div class="v-ex${an ? ' an' : ''}"><label class="fk-haken"><input type="checkbox" data-gex="${x.key}" ${an ? 'checked' : ''}> ${esc(x.name)}${x.g === 'ep' ? ' <span class="m">(E.P.)</span>' : ''}</label>${an ? `<input inputmode="decimal" data-gexm="${x.key}" value="${P.glob[x.key] === true ? '' : P.glob[x.key]}" placeholder="${z1(x.std || 1)}"><span class="m">${x.e}</span>` : `<span class="m">${preise[x.key]?.vk ? eur(preise[x.key].vk) + ' / ' + x.e : ''}</span>`}</div>`; }).join('')}</div>
    <p class="fk-zw">Eigene Positionen</p>${(P.frei || []).map((x, i) => `<div class="v-frei"><textarea data-frei="${i}" data-fk="text" rows="2" placeholder="Text der Position (2. Zeile = Beschreibung)">${esc(x.text || '')}</textarea><input inputmode="decimal" data-frei="${i}" data-fk="menge" value="${x.menge ?? ''}" placeholder="Menge"><input data-frei="${i}" data-fk="e" value="${esc(x.e || 'psch')}" placeholder="Einh."><input inputmode="decimal" data-frei="${i}" data-fk="vk" value="${x.vk ?? ''}" placeholder="VK netto"><select data-frei="${i}" data-fk="g"><option value="arb" ${x.g === 'arb' ? 'selected' : ''}>Arbeit</option><option value="mat" ${x.g === 'mat' ? 'selected' : ''}>Material</option><option value="son" ${x.g === 'son' ? 'selected' : ''}>Sonstiges</option><option value="ep" ${x.g === 'ep' ? 'selected' : ''}>Eventualpos.</option></select><select data-frei="${i}" data-fk="raum"><option value="">ohne Raum</option>${P.raeume.map(r => `<option value="${r.id}" ${x.raum === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select><button class="v-x" data-weg-frei="${i}" aria-label="Position löschen">✕</button></div>`).join('')}<button class="v-plus" id="v-frei-neu">＋ Eigene Position</button>
  </details>`;
  return raeume + allg + `<div class="d-fuss"><button class="knopf" data-vstep="0">Zurück</button><button class="knopf an" data-vstep="2">Weiter zur Kalkulation</button></div>`;
}

// ---------- Schritt 3: Kalkulation ----------
const G_NAME = { mat: 'Material', arb: 'Arbeitsleistungen', son: 'Sonstiges', ep: 'Eventualpositionen (nicht in der Summe)' };
function kalkHtml(erg) {
  if (!erg.pos.length) return `<p class="leer" style="margin:24px auto">Noch nichts zu rechnen. Erst Räume mit Maßen anlegen.</p>`;
  const teil = g => {
    const l = erg.pos.filter(x => x.g === g); if (!l.length) return '';
    let raum;
    return `<tr class="v-g"><td colspan="8">${G_NAME[g]}</td></tr>` + l.map(x => {
      const kopf = g === 'arb' && x.raum !== raum ? ((raum = x.raum), `<tr class="v-rk"><td colspan="8">${esc(x.raumName || 'ohne Raum')}</td></tr>`) : '';
      return kopf + `<tr class="${x.aus ? 'aus' : ''}"><td class="v-an"><input type="checkbox" data-aus="${esc(x.id)}" ${x.aus ? '' : 'checked'} aria-label="Position im Angebot"></td><td><b>${esc(x.text[0])}</b>${x.ph ? ' <span class="ph">Platzhalter</span>' : ''}${x.fehlt ? ' <span class="ph rot">Preis fehlt</span>' : ''}<span class="u">${esc(x.text.slice(1).join(' · '))}</span>${x.info ? `<span class="u v-info">${esc(x.info)}</span>` : ''}</td><td class="r"><input inputmode="decimal" class="${x.mengeHand ? 'frei' : ''}" data-ovm="${esc(x.id)}" value="${z1(x.menge)}" aria-label="Menge"></td><td>${esc(x.e)}</td><td class="r"><input inputmode="decimal" class="${x.vkHand ? 'frei' : ''}" data-ovv="${esc(x.id)}" value="${z2(x.vk)}" aria-label="VK netto"></td><td class="r"><b>${eur(x.summe)}</b></td><td class="r ekc">${x.ek ? eur(x.ek * x.menge) : ''}</td><td>${x.mengeHand || x.vkHand ? `<button class="v-x" data-ov0="${esc(x.id)}" title="Menge und Preis wieder automatisch">↺</button>` : ''}</td></tr>`;
    }).join('');
  };
  const s = erg.summen, ertrag = s.mat - erg.ekMat;
  return `<table class="v-kalk"><thead><tr><th></th><th>Position</th><th class="r">Menge</th><th>Einh.</th><th class="r">VK netto</th><th class="r">Summe netto</th><th class="r ekc">EK</th><th></th></tr></thead><tbody>${['mat', 'arb', 'son', 'ep'].map(teil).join('')}</tbody></table>
  <div class="fsum v-summen"><table><tbody><tr><td>Material</td><td class="r">${eur(s.mat)}</td></tr><tr><td>Arbeitsleistungen</td><td class="r">${eur(s.arb)}</td></tr>${s.son ? `<tr><td>Sonstiges</td><td class="r">${eur(s.son)}</td></tr>` : ''}<tr class="sum"><td>Summe netto</td><td class="r">${eur(s.netto)}</td></tr><tr><td>19 % MwSt.</td><td class="r">${eur(s.netto * 0.19)}</td></tr><tr class="sum"><td>Endsumme brutto</td><td class="r">${eur(s.netto * 1.19)}</td></tr>${s.ep ? `<tr><td class="m">Eventualpositionen (nicht enthalten)</td><td class="r m">${eur(s.ep)}</td></tr>` : ''}<tr><td class="m">Lohnanteil netto (§ 35a)</td><td class="r m">${eur(erg.lohn)}</td></tr></tbody></table>
  <table class="ertrag ek"><tbody><tr><td>EK Material netto</td><td class="r">${eur(erg.ekMat)}</td></tr><tr class="sum gewinn"><td>Ertrag Material</td><td class="r">${eur(ertrag)}${s.mat ? ' · ' + z1(Math.round(ertrag / s.mat * 1000) / 10) + ' %' : ''}</td></tr><tr><td>Arbeitsleistungen + Sonstiges</td><td class="r">${eur(s.arb + s.son)}</td></tr></tbody></table></div>
  <p class="m">Mengen und Preise sind änderbar (grün = von Hand). Haken weg = Position nicht im Angebot. Material wird auf volle Gebinde gerundet; die grauen Zeilen zeigen, wie die Menge zustande kommt.</p>
  <div class="d-fuss"><button class="knopf" data-vstep="1">Zurück</button><button class="knopf an" data-vstep="3">Weiter zu den Kundendaten</button></div>`;
}

// ---------- Schritt 4: Kunde (wie NEO-Kundenstamm) ----------
function kundeHtml() {
  const f = (k, l, typ = 'text', w = '', extra = '') => `<label class="fk ${w}"><span>${l}</span><input data-kd="${k}" type="${typ}" value="${esc(kunde[k])}" ${extra}></label>`;
  const fa = kunde.art === 'firma', anr = fa ? ['', 'Herr', 'Frau'] : ['Herr', 'Frau', 'Familie'];
  const h = { ...R.HINWEISE_STD, ...(P.hinweise || {}) };
  return `<div class="formular"><div class="fk breit"><span>Kunde</span><div class="seg seg2"><label class="${fa ? '' : 'an'}"><input type="radio" name="vkart" data-kd="art" value="privat" ${fa ? '' : 'checked'}>Privat</label><label class="${fa ? 'an' : ''}"><input type="radio" name="vkart" data-kd="art" value="firma" ${fa ? 'checked' : ''}>Unternehmen</label></div></div>${fa ? f('firmenname', 'Firmenname', 'text', 'breit') : ''}${fa ? '<p class="fk breit fk-zw">Ansprechpartner (freiwillig)</p>' : ''}<label class="fk"><span>Anrede</span><select data-kd="anrede">${anr.map(a => `<option value="${a}" ${a === (kunde.anrede || '') ? 'selected' : ''}>${a || '–'}</option>`).join('')}</select></label>${f('titel', 'Titel', 'text', '', 'placeholder="z. B. Dr."')}${f('vorname', 'Vorname')}${f('nachname', 'Nachname')}${f('strasse', 'Straße, Hausnummer', 'text', 'breit')}<div class="fk breit fk-plz">${f('plz', 'PLZ', 'text', '', 'inputmode="numeric" maxlength="5"')}${f('ort', 'Ort')}</div>${f('telefon', 'Telefon', 'tel')}${f('email', 'E-Mail', 'email')}
  <p class="fk breit fk-zw">Angebot</p>${f('betreff', 'Referenz / Bauvorhaben', 'text', 'breit')}${f('ueberschrift', 'Überschrift', 'text', 'breit', 'placeholder="Angebot über Fliesenarbeiten"')}${f('lieferzeit', 'Lieferzeit Material', 'text', 'breit', 'placeholder="z. B. ca. 4-6 Wochen (leer = kein Satz)"')}${f('berater', 'Berater (Unterschrift)')}${f('zeichen', 'Zeichen', 'text', '', 'placeholder="z. B. WA"')}
  <label class="fk breit"><span>Zahlungsbedingungen</span><select data-pk="zahlung">${Object.entries(R.ZAHLUNG_NAMEN).map(([k, n]) => `<option value="${k}" ${P.zahlung === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="fk breit"><span>Hinweise im Angebot</span>${Object.entries(R.HINWEISE).map(([k, v]) => `<label class="fk-haken"><input type="checkbox" data-hw="${k}" ${h[k] ? 'checked' : ''}> ${esc(v.name)}${k === 'lohn35a' ? ' (nur bei Privatkunden)' : ''}</label>`).join('')}</div>
  ${f('angnr', 'Angebotsnummer', 'text', '', `placeholder="${esc(angebotsNr || 'leer = automatisch')}"`)}</div>
  <div class="d-fuss"><button class="knopf" data-vstep="2">Zurück</button><button class="knopf an" data-vstep="4">Angebot ansehen</button></div>`;
}

// ---------- Schritt 5: Angebot (Vorschau = dieselben Zeichenbefehle wie das PDF) ----------
function nummer() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `F-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
function daten(erg) {
  angebotsNr = angebotsNr || nummer();
  const a = R.angebotAufbau(erg, P, preise);
  a.block = [['Zahlungsbedingungen:', true], ['', false], ...a.zahlung.map(t => [t, false]), ['', false], ...a.hinweise.flatMap(t => [[t, false]]), ['', false], ...angebot.gueltig(new Date()).map(t => [t, false]), ['', false], [angebot.UNTERSCHRIFT, true], ['', false], ['Auftrag erteilt:', true]];
  const k = { ...kunde, ueberschrift: kunde.ueberschrift || 'Angebot über Fliesenarbeiten' };
  return { nummer: kunde.angnr || angebotsNr, datum: new Date(), kunde: k, berater: kunde.berater, a, anschreiben: [angebot.anrede(k), '', ...R.anschreibenText(kunde.lieferzeit)] };
}
function angebotHtml(erg) {
  if (!erg.pos.length) return `<p class="leer" style="margin:24px auto">Noch keine Positionen.</p>`;
  if (!window.jspdf) { setTimeout(() => schritt === 4 && zeigen(), 400); return '<p class="leer" style="margin:24px auto">Vorschau wird geladen …</p>'; }
  const d = daten(erg), bilder = C.bilder() || {};
  const { B, KOPF_H, FUSS_H } = angebot.BLATT, u = pt => (pt / B * 100).toFixed(3) + 'cqw';
  const zeichne = o => {
    if (o.t === 'kopf') return `<img class="bk" src="${bilder.kopf}" alt="Briefkopf" style="height:${u(KOPF_H)}">`;
    if (o.t === 'fuss') return `<img class="bf" src="${bilder.fuss}" alt="Fußzeile" style="height:${u(FUSS_H)}">`;
    if (o.t === 'band') return `<div class="bband" style="height:${u(70)}"></div>`;
    if (o.t === 'linie') return `<div class="bl" style="left:${u(o.x1)};top:${u(o.y - o.w / 2)};width:${u(o.x2 - o.x1)};height:${u(o.w)}"></div>`;
    if (o.t !== 'text') return '';
    const pos = o.rechts ? `right:${u(B - o.x)};text-align:right` : `left:${u(o.x)}`;
    return `<div class="bt${o.fett ? ' f' : ''}" style="${pos};top:${u(o.y - o.size * 0.93)};font-size:${u(o.size)};line-height:${u(o.size * 1.15)}${o.farbe ? `;color:rgb(${o.farbe},${o.farbe},${o.farbe})` : ''}">${esc(o.s)}</div>`;
  };
  const warn = !angebot.kundeName(kunde) ? `<p class="v-warn">Für das PDF fehlt noch ${kunde.art === 'firma' ? 'der Firmenname' : 'der Nachname'} (Schritt Kunde).</p>` : '';
  return `${warn}<div class="papier">${angebot.seiten(d, bilder).map(ops => `<div class="blatt a4">${ops.map(zeichne).join('')}</div>`).join('')}</div>
  <div class="d-fuss"><button class="knopf an" id="v-pdf">PDF erstellen</button><button class="knopf" id="v-ksp">Kalkulation in OneDrive speichern</button><button class="knopf" data-vstep="3">Zurück</button></div><p class="netto" id="v-msg" style="margin:8px 0 0"></p>`;
}
async function pdf() {
  const msg = $('v-msg');
  if (!angebot.kundeName(kunde)) { schritt = 3; zeigen(); C.toast(kunde.art === 'firma' ? 'Für das PDF fehlt noch der Firmenname.' : 'Für das PDF fehlt noch der Nachname des Kunden.'); return; }
  const d = daten(rechnen());
  const blob = angebot.erstelle(d, C.bilder() || {});
  const name = `Ihr Angebot Fliesenarbeiten ${d.nummer}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.pdf';
  const datei = new File([blob], name, { type: 'application/pdf' }), url = URL.createObjectURL(blob);
  const teilbar = !!navigator.canShare?.({ files: [datei] });
  msg.innerHTML = `<span class="pdf-fertig">PDF fertig: ${esc(name)}</span><span class="pdf-kn">${teilbar ? '<button class="knopf an" id="v-teilen">Senden (WhatsApp, Mail …)</button>' : ''}<a class="knopf${teilbar ? '' : ' an'}" href="${url}" download="${esc(name)}">PDF speichern</a><a class="knopf" href="${url}" target="_blank" rel="noopener">Ansehen</a></span><span id="v-odmsg"></span>`;
  $('v-teilen')?.addEventListener('click', () => navigator.share({ files: [datei], title: name.replace(/\.pdf$/, '') }).catch(() => {}));
  if (await C.od.konto()) {
    $('v-odmsg').textContent = 'Wird in OneDrive abgelegt …';
    try { await C.od.angebotSpeichern(name, blob); await kalkSpeichern(d.nummer, true); $('v-odmsg').textContent = 'In OneDrive unter „MW Fliesen-Angebote“ gespeichert (mit Kalkulation).'; }
    catch (e) { $('v-odmsg').textContent = 'OneDrive: ' + e.message; }
  }
}
async function kalkSpeichern(nr, still) {
  const n = nr || kunde.angnr || angebotsNr || nummer();
  const name = `${n} ${angebot.kundeName(kunde) || P.raeume.map(r => r.name).join(' ')}`.replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) + '.json';
  const { kundeArt, ...p } = P;
  await C.od.kalkSpeichern(name, JSON.stringify({ format: 'fliesen-verlegung', version: 1, gespeichert: new Date().toISOString(), nummer: n, projekt: p, kunde }));
  if (!still) C.toast('Kalkulation gespeichert: ' + name);
}

// ---------- Panels: Schnellmaß, Notizbuch, Text, SketchUp, Kalkulationen, Preise ----------
function panelHtml() {
  const zurueck = `<div class="d-fuss"><button class="knopf" data-panel="">Zurück</button></div>`;
  if (panel === 'schnell') {
    const m = panelDaten.schnell ||= { typ: 'bad', name: '', l: '', b: '', h: '1,20', hd: '', tb: '0,80', th: '2,01', db: '', dt: '', dusche: 'ecke', bodengleich: false };
    const f = (k, l, ph = '') => `<label class="fk"><span>${l}</span><input inputmode="decimal" data-sm="${k}" value="${esc(m[k])}" placeholder="${ph}"></label>`;
    const vor = R.schnellmass(sm(m)), w = R.raumWerte(vor);
    return `<h3>Raum mit Schnellmaß</h3><p class="m">Aus den Hauptmaßen entstehen die Formel-Zeilen wie im Notizbuch. Danach ist jede Zeile änderbar.</p>
    <div class="formular"><label class="fk"><span>Raumart</span><select data-sm="typ">${Object.entries(R.TYPEN).filter(([k]) => k !== 'treppe').map(([k, t]) => `<option value="${k}" ${m.typ === k ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label><label class="fk"><span>Name</span><input data-sm="name" value="${esc(m.name)}" placeholder="${esc(R.TYPEN[m.typ].name)}"></label>
    ${f('l', 'Länge m', '2,40')}${f('b', 'Breite m', '1,80')}${m.typ !== 'raum' ? f('h', 'Fliesenhöhe Wand m', '1,20') : ''}${f('tb', 'Türbreite m', '0,80')}${m.typ !== 'raum' ? f('th', 'Türhöhe m', '2,01') : ''}
    ${m.typ === 'bad' ? `<p class="fk breit fk-zw">Dusche (leer = keine)</p>${f('db', 'Dusche Breite m', '1,00')}${f('dt', 'Dusche Tiefe m', '1,20')}${f('hd', 'Fliesenhöhe Dusche m', '2,50')}<label class="fk"><span>Lage</span><select data-sm="dusche"><option value="ecke" ${m.dusche === 'ecke' ? 'selected' : ''}>in der Ecke (2 Wände)</option><option value="nische" ${m.dusche === 'nische' ? 'selected' : ''}>in Nische (3 Wände)</option></select></label><label class="fk-haken fk breit"><input type="checkbox" data-sm="bodengleich" ${m.bodengleich ? 'checked' : ''}> bodengleich (Zulage Dusche, Dichtband rundum)</label>` : ''}</div>
    <div class="v-vor"><b>Ergebnis</b>${['wand', 'boden', 'sockel', 'dichtband'].filter(k => (vor.zeilen[k] || []).some(z => z.t)).map(k => `<div><span>${R.POS[k].name}: <b>${z2(w[k])} ${R.POS[k].einheit}</b></span>${vor.zeilen[k].filter(z => z.t).map(z => `<code>${esc(z.t)}${z.m ? ' [' + R.MARKEN[z.m] + ']' : ''}</code>`).join('')}</div>`).join('') || '<p class="m">Länge und Breite eintragen.</p>'}${w.abdichtung ? `<div><span>Abdichtung: <b>${z2(w.abdichtung)} m²</b></span></div>` : ''}</div>
    <div class="d-fuss"><button class="knopf an" id="v-sm-ok" ${+num(m.l) && +num(m.b) ? '' : 'disabled'}>Raum übernehmen</button><button class="knopf" data-panel="">Abbrechen</button></div>`;
  }
  if (panel === 'notizbuch') {
    const d = panelDaten.nb;
    let inhalt;
    if (!d) inhalt = '<p class="m">Wird aus dem OneDrive geladen …</p>';
    else if (d.fehler) inhalt = `<p class="v-warn">${esc(d.fehler)}</p>`;
    else if (!d.liste.length) inhalt = '<p class="m">Keine Aufmaß-Notiz im Notizbuch gefunden.</p>';
    else inhalt = `<div class="v-nb">${d.liste.map((n, i) => `<button class="v-tr" data-nb="${i}"><b>${esc(n.titel)}</b><span>${esc(n.ort || '')}${n.ort ? ' · ' : ''}${new Date(n.geaendert).toLocaleDateString('de-DE')} · ${n.aufmass.raeume.length} Raum/Räume: ${esc(n.aufmass.raeume.map(r => r.name).join(', '))}</span></button>`).join('')}</div>`;
    return `<h3>Aufmaß aus dem Notizbuch</h3><p class="m">Liest die Aufmaß-Notizen aus deinem OneDrive (Ordner „Notizbuch“). Das Notizbuch wird dabei nicht verändert. Neue Räume kommen zu den vorhandenen dazu.</p>${inhalt}${zurueck}`;
  }
  if (panel === 'text') return `<h3>Aufmaß als Text einfügen</h3><p class="m">Im Notizbuch im Aufmaß auf „Text kopieren“ tippen und hier einfügen. Räume, Formel-Zeilen, Markierungen (Dusche, Wanne, Ablage) und Stückzahlen werden übernommen.</p><textarea id="v-text" rows="12" placeholder="Bad&#10;  Geflieste Wandfläche: 12,40 m²&#10;    (2,40+1,80)x2x1,20 = 10,08 m²&#10;…"></textarea><div class="d-fuss"><button class="knopf an" id="v-text-ok">Übernehmen</button><button class="knopf" data-panel="">Abbrechen</button></div><p class="m" id="v-text-msg"></p>`;
  if (panel === 'sketchup') {
    const d = panelDaten.su;
    return `<h3>Flächen aus SketchUp</h3><p class="m">In SketchUp Pro „Datei › Bericht erstellen“ (Generate Report) mit Tag/Ebene bzw. Name und Fläche als CSV speichern. Flächen am besten mit Tags wie „Bad Wand“, „Bad Boden“, „Bad Dusche“, „Flur Boden“ benennen. Auch eine eigene Tabelle (Name; Fläche) geht. Werte ohne Einheit in mm² werden erkannt.</p>
    <div class="v-leiste"><label class="knopf">CSV-Datei wählen<input type="file" id="v-su-datei" accept=".csv,.txt,.tsv" hidden></label></div><textarea id="v-su-text" rows="6" placeholder="Name;Tag;Fläche&#10;Fläche1;Bad Wand;3,5 m²">${esc(d?.text || '')}</textarea><button class="knopf" id="v-su-lesen">Lesen</button>
    ${d?.liste ? (d.liste.length ? `<table class="v-kalk"><thead><tr><th>Gruppe aus SketchUp</th><th>Raum</th><th>Position</th><th class="r">Wert</th></tr></thead><tbody>${d.liste.map((x, i) => `<tr><td>${esc(x.gruppe)}</td><td><input data-su="${i}" data-suk="raum" value="${esc(x.raum)}"></td><td><select data-su="${i}" data-suk="pos">${[['wand', 'Wand'], ['dusche', 'Wand Dusche (Abdichtung)'], ['boden', 'Boden'], ['sockel', 'Sockel lfm'], ['', 'nicht übernehmen']].map(([k, n]) => `<option value="${k}" ${(x.marke === 'dusche' && x.pos === 'wand' ? 'dusche' : x.pos) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></td><td class="r">${z2(x.wert)} ${x.einheit}</td></tr>`).join('')}</tbody></table><div class="d-fuss"><button class="knopf an" id="v-su-ok">Übernehmen</button></div>` : '<p class="v-warn">Keine Flächen erkannt. Die Tabelle braucht eine Spalte „Fläche“ oder „Area“.</p>') : ''}${zurueck}`;
  }
  if (panel === 'kalk') {
    const d = panelDaten.kalk;
    return `<h3>Kalkulationen</h3><p class="m">Gespeichert im eigenen OneDrive unter „MW Fliesen-Angebote/Kalkulationen“ (mit Kundendaten, nicht im Browser). Beim PDF wird die Kalkulation automatisch mitgespeichert.</p><div class="v-leiste"><button class="knopf an" id="v-ksp2">Aktuelle Kalkulation speichern</button></div>
    ${!d ? '<p class="m">Wird geladen …</p>' : d.fehler ? `<p class="v-warn">${esc(d.fehler)}</p>` : d.liste.length ? `<div class="v-nb">${d.liste.map((x, i) => `<button class="v-tr" data-kl="${i}"><b>${esc(x.name.replace(/\.json$/, ''))}</b><span>${new Date(x.lastModifiedDateTime).toLocaleString('de-DE')}</span></button>`).join('')}</div>` : '<p class="m">Noch keine Kalkulation gespeichert.</p>'}${zurueck}`;
  }
  if (panel === 'preise') return preiseHtml() + zurueck;
  return zurueck;
}
const sm = m => ({ ...m, ...Object.fromEntries(['l', 'b', 'h', 'hd', 'tb', 'th', 'db', 'dt'].map(k => [k, num(m[k]) || 0])) });

function preiseHtml() {
  const reihe = (key, name, e) => { const p = preise[key] || {}; return `<tr><td>${esc(name)}<span class="u">${esc(p.q || '')}</span></td><td>${esc(e)}</td><td class="r"><input inputmode="decimal" data-pr="${key}" data-prk="vk" value="${p.vk ?? ''}" placeholder="${key === 'mat_klein' ? 'auto' : ''}"></td><td class="r ekc"><input inputmode="decimal" data-pr="${key}" data-prk="ek" value="${p.ek ?? ''}"></td><td><label class="fk-haken"><input type="checkbox" data-pr="${key}" data-prk="ph" ${p.ph ? 'checked' : ''}> Platzhalter</label></td></tr>`; };
  const gruppe = (g, titel) => `<tr class="v-g"><td colspan="5">${titel}</td></tr>` + R.LV.filter(x => x.g === g || (g === 'arb' && x.g === 'ep' && x.raum)).filter(x => g !== 'ep' || !x.raum).map(x => x.key === 'son_baustelle' ? ['klein', 'mittel', 'gross'].map(s => reihe('son_baustelle_' + s, `Baustelle einrichten (${s})`, 'psch')).join('') : reihe(x.key, x.name, x.e)).join('');
  return `<h3>Preise Verlegung</h3><p class="m">VK und EK netto je Einheit. ${preisStand ? 'Stand ' + esc(preisStand) + ', ' : ''}Quelle: ${esc(preisQuelle || '–')}. Gespeichert wird in OneDrive „MW Fliesen-Katalog/App/verlegung.json“ (nie im öffentlichen Code). Platzhalter sind Schätzungen, die noch bestätigt werden müssen.</p>
  <div class="v-leiste"><button class="knopf an" id="v-pr-sp">In OneDrive speichern</button><label class="knopf">Datei laden<input type="file" id="v-pr-datei" accept=".json" hidden></label><button class="knopf" id="v-pr-dl">Herunterladen</button></div><p class="m" id="v-pr-msg"></p>
  <table class="v-kalk v-preise"><thead><tr><th>Leistung / Material</th><th>Einh.</th><th class="r">VK netto</th><th class="r ekc">EK netto</th><th></th></tr></thead><tbody>${gruppe('mat', 'Material')}${gruppe('arb', 'Arbeitsleistungen und Zusatzarbeiten')}${gruppe('son', 'Sonstiges')}${gruppe('ep', 'Eventualpositionen')}</tbody></table>`;
}

// ---------- Ereignisse ----------
let gebunden = false;
export function binden() {
  if (gebunden) return; gebunden = true;
  const d = D();
  d.addEventListener('click', klick);
  d.addEventListener('change', aendern);
  d.addEventListener('input', eingabe);
  d.addEventListener('toggle', e => { if (e.target.matches?.('details.v-raum')) { /* offen lassen */ } }, true);
}
const raum = el => P.raeume[+el.dataset.r];
async function klick(e) {
  const t = e.target, d = D();
  if (t === d || t.closest('#vzu')) { d.close(); return; }
  const b = t.closest('button, [data-panel]');
  if (!b) return;
  if (b.classList.contains('ek-t2')) { C.ekUmschalten ? C.ekUmschalten() : document.body.classList.toggle('ohne-ek'); zeigen(); return; }
  if (b.dataset.vstep != null) { schritt = +b.dataset.vstep; panel = null; zeigen(); d.querySelector('.d-body').scrollTop = 0; return; }
  if (b.dataset.panel != null) { panel = b.dataset.panel || null; zeigen(); d.querySelector('.d-body').scrollTop = 0; panelLaden(); return; }
  if (b.dataset.neu) { const r = R.neuerRaum(R.TYPEN[b.dataset.neu].name, b.dataset.neu); P.raeume.push(r); fertig(); return; }
  if (b.id === 'v-neu') { if (P.raeume.length && !b.dataset.sicher) { b.dataset.sicher = '1'; b.textContent = 'Wirklich alles löschen? Nochmal tippen'; b.classList.add('an'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sicher; b.textContent = 'Neu beginnen'; b.classList.remove('an'); } }, 4000); return; } P = neuesProjekt(); kunde = { ...KUNDE_LEER, berater: kunde.berater, zeichen: kunde.zeichen }; angebotsNr = ''; fertig(); return; }
  if (b.dataset.plus) { const [ri, k] = b.dataset.plus.split('|'); (P.raeume[ri].zeilen[k] ||= []).push({ id: R.uid(), t: '' }); fertig(); d.querySelector(`.v-f[data-r="${ri}"][data-p="${k}"]:last-of-type`)?.focus(); const l = [...d.querySelectorAll(`.v-f[data-r="${ri}"][data-p="${k}"]`)].pop(); l?.focus(); return; }
  if (b.dataset.wegZ) { const [ri, k, zi] = b.dataset.wegZ.split('|'); const zs = P.raeume[ri].zeilen[k]; zs.splice(+zi, 1); if (!zs.length) zs.push({ id: R.uid(), t: '' }); fertig(); return; }
  if (b.dataset.wegR != null) { P.raeume.splice(+b.dataset.wegR, 1); fertig(); return; }
  if (b.dataset.hoch != null) { const i = +b.dataset.hoch; [P.raeume[i - 1], P.raeume[i]] = [P.raeume[i], P.raeume[i - 1]]; fertig(); return; }
  if (b.dataset.kopie != null) { const r = JSON.parse(JSON.stringify(P.raeume[+b.dataset.kopie])); r.id = R.uid(); r.name += ' (Kopie)'; P.raeume.splice(+b.dataset.kopie + 1, 0, r); fertig(); return; }
  if (b.dataset.q != null) { const r = raum(b); r.k[b.dataset.wo] = { q: b.dataset.q, kl: r.k[b.dataset.wo]?.kl || '' }; fertig(); return; }
  if (b.dataset.wiewand) { const r = raum(b); r.k.boden = { ...r.k.wand }; fertig(); return; }
  if (b.dataset.fw === 'anders') { const r = raum(b); r.k[b.dataset.wo] = { q: 'katalog', kl: r.k[b.dataset.wo]?.kl || '' }; fertig(); return; }
  if (b.dataset.tid) {
    const r = raum(b), tt = finde(b.dataset.tid), i = tt.fm.findIndex(x => !x.e);
    r.k[b.dataset.wo] = { q: 'katalog', id: tt.id, i, kl: r.k[b.dataset.wo]?.kl || '' }; fertig(); return;
  }
  if (b.id === 'v-frei-neu') { (P.frei ||= []).push({ id: R.uid(), text: '', menge: 1, e: 'psch', vk: '', g: 'arb' }); fertig(); return; }
  if (b.dataset.wegFrei != null) { P.frei.splice(+b.dataset.wegFrei, 1); fertig(); return; }
  if (b.dataset.ov0) { delete P.ov[b.dataset.ov0]; fertig(); return; }
  if (b.id === 'v-pdf') { pdf(); return; }
  if (b.id === 'v-ksp' || b.id === 'v-ksp2') { try { if (!(await C.od.konto())) throw new Error('Bitte zuerst in den Einstellungen anmelden.'); await kalkSpeichern(); if (panel === 'kalk') { panelDaten.kalk = null; zeigen(); panelLaden(); } } catch (err) { C.toast('Speichern ging nicht: ' + err.message); } return; }
  if (b.id === 'v-sm-ok') { const m = panelDaten.schnell; P.raeume.push(R.schnellmass(sm(m))); panelDaten.schnell = null; panel = null; fertig(); C.toast('Raum übernommen'); return; }
  if (b.dataset.nb != null) {
    const n = panelDaten.nb.liste[+b.dataset.nb], neu = n.aufmass.raeume.map(r => R.raumFertig({ ...JSON.parse(JSON.stringify(r)), id: R.uid() }));
    P.raeume.push(...neu); if (!kunde.betreff && n.titel) kunde.betreff = n.titel.replace(/^Aufmaß( Fliesen)?\s*/i, '').trim();
    panel = null; schritt = 0; fertig(); C.toast(`${neu.length} Raum/Räume aus „${n.titel}“ übernommen`); return;
  }
  if (b.id === 'v-text-ok') {
    const rs = R.ausNotizbuchText($('v-text').value);
    if (!rs.length) { $('v-text-msg').textContent = 'Kein Raum erkannt. Bitte den Text aus „Text kopieren“ im Aufmaß einfügen.'; return; }
    P.raeume.push(...rs); panel = null; fertig(); C.toast(`${rs.length} Raum/Räume übernommen`); return;
  }
  if (b.id === 'v-su-lesen') { panelDaten.su = { text: $('v-su-text').value, liste: R.ausSketchup($('v-su-text').value) }; zeigen(); return; }
  if (b.id === 'v-su-ok') { suUebernehmen(); return; }
  if (b.dataset.kl != null) {
    try { const x = panelDaten.kalk.liste[+b.dataset.kl], j = await C.od.kalkLaden(x.name); P = { ...neuesProjekt(), ...j.projekt }; P.raeume = P.raeume.map(R.raumFertig); kunde = { ...KUNDE_LEER, ...(j.kunde || {}) }; angebotsNr = j.nummer || ''; if (!kunde.angnr && j.nummer) kunde.angnr = j.nummer; panel = null; schritt = 2; fertig(); C.toast('Kalkulation geladen'); }
    catch (err) { C.toast('Laden ging nicht: ' + err.message); }
    return;
  }
  if (b.id === 'v-pr-sp') { preiseSpeichern(); return; }
  if (b.id === 'v-pr-dl') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([preisText()], { type: 'application/json' })); a.download = 'verlegung.json'; a.click(); return; }
}
function fertig() { speichern(); zeigen(); }
async function panelLaden() {
  if (panel === 'notizbuch' && !panelDaten.nb) {
    try { if (!(await C.od.konto())) throw new Error('Bitte zuerst in den Einstellungen bei Microsoft anmelden.'); panelDaten.nb = { liste: await C.od.notizbuchAufmasse() }; }
    catch (e) { panelDaten.nb = { fehler: e.message }; }
    if (panel === 'notizbuch') zeigen();
    setTimeout(() => { panelDaten.nb = null; }, 120e3);  // nach 2 Minuten neu laden
  }
  if (panel === 'kalk' && !panelDaten.kalk) {
    try { if (!(await C.od.konto())) throw new Error('Bitte zuerst in den Einstellungen bei Microsoft anmelden.'); panelDaten.kalk = { liste: await C.od.kalkListe() }; }
    catch (e) { panelDaten.kalk = { fehler: e.message }; }
    if (panel === 'kalk') zeigen();
    setTimeout(() => { panelDaten.kalk = null; }, 60e3);
  }
}
function suUebernehmen() {
  const liste = panelDaten.su.liste.filter(x => x.pos);
  const n0 = P.raeume.length;
  for (const x of liste) {
    let r = P.raeume.find(rr => rr.name.toLowerCase() === x.raum.toLowerCase());
    if (!r) { const typ = /bad|dusche/i.test(x.raum) ? 'bad' : /wc/i.test(x.raum) ? 'wc' : liste.some(y => y.raum === x.raum && y.pos !== 'boden' && y.pos !== 'sockel') ? 'bad' : 'raum'; r = R.neuerRaum(x.raum, typ); P.raeume.push(r); }
    const k = x.pos === 'dusche' ? 'wand' : x.pos;
    if (!R.TYPEN[r.typ].pos.includes(k)) r.typ = 'bad';
    const zs = (r.zeilen[k] || []).filter(z => z.t.trim());
    zs.push({ id: R.uid(), t: `${z2(x.wert)} SketchUp ${x.gruppe}`, ...(x.pos === 'dusche' ? { m: 'dusche' } : {}) });
    r.zeilen[k] = zs;
  }
  panel = null; panelDaten.su = null; fertig(); C.toast(`${liste.length} Flächen übernommen${P.raeume.length > n0 ? `, ${P.raeume.length - n0} neue Räume` : ''}`);
}
function preisText() { return JSON.stringify({ format: 'fliesen-verlegung-preise', stand: new Date().toISOString().slice(0, 10), preise, verbrauch }, null, 2); }
async function preiseSpeichern() {
  const msg = $('v-pr-msg');
  try {
    if (!(await C.od.konto())) throw new Error('Bitte zuerst in den Einstellungen anmelden.');
    msg.textContent = 'Wird gespeichert …';
    const etag = await C.od.speichereInApp('verlegung.json', preisText(), preisEtag || '');
    preiseSetzen({ preise, verbrauch, stand: new Date().toISOString().slice(0, 10) }, etag, 'OneDrive');
    msg.textContent = 'In OneDrive gespeichert.';
  } catch (e) { msg.textContent = e.status === 412 ? 'Die Datei wurde inzwischen woanders geändert. Bitte App neu laden und nochmal eintragen.' : 'Speichern ging nicht: ' + e.message; }
}

function eingabe(e) {
  const t = e.target;
  if (t.classList.contains('v-f')) {  // Formel live rechnen, ohne neu zu zeichnen
    const r = raum(t), z = r.zeilen[t.dataset.p][+t.dataset.z]; z.t = t.value;
    const er = R.rechne(t.value), s = D().querySelector(`[data-erg="${t.dataset.r}|${t.dataset.p}|${t.dataset.z}"]`);
    if (s) { s.textContent = er.leer ? '' : er.fehler ? '?' : z2(er.wert); s.classList.toggle('fehler', !!er.fehler); }
    return;
  }
  if (t.dataset.fsuch) { panelDaten['such' + t.dataset.r + t.dataset.wo] = t.value; $(`vt-${t.dataset.r}-${t.dataset.wo}`).innerHTML = trefferHtml(+t.dataset.r, t.dataset.wo); return; }
  if (t.dataset.sm != null && t.type !== 'checkbox' && t.tagName !== 'SELECT') { panelDaten.schnell[t.dataset.sm] = t.value; clearTimeout(eingabe.tm); eingabe.tm = setTimeout(() => { const f = document.activeElement?.dataset?.sm, pos = document.activeElement?.selectionStart; zeigen(); if (f) { const el = D().querySelector(`[data-sm="${f}"]`); el?.focus(); try { el?.setSelectionRange(pos, pos); } catch { /* */ } } }, 500); }
}
function aendern(e) {
  const t = e.target, v = t.value;
  if (t.classList.contains('v-f')) { raum(t).zeilen[t.dataset.p][+t.dataset.z].t = v; return fertig(); }
  if (t.dataset.m) { const z = raum(t).zeilen[t.dataset.p][+t.dataset.z]; if (v) z.m = v; else delete z.m; return fertig(); }
  if (t.dataset.rk) {
    const r = raum(t);
    if (t.dataset.rk === 'psch') r.psch = t.checked;
    else if (t.dataset.rk === 'typ') { r.typ = v; for (const k of Object.keys(R.POS)) if (!r.zeilen[k]?.length) r.zeilen[k] = [{ id: R.uid(), t: '' }]; }
    else r[t.dataset.rk] = v;
    return fertig();
  }
  if (t.dataset.stk) { raum(t).stk[t.dataset.stk] = Math.max(0, Math.round(num(v) || 0)); return fertig(); }
  if (t.dataset.fest) { const r = raum(t), x = num(v); if (x == null) delete r.fest[t.dataset.fest]; else r.fest[t.dataset.fest] = x; return fertig(); }
  if (t.dataset.fw && t.dataset.fw !== 'anders') {
    const w = raum(t).k[t.dataset.wo], k = t.dataset.fw;
    if (k === 'i') w.i = +v; else if (k === 'vk' || k === 'ek') { const x = num(v); if (x == null) delete w[k]; else w[k] = x; } else w[k] = v;
    return fertig();
  }
  if (t.dataset.k) { const r = raum(t), k = t.dataset.k; r.k[k] = t.type === 'checkbox' ? t.checked : k === 'silikon' ? num(v) : v; return fertig(); }
  if (t.dataset.ex) { const r = raum(t); r.k.extra ||= {}; if (t.checked) r.k.extra[t.dataset.ex] = true; else delete r.k.extra[t.dataset.ex]; return fertig(); }
  if (t.dataset.exm) { const r = raum(t), x = num(v); r.k.extra[t.dataset.exm] = x == null ? true : x; return fertig(); }
  if (t.dataset.gex) { P.glob ||= {}; if (t.checked) P.glob[t.dataset.gex] = true; else delete P.glob[t.dataset.gex]; return fertig(); }
  if (t.dataset.gexm) { const x = num(v); P.glob[t.dataset.gexm] = x == null ? true : x; return fertig(); }
  if (t.dataset.pk) { const k = t.dataset.pk; P[k] = ['verschnitt', 'rabatt'].includes(k) ? num(v) || 0 : v; return fertig(); }
  if (t.dataset.frei != null) { const x = P.frei[+t.dataset.frei], k = t.dataset.fk; x[k] = ['menge', 'vk'].includes(k) ? num(v) : v; return fertig(); }
  if (t.dataset.aus) { const o = P.ov[t.dataset.aus] ||= {}; if (t.checked) delete o.aus; else o.aus = true; if (!Object.keys(o).length) delete P.ov[t.dataset.aus]; return fertig(); }
  if (t.dataset.ovm || t.dataset.ovv) { const id = t.dataset.ovm || t.dataset.ovv, o = P.ov[id] ||= {}, x = num(v); o[t.dataset.ovm ? 'menge' : 'vk'] = x == null ? undefined : x; if (x == null) delete o[t.dataset.ovm ? 'menge' : 'vk']; return fertig(); }
  if (t.dataset.kd) { kunde[t.dataset.kd] = v; if (t.dataset.kd === 'art' && v === 'firma' && kunde.anrede === 'Familie') kunde.anrede = ''; angebotsNr = ''; speichern(); if (t.dataset.kd === 'art') zeigen(); return; }
  if (t.dataset.hw) { P.hinweise ||= {}; P.hinweise[t.dataset.hw] = t.checked; return fertig(); }
  if (t.dataset.sm != null) { panelDaten.schnell[t.dataset.sm] = t.type === 'checkbox' ? t.checked : v; return zeigen(); }
  if (t.dataset.su != null) { const x = panelDaten.su.liste[+t.dataset.su]; if (t.dataset.suk === 'pos') { x.pos = v === 'dusche' ? 'dusche' : v; x.marke = v === 'dusche' ? 'dusche' : ''; } else x.raum = v; return; }
  if (t.dataset.pr) { const p = preise[t.dataset.pr] ||= {}, k = t.dataset.prk; if (k === 'ph') p.ph = t.checked || undefined; else { const x = num(v); if (x == null) delete p[k]; else p[k] = x; } C.db.setze('verlegungPreise', { preise, verbrauch, stand: preisStand, etag: preisEtag, quelle: 'geändert, noch nicht gespeichert' }); preisQuelle = 'geändert, noch nicht in OneDrive gespeichert'; return; }
  if (t.id === 'v-su-datei' && t.files[0]) { t.files[0].text().then(s => { panelDaten.su = { text: s, liste: R.ausSketchup(s) }; zeigen(); }); return; }
  if (t.id === 'v-pr-datei' && t.files[0]) { t.files[0].text().then(s => { try { const d = JSON.parse(s); if (!d.preise) throw new Error(); preiseSetzen(d, preisEtag, 'Datei ' + t.files[0].name + ' (noch nicht in OneDrive)'); zeigen(); C.toast('Preise geladen'); } catch { C.toast('Das ist keine Preisdatei.'); } }); return; }
}
