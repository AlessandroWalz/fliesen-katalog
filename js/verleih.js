// Musterverleih: wer hat welches Ausstellungsmuster bis wann. Gemeinsame Liste App/Verleih/verleih.json im OneDrive
// (eigener Unterordner, den alle Mitarbeiter bearbeiten dürfen; der Rest von „App“ bleibt nur lesbar)
// (Kundendaten, daher nie im öffentlichen Repo). Auf dem Gerät zwischengespeichert, damit sie auch offline sichtbar ist.
import * as db from './db.js';
import * as od from './onedrive.js';

const DATEI = 'Verleih/verleih.json';
let liste = [];          // Einträge { id, fid, nr, fliese, kunde, tel, mail, von, bis, berater, beraterMail, zurueck, erinnert }
let etag = '';
export const alle = () => liste;
export const offen = () => liste.filter(e => !e.zurueck);
export const fuer = fid => offen().find(e => e.fid === fid);
const heute = () => new Date().toISOString().slice(0, 10);
export const tageUeber = e => Math.floor((Date.parse(heute()) - Date.parse(e.bis)) / 864e5);
export const ueberfaellig = () => offen().filter(e => tageUeber(e) > 0);
export const plusTage = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const datum = d => d ? new Date(d).toLocaleDateString('de-DE') : '';

// Zwischenspeicher auf dem Gerät OHNE Kundendaten (Vorgabe Rico 19.12.): offline sieht man Muster, Datum und Berater,
// den Kunden nur online. Ohne eTag gespeichert, damit nach dem Start immer die volle Liste aus OneDrive kommt.
const ohneKunde = l => l.map(({ kunde, tel, mail, ...x }) => x);
export async function ausCache() { const c = await db.hole('verleih'); if (c) { liste = ohneKunde(c.liste || []); etag = ''; if ((c.liste || []).some(e => e.kunde || e.tel || e.mail) || c.etag) merken(); } }
async function merken() { await db.setze('verleih', { liste: ohneKunde(liste), etag: '' }); }

// Neu laden, wenn sich die Datei geändert hat. Liefert true bei Änderung.
export async function laden(immer = false) {
  const r = await od.holeAusApp(DATEI, immer ? '' : etag);
  if (r.fehlt) { if (liste.length && !etag) return false; liste = []; etag = ''; await merken(); return true; }
  if (!r.neu) return false;
  liste = JSON.parse(await r.blob.text()).eintraege || []; etag = r.etag; await merken();
  return true;
}

// Ändern mit Schutz gegen gleichzeitiges Speichern: neu lesen, Änderung anwenden, nur speichern wenn unverändert
async function aendern(fn) {
  for (let v = 0; v < 3; v++) {
    await laden(true);
    const neu = fn(structuredClone(liste));
    try {
      const text = JSON.stringify({ hinweis: 'Musterverleih der Fliesen-Katalog-App. Bitte nur über die App ändern.', eintraege: neu }, null, 1);
      etag = await od.speichereInApp(DATEI, text, etag || '');
      liste = neu; await merken(); return;
    } catch (e) {
      if (e.status === 412 || e.status === 409) continue;
      if (e.status === 403 || e.status === 401) throw new Error('Keine Schreibrechte im Ordner „App/Verleih“. Bitte bei Alessandro melden.');
      throw e;
    }
  }
  throw new Error('Speichern hat nicht geklappt, bitte nochmal versuchen.');
}

export async function verleihen(daten) {
  if (!(await od.konto())) throw new Error('Zum Verleihen bitte anmelden.');
  if (!daten.kunde?.trim()) throw new Error('Bitte den Kunden eintragen.');
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), von: heute(), zurueck: null, erinnert: null, ...daten };
  await aendern(l => { if (l.some(x => x.fid === e.fid && !x.zurueck)) throw new Error('Dieses Muster ist schon verliehen.'); return [...l, e]; });
}
// Bei Rückgabe Kundendaten löschen: kein eigener Kundenstamm (Vorgabe NEO), nur Muster und Datum bleiben
export const zurueck = id => aendern(l => l.map(x => x.id === id ? { ...x, zurueck: heute(), kunde: '', tel: '', mail: '' } : x.zurueck && x.kunde ? { ...x, kunde: '', tel: '', mail: '' } : x));
export const verlaengern = (id, tage = 7) => aendern(l => l.map(x => x.id === id ? { ...x, bis: plusTage(x.bis < heute() ? heute() : x.bis, tage), erinnert: null } : x));

// Mail-Text an den Kunden (öffnet das eigene Mailprogramm, nichts wird automatisch verschickt)
export function kundenMail(e) {
  const text = `Guten Tag ${e.kunde},\n\nvielen Dank für Ihr Interesse an unseren Fliesen. Sie haben am ${datum(e.von)} das Muster „${e.fliese}“ (Nr. ${e.nr}) bei uns ausgeliehen. Vereinbart war die Rückgabe bis ${datum(e.bis)}.\n\nWir würden uns freuen, wenn Sie das Muster in den nächsten Tagen wieder bei uns in der Ausstellung in Bornheim vorbeibringen. Falls Sie es noch etwas länger brauchen, geben Sie uns gerne kurz Bescheid.\n\nMit freundlichen Grüßen\n${e.berater || ''}\nMarmor-Walz GmbH`;
  return `mailto:${encodeURIComponent(e.mail || '')}?subject=${encodeURIComponent('Ihr ausgeliehenes Fliesenmuster Nr. ' + e.nr)}&body=${encodeURIComponent(text)}`;
}

// Erinnerung an den Berater: beim Öffnen der App eine Mail an sich selbst für eigene überfällige Muster, höchstens einmal am Tag.
// Braucht die Berechtigung Mail.Send; fehlt sie, bleibt es bei der roten Anzeige in der App.
export async function beraterErinnern() {
  const kt = await od.konto(); if (!kt?.konto) return 0;
  const meine = ueberfaellig().filter(e => (e.beraterMail || '').toLowerCase() === kt.konto.toLowerCase() && e.erinnert !== heute());
  if (!meine.length) return 0;
  const zeilen = meine.map(e => `• Nr. ${e.nr} ${e.fliese}: ${e.kunde}${e.tel ? ', Tel. ' + e.tel : ''} (zurück bis ${datum(e.bis)}, ${tageUeber(e)} Tag${tageUeber(e) === 1 ? '' : 'e'} überfällig)`);
  try {
    await od.sendeMailAnMich(`Fliesen-Katalog: ${meine.length} Muster nicht zurückgebracht`, `Diese Muster sind überfällig:\n\n${zeilen.join('\n')}\n\nIn der App unter „Verliehen“ kannst du sie als zurückgegeben markieren, verlängern oder den Kunden erinnern.`);
  } catch { return 0; }
  const ids = new Set(meine.map(e => e.id));
  try { await aendern(l => l.map(x => ids.has(x.id) ? { ...x, erinnert: heute() } : x)); } catch (e) { console.warn('Erinnerung nicht vermerkt', e); }
  return meine.length;
}

// Fliesen, die nicht mehr in der Ausstellung sind (Muster entfernt, Fliese ausgelaufen). Nummern bleiben erhalten.
// Gemeinsame Datei App/Verleih/ausstellung.json: { raus: { <id>: { datum, von, grund } }, inventur: { start, von, ok: { <id>: { datum, von } } } | null }
// Inventur: nach dem Start gilt jede Fliese als „ungeprüft“, bis für sie ein QR-Etikett gedruckt oder sie bestätigt wird.
const RAUS = 'Verleih/ausstellung.json';
let raus = {}, inventur = null, rausEtag = '';
export const istRaus = id => !!raus[id];
export const rausInfo = id => raus[id];
export const inv = () => inventur;
export const istBestaetigt = id => !!inventur?.ok?.[id];
const setzeStand = j => { raus = j.raus || {}; inventur = j.inventur || null; };
const cacheSchreiben = () => db.setze('ausstellung', { raus, inventur, etag: rausEtag });
export async function rausAusCache() { const c = await db.hole('ausstellung'); if (c) { setzeStand(c); rausEtag = c.etag || ''; } }
export async function rausLaden(immer = false) {
  const r = await od.holeAusApp(RAUS, immer ? '' : rausEtag);
  if (r.fehlt) { const war = Object.keys(raus).length || inventur; raus = {}; inventur = null; rausEtag = ''; await cacheSchreiben(); return !!war; }
  if (!r.neu) return false;
  setzeStand(JSON.parse(await r.blob.text())); rausEtag = r.etag; await cacheSchreiben();
  return true;
}
// fn bekommt eine Kopie { raus, inventur } und gibt den neuen Stand zurück
async function rausAendern(fn) {
  if (!(await od.konto())) throw new Error('Bitte zuerst anmelden.');
  for (let v = 0; v < 3; v++) {
    await rausLaden(true);
    const neu = fn(structuredClone({ raus, inventur }));
    try {
      rausEtag = await od.speichereInApp(RAUS, JSON.stringify({ hinweis: 'Fliesen, die nicht mehr in der Ausstellung sind, und die laufende Ausstellungs-Inventur. Bitte nur über die App ändern.', raus: neu.raus, inventur: neu.inventur || null }, null, 1), rausEtag || '');
      setzeStand(neu); await cacheSchreiben(); return;
    } catch (e) {
      if (e.status === 412 || e.status === 409) continue;
      if (e.status === 403 || e.status === 401) throw new Error('Keine Schreibrechte im Ordner „App/Verleih“. Bitte bei Alessandro melden.');
      throw e;
    }
  }
  throw new Error('Speichern hat nicht geklappt, bitte nochmal versuchen.');
}
const wer = async () => (await od.konto())?.name?.split('||')[0].trim() || '';
export async function rausNehmen(id, grund) { const von = await wer(); await rausAendern(s => { s.raus[id] = { datum: heute(), von, grund: grund || '' }; return s; }); }
export const wiederAufnehmen = id => rausAendern(s => { delete s.raus[id]; return s; });
// Inventur starten (alles ungeprüft), Fliese bestätigen, offene Fliesen gesammelt rausnehmen, Inventur beenden
const nurBesitzer = () => { if (!od.istBesitzer()) throw new Error('Die Inventur kann nur Alessandro starten oder beenden.'); };
export async function inventurStarten() { nurBesitzer(); const von = await wer(); await rausAendern(s => ({ ...s, inventur: { start: heute(), von, ok: {} } })); }
export async function bestaetigen(id) {
  if (!inventur || inventur.ok?.[id]) return false;
  const von = await wer();
  await rausAendern(s => { if (s.inventur) { s.inventur.ok = s.inventur.ok || {}; s.inventur.ok[id] = { datum: heute(), von }; delete s.raus[id]; } return s; });
  return true;
}
export async function inventurBeenden(rausIds = []) { nurBesitzer();
  const von = await wer(), start = inventur?.start;
  await rausAendern(s => { for (const id of rausIds) if (!s.inventur?.ok?.[id]) s.raus[id] = { datum: heute(), von, grund: 'Inventur ' + datum(start) + ': nicht gefunden' }; s.inventur = null; return s; });
}
