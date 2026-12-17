"""Mirage Listino prezzi 2026 (PDF mit Preis-Tabellen) -> mirage/listino.json.

Aufruf: python3 werkzeuge/pdf_mirage.py <roh>/mirage/listino.pdf <roh>/mirage/listino.json

Tabellenaufbau je Serie: Kopfzeile mit Formaten (600x600 ...), darunter Stärke und Oberfläche,
je Farbe zwei Preiszeilen: P = palettiert, S = spallettiert (unter 1 Palette).
VK = S-Preis (Listenpreis unter 1 Palette). EK-Faktor aus <roh>/konditionen.json (vertraulich, nicht im Repo).
"""
import json
import re
import sys
from pathlib import Path
from statistics import median

import pdfplumber

from einordnen import oberflaeche_de, stueck_typ

PREIS = re.compile(r"^\d{1,4}(?:\.\d{3})*,\d{2}$")
FORMAT = re.compile(r"^(\d{2,4})x(\d{2,4}(?:,\d)?)\*?$")
OB = {"NAT": "matt", "SP": "gebürstet", "ST": "strukturiert", "LUC": "poliert", "LAPP": "lappato", "SLK": "seidenmatt",
      "GP": "Grip", "RG": "gerillt", "WAX": "gewachst", "RD": "Radiale", "BUR": "getrommelt", "ANTIQUE": "antik", "SKETCH": "Sketch"}


def zahl(s):
    return float(s.replace(".", "").replace(",", "."))


def cm(a, b):
    a, b = sorted((float(a.replace(",", ".")) / 10, float(b.replace(",", ".")) / 10))
    z = lambda v: f"{v:g}".replace(".", ",")
    return f"{z(a)}×{z(b)}"


def seite(p):
    ws = p.extract_words(x_tolerance=6, y_tolerance=2, extra_attrs=["size"])
    for i, w in enumerate(ws):
        w["i"] = i
        w["xm"] = (w["x0"] + w["x1"]) / 2
    preise = [w for w in ws if PREIS.match(w["text"]) and any(
        v["text"].startswith("/mq") and abs(v["top"] - w["top"]) < 3 and 0 <= v["x0"] - w["x1"] < 12 for v in ws)]
    kopf = [w for w in ws if FORMAT.match(w["text"])]
    gross = [w for w in ws if w["size"] >= 13 and re.match(r"^[A-Z0-9][A-Z0-9.\-_/™]*$", w["text"])]
    out = []
    for pr in preise:
        # P/S-Label: das nächste links in derselben Zeile (gilt für alle Formatspalten der Tabelle)
        lab = [w for w in ws if w["text"] in ("P", "S") and abs(w["top"] - pr["top"]) < 3 and 0 < pr["x0"] - w["x1"] < 1400]
        einzel = None
        if not lab:
            # Zeile ohne P/S (Dekore, Slabs mit nur einem Preis): Name steht links vor dem ersten Preis der Zeile
            # von rechts nach links: erst die Preise dieser Tabelle, dann der Name, dann (falls da) die Nachbartabelle
            zeile = sorted([w for w in ws if abs(w["top"] - pr["top"]) < 3 and w["x1"] <= pr["x0"]], key=lambda w: -w["x0"])
            ist_wert = lambda w: PREIS.match(w["text"]) or w["text"] in ("—", "-", "*", "**") or w["text"].startswith("/")
            i = 0
            while i < len(zeile) and ist_wert(zeile[i]):
                i += 1
            einzel = []
            while i < len(zeile) and not ist_wert(zeile[i]) and (not einzel or einzel[-1]["x0"] - zeile[i]["x1"] < 40):
                einzel.append(zeile[i]); i += 1
            einzel = [w for w in einzel[::-1] if not re.match(r"^(Tutti|colori|All|colors|Kg/|pz/|mq/)", w["text"])]
            erst = einzel[-1]["x1"] + 8 if einzel else pr["x0"]
            if not einzel or not re.search(r"[A-Za-z]{3,}", " ".join(w["text"] for w in einzel)):
                continue
            lab = dict(text="S", x0=erst - 2, x1=erst - 1, top=pr["top"])
        else:
            lab = max(lab, key=lambda w: w["x1"])
        k = [h for h in kopf if h["top"] < pr["top"] and abs(h["xm"] - pr["xm"]) < 32]
        if not k:
            continue
        h = max(k, key=lambda w: w["top"])
        zw = [w for w in ws if h["top"] < w["top"] < pr["top"] - 4 and abs(w["xm"] - h["xm"]) < 34]
        st = None
        for a, b in zip(zw, zw[1:]):
            if b["text"] == "mm" and re.match(r"^\d+(,\d+)?$", a["text"]):
                st = zahl(a["text"]) if "," in a["text"] else int(a["text"])
                break
        mmrow = [w for w in zw if w["text"] == "mm"]
        ob_t = [w["text"] for w in zw if w["text"] in OB or w["text"] in ("SQ",)]
        # Farbe: Wörter links vom P/S-Label, zwischen P- und S-Zeile
        top = pr["top"]
        nachbar = [] if einzel is not None else [w for w in ws if w["text"] in ("P", "S") and abs(w["x0"] - lab["x0"]) < 3 and abs(w["top"] - top) < 14 and w is not lab]
        rng = (min([top] + [w["top"] for w in nachbar]) - 3, max([top] + [w["top"] for w in nachbar]) + 3)
        name_w = einzel if einzel is not None else [w for w in ws if rng[0] <= w["top"] <= rng[1] and lab["x0"] - 190 < w["x0"] < lab["x0"] - 4]
        # senkrechte Einzelbuchstaben (z. B. Regea "R A G U S A") und "/mq" gehören nicht zum Namen
        name_w = [w for w in name_w if not re.match(r"^([A-Za-z]|/mq)$", w["text"], re.I)]
        name = " ".join(w["text"] for w in sorted(name_w, key=lambda w: w["x0"]))
        if not name or "colori" in name.lower():
            continue
        ser = [g for g in gross if abs(g["top"] - h["top"]) < 14 and g["x0"] < h["x0"]]
        if not ser:
            ser = [g for g in gross if g["top"] < h["top"] and h["top"] - g["top"] < 400 and g["x0"] < h["x0"] and h["x0"] - g["x0"] < 700]
            ser = [max(ser, key=lambda g: g["top"])] if ser else []
        if ser:
            zeile = [g for g in gross if abs(g["top"] - ser[-1]["top"]) < 3 and g["x0"] < h["x0"]]
            serie = " ".join(g["text"] for g in sorted(zeile, key=lambda g: g["x0"]))
        else:
            serie = "?"
        fa, fb = FORMAT.match(h["text"]).groups()
        out.append(dict(serie=serie, name=name, f=cm(fa, fb), st=st, ob=" ".join(ob_t), art=lab["text"], preis=zahl(pr["text"]),
                        kx=round(h["xm"]), ktop=round(h["top"]), top=round(top)))
    # Verpackung: Zeilen "mq/scatola" und "Kg/scatola" unter der Tabelle, Werte je Formatspalte
    pack = {}
    for lab in [w for w in ws if w["text"].lower() in ("mq/scatola", "kg/scatola", "pz/scatola")]:
        feld = {"mq/scatola": "m2krt", "kg/scatola": "kgkrt", "pz/scatola": "stkrt"}[lab["text"].lower()]
        for v in ws:
            if abs(v["top"] - lab["top"]) < 3 and v["x0"] > lab["x1"] + 20 and re.match(r"^\d+(,\d+)?$", v["text"]):
                k = [h for h in kopf if h["top"] < lab["top"] and abs(h["xm"] - v["xm"]) < 40]
                if k:
                    h = max(k, key=lambda w: w["top"])
                    pack.setdefault((round(h["xm"]), round(h["top"])), {})[feld] = zahl(v["text"])
    for z in out:
        z.update(pack.get((z["kx"], z["ktop"]), {}))
    return out


FORMAT_STK = re.compile(r"^(\d{2,4})x(\d{2,4}(?:,\d)?)\*?$")
CODE = re.compile(r"\b([A-Z]{2})\s?(\d{2})\b")


def stueck_seite(p):
    """Stückartikel (Preise "/pz"): Sockel, Stufen, Mosaike, Dekore. Zeile = Farbe, "Tutti i colori" oder Farbcodes."""
    ws = p.extract_words(x_tolerance=6, y_tolerance=2, extra_attrs=["size"])
    for w in ws:
        w["xm"] = (w["x0"] + w["x1"]) / 2
    kopf = [w for w in ws if FORMAT_STK.match(w["text"])]
    gross = [w for w in ws if w["size"] >= 13 and re.match(r"^[A-Z0-9][A-Z0-9.\-_/™ÔÖ]*$", w["text"])]
    ist_wert = lambda w: PREIS.match(w["text"]) or w["text"] in ("—", "-", "*", "**") or w["text"].startswith("/")
    out = []
    for pr in ws:
        if not PREIS.match(pr["text"]) or not any(v["text"].startswith("/pz") and abs(v["top"] - pr["top"]) < 3
                                                   and 0 <= v["x0"] - pr["x1"] < 12 for v in ws):
            continue
        k = [h for h in kopf if h["top"] < pr["top"] and abs(h["xm"] - pr["xm"]) < 40 and pr["top"] - h["top"] < 300]
        if not k:
            continue
        h = max(k, key=lambda w: w["top"])
        # Bezeichnung über dem Format (Battiscopa, Gradino A, Mosaico 36T ...)
        ueber = [w for w in ws if 0 < h["top"] - w["top"] < 40 and abs(w["xm"] - h["xm"]) < 50 and not FORMAT_STK.match(w["text"])
                 and not re.match(r"^\(.*\)$|^\d", w["text"])]
        z0 = max([w["top"] for w in ueber], default=None)
        typ_w = [w for w in ueber if z0 is not None and z0 - w["top"] < 12]
        typ = " ".join(w["text"] for w in sorted(typ_w, key=lambda w: w["x0"]))
        zw = [w for w in ws if h["top"] < w["top"] < pr["top"] - 2 and abs(w["xm"] - h["xm"]) < 40]
        st = None
        for a, b in zip(zw, zw[1:]):
            if b["text"] == "mm" and re.match(r"^\d+(,\d+)?$", a["text"]):
                st = zahl(a["text"]) if "," in a["text"] else int(a["text"])
        ob = " ".join(w["text"] for w in zw if w["text"].split("/")[0] in OB or w["text"] in ("NAT/SP",))
        # Zeilenbeschriftung links: erst Preise überspringen, dann Text sammeln
        zeile = sorted([w for w in ws if abs(w["top"] - pr["top"]) < 3 and w["x1"] <= pr["x0"]], key=lambda w: -w["x0"])
        i = 0
        while i < len(zeile) and ist_wert(zeile[i]):
            i += 1
        lab = []
        while i < len(zeile) and not ist_wert(zeile[i]) and (not lab or lab[-1]["x0"] - zeile[i]["x1"] < 40):
            lab.append(zeile[i]); i += 1
        label = " ".join(w["text"] for w in lab[::-1]).replace("*", "").strip()
        if not label:
            continue
        ser = [g for g in gross if g["top"] < pr["top"] and pr["top"] - g["top"] < 700 and g["x0"] < pr["x0"] and pr["x0"] - g["x0"] < 900]
        serie = ""
        if ser:
            g0 = max(ser, key=lambda g: (g["top"], g["x0"]))
            serie = " ".join(g["text"] for g in sorted([g for g in gross if abs(g["top"] - g0["top"]) < 3 and g["x0"] < pr["x0"]], key=lambda g: g["x0"]))
        fa, fb = FORMAT_STK.match(h["text"]).groups()
        pack = None
        for v in ws:
            if v["text"].lower().startswith("pz/scatola") and v["top"] > pr["top"] and v["top"] - pr["top"] < 120:
                n = [w for w in ws if abs(w["top"] - v["top"]) < 3 and abs(w["xm"] - pr["xm"]) < 30 and re.match(r"^\d+$", w["text"])]
                if n:
                    pack = int(n[0]["text"]); break
        out.append(dict(serie=serie, label=label, typ=typ, f=cm(fa, fb), st=st, ob=ob, preis=zahl(pr["text"]), stkrt=pack,
                        top=round(pr["top"]), x=round(pr["xm"])))
    return out


def stueckartikel(pdf_pfad, roh, out, faktor, regel):
    """Stückpreise je Serie/Farbe. "Tutti i colori" gilt für alle Farben der Serie, Farbcodes nur für diese Farben."""
    nach_code = {o["code"].split("-")[0]: (o["s"], o["n"]) for o in out}
    farben = {}
    for o in out:
        farben.setdefault(o["s"], {})[o["code"].split("-")[0]] = o["n"]
    # Lage der m²-Tabellen je Seite: daraus die Serie eines Stückpreises (die Tabelle darüber, gleiche Seitenhälfte)
    lage = {}
    for z in roh:
        m = re.search(r"([A-Z]{2})\s?(\d{2}[A-Z]?)$", z["name"])
        if m and (m.group(1) + m.group(2)) in nach_code:
            lage.setdefault(z["seite"], []).append((z["top"], z["kx"], nach_code[m.group(1) + m.group(2)][0]))
    stk = []
    with pdfplumber.open(pdf_pfad) as pdf:
        for i, p in enumerate(pdf.pages):
            for z in stueck_seite(p):
                z["seite"] = i + 1
                stk.append(z)
    EIGENE = {"EW": "Easyway", "NG": "Nagomi", "MD": "Mand", "RF": "Reflet"}  # Serien nur mit Stückpreisen
    res, schon = [], set()
    for z in stk:
        lab = z["label"]
        if len(re.findall(r"[A-Za-z]", lab)) < 2 or re.search(r"/|sqm|kg|pcs|box|pallet|scatol|superficie|spessore|finish|thickness|^st sq$", lab, re.I):
            continue
        fremd = [a for a, b in CODE.findall(lab.upper()) if a in EIGENE]
        alle_farben = re.search(r"colou?r", lab, re.I)
        if ("INDOMITA" in z["serie"].upper() and not alle_farben and not CODE.search(lab.upper())) or fremd:
            s_ = "Indomita" if not fremd else EIGENE[fremd[0]]
            name = re.sub(r"\b[A-Z]{2}\s?\d{2}\b", "", lab).replace("+", " ").strip().title() or "Mix " + lab.replace(" ", "")
            z["ziele"] = [(s_, name, re.sub(r"[^A-Z0-9]", "", lab.upper())[:10])]
        codes = [a + b for a, b in CODE.findall(lab.upper()) if a + b in nach_code]
        kand = [(t, x, s) for t, x, s in lage.get(z["seite"], []) if t < z["top"] and abs(x - z["x"]) < 650]
        serie = max(kand)[2] if kand else None
        if z.get("ziele"):
            ziele = z["ziele"]
        elif codes:
            ziele = [nach_code[c] + (c,) for c in codes]
        elif "color" in z["label"].lower() or "colori" in z["label"].lower():
            if not serie:
                continue
            ziele = [(serie, n, c) for c, n in farben.get(serie, {}).items()]
        else:
            if not serie:
                continue
            name = re.sub(r"\s+", " ", z["label"]).strip().title()
            ziele = [(serie, name, re.sub(r"[^A-Z0-9]", "", name.upper())[:8])]
        typ = stueck_typ(z["typ"])
        if typ == "Formteil" and z["typ"]:
            typ = z["typ"].replace("Codice ", "").title()
        obs = [OB.get(o.split("/")[0], o) for o in z["ob"].split()] or [""]
        for s_, n_, c_ in ziele:
            for ob in dict.fromkeys(obs):
                key = (s_, n_, typ, z["f"], ob)
                if key in schon:
                    continue
                schon.add(key)
                res.append(dict(h="Mirage", s=s_, n=n_, code=f"{c_}-{typ.replace(' ', '')}-{z['f']}", f=z["f"], st=z["st"],
                                ob=ob or "matt", ob_orig=z["ob"], lp=z["preis"], ek=round(z["preis"] * faktor, 2), ek_pal=None,
                                ek_regel=regel, m2krt=z["stkrt"], platte=False, kgkrt=None, m2pal=None, kgm2=None, ab="Sassuolo",
                                bild=None, pdf=None, text=f"{z['typ']} {z['label']}", e="Stk", typ=typ))
    print(len(stk), "Stückpreise ->", len(res), "Mirage-Stückartikel")
    return res


def main(src, ziel):
    k = json.loads((Path(src).resolve().parent.parent / 'konditionen.json').read_text())['mirage']
    FAKTOR = k['faktor']
    roh = []
    with pdfplumber.open(src) as pdf:
        for i, p in enumerate(pdf.pages):
            for z in seite(p):
                z["seite"] = i + 1
                roh.append(z)
    # P und S je Farbe/Format/Oberfläche zusammenführen
    gruppen = {}
    for z in roh:
        m = re.match(r"^(.*?)\s+([A-Z]{2}\s?\d{2}[A-Z]?)$", z["name"])
        name, code = (m.group(1), m.group(2).replace(" ", "")) if m else (z["name"], "")
        key = (z["seite"], z["serie"], name, z["f"], z["st"], z["ob"], z["kx"])
        g = gruppen.setdefault(key, dict(serie=z["serie"], name=name, code=code, f=z["f"], st=z["st"], ob=z["ob"]))
        for feld in ("m2krt", "kgkrt", "stkrt"):
            if z.get(feld):
                g[feld] = z[feld]
        g[z["art"]] = z["preis"]
    # Serie über das Farbkürzel (z. B. QR02 -> Quarziti 2.0) absichern
    bekannt = ["ELYSIAN TRAVERTINI", "QUARZITI 2.0", "JEWELS 2.0", "NAU 2.0", "NA.ME", "CLAY", "DIJON", "EASYWAY", "ELYSIAN",
               "GLOCAL", "INDOMITA", "IZUMI", "JURUPA", "KAO", "LEMMY", "LINEA", "MAND", "NAGOMI", "NORR", "OLTRENERO", "ONYCE",
               "OUDH", "PAPIER", "PLUMAGE", "RECONCRETE", "REFLET", "REGEA", "RESTONE", "RIVEN", "SIGNATURE", "TERRAE",
               "MOTLEY", "ZAHARA", "MALL", "NOON", "EVO_2/E", "EVO_3/E", "NÖRIVEN"]
    from collections import Counter, defaultdict
    stimmen = defaultdict(Counter)
    for g in gruppen.values():
        su = g["serie"].upper().replace("™", "")
        treffer = [b for b in bekannt if b in su]
        if len(treffer) == 1 and g["code"]:
            stimmen[re.sub(r"\d.*", "", g["code"])][treffer[0]] += 1
    for g in gruppen.values():
        pre = re.sub(r"\d.*", "", g["code"]) if g["code"] else ""
        fest = {"IZ": "IZUMI", "MT": "MOTLEY", "RR": "NÖRIVEN", "ON": "ONYCE", "PM": "PLUMAGE", "TA": "TERRAE",
                "EY": "ELYSIAN", "NV": "NORR", "RF": "REFLET"}
        if pre in fest:
            g["serie"] = fest[pre]
        elif pre in stimmen:
            g["serie"] = stimmen[pre].most_common(1)[0][0]
        else:
            su = g["serie"].upper()
            treffer = [b for b in bekannt if b in su]
            g["serie"] = treffer[0] if treffer else g["serie"]
    # Dekore ohne Farbcode: Serie der ersten Fundstelle (Big-Slab-Übersichten wiederholen sie unter anderer Überschrift)
    erste = {}
    for (seite_nr, *_), g in sorted(gruppen.items(), key=lambda kv: kv[0][0]):
        if not g["code"]:
            erste.setdefault(g["name"].lower(), g["serie"])
    for g in gruppen.values():
        if not g["code"]:
            g["serie"] = erste[g["name"].lower()]
    out = []
    schon = set()  # gleiche Farbe/Format/Stärke/Oberfläche mehrfach in der Liste: es gilt die erste Seite der Serie
    for g in gruppen.values():
        # fehlt m²/Karton: aus Stück/Karton rechnen, Großformate werden je Platte verkauft
        a, b = (float(v.replace(",", ".")) for v in g["f"].split("×"))
        if not g.get("m2krt"):
            if g.get("stkrt"):
                g["m2krt"] = round(g["stkrt"] * a * b / 10000, 3)
            elif a * b >= 120 * 240:
                g["m2krt"], g["platte"] = round(a * b / 10000, 3), True
        s, p = g.get("S"), g.get("P")
        lp = s or p
        if not re.search(r"[A-Za-z]{3,}", g["name"]):
            continue
        if not g["code"] and g["name"]:
            g["code"] = re.sub(r"[^A-Z0-9]", "", g["name"].upper())[:10]
        if not lp or not g["st"] or not g["code"] or g["serie"] in ("?",) or "NAT R10" in g["serie"].upper():
            continue
        doppelt = (g["serie"], g["code"], g["f"], g["st"], g["ob"])
        if doppelt in schon:
            continue
        schon.add(doppelt)
        serie = re.sub(r"\s*-\s*\d+\s*MM$", "", g["serie"].replace("™", "")).replace("_", " ").title().replace("Evo 2/E", "Evo2/E")
        ob_k = g["ob"].replace("SQ", "").split()
        out.append(dict(h="Mirage", s=serie, n=g["name"].title(), code=g["code"] + "-" + g["f"] + "-" + str(g["st"]) + "-" + "".join(ob_k),
                        f=g["f"], st=g["st"], ob=", ".join(OB.get(o, o) for o in ob_k) or "matt", ob_orig=g["ob"], lp=lp,
                        ek=round(lp * FAKTOR, 2), ek_pal=round(p * FAKTOR, 2) if p else None,
                        ek_regel=k["regel"], m2krt=g.get("m2krt"), platte=g.get("platte", False), kgkrt=g.get("kgkrt"), m2pal=None,
                        kgm2=round(g["kgkrt"] / g["m2krt"], 2) if g.get("kgkrt") and g.get("m2krt") else None,
                        ab="Sassuolo", bild=None, pdf=None, text=g["ob"]))
    out += stueckartikel(pdf_pfad=src, roh=roh, out=out, faktor=FAKTOR, regel=k["regel"])
    json.dump(out, open(ziel, "w"), ensure_ascii=False)
    print(len(roh), "Preise,", len(out), "Mirage-Formate,", len({(o["s"], o["n"]) for o in out}), "Farben")
    print(sorted({o["s"] for o in out}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
