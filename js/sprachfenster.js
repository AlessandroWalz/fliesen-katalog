// Fenster „Angebot per Sprache“: Mikrofon bzw. Diktat der Tastatur → Text → verstehen() → Rückfragen → Warenkorb.
// Spracherkennung nur auf dem Gerät: Safari (Apple-Diktat) oder Chrome/Edge mit processLocally. Sonst Diktat der Tastatur.
import { verstehen, fliesePosition } from './sprache.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BEISPIEL = 'Angebot für Herrn Alex Walz, Am Altenberg 11, 76857 Gossersweiler-Stein, 40 qm Basaltina Moka 100 × 100, Abholung';
const MIK = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const istSafari = !!window.webkitSpeechRecognition && !window.chrome;
// true = Mikrofon-Knopf der App; false = nur Diktat der Tastatur (Text landet dann im Feld)
let mikOk = !!SR && (istSafari || 'processLocally' in (SR.prototype || {}));

let ctx = null, erg = null, text = '', hoert = null;

export function oeffnen(c) {
  ctx = c; erg = null; text = '';
  if (!$('sdlg')) { const d = document.createElement('dialog'); d.id = 'sdlg'; document.body.append(d); d.addEventListener('click', klick); d.addEventListener('change', aendern); }
  $('sdlg').showModal(); zeichnen();
  if (!mikOk) setTimeout(() => $('s-text')?.focus(), 50);
}

const fliese = id => ctx.fliesen().find(t => t.id === id);
const fmText = f => [String(f.f).replace(/\s/g, ''), f.ob, f.st ? String(f.st).replace('.', ',') + ' mm' : '', f.r].filter(Boolean).join(' · ');
const KF = [['anrede', 'Anrede'], ['vorname', 'Vorname'], ['nachname', 'Nachname'], ['firmenname', 'Firma'], ['strasse', 'Straße'], ['plz', 'PLZ'], ['ort', 'Ort']];

function offeneFragen() {
  if (!erg) return [];
  return [...erg.fragen.map((f, n) => ({ ...f, wo: 'g', n })), ...erg.pos.flatMap((p, pn) => p.fragen.map((f, n) => ({ ...f, wo: pn, n })))];
}

function frageHtml(f) {
  const ops = (f.optionen || []).map((o, k) => `<button class="chip" data-antw="${f.wo}|${f.n}|${k}">${esc(typeof o === 'string' ? o : o.label)}</button>`).join('');
  const frei = f.frei ? `<input class="s-frei" data-frei="${f.wo}|${f.n}" placeholder="${f.feld === 'fliese' ? 'Name oder Nummer der Fliese' : 'eintippen'}" enterkeyhint="done">` : '';
  return `<div class="s-frage"><b>${esc(f.text)}</b><div class="s-ops">${ops}${frei}</div></div>`;
}

function zeichnen() {
  const fr = offeneFragen();
  const posOk = erg && erg.pos.length && erg.pos.every(p => p.id && p.i != null);
  let html = `<div class="d-wrap"><button class="zu" id="szu" aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="d-body">
  <h2>Angebot per Sprache</h2><p class="m">Sag, für wen, welche Fliese, wie viel m², welches Format und ob Abholung oder Lieferung. Nichts davon verlässt das Gerät.</p>
  <div class="s-ein">${mikOk ? `<button class="s-mik ${hoert ? 'an' : ''}" id="s-mik" aria-label="Sprechen">${MIK}<span>${hoert ? 'Ich höre zu … tippen zum Beenden' : fr.length && erg ? 'Antwort sprechen' : 'Tippen und sprechen'}</span></button>` : ''}
  <textarea id="s-text" rows="3" placeholder="${esc(BEISPIEL)}">${esc(text)}</textarea>
  <p class="s-tipp">${mikOk ? 'Oder eintippen bzw. das Mikrofon der Tastatur nutzen.' : 'Tipp: Auf der Tastatur das Mikrofon antippen und diktieren.'}</p>
  <div class="d-fuss" style="margin-top:8px"><button class="knopf an" id="s-los">Verstehen</button>${text ? '<button class="knopf" id="s-neu">Neu</button>' : ''}</div></div>`;
  if (erg) {
    const k = erg.kunde;
    html += `<div class="fsum s-erg">${fr.length ? `<div class="s-fragen"><p class="lbl2">Rückfrage${fr.length > 1 ? 'n' : ''} (${fr.length})</p>${fr.map(frageHtml).join('')}</div>` : ''}<p class="lbl2" style="margin-top:${fr.length ? 14 : 0}px">Das habe ich verstanden</p>
    <div class="s-block"><span class="s-t">Kunde</span><div class="s-kunde">${KF.filter(([f]) => k[f] || (k.art !== 'firma' && ['anrede', 'nachname'].includes(f)) || ['strasse', 'plz', 'ort'].includes(f)).map(([f, l]) => `<label class="s-f ${k[f] ? '' : 'fehlt'}"><span>${l}</span><input data-kf="${f}" value="${esc(k[f] || '')}"></label>`).join('')}</div></div>
    <div class="s-block"><span class="s-t">Fliesen</span><div>${erg.pos.map((p, n) => { const t = p.id && fliese(p.id), f = t && p.i != null ? t.fm[p.i] : null, gerundet = f ? ctx.aufKarton(f, p.menge) : null;
      return `<div class="s-pos ${f ? 'ok' : 'offen'}"><span class="s-menge">${String(p.menge).replace('.', ',')} ${esc(p.einheit)}</span><span class="s-was"><b>${t ? esc(t.h + ' · ' + t.s + ' ' + t.n) : '?'}</b><span>${f ? esc(fmText(f)) + (ctx.nummer(t) ? ' · Nr. ' + esc(ctx.nummer(t)) : '') : t ? 'Ausführung offen' : esc('„' + p.text + '“')}</span>${f && gerundet !== p.menge ? `<span class="s-rund">auf volle Kartons: ${String(gerundet).replace('.', ',')} ${esc(p.einheit)}${f.m2krt ? ' (' + Math.round(gerundet / f.m2krt) + ' × ' + String(f.m2krt).replace('.', ',') + ' m²)' : ''}</span>` : ''}</span><button class="add weg" data-sweg="${n}" aria-label="Position entfernen">✕</button></div>`; }).join('') || '<p class="m">Keine Position erkannt.</p>'}</div></div>
    <div class="s-block"><span class="s-t">Lieferung</span><div class="seg seg2"><label class="${erg.lief === 'abholung' ? 'an' : ''}"><input type="radio" name="slief" value="abholung" ${erg.lief === 'abholung' ? 'checked' : ''}>Abholung</label><label class="${erg.lief === 'lieferung' ? 'an' : ''}"><input type="radio" name="slief" value="lieferung" ${erg.lief === 'lieferung' ? 'checked' : ''}>Lieferung bis Bordsteinkante</label></div></div>
    ${ctx.korbAnzahl() ? `<label class="s-leeren"><input type="checkbox" id="s-leer" checked> Bisherigen Warenkorb (${ctx.korbAnzahl()} Pos.) vorher leeren</label>` : ''}
    <div class="d-fuss"><button class="knopf an" id="s-ok" ${posOk && erg.lief ? '' : 'disabled'}>In den Warenkorb und Angebot öffnen</button></div>
    ${!posOk || !erg.lief ? '<p class="s-tipp">Erst wenn Fliese, Ausführung und Abholung/Lieferung klar sind, geht es weiter.</p>' : ''}</div>`;
  }
  $('sdlg').innerHTML = html + '</div></div>';
}

function verstehenJetzt() {
  text = $('s-text').value.trim();
  if (!text) return;
  erg = verstehen(text, ctx.fliesen());
  zeichnen();
}

// gesprochene Antwort auf die erste offene Frage
function antwortSprechen(s) {
  const f = offeneFragen()[0];
  if (!f) return false;
  const g = s.toLowerCase();
  const k = (f.optionen || []).findIndex(o => { const l = (typeof o === 'string' ? o : o.label).toLowerCase(); return l.split(/[\s·]+/).some(w => w.length > 2 && g.includes(w)); });
  if (k >= 0) { antworten(f.wo, f.n, k); return true; }
  if (f.frei) { antworten(f.wo, f.n, null, s); return true; }
  return false;
}

function antworten(wo, n, k, frei) {
  const p = wo === 'g' ? null : erg.pos[+wo];
  const f = (p ? p.fragen : erg.fragen)[n], o = k != null ? f.optionen[k] : null;
  if (f.feld === 'lief') erg.lief = /abhol/i.test(o) ? 'abholung' : 'lieferung';
  else if (f.feld === 'anrede') erg.kunde.anrede = o;
  else if (f.feld === 'name') { const t = String(frei || '').trim().split(/\s+/); erg.kunde.nachname = t.pop(); erg.kunde.vorname = t.join(' '); erg.kunde.art = 'privat'; }
  else if (f.feld === 'strasse') erg.kunde.strasse = String(frei || '').trim();
  else if (f.feld === 'fliese') {
    if (o) fliesePosition(p, fliese(o.id));
    else { const neu = verstehen('1 m² ' + frei, ctx.fliesen()).pos[0]; if (neu?.kandidaten.length) { p.text = frei; if (neu.kandidaten.length === 1) fliesePosition(p, fliese(neu.kandidaten[0])); else p.fragen = neu.fragen; } return zeichnen(); }
    return zeichnen();
  } else if (f.feld === 'format' || f.feld === 'ausfuehrung') {
    if (typeof o === 'string') { p.text += ' ' + o.replace('×', ' × '); fliesePosition(p, fliese(p.id)); return zeichnen(); }
    p.i = o.i;
  }
  (p ? p.fragen : erg.fragen).splice(n, 1);
  zeichnen();
}

function mikrofon() {
  if (hoert) { hoert.stop(); return; }
  const r = new SR();
  r.lang = 'de-DE'; r.interimResults = true; r.continuous = true;
  if ('processLocally' in r) r.processLocally = true;
  const fragend = erg && offeneFragen().length;
  let fertig = '';
  r.onresult = e => {
    let zw = ''; fertig = '';
    for (const x of e.results) (x.isFinal ? (fertig += x[0].transcript) : (zw += x[0].transcript));
    if (!fragend) $('s-text').value = (text ? text + ' ' : '') + fertig + zw;
  };
  r.onerror = e => { hoert = null; if (e.error === 'language-not-supported' || e.error === 'service-not-allowed') { mikOk = false; } zeichnen(); };
  r.onend = () => {
    hoert = null;
    if (fragend) { if (!antwortSprechen(fertig)) zeichnen(); }
    else { $('s-text') && ($('s-text').value = (text ? text + ' ' : '') + fertig); verstehenJetzt(); if (!erg) zeichnen(); }
  };
  if (!fragend) text = $('s-text').value.trim();
  hoert = r; r.start(); zeichnen();
}

function klick(e) {
  const d = $('sdlg');
  if (e.target === d || e.target.closest('#szu')) { hoert?.stop(); d.close(); return; }
  if (e.target.closest('#s-mik')) return mikrofon();
  if (e.target.closest('#s-los')) return verstehenJetzt();
  if (e.target.closest('#s-neu')) { text = ''; erg = null; zeichnen(); $('s-text').focus(); return; }
  const a = e.target.closest('[data-antw]');
  if (a) { const [wo, n, k] = a.dataset.antw.split('|'); return antworten(wo, +n, +k); }
  const w = e.target.closest('[data-sweg]');
  if (w) { erg.pos.splice(+w.dataset.sweg, 1); return zeichnen(); }
  if (e.target.closest('#s-ok')) {
    const leeren = $('s-leer') ? $('s-leer').checked : false;
    d.close();
    ctx.uebernehmen(erg, leeren);
  }
}

function aendern(e) {
  const g = e.target;
  if (g.dataset.kf) { erg.kunde[g.dataset.kf] = g.value.trim(); g.closest('.s-f').classList.toggle('fehlt', !g.value.trim()); }
  else if (g.name === 'slief') { erg.lief = g.value; erg.fragen = erg.fragen.filter(f => f.feld !== 'lief'); zeichnen(); }
  else if (g.dataset.frei) { const [wo, n] = g.dataset.frei.split('|'); if (g.value.trim()) antworten(wo, +n, null, g.value.trim()); }
}
