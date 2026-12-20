// Verlegerechner: Rechenkern (Node) und Ablauf im Browser.
// Aufruf: node test/verlegung-test.mjs   (PREISE=Pfad zu verlegung.json, sonst erfundene Testpreise; BILDER=Ordner für Bildschirmfotos)
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte } from './server.mjs';
import { testkatalog } from './testkatalog.mjs';
import * as R from '../js/verlegung-rechnen.js';
const require = createRequire(import.meta.url);
const fs = require('node:fs');
let ok = 0, nok = 0;
const pruefe = (b, t) => { b ? ok++ : nok++; console.log((b ? '  ok   ' : '  FEHLER ') + t); };
const nah = (a, b) => Math.abs(a - b) < 0.011;

// ---------- Rechenkern ----------
pruefe(nah(R.rechne('(1,45+3,23+1,45)x1,20 - 0,8x2 Tür').wert, 5.76), 'Formel wie im Notizbuch');
pruefe(R.rechne('2x(').fehler, 'Fehler wird erkannt');
pruefe(R.klasse('60×60') === 'mittel' && R.klasse('30x60') === 'klein' && R.klasse('60x120') === 'gross' && R.klasse('100x100') === 'xl' && R.klasse('120x280') === 'xxl', 'Formatklassen');
const preise = process.env.PREISE ? JSON.parse(fs.readFileSync(process.env.PREISE, 'utf8')).preise : Object.fromEntries(R.LV.map(x => [x.key, { vk: 10, ek: 4 }]).concat([['son_baustelle_klein', { vk: 65 }], ['son_baustelle_mittel', { vk: 350 }], ['son_baustelle_gross', { vk: 470 }]]));
const bad = R.schnellmass({ typ: 'bad', l: 2.4, b: 1.8, h: 1.2, hd: 2.5, tb: 0.8, th: 2.01, db: 1, dt: 1.2, dusche: 'ecke', bodengleich: true });
const w = R.raumWerte(bad);
pruefe(nah(w.boden, 4.32) && nah(w.wand, 11.98) && nah(w.abdichtung, 9.82), 'Schnellmaß Bad: Boden 4,32, Wand 11,98, Abdichtung 9,82 m²');
const kat = testkatalog(), T = kat.fliesen;
bad.k.wand = { q: 'katalog', id: T[0].id, i: 1 }; bad.k.boden = { q: 'katalog', id: T[0].id, i: 1 };
const flur = R.schnellmass({ typ: 'raum', name: 'Flur', l: 4, b: 2, tb: 0.9 });
flur.k.boden = { q: 'frei', name: 'Feinsteinzeug nach Wahl', f: '60x60', vk: 40 };
const p = { raeume: [bad, flur], verschnitt: 10, abdichtung: 'bahn', glob: { ep_stunden: true }, ov: {}, hinweise: {} };
const e = R.berechne(p, preise, id => T.find(t => t.id === id));
const pk = k => e.pos.find(x => x.key === k);
const fl = e.pos.filter(x => x.key === 'fliese');
pruefe(fl.length === 2, 'zwei Fliesen-Materialpositionen');
pruefe(fl[0].menge % 1.25 < 0.001 || nah(fl[0].menge % 1.25, 1.25), 'Katalog-Fliese auf volle Kartons gerundet');
pruefe(pk('arb_wand_gross') && pk('arb_badboden_gross') && pk('arb_boden_mittel'), 'Verlegepreise nach Format und Raumart');
pruefe(pk('zus_dusche') && pk('arb_abdichtung') && pk('mat_bahn') && pk('mat_aquafin'), 'Bodengleiche Dusche, Abdichtung, Bahn und Dichtschlämme');
pruefe(pk('mat_kleber').menge >= 6 && pk('mat_kleber').e === 'Sack', 'Kleber in Säcken');
pruefe(pk('arb_sockel') && nah(pk('arb_sockel').menge, 11.1), 'Sockel im Flur 11,10 m');
pruefe(pk('ep_stunden')?.g === 'ep' && !e.summen.netto.toString().includes('NaN'), 'Eventualposition Lohnstunden, Summe gültig');
pruefe(e.lohn > 0 && e.lohn < e.summen.netto, 'Lohnanteil berechnet');
p.ov['arb_sockel|' + flur.id] = { vk: 30 };
const e2 = R.berechne(p, preise, id => T.find(t => t.id === id));
pruefe(nah(e2.pos.find(x => x.key === 'arb_sockel').summe, 11.1 * 30), 'Preis von Hand überschreibt');
const a = R.angebotAufbau(e2, p, preise);
pruefe(a.titel.length === 3 && a.zeilen.some(z => z.art === 'tsum') && a.zeilen.some(z => z.nr === '2.1'), 'Angebot mit Titeln, Titelsummen und Pos.-Nr. 2.1');
const txt = `Aufmaß Test – Landau\n\nBad\n  Geflieste Wandfläche: 11,52 m²\n    (2,40+1,80)x2x1,20 = 10,08 m²\n    1,00x1,20 [Dusche · Abdichtung] = 1,20 m²\n    1,20x0,20 [Ablage 1,20 lfm] = 0,24 m²\n  Geflieste Bodenfläche: 4,32 m²\n    2,40x1,80 = 4,32 m²\n  Zusammenfassung:\n    Voranstrich Haftgrund: 15,84 m²\n    Abdichtung Nassbereich: 5,52 m²\n    Dichtecken: 4 Stk\n    Bohrlöcher (psch): 6 Stk\n\nFlur\n  Geflieste Bodenfläche: 8,00 m²\n    4x2 = 8,00 m²\n\nGesamt alle Räume\n  Wandfliesen: 11,52 m²`;
const rs = R.ausNotizbuchText(txt);
pruefe(rs.length === 2 && rs[0].typ === 'bad' && rs[1].typ === 'raum', 'Notizbuch-Text: 2 Räume, Bad + Raum');
const w0 = R.raumWerte(rs[0]);
pruefe(nah(w0.wand, 11.52) && nah(w0.abdichtung, 5.52) && nah(w0.ablage, 1.2) && w0.dichtecken === 4 && w0.bohrloecher === 6, 'Notizbuch-Text: Werte, Markierungen, Stückzahlen');
const su = R.ausSketchup('Name;Tag;Fläche\nW1;Bad Wand;3,5 m²\nW2;Bad Wand;2 m²\nB;Bad Boden;4,32 m²\nD;Bad Dusche;2,5 m²\nF;Flur Boden;8000000');
pruefe(su.length === 4 && nah(su[0].wert, 5.5) && su.find(x => x.marke === 'dusche')?.raum === 'Bad' && su.find(x => x.raum === 'Flur')?.wert === 8, 'SketchUp-CSV: Gruppen, Dusche, mm² erkannt');

// ---------- Browser ----------
const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const server = await starte(wurzel);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const BILDER = process.env.BILDER;
for (const [geraet, opt] of Object.entries({ pc: { viewport: { width: 1300, height: 900 } }, handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })) {
  const page = await browser.newPage({ ...opt, deviceScaleFactor: BILDER ? 2 : 1, acceptDownloads: true });
  const fehler = []; page.on('pageerror', x => fehler.push(x.message));
  await page.goto(url);
  const katalog = process.env.KATALOG ? JSON.parse(fs.readFileSync(process.env.KATALOG, 'utf8')) : kat;
  await page.evaluate(([k, pr]) => new Promise((res, rej) => {
    const r = indexedDB.open('fliesen-katalog', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(k, 'katalog'); t.objectStore('kv').put({ preise: pr, stand: 'Test', quelle: 'Test' }, 'verlegungPreise'); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; };
  }), [katalog, preise]);
  await page.reload(); await page.waitForSelector('.kachel[data-h]');
  await page.click('#nav-verl'); await page.waitForSelector('#vdlg[open]');
  pruefe(await page.locator('#nav-verl.an').count() === 1, `${geraet}: Leiste „Verlegung“ öffnet den Rechner`);
  await page.click('[data-panel="schnell"]');
  for (const [k, v] of [['l', '2,40'], ['b', '1,80'], ['db', '1,00'], ['dt', '1,20'], ['hd', '2,50']]) { await page.fill(`[data-sm="${k}"]`, v); await page.waitForTimeout(600); }
  await page.check('[data-sm="bodengleich"]');
  if (BILDER) await page.screenshot({ path: `${BILDER}/1-schnellmass-${geraet}.png`, fullPage: false });
  await page.click('#v-sm-ok');
  pruefe(await page.locator('.v-raum').count() === 1, `${geraet}: Schnellmaß legt Raum an`);
  await page.click('[data-neu="raum"]');
  const f = page.locator('.v-raum').nth(1).locator('.v-f[data-p="boden"]').first();
  await f.fill('4x2,5'); await f.press('Tab');
  pruefe((await page.locator('.v-raum').nth(1).locator('.v-erg').first().textContent()) === '10,00', `${geraet}: Formel wird gerechnet`);
  if (BILDER) await page.screenshot({ path: `${BILDER}/2-aufmass-${geraet}.png` });
  await page.click('[data-vstep="1"]');
  await page.locator('[data-wo="wand"][data-q="katalog"]').first().click();
  await page.locator('[data-fsuch]').first().fill(katalog === kat ? 'probe grau' : 'basaltina');
  await page.locator('.v-tr').first().click();
  await page.locator('[data-wiewand]').first().click();
  await page.locator('[data-ex="zus_rinne"]').first().check();
  if (BILDER) await page.screenshot({ path: `${BILDER}/3-fliesen-${geraet}.png` });
  await page.click('[data-vstep="2"]');
  pruefe(await page.locator('.v-kalk tbody tr').count() > 15, `${geraet}: Kalkulation zeigt Positionen`);
  if (BILDER) await page.screenshot({ path: `${BILDER}/4-kalkulation-${geraet}.png`, fullPage: true });
  await page.click('[data-vstep="3"]');
  await page.fill('[data-kd="nachname"]', 'Muster'); await page.press('[data-kd="nachname"]', 'Tab');
  await page.click('[data-vstep="4"]'); await page.waitForSelector('#vdlg .blatt.a4');
  const seiten = await page.locator('#vdlg .blatt.a4').count();
  const text = await page.locator('#vdlg .papier').innerText();
  pruefe(seiten >= 2 && text.includes('Titel 1') && text.includes('Arbeitsleistungen') && text.includes('Endsumme'), `${geraet}: Angebot mit ${seiten} Seiten, Titeln und Endsumme`);
  pruefe(text.includes('Fliesenarbeiten') && text.includes('Duschrinne'), `${geraet}: Anschreiben + Zusatzarbeit im Angebot`);
  if (BILDER) { await page.locator('#vdlg .blatt.a4').nth(1).screenshot({ path: `${BILDER}/5-angebot-s2-${geraet}.png` }); await page.locator('#vdlg .blatt.a4').nth(seiten - 1).screenshot({ path: `${BILDER}/6-angebot-ende-${geraet}.png` }); await page.locator('#vdlg .blatt.a4').first().screenshot({ path: `${BILDER}/5-angebot-s1-${geraet}.png` }); }
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('#v-pdf').then(() => page.waitForSelector('.pdf-fertig')).then(() => page.locator('#v-msg a[download]').click())]);
  pruefe(!!dl, `${geraet}: PDF wird erstellt`);
  if (dl && BILDER) await dl.saveAs(`${BILDER}/angebot-${geraet}.pdf`);
  await page.click('[data-panel="preise"]');
  pruefe(await page.locator('.v-preise input[data-prk="vk"]').count() > 50, `${geraet}: Preise-Editor`);
  await page.click('#vzu');
  pruefe(fehler.length === 0, `${geraet}: keine Fehler im Browser ${fehler.join(' | ')}`);
  // Projekt bleibt ohne Kundendaten im Browser
  const gespeichert = await page.evaluate(() => new Promise(res => { const r = indexedDB.open('fliesen-katalog', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('verlegung'); q.onsuccess = () => res(JSON.stringify(q.result)); }; }));
  pruefe(!gespeichert.includes('Muster'), `${geraet}: keine Kundendaten im Browser gespeichert`);
  await page.close();
}
await browser.close(); server.close();
console.log(`\n${ok} ok, ${nok} Fehler`);
process.exit(nok ? 1 : 0);
