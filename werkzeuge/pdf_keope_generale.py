"""Keope Gesamt-Preisliste (LISTINO GENERALE, PDF) -> keope/generale.json.

Aufruf: python3 werkzeuge/pdf_keope_generale.py <roh>/keope/generale.pdf <roh>/keope/generale.json
Liest Seite für Seite (pdftotext -layout). Die Smart-Serien stehen in einer eigenen Liste (pdf_keope.py).
EK aus <roh>/konditionen.json (vertraulich, nicht im Repo), Schlüssel "keope":
  k2       [[format, kom, pal], ...]                       Terrassenplatten 20 mm (K2 Nettoliste)
  premium  [[gruppe, format, st_max, kom, pal], ...]       1-cm-Material, gruppe -> premium_gruppen
  premium_gruppen {gruppe: {"serien": [...], "ob": [...]}}
  standard_faktor / standard_regel                         alles andere (z. B. Stückartikel)
"""
import json
import re
import subprocess
import sys
from pathlib import Path

from einordnen import oberflaeche_de, stueck_typ

KOPF = re.compile(r"^\s*([A-Z][A-Z0-9 .'&#;È]+?)\s{3,}(?:EFFETTO|COTTI E RUSTICI|[A-Z]+ [A-Z]+ - [A-Z]+ [A-Z]+ - )")
MASS = re.compile(r"(\d+(?:,\d+)?)\s*[xX]\s*(\d+(?:,\d+)?)(?:\s*[xX]\s*(\d+(?:,\d+)?))?")
FORMAT = re.compile(r"^\s*(.*?)\s*-\s*(\d+(?:,\d+)?)\s*mm\s*-\s*(Rettificato|Non rettificato)")
OB = re.compile(r"^\s{0,20}((?:ULTRAmatt|ULTRAsilky|Natural|Structured|Grip|Lappato|Silky|Glossy|3D|Spazzolato)"
                r"(?: R\d+)?(?: - Grip)?)\s*(Mt)?\s*$")
ZEILE = re.compile(r"^\s*([0-9A-Za-z]{4})\s{2,}([A-Z][A-Z0-9 '.\-/&È]+?)\s{2,}(\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(MQ|PZ|ML|BOX))?(.*)$")
TRIM = re.compile(r"^\s{4,}([A-ZÈ'][A-ZÈ' ]+?)\s{2,}(\d{1,3}(?:\.\d{3})*,\d{2})(?:\s+(PZ|ML))?(.*)$")
OB_DE = {"ultramatt": "matt", "natural": "matt", "structured": "strukturiert", "grip": "strukturiert (Grip)",
         "ultrasilky": "seidenmatt", "silky": "seidenmatt", "lappato": "lappato", "glossy": "glänzend", "3d": "3D",
         "spazzolato": "gebürstet"}


def z(v):
    return float(v.replace(".", "").replace(",", "."))


def fm(a, b):
    a, b = sorted((z(a), z(b)))
    k = lambda v: f"{v:g}".replace(".", ",")
    return f"{k(a)}×{k(b)}"


def serie_norm(s):
    s = s.replace("&#039;", "'").replace("È", "E").replace("PER CORSI", "PERCORSI").strip(" '")
    return s


def ob_de(ob):
    w = ob.split()[0].lower() if ob else ""
    return OB_DE.get(w) or oberflaeche_de(ob)


def main(pdf, ziel):
    k = json.loads((Path(pdf).resolve().parent.parent / 'konditionen.json').read_text())['keope']
    K2 = {f: (kom, pal) for f, kom, pal in k['k2']}
    seiten = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout).group(1))
    texte = [subprocess.run(["pdftotext", "-layout", "-f", str(p), "-l", str(p), pdf, "-"], capture_output=True, text=True).stdout
             for p in range(1, seiten + 1)]
    # Serien aus den Seitenköpfen (für die Zuordnung der Namen, auch im Outdoor-Teil)
    serien = sorted({serie_norm(m.group(1)) for t in texte for l in t.splitlines() if (m := KOPF.match(l))}
                    | {"NOORD", "IKON", "INTERNO 4", "METAL STICK"}, key=len, reverse=True)

    def ek_fuer(serie, f, st, ob, lp, stk):
        if stk:
            return lp * k['standard_faktor'], None, k['standard_regel']
        if st >= 18 and f in K2:
            return K2[f][0], K2[f][1], "K2 Nettopreis 2026 (Terrasse 2 cm)"
        o = ob.split()[0].lower() if ob else ""
        for gruppe, f2, st_max, kom, pal in k['premium']:
            g = k['premium_gruppen'][gruppe]
            if f2 == f and st <= st_max and serie.upper() in g['serien'] and o in g['ob']:
                return kom, pal, "Premium-Nettopreis 2026"
        return lp * k['standard_faktor'], None, k['standard_regel']

    out = []
    for seite, text in enumerate(texte, 1):
        if seite < 3:
            continue
        kopf = None
        trims = "PEZZI SPECIALI" in text
        if seite == 3:
            f = st = None
            ob, extra, pack, einh, typ_text = "", "", None, None, ""
        for zeile in text.splitlines():
            m = KOPF.match(zeile)
            if m:
                kopf = serie_norm(m.group(1))
                continue
            m = FORMAT.match(zeile)
            if m and MASS.search(m.group(1)):
                vor = m.group(1)
                ms = MASS.search(vor)
                f, st = fm(ms.group(1), ms.group(2)), z(m.group(2))
                davor = vor[:ms.start()].strip()
                danach = re.sub(r"\([^)]*\)|\*", "", vor[ms.end():]).strip()
                extra = " ".join(x for x in (davor, danach) if x)
                hoehe = ms.group(3)
                typ_text = f"{extra} {hoehe or ''}".strip()
                ob, pack, einh = "", None, None
                continue
            m = OB.match(zeile)
            if m and f:
                ob = m.group(1)
                continue
            m = ZEILE.match(zeile)
            name = None
            if m and f:
                code, name, preis, um, rest = m.groups()
            elif trims and f and (m := TRIM.match(zeile)):
                name, preis, um, rest = m.groups()
                code = None
            if not name:
                continue
            einh = um or einh or ("PZ" if extra else "MQ")
            zahlen = []
            for w in (rest or "").split():
                if re.match(r"^\d[\d.]*(,\d+)?$", w):
                    zahlen.append(z(w))
                else:
                    break
            if um and zahlen:
                pack = dict(stkrt=zahlen[0], m2krt=zahlen[1] if len(zahlen) > 1 else None,
                            kgkrt=zahlen[2] if len(zahlen) > 2 else None, m2pal=zahlen[3] if len(zahlen) > 3 else None)
            p = pack or {}
            lp = z(preis)
            nm = serie_norm(name.strip())
            if code is None:  # 20-mm-Formteile: gelten für alle 20-mm-Farben der Serie
                serie = re.sub(r"\s*\b(DX|SX)\b.*$", "", nm).strip()
                farbe = "Zubehör " + nm[len(serie):].strip()
            else:
                serie = next((s for s in serien if nm == s or nm.startswith(s + " ")), kopf or "")
                farbe = nm[len(serie):].strip() if nm.startswith(serie) else nm
            if not serie:
                continue
            zusatz = " ".join(re.findall(r"\b(ANG\.?|DX|SX)(?=[\s.]|$)", farbe.upper()))
            farbe = re.sub(r"\s*\b(ANG\.?|DX|SX)(?=[\s.]|$)\.?", " ", farbe, flags=re.I)
            farbe = re.sub(r"^(E\. ?LUX|P\. ?FRAME|P\. ?SMART|P\. ?EXTRA)\s+", "", re.sub(r"\s+", " ", farbe).strip(), flags=re.I) or "Zubehör"
            stk = einh in ("PZ", "ML", "BOX") or bool(extra) or code is None
            stz = int(st) if st == int(st) else st
            ek, pal, regel = ek_fuer(serie, f, stz, ob, lp, stk)
            kgm2 = round(p["kgkrt"] / p["m2krt"], 2) if p.get("kgkrt") and p.get("m2krt") else None
            if stk:
                kgm2 = round(p["kgkrt"] / p["stkrt"], 2) if p.get("kgkrt") and p.get("stkrt") else None
            s_t = serie.title().replace("'", "").replace(" Of ", " of ")
            farbe = re.sub(r"\bGRAY\b", "GREY", farbe, flags=re.I)
            out.append(dict(h="Keope", s=s_t, n=farbe.title(), code=code or f"{s_t[:3].upper()}-{f}-{extra[:12]}", f=f, st=stz,
                            ob=ob_de(ob), ob_orig=ob, lp=lp, ek=round(ek, 2), ek_pal=pal, ek_regel=regel,
                            m2krt=p.get("m2krt"), kgkrt=p.get("kgkrt"), m2pal=p.get("m2pal"), kgm2=kgm2, ab="Sassuolo",
                            bild=None, pdf=None, text=f"{serie} {farbe} {ob}"))
            if stk:
                out[-1].update(e="lfm" if einh == "ML" else "Stk", typ=stueck_typ(f"{typ_text} {zusatz}") if extra else "Zubehör",
                               m2krt=p.get("stkrt"), m2pal=None)
    doppelt, rein = set(), []
    for o in out:  # 20-mm-Platten stehen bei der Serie und im Outdoor-Teil
        key = (o["code"], o["f"], o["st"], o["ob_orig"], o["lp"], o["s"], o["n"])
        if key not in doppelt:
            doppelt.add(key)
            rein.append(o)
    out = rein
    json.dump(out, open(ziel, "w"), ensure_ascii=False)
    from collections import Counter
    print(len(out), "Keope-Formate", Counter(o["s"] for o in out))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
