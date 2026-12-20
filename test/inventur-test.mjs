// Test Ausstellungs-Inventur mit nachgebautem OneDrive: node test/inventur-test.mjs <Ordner> (KATALOG=Pfad zur katalog.json)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const fs = require('node:fs');
const { starte } = await import(new URL('./server.mjs', import.meta.url));
const katalog = JSON.parse(fs.readFileSync(process.env.KATALOG || '/tmp/vs/katalog.json', 'utf8'));
const wurzel = process.argv[2] || '/home/user/fliesen-katalog';
const server = await starte(wurzel);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const geraete = { pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, handy: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
const D = process.env.BILDER || '/tmp';
let ok = 0, fehler = 0; const pruefe = (b, t) => { b ? ok++ : fehler++; console.log((b ? '  ok   ' : '  FEHLER ') + t); };
for (const [g, opt] of Object.entries(geraete)) {
  // Fake-OneDrive: App-Ordner mit katalog.json (unverändert) und verleih.json
  const dateien = {}; let ver = 1, mails = [];
  dateien['Verleih/verleih.json'] = { text: JSON.stringify({ eintraege: [] }), etag: '"v0"' };
  dateien['Verleih/ausstellung.json'] = { text: JSON.stringify({ raus: { 'ariostea-ultra-pietre-azul-bateig-limestone': { datum: '2026-12-19', von: 'A. Walz', grund: 'alt' } } }), etag: '"r0"' };
  const ctx = await browser.newContext(opt);
  await ctx.route('https://graph.microsoft.com/**', async route => {
    const u = new URL(route.request().url()), p = decodeURIComponent(u.pathname), m = route.request().method();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (p.includes('/me/drive/root:/')) return json({ id: 'APP', parentReference: { driveId: 'D' } });
    if (p.endsWith('/v1.0/me')) return json({ mail: 'aw@test.de', userPrincipalName: 'aw@test.de' });
    if (p.endsWith('/me/sendMail')) { mails.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 202 }); }
    const mm = p.match(/items\/APP:\/(.+?)(:\/content)?$/);
    if (!mm) return json({}, 404);
    const name = mm[1], inhalt = !!mm[2];
    if (m === 'PUT') { const im = route.request().headers()['if-match']; if (dateien[name] && im && im !== dateien[name].etag) return json({}, 412); dateien[name] = { text: route.request().postData(), etag: '"v' + (ver++) + '"' }; return json({ eTag: dateien[name].etag }); }
    if (name === 'katalog.json') return inhalt ? route.fulfill({ body: JSON.stringify(katalog) }) : json({ eTag: '"kat"' });
    const d = dateien[name]; if (!d) return json({}, 404);
    return inhalt ? route.fulfill({ body: d.text }) : json({ eTag: d.etag, lastModifiedDateTime: '2026-12-19T08:00:00Z' });
  });
  const page = await ctx.newPage();
  page.on('console', m => m.type() === 'warning' && console.log('KONSOLE', m.text())); page.on('pageerror', e => { console.log('SKRIPTFEHLER', e.message); fehler++; });
  await page.goto(url);
  await page.evaluate(k => new Promise((res, rej) => { localStorage.setItem('theme', 'dunkel');
    const r = indexedDB.open('fliesen-katalog', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); const s = t.objectStore('kv'); s.put(k, 'katalog'); s.put('"kat"', 'katalogEtag'); s.put({ access: 'x', exp: Date.now() + 3e6, refresh: 'r', konto: 'aw@test.de', name: 'A. Walz' }, 'tok'); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; }), katalog);
  await page.reload(); await page.waitForSelector('.kachel[data-h]'); await page.waitForTimeout(1500);
  const datei = () => JSON.parse(dateien['Verleih/ausstellung.json'].text);
  const oeffne = id => page.evaluate(id => { const b = document.createElement('button'); b.className = 'karte'; b.dataset.id = id; document.body.append(b); b.click(); b.remove(); }, id);
  await page.click('#nav-aus'); await page.waitForTimeout(500);
  const gesamt = parseInt((await page.textContent('.aus-z b')).replace(/\D/g, ''));
  pruefe(await page.locator('#inv-start').count() === 0, 'kein Inventur-Knopf mehr im Bereich Ausstellung (' + gesamt + ' Muster)');
  await page.screenshot({ path: `${D}/i1-ausstellung-${g}.png` });
  await page.click('#nav-einst'); await page.waitForSelector('#edlg[open] #inv-start');
  await page.screenshot({ path: `${D}/i1-einstellungen-${g}.png` });
  await page.click('#inv-start'); await page.waitForTimeout(300); await page.locator('#inv-ja').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${D}/i2-starten-${g}.png` });
  await page.click('#inv-ja'); await page.waitForTimeout(900);
  pruefe(datei().inventur?.start && !Object.keys(datei().inventur.ok).length, 'Inventur gestartet, alles ungeprüft');
  pruefe(datei().raus['ariostea-ultra-pietre-azul-bateig-limestone'], 'alte Rausnahme bleibt');
  pruefe((await page.textContent('#edlg')).includes('0 von ' + gesamt), 'Einstellungen: 0 von ' + gesamt + ' bestätigt');
  await page.locator('#inv-liste').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${D}/i2b-laeuft-${g}.png` });
  await page.evaluate(() => document.getElementById('edlg').close());
  // 1) QR-Etikett drucken = bestätigt, Nummer bleibt die alte
  await oeffne('ariostea-ultra-pietre-basaltina-antracite'); await page.waitForSelector('#dlg[open] #d-qr');
  const nrVorher = await page.textContent('#dlg .d-body p.m');
  pruefe(await page.locator('#d-inv').count() === 1, 'Detail: Knopf „Hängt da“ während der Inventur');
  await page.click('#d-qr'); await page.waitForTimeout(500);
  if (await page.locator('[data-ausf]').count()) await page.locator('[data-ausf]').first().click();
  await page.waitForTimeout(1500);
  pruefe(datei().inventur.ok['ariostea-ultra-pietre-basaltina-antracite'], 'QR-Etikett bestätigt die Fliese');
  pruefe(/W\d+/.test(nrVorher) && (await page.textContent('#d-qrmsg')).includes(nrVorher.match(/W\d+/)[0]), 'Etikett mit alter Nummer ' + nrVorher.match(/W\d+/)?.[0]);
  pruefe(await page.locator('.inv-ok').count() === 1, 'Detail zeigt „Inventur bestätigt“');
  await page.screenshot({ path: `${D}/i3-detail-bestaetigt-${g}.png` });
  // 2) Muster mit noch gültigem Etikett: „Hängt da“
  await page.evaluate(() => document.getElementById('dlg').close());
  await oeffne('ariostea-ultra-pietre-basaltina-moka'); await page.waitForSelector('#dlg[open]');
  if (await page.locator('#d-inv').count()) { await page.click('#d-inv'); await page.waitForTimeout(900); }
  pruefe(datei().inventur.ok['ariostea-ultra-pietre-basaltina-moka'], '„Hängt da“ bestätigt');
  await page.evaluate(() => document.getElementById('dlg').close());
  // 3) Liste der offenen
  await page.click('#nav-einst'); await page.waitForSelector('#edlg[open] #inv-liste'); await page.click('#inv-liste'); await page.waitForTimeout(600);
  const offen = await page.locator('#inhalt .karte').count();
  pruefe(offen === gesamt - 2, 'Liste „noch nicht bestätigt“: ' + offen);
  await page.screenshot({ path: `${D}/i4-offen-liste-${g}.png` });
  await page.click('#inv-raus'); await page.waitForTimeout(300);
  pruefe(!datei().raus['ariostea-astra-astra-fog'] && datei().inventur, 'erst nachfragen, nichts rausgenommen');
  await page.click('#inv-raus'); await page.waitForTimeout(1200);
  const d = datei();
  pruefe(!d.inventur && Object.keys(d.raus).length === offen + 1, 'Offene rausgenommen, Inventur beendet');
  pruefe(!d.raus['ariostea-ultra-pietre-basaltina-antracite'] && /Inventur/.test(Object.values(d.raus).at(-1).grund), 'bestätigte bleiben, Grund „Inventur … nicht gefunden“');
  await page.click('#nav-aus'); await page.waitForTimeout(500);
  pruefe(parseInt((await page.textContent('.aus-z b')).replace(/\D/g, '')) === 2, 'Ausstellung zeigt danach nur die 2 bestätigten');
  await page.screenshot({ path: `${D}/i5-danach-${g}.png` });
  await ctx.close();
}
// Kollege (App-Ordner nur über Freigabe-Link): sieht keine Inventur in den Einstellungen
{
  const ctx = await browser.newContext(geraete.pc);
  await ctx.route('https://graph.microsoft.com/**', route => { const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p.includes('/me/drive/root:/')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    if (p.includes('/shares/')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ id: 'APP', parentReference: { driveId: 'D' } }) });
    if (p.includes('katalog.json')) return p.endsWith(':/content') ? route.fulfill({ body: JSON.stringify(katalog) }) : route.fulfill({ contentType: 'application/json', body: '{"eTag":"\\"kat\\""}' });
    if (p.includes('ausstellung.json')) return p.endsWith(':/content') ? route.fulfill({ body: JSON.stringify({ raus: {}, inventur: { start: '2026-12-21', von: 'A. Walz', ok: {} } }) }) : route.fulfill({ contentType: 'application/json', body: '{"eTag":"\\"x\\""}' });
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.evaluate(k => new Promise(res => { localStorage.setItem('fk-konfig', JSON.stringify({ clientId: 'x', mandant: 'm', ordnerLink: 'https://example.sharepoint.com/:f:/x' }));
    const r = indexedDB.open('fliesen-katalog', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); const s = t.objectStore('kv'); s.put(k, 'katalog'); s.put('"kat"', 'katalogEtag'); s.put({ access: 'x', exp: Date.now() + 3e6, refresh: 'r', konto: 'k@test.de', name: 'Kollege' }, 'tok'); t.oncomplete = () => { r.result.close(); res(); }; }; }), katalog);
  await page.reload(); await page.waitForSelector('.kachel[data-h]'); await page.waitForTimeout(2000);
  await page.click('#nav-einst'); await page.waitForSelector('#edlg[open]');
  pruefe(await page.locator('#inv-start,#inv-liste,#inv-abbr').count() === 0, 'Kollege: keine Inventur-Knöpfe in den Einstellungen');
  await ctx.close();
}
console.log(ok + ' ok, ' + fehler + ' Fehler');
await browser.close(); server.close();
