// Zusätze im Katalog: Merkliste, Vergleich, ähnliche Fliesen, Fotosuche, Muster beim Werk anfordern, Projektfotos.
// main.js ruft binden(C) mit seinen Hilfsfunktionen auf (C = Kontext, siehe main.js „Zusätze“).
import * as merk from './merkliste.js';
import * as ae from './aehnlich.js';

let C;
const $ = id => document.getElementById(id);
export const FIRMA = ['Marmor-Walz GmbH', 'Hornbachstraße 3', '76879 Bornheim', 'Deutschland'];

export function binden(kontext) {
  C = kontext;
  document.body.insertAdjacentHTML('beforeend', '<div class="z-leiste" id="z-leiste" hidden></div><input type="file" id="foto-in" accept="image/*" hidden><input type="file" id="ref-in" accept="image/*" hidden>');
  $('z-leiste').addEventListener('click', e => {
    if (e.target.closest('#zl-merk')) merklisteZeigen();
    if (e.target.closest('#zl-ver')) vergleichZeigen();
  });
  $('foto-in').addEventListener('change', fotoGewaehlt);
  $('ref-in').addEventListener('change', refGewaehlt);
  $('xdlg').addEventListener('click', xKlick);
  $('xdlg').addEventListener('change', xAenderung);
  leiste();
}

// ---------- untere Leiste: Merkliste / Vergleich ----------
export function leiste() {
  const m = merk.anzahl(), v = merk.vergleichListe().length, l = $('z-leiste');
  if (!l) return;
  l.hidden = !m && !v;
  l.innerHTML = `${m ? `<button id="zl-merk"><span aria-hidden="true">★</span> ${C.esc(merk.aktiv().name)} <b>${m}</b></button>` : ''}${v ? `<button id="zl-ver"><span aria-hidden="true">⇄</span> Vergleich <b>${v}</b></button>` : ''}`;
}

// ---------- Detail: Knöpfe und Abschnitte ----------
export const detailKopf = t => `<span class="d-merk"><button class="rund${merk.gemerkt(t.id) ? ' an' : ''}" id="d-merk" title="${merk.gemerkt(t.id) ? 'Von der Merkliste nehmen' : 'Auf die Merkliste'}" aria-label="Merken">${merk.gemerkt(t.id) ? '★' : '☆'}</button><button class="rund${merk.imVergleich(t.id) ? ' an' : ''}" id="d-ver" title="Vergleichen (bis zu 3 Fliesen)" aria-label="Vergleichen">⇄</button></span>`;

export function detailAbschnitte(t) {
  const lager = C.lager?.fuer(t.id) || [];
  const refs = refsFuer(t.id);
  const ae = aehnlicheHtml(t);
  return `${lager.length ? `<p class="d-lager">Auf Lager: ${lager.map(p => `<b>${C.menge(p.m2)} m²</b> ${C.esc(p.f || '')}${p.st ? ' ' + C.mm(p.st) : ''} für ${C.eur(p.vkb)}/m²${p.platz ? ' · Platz ' + C.esc(p.platz) : ''}`).join(' · ')} <button class="link" id="d-lager">ansehen</button></p>` : ''}
  ${refs.length || C.istBesitzer() ? `<section class="d-ab"><h3>Eure Projekte${refs.length ? ` <span>${refs.length}</span>` : ''}</h3>${refs.length ? `<div class="ref-reihe">${refs.map(r => `<button class="ref" data-ref="${C.esc(r.datei)}" title="${C.esc(r.titel || '')}"><img alt="${C.esc(r.titel || 'Projektfoto')}" data-refbild="${C.esc(r.datei)}"><span>${C.esc(r.titel || '')}</span></button>`).join('')}</div>` : '<p class="m">Noch keine Fotos von verlegten Projekten mit dieser Fliese.</p>'}${C.istBesitzer() ? '<button class="knopf leise" id="d-refneu">Projektfoto hinzufügen</button>' : ''}</section>` : ''}
  ${ae}`;
}

function aehnlicheHtml(t) {
  const liste = ae.aehnliche(t, C.T(), u => C.abWert(u), 8);
  if (!liste.length) return '';
  return `<section class="d-ab"><h3>Ähnliche Fliesen</h3><div class="ae-reihe">${liste.map(({ t: u, guenstiger }) => `<button class="ae" data-ae="${C.esc(u.id)}">${u.img ? `<span class="ae-b">${C.tBild(u, 'klein')}</span>` : `<span class="ae-b" style="${C.muster(u)}"></span>`}<b>${C.esc(u.s)} ${C.esc(u.n)}</b><span>${C.esc(u.h)}</span><span class="ae-p">ab ${C.eur(C.abWert(u))}/m²${guenstiger ? ' <i>günstiger</i>' : ''}</span></button>`).join('')}</div></section>`;
}

// Nach dem Zeichnen des Details: Projektfotos laden
export function nachDetail(wurzel = '#dlg') { document.querySelectorAll(wurzel + ' img[data-refbild]').forEach(async im => { const u = await refUrl(im.dataset.refbild); if (u) im.src = u; }); }

// Klicks im Detail, die hierher gehören. Liefert true, wenn erledigt.
export function detailKlick(e, t) {
  if (e.target.closest('#d-merk')) { const drin = merk.umschalten(t.id); C.toast(drin ? `Auf „${merk.aktiv().name}“ gemerkt` : 'Von der Merkliste genommen'); C.detail(t.id); leiste(); return true; }
  if (e.target.closest('#d-ver')) { const r = merk.vergleichUmschalten(t.id); if (r === 'voll') C.toast(`Höchstens ${merk.MAX_V} Fliesen. Erst eine aus dem Vergleich nehmen.`); else { C.toast(r ? 'Zum Vergleich hinzugefügt' : 'Aus dem Vergleich genommen'); C.detail(t.id); leiste(); } return true; }
  const a = e.target.closest('[data-ae]'); if (a) { C.detail(a.dataset.ae); $('dlg').querySelector('.d-body')?.scrollTo(0, 0); $('dlg').scrollTo?.(0, 0); return true; }
  if (e.target.closest('#d-muster')) { $('d-vlform').innerHTML = musterForm(t); $('d-vlform').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return true; }
  if (e.target.closest('#mu-ab')) { $('d-vlform').innerHTML = ''; return true; }
  if (e.target.closest('#mu-mail')) { musterMail(t); return true; }
  if (e.target.closest('#mu-kopie')) { const m = musterText(t); navigator.clipboard?.writeText(m.betreff + '\n\n' + m.text).then(() => C.toast('Text kopiert')); return true; }
  if (e.target.closest('#d-refneu')) { $('ref-in').dataset.id = t.id; $('ref-in').click(); return true; }
  const r = e.target.closest('[data-ref]'); if (r) { refGross(r.dataset.ref); return true; }
  if (e.target.closest('#d-lager')) { C.lagerOeffnen?.(); return true; }
  return false;
}

// ---------- Merkliste ----------
export function merklisteZeigen() {
  const l = merk.aktiv(), ts = l.ids.map(id => C.T().find(t => t.id === id)).filter(Boolean);
  xOeffnen(`<h2>Merkliste</h2><p class="m">Nur auf diesem Gerät. Name z. B. „Bad OG“, bitte ohne Kundendaten.</p>
  <div class="ml-kopf"><select id="ml-wahl" aria-label="Merkliste wählen">${merk.listen().map((x, i) => `<option value="${i}" ${x.an ? 'selected' : ''}>${C.esc(x.name)} (${x.n})</option>`).join('')}</select><input id="ml-name" value="${C.esc(l.name)}" maxlength="40" aria-label="Name der Merkliste"><button class="knopf" id="ml-neu">Neue Liste</button></div>
  ${ts.length ? `<div class="ml-liste">${ts.map(t => `<div class="ml-z"><button class="ml-b" data-oeffne="${C.esc(t.id)}">${t.img ? C.tBild(t, 'klein') : `<span style="${C.muster(t)}"></span>`}</button><div class="ml-t"><b>${C.esc(t.s)} ${C.esc(t.n)}</b><span>${C.esc(t.h)} · ${C.esc(t.optik || '')} · ab ${C.eur(C.abWert(t))}/m²${t.nr.length ? ' · ' + C.esc(C.nrText(t)) : ''}</span></div><button class="knopf" data-oeffne="${C.esc(t.id)}">Öffnen</button><button class="add weg" data-mlweg="${C.esc(t.id)}" aria-label="Entfernen">✕</button></div>`).join('')}</div>` : '<p class="leer">Noch nichts gemerkt. Im Fenster einer Fliese oben auf ☆ tippen.</p>'}
  <div class="d-fuss">${ts.length >= 2 ? '<button class="knopf an" id="ml-ver">Die ersten 3 vergleichen</button>' : ''}${ts.length ? '<button class="knopf" id="ml-leer">Liste leeren</button>' : ''}${merk.listen().length > 1 ? '<button class="knopf leise" id="ml-weg">Liste löschen</button>' : ''}</div>
  <p class="m" style="margin-top:12px">Für das Angebot: Fliese öffnen, Menge eintragen, „In den Warenkorb“.</p>`, 'ml');
}

// ---------- Vergleich ----------
export function vergleichZeigen() {
  const ts = merk.vergleichListe().map(id => C.T().find(t => t.id === id)).filter(Boolean);
  if (!ts.length) { xZu(); return; }
  const uniq = (t, f) => [...new Set(t.fm.filter(x => !x.e).map(f).filter(Boolean))];
  const zeilen = [
    ['Hersteller', t => C.esc(t.h)], ['Optik', t => C.esc(t.optik || '–')], ['Farbe', t => C.esc(t.farbe || '–')],
    ['Formate cm', t => uniq(t, x => x.f).map(C.esc).join(', ') || '–'], ['Stärken', t => uniq(t, x => x.st).sort((a, b) => a - b).map(C.mm).join(', ') || '–'],
    ['Oberflächen', t => uniq(t, x => x.ob).map(C.esc).join(', ') || '–'], ['Rutschhemmung', t => uniq(t, x => x.r).map(C.esc).join(', ') || '–'],
    ['VK ab (brutto/m²)', t => `<b>${C.eur(C.abWert(t))}</b>`], ['EK ab (netto/m²)', t => C.eur(Math.min(...t.fm.filter(x => !x.e).map(x => x.ek))), 'ekc'],
    ['Marge beim günstigsten', t => { const b = C.best(t); return Math.round(C.marge(b) * 100) + ' %'; }, 'ekc'],
    ['Zubehör', t => t.fm.filter(x => x.e).length ? t.fm.filter(x => x.e).map(x => C.esc(x.typ || 'Zubehör')).filter((v, i, a) => a.indexOf(v) === i).join(', ') : '–'],
    ['Ausstellung', t => t.nr.length ? C.esc(C.nrText(t)) : '–'], ['Fracht ab', t => C.esc(t.fm.some(x => x.ab === 'Vetschau') ? 'Vetschau' : 'Sassuolo')],
  ];
  xOeffnen(`<h2>Vergleich</h2><div class="vg" style="--n:${ts.length}"><div class="vg-z vg-bilder"><span></span>${ts.map(t => `<div class="vg-k"><button class="vg-b" data-oeffne="${C.esc(t.id)}">${t.img ? C.tBild(t, 'hoch') : `<span style="${C.muster(t)}"></span>`}</button><b>${C.esc(t.s)} ${C.esc(t.n)}</b><button class="link" data-vgweg="${C.esc(t.id)}">entfernen</button></div>`).join('')}</div>
  ${zeilen.map(([l, f, kl]) => `<div class="vg-z ${kl || ''}"><span>${l}</span>${ts.map(t => `<div>${f(t)}</div>`).join('')}</div>`).join('')}</div>
  <div class="d-fuss"><button class="knopf" id="vg-leer">Vergleich leeren</button></div>`, 'vg');
}

// ---------- gemeinsames Fenster ----------
function xOeffnen(html, art) {
  const d = $('xdlg');
  d.className = 'x-' + art;
  d.innerHTML = `<div class="d-wrap"><button class="zu" id="xzu" aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="d-body">${html}</div></div>`;
  if (!d.open) d.showModal();
  C.bilderLaden(d);
}
export const xZu = () => $('xdlg').open && $('xdlg').close();
export { xOeffnen };
function xKlick(e) {
  const d = $('xdlg');
  if (e.target === d || e.target.closest('#xzu')) { xZu(); return; }
  const o = e.target.closest('[data-oeffne]'); if (o) { xZu(); C.detail(o.dataset.oeffne); return; }
  const w = e.target.closest('[data-mlweg]'); if (w) { merk.entfernen(w.dataset.mlweg); merklisteZeigen(); leiste(); return; }
  if (e.target.closest('#ml-neu')) { merk.neueListe(); merklisteZeigen(); leiste(); $('ml-name')?.select(); return; }
  if (e.target.closest('#ml-leer')) { merk.leeren(); merklisteZeigen(); leiste(); return; }
  if (e.target.closest('#ml-weg')) { merk.listeLoeschen(); merklisteZeigen(); leiste(); return; }
  if (e.target.closest('#ml-ver')) { merk.vergleichLeeren(); merk.aktiv().ids.slice(0, merk.MAX_V).forEach(id => merk.vergleichUmschalten(id)); leiste(); vergleichZeigen(); return; }
  const v = e.target.closest('[data-vgweg]'); if (v) { merk.vergleichRaus(v.dataset.vgweg); leiste(); vergleichZeigen(); return; }
  if (e.target.closest('#vg-leer')) { merk.vergleichLeeren(); leiste(); xZu(); return; }
  if (e.target.closest('#ref-zu')) { xZu(); return; }
  C.xKlick?.(e);
}
function xAenderung(e) {
  if (e.target.id === 'ml-wahl') { merk.waehlen(e.target.value); merklisteZeigen(); leiste(); return; }
  if (e.target.id === 'ml-name') { merk.umbenennen(e.target.value); leiste(); return; }
  C.xAenderung?.(e);
}

// ---------- Fotosuche ----------
export const fotoStart = () => $('foto-in').click();
async function fotoGewaehlt(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const mks = [await ae.merkmaleAusDatei(f, 1), await ae.merkmaleAusDatei(f, 0.6), await ae.merkmaleAusDatei(f, 0.35)];
    const tr = ae.fotoSuche(mks, C.T(), 24);
    const vorschau = URL.createObjectURL(f);
    C.sonderListe({ titel: 'Ähnlich wie dein Foto', kopf: `<div class="foto-kopf"><img src="${vorschau}" alt="Dein Foto"><p class="m">Die App vergleicht Farbe, Helligkeit und Struktur der Bildmitte mit den Herstellerbildern. Das Foto bleibt auf dem Gerät. Fliesen ohne Herstellerbild fehlen in den Treffern.</p></div>`, ts: tr.map(x => x.t) });
  } catch (err) { console.warn(err); C.toast('Foto konnte nicht gelesen werden.'); }
}

// ---------- Muster beim Werk anfordern (Mail aus dem eigenen Mailprogramm) ----------
const ausfuehrungen = t => [...new Map(t.fm.filter(x => !x.e).map(x => [x.f + '|' + x.st + '|' + x.ob, x])).values()];
function empfaenger(t) {
  const k = C.kontakte()[t.h] || {};
  return [...(k.werk || []), ...(k.vertreter || [])].filter(p => p.mail);
}
function musterForm(t) {
  const em = empfaenger(t), au = ausfuehrungen(t);
  return `<form class="vl-form" id="mu-form" onsubmit="return false"><b>Muster beim Werk anfordern</b><p class="m" style="margin:0 0 10px">Öffnet eine fertige Mail in deinem Mailprogramm. Es wird nichts automatisch verschickt.</p>
  <div class="formular"><label class="fk breit"><span>An</span><select name="an">${em.length ? em.map((p, i) => `<option value="${i}">${C.esc(p.name)}${p.rolle ? ' · ' + C.esc(p.rolle) : ''}</option>`).join('') : '<option value="">(keine Mailadresse hinterlegt)</option>'}</select></label>
  <label class="fk breit"><span>Ausführung</span><select name="ausf">${au.map((x, i) => `<option value="${i}">${C.esc(x.f)} cm · ${C.mm(x.st)}${x.ob ? ' · ' + C.esc(x.ob) : ''}${x.code ? ' · ' + C.esc(x.code) : ''}</option>`).join('')}</select></label>
  <label class="fk"><span>Anzahl Muster</span><input name="stk" type="number" min="1" value="2" inputmode="numeric"></label>
  <label class="fk"><span>Sprache</span><select name="spr"><option value="de">Deutsch</option><option value="it">Italiano</option><option value="en">English</option></select></label>
  <label class="fk"><span>Lieferung an</span><select name="lief"><option value="firma">Marmor-Walz, Bornheim</option><option value="andere">Andere Adresse</option></select></label>
  <label class="fk"><span>Zweck</span><select name="zweck"><option value="ausst">für die Ausstellung</option><option value="kunde">für ein Kundenprojekt</option></select></label>
  <label class="fk breit" id="mu-adr" hidden><span>Andere Lieferadresse</span><textarea name="adr" rows="3"></textarea></label>
  <label class="fk breit"><span>Bemerkung (freiwillig)</span><input name="bem"></label></div>
  <div class="d-fuss"><button class="knopf an" id="mu-mail" type="button">Mail öffnen</button><button class="knopf" id="mu-kopie" type="button">Text kopieren</button><button class="knopf leise" id="mu-ab" type="button">Abbrechen</button></div></form>`;
}
document.addEventListener('change', e => { if (e.target.name === 'lief' && e.target.form?.id === 'mu-form') $('mu-adr').hidden = e.target.value !== 'andere'; });
function musterText(t) {
  const f = $('mu-form'), x = ausfuehrungen(t)[+f.ausf.value] || t.fm[0], stk = Math.max(1, +f.stk.value || 1), spr = f.spr.value;
  const adr = f.lief.value === 'andere' && f.adr.value.trim() ? f.adr.value.trim() : FIRMA.join('\n');
  const art = `${t.s} ${t.n}, ${x.f} cm, ${String(x.st).replace('.', ',')} mm${x.ob ? ', ' + x.ob : ''}${x.code ? ' (Art.-Nr. ' + x.code + ')' : ''}`;
  const bem = f.bem.value.trim(), kunde = f.zweck.value === 'kunde', ber = C.berater();
  const T = {
    de: { b: `Musteranforderung: ${t.s} ${t.n}`, t: `Guten Tag,\n\nbitte senden Sie uns ${stk} Muster ${kunde ? 'für ein Kundenprojekt' : 'für unsere Ausstellung'}:\n\n${art}\n\nLieferadresse:\n${adr}${bem ? '\n\nBemerkung: ' + bem : ''}\n\nVielen Dank und freundliche Grüße\n${ber}\nMarmor-Walz GmbH` },
    it: { b: `Richiesta campioni: ${t.s} ${t.n}`, t: `Buongiorno,\n\nvi chiediamo cortesemente di inviarci ${stk} campioni ${kunde ? 'per un progetto cliente' : 'per il nostro showroom'}:\n\n${art}\n\nIndirizzo di consegna:\n${adr}${bem ? '\n\nNota: ' + bem : ''}\n\nGrazie e cordiali saluti\n${ber}\nMarmor-Walz GmbH` },
    en: { b: `Sample request: ${t.s} ${t.n}`, t: `Hello,\n\nplease send us ${stk} samples ${kunde ? 'for a customer project' : 'for our showroom'}:\n\n${art}\n\nDelivery address:\n${adr}${bem ? '\n\nNote: ' + bem : ''}\n\nThank you and kind regards\n${ber}\nMarmor-Walz GmbH` },
  }[spr];
  return { an: empfaenger(t)[+f.an.value]?.mail || '', betreff: T.b, text: T.t };
}
function musterMail(t) {
  const m = musterText(t);
  location.href = `mailto:${encodeURIComponent(m.an)}?subject=${encodeURIComponent(m.betreff)}&body=${encodeURIComponent(m.text)}`;
}

// ---------- Projektfotos (Referenzen) ----------
// Datei App/referenzen.json: { fotos: [{ datei: 'referenzen/<name>.jpg', ids: [Fliesen-ids], titel, datum }] }
// Nur der Besitzer des App-Ordners (Alessandro) kann Fotos hinzufügen; alle anderen sehen sie.
let refs = { fotos: [] }, refEtag = '';
export async function refsLaden() {
  const z = await C.db.hole('referenzen'); if (z?.daten) { refs = z.daten; refEtag = z.etag || ''; }
  if (!(await C.od.konto())) return;
  try {
    const r = await C.od.holeAusApp('referenzen.json', refEtag);
    if (r.fehlt) return;
    if (r.neu) { refs = JSON.parse(await r.blob.text()); refEtag = r.etag; await C.db.setze('referenzen', { daten: refs, etag: refEtag }); }
  } catch (e) { console.warn('Projektfotos', e); }
}
export const refsFuer = id => (refs.fotos || []).filter(f => f.ids?.includes(id));
export const refsAlle = () => refs.fotos || [];
const refUrls = {};
export async function refUrl(datei) {
  if (refUrls[datei]) return refUrls[datei];
  try { const b = await C.od.holeBild(datei); if (b) return (refUrls[datei] = URL.createObjectURL(b)); } catch (e) { console.warn('Projektfoto', datei, e); }
  return null;
}
async function refGross(datei) {
  const f = refsAlle().find(x => x.datei === datei);
  xOeffnen(`<h2>${C.esc(f?.titel || 'Projektfoto')}</h2><img class="ref-gross" id="ref-gross" alt=""><p class="m">${(f?.ids || []).map(id => C.T().find(t => t.id === id)).filter(Boolean).map(t => `<button class="link" data-oeffne="${C.esc(t.id)}">${C.esc(t.s)} ${C.esc(t.n)}</button>`).join(' · ')}</p>${C.istBesitzer() ? `<div class="d-fuss"><button class="knopf leise" data-refweg="${C.esc(datei)}">Foto entfernen</button></div>` : ''}`, 'ref');
  const u = await refUrl(datei); if (u) $('ref-gross').src = u;
}
async function verkleinern(datei, max = 1600) {
  const b = await createImageBitmap(datei), s = Math.min(1, max / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.();
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
}
async function refGewaehlt(e) {
  const f = e.target.files[0], id = e.target.dataset.id; e.target.value = '';
  if (!f || !id) return;
  const t = C.T().find(x => x.id === id);
  xOeffnen(`<h2>Projektfoto hinzufügen</h2><p class="m">${C.esc(t ? t.s + ' ' + t.n : '')}</p><img class="ref-gross" src="${URL.createObjectURL(f)}" alt=""><form id="ref-form" onsubmit="return false"><label class="fk breit"><span>Bildtitel (z. B. „Bad, 2025“, bitte ohne Kundennamen)</span><input name="titel" maxlength="60"></label><div class="d-fuss"><button class="knopf an" id="ref-ok" type="button">Hochladen</button><button class="knopf" id="ref-zu" type="button">Abbrechen</button></div><p class="m" id="ref-msg"></p></form>`, 'ref');
  $('ref-ok').onclick = async () => {
    $('ref-ok').disabled = true; $('ref-msg').textContent = 'Wird hochgeladen …';
    try {
      const blob = await verkleinern(f), name = 'referenzen/' + Date.now().toString(36) + '.jpg';
      await C.od.ladeHochInApp(name, blob, 'image/jpeg');
      await refAendern(d => d.fotos.push({ datei: name, ids: [id], titel: $('ref-form').titel.value.trim(), datum: new Date().toISOString().slice(0, 10) }));
      xZu(); C.toast('Projektfoto gespeichert'); C.detail(id);
    } catch (err) { $('ref-ok').disabled = false; $('ref-msg').textContent = err.status === 403 ? 'Nur der Besitzer des Katalog-Ordners kann Projektfotos hinzufügen.' : 'Fehler: ' + err.message; }
  };
}
async function refAendern(fn) {
  for (let v = 0; v < 3; v++) {
    const r = await C.od.holeAusApp('referenzen.json', '');
    const d = r.fehlt ? { hinweis: 'Fotos eigener verlegter Projekte je Fliese (App „Eure Projekte“). Keine Kundennamen.', fotos: [] } : JSON.parse(await r.blob.text());
    fn(d);
    try { refEtag = await C.od.speichereInApp('referenzen.json', JSON.stringify(d, null, 1), r.fehlt ? '' : r.etag); refs = d; await C.db.setze('referenzen', { daten: refs, etag: refEtag }); return; }
    catch (e) { if (e.status !== 412 && e.status !== 409) throw e; }
  }
  throw new Error('Datei wurde gleichzeitig geändert, bitte nochmal versuchen.');
}
document.addEventListener('click', async e => {
  const w = e.target.closest('[data-refweg]'); if (!w) return;
  if (w.dataset.sicher !== '1') { w.dataset.sicher = '1'; w.textContent = 'Wirklich entfernen? Nochmal tippen'; return; }
  try { await refAendern(d => { d.fotos = d.fotos.filter(f => f.datei !== w.dataset.refweg); }); xZu(); C.toast('Foto entfernt'); const id = $('dlg').dataset.id; if ($('dlg').open && id) C.detail(id); }
  catch (err) { C.toast('Fehler: ' + err.message); }
});
// Projektfotos fürs Angebot (Bilderblatt): { datei: dataURL }
export async function refsFuerAngebot(ids, max = 4) {
  const aus = [];
  for (const f of refsAlle().filter(f => f.ids?.some(i => ids.includes(i))).slice(0, max)) {
    const u = await refUrl(f.datei); if (!u) continue;
    try {
      const im = new Image(); im.src = u; await im.decode();
      const s = Math.min(1, 1000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      aus.push({ titel: f.titel || '', url: c.toDataURL('image/jpeg', 0.82), b: c.width, h: c.height });
    } catch (err) { console.warn(err); }
  }
  return aus;
}
