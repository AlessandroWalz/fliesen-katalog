"""Bildmerkmale je Fliese für „Ähnliche Fliesen“ und die Fotosuche, dazu Farbe/Optik schätzen, wo „Sonstige“ steht.

Aufruf:  python3 -I werkzeuge/bildmerkmale.py <katalog.json> <bilder/klein-Ordner> <ausgabe-katalog.json>

Merkmale (Feld "mk", 16 ganze Zahlen 0..255) aus dem kleinen Bild (480²):
  0-2  Mittelwert L, a, b (Lab)          3-5  Streuung L, a, b
  6    Kantenstärke fein                 7    Kantenstärke grob
  8    Richtung (0 = gleichmäßig, 255 = stark gerichtet, z. B. Holz)
  9    Adern-Anteil (helle/dunkle Ausreißer, Marmor)
  10-15 Helligkeit in 6 Feldern (2×3), grobe Struktur
Die App rechnet dieselben Merkmale aus einem Foto (js/aehnlich.js) und vergleicht.
Farbe/Optik: nur wo "Sonstige" steht. Farbe aus Lab; Optik je Serie aus OPTIK_SERIE
(Felder "farbe_geschaetzt"/"optik_geschaetzt": true, damit man es von Hand prüfen kann).
"""
import json, sys, os, math
import numpy as np
from PIL import Image

# Optik je Serie, am 20.12.2026 anhand der Herstellerbilder zugeordnet (nur wo der Katalog „Sonstige“ hat).
# Gemischte Serien: je Bild nach Maserung (gerichtet = Holz).
OPTIK_SERIE = {
    ('Ariostea', 'Accademia Full Body'): 'Terrazzo',
    ('Ariostea', 'Balance'): 'Uni',
    ('Ariostea', 'Mura'): 'Steinoptik',
    ('Ariostea', 'Next'): 'Betonoptik',
    ('Ariostea', 'Twin.s'): 'Steinoptik',
    ('Ariostea', 'Ultra Crystal'): 'Marmoroptik',
    ('Ariostea', 'Ultra Mura'): 'Steinoptik',
    ('Gazzini', 'Artwork'): 'Betonoptik',
    ('Gazzini', 'Atelier'): 'Steinoptik',
    ('Gazzini', 'Atlantic Blue'): 'Marmoroptik',
    ('Gazzini', 'Briques'): 'Steinoptik',
    ('Gazzini', 'Charme'): 'Holzoptik',
    ('Gazzini', 'Deco Style'): 'Steinoptik',
    ('Gazzini', 'Flow'): 'Steinoptik',
    ('Gazzini', 'Fossil'): 'Steinoptik',
    ('Gazzini', 'Fusion'): 'Betonoptik',
    ('Gazzini', 'Iconic Blue'): 'Marmoroptik',
    ('Gazzini', 'La Reserve'): 'Steinoptik',
    ('Gazzini', 'Luxury Grey'): 'Marmoroptik',
    ('Gazzini', 'Monolith'): 'Steinoptik',
    ('Gazzini', 'Move'): 'Steinoptik',
    ('Gazzini', 'My Art'): 'Uni',
    ('Gazzini', 'Nexxt'): 'Steinoptik',
    ('Gazzini', 'Santa Barbara'): 'Steinoptik',
    ('Gazzini', 'Slide'): 'Steinoptik',
    ('Gazzini', 'Stat-one'): 'Marmoroptik',
    ('Gazzini', 'Stylish Taupe'): 'Marmoroptik',
    ('Keope', 'Arke'): 'Steinoptik',
    ('Keope', 'Cottomilano'): 'Dekor',
    ('Keope', 'Discovery'): 'Steinoptik',
    ('Keope', 'District'): 'Betonoptik',
    ('Keope', 'Elements Design'): 'Steinoptik',
    ('Keope', 'Elements Lux'): 'Marmoroptik',
    ('Keope', 'Evoke'): 'Holzoptik',
    ('Keope', 'Fragments of Grace'): 'Dekor',
    ('Keope', 'Geo'): 'Betonoptik',
    ('Keope', 'Grace'): 'Steinoptik',
    ('Keope', 'Grace Fossil'): 'Steinoptik',
    ('Keope', 'Grace Lithos'): 'Steinoptik',
    ('Keope', 'Harbor'): 'Betonoptik',
    ('Keope', 'Heritage'): 'Steinoptik',
    ('Keope', 'Lavica'): 'Steinoptik',
    ('Keope', 'Limes'): 'Steinoptik',
    ('Keope', 'Londale'): 'Betonoptik',
    ('Keope', 'Moov'): 'Betonoptik',
    ('Keope', 'Moov Up'): 'Betonoptik',
    ('Keope', 'Nyth'): 'Steinoptik',
    ('Keope', 'Omnia'): 'Steinoptik',
    ('Keope', 'Percorsi Frame'): 'Steinoptik',
    ('Keope', 'Percorsi Smart'): 'Steinoptik',
    ('Keope', 'Percorsi Extra'): 'Steinoptik',
    ('Keope', 'Point'): 'Steinoptik',
    ('Keope', 'Soul'): 'Holzoptik',
    ('Keope', 'Street'): 'Steinoptik',
    ('Keope', 'Syntech'): 'Betonoptik',
    ('Keope', 'Trevi'): 'Steinoptik',
    ('Keope', 'Ubik'): 'Steinoptik',
    ('Keope', 'Unica'): 'Holzoptik',
    ('Keope', 'Versilia'): 'Marmoroptik',
    ('Mirage', 'Clay'): 'Betonoptik',
    ('Mirage', 'Elysian'): 'Steinoptik',
    ('Mirage', 'Glocal'): 'Betonoptik',
    ('Mirage', 'Indomita'): 'Dekor',
    ('Mirage', 'Izumi'): 'Holzoptik',
    ('Mirage', 'Jewels 2.0'): 'Marmoroptik',
    ('Mirage', 'Jurupa'): 'Holzoptik',
    ('Mirage', 'Kao'): 'Holzoptik',
    ('Mirage', 'Lemmy'): 'Betonoptik',
    ('Mirage', 'Motley'): 'Steinoptik',
    ('Mirage', 'Na.Me'): 'Marmoroptik',
    ('Mirage', 'Nagomi'): 'Dekor',
    ('Mirage', 'Nau 2.0'): 'Holzoptik',
    ('Mirage', 'Noon'): 'Holzoptik',
    ('Mirage', 'Norr'): 'Steinoptik',
    ('Mirage', 'Nöriven'): 'Terrazzo',
    ('Mirage', 'Oltrenero'): 'Dekor',
    ('Mirage', 'Onyce'): 'Marmoroptik',
    ('Mirage', 'Oudh'): 'Holzoptik',
    ('Mirage', 'Papier'): 'Dekor',
    ('Mirage', 'Plumage'): 'Uni',
    ('Mirage', 'Reflet'): 'Dekor',
    ('Mirage', 'Signature'): 'Holzoptik',
    ('Mirage', 'Terrae'): 'Uni',
    ('Mirage', 'Zahara'): 'Marmoroptik',
}
GEMISCHT = {('Keope', 'Journey'): ('Holzoptik', 'Dekor'), ('Mirage', 'Regea'): ('Holzoptik', 'Marmoroptik')}

def lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    L = 116 * f[..., 1] - 16; a = 500 * (f[..., 0] - f[..., 1]); b = 200 * (f[..., 1] - f[..., 2])
    return np.stack([L, a, b], -1)

def merkmale(pfad):
    im = Image.open(pfad).convert('RGB')
    w, h = im.size; s = min(w, h)  # Mitte quadratisch, wie die App beim Foto
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((96, 96), Image.BILINEAR)
    return aus_pixeln(np.asarray(im, dtype=np.float64))

def aus_pixeln(px):
    L = lab(px); l = L[..., 0]
    m, sd = L.reshape(-1, 3).mean(0), L.reshape(-1, 3).std(0)
    gx, gy = np.diff(l, axis=1)[:-1, :], np.diff(l, axis=0)[:, :-1]
    fein = np.sqrt(gx ** 2 + gy ** 2).mean()
    k = l.reshape(24, 4, 24, 4).mean((1, 3)); gk = np.sqrt(np.diff(k, axis=1)[:-1] ** 2 + np.diff(k, axis=0)[:, :-1] ** 2).mean()
    ex, ey = (gx ** 2).sum(), (gy ** 2).sum(); exy = (gx * gy).sum()
    rich = math.sqrt((ex - ey) ** 2 + 4 * exy ** 2) / (ex + ey + 1e-9)
    ader = (np.abs(l - np.median(l)) > 2.5 * (sd[0] + 1)).mean()
    feld = l.reshape(2, 48, 3, 32).mean((1, 3)).ravel()
    v = [m[0] * 2.55, m[1] + 128, m[2] + 128, sd[0] * 6, sd[1] * 10, sd[2] * 10, fein * 25, gk * 12, rich * 255, ader * 2000, *(feld * 2.55)]
    return [int(max(0, min(255, round(x)))) for x in v]

def farbe(mk):
    L, a, b = mk[0] / 2.55, mk[1] - 128, mk[2] - 128
    c = math.hypot(a, b); hue = math.degrees(math.atan2(b, a)) % 360
    if c < 9:
        return 'Weiß' if L > 82 else 'Grau' if L > 55 else 'Anthrazit' if L > 30 else 'Schwarz'
    if 20 <= hue < 70: return 'Beige' if L > 62 else 'Braun'
    if 70 <= hue < 100: return 'Gelb' if c > 30 else 'Beige'
    if 100 <= hue < 190: return 'Grün'
    if 190 <= hue < 300: return 'Blau'
    return 'Rot' if c > 20 else 'Braun'

def main(kat, ordner, aus):
    k = json.load(open(kat, encoding='utf-8'))
    T = k['fliesen']; n = 0
    for t in T:
        ids = [t['id']] + [a['id'] for a in t.get('alt', [])]
        p = next((os.path.join(ordner, i + '.jpg') for i in ids if os.path.exists(os.path.join(ordner, i + '.jpg'))), None)
        if p: t['mk'] = merkmale(p); n += 1
    print('Merkmale:', n, 'von', len(T))
    fe = op = 0
    for t in T:
        if t.get('mk') and t.get('farbe') in (None, '', 'Sonstige'):
            t['farbe'] = farbe(t['mk']); t['farbe_geschaetzt'] = True; fe += 1
    for t in T:
        if t.get('optik') not in (None, '', 'Sonstige'): continue
        fest = OPTIK_SERIE.get((t['h'], t['s']))
        if fest: t['optik'] = fest; t['optik_geschaetzt'] = True; op += 1
        elif (t['h'], t['s']) in GEMISCHT and t.get('mk'):
            ja, nein = GEMISCHT[(t['h'], t['s'])]
            t['optik'] = ja if t['mk'][8] > 110 else nein; t['optik_geschaetzt'] = True; op += 1
    print('Farbe geschätzt:', fe, ' Optik gesetzt:', op)
    json.dump(k, open(aus, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

if __name__ == '__main__':
    main(*sys.argv[1:4])
