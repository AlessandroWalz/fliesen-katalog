// Beispielräume: die Fliese in einem einfachen Raum zeigen (Bad, Wohnen, Küche, Terrasse), mit echtem Format,
// Verlegemuster (Raster, Halbverband, Drittelverband, Fischgrät) und Fugenfarbe/-breite.
// Gezeichnet in Zentralperspektive auf einer Leinwand: Boden zeilenweise, Seitenwände spaltenweise aus einer
// flachen Fliesen-Textur (1 cm = S Pixel). Das Bild der Fliese kommt aus den Herstellerbildern (klein/hoch).
import { xOeffnen } from './zusatz.js';

let C;
const $ = id => document.getElementById(id);
export function binden(k) { C = k; }

const S = 3;                       // Pixel je cm in den Texturen
const RAEUME = {
  bad: { name: 'Bad', b: 300, h: 260, t: 420, boden: true, wand: 'voll', wandFarbe: '#eeebe6' },
  wohnen: { name: 'Wohnen', b: 420, h: 270, t: 560, boden: true, wand: null, wandFarbe: '#ece8e1' },
  kueche: { name: 'Küche', b: 360, h: 260, t: 480, boden: true, wand: 'spiegel', wandFarbe: '#f1eee9' },
  terrasse: { name: 'Terrasse', b: 520, h: 0, t: 700, boden: true, wand: null, aussen: true },
};
export const MUSTER = { raster: 'Raster', halb: 'Halbverband', drittel: 'Drittelverband', fisch: 'Fischgrät' };
export const FUGEN = { '#f4f2ee': 'Weiß', '#c9c7c1': 'Silbergrau', '#9c9a95': 'Zementgrau', '#d8ccb8': 'Bahamabeige', '#e7dccb': 'Jasmin', '#8a7a68': 'Braun', '#5b5a58': 'Anthrazit', '#2b2b2b': 'Schwarz' };

let st = null;   // { t, fi (Formatindex), raum, muster, fuge, fb (Fugenbreite mm), wo (boden/wand), bild }
const formatAus = f => { const z = String(f || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/); return z ? [+z[1], +z[2]] : [60, 60]; };

export async function oeffnen(t) {
  const fms = t.fm.map((x, i) => [x, i]).filter(([x]) => !x.e && formatAus(x.f)[0] > 0);
  const eind = [...new Map(fms.slice().reverse().map(([x, i]) => [x.f, [x, i]])).values()].reverse();  // je Format die erste Ausführung
  const gross = eind.slice().sort((a, b) => formatAus(b[0].f)[0] * formatAus(b[0].f)[1] - formatAus(a[0].f)[0] * formatAus(a[0].f)[1]);
  st = { t, fms: eind.map(([x, i]) => [x.f, i]), fi: (gross.find(([x]) => formatAus(x.f)[0] * formatAus(x.f)[1] <= 7200) || gross[0] || [null, 0])[1],
    raum: t.art === 'Terrasse' || t.fm.every(x => x.e || x.st >= 18) ? 'terrasse' : 'bad', muster: 'halb', fuge: '#c9c7c1', fb: 3, bild: null };
  const f = formatAus(t.fm[st.fi]?.f); if (Math.max(...f) / Math.min(...f) < 1.5) st.muster = 'raster';
  xOeffnen(gerust(), 'raum');
  st.bild = await bildLaden(t);
  zeichnen();
}
function gerust() {
  const t = st.t, [a, b] = formatAus(t.fm[st.fi]?.f), lang = Math.max(a, b) / Math.min(a, b) >= 1.5;
  return `<h2>${C.esc(t.s)} ${C.esc(t.n)} im Raum</h2>
  <div class="rm-wahl"><div class="seg">${Object.entries(RAEUME).map(([k, r]) => `<button data-rm="${k}" class="${k === st.raum ? 'an' : ''}">${r.name}</button>`).join('')}</div>
  <label>Format <select id="rm-f">${st.fms.map(([f, i]) => `<option value="${i}" ${i === st.fi ? 'selected' : ''}>${C.esc(f)} cm</option>`).join('')}</select></label>
  <label>Verlegung <select id="rm-m">${Object.entries(MUSTER).filter(([k]) => k !== 'fisch' || lang).map(([k, l]) => `<option value="${k}" ${k === st.muster ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Fuge <select id="rm-fb">${[2, 3, 5, 8].map(v => `<option value="${v}" ${v === st.fb ? 'selected' : ''}>${v} mm</option>`).join('')}</select></label></div>
  <div class="rm-fugen" role="group" aria-label="Fugenfarbe">${Object.entries(FUGEN).map(([c, n]) => `<button data-fuge="${c}" class="${c === st.fuge ? 'an' : ''}" title="${n}"><span style="background:${c}"></span>${n}</button>`).join('')}</div>
  <div class="rm-bild"><canvas id="rm-c" width="1200" height="760"></canvas></div>
  <p class="m">Beispielansicht mit echtem Format, ohne Gewähr für Farbe und Wirkung. ${st.t.img ? '' : 'Für diese Fliese gibt es kein Herstellerbild, gezeigt wird die Grundfarbe.'} Fugenfarben angelehnt an übliche Farbtöne.</p>`;
}
export function klick(e) {
  if (!st || !$('xdlg').classList.contains('x-raum')) return false;
  const r = e.target.closest('[data-rm]'); if (r) { st.raum = r.dataset.rm; neu(); return true; }
  const f = e.target.closest('[data-fuge]'); if (f) { st.fuge = f.dataset.fuge; neu(); return true; }
  return false;
}
export function aenderung(e) {
  if (!st || !$('xdlg').classList.contains('x-raum')) return false;
  if (e.target.id === 'rm-f') { st.fi = +e.target.value; const [a, b] = formatAus(st.t.fm[st.fi].f); if (st.muster === 'fisch' && Math.max(a, b) / Math.min(a, b) < 1.5) st.muster = 'halb'; neu(); return true; }
  if (e.target.id === 'rm-m') { st.muster = e.target.value; neu(); return true; }
  if (e.target.id === 'rm-fb') { st.fb = +e.target.value; neu(); return true; }
  return false;
}
function neu() { const y = $('xdlg').querySelector('.d-body')?.scrollTop || 0; xOeffnen(gerust(), 'raum'); $('xdlg').querySelector('.d-body').scrollTop = y; zeichnen(); }

async function bildLaden(t) {
  if (!t.img) return null;
  for (const art of ['hoch', 'klein']) {
    try { const u = await C.bildUrl(art + '/' + t.id, t.img); if (!u) continue; const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); return im; } catch { /* nächste Größe */ }
  }
  return null;
}

// ---------- Fliesen-Textur ----------
// Zufall mit festem Startwert, damit das Bild beim Umschalten ruhig bleibt
const zufall = s => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
function textur(bcm, hcm, tile, opt) {
  const c = document.createElement('canvas'); c.width = Math.round(bcm * S); c.height = Math.round(hcm * S);
  const g = c.getContext('2d');
  g.fillStyle = opt.fuge; g.fillRect(0, 0, c.width, c.height);
  const [ta, tb] = tile, L = Math.max(ta, tb), W = Math.min(ta, tb), fu = opt.fb / 10;  // Fuge in cm
  const rnd = zufall(opt.seed || 7);
  let gedreht = false;
  const platte = (x, y, w, h) => {   // eine Fliese (cm), Ausschnitt aus dem Bild in passender Form
    const X = x * S, Y = y * S, Wp = w * S, Hp = h * S, f = fu / 2 * S;
    if (!gedreht && (X + Wp < 0 || Y + Hp < 0 || X > c.width || Y > c.height)) return;  // gedreht (Fischgrät) liegt die Platte woanders
    const im = opt.bild;
    if (im) {
      const iw = im.naturalWidth, ih = im.naturalHeight, asp = w / h;
      let sw = iw, sh = iw / asp; if (sh > ih) { sh = ih; sw = ih * asp; }
      const k = 0.55 + rnd() * 0.45; sw *= Math.max(k, Math.min(1, Math.max(w, h) / 120)); sh = sw / asp;  // kleinere Fliesen zeigen einen Ausschnitt
      if (sh > ih) { sh = ih; sw = sh * asp; }
      const sx = rnd() * (iw - sw), sy = rnd() * (ih - sh);
      g.save(); g.translate(X + Wp / 2, Y + Hp / 2); if (rnd() < 0.5) g.scale(-1, 1); if (rnd() < 0.5) g.scale(1, -1);
      g.drawImage(im, sx, sy, sw, sh, -Wp / 2 + f, -Hp / 2 + f, Wp - 2 * f, Hp - 2 * f); g.restore();
    } else { g.fillStyle = opt.farbe || '#bbb'; g.fillRect(X + f, Y + f, Wp - 2 * f, Hp - 2 * f); }
    const v = (rnd() - 0.5) * 0.08; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; g.fillRect(X + f, Y + f, Wp - 2 * f, Hp - 2 * f);
  };
  const m = opt.muster;
  if (m === 'fisch') {
    // Fischgrät: Gitter a=(W,W), b=(L,−L); liegende Platte am Gitterpunkt, stehende um (L, W−L) versetzt; um 45° gedreht
    gedreht = true; g.save(); g.translate(c.width / 2, c.height / 2); g.rotate(Math.PI / 4); g.translate(-c.width / 2, -c.height / 2);
    const r = Math.hypot(bcm, hcm), mx = bcm / 2, my = hcm / 2, n = Math.ceil(r / W) + 2, mm = Math.ceil(r / L) + 2;
    for (let i = -n; i <= n; i++) for (let j = -mm; j <= mm; j++) {
      const px = mx + i * W + j * L, py = my + i * W - j * L;
      if (Math.abs(px - mx) > r || Math.abs(py - my) > r) continue;
      platte(px, py, L, W); platte(px + L, py + W - L, W, L);
    }
    g.restore();
  } else {
    const versatz = m === 'halb' ? L / 2 : m === 'drittel' ? L / 3 : 0;
    for (let z = 0, y = 0; y < hcm; z++, y += W) {
      const o = versatz ? -((z * versatz) % L) : 0;
      for (let x = o; x < bcm; x += L) platte(x, y, L, W);
    }
  }
  return c;
}
const farbe = hex => hex;
function flaeche(bcm, hcm, col) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bcm)); c.height = Math.max(1, Math.round(hcm)); const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return c; }

// ---------- Raum zeichnen ----------
function zeichnen() {
  const cv = $('rm-c'); if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, R = RAEUME[st.raum];
  const fm = st.t.fm[st.fi], tile = formatAus(fm?.f);
  const opt = { muster: st.muster, fuge: farbe(st.fuge), fb: st.fb, bild: st.bild, farbe: C.musterFarbe(st.t), seed: 11 };
  const f = 760, cx = W / 2, hc = R.aussen ? 165 : 150, cy = H * (R.aussen ? 0.40 : 0.42), D = R.t, b2 = R.b / 2;
  g.clearRect(0, 0, W, H);
  // Decke / Himmel
  if (R.aussen) { const h = g.createLinearGradient(0, 0, 0, cy); h.addColorStop(0, '#9cc3e4'); h.addColorStop(1, '#e3eef6'); g.fillStyle = h; g.fillRect(0, 0, W, cy + 2); g.fillStyle = '#7fa36a'; g.fillRect(0, cy, W, H - cy); }
  else { const h = g.createLinearGradient(0, 0, 0, cy); h.addColorStop(0, '#f3f1ed'); h.addColorStop(1, '#e6e3de'); g.fillStyle = h; g.fillRect(0, 0, W, H); }
  // Boden: Zeile für Zeile
  const boden = textur(R.b, D, tile, opt);
  const yb = cy + f * hc / D;
  for (let Y = Math.floor(yb); Y < H; Y++) {
    const d = f * hc / (Y + 0.5 - cy); if (d > D) continue;
    const X0 = Math.max(0, cx - f * b2 / d), X1 = Math.min(W, cx + f * b2 / d);
    const u0 = (X0 - cx) * d / f + b2, u1 = (X1 - cx) * d / f + b2, v = D - d;
    g.drawImage(boden, u0 * S, Math.max(0, v * S), Math.max(1, (u1 - u0) * S), Math.max(1, S * d * d / (f * hc) ), X0, Y, X1 - X0, 1);
  }
  if (!R.aussen) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, yb, W, H - yb); }  // Boden etwas dunkler als die Wände
  if (!R.aussen) {
    // Wände: Textur je Wand (Fliese oder Farbe)
    const wandTex = (laenge, art) => {
      if (R.wand === 'voll') return textur(laenge, R.h, tile[0] >= tile[1] ? tile : [tile[1], tile[0]], { ...opt, muster: opt.muster === 'fisch' ? 'raster' : opt.muster, seed: 3 + laenge });
      if (R.wand === 'spiegel' && art === 'hinten') { const c = flaeche(laenge * S, R.h * S, R.wandFarbe), t = textur(laenge, 60, tile, { ...opt, muster: opt.muster === 'fisch' ? 'halb' : opt.muster, seed: 5 }); c.getContext('2d').drawImage(t, 0, (R.h - 150) * S); return c; }
      return flaeche(laenge * S, R.h * S, R.wandFarbe);
    };
    const links = wandTex(D, 'seite'), rechts = wandTex(D, 'seite'), hinten = wandTex(R.b, 'hinten');
    const xl = cx - f * b2 / D, xr = cx + f * b2 / D;
    for (let X = 0; X < xl; X++) { const d = f * b2 / (cx - X - 0.5); if (d < 30) continue; const yt = cy - f * (R.h - hc) / d, yu = cy + f * hc / d; g.drawImage(links, Math.max(0, (D - d) * S), 0, 1, links.height, X, yt, 1, yu - yt); }
    for (let X = Math.ceil(xr); X < W; X++) { const d = f * b2 / (X + 0.5 - cx); if (d < 30) continue; const yt = cy - f * (R.h - hc) / d, yu = cy + f * hc / d; g.drawImage(rechts, Math.max(0, (D - d) * S), 0, 1, rechts.height, X, yt, 1, yu - yt); }
    const yo = cy - f * (R.h - hc) / D;
    g.drawImage(hinten, xl, yo, xr - xl, yb - yo);
    // Licht: Seitenwände etwas dunkler, Ecken weich
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, xl, H); g.fillRect(xr, 0, W - xr, H);
    moebel(g, R, { cx, cy, f, D, xl, xr, yo, yb, hc });
  } else terrasse(g, { cx, cy, f, D, b2, hc, W, H });
  // Tiefe: hinten etwas dunstiger, vorn Vignette
  const v = g.createRadialGradient(cx, H * 0.55, H * 0.3, cx, H * 0.55, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}
// einfache Möbel als Flächen an der Rückwand (bleiben maßstäblich: Maß in cm × f / D)
function moebel(g, R, p) {
  const s = p.f / p.D, X = cm => p.cx + cm * s, Y = cm => p.cy + (p.hc - cm) * s;  // cm: x ab Raummitte, Höhe ab Boden
  const box = (x, h0, w, h, col) => { g.fillStyle = col; g.fillRect(X(x), Y(h0 + h), w * s, h * s); };
  if (R === RAEUME.bad) {
    box(-90, 0, 120, 55, 'rgba(255,255,255,.96)'); box(-90, 55, 120, 3, '#d9d6d0');                     // Wanne vorne an der Rückwand
    box(55, 50, 80, 38, '#6d5a49'); box(60, 88, 70, 4, '#f7f6f3');                                      // Waschtisch
    box(65, 110, 60, 80, 'rgba(210,225,232,.85)'); g.strokeStyle = '#999'; g.lineWidth = 2; g.strokeRect(X(65), Y(190), 60 * s, 80 * s);  // Spiegel
  } else if (R === RAEUME.wohnen) {
    box(-130, 0, 220, 42, '#7c8a8f'); box(-130, 42, 220, 40, '#869499'); box(-140, 0, 12, 60, '#727f84'); box(88, 0, 12, 60, '#727f84');  // Sofa
    box(120, 0, 40, 4, '#5a4636'); box(132, 4, 16, 30, '#6b5a4c'); g.fillStyle = '#5f7f55'; g.beginPath(); g.arc(X(140), Y(60), 28 * s, 0, 7); g.fill();  // Pflanze
    box(-60, 130, 90, 60, '#d7d2c8'); g.strokeStyle = '#b9b2a6'; g.lineWidth = 3; g.strokeRect(X(-60), Y(190), 90 * s, 60 * s);  // Bild
  } else if (R === RAEUME.kueche) {
    box(-180, 0, 360, 88, '#e9e6e1'); box(-180, 88, 360, 4, '#3f3d3b'); box(-180, 0, 360, 10, '#cfcac3');  // Unterschränke + Arbeitsplatte
    for (let x = -180; x < 180; x += 60) { g.strokeStyle = '#cfcac3'; g.lineWidth = 2; g.strokeRect(X(x), Y(88), 60 * s, 78 * s); }
    box(-180, 150, 360, 70, '#ebe8e3'); for (let x = -180; x < 180; x += 60) { g.strokeStyle = '#d3cec7'; g.strokeRect(X(x), Y(220), 60 * s, 70 * s); }  // Hängeschränke
  }
}
function terrasse(g, p) {
  // Hauswand hinten und Geländer andeuten
  const s = p.f / p.D, yb = p.cy + p.hc * s, xl = p.cx - p.b2 * s, xr = p.cx + p.b2 * s;
  g.fillStyle = '#e7e2d9'; g.fillRect(xl, p.cy - (300 - p.hc) * s, xr - xl, (300) * s);
  g.fillStyle = '#9a8f80'; g.fillRect(xl, yb - 2, xr - xl, 4);
  g.fillStyle = 'rgba(60,70,80,.55)'; g.fillRect(p.cx - 70 * s, p.cy - (220 - p.hc) * s, 140 * s, 220 * s);  // Tür
  g.fillStyle = '#6d6a64'; g.fillRect(p.cx + 120 * s, yb - 75 * s, 110 * s, 6 * s); g.fillRect(p.cx + 125 * s, yb - 75 * s, 6 * s, 75 * s); g.fillRect(p.cx + 220 * s, yb - 75 * s, 6 * s, 75 * s);  // Tisch
}
