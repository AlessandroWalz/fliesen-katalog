// Angebot per Sprache: erkennt in einem gesprochenen oder getippten Satz Kunde, Fliesen, Mengen, Formate
// und Abholung/Lieferung. Reine Regeln, keine KI, nichts verlässt das Gerät.
// verstehen(text, fliesen) → { kunde, pos: [...], lief, fragen: [...] }
// Jede Position: { menge, einheit, text, kandidaten: [id…], id, i, fragen }; offene Punkte stehen in fragen.

const ZAHLWORT = { null: 0, ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
  dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50,
  sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100, einhundert: 100, zweihundert: 200, dreihundert: 300, halb: 0.5, eineinhalb: 1.5, anderthalb: 1.5 };
const EINER = { ein: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
const ZEHNER = { zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };

// „zweiundvierzig“ → 42, „vierzig“ → 40, „zwölf“ → 12
function zahlwort(w) {
  w = w.toLowerCase();
  if (w in ZAHLWORT) return ZAHLWORT[w];
  const m = w.match(/^(\w+?)und(\w+)$/);
  if (m && m[1] in EINER && m[2] in ZEHNER) return EINER[m[1]] + ZEHNER[m[2]];
  const h = w.match(/^(\w+?)hundert(\w*)$/);
  if (h && (h[1] in EINER || h[1] === '') && (!h[2] || zahlwort(h[2]) != null)) return (EINER[h[1]] || 1) * 100 + (h[2] ? zahlwort(h[2]) : 0);
  return null;
}

// Diktat-Text vereinheitlichen: Zahlwörter → Ziffern, „Komma“, „mal“, Einheiten
export function vorbereiten(text) {
  let s = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
  s = s.replace(/[A-Za-zÄÖÜäöüß]+/g, w => { const z = zahlwort(w); return z != null && !/^(ein|eine|einen)$/i.test(w) ? String(z) : w; });
  s = s.replace(/(\d)(?:\s*komma\s*|,)(\d)/gi, '$1,$2');
  s = s.replace(/(\d)\s*(?:x|×|\*|mal)\s*(\d)/gi, '$1×$2');
  s = s.replace(/(\d)\s*(?:qm|quadratmeter|m²|m2|quadrat)(?=[\s,.;]|$)/gi, '$1 m²');
  s = s.replace(/(\d)\s*(?:stück|stk\.?)(?=[\s,.;]|$)/gi, '$1 Stk');
  s = s.replace(/(\d)\s*(?:laufmeter|laufende meter|lfm|lfdm)(?=[\s,.;]|$)/gi, '$1 lfm');
  s = s.replace(/(\d)\s*(?:zentimeter|cm)(?=[\s,.;]|$)/gi, '$1 cm');
  s = s.replace(/(\d)\s*(?:millimeter|mm)(?=[\s,.;]|$)/gi, '$1 mm');
  return s.replace(/\s+/g, ' ').trim();
}

// Vergleichsform: klein, ohne Akzente/Umlaute-Varianten, nur Buchstaben/Ziffern
const glatt = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ß/g, 'ss').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/[^a-z0-9]+/g, ' ').trim();
const woerter = s => glatt(s).split(' ').filter(w => w.length > 1);
// Klang statt Schreibweise: Mocca = Moka, Grigio = Grichio, Crema = Krema, doppelte Buchstaben einfach
const laut = w => w.replace(/c([aou])/g, 'k$1').replace(/cc|ck|ch(?=[aou])/g, 'k').replace(/qu/g, 'kw').replace(/th/g, 't').replace(/y/g, 'i').replace(/v/g, 'w').replace(/z/g, 's').replace(/(.)\1+/g, '$1');
const FUELL = new Set(['die', 'der', 'das', 'den', 'dem', 'fliese', 'fliesen', 'platte', 'platten', 'terrassenplatte', 'terrassenplatten', 'im', 'in', 'format', 'von', 'mit', 'und',
  'fur', 'als', 'cm', 'mm', 'stk', 'lfm', 'm2', 'serie', 'farbe', 'bitte', 'noch', 'dazu', 'ausserdem', 'sowie', 'je', 'zum', 'zur', 'oberflache', 'starke', 'dick', 'stuck']);

function abstand(a, b) {   // Levenshtein, für Hörfehler im Diktat („Mocca“ ↔ „Moka“)
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const aehnlich = (a, b) => a === b || laut(a) === laut(b) || (a.length >= 4 && b.length >= 4 && abstand(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1));

// Oberflächen, wie man sie sagt → wie sie im Katalog stehen (Teilwort genügt)
const OBERFL = [['soft', /\bsoft\b/i], ['lappato', /\blapp?at/i], ['lucidato', /\b(lucidat|poliert|hochglanz|glanz)/i], ['matt', /\bmatt\b/i],
  ['natur', /\bnatur/i], ['grip', /\b(grip|rutschfest|r11|r 11)\b/i], ['strukturiert', /\bstruktur/i], ['reeded', /\b(reeded|gerillt|rillen)/i], ['bocciardato', /\bbocciard/i], ['honed', /\bhoned\b/i]];

const formatKey = f => String(f || '').replace(/,/g, '.').split(/[×x]/).map(z => Math.round(parseFloat(z))).filter(Boolean).sort((a, b) => a - b).join('×');
const formatName = f => String(f || '').replace(/\s/g, '');

// Kunde: „für (den Kunden|Herrn|Frau|Familie|Firma) Vorname Nachname, Straße 11 in 76857 Ort“
function kundeLesen(s) {
  const k = {}, fragen = [];
  const plz = s.match(/\b(\d{5})\b/);
  if (!plz) return { k, fragen, ende: 0 };
  // Ort: nach der PLZ bis zum nächsten Satzteil
  const nach = s.slice(plz.index + 5);
  const ortM = nach.match(/^[\s,]*([A-ZÄÖÜa-zäöüß][\wäöüß.\-]*(?:[ -](?!(?:für|fuer|mit|und|als|zur|zum|bitte|folgende|an|\d)\b|(?:die|der|das)\s+(?:fliese|platte|terrasse))[A-ZÄÖÜa-zäöüß][\wäöüß.\-]*)*)/);
  k.plz = plz[1];
  k.ort = ortM ? ortM[1].replace(/[.,]$/, '').trim() : '';
  const vor = s.slice(0, plz.index).replace(/[\s,]*\bin\s*$/i, '').replace(/[\s,]+$/, '');
  // Straße + Hausnummer direkt vor der PLZ
  const st = vor.match(/(?:^|,\s*|\s)((?:[A-ZÄÖÜ][\wäöüß.\-]*\s+)*?(?:(?:am|an der|auf der|im|in der|zum|zur|alte|neue)\s+)?[A-ZÄÖÜa-zäöüß][\wäöüß.\-]*(?:straße|str\.|weg|gasse|platz|allee|ring|berg|hof|damm|pfad|steig|ufer|tal|feld|garten|markt|graben|weiher|höhe)?\.?)\s+(\d+\s?[a-zA-Z]?(?:\s?[-–]\s?\d+)?)$/);
  let namensteil = vor;
  if (st) { k.strasse = (st[1] + ' ' + st[2].replace(/\s/g, '')).trim(); namensteil = vor.slice(0, vor.length - st[0].length); }
  // Name: nach „Kunde/Kundin/Herrn/Frau/Familie/Firma“, sonst nach „für“
  const nm = namensteil.match(/\b(?:für\s+)?(?:(?:den|die|das)\s+)?(kunden|kunde|kundin|herrn?|frau|familie|firma|unternehmen)\s+(.+)$/i) || namensteil.match(/\bfür\s+(?:(?:den|die)\s+)?()(.+)$/i);
  if (nm) {
    let wer = nm[1].toLowerCase(), name = nm[2].replace(/[,.\s]+$/, '').trim();
    // „Kunden Herrn Alex Walz“
    const an = name.match(/^(herrn?|frau|familie|firma)\s+(.+)$/i); if (an) { wer = an[1].toLowerCase(); name = an[2]; }
    if (/^(firma|unternehmen)$/.test(wer) || /\b(gmbh|ag|kg|ug|e\.?k\.?|ohg|gbr|mbh)\b/i.test(name)) { k.art = 'firma'; k.firmenname = name; k.anrede = ''; }
    else {
      k.art = 'privat';
      const t = name.split(/\s+/);
      k.nachname = t.pop(); k.vorname = t.join(' ');
      k.anrede = /^herrn?$/.test(wer) ? 'Herr' : wer === 'frau' || wer === 'kundin' ? 'Frau' : wer === 'familie' ? 'Familie' : '';
      if (!k.anrede) fragen.push({ feld: 'anrede', text: `Anrede für ${name}?`, optionen: ['Herr', 'Frau', 'Familie'] });
    }
  } else fragen.push({ feld: 'name', text: 'Für welchen Kunden ist das Angebot?', frei: true });
  if (!k.strasse) fragen.push({ feld: 'strasse', text: 'Straße und Hausnummer?', frei: true });
  return { k, fragen, ende: plz.index + 5 + (ortM ? ortM[0].length : 0) };
}

// Wörter, die in irgendeiner Fliese vorkommen (für die Erkennung nur relevante Wörter werten)
function index(fliesen) {
  if (index.cache?.f === fliesen) return index.cache;
  const tiles = fliesen.map(t => ({ t, n: woerter(t.n), s: woerter(t.s), h: woerter(t.h), nr: (t.nr || []).map(x => glatt(x.nr).replace(/ /g, '')) }));
  return (index.cache = { f: fliesen, tiles });
}

// Fliese zu einem Satzteil suchen. Gewicht: Farbname > Serie > Hersteller; Ausstellungsnummer zählt voll.
function fliesenSuchen(teil, fliesen, einheit) {
  const { tiles } = index(fliesen);
  const w = woerter(teil).filter(x => !FUELL.has(x) && !/^\d+$/.test(x));
  const nrW = (teil.match(/\b(?:nummer|nr\.?)\s*([a-z]?\s?\d{1,4}\s?[a-z]?)\b/i) || teil.match(/\b([WS]\s?\d{1,3})\b/))?.[1];
  const nrG = nrW ? glatt(nrW).replace(/ /g, '') : null;
  const treffer = [];
  for (const x of tiles) {
    let p = 0, nTreff = 0;
    if (nrG && x.nr.includes(nrG)) p += 100;
    for (const a of w) {
      if (x.n.some(b => aehnlich(a, b))) { p += 10; nTreff++; }
      else if (x.s.some(b => aehnlich(a, b))) p += 6;
      else if (x.h.some(b => aehnlich(a, b))) p += 3;
    }
    // ganzer Farbname getroffen ist besser als nur ein Teil davon
    if (x.n.length && nTreff >= x.n.length) p += 4;
    const passt = x.t.fm.some(f => einheit === 'Stk' ? f.e === 'Stk' : einheit === 'lfm' ? f.e === 'lfm' : !f.e);
    if (passt && (p >= 10 || (nrG && p >= 100))) treffer.push({ t: x.t, p });
  }
  treffer.sort((a, b) => b.p - a.p);
  const best = treffer[0]?.p || 0;
  // klarer Sieger (ganzer Name / Nummer) → nur er; sonst alle knapp dahinter zur Auswahl
  const genau = treffer.filter(x => x.p === best);
  if (genau.length === 1 && (treffer[1]?.p ?? 0) <= best - 8) return genau.map(x => x.t);
  return treffer.filter(x => x.p >= best - 4).map(x => x.t);
}

// Format, Stärke, Oberfläche aus dem Satzteil auf die Formate einer Fliese anwenden
function formatWaehlen(t, teil) {
  let fm = t.fm.map((f, i) => ({ f, i }));
  const fragen = [];
  const fmt = teil.match(/(\d+(?:,\d+)?)\s*(?:cm\s*)?×\s*(\d+(?:,\d+)?)/);
  const einheitStk = /\b(stk|stück)\b/i.test(teil), einheitLfm = /\blfm\b/i.test(teil);
  // m²-Mengen nur auf Flächen, Stück auf Stückartikel
  fm = fm.filter(x => einheitStk ? x.f.e === 'Stk' : einheitLfm ? x.f.e === 'lfm' : !x.f.e);
  if (fmt) {
    const key = formatKey(fmt[1] + '×' + fmt[2]);
    const g = fm.filter(x => formatKey(x.f.f) === key);
    if (g.length) fm = g;
    else fragen.push({ feld: 'format', text: `${t.n} gibt es nicht in ${fmt[1]}×${fmt[2]}. Welches Format?`, optionen: [...new Set(fm.map(x => formatName(x.f.f)))] });
  }
  const st = teil.match(/\b(\d+(?:,\d+)?)\s*mm\b/) || (/\b2\s*cm\b|\bzwei zentimeter\b|\b20\s*mm\b/i.test(teil) ? [0, '20'] : null);
  if (st) { const g = fm.filter(x => Number(x.f.st) === parseFloat(String(st[1]).replace(',', '.'))); if (g.length) fm = g; }
  for (const [name, re] of OBERFL) if (re.test(teil)) { const g = fm.filter(x => String(x.f.ob).toLowerCase().includes(name)); if (g.length) { fm = g; break; } }
  if (fm.length > 1 && !fragen.length) {
    const forms = new Set(fm.map(x => formatName(x.f.f)));
    const lbl = x => [forms.size > 1 ? formatName(x.f.f) : '', x.f.ob, x.f.st ? x.f.st + ' mm' : '', x.f.r].filter(Boolean).join(' · ');
    fragen.push({ feld: 'ausfuehrung', text: forms.size > 1 ? `Welches Format bei ${t.s} ${t.n}?` : `${t.s} ${t.n} ${formatName(fm[0].f.f)}: welche Ausführung?`, optionen: fm.map(x => ({ label: lbl(x), i: x.i })) });
  }
  return { i: fm.length === 1 ? fm[0].i : null, fragen, moeglich: fm.map(x => x.i) };
}

export function verstehen(text, fliesen) {
  const s = vorbereiten(text);
  const erg = { text: s, kunde: {}, pos: [], lief: null, fragen: [] };
  // Abholung / Lieferung
  if (/\babhol|selbstabhol|holt (er|sie|es) ab|holen (sie|wir) ab/i.test(s)) erg.lief = 'abholung';
  else if (/\b(lieferung|liefern|geliefert|anlieferung|bordstein|frei haus)/i.test(s)) erg.lief = 'lieferung';
  else erg.fragen.push({ feld: 'lief', text: 'Abholung oder Lieferung?', optionen: ['Abholung', 'Lieferung bis Bordsteinkante'] });
  // Kunde
  const kd = kundeLesen(s);
  erg.kunde = kd.k; erg.fragen.push(...kd.fragen);
  // Positionen: jede Mengenangabe beginnt eine Position, der Text bis zur nächsten Menge gehört dazu
  const rest = s.slice(kd.ende).replace(/[\s,]*\b(als |zur |zum |per )?(abhol\w*|selbstabhol\w*|liefer\w*|anliefer\w*|bordstein\w*)\b.*$/i, '');
  const re = /(\d+(?:,\d+)?)\s*(m²|Stk|lfm)/g; let m; const mengen = [];
  while ((m = re.exec(rest))) mengen.push({ at: m.index, menge: parseFloat(m[1].replace(',', '.')), einheit: m[2], laenge: m[0].length });
  mengen.forEach((q, n) => {
    const bis = n + 1 < mengen.length ? mengen[n + 1].at : rest.length;
    let teil = rest.slice(q.at + q.laenge, bis).replace(/^[\s,]*(?:von der|von den|vom|von|der|die|das)?\s*/i, '').replace(/[\s,]*(?:und|sowie|außerdem|plus)?[\s,]*$/i, '');
    teil = (q.einheit === 'm²' ? '' : q.einheit + ' ') + teil;
    const p = { menge: q.menge, einheit: q.einheit, text: teil.trim(), kandidaten: [], id: null, i: null, fragen: [] };
    let kand = fliesenSuchen(teil, fliesen, q.einheit);
    // mehrere Fliesen: die behalten, bei denen Format/Stärke/Oberfläche passen
    if (kand.length > 1) { const g = kand.filter(t => { const f = formatWaehlen(t, teil); return f.moeglich.length && !f.fragen.some(x => x.feld === 'format'); }); if (g.length) kand = g; }
    p.kandidaten = kand.map(t => t.id);
    if (!kand.length) p.fragen.push({ feld: 'fliese', text: `Fliese zu „${teil.trim()}“ nicht gefunden. Bitte suchen.`, frei: true });
    else if (kand.length > 1) p.fragen.push({ feld: 'fliese', text: `Welche Fliese ist „${teil.trim()}“?`, optionen: kand.slice(0, 8).map(t => ({ label: `${t.h} ${t.s} ${t.n}`, id: t.id })) });
    else { p.id = kand[0].id; const f = formatWaehlen(kand[0], teil); p.i = f.i; p.fragen.push(...f.fragen); }
    erg.pos.push(p);
  });
  if (!mengen.length) erg.fragen.push({ feld: 'pos', text: 'Keine Menge erkannt. Sag z. B. „40 qm Basaltina Moka 100×100“.', frei: true });
  return erg;
}

// Nach einer Antwort die Position fertig machen (Fliese gewählt → Format prüfen)
export function fliesePosition(p, t) {
  p.id = t.id; p.kandidaten = [t.id];
  const f = formatWaehlen(t, p.text);
  p.i = f.i; p.fragen = f.fragen;
  return p;
}
