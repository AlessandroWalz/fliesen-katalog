// Erfundene Testdaten (keine echten Preise): kleiner Katalog für die automatischen Tests.
export function testkatalog() {
  const f = (h, s, n, farbe, optik, art, nr, fm) => ({ id: `${h} ${s} ${n}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), h, s, n, farbe, optik, art, nr, bild: null, pdf: null, fm });
  const x = (code, fmt, st, ob, vk, ek, ab = 'Sassuolo', kgm2 = null) => ({ code, f: fmt, st, ob, r: st >= 18 ? 'R11' : 'R10', vk, lp: vk / 1.19, ek, ek_pal: null, regel: 'Test', kgm2, m2krt: 1.25, m2pal: 40, ab });
  return {
    version: 1, stand: '2026-12-07', quellen: { Testwerk: 'Testliste 2026' },
    fracht: {
      rieder: { tonne: 100, treibstoff: 10, ladestelle: [[1000, 50], [2000, 40], [null, 30]], zeitfenster: 40, mindest_kg: 3000, pavullo: 60 },
      vetschau: { frei_ab: 4000, stufen: [[1000, 150], [2000, 250], [4000, 400]], avis: 10 },
    },
    nummern_ohne_treffer: [{ nr: 'W99', art: 'Fliese', name: 'Altmuster', serie: 'Alt', hersteller: 'Testwerk' }],
    fliesen: [
      f('Testwerk', 'Probe Stein', 'Grau', 'Grau', 'Steinoptik', 'Fliese', [{ nr: 'W1', art: 'Fliese' }], [x('A1', '60×60', 9, 'matt', 59.5, 20, 'Sassuolo', 20), x('A2', '60×120', 9, 'matt', 79.9, 28), { ...x('A1S', '7×60', 9, 'matt', 11.9, 4, 'Sassuolo', 0.8), e: 'Stk', typ: 'Sockel', m2krt: 10 }]),
      f('Testwerk', 'Probe Stein', 'Beige', 'Beige', 'Steinoptik', 'Fliese', [{ nr: '11 F', art: 'Fliese' }], [x('A3', '60×60', 9, 'matt', 59.5, 20)]),
      f('Musterhaus', 'Holz Test', 'Eiche', 'Braun', 'Holzoptik', 'Fliese', [], [x('B1', '20×120', 10, 'matt', 64.5, 25)]),
      f('Musterhaus', 'Außen Test', 'Sand', 'Beige', 'Steinoptik', 'Terrasse', [{ nr: '7', art: 'Terrasse' }], [x('C1', '60×60', 20, 'strukturiert', 89, 35, 'Vetschau', 44)]),
    ],
  };
}
