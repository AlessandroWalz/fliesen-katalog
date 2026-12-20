// Verlegerechner: Rechenkern ohne Oberfläche (auch in Node testbar).
// Aufmaß-Räume haben dasselbe Format wie der Aufmaß-Rechner im Notizbuch (note.aufmass.raeume),
// damit ein Aufmaß von dort ohne Umbau übernommen werden kann. Dazu kommt je Raum r.k (Kalkulation:
// Fliesen, Untergrund, Zusatzarbeiten). Preise (VK/EK) stehen NICHT hier, sondern in verlegung.json
// im OneDrive-Ordner App (vertraulich). Fehlt ein Preis, rechnet die App mit 0 und markiert ihn.

// ---------- Formel-Zeilen wie im Notizbuch (übernommen aus AlessandroWa/notizbuch js/aufmass.js) ----------
// "(1,45+3,23+1,45)x1,20 - 0,80x2,05 Tür" → { wert, lfm (längste Seite je Summand), bem, fehler }
export function rechne(text) {
  const roh = String(text || '').trim();
  if (!roh) return { wert: 0, lfm: 0, bem: '', leer: true };
  let ende = roh.length;
  for (let i = 0; i < roh.length; i++) {
    const c = roh[i];
    if (/[a-zäöüß]/i.test(c) && !(/[x×]/i.test(c) && /^\s*[\d(,.]/.test(roh.slice(i + 1)) && /[\d)\s]/.test(roh[i - 1] || ''))) { ende = i; break; }
  }
  const formel = roh.slice(0, ende), bem = roh.slice(ende).trim();
  const t = formel.replace(/\s+/g, '').replace(/[x×*·]/gi, '*').replace(/[−–]/g, '-').replace(/:/g, '/');
  let i = 0;
  const zahl = () => {
    const m = /^\d+(?:[.,]\d*)?|^[.,]\d+/.exec(t.slice(i));
    if (!m) throw new Error('Zahl erwartet');
    i += m[0].length;
    return { w: parseFloat(m[0].replace(',', '.')) };
  };
  const faktor = () => {
    if (t[i] === '-') { i++; const f = faktor(); return { w: -f.w, f: f.f, s: f.s }; }
    if (t[i] === '+') { i++; return faktor(); }
    if (t[i] === '(') { i++; const s = summe(); if (t[i] !== ')') throw new Error(') fehlt'); i++; return { w: s.w, s: s.terme }; }
    return zahl();
  };
  const produkt = () => {
    const fs = [faktor()];
    let w = fs[0].w;
    while (t[i] === '*' || t[i] === '/') {
      const op = t[i++], f = faktor();
      if (op === '*') { w *= f.w; fs.push(f); } else { w /= f.w; }
    }
    return { w, fs };
  };
  const summe = () => {
    const terme = [produkt()];
    let w = terme[0].w;
    while (t[i] === '+' || t[i] === '-') {
      const op = t[i++], p = produkt();
      if (op === '-') { p.w = -p.w; p.neg = true; }
      w += p.w; terme.push(p);
    }
    return { w, terme };
  };
  try {
    if (!t) throw new Error('leer');
    const s = summe();
    if (i < t.length) throw new Error('unerwartet: ' + t[i]);
    if (!isFinite(s.w)) throw new Error('ungültig');
    const lfm = s.terme.reduce((a, p) => a + (p.neg ? -1 : 1) * Math.max(...p.fs.map(f => Math.abs(f.w))), 0);
    return { wert: rund(s.w), lfm: rund(lfm), bem };
  } catch { return { wert: 0, lfm: 0, bem, fehler: true }; }
}
export const rund = v => Math.round((v + Number.EPSILON) * 100) / 100;
const auf = (v, schritt = 1) => v > 0 ? Math.ceil(v / schritt - 1e-9) * schritt : 0;
export const zahl = (v, st = 2) => (Number(v) || 0).toLocaleString('de-DE', { minimumFractionDigits: st, maximumFractionDigits: st });

// ---------- Positionen und Raumarten wie im Notizbuch ----------
export const POS = {
  wand: { name: 'Geflieste Wandfläche', kurz: 'Wandfliesen', einheit: 'm²', marken: true },
  boden: { name: 'Geflieste Bodenfläche', kurz: 'Bodenfliesen', einheit: 'm²' },
  sockel: { name: 'Sockelleisten', kurz: 'Sockel', einheit: 'lfm' },
  dichtband: { name: 'Dichtband', kurz: 'Dichtband', einheit: 'lfm' },
  gehrung: { name: 'Gehrungskanten', kurz: 'Gehrungskanten', einheit: 'lfm' },
  schiene: { name: 'Edelstahlschienen', kurz: 'Edelstahlschienen', einheit: 'lfm' },
  podest: { name: 'Zwischenpodest', kurz: 'Zwischenpodest', einheit: 'm²', tipp: 'z. B. 2,40x1,30' },
  flur: { name: 'Flure', kurz: 'Flure', einheit: 'm²', tipp: 'z. B. (4,10x1,20)' },
  tritt: { name: 'Trittstufen', kurz: 'Trittstufen', einheit: 'lfm', tipp: 'Anzahl x Breite, z. B. 14x1,20' },
  setz: { name: 'Setzstufen', kurz: 'Setzstufen', einheit: 'lfm', tipp: 'Anzahl x Breite, z. B. 15x1,20' },
  treppensockel: { name: 'Treppensockel (gestuft)', kurz: 'Treppensockel', einheit: 'lfm', tipp: 'z. B. 2x4,30' },
  profil: { name: 'Stufen- / Kantenprofile', kurz: 'Profile', einheit: 'lfm', tipp: 'z. B. 14x1,20' },
};
export const STK = { dichtecken: 'Dichtecken', manschetten: 'Dichtmanschetten', bohrloecher: 'Bohrlöcher', stufen: 'Stufen' };
export const TYPEN = {
  bad: { name: 'Bad', pos: ['wand', 'boden', 'sockel', 'dichtband', 'gehrung', 'schiene'], stk: ['dichtecken', 'manschetten', 'bohrloecher'], voranstrich: true, abdichtung: true },
  wc: { name: 'Gäste-WC', pos: ['wand', 'boden', 'sockel', 'gehrung', 'schiene'], stk: ['bohrloecher'], voranstrich: true },
  raum: { name: 'Raum', pos: ['boden', 'sockel'], stk: [] },
  treppe: { name: 'Treppenlauf', pos: ['tritt', 'setz', 'treppensockel', 'podest', 'sockel', 'profil'], stk: ['stufen'] },
};
export const MARKEN = { dusche: 'Dusche · Abdichtung', wanne: 'Wanne · Abdichtung', ablage: 'Ablage' };

let zaehler = 0;
export const uid = () => Date.now().toString(36) + (zaehler++).toString(36) + Math.random().toString(36).slice(2, 6);
export function neuerRaum(name = 'Bad', typ = 'bad') {
  const z = {};
  for (const k of Object.keys(POS)) z[k] = [{ id: uid(), t: '' }];
  return { id: uid(), name, typ, zeilen: z, stk: { dichtecken: 0, manschetten: 0, bohrloecher: 0, stufen: 0 }, psch: true, sonstiges: '', fest: {}, k: neueKalk(typ) };
}
// Kalkulation je Raum. Fliese: { q: 'katalog', id, i } | { q: 'frei', name, f, vk } | { q: 'bauseits', f } | { q: '' }
export function neueKalk(typ = 'bad') {
  return { wand: { q: '' }, boden: { q: '' }, untergrund: 'saugend', entkopplung: false, text: '', extra: {}, silikon: null,
    dusche: typ === 'bad' ? '' : '' };
}
// Aufmaß-Raum aus dem Notizbuch (ohne k) vervollständigen
export function raumFertig(r) {
  const n = neuerRaum(r.name || 'Raum', TYPEN[r.typ] ? r.typ : 'bad');
  const z = { ...n.zeilen };
  for (const k of Object.keys(POS)) if (Array.isArray(r.zeilen?.[k]) && r.zeilen[k].length) z[k] = r.zeilen[k].map(x => ({ id: x.id || uid(), t: String(x.t || ''), ...(x.m ? { m: x.m } : {}) }));
  return { ...n, ...r, id: r.id || n.id, zeilen: z, stk: { ...n.stk, ...(r.stk || {}) }, fest: { ...(r.fest || {}) }, k: { ...neueKalk(r.typ), ...(r.k || {}), extra: { ...(r.k?.extra || {}) } } };
}

export function raumWerte(r) {
  const typ = TYPEN[r.typ] || TYPEN.bad;
  const summe = k => rund((r.zeilen?.[k] || []).reduce((a, z) => a + rechne(z.t).wert, 0));
  const w = {};
  for (const k of typ.pos) w[k] = summe(k);
  const wand = r.zeilen?.wand || [];
  if (typ.pos.includes('wand')) w.ablage = r.fest?.ablage ?? rund(wand.filter(z => z.m === 'ablage').reduce((a, z) => a + rechne(z.t).lfm, 0));
  if (r.typ === 'treppe') { w.boden = rund((w.podest || 0) + summe('flur')); w.flur = summe('flur'); }
  if (typ.voranstrich) { w.voranstrichAuto = rund((w.wand || 0) + (w.boden || 0)); w.voranstrich = r.fest?.voranstrich ?? w.voranstrichAuto; }
  if (typ.abdichtung) {
    const nass = rund(wand.filter(z => z.m === 'dusche' || z.m === 'wanne').reduce((a, z) => a + rechne(z.t).wert, 0));
    w.abdichtungAuto = rund(nass + (w.boden || 0));
    w.abdichtung = r.fest?.abdichtung ?? w.abdichtungAuto;
  }
  for (const k of typ.stk) w[k] = +r.stk?.[k] || 0;
  return w;
}

// ---------- Leistungsverzeichnis (Texte wie in den Angeboten von Marmor-Walz) ----------
// g: mat = Material, arb = Arbeitsleistung je Raum, son = Sonstiges, ep = Eventualposition
// lohn: Lohnanteil (für § 35a EStG), raum: als Zusatzarbeit je Raum wählbar, glob: als Zusatz für das ganze Angebot
export const KLASSEN = {
  klein: { name: 'bis 30 x 60 cm', kleber: 3.5 },
  mittel: { name: 'bis 60 x 60 cm', kleber: 4.5 },
  gross: { name: 'bis 60 x 120 cm', kleber: 5 },
  xl: { name: 'bis 100 x 150 cm', kleber: 5.5 },
  xxl: { name: 'über 100 x 150 cm', kleber: 6.5 },
};
const L = (key, g, name, text, e, lohn, more = {}) => ({ key, g, name, text, e, lohn, ...more });
export const LV = [
  // Material
  L('mat_grund_ge', 'mat', 'Tiefengrund ASO-Unigrund-GE', ['Schomburg ASO-Unigrund-GE', 'Tiefengrund für saugende Untergründe'], 'l', 0),
  L('mat_grund_s', 'mat', 'Haftgrund ASO-Unigrund-S', ['Schomburg ASO-Unigrund-S', 'Haftgrund für nicht saugende Untergründe (z. B. Altfliesen, Beton)'], 'kg', 0),
  L('mat_kleber', 'mat', 'Flexkleber MONOFLEX-XL', ['Schomburg MONOFLEX-XL', 'Flexkleber für Großformate, Sack 20 kg'], 'Sack', 0),
  L('mat_fuge', 'mat', 'Fugenmasse Blizz-Z Premium fein', ['Blizz-Z Fugenmasse Premium fein', 'Farbe nach Wahl'], 'kg', 0),
  L('mat_bahn', 'mat', 'Abdichtungsbahn', ['Schomburg Abdichtungsbahn', 'Verbundabdichtung für Nassbereiche'], 'm²', 0),
  L('mat_dichtband', 'mat', 'Dichtband ASO-Dichtband-2000', ['Schomburg ASO-Dichtband-2000', 'für Ecken, Fugen und Anschlüsse'], 'm', 0),
  L('mat_dichtteile', 'mat', 'Dichtecken / Dichtmanschetten', ['Schomburg Dichtecken / Dichtmanschetten'], 'Stk', 0),
  L('mat_aquafin', 'mat', 'Dichtschlämme AQUAFIN-2K/M-PLUS', ['Schomburg AQUAFIN-2K/M-PLUS', 'flexible Dichtschlämme, auch als Bahnkleber'], 'kg', 0),
  L('mat_ekb', 'mat', 'Entkopplungsmatte SANIFIN-EKB', ['Schomburg SANIFIN-EKB', 'Entkopplungsmatte'], 'm²', 0),
  L('mat_bauplatte', 'mat', 'Bauplatte Blizz-Z jet 20 mm', ['Blizz-Z jet Bauplatte 600 x 1300 mm, 20 mm', 'für Vorwände und Verkleidungen'], 'Stk', 0),
  L('mat_soloplan', 'mat', 'Ausgleichsmasse SOLOPLAN-30-PLUS', ['Schomburg SOLOPLAN-30-PLUS', 'Ausgleichsmasse, Sack 25 kg'], 'Sack', 0),
  L('mat_klein', 'mat', 'Verlegezubehör, Kleinteile', ['Verlegezubehör', 'Nivellierlaschen, Fliesenkreuze, Abdeckmaterial, Diamantwerkzeug und Kleinteile'], 'psch', 0),
  L('mat_kisten', 'mat', 'Holzkisten Großformate', ['Holzkisten für Großformate'], 'Stk', 0, { glob: true }),
  L('mat_fracht', 'mat', 'Bezugs- und Speditionskosten', ['Bezugs- und Speditionskosten', 'Fliesen lt. Hersteller bis Bornheim/Pfalz'], 'psch', 0, { glob: true }),
  // Arbeitsleistungen
  L('arb_grund', 'arb', 'Untergrund vorbehandeln (Tiefengrund)', ['Untergrund reinigen, absaugen und mit Tiefengrund vorbehandeln'], 'm²', 1),
  L('arb_grund_s', 'arb', 'Untergrund vorbehandeln (Haftgrund)', ['Untergrund reinigen, absaugen und mit Spezialgrundierung (Haftgrund) vorbehandeln'], 'm²', 1),
  L('arb_abdichtung', 'arb', 'Abdichtung Nassbereich', ['Abdichtung im Nassbereich herstellen', 'inkl. Dichtbänder, Dichtecken und Manschetten'], 'm²', 1),
  L('arb_entkopplung', 'arb', 'Entkopplungsmatte verlegen', ['Entkopplungsmatte zuschneiden, anpassen und vollflächig verkleben'], 'm²', 1),
  ...Object.entries(KLASSEN).flatMap(([k, v]) => [
    L('arb_wand_' + k, 'arb', `Wandfliesen ${v.name}`, ['Wandfliesen im Dünnbett verlegen und verfugen', `Format ${v.name}`], 'm²', 1),
    L('arb_boden_' + k, 'arb', `Bodenfliesen ${v.name}`, ['Bodenfliesen im Dünnbett verlegen und verfugen', `Format ${v.name}`], 'm²', 1),
    L('arb_badboden_' + k, 'arb', `Bodenfliesen Bad/WC ${v.name}`, ['Bodenfliesen im Bad verlegen und verfugen', `Format ${v.name}`], 'm²', 1),
  ]),
  L('arb_sockel', 'arb', 'Sockel aus Fliesen', ['Sockel aus Fliesen schneiden, Kanten schleifen,', 'verlegen und verfugen'], 'm', 1),
  L('arb_ablage', 'arb', 'Zulage Ablagen', ['Zulage für Ablagen und Vorsprünge', 'inkl. Höhenausgleich und Kantenausbildung'], 'm', 1),
  L('arb_gehrung', 'arb', 'Zulage Gehrungskanten', ['Zulage für Gehrungskanten', 'Fliesenkanten auf Gehrung schneiden und schleifen'], 'm', 1),
  L('arb_schiene', 'arb', 'Edelstahl-Abschlussprofil', ['Edelstahl-Abschlussprofil liefern und montieren'], 'm', 0.6),
  L('arb_bohr_psch', 'arb', 'Zulage Bohrlöcher (psch)', ['Zulage für Bohrlöcher in Fliesen', 'für Armaturen, Steckdosen und Anschlüsse'], 'psch', 1),
  L('arb_bohr', 'arb', 'Zulage Bohrlöcher (Stk)', ['Zulage für Bohrlöcher in Fliesen', 'für Armaturen, Steckdosen und Anschlüsse'], 'Stk', 1),
  L('arb_stufe', 'arb', 'Tritt- und Setzstufe', ['Tritt- und Setzstufe fliesen', 'inkl. Edelstahl-Kantenschutz'], 'Stg', 0.8),
  L('arb_treppensockel', 'arb', 'Treppensockel gestuft', ['Treppensockel gestuft schneiden und verlegen'], 'Stg', 1),
  // Zusatzarbeiten je Raum (Haken + Menge)
  L('zus_dusche', 'arb', 'Bodengleiche Dusche', ['Zulage bodengleiche Dusche', 'Gefälleestrich herstellen, Fliesen mit Schrägschnitt verlegen'], 'psch', 1, { raum: true, std: 1 }),
  L('zus_rinne', 'arb', 'Duschrinne Edelstahl', ['Duschrinne Edelstahl liefern und einbauen', 'inkl. Ablaufgehäuse und Anschlussmaterial'], 'Stk', 0.3, { raum: true, std: 1 }),
  L('zus_gefprofil', 'arb', 'Gefälleprofil Edelstahl', ['Gefälleprofil Edelstahl (Blizz-Z aquaPRO)', 'liefern und montieren'], 'Stk', 0.4, { raum: true, std: 2 }),
  L('zus_nische', 'arb', 'Wandnische', ['Zulage Wandnische fliesen', 'inkl. Gehrungskanten'], 'psch', 1, { raum: true, std: 1 }),
  L('zus_sitzbank', 'arb', 'Sitzbank mauern', ['Sitzbank mauern, abdichten und für Fliesen vorbereiten'], 'psch', 0.7, { raum: true, std: 1 }),
  L('zus_vorwand', 'arb', 'Vorwand / Verkleidung Bauplatten', ['Vorwand / Verkleidung aus Bauplatten herstellen', 'Bauplatten zuschneiden, verkleben und verschrauben (Platten siehe Material)'], 'm²', 1, { raum: true, std: 2 }),
  L('zus_kantenschutz', 'arb', 'Alu-Kantenschutz', ['Alu-Kantenschutz liefern und montieren'], 'm', 0.6, { raum: true, std: 2.5 }),
  L('zus_fensterbank', 'arb', 'Fensterbank / Laibung fliesen', ['Fensterbank bzw. Laibung fliesen', 'inkl. Kantenausbildung'], 'm', 1, { raum: true, std: 1.2 }),
  L('neb_abriss_wand', 'arb', 'Wandfliesen entfernen', ['Wandfliesen inkl. Kleber entfernen', 'Untergrund für die neue Verlegung vorbereiten'], 'm²', 1, { raum: true, auto: 'wand' }),
  L('neb_abriss_boden', 'arb', 'Bodenfliesen entfernen', ['Bodenfliesen inkl. Kleber entfernen', 'Untergrund für die neue Verlegung vorbereiten'], 'm²', 1, { raum: true, auto: 'boden' }),
  L('arb_treppe_grund', 'arb', 'Treppe grundreinigen + Haftgrund', ['Betontreppe grundreinigen und Haftgrund auftragen'], 'psch', 1, { raum: true, std: 1 }),
  L('arb_treppe_ausgleich', 'arb', 'Höhenausgleich Stufen', ['Höhenausgleich der Stufen mit Verbundestrich'], 'psch', 0.8, { raum: true, std: 1 }),
  L('zus_ausgleich', 'ep', 'Bodenausgleich (Eventualposition)', ['Bodenausgleich mit Ausgleichsmasse herstellen', 'Schichtdicke bis 3 mm, Material siehe Ausgleichsmasse'], 'm²', 1, { raum: true, auto: 'boden' }),
  // Sonstiges (ganzes Angebot)
  L('son_baustelle', 'son', 'Baustelle einrichten', ['Baustelle einrichten, Maschinen bereitstellen,', 'Boden abdecken, Schuttentsorgung'], 'psch', 1),
  L('son_anfahrt', 'son', 'An- und Abfahrt je Arbeitstag', ['An- und Abfahrtspauschale', 'je Arbeitstag, 2 Mitarbeiter'], 'Tag', 1, { glob: true, std: 3 }),
  L('son_entsorgung', 'son', 'Deponiegebühr', ['Deponiegebühr für Abbruchmaterial'], 'psch', 0, { glob: true, std: 1 }),
  L('son_silikon', 'son', 'Silikonfugen (lfm)', ['Dehn- und Anschlussfugen mit Silikon herstellen', 'Silikon passend zur Fugenfarbe'], 'm', 0.8),
  L('son_silikon_psch', 'son', 'Silikonfugen (psch)', ['Dehn- und Anschlussfugen mit Silikon herstellen', 'Silikon passend zur Fugenfarbe'], 'psch', 0.8),
  L('ep_stunden', 'ep', 'Lohnstunden Vor- und Nebenarbeiten', ['Lohnstunden für Vor- und Nebenarbeiten', 'nach tatsächlichem Aufwand'], 'Std.', 1, { glob: true, std: 1 }),
  L('ep_soloplan', 'ep', 'Ausgleichsmasse (Eventualposition)', ['Schomburg SOLOPLAN-30-PLUS', 'Ausgleichsmasse, Sack 25 kg'], 'Sack', 0),
];
export const LVK = Object.fromEntries(LV.map(x => [x.key, x]));

// Verbrauchswerte (Annahmen, in verlegung.json unter "verbrauch" änderbar)
export const VERBRAUCH = {
  grund_ge: 0.2,      // l je m² (Tiefengrund)
  grund_s: 0.15,      // kg je m² (Haftgrund)
  kleber_ekb: 2,      // zusätzliche kg/m² zum Verkleben der Entkopplungsmatte
  fuge_breite: 3, fuge_dichte: 1.6, fuge_min: 0.15, fuge_zuschlag: 1.3, fuge_schritt: 5,  // mm, kg/dm³, kg/m², Faktor, kg
  bahn: 1.1,          // m² Bahn je m² Abdichtung (Überlappung)
  aquafin_bahn: 1.5,  // kg je m² als Bahnkleber
  aquafin_fluessig: 3,// kg je m² bei zweilagiger Flüssigabdichtung
  ekb: 1.1,
  sockel_m2: 0.08,    // m² Fliese je lfm Sockel
  bauplatte_m2: 0.78, // m² je Platte 600 x 1300
  soloplan_kg: 1.5, soloplan_mm: 3, soloplan_sack: 25,
  klein_basis: 25, klein_m2: 1.5, klein_gross_m2: 2,  // Verlegezubehör: Grundbetrag + € je m² (+ € je m² Großformat)
  baustelle_klein: 25, baustelle_mittel: 80,         // m² Fliesen: bis 25 klein, bis 80 mittel, darüber groß
  silikon_psch_bis: 15,                              // unter 15 lfm pauschal
};

// Format "60×120" → Klasse
export function klasse(f) {
  const z = String(f || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  if (!z) return 'mittel';
  const a = +z[1], b = +z[2], gr = Math.max(a, b), fl = a * b;
  if (gr <= 60 && fl <= 1800) return 'klein';
  if (gr <= 60 && fl <= 3600) return 'mittel';
  if (gr <= 120 && fl <= 7200) return 'gross';
  if (gr <= 150 && fl <= 15000) return 'xl';
  return 'xxl';
}
// Fugenverbrauch kg/m² nach der üblichen Formel (A+B)/(A·B) · Fugenbreite · Fugentiefe · Dichte
export function fugeKgM2(f, st, v = VERBRAUCH) {
  const z = String(f || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i);
  const a = z ? +z[1] * 10 : 600, b = z ? +z[2] * 10 : 600, t = +st || 9;
  return Math.max(v.fuge_min, (a + b) / (a * b) * v.fuge_breite * t * v.fuge_dichte * v.fuge_zuschlag);
}

// Fliese eines Raums auflösen: { name, f, st, vk (netto je m²), ek, m2krt, quelle, katalog }
export function fliese(wahl, finde) {
  if (!wahl || !wahl.q) return null;
  if (wahl.q === 'katalog') {
    if (!wahl.id) return null;
    const t = finde?.(wahl.id), fm = t?.fm?.[wahl.i];
    if (!fm) return { q: 'fehlt', name: 'Fliese nicht mehr im Katalog', f: wahl.f || '', vk: 0, ek: 0, key: 'k|' + wahl.id + '|' + wahl.i };
    return { q: 'katalog', t, fm, name: `${t.h} ${t.s} ${t.n}`, f: fm.f, st: fm.st, ob: fm.ob, r: fm.r, vk: wahl.vk != null ? +wahl.vk : rund(fm.vk / 1.19), ek: fm.ek || 0, m2krt: fm.m2krt || 0, key: 'k|' + wahl.id + '|' + wahl.i, nr: t.nr?.[0]?.nr || '' };
  }
  if (wahl.q === 'frei') return { q: 'frei', name: wahl.name || 'Fliese', f: wahl.f || '', st: wahl.st || '', vk: +wahl.vk || 0, ek: +wahl.ek || 0, m2krt: 0, key: 'f|' + (wahl.name || '') + '|' + (wahl.f || '') };
  if (wahl.q === 'bauseits') return { q: 'bauseits', name: 'bauseits gestellt', f: wahl.f || '', vk: 0, ek: 0 };
  return null;
}
const aufKarton = (m2, krt) => krt ? rund(auf(m2 / krt) * krt) : rund(auf(m2, 0.01));

// ---------- Kalkulation ----------
// p: Projekt { raeume, verschnitt, abdichtung: 'bahn'|'fluessig', glob: {key: menge}, frei: [...], ov: {id: {menge, vk, aus}}, rabatt }
// preise: { key: { vk, ek, ph } }, finde: id → Fliese aus dem Katalog
// Liefert { pos: [...], summen, lohn, ek, fehlend }
export function berechne(p, preise = {}, finde = () => null, verbrauch = {}) {
  const V = { ...VERBRAUCH, ...verbrauch }, pos = [];
  const ver = 1 + (Number(p.verschnitt ?? 10) || 0) / 100;
  const pr = key => preise[key] || {};
  const add = (key, menge, { raum = null, text, e, vk, ek, lohn, info = '', g, id } = {}) => {
    const lv = LVK[key] || {};
    const pid = id || key + (raum ? '|' + raum.id : '');
    const o = p.ov?.[pid] || {};
    const m = o.menge != null ? +o.menge : rund(menge);
    if (!(m > 0) && o.menge == null) return;
    const vkx = o.vk != null ? +o.vk : vk ?? pr(key).vk ?? 0, ekx = ek ?? pr(key).ek ?? 0;
    pos.push({ id: pid, key, g: g || lv.g, raum: raum ? raum.id : null, raumName: raum ? raum.name : '', menge: m, e: e || lv.e, text: text || lv.text, name: lv.name || (text || [])[0],
      vk: rund(vkx), ek: rund(ekx), lohn: lohn ?? lv.lohn ?? 0, ph: !!pr(key).ph && o.vk == null && vk == null, fehlt: vk == null && o.vk == null && pr(key).vk == null && key !== 'fliese',
      aus: !!o.aus, info, mengeHand: o.menge != null, vkHand: o.vk != null, autoMenge: rund(menge) });
  };
  const tot = { grund_ge: 0, grund_s: 0, kleber: 0, fuge: 0, bahn: 0, aquafin: 0, dichtband: 0, dichtteile: 0, ekb: 0, bauplatte: 0, soloplan: 0, flaeche: 0, gross: 0, silikon: 0, abriss: 0 };
  const fl = new Map();  // Fliesen-Material je Fliese
  const fliesenAdd = (f, m2, raum, wo) => {
    if (!f || f.q === 'bauseits' || !(m2 > 0)) return;
    const k = f.key;
    if (!fl.has(k)) fl.set(k, { f, m2: 0, wo: new Set() });
    const x = fl.get(k); x.m2 += m2; x.wo.add(raum.name + (wo ? ' ' + wo : ''));
  };
  const silikonInfo = [];

  for (const r of p.raeume || []) {
    const w = raumWerte(r), k = r.k || neueKalk(r.typ), typ = TYPEN[r.typ] || TYPEN.bad;
    const fw = fliese(k.wand, finde), fb = fliese(k.boden, finde);
    const klW = k.wand?.kl || klasse(fw?.f), klB = k.boden?.kl || klasse(fb?.f);
    const wand = w.wand || 0, sockel = w.sockel || 0;
    // Treppe: Tritt- und Setzstufen als Fliesenfläche dazu (Annahme: Auftritt 32 cm, Steigung 18 cm)
    const stufenM2 = r.typ === 'treppe' ? (w.tritt || 0) * 0.32 + (w.setz || 0) * 0.18 : 0;
    const boden = w.boden || 0, bodenMat = boden + stufenM2;
    // Material
    if (typ.voranstrich || boden) {
      const vor = typ.voranstrich ? w.voranstrich : boden;
      if (k.untergrund === 'dicht') tot.grund_s += vor * V.grund_s; else if (k.untergrund !== 'ohne') tot.grund_ge += vor * V.grund_ge;
    }
    const klebM2 = (m2, kl) => m2 * (KLASSEN[kl]?.kleber || 4.5);
    tot.kleber += klebM2(wand, klW) + klebM2(bodenMat + sockel * V.sockel_m2, klB) + (k.entkopplung ? boden * V.kleber_ekb : 0);
    tot.fuge += wand * fugeKgM2(fw?.f, fw?.st, V) + (bodenMat + sockel * V.sockel_m2) * fugeKgM2(fb?.f, fb?.st, V);
    if (typ.abdichtung && w.abdichtung > 0) {
      if ((p.abdichtung || 'bahn') === 'bahn') { tot.bahn += w.abdichtung * V.bahn; tot.aquafin += w.abdichtung * V.aquafin_bahn; }
      else tot.aquafin += w.abdichtung * V.aquafin_fluessig;
    }
    tot.dichtband += w.dichtband || 0;
    tot.dichtteile += (w.dichtecken || 0) + (w.manschetten || 0);
    if (k.entkopplung) tot.ekb += boden * V.ekb;
    tot.flaeche += wand + bodenMat;
    if (['gross', 'xl', 'xxl'].includes(klW)) tot.gross += wand;
    if (['gross', 'xl', 'xxl'].includes(klB)) tot.gross += boden;
    fliesenAdd(fw, wand * ver, r, fb && fb.key === fw?.key ? '' : 'Wand');
    fliesenAdd(fb, (bodenMat + sockel * V.sockel_m2) * ver, r, fb && fb.key === fw?.key ? '' : 'Boden');
    // Arbeitsleistungen je Raum
    const opt = { raum: r };
    if (typ.voranstrich) add(k.untergrund === 'dicht' ? 'arb_grund_s' : 'arb_grund', k.untergrund === 'ohne' ? 0 : w.voranstrich, { ...opt, info: 'Wand + Boden' });
    else if (boden && k.untergrund !== 'ohne') add(k.untergrund === 'dicht' ? 'arb_grund_s' : 'arb_grund', boden, { ...opt, info: 'Bodenfläche' });
    if (typ.abdichtung) add('arb_abdichtung', w.abdichtung, { ...opt, info: r.fest?.abdichtung != null ? 'von Hand' : 'Dusche + Wanne + Boden' });
    if (k.entkopplung) add('arb_entkopplung', boden, opt);
    add('arb_wand_' + klW, wand, { ...opt, info: fw ? fw.name : 'Fliese noch offen' });
    add((r.typ === 'bad' || r.typ === 'wc' ? 'arb_badboden_' : 'arb_boden_') + klB, boden, { ...opt, info: fb ? fb.name : 'Fliese noch offen' });
    add('arb_sockel', sockel, opt);
    add('arb_ablage', w.ablage || 0, opt);
    add('arb_gehrung', w.gehrung || 0, opt);
    add('arb_schiene', w.schiene || 0, opt);
    if (w.bohrloecher) r.psch ? add('arb_bohr_psch', 1, { ...opt, info: w.bohrloecher + ' Bohrlöcher' }) : add('arb_bohr', w.bohrloecher, opt);
    if (r.typ === 'treppe') {
      const stufen = w.stufen || Math.round(Math.max(rechneAnzahl(r.zeilen?.tritt), rechneAnzahl(r.zeilen?.setz)));
      add('arb_stufe', stufen, { ...opt, info: 'Stufen' });
      if (w.treppensockel) add('arb_treppensockel', stufen, opt);
    }
    // Zusatzarbeiten (Haken)
    for (const [key, m] of Object.entries(k.extra || {})) {
      const lv = LVK[key]; if (!lv || m == null || m === false) continue;
      const menge = m === true ? (lv.auto ? w[lv.auto] || 0 : lv.std || 1) : +m;
      add(key, menge, opt);
      if (key === 'zus_vorwand') tot.bauplatte += menge * 1.1 / V.bauplatte_m2;
      if (key === 'zus_ausgleich') tot.soloplan += menge * V.soloplan_kg * V.soloplan_mm / V.soloplan_sack;
      if (key.startsWith('neb_abriss')) tot.abriss += menge;
    }
    // Silikon: eingetragen oder geschätzt (Bodenumfang + senkrechte Ecken)
    if (wand || boden) {
      const s = k.silikon != null && k.silikon !== '' ? +k.silikon : rund((boden ? 4 * Math.sqrt(boden) : 0) + (r.typ === 'bad' ? 6 : wand ? 2 : 0));
      tot.silikon += s; silikonInfo.push(`${r.name} ${zahl(s, 1)} m${k.silikon != null && k.silikon !== '' ? '' : ' geschätzt'}`);
    }
  }
  // Fliesen
  for (const { f, m2, wo } of fl.values()) {
    const menge = aufKarton(m2, f.m2krt);
    const text = f.q === 'katalog' ? fliesenText(f, p.bez) : [f.name, f.f ? `Format: ${String(f.f).replace(/×/g, 'x')} cm` : ''].filter(Boolean);
    add('fliese', menge, { id: 'fliese|' + f.key, g: 'mat', e: 'm²', text, vk: f.vk, ek: f.ek, lohn: 0, info: `${[...wo].join(', ')} · Verschnitt ${p.verschnitt ?? 10} %${f.m2krt ? ', auf volle Kartons' : ''}` });
  }
  if (p.rabatt > 0) {
    const fs = pos.filter(x => x.key === 'fliese' && !x.aus).reduce((a, x) => a + x.menge * x.vk, 0);
    if (fs > 0) add('rabatt', 1, { id: 'rabatt', g: 'mat', e: 'psch', text: [`abzüglich ${zahl(p.rabatt, p.rabatt % 1 ? 1 : 0)} % Sonderrabatt auf die Fliesen`], vk: -rund(fs * p.rabatt / 100), ek: 0, lohn: 0 });
  }
  add('mat_grund_ge', auf(tot.grund_ge, 5), { info: `${zahl(tot.grund_ge, 1)} l gerechnet, ${zahl(V.grund_ge)} l/m², auf 5 l` });
  add('mat_grund_s', auf(tot.grund_s, 5), { info: `${zahl(tot.grund_s, 1)} kg gerechnet, ${zahl(V.grund_s)} kg/m², Eimer 5 kg` });
  add('mat_kleber', auf(tot.kleber / 20), { info: `${zahl(tot.kleber, 0)} kg nach Format (3,5–6,5 kg/m²)` });
  add('mat_fuge', auf(tot.fuge, V.fuge_schritt), { info: `${zahl(tot.fuge, 1)} kg nach Format, Fuge ${V.fuge_breite} mm` });
  add('mat_bahn', auf(tot.bahn), { info: 'Abdichtung + 10 % Überlappung' });
  add('mat_dichtband', auf(tot.dichtband), {});
  add('mat_dichtteile', tot.dichtteile, {});
  add('mat_aquafin', auf(tot.aquafin), { info: (p.abdichtung || 'bahn') === 'bahn' ? `${zahl(V.aquafin_bahn, 1)} kg/m² als Bahnkleber` : `${zahl(V.aquafin_fluessig, 1)} kg/m² zweilagig` });
  add('mat_ekb', auf(tot.ekb), { info: 'Boden + 10 %' });
  add('mat_bauplatte', auf(tot.bauplatte), { info: 'Vorwand + 10 %, 0,78 m² je Platte' });
  if (tot.flaeche > 0) add('mat_klein', 1, { info: `geschätzt aus ${zahl(tot.flaeche, 1)} m²`, vk: preise.mat_klein?.vk ?? auf(V.klein_basis + V.klein_m2 * tot.flaeche + V.klein_gross_m2 * tot.gross, 5), ek: preise.mat_klein?.ek ?? rund((preise.mat_klein?.ekAnteil ?? 0.5) * auf(V.klein_basis + V.klein_m2 * tot.flaeche + V.klein_gross_m2 * tot.gross, 5)) });
  // Sonstiges
  if (tot.flaeche > 0) {
    const st = tot.flaeche <= V.baustelle_klein ? 'klein' : tot.flaeche <= V.baustelle_mittel ? 'mittel' : 'gross';
    add('son_baustelle', 1, { vk: pr('son_baustelle_' + st).vk ?? 0, info: `${zahl(tot.flaeche, 1)} m² → Baustelle ${st}` });
    const sp = pos[pos.length - 1]; if (sp?.key === 'son_baustelle') { sp.ph = !!pr('son_baustelle_' + st).ph && !sp.vkHand; sp.fehlt = pr('son_baustelle_' + st).vk == null && !sp.vkHand; }
  }
  if (tot.silikon > 0) {
    if (tot.silikon < V.silikon_psch_bis) add('son_silikon_psch', 1, { info: silikonInfo.join(', ') + ` (unter ${V.silikon_psch_bis} m pauschal)` });
    else add('son_silikon', auf(tot.silikon), { info: silikonInfo.join(', ') });
  }
  if (tot.soloplan > 0) add('ep_soloplan', auf(tot.soloplan), { info: `${V.soloplan_mm} mm, ${zahl(V.soloplan_kg, 1)} kg/m²/mm` });
  for (const [key, m] of Object.entries(p.glob || {})) {
    const lv = LVK[key]; if (!lv || m == null || m === false) continue;
    add(key, m === true ? lv.std || 1 : +m, {});
  }
  // Freie Positionen
  (p.frei || []).forEach((x, i) => { if (x.text) add('frei', +x.menge || 0, { id: 'frei|' + (x.id || i), g: x.g || 'arb', e: x.e || 'psch', text: String(x.text).split('\n'), vk: +x.vk || 0, ek: +x.ek || 0, lohn: x.g === 'mat' ? 0 : x.lohn ?? 1, raum: x.raum ? (p.raeume || []).find(r => r.id === x.raum) || null : null }); });
  for (const x of pos) x.summe = rund(x.menge * x.vk);
  const aktiv = pos.filter(x => !x.aus);
  const s = g => rund(aktiv.filter(x => x.g === g).reduce((a, x) => a + x.summe, 0));
  const summen = { mat: s('mat'), arb: s('arb'), son: s('son'), ep: s('ep') };
  summen.netto = rund(summen.mat + summen.arb + summen.son);
  const lohn = rund(aktiv.filter(x => x.g !== 'ep').reduce((a, x) => a + x.summe * x.lohn, 0));
  const ek = rund(aktiv.filter(x => x.g !== 'ep').reduce((a, x) => a + x.menge * x.ek, 0));
  const ekMat = rund(aktiv.filter(x => x.g === 'mat').reduce((a, x) => a + x.menge * x.ek, 0));
  return { pos, summen, lohn, ek, ekMat, fehlend: aktiv.filter(x => x.fehlt).length, platzhalter: aktiv.filter(x => x.ph).length, tot };
}
const rechneAnzahl = zs => (zs || []).reduce((a, z) => { const m = String(z.t || '').match(/^\s*(\d+)\s*[x×*]/i); return a + (m ? +m[1] : 0); }, 0);

export function fliesenText(f, bez) {
  const fm = f.fm || {}, t = f.t || {};
  const st = f.st ? String(f.st).replace('.', ',') + ' mm stark' : '';
  const rett = /\b(rettificat[oa]|rett\.?|rektifiziert)\b/i.test(t.n || '');
  const name = String(t.n || '').split(/\s+/).filter(w => !/^(rettificat[oa]|rett\.?|rektifiziert)$/i.test(w) && w.toLowerCase() !== String(fm.ob || '').toLowerCase()).join(' ') || t.n;
  const z = ['Feinsteinzeug-Fliesen', bez === 'nummer' && f.nr ? `Fliese Nr. ${f.nr}, Farbe: ${name}` : `Serie/Art: ${t.h} ${t.s} ${name}`, `Format: ${String(f.f).replace(/×/g, 'x')} cm${st ? ', ' + st : ''}`];
  const ob = [fm.ob ? 'Oberfläche: ' + fm.ob : '', rett ? 'Kanten: rektifiziert' : '', fm.r ? 'Rutschhemmung: ' + fm.r : ''].filter(Boolean).join(', ');
  if (ob) z.push(ob);
  return z;
}

// ---------- Angebot: Zeilen für angebot.seiten() ----------
export const ZAHLUNGEN = {
  drittel: ['1/3 Anzahlung innerhalb 8 Tagen nach Auftragsvergabe;', 'Restbetrag nach Baufortschritt (in Abschlägen).'],
  haelfte: ['50% Anzahlung innerhalb 8 Tagen nach Auftragsvergabe;', 'Restzahlung direkt nach Montage in bar oder per EC-Karte.'],
  skonto: ['50% Anzahlung innerhalb 8 Tagen nach Auftragsvergabe;', 'Restbetrag nach Baufortschritt (in Abschlägen).', '3% Skonto bei Zahlung innerhalb 8 Tagen.'],
  sofort: ['Zahlbar ohne Abzug sofort nach Erhalt der Rechnung.'],
};
export const ZAHLUNG_NAMEN = { drittel: '1/3 Anzahlung, Rest in Abschlägen', haelfte: '50 % Anzahlung, Rest nach Montage', skonto: '50 % Anzahlung, Abschläge, 3 % Skonto', sofort: 'Sofort nach Rechnung ohne Abzug' };
export const HINWEISE = {
  neben: { name: 'Nebenarbeiten im Stundenlohn', text: s => `Nebenarbeiten werden mit € ${zahl(s.stunde)}/Std. + MwSt. zuzüglich Materialaufwand berechnet.` },
  silikon: { name: 'Silikonfugen sind Wartungsfugen', text: () => 'Silikonfugen sind Wartungsfugen gem. DIN 52460 und unterliegen nicht der Gewährleistungspflicht.' },
  aufmass: { name: 'Abrechnung nach Aufmaß', text: () => 'Die Mengen wurden anhand der Pläne bzw. des Aufmaßes ermittelt. Abgerechnet wird nach tatsächlichem Aufmaß.' },
  estrich: { name: 'Untergrund muss belegreif sein', text: () => 'Voraussetzung ist ein ebener, tragfähiger und belegreifer Untergrund. Zusätzliche Ausgleichsarbeiten werden nach Aufwand berechnet.' },
  lohn35a: { name: 'Lohnanteil nach § 35a EStG nennen', text: s => `Im Angebotspreis sind Arbeitskosten von ${zahl(s.lohn)} € netto (${zahl(s.lohn * 1.19)} € brutto) enthalten (§ 35a EStG).` },
};
export const HINWEISE_STD = { neben: true, silikon: true, aufmass: true, estrich: false, lohn35a: true };

export function angebotAufbau(erg, p, preise = {}) {
  const zeilen = [], titel = [];
  const aktiv = erg.pos.filter(x => !x.aus);
  let tn = 0;
  const block = (name, liste, mitRaum) => {
    if (!liste.length) return;
    tn++;
    let n = 0, sum = 0, raum = undefined;
    zeilen.push({ art: 'kopf', text: `Titel ${tn}  ${name}`, stil: 'b' });
    for (const x of liste) {
      if (mitRaum && x.raum !== raum) {
        raum = x.raum;
        const r = (p.raeume || []).find(rr => rr.id === x.raum);
        if (r) { zeilen.push({ art: 'kopf', text: r.name, stil: 'u' }); if (r.k?.text?.trim()) zeilen.push({ art: 'kopf', text: r.k.text.trim(), stil: 'n' }); }
      }
      zeilen.push({ art: 'pos', nr: `${tn}.${++n}`, menge: x.menge, einheit: x.e, text: x.text, preis: x.vk, summe: x.summe, ep: false });
      sum += x.summe;
    }
    sum = rund(sum);
    zeilen.push({ art: 'tsum', text: `Summe Titel ${tn} ${name}`, summe: sum });
    titel.push([`Titel ${tn}  ${name}`, sum]);
  };
  zeilen.push({ art: 'kopf', text: 'Lieferung und Verlegung von:', stil: 'u' });
  block('Material', aktiv.filter(x => x.g === 'mat'), false);
  const raumIdx = id => (p.raeume || []).findIndex(r => r.id === id);
  block('Arbeitsleistungen', aktiv.filter(x => x.g === 'arb').sort((a, b) => (a.raum ? raumIdx(a.raum) : 999) - (b.raum ? raumIdx(b.raum) : 999)), true);
  block('Sonstiges', aktiv.filter(x => x.g === 'son'), false);
  const ep = aktiv.filter(x => x.g === 'ep');
  if (ep.length) {
    tn++;
    zeilen.push({ art: 'kopf', text: 'Eventualpositionen (nicht in der Angebotssumme enthalten)', stil: 'b' });
    ep.forEach((x, i) => zeilen.push({ art: 'pos', nr: `${tn}.${i + 1}`, menge: x.menge, einheit: x.e, text: [...x.text, ...(x.raumName ? ['(' + x.raumName + ')'] : [])], preis: x.vk, summe: x.summe, ep: true }));
  }
  const netto = erg.summen.netto, mwst = rund(netto * 0.19);
  const h = { ...HINWEISE_STD, ...(p.hinweise || {}) };
  const s = { stunde: preise.ep_stunden?.vk ?? 85, lohn: erg.lohn };
  const hinw = Object.entries(HINWEISE).filter(([k]) => h[k] && (k !== 'lohn35a' || (p.kundeArt !== 'firma' && erg.lohn > 0))).map(([, v]) => v.text(s));
  return { zeilen, titel, netto, mwst, ende: rund(netto + mwst), zahlung: ZAHLUNGEN[p.zahlung] || ZAHLUNGEN.drittel, hinweise: hinw, bildblatt: false };
}

export function anschreibenText(lieferzeit) {
  return [
    'wir freuen uns, Ihnen unser Angebot für Ihre geplanten Fliesenarbeiten präsentieren zu dürfen. Als erfahrenes Familienunternehmen in der dritten Generation stehen wir für Qualität, Zuverlässigkeit und eine termingerechte Abwicklung.', '',
    'Mit unserem umfassenden Service - von der Auswahl und Planung bis hin zur fachmännischen Verlegung - sind wir Ihr Partner für beste Ergebnisse. Wir würden uns freuen, Ihr Projekt mit unserem Fachwissen und unserer Leidenschaft für Perfektion umsetzen zu dürfen.', '',
    ...(lieferzeit ? [`Die aktuelle Lieferzeit des gewünschten Materials beträgt ${String(lieferzeit).trim().replace(/\.$/, '')}. Die Verlegung erfolgt nach vorheriger Terminabsprache.`, ''] : ['Die Verlegung erfolgt nach vorheriger Terminabsprache.', '']),
    'Sollten Sie Rückfragen oder Änderungswünsche haben, stehen wir Ihnen jederzeit gerne zur Verfügung. Unsere Verkaufs-, Lieferungs- und Zahlungsbedingungen finden Sie unter www.marmor-walz.de/agb.', '',
    'Mit freundlichen Grüßen', '', 'Marmor-Walz GmbH'];
}

// ---------- Aufmaß übernehmen ----------
// 1) Text aus dem Notizbuch („Text kopieren“ im Aufmaß), 2) SketchUp-Bericht (CSV), 3) Schnellmaß
const NAME_POS = Object.fromEntries(Object.entries(POS).map(([k, v]) => [v.name.toLowerCase(), k]));
const MARKE_TEXT = { 'dusche · abdichtung': 'dusche', 'wanne · abdichtung': 'wanne', ablage: 'ablage' };
export function ausNotizbuchText(text) {
  const raeume = [];
  let r = null, posKey = null, inZus = false, stop = false;
  const zus = {};
  for (const roh of String(text || '').replace(/\r/g, '').split('\n')) {
    const line = roh.replace(/\s+$/, '');
    if (!line.trim()) continue;
    const einzug = line.match(/^ */)[0].length, t = line.trim();
    if (einzug === 0) {
      if (/^===/.test(t)) { stop = false; continue; }
      if (/^(Gesamt|Summe)\b/.test(t)) { stop = true; r = null; continue; }
      stop = false;
      r = { name: t, typ: 'raum', zeilen: {}, stk: {}, fest: {}, psch: true, sonstiges: '' }; raeume.push(r); zus[raeume.length - 1] = {}; posKey = null; inZus = false;
      continue;
    }
    if (stop || !r) continue;
    if (einzug <= 2) {
      inZus = false; posKey = null;
      if (/^Zusammenfassung:/.test(t)) { inZus = true; continue; }
      if (/^Sonstiges:/.test(t)) { r.sonstiges = t.replace(/^Sonstiges:\s*/, ''); continue; }
      const m = t.match(/^(.+?):\s/); if (m && NAME_POS[m[1].toLowerCase()]) posKey = NAME_POS[m[1].toLowerCase()];
      continue;
    }
    if (inZus) {
      const m = t.match(/^(.+?):\s*([\d.,]+)\s*(m²|lfm|Stk)?/); if (m) zus[raeume.length - 1][m[1].toLowerCase()] = parseFloat(m[2].replace(/\./g, '').replace(',', '.'));
      continue;
    }
    if (posKey) {
      const m = t.match(/^(.*?)(?:\s*\[([^\]]+)\])?\s*=\s*[^=]*$/);
      if (!m) continue;
      let marke = m[2] ? m[2].replace(/\s+[\d.,]+\s*lfm$/, '').toLowerCase() : '';
      (r.zeilen[posKey] ||= []).push({ id: uid(), t: m[1].trim(), ...(MARKE_TEXT[marke] ? { m: MARKE_TEXT[marke] } : {}) });
    }
  }
  raeume.forEach((rr, i) => {
    const z = zus[i] || {};
    const hat = k => (rr.zeilen[k] || []).length > 0;
    rr.typ = (hat('tritt') || hat('setz') || z['stufen']) ? 'treppe' : z['abdichtung nassbereich'] != null ? 'bad' : hat('wand') ? 'wc' : 'raum';
    const stk = { dichtecken: z['dichtecken'], manschetten: z['dichtmanschetten'], bohrloecher: z['bohrlöcher (psch)'] ?? z['bohrlöcher'], stufen: z['stufen'] };
    for (const [k, v] of Object.entries(stk)) if (v) rr.stk[k] = v;
    rr.psch = z['bohrlöcher'] == null;
    const fertig = raumFertig(rr), w = raumWerte(fertig);
    if (z['voranstrich haftgrund'] != null && Math.abs(z['voranstrich haftgrund'] - (w.voranstrichAuto || 0)) > 0.01) fertig.fest.voranstrich = z['voranstrich haftgrund'];
    if (z['abdichtung nassbereich'] != null && Math.abs(z['abdichtung nassbereich'] - (w.abdichtungAuto || 0)) > 0.01) fertig.fest.abdichtung = z['abdichtung nassbereich'];
    // Nur Zusammenfassung ohne Rechenwege: Werte als eine Zeile je Position übernehmen
    const zp = { wandfliesen: 'wand', bodenfliesen: 'boden', sockelleisten: 'sockel', dichtband: 'dichtband', gehrungskanten: 'gehrung', edelstahlschienen: 'schiene' };
    for (const [n, k] of Object.entries(zp)) if (z[n] && !hat(k)) fertig.zeilen[k] = [{ id: uid(), t: zahl(z[n]) }];
    if (z['ablagen'] && !(rr.zeilen.wand || []).some(x => x.m === 'ablage')) fertig.fest.ablage = z['ablagen'];
    raeume[i] = fertig;
  });
  return raeume.filter(x => Object.values(raumWerte(x)).some(v => v > 0));
}

// SketchUp „Bericht erstellen“ (CSV) oder eine selbst gebaute Tabelle: Spalten mit Fläche und Tag/Ebene/Material/Name.
// Gruppiert nach Name, erkennt „Bad Wand“, „Bad Boden“, „Flur Sockel“ … Liefert [{ gruppe, raum, pos, wert, einheit }]
export function ausSketchup(text) {
  const zeilen = String(text || '').replace(/\r/g, '').split('\n').filter(z => z.trim());
  if (zeilen.length < 2) return [];
  const trenner = [';', '\t', ','].sort((a, b) => zeilen[0].split(b).length - zeilen[0].split(a).length)[0];
  const teile = z => { const out = []; let cur = '', q = false; for (const c of z) { if (c === '"') q = !q; else if (c === trenner && !q) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(x => x.trim()); };
  const kopf = teile(zeilen[0]).map(x => x.toLowerCase());
  const iFl = kopf.findIndex(k => /fläche|flaeche|area|surface/.test(k));
  const iLen = kopf.findIndex(k => /länge|laenge|length/.test(k));
  const namen = ['tag', 'ebene', 'layer', 'material', 'name', 'bezeichnung', 'definition', 'komponente', 'component'].map(n => kopf.findIndex(k => k.includes(n))).filter(i => i >= 0);
  if (iFl < 0 && iLen < 0) return [];
  const zahlAus = s => {
    const t = String(s || '').replace(/\s/g, '');
    let v = parseFloat(t.replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    if (!isFinite(v)) return null;
    if (/mm²|mm2/i.test(t)) v /= 1e6; else if (/cm²|cm2/i.test(t)) v /= 1e4; else if (/ft²|ft2|sqft/i.test(t)) v *= 0.092903; else if (/in²|in2|sqin|"²/i.test(t)) v *= 0.00064516;
    else if (!/m²|m2|qm/i.test(t)) return { roh: v };  // ohne Einheit: später nach Größe entscheiden
    return { v };
  };
  const gr = new Map();
  for (const z of zeilen.slice(1)) {
    const c = teile(z), name = namen.map(i => c[i]).filter(Boolean).find(n => /wand|boden|sockel|dusche|fl(ä|ae)che/i.test(n)) || namen.map(i => c[i]).filter(Boolean)[0] || 'ohne Namen';
    const fl = iFl >= 0 ? zahlAus(c[iFl]) : null, le = iLen >= 0 ? zahlAus(c[iLen]) : null;
    const g = gr.get(name) || { gruppe: name, fl: 0, roh: 0, le: 0, n: 0 };
    if (fl?.v) g.fl += fl.v; if (fl?.roh) g.roh += fl.roh; if (le) g.le += le.v ?? le.roh; g.n++; gr.set(name, g);
  }
  const groesst = Math.max(...[...gr.values()].map(g => g.roh));
  const teiler = groesst > 5000 ? 1e6 : groesst > 500 ? 1e4 : 1;  // Werte ohne Einheit in mm² bzw. cm²
  return [...gr.values()].map(g => {
    g.fl += g.roh / teiler;
    const n = g.gruppe.toLowerCase();
    const pos = /sockel/.test(n) ? 'sockel' : /boden|fußboden|fussboden/.test(n) ? 'boden' : /wand|dusche/.test(n) ? 'wand' : g.fl ? 'wand' : 'sockel';
    const raum = g.gruppe.replace(/[-_]/g, ' ').replace(/\b(wand|wände|boden|fußboden|sockel|dusche|fliesen?|fläche)\b/gi, '').replace(/\s+/g, ' ').trim() || 'Raum';
    const wert = pos === 'sockel' ? rund(g.le || g.fl) : rund(g.fl);
    return { gruppe: g.gruppe, raum, pos, wert, einheit: pos === 'sockel' ? 'lfm' : 'm²', marke: /dusche/.test(n) ? 'dusche' : '' };
  }).filter(x => x.wert > 0);
}

// Schnellmaß: Raum aus Länge, Breite, Fliesenhöhe, Dusche und Tür → Formel-Zeilen (wie von Hand geschrieben)
export function schnellmass(m) {
  const z = v => zahl(+v || 0);
  const L = +m.l || 0, B = +m.b || 0, H = +m.h || 0, Hd = +m.hd || 0, tb = +m.tb || 0, th = +m.th || 2.01;
  const dB = +m.db || 0, dT = +m.dt || 0, typ = m.typ || 'bad';
  const r = neuerRaum(m.name || TYPEN[typ].name, typ);
  if (L && B) r.zeilen.boden = [{ id: uid(), t: `${z(L)}x${z(B)}` }];
  const hatDusche = typ === 'bad' && dB && dT;
  const duWand = hatDusche ? (m.dusche === 'nische' ? dB + 2 * dT : dB + dT) : 0;
  if (typ !== 'raum' && L && B && H) {
    const w = [];
    w.push({ id: uid(), t: hatDusche ? `((${z(L)}+${z(B)})x2-${z(duWand)})x${z(H)}` : `(${z(L)}+${z(B)})x2x${z(H)}` });
    if (tb) w.push({ id: uid(), t: `-${z(tb)}x${z(Math.min(th, H))} Tür` });
    if (hatDusche) w.push({ id: uid(), t: `${z(duWand)}x${z(Hd || H)} Dusche`, m: 'dusche' });
    if (m.ablage) w.push({ id: uid(), t: `${z(m.ablage)}x0,20 Ablage`, m: 'ablage' });
    r.zeilen.wand = w;
  }
  if (typ === 'raum' && L && B) r.zeilen.sockel = [{ id: uid(), t: `(${z(L)}+${z(B)})x2${tb ? '-' + z(tb) + ' Tür' : ''}` }];
  if (hatDusche) {
    const ecken = m.dusche === 'nische' ? 2 : 1;
    r.zeilen.dichtband = [{ id: uid(), t: m.bodengleich ? `(${z(L)}+${z(B)})x2${tb ? '-' + z(tb) : ''}+${ecken}x${z(Hd || H)} Boden + Ecken` : `${z(duWand)}+${ecken}x${z(Hd || H)} Duschbereich` }];
    r.stk.dichtecken = ecken + (m.bodengleich ? 4 : 1);
    r.stk.manschetten = 1 + (m.bodengleich ? 1 : 0);
    if (!m.bodengleich) r.fest = {};
  }
  if (typ === 'bad' || typ === 'wc') r.stk.bohrloecher = typ === 'bad' ? 6 : 3;
  if (m.bodengleich && typ === 'bad') r.k.extra = { zus_dusche: true };
  r.k.text = m.text || (H ? `Wandfliesen ringsum ca. ${z(H)} m hoch${hatDusche ? `; Duschbereich ${Hd ? 'bis ' + z(Hd) + ' m' : 'deckenhoch'}` : ''}` : '');
  return r;
}
