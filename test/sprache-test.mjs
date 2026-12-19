// Spracheingabe: Erkennung von Kunde, Menge, Fliese, Format und Lieferart (ohne Browser).
// Aufruf: node test/sprache-test.mjs
import { verstehen, vorbereiten } from '../js/sprache.js';
import { testkatalog } from './testkatalog.mjs';
const T = testkatalog().fliesen;
let ok = 0, nok = 0;
const pruefe = (bed, text) => { bed ? ok++ : nok++; console.log((bed ? '  ok   ' : '  FEHLER ') + text); };
let r = verstehen('Erstelle mir ein Angebot für den Kunden Alex Walz, Am Altenberg 11 in 76857 Gossersweiler-Stein für die Fliesen 40 qm Probe Stein Grau im Format 60x120 cm als Abholung.', T);
pruefe(r.kunde.vorname === 'Alex' && r.kunde.nachname === 'Walz' && r.kunde.strasse === 'Am Altenberg 11' && r.kunde.plz === '76857' && r.kunde.ort === 'Gossersweiler-Stein', 'Kunde mit Straße, PLZ, Ort');
pruefe(r.fragen.some(f => f.feld === 'anrede'), 'fehlende Anrede wird nachgefragt');
pruefe(r.lief === 'abholung', 'Abholung erkannt');
pruefe(r.pos.length === 1 && r.pos[0].menge === 40 && r.pos[0].id === 'testwerk-probe-stein-grau' && T.find(t => t.id === r.pos[0].id).fm[r.pos[0].i].f === '60×120', 'Fliese und Format erkannt');
r = verstehen('Angebot für Frau Eva Klein, Lindenweg 7, 76887 Bad Bergzabern, zweiundvierzig Quadratmeter Grau, Lieferung', T);
pruefe(r.kunde.anrede === 'Frau' && r.kunde.ort === 'Bad Bergzabern' && r.lief === 'lieferung', 'Anrede, Ort aus zwei Wörtern, Lieferung');
pruefe(r.pos[0].menge === 42 && r.pos[0].fragen.some(f => f.feld === 'ausfuehrung'), 'Zahlwort, Format wird nachgefragt');
r = verstehen('Angebot für Firma Bau GmbH, Industriestraße 3, 76726 Germersheim, 30 qm Nummer W1 60 mal 60 und 10 qm Eiche', T);
pruefe(r.kunde.art === 'firma' && r.kunde.firmenname === 'Bau GmbH', 'Firma erkannt');
pruefe(r.pos.length === 2 && r.pos[0].id === 'testwerk-probe-stein-grau' && r.pos[0].i === 0 && r.pos[1].id === 'musterhaus-holz-test-eiche', 'Ausstellungsnummer und zweite Position');
pruefe(r.fragen.some(f => f.feld === 'lief'), 'fehlende Lieferart wird nachgefragt');
pruefe(vorbereiten('achtzehn komma fünf qm') === '18,5 m²', 'Komma-Zahl');
console.log(`${ok} ok, ${nok} Fehler`); process.exit(nok ? 1 : 0);
