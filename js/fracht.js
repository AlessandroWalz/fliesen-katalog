// Frachtrechner: reine Funktionen, Preise kommen aus katalog.json (fracht.rieder, fracht.vetschau).
// Rieder (Abholung Raum Sassuolo/Verona): Preis je Tonne + Treibstoffzuschlag je Tonne
//   + einmal je Ladestelle (= Hersteller) eine Gebühr nach Gewicht + optional Zeitfenster. Keine Mindestmenge.
// Ariostea ab Vetschau: frei ab 3,8 t, darunter Pauschale nach Gewichtsstufe, optional Avisierung.

// kg je m²: aus der Preisliste, sonst geschätzt (Feinsteinzeug ca. 2,3 kg je m² und mm)
export const kgJeM2 = fm => fm.kgm2 || Math.round(fm.st * 2.3 * 10) / 10;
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
    zeilen.push({ text: `Rieder: ${kurz(kgS)} kg × ${eur(r.tonne)}/t`, betrag: kgS / 1000 * r.tonne });
    if (tz) zeilen.push({ text: `Treibstoffzuschlag ${eur(tz)}/t`, betrag: kgS / 1000 * tz });
    const stellen = {};
    for (const p of sas) stellen[p.hersteller] = (stellen[p.hersteller] || 0) + p.kg;
    for (const [h, kg] of Object.entries(stellen)) zeilen.push({ text: `Ladestelle ${h} (${kurz(kg)} kg)`, betrag: stufe(r.ladestelle, kg) });
    if (opt.zeitfenster) zeilen.push({ text: 'Zeitfensterbuchung', betrag: r.zeitfenster });
  }
  if (vet.length) {
    const frei = kgV >= v.frei_ab;
    zeilen.push({ text: `Ab Vetschau ${kurz(kgV)} kg${frei ? ` (${freiText})` : ''}`, betrag: frei ? 0 : stufe(v.stufen, kgV) });
    if (opt.avis) zeilen.push({ text: 'Avisierung Vetschau', betrag: v.avis });
  }
  const summe = zeilen.reduce((a, z) => a + z.betrag, 0);
  return { zeilen, summe: Math.round(summe * 100) / 100, kg: kgS + kgV, kgSassuolo: kgS, kgVetschau: kgV };
}

export const eur = v => (Number(v) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
export const kurz = v => (Number(v) || 0).toLocaleString('de-DE', { maximumFractionDigits: 0 });
