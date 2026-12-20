// Zeichnungen für Formteile (Sockel, Stufen, Mosaik-Muster), wenn es kein eigenes Foto gibt.
// Mirage und Keope: Original-Zeichnungen aus den Hersteller-Preislisten 2026 (Mirage Legende S. 2/3,
// Keope Listino Generale Ottobre 2026), ausgeschnitten nach icons/formteile/<hersteller>/.
// Ariostea und Gazzini haben in ihren Listen keine Zeichnungen: dort einfache Prinzipskizzen (icons/formteile/allgemein/).
const B = 'icons/formteile/';

// Mirage-Typen (aus der Preisliste) -> Datei der Legende
const MIRAGE = {
  'stufe a': 'stufe-a', 'stufe g': 'stufe-g', 'stufe b': 'stufe-b', 'stufe b winkel': 'stufe-b-winkel', 'stufe winkel b': 'stufe-b-winkel',
  'element l': 'element-l', 'unico': 'unico', 'abdeckung': 'copertina', 'riemchen': 'mattoncino', 'mosaik': 'mosaik-36t',
  'nest': 'nest', 'patchy': 'patchy', 'tribend': 'tribend', 'layer': 'layer', 'grid': 'grid', 'stick': 'stick', 'plume': 'plume',
  'foliage': 'foliage', 'portnoy': 'portnoy', 'ubud': 'ubud', 'esagona': 'esagona', 'rudd': 'rudd', 'fragment': 'fragment',
  'pixel': 'pixel', 'soap': 'soap', 'take': 'take',
};
const KEOPE = {
  'stufe': 'stufe', 'stufe winkel': 'stufe-winkel', 'stufe winkel rechts': 'stufe-winkel-lang', 'stufe winkel links': 'stufe-winkel-lang',
  'stufe bordüre': 'stufe-bordo-toro', 'stufe winkel bordüre': 'stufe-bordo-toro', 'endstück l': 'endstueck-l',
};

// Prinzipskizze nach Typ (für alle Hersteller ohne eigene Zeichnung)
function allgemein(typ) {
  if (/^sockel/.test(typ)) return 'sockel.svg';
  if (/^abschlussprofil/.test(typ)) return 'abschlussprofil.svg';
  if (/winkel/.test(typ) && /links/.test(typ)) return 'stufe-winkel-links.svg';
  if (/winkel/.test(typ)) return 'stufe-winkel-rechts.svg';
  if (/^stufe a$/.test(typ)) return 'stufe-l.svg';  // Gazzini Gradino A "Elle"
  if (/^stufe$/.test(typ)) return 'stufe.svg';
  return null;
}

// { src, quelle } oder null; quelle: 'hersteller' (Original aus der Preisliste) oder 'skizze'
export function zeichnung(h, typ) {
  const k = String(typ || '').trim().toLowerCase();
  if (!k) return null;
  const hk = String(h || '').toLowerCase();
  if (/^sockel/.test(k) && (hk === 'mirage' || hk === 'keope')) return { src: B + hk + '/sockel.png', quelle: 'hersteller' };
  if (hk === 'mirage' && MIRAGE[k]) return { src: B + 'mirage/' + MIRAGE[k] + '.png', quelle: 'hersteller' };
  if (hk === 'keope' && KEOPE[k]) return { src: B + 'keope/' + KEOPE[k] + '.png', quelle: 'hersteller' };
  // Mirage/Keope: lieber keine Zeichnung als eine falsche (z. B. Mirage „Stufe“ ohne Buchstabe ist in der Liste nicht eindeutig)
  if (hk === 'mirage' || hk === 'keope') return null;
  const a = allgemein(k);
  return a ? { src: B + 'allgemein/' + a, quelle: 'skizze' } : null;
}
