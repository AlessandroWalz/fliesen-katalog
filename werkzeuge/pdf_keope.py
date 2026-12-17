"""Keope Smart-Preisliste (PDF, mit pdftotext -layout in Text gewandelt) -> keope/smart.json.

Aufruf: python3 werkzeuge/pdf_keope.py <roh>/keope/smart.txt <roh>/keope/smart.json
EK: Contract-Nettopreise bzw. Standardrabatt aus <roh>/konditionen.json (vertraulich, nicht im Repo).
"""
import json
import re
import sys
from pathlib import Path

from einordnen import oberflaeche_de, rutsch, stueck_typ

KOPF = re.compile(r"^\s*([A-Z][A-Z0-9 .]+?)\s{3,}EFFETTO")
FORMAT = re.compile(r"^\s*(\d+(?:,\d+)?x\d+(?:,\d+)?)\*?\s*\([^)]*\)\s*(.*?)\s*-\s*(\d+(?:,\d+)?)\s*mm")
ZEILE = re.compile(r"^\s{0,12}([0-9A-Z]{4,6})\s{2,}([A-Z][A-Z0-9 ]+?)\s{2,}(\d+,\d{2})(?:\s+(MQ|PZ|ML))?(.*)$")


def fm(s):
    a, b = sorted(float(x.replace(",", ".")) for x in s.split("x"))
    z = lambda v: f"{v:g}".replace(".", ",")
    return f"{z(a)}×{z(b)}"


def main(src, ziel):
    k = json.loads((Path(src).resolve().parent.parent / 'konditionen.json').read_text())['keope']
    NETTO = {(f, st): (kom, pal) for f, st, kom, pal in k['netto']}
    CONTRACT = set(k['contract_serien'])
    serie, f, st, ob, extra, pack, einh = None, None, None, "", "", None, None
    out = []
    for zeile in open(src, encoding="utf-8"):
        m = KOPF.match(zeile)
        if m:
            serie = m.group(1).strip()
            continue
        m = FORMAT.match(zeile)
        if m:
            f, extra, st = fm(m.group(1)), m.group(2).strip(), float(m.group(3).replace(",", "."))
            ob, pack, einh = "", None, None
            continue
        if f and not ob and zeile.strip() and not ZEILE.match(zeile) and re.match(r"^\s+[A-Z][a-z]", zeile):
            ob = zeile.strip()
            continue
        m = ZEILE.match(zeile)
        if not (m and f and serie):
            continue
        code, name, preis, um, rest = m.groups()
        einh = um or einh or ("PZ" if extra else "MQ")
        stk = einh != "MQ" or bool(extra)  # Formteile (Sockel, Stufen, Mosaik) je Stück
        zahlen = [float(x.replace(".", "").replace(",", ".")) for x in re.findall(r"\d[\d.]*,?\d*", rest or "")]
        if um and len(zahlen) >= 3:
            pack = dict(m2krt=zahlen[1], kgkrt=zahlen[2], m2pal=zahlen[3] if len(zahlen) > 3 else None, stkrt=zahlen[0])
        lp = float(preis.replace(",", "."))
        stz = int(st) if st == int(st) else st
        nt = NETTO.get((f, stz)) if serie.split()[0] in CONTRACT else None
        if nt:
            ek, pal, regel = nt[0], nt[1], "Contract Nettopreis 2026"
        else:
            ek, pal, regel = lp * k['standard_faktor'], None, k['standard_regel']
        nm = name.strip()
        if nm.upper().startswith(serie.split()[0]) or nm.upper().startswith("DUSTONE"):
            nm = nm.split(None, 1)[1].strip() if " " in nm else nm
        zusatz = " ".join(re.findall(r"\b(ANG\.|DX|SX)", nm.upper()))
        nm = re.sub(r"\s*\b(ANG\.|DX|SX)\b\.?", "", nm, flags=re.I).strip()
        p = pack or {}
        kgm2 = round(p["kgkrt"] / p["m2krt"], 2) if p.get("kgkrt") and p.get("m2krt") else None
        if stk:
            kgm2 = round(p["kgkrt"] / p["stkrt"], 2) if p.get("kgkrt") and p.get("stkrt") else None
        out.append(dict(h="Keope", s=serie.title(), n=nm.title(), code=code, f=f, st=stz, ob=oberflaeche_de(ob.split(" R")[0]),
                        ob_orig=ob, lp=lp, ek=round(ek, 2), ek_pal=pal, ek_regel=regel, m2krt=p.get("m2krt"),
                        kgkrt=p.get("kgkrt"), m2pal=p.get("m2pal"), kgm2=kgm2, ab="Sassuolo", bild=None, pdf=None,
                        text=f"{serie} {nm} {ob}"))
        if stk:
            out[-1].update(e="Stk", typ=stueck_typ(f"{extra} {zusatz}") if extra else "Zubehör", m2krt=p.get("stkrt"), m2pal=None, ek_pal=None,
                           ek=round(lp * k['standard_faktor'], 2), ek_regel=k['standard_regel'])
    json.dump(out, open(ziel, "w"), ensure_ascii=False)
    print(len(out), "Keope-Formate", sorted({(o["s"]) for o in out}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
