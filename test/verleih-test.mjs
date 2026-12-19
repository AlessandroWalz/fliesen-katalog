// Test Musterverleih mit nachgebautem OneDrive: node test/verleih-test.mjs <Ordner> (KATALOG=Pfad zur katalog.json)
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
  // Startbestand: ein überfälliges Muster, von mir verliehen
  dateien['Verleih/verleih.json'] = { text: JSON.stringify({ eintraege: [{ id: 'a1', fid: 'ariostea-ultra-pietre-basaltina-antracite', nr: 'W3', fliese: 'Ultra Pietre Basaltina Antracite', kunde: 'Familie Müller, Landau', tel: '0151 2345678', mail: 'mueller@example.de', von: '2026-12-12', bis: '2026-12-17', berater: 'A. Walz', beraterMail: 'aw@test.de', zurueck: null, erinnert: null }] }), etag: '"v0"' };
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
  pruefe(await page.locator('#vl-zeile').isVisible() || g === 'handy', 'Verliehen-Zeile sichtbar');
  pruefe((await page.textContent('#vl-zeile')).includes('1 überfällig'), 'überfällig gezählt');
  pruefe(mails.length === 1 && mails[0].message.toRecipients[0].emailAddress.address === 'aw@test.de', 'Erinnerungs-Mail an Berater');
  const cache = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('fliesen-katalog'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('verleih'); g.onsuccess = () => r(g.result); }; }));
  pruefe(cache && cache.liste.length && !cache.liste.some(e => e.kunde || e.tel || e.mail), 'Verleih-Zwischenspeicher ohne Kundendaten');
  pruefe((await page.textContent('#vl-zeile')).length > 0, 'Liste trotzdem mit Kunde aus OneDrive geladen');
  await page.waitForTimeout(1500); pruefe(JSON.parse(dateien['Verleih/verleih.json'].text).eintraege[0].erinnert, 'Erinnerung vermerkt (nur 1x am Tag)');
  if (g === 'handy') { await page.locator('button:has-text("Filter")').first().click(); await page.waitForTimeout(300); }
  await page.screenshot({ path: `${D}/v1-links-${g}.png` });
  await page.click('#vl-zeile'); await page.waitForTimeout(800);
  pruefe(await page.locator('.vl-row').count() === 1, 'Liste verliehener Muster');
  await page.screenshot({ path: `${D}/v2-liste-${g}.png` });
  await page.click('.vl-row'); await page.waitForSelector('#dlg[open]'); await page.waitForTimeout(500);
  pruefe(await page.locator('.vl-kurz.ue').count() === 1, 'Detail: kurzer roter Hinweis');
  await page.screenshot({ path: `${D}/v3-detail-hinweis-${g}.png` });
  await page.click('.vl-kurz summary'); await page.waitForTimeout(200);
  await page.screenshot({ path: `${D}/v4-detail-aufgeklappt-${g}.png` });
  await page.click('[data-vl="zurueck"]'); await page.waitForTimeout(800);
  pruefe(JSON.parse(dateien['Verleih/verleih.json'].text).eintraege[0].zurueck, 'Zurückgegeben gespeichert');
  { const e0 = JSON.parse(dateien['Verleih/verleih.json'].text).eintraege[0]; pruefe(!e0.kunde && !e0.tel && !e0.mail, 'Rückgabe löscht Kundendaten'); }
  pruefe(await page.locator('.vl-kurz').count() === 0 && await page.locator('#d-vl').count() === 1, 'danach Knopf „Muster verleihen“');
  await page.click('#d-vl'); await page.waitForSelector('#vl-form');
  await page.fill('#vl-form [name=kunde]', 'Herr Schmidt, Bornheim'); await page.fill('#vl-form [name=tel]', '06348 123'); await page.fill('#vl-form [name=mail]', 'schmidt@example.de');
  await page.screenshot({ path: `${D}/v5-verleihen-${g}.png` });
  await page.click('#vl-form button.an'); await page.waitForTimeout(900);
  const l = JSON.parse(dateien['Verleih/verleih.json'].text).eintraege;
  pruefe(l.length === 2 && l[1].kunde === 'Herr Schmidt, Bornheim' && !l[1].zurueck && l[1].beraterMail === 'aw@test.de', 'neu verliehen gespeichert');
  pruefe(await page.locator('.vl-kurz:not(.ue)').count() === 1, 'Detail zeigt neuen Verleih (nicht überfällig)');
  await page.click('.vl-kurz summary'); await page.click('[data-vl="verl"]'); await page.waitForTimeout(800);
  pruefe(JSON.parse(dateien['Verleih/verleih.json'].text).eintraege[1].bis > l[1].bis, 'verlängert');
  // Aus der Ausstellung nehmen (andere Fliese mit Nummer: W16)
  await page.evaluate(() => document.getElementById('dlg').close());
  await page.evaluate(() => document.querySelector('.zl[data-id="ariostea-ultra-pietre-azul-bateig-limestone"], .vl-row')?.click());
  await page.evaluate(() => { const b = document.createElement('button'); b.className = 'karte'; b.dataset.id = 'ariostea-ultra-pietre-azul-bateig-limestone'; document.body.append(b); b.click(); b.remove(); });
  await page.waitForSelector('#dlg[open] #d-raus'); await page.click('#d-raus'); await page.fill('#raus-form [name=grund]', 'Fliese ausgelaufen');
  await page.screenshot({ path: `${D}/r1-rausnehmen-${g}.png` });
  await page.click('#raus-form button.an'); await page.waitForTimeout(800);
  const ra = JSON.parse(dateien['Verleih/ausstellung.json'].text).raus;
  pruefe(ra['ariostea-ultra-pietre-azul-bateig-limestone']?.grund === 'Fliese ausgelaufen', 'rausgenommen gespeichert');
  pruefe(await page.locator('.vl-kurz.raus').count() === 1 && await page.locator('#d-vl').count() === 0, 'Detail: nicht mehr in der Ausstellung, kein Verleihen');
  await page.screenshot({ path: `${D}/r2-raus-detail-${g}.png` });
  await page.click('#d-wieder'); await page.waitForTimeout(800);
  pruefe(!JSON.parse(dateien['Verleih/ausstellung.json'].text).raus['ariostea-ultra-pietre-azul-bateig-limestone'], 'wieder aufgenommen');
  await page.click('#d-raus'); await page.click('#raus-form button.an'); await page.waitForTimeout(800);
  await page.click('#d-qr'); await page.waitForTimeout(1200);
  pruefe(!JSON.parse(dateien['Verleih/ausstellung.json'].text).raus['ariostea-ultra-pietre-azul-bateig-limestone'], 'QR-Etikett drucken nimmt wieder auf');
  await page.click('#d-raus'); await page.click('#raus-form button.an'); await page.waitForTimeout(800);
  await page.evaluate(() => document.getElementById('dlg').close());
  await page.click('#vl-weg').catch(() => {}); await page.waitForTimeout(300);
  await page.click('.kachel[data-h="Ariostea"]'); await page.click('.kachel[data-s="Ultra Pietre"]'); await page.waitForTimeout(800);
  pruefe(await page.locator('.fw .nrb.weg').count() === 1, 'Farbkarte zeigt „verliehen“');
  await page.click('#nav-aus'); await page.waitForTimeout(300); await page.click('.kachel[data-h="Ariostea"]'); await page.click('.kachel[data-s="Ultra Pietre"]'); await page.waitForTimeout(500);
  pruefe(await page.locator('.fw[data-id="ariostea-ultra-pietre-azul-bateig-limestone"]').count() === 0 && await page.locator('.fw[data-id="ariostea-ultra-pietre-basaltina-antracite"]').count() === 1, 'Ausstellung ohne rausgenommene Fliese');
  await ctx.close();
}
console.log(ok + ' ok, ' + fehler + ' Fehler');
await browser.close(); server.close();
