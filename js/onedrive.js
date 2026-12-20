// Microsoft-Anmeldung und OneDrive (Microsoft Graph), ohne Fremdbibliothek, gleich aufgebaut wie im Notizbuch.
//
// Anmeldung: OAuth 2.0 mit PKCE (Single-Page-App) über die App-Registrierung im Firmenkonto (siehe README).
// Daten (kommen nie ins Repo):
//   OneDrive-Ordner "MW Fliesen-Katalog/App": katalog.json, kopf.jpg, fuss.jpg (Briefpapier)
//   Andere Mitarbeiter bekommen den Ordner "App" freigegeben; die App findet ihn über den Freigabe-Link.
//   Angebote speichert jeder in seinem eigenen OneDrive unter "MW Fliesen-Angebote".
import * as db from './db.js';

const STANDARD_CLIENT_ID = 'f915e2f6-a203-41f0-b6a5-1d0e52992763'; // eigene App-Registrierung "Fliesen-Katalog"
const STANDARD_MANDANT = '586aecc4-f8fb-4744-83e2-8b223bcc75bf';
const STANDARD_ORDNER_LINK = 'https://marmorwalzgmbh-my.sharepoint.com/:f:/r/personal/aw_marmor-walz_de/_layouts/15/onedrive.aspx?id=%2Fpersonal%2Faw%5Fmarmor%2Dwalz%5Fde%2FDocuments%2FMW%20Fliesen%2DKatalog%2FApp&share=cgoolyBHDeh7QoXyGK7OCKkmEgUDBGeMy5bTZoo%2D05KjDuumgQ'; // Freigabe-Link des Ordners "MW Fliesen-Katalog/App" (für alle Mitarbeiter)
const EIGENER_ORDNER = 'MW Fliesen-Katalog/App';
const ANGEBOTE = 'MW Fliesen-Angebote';
// .default = alle vom Admin freigegebenen Rechte (Files.ReadWrite, später ggf. Files.Read.All für den geteilten Katalog)
const SCOPES = 'https://graph.microsoft.com/.default offline_access';
const GRAPH = 'https://graph.microsoft.com/v1.0';

export const konfig = () => ({
  clientId: (localStorage.getItem('fk.clientId') || STANDARD_CLIENT_ID).trim(),
  mandant: (localStorage.getItem('fk.mandant') || STANDARD_MANDANT).trim(),
  ordnerLink: (localStorage.getItem('fk.ordnerLink') || STANDARD_ORDNER_LINK).trim(),
});
export const eingerichtet = () => !!konfig().clientId;
export function setzeKonfig({ clientId, mandant, ordnerLink }) {
  if (clientId != null) localStorage.setItem('fk.clientId', clientId.trim());
  if (mandant != null) localStorage.setItem('fk.mandant', (mandant || STANDARD_MANDANT).trim());
  if (ordnerLink != null) localStorage.setItem('fk.ordnerLink', ordnerLink.trim());
}
export const rueckAdresse = () => new URL('./', location.href).href;
const authUrl = p => `https://login.microsoftonline.com/${encodeURIComponent(konfig().mandant)}/oauth2/v2.0/${p}`;

let tok;
const ladeTok = async () => { if (tok === undefined) tok = (await db.hole('tok')) || null; return tok; };
const speichereTok = async t => { tok = t; await db.setze('tok', t); };
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zufall = n => b64url(crypto.getRandomValues(new Uint8Array(n)));

export class AnmeldungNoetig extends Error {}

export async function anmelden(still = false) {
  const verifier = zufall(48), state = zufall(16);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem('fk.pkce', JSON.stringify({ verifier, state, still }));
  const q = new URLSearchParams({
    client_id: konfig().clientId, response_type: 'code', redirect_uri: rueckAdresse(), response_mode: 'query',
    scope: SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256',
    ...(still ? { prompt: 'none', ...(tok?.konto ? { login_hint: tok.konto } : {}) } : { prompt: 'select_account' }),
  });
  location.assign(authUrl('authorize') + '?' + q);
}

async function tokenAnfrage(felder) {
  const r = await fetch(authUrl('token'), { method: 'POST', body: new URLSearchParams({ client_id: konfig().clientId, scope: SCOPES, ...felder }) });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}
async function merkeTokens(j) {
  await speichereTok({ ...(tok || {}), access: j.access_token, exp: Date.now() + ((j.expires_in || 3600) - 120) * 1000, refresh: j.refresh_token || tok?.refresh });
}

// Beim Start: Rückkehr von der Microsoft-Anmeldung verarbeiten. Liefert '' (keine), 'ok' oder eine Fehlermeldung.
export async function nachAnmeldung() {
  const u = new URL(location.href);
  const code = u.searchParams.get('code'), st = u.searchParams.get('state'), err = u.searchParams.get('error');
  if (!code && !err) return '';
  const pk = JSON.parse(localStorage.getItem('fk.pkce') || 'null');
  localStorage.removeItem('fk.pkce');
  history.replaceState(null, '', rueckAdresse());
  if (err) return pk?.still ? 'Anmeldung abgelaufen, bitte neu anmelden.' : 'Anmeldung abgebrochen: ' + (u.searchParams.get('error_description') || err);
  if (!pk || pk.state !== st) return 'Anmeldung ungültig, bitte nochmal anmelden.';
  const { ok, j } = await tokenAnfrage({ grant_type: 'authorization_code', code, redirect_uri: rueckAdresse(), code_verifier: pk.verifier });
  if (!ok) return 'Anmeldung fehlgeschlagen: ' + (j.error_description || j.error || 'unbekannt');
  await merkeTokens(j);
  try {
    const me = await graph('/me?$select=userPrincipalName,displayName');
    await speichereTok({ ...tok, konto: me.userPrincipalName || '', name: me.displayName || '' });
  } catch { /* nur Anzeige */ }
  return 'ok';
}

export async function konto() { await ladeTok(); return tok?.refresh || tok?.access ? { konto: tok.konto || '', name: tok.name || '' } : null; }

async function zugang() {
  await ladeTok();
  if (!tok?.access && !tok?.refresh) throw new AnmeldungNoetig('Nicht angemeldet');
  if (tok.access && Date.now() < tok.exp) return tok.access;
  if (!tok.refresh) throw new AnmeldungNoetig('Anmeldung abgelaufen');
  const { ok, status, j } = await tokenAnfrage({ grant_type: 'refresh_token', refresh_token: tok.refresh });
  if (!ok) {
    if (status === 400 || status === 401) { await speichereTok({ ...tok, access: null, refresh: null }); throw new AnmeldungNoetig('Anmeldung abgelaufen'); }
    throw new Error('Anmeldedienst antwortet nicht (' + status + ')');
  }
  await merkeTokens(j);
  return tok.access;
}

export async function abmelden() { await speichereTok(null); }

const warte = ms => new Promise(r => setTimeout(r, ms));
async function graph(pfad, { methode = 'GET', body, kopf = {}, roh = false, ok404 = false } = {}) {
  const url = pfad.startsWith('http') ? pfad : GRAPH + pfad;
  for (let versuch = 0; ; versuch++) {
    const r = await fetch(url, { method: methode, body, headers: { Authorization: 'Bearer ' + await zugang(), ...kopf } });
    if (r.status === 401 && versuch === 0) { tok.exp = 0; continue; }
    if ((r.status === 429 || r.status >= 500) && versuch < 3) { await warte((+r.headers.get('Retry-After') || 2 ** versuch) * 1000); continue; }
    if (r.status === 404 && ok404) return null;
    if (!r.ok) { const e = new Error('OneDrive meldet Fehler ' + r.status); e.status = r.status; throw e; }
    return roh ? r : r.status === 204 || r.status === 202 ? null : r.json();
  }
}

// Ordner "App" finden: zuerst im eigenen OneDrive (Alessandro), sonst über den Freigabe-Link (alle Mitarbeiter)
let ordnerPfad, besitzer = false;
// true, wenn der App-Ordner im eigenen OneDrive liegt (Alessandro): nur dann darf geschrieben werden (Lager, Projektfotos)
export const istBesitzer = () => besitzer;
async function appOrdner() {
  if (ordnerPfad) return ordnerPfad;
  const eigen = await graph(`/me/drive/root:/${EIGENER_ORDNER.split('/').map(encodeURIComponent).join('/')}?$select=id,parentReference`, { ok404: true });
  if (eigen) { besitzer = true; return (ordnerPfad = `/drives/${eigen.parentReference.driveId}/items/${eigen.id}`); }
  const link = konfig().ordnerLink;
  const fehler = t => Object.assign(new Error(t), { katalogZugriff: true });
  if (!link) throw fehler('Katalog-Ordner nicht gefunden. Bitte Freigabe-Link in den Einstellungen eintragen.');
  const id = 'u!' + btoa(unescape(encodeURIComponent(link))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  try {
    const it = await graph(`/shares/${id}/driveItem?$select=id,parentReference`, { kopf: { Prefer: 'redeemSharingLink' } });
    return (ordnerPfad = `/drives/${it.parentReference.driveId}/items/${it.id}`);
  } catch (e) {
    if (e.status === 403 || e.status === 401) throw fehler('Kein Zugriff auf den Katalog. Bitte bei Alessandro melden (Freigabe oder Berechtigung fehlt).');
    if (e.status === 404 || e.status === 400) throw fehler('Freigabe-Link des Katalogs ungültig. Bitte bei Alessandro melden.');
    throw e;
  }
}

// Datei aus dem App-Ordner holen, nur wenn sie sich geändert hat (eTag). Liefert { neu, etag, blob }.
export async function holeAusApp(name, altEtag) {
  const basis = await appOrdner();
  const pf = name.split('/').map(encodeURIComponent).join('/');  // auch Unterordner, z. B. bilder/klein/x.jpg
  const meta = await graph(`${basis}:/${pf}?$select=eTag,lastModifiedDateTime`, { ok404: true });
  if (!meta) return { fehlt: true };
  if (meta.eTag === altEtag) return { neu: false, etag: meta.eTag };
  const r = await graph(`${basis}:/${pf}:/content`, { roh: true });
  return { neu: true, etag: meta.eTag, geaendert: meta.lastModifiedDateTime, blob: await r.blob() };
}

// Bild aus dem App-Ordner (bilder/...): direkt der Inhalt, ohne vorherige Abfrage (die Version steht im Katalog).
// Höchstens 6 gleichzeitig, damit OneDrive bei langen Listen nicht bremst.
let bildLaeuft = 0; const bildWarte = [];
export async function holeBild(name) {
  if (bildLaeuft >= 6) await new Promise(r => bildWarte.push(r));
  bildLaeuft++;
  try {
    const basis = await appOrdner();
    const pf = name.split('/').map(encodeURIComponent).join('/');
    const r = await graph(`${basis}:/${pf}:/content`, { roh: true, ok404: true });
    return r ? await r.blob() : null;
  } finally { bildLaeuft--; bildWarte.shift()?.(); }
}

// Direkter Download-Link eines Bildpakets (gilt etwa eine Stunde, daher 45 Minuten zwischengespeichert)
const paketLinks = {};
export async function paketUrl(name, neu) {
  const z = paketLinks[name];
  if (z && !neu && Date.now() - z.t < 45 * 60e3) return z.u;
  const basis = await appOrdner();
  const it = await graph(`${basis}:/bilder/${encodeURIComponent(name)}`, { ok404: true });  // downloadUrl kommt ohne $select mit
  const u = it?.['@microsoft.graph.downloadUrl'] || null;
  paketLinks[name] = { u, t: Date.now() };
  return u;
}
// Ganzes Bildpaket über Graph (/content, wie katalog.json), wenn der Bereichsabruf nicht geht
export async function paketGanz(name) {
  const basis = await appOrdner();
  const r = await graph(`${basis}:/bilder/${encodeURIComponent(name)}:/content`, { roh: true });
  return r.arrayBuffer();
}

// Angebots-PDF im eigenen OneDrive ablegen, liefert den Web-Link
export async function angebotSpeichern(dateiname, blob) {
  const p = `/me/drive/root:/${encodeURIComponent(ANGEBOTE)}/${encodeURIComponent(dateiname)}:/content`;
  const it = await graph(p, { methode: 'PUT', body: blob, kopf: { 'Content-Type': 'application/pdf' } });
  return it?.webUrl || '';
}

// Kleine Datei im App-Ordner speichern (z. B. nummern.json). etag: nur überschreiben, wenn unverändert ('' = Datei darf noch nicht existieren).
export async function speichereInApp(name, text, etag) {
  const basis = await appOrdner();
  const kopf = { 'Content-Type': 'application/json' };
  if (etag) kopf['If-Match'] = etag; else if (etag === '') kopf['If-None-Match'] = '*';
  const it = await graph(`${basis}:/${name.split('/').map(encodeURIComponent).join('/')}:/content`, { methode: 'PUT', body: text, kopf });
  return it?.eTag || '';
}

// Mail aus dem eigenen Postfach an sich selbst (Erinnerung). Braucht Mail.Send. Die Empfängeradresse kommt immer
// aus dem angemeldeten Konto (/me), eine andere Adresse ist nicht möglich (Zusage an Rico 19.12.).
export async function sendeMailAnMich(betreff, text) {
  const ich = await graph('/me?$select=mail,userPrincipalName');
  const an = ich?.mail || ich?.userPrincipalName;
  if (!an) throw new Error('Eigene Mailadresse unbekannt');
  await graph('/me/sendMail', { methode: 'POST', kopf: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { subject: betreff, body: { contentType: 'Text', content: text }, toRecipients: [{ emailAddress: { address: an } }] }, saveToSentItems: false }) });
}

// ---------- Verlegerechner ----------
// Aufmaße aus dem Notizbuch NUR LESEN (eigenes OneDrive, Ordner "Notizbuch/notizen", eine JSON-Datei je Notiz).
// Hier wird nie geschrieben: nur GET, damit das Notizbuch unverändert bleibt. Liefert die neuesten Aufmaß-Notizen.
const NOTIZBUCH = 'Notizbuch';
export async function notizbuchAufmasse({ max = 80 } = {}) {
  let url = `/me/drive/root:/${NOTIZBUCH}/notizen:/children?$select=name,size,lastModifiedDateTime&$top=999`, alle = [];
  while (url) {
    const r = await graph(url, { ok404: true });
    if (!r) { const e = new Error('Im OneDrive gibt es keinen Ordner „Notizbuch“.'); e.status = 404; throw e; }
    alle.push(...r.value.filter(i => i.name.endsWith('.json')));
    url = r['@odata.nextLink'] || '';
  }
  // neueste zuerst; große Dateien (viele Zeichnungen) sind keine Aufmaße
  alle = alle.filter(i => i.size < 600e3).sort((a, b) => String(b.lastModifiedDateTime).localeCompare(a.lastModifiedDateTime)).slice(0, max);
  // Ordnernamen aus index.json (nur für die Anzeige „Ordner › Unterordner“)
  let ordner = new Map();
  try { const r = await graph(`/me/drive/root:/${NOTIZBUCH}/index.json:/content`, { roh: true, ok404: true }); if (r) ordner = new Map(((await r.json()).ordner || []).map(f => [f.id, f])); } catch { /* ohne Ordnernamen */ }
  const pfad = id => { const z = []; for (let f = ordner.get(id), n = 0; f && n < 10; f = ordner.get(f.parentId), n++) z.unshift(f.name); return z.join(' › '); };
  const aus = [];
  for (let i = 0; i < alle.length; i += 6) {
    await Promise.all(alle.slice(i, i + 6).map(async it => {
      try {
        const r = await graph(`/me/drive/root:/${NOTIZBUCH}/notizen/${encodeURIComponent(it.name)}:/content`, { roh: true });
        const d = await r.json(), n = d?.note;
        if (n?.art === 'aufmass' && n.aufmass?.raeume?.length) aus.push({ id: n.id, titel: n.title || 'Aufmaß', ort: pfad(n.folderId), geaendert: n.updatedAt || it.lastModifiedDateTime, aufmass: n.aufmass });
      } catch (e) { console.warn('Notizbuch', it.name, e); }
    }));
  }
  return aus.sort((a, b) => String(b.geaendert).localeCompare(String(a.geaendert)));
}
// Kalkulation (ohne PDF) im eigenen OneDrive neben den Angeboten: "MW Fliesen-Angebote/Kalkulationen/<name>.json"
const KALK = ANGEBOTE + '/Kalkulationen';
export async function kalkSpeichern(name, text) {
  const p = `/me/drive/root:/${KALK.split('/').map(encodeURIComponent).join('/')}/${encodeURIComponent(name)}:/content`;
  await graph(p, { methode: 'PUT', body: text, kopf: { 'Content-Type': 'application/json' } });
}
export async function kalkListe() {
  const r = await graph(`/me/drive/root:/${KALK.split('/').map(encodeURIComponent).join('/')}:/children?$select=name,lastModifiedDateTime&$top=999`, { ok404: true });
  return (r?.value || []).filter(i => i.name.endsWith('.json')).sort((a, b) => String(b.lastModifiedDateTime).localeCompare(a.lastModifiedDateTime));
}
export async function kalkLaden(name) {
  const r = await graph(`/me/drive/root:/${KALK.split('/').map(encodeURIComponent).join('/')}/${encodeURIComponent(name)}:/content`, { roh: true });
  return r.json();
}

// Bild oder andere Datei in den App-Ordner hochladen (z. B. Projektfotos referenzen/…). Klappt nur mit Schreibrecht
// auf den Ordner (Besitzer Alessandro); alle anderen bekommen Fehler 403.
export async function ladeHochInApp(name, blob, typ = 'application/octet-stream') {
  const basis = await appOrdner();
  const it = await graph(`${basis}:/${name.split('/').map(encodeURIComponent).join('/')}:/content`, { methode: 'PUT', body: blob, kopf: { 'Content-Type': typ } });
  return it?.eTag || '';
}

// ---------- Angebots-Daten, Vorlagen (eigenes OneDrive, neben den PDFs) ----------
// "MW Fliesen-Angebote/Daten/<Nr>.json": Warenkorb, Optionen, Kunde, Summen, Status. Damit gibt es die Angebotsliste,
// Kopieren, Nachfassen, Bestellung und die Auswertung. Liegt wie die PDFs nur im eigenen Firmen-OneDrive.
// "MW Fliesen-Angebote/Vorlagen/<Name>.json": Warenkorb ohne Kunde (z. B. „Standardbad“).
const pfadEigen = (...t) => `/me/drive/root:/${[ANGEBOTE, ...t].map(encodeURIComponent).join('/')}`;
export async function eigenSpeichern(ordner, name, text) {
  const it = await graph(pfadEigen(ordner, name) + ':/content', { methode: 'PUT', body: text, kopf: { 'Content-Type': 'application/json' } });
  return it?.eTag || '';
}
export async function eigenListe(ordner) {
  let url = pfadEigen(ordner) + ':/children?$select=name,lastModifiedDateTime,size&$top=999', alle = [];
  while (url) {
    const r = await graph(url, { ok404: true });
    if (!r) break;
    alle.push(...r.value.filter(i => i.name.endsWith('.json')));
    url = r['@odata.nextLink'] || '';
  }
  return alle.sort((a, b) => String(b.lastModifiedDateTime).localeCompare(a.lastModifiedDateTime));
}
export async function eigenLaden(ordner, name) {
  const r = await graph(pfadEigen(ordner, name) + ':/content', { roh: true, ok404: true });
  return r ? r.json() : null;
}
export async function eigenLoeschen(ordner, name) { await graph(pfadEigen(ordner, name), { methode: 'DELETE', ok404: true }); }
// Web-Link einer Angebots-PDF (zum Öffnen aus der Liste)
export async function angebotLink(dateiname) {
  const it = await graph(pfadEigen(dateiname) + '?$select=webUrl', { ok404: true });
  return it?.webUrl || '';
}
