// Frachtrechner: reine Funktionen, Preise kommen aus katalog.json (fracht.rieder, fracht.vetschau).
// Rieder (Abholung Raum Sassuolo/Verona): Preis je Tonne + Treibstoffzuschlag je Tonne
//   + einmal je Ladestelle (= Hersteller) eine Gebühr nach Gewicht + optional Zeitfenster. Keine Mindestmenge.
// Ariostea ab Vetschau: frei ab 3,8 t, darunter Pauschale nach Gewichtsstufe, optional Avisierung.

// kg je m²: aus der Preisliste, sonst geschätzt (Feinsteinzeug ca. 2,3 kg je m² und mm)
// Stückartikel (fm.e = 'Stk' oder 'lfm'): kgm2 = kg je Stück bzw. Meter
export const kgJeM2 = fm => fm.kgm2 || (fm.e ? 1 : Math.round(fm.st * 2.3 * 10) / 10);
export const geschaetzt = fm => !fm.kgm2;

const stufe = (liste, kg) => {
  for (const [bis, preis] of liste) if (bis == null || kg <= bis) return preis;
  return liste[liste.length - 1][1];
};

// pos: [{ hersteller, ab: 'Sassuolo' | 'Vetschau', kg }]
export function berechne(pos, tarif, opt = {}) {
  const r = tarif.rieder, v = tarif.vetschau;
  const tz = opt.treibstoff ?? r.treibstoff;
  const freiText = `frei Haus ab ${(v.frei_ab / 1000).toLocaleString('de-DE')} t`;
  const sas = pos.filter(p => p.ab !== 'Vetschau'), vet = pos.filter(p => p.ab === 'Vetschau');
  const kgS = sas.reduce((a, p) => a + p.kg, 0), kgV = vet.reduce((a, p) => a + p.kg, 0);
  const zeilen = [];
  if (sas.length) {
    // Standard: Anteil an einer Sammelladung (echtes Gewicht, Ladestelle anteilig).
    // Einzelladung: Mindestverrechnung je Lieferung (z. B. 3 t) und volle Ladestellen-Gebühr.
    const sammel = r.mindest_kg || 3000, einzel = !!opt.einzel;
    const kgB = einzel ? Math.max(kgS, r.mindest_kg || 0) : kgS, mind = kgB > kgS;
    // Fracht und Treibstoffzuschlag in einer Zeile (Wunsch 18.12.)
    zeilen.push({ text: `Rieder: ${kurz(kgS)} kg${mind ? `, berechnet Mindestmenge ${kurz(kgB)} kg` : ''} × ${eur(r.tonne + (tz || 0))}/t${tz ? ` (inkl. Treibstoff ${eur(tz)}/t)` : ''}`, betrag: kgB / 1000 * (r.tonne + (tz || 0)) });
    const stellen = {};
    for (const p of sas) stellen[p.hersteller] = (stellen[p.hersteller] || 0) + p.kg;
    for (const [h, kg] of Object.entries(stellen)) zeilen.push(einzel
      ? { text: `Ladestelle ${h} (${kurz(kg)} kg)`, betrag: stufe(r.ladestelle, kg) }
      : { text: `Ladestelle ${h}, Anteil ${kurz(kg)} von ${kurz(sammel)} kg Sammelladung`, betrag: stufe(r.ladestelle, sammel) * Math.min(1, kg / sammel) });
    if (opt.zeitfenster) zeilen.push({ text: 'Zeitfensterbuchung', betrag: r.zeitfenster });
    if (opt.pavullo && r.pavullo) { const kgM = stellen.Mirage || kgS; zeilen.push(einzel ? { text: 'Anfahrt Pavullo (Mirage)', betrag: r.pavullo } : { text: 'Anfahrt Pavullo (Mirage), anteilig', betrag: r.pavullo * Math.min(1, kgM / sammel) }); }
  }
  if (vet.length) {
    const frei = kgV >= v.frei_ab;
    zeilen.push({ text: `Ab Vetschau ${kurz(kgV)} kg${frei ? ` (${freiText})` : ''}`, betrag: frei ? 0 : stufe(v.stufen, kgV) });
    if (opt.avis) zeilen.push({ text: 'Avisierung Vetschau', betrag: v.avis });
  }
  // Verpackung (Kisten/Gestelle der Hersteller), je Position, Farben nicht gemischt
  for (const p of pos) if (p.verp) zeilen.push({ text: p.verp.text, betrag: p.verp.betrag, verp: true });
  const summe = zeilen.reduce((a, z) => a + z.betrag, 0);
  return { verpackung: zeilen.some(z => z.verp), zeilen, summe: Math.round(summe * 100) / 100, kg: kgS + kgV, kgSassuolo: kgS, kgVetschau: kgV };
}

// Günstigste Verpackung für eine Position: Regeln aus katalog.verpackung
// Regel: { h, f?: [Formate], st?: [Stärken], flaeche_min?, flaeche_max? (m² je Platte), name, preis, m2? (m² je Kiste, sonst Palettenmenge), je_platte?, max_platten?, annahme? }
export function verpackung(regeln, h, fm, m2, nenn = f => f) {
  if (!regeln || !m2 || fm.e) return null; // Stückartikel kommen in den Kartons der Fliesen mit
  const [a, b] = String(fm.f).split('×').map(x => parseFloat(x.replace(',', '.')));
  const platte = a * b / 10000;
  const passend = regeln.filter(r => r.h === h
    && (!r.f || r.f.includes(nenn(fm.f))) && (!r.st || r.st.includes(fm.st))
    && (r.flaeche_min == null || platte >= r.flaeche_min) && (r.flaeche_max == null || platte < r.flaeche_max));
  let best = null;
  for (const r of passend) {
    const inhalt = r.max_platten ? r.max_platten * platte : r.max_kartons && fm.m2krt ? r.max_kartons * fm.m2krt : r.anteil_pal ? fm.m2pal * r.anteil_pal : (r.m2 || fm.m2pal);
    if (!inhalt) continue;
    const n = Math.ceil(m2 / inhalt - 1e-6);
    const platten = Math.ceil(m2 / platte - 1e-6);
    const betrag = n * r.preis + (r.je_platte ? r.je_platte * platten : 0);
    if (!best || betrag < best.betrag) best = { n, betrag, r };
  }
  if (!best || !best.betrag) return null;
  return { betrag: best.betrag, annahme: !!best.r.annahme, text: `Verpackung ${h} ${fm.f}: ${best.n}× ${best.r.name}${best.r.annahme ? ' (Annahme)' : ''}` };
}

export const eur = v => (Number(v) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const kurz = v => (Number(v) || 0).toLocaleString('de-DE', { maximumFractionDigits: 0 });

// Lieferung zum Kunden bis Bordsteinkante (eigene Fahrzeuge), Preise brutto.
// Stufe nach Gesamtgewicht: Grundpreis + Kilometer (einfache Strecke ab Lager) × Satz, auf volle Euro aufgerundet.
// PLATZHALTER, bis die echten Preise in den Einstellungen bzw. in katalog.json (fracht.lieferung) stehen.
export const LIEFER_TARIF = { stufen: [
  { bis: 1000, name: 'bis 1 t', grund: 40, km: 1.2 },
  { bis: 3500, name: 'bis 3,5 t', grund: 60, km: 1.8 },
  { bis: null, name: 'über 3,5 t', grund: 90, km: 2.5 },
] };
export function lieferpreis(tarif, kg, km) {
  if (!(km > 0) || !tarif?.stufen?.length) return null;
  const s = tarif.stufen.find(x => x.bis == null || kg <= x.bis) || tarif.stufen[tarif.stufen.length - 1];
  const betrag = Math.ceil(s.grund + km * s.km);
  return { betrag, km, stufe: s, text: `${kurz(kg)} kg (${s.name}): ${eur(s.grund)} + ${kurz(km)} km × ${eur(s.km)}` };
}
