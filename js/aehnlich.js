// Ähnliche Fliesen und Suche per Foto.
// Jede Fliese mit Bild hat im Katalog 16 Bildmerkmale (Feld "mk", berechnet von werkzeuge/bildmerkmale.py aus dem
// kleinen Herstellerbild). Für ein Foto rechnet die App hier dieselben Merkmale und vergleicht. Das Foto bleibt
// auf dem Gerät, es wird nirgends hochgeladen.

// Gewichte der Merkmale (Farbe und Struktur zählen am meisten, die grobe Helligkeitsverteilung wenig)
const W = [1.5, 1.5, 1.5, 1, .6, .6, 1.2, 1.2, 1.4, 1.4, .3, .3, .3, .3, .3, .3];
export const abstand = (x, y) => { let s = 0; for (let i = 0; i < 16; i++) s += W[i] * (x[i] - y[i]) ** 2; return Math.sqrt(s); };

// Formate als Zahlenpaar, für „gleiches Format“
const fz = f => { const m = String(f || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/); return m ? [+m[1], +m[2]].sort((a, b) => a - b).join('x') : ''; };
const formate = t => new Set(t.fm.filter(x => !x.e).map(x => fz(x.f)).filter(Boolean));

// Ähnliche Fliesen zu t, aus anderen Serien. preis(t) = günstigster VK je m² (brutto).
// Liefert [{ t, d, guenstiger }] sortiert nach Ähnlichkeit, höchstens n.
export function aehnliche(t, alle, preis, n = 8) {
  const f0 = formate(t), p0 = preis(t);
  const kand = [];
  for (const u of alle) {
    if (u.id === t.id || u.s === t.s && u.h === t.h || !u.fm.some(x => !x.e)) continue;
    let d = t.mk && u.mk ? abstand(t.mk, u.mk) : 140;
    if (t.optik && t.optik !== 'Sonstige') d += u.optik === t.optik ? 0 : 45;
    if (t.farbe && t.farbe !== 'Sonstige') d += u.farbe === t.farbe ? 0 : 25;
    const gleich = [...formate(u)].some(x => f0.has(x));
    if (!gleich) d += 15;
    if ((u.art === 'Terrasse') !== (t.art === 'Terrasse')) d += 30;
    kand.push({ t: u, d, gleich });
  }
  kand.sort((a, b) => a.d - b.d);
  const aus = kand.slice(0, n);
  // dazu bis zu 3 günstigere aus den 30 ähnlichsten, falls nicht schon dabei
  const g = kand.slice(0, 30).filter(k => p0 && preis(k.t) < p0 * 0.9 && !aus.includes(k)).slice(0, 3);
  return [...aus, ...g].map(k => ({ ...k, guenstiger: p0 && preis(k.t) < p0 * 0.95 }));
}

// ---------- Merkmale aus einem Foto (gleich wie werkzeuge/bildmerkmale.py) ----------
function lab(r, g, b) {
  const lin = c => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089;
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const fx = f(x), fy = f(y), fzz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fzz)];
}
export function merkmaleAusPixeln(px, n = 96) {   // px: RGBA-Daten n×n
  const L = new Float64Array(n * n), A = new Float64Array(n * n), Bb = new Float64Array(n * n);
  for (let i = 0; i < n * n; i++) { const [l, a, b] = lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); L[i] = l; A[i] = a; Bb[i] = b; }
  const mittel = v => v.reduce((s, x) => s + x, 0) / v.length;
  const streu = (v, m) => Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length);
  const m = [mittel(L), mittel(A), mittel(Bb)], sd = [streu(L, m[0]), streu(A, m[1]), streu(Bb, m[2])];
  let fein = 0, ex = 0, ey = 0, exy = 0;
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const gx = L[y * n + x + 1] - L[y * n + x], gy = L[(y + 1) * n + x] - L[y * n + x];
    fein += Math.sqrt(gx * gx + gy * gy); ex += gx * gx; ey += gy * gy; exy += gx * gy;
  }
  fein /= (n - 1) ** 2;
  const k = n / 4, K = new Float64Array(k * k);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) K[Math.floor(y / 4) * k + Math.floor(x / 4)] += L[y * n + x] / 16;
  let gk = 0;
  for (let y = 0; y < k - 1; y++) for (let x = 0; x < k - 1; x++) { const a = K[y * k + x + 1] - K[y * k + x], b = K[(y + 1) * k + x] - K[y * k + x]; gk += Math.sqrt(a * a + b * b); }
  gk /= (k - 1) ** 2;
  const rich = Math.sqrt((ex - ey) ** 2 + 4 * exy ** 2) / (ex + ey + 1e-9);
  const sortiert = [...L].sort((a, b) => a - b), med = (sortiert[n * n / 2 - 1] + sortiert[n * n / 2]) / 2;
  const ader = L.filter(v => Math.abs(v - med) > 2.5 * (sd[0] + 1)).length / (n * n);
  const feld = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { let s = 0; for (let y = r * 48; y < r * 48 + 48; y++) for (let x = c * 32; x < c * 32 + 32; x++) s += L[y * n + x]; feld.push(s / (48 * 32)); }
  const v = [m[0] * 2.55, m[1] + 128, m[2] + 128, sd[0] * 6, sd[1] * 10, sd[2] * 10, fein * 25, gk * 12, rich * 255, ader * 2000, ...feld.map(x => x * 2.55)];
  return v.map(x => Math.max(0, Math.min(255, Math.round(x))));
}
// Foto (Datei) → Merkmale. ausschnitt: Anteil der Bildmitte, der verwendet wird (Rand mit Möbeln usw. weglassen)
export async function merkmaleAusDatei(datei, ausschnitt = 0.6) {
  const bmp = await createImageBitmap(datei);
  const s = Math.min(bmp.width, bmp.height) * ausschnitt, c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 96, 96);
  bmp.close?.();
  return merkmaleAusPixeln(g.getImageData(0, 0, 96, 96).data);
}
// Fotosuche: beste Treffer (je Serie höchstens 2, damit nicht eine Serie alles füllt)
// mks: Merkmale eines oder mehrerer Ausschnitte (ganze Mitte und engere Mitte, weil der Maßstab im Foto unbekannt ist)
export function fotoSuche(mks, alle, n = 24) {
  if (!Array.isArray(mks[0])) mks = [mks];
  const r = alle.filter(t => t.mk && t.fm.some(x => !x.e)).map(t => ({ t, d: Math.min(...mks.map(m => abstand(m, t.mk))) })).sort((a, b) => a.d - b.d);
  const jeSerie = {}, aus = [];
  for (const x of r) { const s = x.t.h + '|' + x.t.s; if ((jeSerie[s] = (jeSerie[s] || 0) + 1) > 2) continue; aus.push(x); if (aus.length >= n) break; }
  return aus;
}
