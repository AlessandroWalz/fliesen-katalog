// Durchlauf der wichtigsten Abläufe im Browser: Katalog, Suche, Filter, Nummern, Warenkorb, Fracht, Angebots-PDF.
// Aufruf: node test/smoke.mjs   (braucht Playwright und Chrome)
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starte } from './server.mjs';
import { testkatalog } from './testkatalog.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const katalog = process.env.KATALOG ? JSON.parse(require('node:fs').readFileSync(process.env.KATALOG, 'utf8')) : testkatalog();
const server = await starte(wurzel);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, acceptDownloads: true });
const fehler = [];
page.on('pageerror', e => fehler.push(e.message));
let ok = 0, nok = 0;
const pruefe = (bed, text) => { bed ? ok++ : nok++; console.log((bed ? '  ok   ' : '  FEHLER ') + text); };

await page.goto(url);
const fs = require('node:fs');
const brief = process.env.BRIEFPAPIER ? Object.fromEntries(['kopf', 'fuss'].map(n => [n, 'data:image/jpeg;base64,' + fs.readFileSync(path.join(process.env.BRIEFPAPIER, n + '.jpg')).toString('base64')])) : {};
await page.evaluate(([k, b]) => new Promise((res, rej) => {
  const r = indexedDB.open('fliesen-katalog', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); const s = t.objectStore('kv'); s.put(k, 'katalog'); for (const [n, v] of Object.entries(b)) s.put(v, n); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; };
}), [katalog, brief]);
await page.reload();
await page.waitForSelector('.kachel[data-h]');
pruefe(await page.locator('.kachel[data-h]').count() === new Set(katalog.fliesen.map(f => f.h)).size, 'Startseite zeigt Hersteller-Knöpfe');
if (!process.env.KATALOG) {
  await page.click('.kachel[data-h="Musterhaus"]');
  pruefe(await page.locator('.kachel[data-s]').count() >= 1, 'Hersteller zeigt Serien');
  await page.locator('.kachel[data-s]').first().click();
  pruefe((await page.locator('.fk2 .fw').count() + await page.locator('.karte').count()) >= 1 && await page.locator('#z-serien').count() === 1 && await page.locator('.schritte .jetzt').count() === 1, 'Serie zeigt Farbauswahl mit Schritten und Zurück-Knopf');
  await page.locator('.fw, .karte').first().click(); await page.waitForSelector('#dlg[open]');
  pruefe(true, 'Farbe öffnet Formate'); await page.evaluate(() => document.getElementById('dlg').close());
  await page.click('#z-start');
}
await page.click('#alle');
await page.waitForSelector('.karte');
const n = katalog.fliesen.length;
pruefe(await page.locator('.leiste span').first().textContent() === (n === 1 ? '1 Fliese' : n.toLocaleString('de-DE') + ' Fliesen'), 'alle Fliesen gezählt');

if (!process.env.KATALOG) {
  await page.fill('#q', 'eiche'); await page.waitForTimeout(50);
  pruefe(await page.locator('.karte').count() === 1, 'Suche "eiche" findet 1 Fliese');
  await page.fill('#q', '');
  pruefe(await page.locator('details.f[open]').count() === 0 && await page.locator('#reset').isHidden(), 'Filter beim Öffnen zugeklappt, Zurücksetzen versteckt');
  await page.click('details.f[data-k="h"] summary');
  await page.click('.chip[data-k="h"][data-v="Musterhaus"]');
  pruefe(await page.locator('.karte').count() === 2, 'Filter Hersteller');
  pruefe((await page.textContent('details.f[data-k="h"] summary .n')) === 'Musterhaus' && await page.locator('#reset').isVisible(), 'gewählter Wert steht in der Filterzeile');
  pruefe(await page.locator('#facets2 details.f[data-k="r"]').isVisible(), 'Rutschhemmung direkt sichtbar');
  await page.click('details.f[data-k="farbe"] summary'); await page.click('#facets2 details.f[data-k="r"] summary');
  pruefe(await page.locator('#klapp').isVisible(), 'Alle zuklappen sichtbar, wenn Gruppen offen');
  await page.click('#klapp'); await page.waitForTimeout(50);
  pruefe(await page.locator('#side details[open]').count() === 0 && await page.locator('#klapp').isHidden(), 'Alle zuklappen schließt alle Gruppen');
  await page.click('#reset');
  pruefe(await page.locator('#side details[open]').count() === 0, 'Zurücksetzen klappt alle Filter zu');
  await page.click('details.f[data-k="h"] summary'); await page.click('.chip[data-k="h"][data-v="Musterhaus"]'); await page.click('.kachel[data-s], .karte').catch(() => {});
  await page.click('#logo'); await page.waitForTimeout(100);
  pruefe(await page.locator('#side details[open]').count() === 0 && await page.locator('#reset').isHidden() && await page.locator('.kachel[data-h]').count() > 0, 'Logo: Startseite, Filter zurückgesetzt und zu');
  pruefe(await page.locator('.dk').count() === 0, 'kein 2-cm-Schild');
  await page.fill('#nr', 'w1'); await page.click('#nrf button');
  pruefe(await page.locator('#dlg[open] h2').textContent() === 'Probe Stein Grau', 'Nummer W1 öffnet die Fliese');
  await page.fill('#dlg .mq[data-i="0"]', '49'); await page.click('#dlg .inkorb[data-i="0"]');
  pruefe((await page.textContent('#dlg .inkorb[data-i="0"]')).includes('50 m²'), '49 m² auf volle Kartons gerundet = 50 m²');
  await page.keyboard.press('Escape');
  await page.click('.seg button[data-art="Terrasse"]'); await page.fill('#nr', '7'); await page.click('#nrf button');
  await page.fill('#dlg .mq[data-i="0"]', '20'); await page.click('#dlg .inkorb[data-i="0"]');
  pruefe(await page.locator('#d-korb').isVisible() && (await page.textContent('#d-korb-n')) === '2', 'Warenkorb-Knopf mit Zahl in der Fliesen-Ansicht');
  await page.click('#d-korb');
  pruefe(await page.locator('#fdlg[open]').count() === 1 && await page.locator('#dlg[open]').count() === 0, 'Warenkorb-Knopf öffnet den Warenkorb');
  await page.setViewportSize({ width: 1300, height: 500 });
  const sc = await page.evaluate(() => { const b = document.querySelector('#fdlg .d-body'); document.querySelector('#o-zeit').scrollIntoView({ block: 'center' }); return b.scrollTop; });  // Knopf sichtbar, sonst scrollt Playwright selbst
  await page.click('#o-zeit'); await page.click('#o-zeit'); await page.waitForTimeout(100);
  pruefe(sc > 0 && await page.evaluate(() => document.querySelector('#fdlg .d-body').scrollTop) === sc, 'Antippen im Warenkorb springt nicht nach oben');
  await page.setViewportSize({ width: 1300, height: 900 });
  const t = await page.locator('#fdlg .fsum').first().textContent();
  pruefe(t.includes('Ladestelle Testwerk, Anteil 1.000 von 3.000 kg Sammelladung') && t.includes('10,00 €'), 'Rieder: Ladestelle anteilig (30 € × 1/3)');
  pruefe(t.includes('270,00 €'), 'Sammelladung gesamt 100 + 10 + 10 + 150 = 270 €');
  await page.check('#o-einzel'); await page.waitForTimeout(100);
  const t2 = await page.locator('#fdlg .fsum').first().textContent();
  pruefe(t.includes('Ab Vetschau 880 kg') && t.includes('150,00 €'), 'Vetschau unter 1 t');
  pruefe(t2.includes('berechnet Mindestmenge 3.000 kg') && t2.includes('Ladestelle Testwerk (1.000 kg)'), 'Einzelladung: Mindestverrechnung 3 t, volle Ladestelle');
  pruefe(t2.includes('530,00 €'), 'Fracht netto gesamt 300 + 30 + 50 + 150 = 530 €');
  await page.fill('#fdlg input[data-marge="0"]', '50'); await page.dispatchEvent('#fdlg input[data-marge="0"]', 'change'); await page.waitForTimeout(100);
  pruefe(await page.inputValue('#fdlg input[data-vkn="0"]') === '40' && (await page.locator('#fdlg .fpos tbody tr').first().textContent()).includes('2.380,00 €'), 'Marge 50 % auf EK 20 = VK netto 40, 50 m² × 47,60 = 2.380 €');
  await page.fill('#fdlg input[data-auf="0"]', '5'); await page.dispatchEvent('#fdlg input[data-auf="0"]', 'change'); await page.waitForTimeout(100);
  pruefe(await page.inputValue('#fdlg input[data-vkn="0"]') === '25' && (await page.locator('#fdlg .fpos tbody tr').first().textContent()).includes('25 % auf EK'), 'Aufschlag 5 € auf EK 20 = VK netto 25 (25 %)');
  await page.fill('#fdlg input[data-vkn="0"]', '30'); await page.dispatchEvent('#fdlg input[data-vkn="0"]', 'change'); await page.waitForTimeout(100);
  pruefe(await page.inputValue('#fdlg input[data-marge="0"]') === '33.3' && (await page.locator('#fdlg .fpos tbody tr').first().textContent()).includes('1.785,00 €'), 'VK netto 30 frei: Marge 33,3 %, Summe 1.785 €');
  await page.fill('#fdlg input[data-vkb="0"]', '40'); await page.dispatchEvent('#fdlg input[data-vkb="0"]', 'change'); await page.waitForTimeout(100);
  pruefe(await page.inputValue('#fdlg input[data-vkn="0"]') === '33.61' && (await page.locator('#fdlg .fpos tbody tr').first().textContent()).includes('2.000,00 €'), 'VK brutto 40 frei: netto 33,61, 50 m² = 2.000,00 €');
  // Lieferung: Abholung, Preis von Hand, Preis aus Gewicht und km
  await page.click('#fdlg .seg2 label:has-text("Abholung")'); await page.waitForTimeout(100);
  pruefe((await page.locator('#fdlg .lief').textContent()).includes('holt die Ware'), 'Abholung ohne Lieferpreis');
  await page.click('#fdlg .seg2 label:has-text("Lieferung")'); await page.waitForTimeout(100);
  pruefe(await page.locator('#lf-ort').count() === 0 && await page.locator('#fdlg input[name="lfart"]').count() === 0, 'Lieferpreis nur von Hand (Berechnung ausgeblendet)');
  await page.fill('#lf-betrag', '96'); await page.dispatchEvent('#lf-betrag', 'change'); await page.waitForTimeout(100);
  pruefe((await page.locator('#fdlg .fsum').last().textContent()).includes('Lieferung 96,00 €'), 'Lieferpreis von Hand 96 € in der Summe');
  await page.click('#fdlg [data-step="1"]');
  pruefe(await page.locator('#fdlg input[data-k="plz"]').count() === 1 && await page.locator('#fdlg input[data-k="ort"]').count() === 1 && await page.locator('#fdlg datalist').count() === 0, 'Kundenfelder wie NEO: PLZ und Ort getrennt, keine Kundenliste');
  for (const [k, v] of [['nachname', 'Muster'], ['plz', '76829'], ['ort', 'Landau']]) { await page.fill(`#fdlg input[data-k="${k}"]`, v); await page.dispatchEvent(`#fdlg input[data-k="${k}"]`, 'change'); }
  await page.fill('#fdlg input[data-k="strasse"]', 'Teststraße 1'); await page.dispatchEvent('#fdlg input[data-k="strasse"]', 'change');
  await page.click('#fdlg .mkfrage label:has-text("Nein")'); await page.waitForTimeout(100);
  await page.click('#fdlg .d-fuss [data-step="2"]');
  pruefe(!(await page.locator('#fdlg .papier').textContent()).includes('Mengenangaben des Kunden'), 'Satz zu Mengenangaben abgewählt');
  await page.click('#fdlg .steps [data-step="1"]'); await page.click('#fdlg .mkfrage label:has-text("Ja")'); await page.waitForTimeout(100);
  await page.click('#fdlg .d-fuss [data-step="2"]');
  pruefe((await page.locator('#fdlg .papier').textContent()).includes('Mengenangaben des Kunden'), 'Satz zu Mengenangaben angewählt');
  pruefe((await page.locator('#fdlg .papier').textContent()).includes('Sehr geehrte Familie Muster,'), 'Vorschau mit Anrede');
  pruefe((await page.locator('#fdlg .papier').textContent()).includes('33,61 €') && (await page.locator('#fdlg .papier').textContent()).includes('19,00 % MwSt.'), 'Angebot netto wie Vorlage: freier VK 33,61 € netto, Summe, MwSt., Endsumme');
  pruefe((await page.locator('#fdlg .papier').textContent()).includes('Lieferung nach Landau') && (await page.locator('#fdlg .papier').textContent()).includes('bis Bordsteinkante') && (await page.locator('#fdlg .papier').textContent()).includes('96,00 €'), 'Angebot mit Position Lieferung bis Bordsteinkante 96 €');
  pruefe((await page.locator('#fdlg .papier .blatt').nth(1).textContent()).includes('Fliesen'), 'Überschrift Fliesen über den Positionen');
  await page.click('#fdlg .steps [data-step="0"]'); await page.click('#fdlg .seg2 label:has-text("Abholung")'); await page.waitForTimeout(100); await page.click('#fdlg .steps [data-step="2"]');
  const pap = await page.locator('#fdlg .papier').textContent();
  pruefe(pap.includes('Abholung in Bornheim von:') && pap.includes('Gesamtgewicht der Ware ca. 1.880 kg') && pap.includes('Eventualposition (nicht im Angebot enthalten)') && pap.includes('E.P.'), 'Abholung: Überschrift, Gesamtgewicht, Lieferung als Eventualposition');
  pruefe(pap.includes('(vier Wochen)') && pap.includes('einsehbar unter www.marmor-walz.de/agb.'), 'Gültigkeit vier Wochen und AGB-Hinweis');
  pruefe(pap.includes('Serie/Art:') && /Ihre ausgewählten? Fliesen?/.test(pap) && pap.includes('Pos. 1'), 'Offizieller Name und Bilderblatt mit Pos.-Nr.');
  await page.click('#fdlg .steps [data-step="1"]'); await page.click('#fdlg label:has-text("Unsere Nr. + Farbe")'); await page.waitForTimeout(100); await page.click('#fdlg .steps [data-step="2"]');
  const papNr = await page.locator('#fdlg .papier').textContent();
  pruefe(!papNr.includes('Serie/Art:') && papNr.includes('Farbe: '), 'Bezeichnung nur Nummer + Farbe, ohne Hersteller und Serie');
  await page.click('#fdlg .steps [data-step="1"]'); await page.click('#fdlg #o-bb'); await page.click('#fdlg label:has-text("Offizieller Name")'); await page.waitForTimeout(100); await page.click('#fdlg .steps [data-step="2"]');
  pruefe(!/Ihre ausgewählten? Fliesen?/.test(await page.locator('#fdlg .papier').textContent()), 'Bilderblatt abwählbar');
  await page.click('#fdlg .steps [data-step="1"]'); await page.click('#fdlg #o-bb'); await page.waitForTimeout(100); await page.click('#fdlg .steps [data-step="2"]');
  await page.click('#pdf');
  const link = await page.waitForSelector('#pdfmsg a[download]');
  const dl = await Promise.all([page.waitForEvent('download'), link.click()]);
  const datei = await dl[0].path();
  const groesse = require('node:fs').statSync(datei).size;
  pruefe(groesse > 2000, 'PDF erstellt (' + groesse + ' Bytes)');
  if (process.env.PDF_ZIEL) require('node:fs').copyFileSync(datei, process.env.PDF_ZIEL);
  await page.click('#fdlg .steps [data-step="1"]'); await page.click('#fdlg label:has-text("Unternehmen")'); await page.waitForTimeout(150);
  await page.fill('#fdlg input[data-k="firmenname"]', 'Muster Bau GmbH'); await page.dispatchEvent('#fdlg input[data-k="firmenname"]', 'change');
  await page.click('#fdlg .d-fuss [data-step="2"]');
  const fa = await page.locator('#fdlg .papier').textContent();
  pruefe(fa.includes('Muster Bau GmbH') && fa.includes('D-76829 Landau') && fa.includes('Sehr geehrte Damen und Herren,'), 'Unternehmen: Firmenname in der Anschrift, PLZ/Ort, allgemeine Anrede');
  const gesp = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('fliesen-katalog'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('korb'); g.onsuccess = () => r(g.result); }; }));
  pruefe(gesp && !JSON.stringify(gesp).includes('Muster') && !JSON.stringify(gesp).includes('Landau') && !JSON.stringify(gesp).includes('Teststraße'), 'Kundendaten nicht auf dem Gerät gespeichert');
  pruefe(!(await page.evaluate(() => new Promise(r => { const q = indexedDB.open('fliesen-katalog'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('kunden'); g.onsuccess = () => r(g.result); }; }))), 'keine Kundenliste gespeichert');
  await page.keyboard.press('Escape');
  await page.reload(); await page.waitForSelector('.kachel');
  pruefe(await page.locator('#fr-n').textContent() === '2', 'Warenkorb bleibt nach Neuladen erhalten');
  // Stückartikel: Sockel je Stück
  await page.click('.seg button[data-art="Fliese"]'); await page.fill('#nr', 'w1'); await page.click('#nrf button');
  pruefe((await page.locator('#dlg tr.gr').last().textContent()).includes('Zubehör') && (await page.locator('#dlg').textContent()).includes('je Stk'), 'Sockel als Zubehör mit Preis je Stück');
  await page.fill('#dlg .mq[data-i="2"]', '2,4'); await page.click('#dlg .inkorb[data-i="2"]');
  pruefe((await page.textContent('#dlg .inkorb[data-i="2"]')).includes('3 Stk'), '2,4 Stück auf 3 Stück aufgerundet');
  await page.click('#d-fr');
  const zeile = await page.locator('#fdlg .fpos tbody tr').last().textContent();
  pruefe(zeile.includes('Sockel') && zeile.includes('Stk') && zeile.includes('35,70 €'), 'Warenkorb: 3 Stk × 11,90 € = 35,70 €');
  await page.click('#fdlg [data-step="2"]');
  pruefe((await page.locator('#fdlg .papier').textContent()).includes('Stk'), 'Angebot zeigt Einheit Stk');
  await page.keyboard.press('Escape');
}
// QR-Link und Etikett
{
  const t0 = katalog.fliesen[0];
  await page.goto('about:blank'); await page.goto(url + '#artikel=' + t0.id);
  await page.waitForSelector('#dlg[open]');
  pruefe((await page.textContent('#dlg h2')).includes(t0.n) && !page.url().includes('#artikel'), 'QR-Link öffnet die Fliese direkt');
  const pdfGroesse = async () => { const h = await page.getAttribute('#d-qrmsg a[download]', 'href'); return page.evaluate(async h => (await (await fetch(h)).arrayBuffer()).byteLength, h); };
  if (t0.nr.length) {
    await page.click('#d-qr');
    if (new Set(t0.fm.filter(x => !x.e).map(x => x.st + '|' + x.ob)).size > 1) {
      await page.waitForSelector('#d-qrmsg [data-ausf]');
      pruefe(true, 'QR-Etikett fragt nach der Ausführung (Stärke + Oberfläche)');
      await page.click('#d-qrmsg [data-ausf]');
    }
    await page.waitForSelector('#d-qrmsg a[download]');
    const g1 = await pdfGroesse();
    pruefe(g1 > 1500 && (await page.textContent('#d-qrmsg')).includes('Nummer ' + t0.nr[0].nr), 'QR-Etikett DYMO als PDF mit Nummer (' + g1 + ' Byte)');
    await page.click('#d-kb'); if (await page.locator('#d-qrmsg [data-ausf]').count()) await page.click('#d-qrmsg [data-ausf]'); await page.waitForFunction(() => document.querySelector('#d-qrmsg')?.textContent.includes('Kundenblatt'));
    const g2 = await pdfGroesse();
    pruefe(g2 > 3000, 'Kundenblatt als PDF (' + g2 + ' Byte)');
  }
  await page.keyboard.press('Escape');
  const ohne = katalog.fliesen.find(f => !f.nr.length);
  if (ohne) {
    await page.goto('about:blank'); await page.goto(url + '#artikel=' + ohne.id); await page.waitForSelector('#dlg[open]');
    await page.click('#d-qr'); await page.waitForTimeout(300);
    pruefe((await page.textContent('#d-qrmsg')).includes('anmelden'), 'Fliese ohne Nummer: neue Nummer nur nach Anmeldung');
    await page.keyboard.press('Escape');
  }
  // Kunde ohne Katalog und ohne Anmeldung
  const k = await browser.newPage();
  k.on('pageerror', e => fehler.push(e.message));
  await k.goto(url + '#artikel=' + t0.id);
  await k.waitForSelector('.kundenseite');
  pruefe((await k.textContent('.kundenseite')).includes('Berater') && !(await k.isVisible('.leiste-nav')), 'Kunde sieht Logo und Hinweis auf die Berater');
  await k.close();
}
if (process.env.BILD) await page.screenshot({ path: process.env.BILD });
pruefe(fehler.length === 0, 'keine Skriptfehler ' + (fehler.join(' | ') || ''));
{ // Farbkarte: Klick aufs Bild/Namen öffnet die Fliese
  await page.evaluate(() => document.querySelector('#fdlg')?.open && document.querySelector('#fdlg').close());
  const t = katalog.fliesen[0];
  await page.goto(url); await page.waitForSelector('.kachel[data-h]');
  await page.click(`.kachel[data-h="${t.h}"]`); await page.waitForTimeout(200);
  const sk = page.locator(`[data-s="${t.s}"]`).first(); if (await sk.count()) { await sk.click(); await page.waitForTimeout(200); }
  if (await page.locator('.fk2-kopf[data-id]').count()) { await page.locator('.fk2-kopf[data-id]').first().click(); await page.waitForTimeout(200); pruefe(await page.locator('#dlg[open]').count() === 1, 'Farbkarte: Klick aufs Bild öffnet die Fliese'); }
  else pruefe(false, 'Farbkarte gefunden');
}
{ // EK im Warenkorb ausblenden
  await page.goto(url); await page.waitForSelector('.kachel[data-h]');
  await page.click('#fr-auf'); await page.waitForTimeout(200);
  if (await page.locator('#fdlg .fpos').count()) {
    await page.click('#fdlg .ek-t2'); await page.waitForTimeout(100);
    pruefe(!(await page.locator('#fdlg th.ekc').first().isVisible()) && !(await page.locator('#fdlg .fsum .ek').first().isVisible()) && await page.locator('#o-fa').isVisible() && (await page.textContent('#ek-t')) === 'EK ausgeblendet', 'EK im Warenkorb ausblendbar (Spalten + Fracht-EK, Fracht ins Angebot bleibt)');
    await page.click('#fdlg .ek-t2');
  } else pruefe(false, 'Warenkorb für EK-Test gefüllt');
}
await browser.close(); server.close();
console.log(`${ok} ok, ${nok} Fehler`);
process.exit(nok ? 1 : 0);
