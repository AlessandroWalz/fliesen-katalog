// Test der Zusätze 1.13: Ähnliche, Merkliste, Vergleich, Beispielraum, Fotosuche, Zubehör, eigene Positionen im Angebot, Büro.
// Aufruf: KATALOG=<katalog.json mit Feld mk> BILDER=<Ordner bilder/klein> node test/zusatz-test.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { starte } from './server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.KATALOG || !process.env.BILDER) { console.log('KATALOG und BILDER angeben'); process.exit(2); }
const katalog = JSON.parse(fs.readFileSync(process.env.KATALOG, 'utf8'));
const server = await starte(wurzel);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, acceptDownloads: true });
const fehler = [];
page.on('pageerror', e => fehler.push(e.message));
let ok = 0, nok = 0;
const pruefe = (bed, text) => { bed ? ok++ : nok++; console.log((bed ? '  ok   ' : '  FEHLER ') + text); };
const ID = 'mirage-motley-altamont', ID2 = 'mirage-motley-glastonbury';

await page.goto(url);
await page.evaluate(([k, korb]) => new Promise((res, rej) => {
  const r = indexedDB.open('fliesen-katalog', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(k, 'katalog'); t.objectStore('kv').put(korb, 'korb'); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; };
}), [katalog, { korb: [{ z: { key: 'mat_kleber', quelle: 'material', name: 'Flexkleber MONOFLEX-XL', text: ['Schomburg MONOFLEX-XL', 'Flexkleber, Sack 20 kg'], e: 'Sack', vk: 52.36, ek: 21.8, ganz: true }, m2: 3 }], opt: {}, kunde: {} }]);
await page.reload();
await page.waitForSelector('.hkarte');

// Feature-Gleichheit JS ↔ Python (Bildmerkmale)
const b64 = fs.readFileSync(path.join(process.env.BILDER, ID + '.jpg')).toString('base64');
const mkJs = await page.evaluate(async b => { const m = await import('./js/aehnlich.js'); const bl = await (await fetch('data:image/jpeg;base64,' + b)).blob(); return m.merkmaleAusDatei(bl, 1); }, b64);
const mkPy = katalog.fliesen.find(t => t.id === ID).mk;
const diff = Math.max(...mkJs.map((v, i) => Math.abs(v - mkPy[i])));
pruefe(diff <= 12, `Bildmerkmale im Browser wie im Werkzeug (größte Abweichung ${diff})`);

// Detail: Ähnliche, Merken, Vergleich
await page.goto('about:blank'); await page.goto(url + '#artikel=' + ID); await page.waitForSelector('#dlg[open]');
pruefe(await page.locator('#dlg .ae').count() >= 4, 'Detail zeigt ähnliche Fliesen');
pruefe((await page.textContent('#dlg .d-titel h2')).trim().endsWith('Altamont'), 'Titel ohne Knopf-Text');
await page.click('#d-merk'); await page.click('#d-ver');
await page.click(`#dlg .ae >> nth=0`); await page.waitForTimeout(100);
const zweite = await page.getAttribute('#dlg', 'data-id');
pruefe(zweite && zweite !== ID, 'Klick auf ähnliche Fliese öffnet sie');
await page.click('#d-merk'); await page.click('#d-ver');
await page.keyboard.press('Escape');
pruefe(await page.locator('#z-leiste:not([hidden])').count() === 1 && (await page.textContent('#zl-merk b')) === '2', 'Leiste zeigt Merkliste mit 2');
await page.click('#zl-ver');
pruefe(await page.locator('#xdlg[open] .vg-bilder .vg-k').count() === 2, 'Vergleich mit 2 Fliesen');
await page.click('#xzu');
await page.click('#zl-merk');
pruefe(await page.locator('#xdlg[open] .ml-z').count() === 2, 'Merkliste zeigt 2 Fliesen');
await page.fill('#ml-name', 'Bad OG'); await page.dispatchEvent('#ml-name', 'change');
pruefe((await page.textContent('#zl-merk')).includes('Bad OG'), 'Merkliste umbenannt');
await page.click('#xzu');

// Beispielraum
await page.goto('about:blank'); await page.goto(url + '#artikel=' + ID2); await page.waitForSelector('#dlg[open]');
await page.click('#d-raum'); await page.waitForSelector('#rm-c'); await page.waitForTimeout(300);
const bunt = async () => page.evaluate(() => { const c = document.getElementById('rm-c'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const s = new Set(); for (let i = 0; i < d.length; i += 4 * 997) s.add(d[i] >> 3 << 10 | d[i + 1] >> 3 << 5 | d[i + 2] >> 3); return s.size; });
pruefe(await bunt() > 20, 'Beispielraum Bad gezeichnet');
for (const r of ['wohnen', 'kueche', 'terrasse']) { await page.click(`[data-rm="${r}"]`); await page.waitForTimeout(150); pruefe(await bunt() > 20, 'Beispielraum ' + r); }
const mOpt = await page.$$eval('#rm-m option', o => o.map(x => x.value));
if (mOpt.includes('fisch')) { await page.selectOption('#rm-m', 'fisch'); await page.waitForTimeout(150); pruefe(await bunt() > 20, 'Fischgrät gezeichnet'); }
await page.click('[data-fuge="#2b2b2b"]'); await page.waitForTimeout(100);
pruefe(await page.locator('[data-fuge="#2b2b2b"].an').count() === 1, 'Fugenfarbe gewählt');
await page.screenshot({ path: '/tmp/raum.png' });
await page.click('#xzu'); await page.keyboard.press('Escape');

// Fotosuche
await page.setInputFiles('#foto-in', path.join(process.env.BILDER, ID + '.jpg'));
await page.waitForSelector('#sonder-weg');
const treffer = await page.$$eval('#inhalt .karte', k => k.slice(0, 3).map(x => x.dataset.id));
pruefe(treffer.includes(ID), 'Fotosuche findet die Fliese unter den ersten 3 (' + treffer.join(', ') + ')');
await page.click('#sonder-weg');

// Warenkorb mit eigener Position + Zubehör
await page.goto('about:blank'); await page.goto(url + '#artikel=' + ID); await page.waitForSelector('#dlg[open]');
await page.fill('#dlg .mq[data-i="0"]', '20'); await page.click('#dlg .inkorb[data-i="0"]');
await page.click('#d-fr');
pruefe((await page.textContent('#fdlg')).includes('Flexkleber MONOFLEX-XL'), 'Eigene Position im Warenkorb');
await page.click('#fdlg [data-zub]'); await page.waitForSelector('#xdlg[open] .zb');
pruefe(await page.locator('#xdlg .zb tbody tr').count() >= 3, 'Zubehör-Vorschläge mit Verlegematerial');
await page.click('#zb-ok'); await page.waitForTimeout(150);
await page.click('#fdlg [data-step="1"]');
for (const [k, v] of [['nachname', 'Muster'], ['plz', '76829'], ['ort', 'Landau']]) { await page.fill(`#fdlg input[data-k="${k}"]`, v); await page.dispatchEvent(`#fdlg input[data-k="${k}"]`, 'change'); }
await page.click('#fdlg .mkfrage label:has-text("Ja")'); await page.waitForTimeout(100);
await page.click('#fdlg .d-fuss [data-step="2"]'); await page.waitForTimeout(200);
const vor = await page.textContent('#fdlg .papier');
pruefe(vor.includes('Schomburg MONOFLEX-XL') && vor.includes('Altamont'), 'Vorschau mit Fliese und Material');
await page.click('#pdf');
const dl = await page.waitForSelector('#pdfmsg a[download]', { timeout: 15000 });
pruefe(!!dl, 'PDF mit eigener Position erstellt');

// Büro ohne Anmeldung
await page.keyboard.press('Escape'); await page.click('#nav-buero'); await page.waitForTimeout(300);
pruefe((await page.textContent('#xdlg')).includes('bitte anmelden'), 'Büro ohne Anmeldung: Hinweis');
await page.click('[data-btab="lager"]'); pruefe((await page.textContent('#xdlg')).includes('Keine Lagerware'), 'Lager leer');
await page.click('[data-btab="ausw"]'); await page.waitForTimeout(200); pruefe((await page.textContent('#xdlg')).includes('Tipps für die Ausstellung'), 'Auswertung zeigt Tipps');
await page.click('#xzu');

// Optik-Filter ist Hauptfilter
pruefe(await page.locator('#facets details[data-k="optik"]').count() === 1, 'Optik als Hauptfilter');

// Muster anfordern
await page.goto('about:blank'); await page.goto(url + '#artikel=' + ID); await page.waitForSelector('#dlg[open]');
await page.click('#d-muster');
pruefe(await page.locator('#mu-form select[name="an"] option').count() >= 1, 'Muster anfordern: Formular mit Empfänger');

pruefe(!fehler.length, 'keine Skriptfehler' + (fehler.length ? ': ' + fehler.join(' | ') : ''));
console.log(`${ok} ok, ${nok} Fehler`);
await browser.close(); server.close();
process.exit(nok ? 1 : 0);
