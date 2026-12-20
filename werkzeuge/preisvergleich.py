#!/usr/bin/env python3
"""Änderungsliste zwischen zwei Katalog-Ständen (vor dem Livegang einer neuen Preisliste prüfen).

Aufruf:
  python3 -I werkzeuge/preisvergleich.py <alt/katalog.json> <neu/katalog.json> <ausgabe-ordner> [--grenze 15]

Schreibt in den Ausgabe-Ordner:
  aenderungen.csv   alle Änderungen (Semikolon, Excel-tauglich, UTF-8 mit BOM)
  aenderungen.html  Übersicht zum Durchsehen: auffällige Änderungen (> Grenze %) oben, rot markiert
Gleich bleibt ein Format, wenn Fliese (id), Format, Stärke, Oberfläche und Artikelnummer gleich sind.
"""
import csv, html, json, os, sys


def schluessel(t, f):
    return (t['id'], f.get('code') or '', f.get('f'), f.get('st'), f.get('ob') or '')


def name(t):
    s, n = t.get('s', ''), t.get('n', '')
    return n if n.startswith(s) else f'{s} {n}'.strip()


def formate(kat):
    aus = {}
    for t in kat.get('fliesen', []):
        for f in t.get('fm', []):
            aus[schluessel(t, f)] = (t, f)
    return aus


def proz(a, b):
    if not a or b is None:
        return None
    return round((b - a) / a * 100, 1)


def vergleiche(alt, neu, grenze):
    a, n = formate(alt), formate(neu)
    zeilen = []
    for k in sorted(set(a) | set(n)):
        ta, fa = a.get(k, (None, None))
        tn, fn = n.get(k, (None, None))
        t = tn or ta
        basis = {'Hersteller': t.get('h', ''), 'Fliese': name(t), 'Artikel': k[1], 'Format': k[2],
                 'Stärke': k[3], 'Oberfläche': k[4], 'Einheit': (fn or fa).get('e') or 'm²'}
        if fa is None:
            zeilen.append({**basis, 'Art': 'neu', 'VK alt': '', 'VK neu': fn.get('vk'), 'VK %': '',
                           'EK alt': '', 'EK neu': fn.get('ek'), 'EK %': '', 'auffällig': ''})
            continue
        if fn is None:
            zeilen.append({**basis, 'Art': 'entfällt', 'VK alt': fa.get('vk'), 'VK neu': '', 'VK %': '',
                           'EK alt': fa.get('ek'), 'EK neu': '', 'EK %': '', 'auffällig': 'ja'})
            continue
        vk, ek = proz(fa.get('vk'), fn.get('vk')), proz(fa.get('ek'), fn.get('ek'))
        if fa.get('vk') == fn.get('vk') and fa.get('ek') == fn.get('ek'):
            continue
        auff = any(p is not None and abs(p) > grenze for p in (vk, ek)) or (fn.get('ek') is None) != (fa.get('ek') is None)
        zeilen.append({**basis, 'Art': 'Preis', 'VK alt': fa.get('vk'), 'VK neu': fn.get('vk'), 'VK %': '' if vk is None else vk,
                       'EK alt': fa.get('ek'), 'EK neu': fn.get('ek'), 'EK %': '' if ek is None else ek,
                       'auffällig': 'ja' if auff else ''})
    return zeilen


SPALTEN = ['Art', 'auffällig', 'Hersteller', 'Fliese', 'Artikel', 'Format', 'Stärke', 'Oberfläche', 'Einheit',
           'VK alt', 'VK neu', 'VK %', 'EK alt', 'EK neu', 'EK %']


def zahl(v):
    return str(round(v, 2)).replace('.', ',') if isinstance(v, float) else ('' if v is None else str(v))


def schreibe(zeilen, ordner, grenze):
    os.makedirs(ordner, exist_ok=True)
    with open(os.path.join(ordner, 'aenderungen.csv'), 'w', newline='', encoding='utf-8-sig') as d:
        w = csv.writer(d, delimiter=';')
        w.writerow(SPALTEN)
        for z in zeilen:
            w.writerow([zahl(z[s]) for s in SPALTEN])
    zaehl = {a: sum(1 for z in zeilen if z['Art'] == a) for a in ('neu', 'entfällt', 'Preis')}
    auff = [z for z in zeilen if z['auffällig']]
    rest = [z for z in zeilen if not z['auffällig']]

    def tabelle(liste):
        kopf = ''.join(f'<th>{html.escape(s)}</th>' for s in SPALTEN if s != 'auffällig')
        rows = []
        for z in liste:
            zellen = ''.join(f'<td>{html.escape(zahl(z[s]))}</td>' for s in SPALTEN if s != 'auffällig')
            rows.append(f'<tr class="{"rot" if z["auffällig"] else ""}">{zellen}</tr>')
        return f'<table><tr>{kopf}</tr>{"".join(rows)}</table>'

    seite = f"""<!DOCTYPE html><html lang="de"><meta charset="utf-8"><title>Preisliste: Änderungen</title>
<style>body{{font:14px system-ui;margin:24px}}table{{border-collapse:collapse;margin:8px 0 24px}}td,th{{border:1px solid #ccc;padding:3px 6px;text-align:left}}
tr.rot td{{background:#fde4e1}}th{{background:#eee;position:sticky;top:0}}</style>
<h1>Preisliste: Änderungen</h1>
<p>{zaehl['Preis']} Preisänderungen, {zaehl['neu']} neue Formate, {zaehl['entfällt']} entfallen. Auffällig = mehr als {grenze} % oder entfallen: {len(auff)}.</p>
<h2>Auffällig ({len(auff)})</h2>{tabelle(auff)}
<h2>Übrige Änderungen ({len(rest)})</h2>{tabelle(rest)}</html>"""
    with open(os.path.join(ordner, 'aenderungen.html'), 'w', encoding='utf-8') as d:
        d.write(seite)
    return zaehl, len(auff)


def main(argv):
    if len(argv) < 4:
        print(__doc__)
        return 2
    grenze = 15.0
    if '--grenze' in argv:
        grenze = float(argv[argv.index('--grenze') + 1])
    alt = json.load(open(argv[1], encoding='utf-8'))
    neu = json.load(open(argv[2], encoding='utf-8'))
    zeilen = vergleiche(alt, neu, grenze)
    zaehl, auff = schreibe(zeilen, argv[3], grenze)
    print(f"Preis {zaehl['Preis']}, neu {zaehl['neu']}, entfällt {zaehl['entfällt']}, auffällig {auff}")
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
