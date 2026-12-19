"""Baut katalog.json aus den Lieferanten-Preislisten (Ordner "MW Fliesen-Katalog" in OneDrive).

Aufruf:  python3 werkzeuge/import_katalog.py <ordner-mit-rohdaten> <ziel/katalog.json>

Rohdaten-Ordner (Kopien aus OneDrive, kommen NIE ins Repo):
  ariostea/listino.xlsx        LISTINO DE dal 1.6.2026
  gazzini/listino.xlsx         LISTINO 2026 NEU
  gazzini/nettoliste.xlsx      NETTOLISTE DE-AT 2026 NEU
  keope/*.json, mirage/*.json  aus den PDFs vorbereitet (siehe pdf_*.py)
  nummern/musterfliesen.xlsx   Übersicht Musterfliesen A142
  nummern/terrassen.xlsx       Terrassenplatten Übersicht

Regeln:
- VK = offizieller Listenpreis des Herstellers. LISTE_IST_NETTO entscheidet, ob für brutto noch 19 % dazukommen.
- EK = Kommissionspreis (< Palette) netto aus den Konditionen 2026, ek_pal = Palettenpreis wenn bekannt.
"""
from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

import openpyxl

from einordnen import farbe, optik, oberflaeche_de, rutsch, stueck_typ

KOND: dict = {}  # Konditionen und Frachtpreise aus <roh>/konditionen.json (vertraulich, nicht im Repo)
import nummern as nummern_mod
import outdoor_zuordnen

MWST = 1.19
LISTE_IST_NETTO = {"Ariostea": True, "Gazzini": True, "Keope": True, "Mirage": True}


def zahl(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace("€", "").replace(" ", "")
    if not s or s in {"-", "A.P."}:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def fmt(s: str) -> str:
    """'120X60' -> '60×120' (kleinere Seite zuerst, wie im Handel üblich)."""
    s = str(s).strip().upper().replace(" ", "").replace("CM", "")
    m = re.match(r"^(\d+(?:[.,]\d+)?)[X/](\d+(?:[.,]\d+)?)$", s)
    if not m:
        return s.replace("X", "×")
    a, b = (float(x.replace(",", ".")) for x in m.groups())
    a, b = sorted((a, b))
    z = lambda x: (f"{x:g}").replace(".", ",")
    return f"{z(a)}×{z(b)}"


def titel(s: str) -> str:
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    klein = {"di", "de", "del", "della", "e", "d'"}
    w = [x.capitalize() if x.lower() not in klein else x.lower() for x in s.split(" ")]
    return " ".join(w).replace("Full Body", "Full Body")


def r2(x):
    return None if x is None else round(x + 1e-9, 2)


# ---------------------------------------------------------------- Ariostea
def ariostea_ek(lp: float, serie: str, fm: str, st: int) -> tuple[float, float | None, str]:
    """EK netto (< Palette) und Palettenpreis nach den Ariostea-Konditionen (Zahlen in konditionen.json)."""
    k = KOND["ariostea"]
    s = serie.upper()
    for r in k["sonder"]:
        if (s in r["serien"] or any(s.startswith(x) for x in r.get("beginnt", []))) and (r.get("st") in (None, st)) \
                and (r.get("format_enthaelt") in (None,) or r["format_enthaelt"] in fm) and (r.get("format") in (None, fm)):
            ek = r["kom"] if "kom" in r else lp * r["kom_faktor"] if "kom_faktor" in r else lp * k["standard_faktor"]
            pal = r.get("pal") if "pal" in r else lp * r["pal_faktor"] if "pal_faktor" in r else None
            return ek, pal, r["regel"]
    return lp * k["standard_faktor"], None, k["standard_regel"]


# m²-Artikel der Ariostea-Liste ("product description") und Zusatz zum Namen; Stückartikel (Sockel, Stufen) fehlen noch
ARIOSTEA_DESC = {"": "", "cm2": "", "6mm": "", "6 mm": "", "mc": "", "pn": "", "pn cm2": "",
                 "block a": " Block A", "block b": " Block B", "decoro stilo": " Dekor Stilo", "decoro tessura": " Dekor Tessura"}


def ariostea(pfad: Path) -> list[dict]:
    wb = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    zeilen = list(wb.worksheets[0].iter_rows(values_only=True))
    k = {str(n).strip(): i for i, n in enumerate(zeilen[0]) if n}
    i_pdf = k["pdf"]
    out = []
    for r in zeilen[1:]:
        desc = str(r[k["product description"]] or "").strip().lower()
        stk = r[k["UM"]] == "PZ" and "NOT MANAGED" not in str(r[k["collection"]])
        if not stk and (r[k["UM"]] != "MQ" or desc not in ARIOSTEA_DESC):
            continue
        lp = zahl(r[k["price"]])
        if not lp:
            continue
        serie = str(r[k["collection"]]).strip()
        if "NOT MANAGED" in serie:
            continue
        st = int(r[k['thickness "mm"']] or 0)
        f = fmt(r[k['size"cm"']])
        ek, pal, regel = ariostea_ek(lp, serie, f, st)
        if stk:
            # Stückartikel (Sockel, Stufen): Farbe aus "product name", sonst aus der Beschreibung ("7X60 BATT.BALANCE IVORY")
            pn = r[k["product name"]] or re.sub(r"^\S+\s+\S*?\.?" + re.escape(serie.split()[0]) + r"\s*", "", str(r[k["description"]] or ""), flags=re.I)
            name = titel(pn)
        else:
            name = titel(r[k["product name"]]) + ARIOSTEA_DESC[desc]
        ob_it = str(r[k["surfaces OLD"]] or "").strip()
        out.append(dict(
            h="Ariostea", s=titel(serie.replace("ULTRA ", "Ultra ")), n=name, code=str(r[k["code"]]),
            f=f, st=st, ob=oberflaeche_de(ob_it, r[k["surfaces NEW"]]), ob_orig=ob_it, lp=r2(lp),
            ek=r2(ek), ek_pal=r2(pal), ek_regel=regel,
            m2krt=zahl(r[k["mq/box"]]), kgkrt=zahl(r[k["kg/box"]]), m2pal=zahl(r[k["mq/pall"]]) or None,
            kgm2=r2(zahl(r[k["kg/UM"]])), ab="Vetschau" if r[k["LAGER"]] == "VETSCHAU" else "Sassuolo",
            bild=r[k["image"]] if str(r[k["image"]] or "").startswith("http") and not str(r[k["image"]]).lower().endswith(".pdf") else None,
            pdf=r[i_pdf] if str(r[i_pdf] or "").startswith("http") else None,
            text=str(r[k["description"]] or ""),
        ))
        if stk:
            z, st_box = out[-1], zahl(r[k["pcs/box"]])
            z.update(e="Stk", typ=stueck_typ(desc or "battiscopa"), m2krt=st_box, m2pal=None,
                     kgm2=r2(zahl(r[k["kg/box"]]) / st_box) if st_box and zahl(r[k["kg/box"]]) else None)
    return out


# ---------------------------------------------------------------- Gazzini
def g_norm(s):
    return re.sub(r"[^A-Z0-9]", "", str(s).upper().replace("REKT", "").replace("RETT", ""))


def gazzini_netto(pfad: Path) -> dict:
    wb = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    netto = {}
    for ws in wb.worksheets:
        for r in ws.iter_rows(values_only=True):
            v = [c for c in r if c is not None]
            if len(v) >= 5 and str(v[2]).upper() in {"QM", "MQ"} and zahl(v[3]) is not None:
                netto.setdefault((g_norm(ws.title), fmt(v[0])), []).append(
                    (str(v[1]).upper(), zahl(v[3]), zahl(v[4])))
    return netto


def gazzini(pfad: Path, netto_pfad: Path) -> list[dict]:
    netto = gazzini_netto(netto_pfad)
    wb = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    out = []
    for ws in wb.worksheets:
        serie, st, mit_farbe = ws.title.strip(), 9, False
        for r in ws.iter_rows(values_only=True):
            v = [c for c in r if c is not None]
            if not v:
                continue
            # Stückartikel (PZ = Stück, ML = laufender Meter): Werte nach Spalten (EURO, PZ/SC, MQ/SC, KG/SC)
            einh = next((str(c).strip() for c in v[:9] if isinstance(c, str) and str(c).strip() in ("PZ", "ML")), None)
            if einh and "MQ" not in v[:9]:
                ri = next(i for i, c in enumerate(r) if isinstance(c, str) and c.strip() == einh)
                lp, stsc, kgsc = zahl(r[ri + 1]), zahl(r[ri + 2]), zahl(r[ri + 4]) if ri + 4 < len(r) else None
                if not lp or not re.match(r"^\d{5,7}$", str(v[0]).strip()):
                    continue
                code, f, desc = str(v[0]).zfill(6), fmt(v[1]), str(v[2])
                farb = str(r[3]).strip() if mit_farbe and isinstance(r[3], str) and r[3].strip() not in ("○", "△", "□", "◇") else None
                if not farb:
                    rest = re.sub(re.escape(serie), "", desc, flags=re.I)
                    farb = re.split(r"\b(MOS|MOSAICO|BATTISCOPA|BATT|DECORO|DECO|GRADINO|SCALINO|LISTELLO|FRAME|Q-ROUND|ELEMENTO|\d)", rest, flags=re.I)[0]
                laenge = max((float(z.replace(",", ".")) for z in re.findall(r"\d+(?:,\d+)?", f)), default=0) / 100
                je = stsc * laenge if einh == "ML" and stsc and laenge else stsc
                out.append(dict(
                    h="Gazzini", s=titel(serie), n=titel(farb.strip(" .-")), code=code, f=f, st=st,
                    ob=oberflaeche_de(desc, None), ob_orig="", lp=r2(lp), ek=r2(lp * KOND["gazzini"]["kom_faktor"]), ek_pal=None,
                    ek_regel=KOND["gazzini"]["kom_regel"], m2krt=r2(je) if je else None, kgkrt=kgsc, m2pal=None,
                    kgm2=r2(kgsc / je) if kgsc and je else None, ab="Sassuolo", bild=None, pdf=None, text=desc,
                    e="Stk" if einh == "PZ" else "lfm", typ=stueck_typ(desc, serie + " " + farb)))
                continue
            if isinstance(v[0], str) and v[0].startswith("SERIE"):
                m = re.search(r"(\d+(?:,\d+)?)\s*mm", v[0])
                st = float(m.group(1).replace(",", ".")) if m else 9
                mit_farbe = "Colore" in v
                continue
            if "MQ" not in v[:9]:
                continue
            u = v.index("MQ")
            lp = zahl(v[u + 1]) if u + 1 < len(v) else None
            if not lp or u < 4:
                continue
            code, f, desc = str(v[0]).zfill(6), fmt(v[1]), str(v[2])
            farb = str(v[3]) if mit_farbe and u >= 6 else None
            if farb is None:
                rest = re.sub(re.escape(serie), "", desc, flags=re.I)
                rest = re.sub(r"\b(RETT\.?|RETT|3D)\b", "", rest, flags=re.I)
                farb = rest
            sti = st
            if re.search(r"\b20\s*MM\b|\b2\s*CM\b", desc, re.I):
                sti = 20
            ek = pal = None
            regel = ""
            kand = netto.get((g_norm(serie), f)) or []
            if not kand:
                gs = g_norm(serie)
                for (ns, nf), werte in netto.items():
                    if nf == f and (ns.startswith(gs) or gs.startswith(ns)):
                        kand = werte
                        break
            if kand:
                d = desc.upper()
                best = None
                for art, p, kom in kand:
                    s = 0
                    if ("R11" in art) == ("R11" in d):
                        s += 2
                    if ("20 MM" in art or "20MM" in art) == (sti == 20):
                        s += 2
                    for wort in ("CHEVRON", "LUX", "STRUTT", "MOSAI"):
                        if (wort in art) == (wort in d):
                            s += 1
                    if best is None or s > best[0]:
                        best = (s, p, kom)
                _, pal, ek = best
                regel = "Nettoliste DE-AT"
            if ek is None:
                ek = lp * KOND["gazzini"]["kom_faktor"]
                regel = KOND["gazzini"]["kom_regel"]
            out.append(dict(
                h="Gazzini", s=titel(serie), n=titel(farb), code=code, f=f, st=sti,
                ob=oberflaeche_de(desc, None), ob_orig="", lp=r2(lp), ek=r2(ek), ek_pal=r2(pal), ek_regel=regel,
                m2krt=zahl(v[u + 3]) if u + 3 < len(v) else None, kgkrt=zahl(v[u + 4]) if u + 4 < len(v) else None,
                m2pal=zahl(v[u + 6]) if u + 6 < len(v) else None, kgm2=None, ab="Sassuolo",
                bild=None, pdf=None, text=desc,
            ))
            z = out[-1]
            if z["m2krt"] and z["kgkrt"]:
                z["kgm2"] = r2(z["kgkrt"] / z["m2krt"])
    return out


# ---------------------------------------------------------------- Zusammenführen
def gruppieren(zeilen: list[dict]) -> list[dict]:
    fliesen: dict[tuple, dict] = {}
    for z in zeilen:
        key = (z["h"], z["s"], z["n"])
        t = fliesen.get(key)
        if not t:
            t = fliesen[key] = dict(id="", h=z["h"], s=z["s"], n=z["n"], farbe=farbe(z["n"] + " " + z["s"]),
                                    optik=optik(z["s"], z["n"]), art="Fliese", nr=[], bild=None, pdf=None, fm=[])
        if not t["bild"] and z.get("bild"):
            t["bild"] = z["bild"]
        if not t["pdf"] and z.get("pdf"):
            t["pdf"] = z["pdf"]
        vk = z["lp"] * (MWST if LISTE_IST_NETTO.get(z["h"], True) else 1)
        t["fm"].append(dict(code=z["code"], f=z["f"], st=z["st"], ob=z["ob"], r=rutsch(z["text"] + " " + z["ob_orig"]),
                            vk=r2(vk), lp=z["lp"], ek=z["ek"], ek_pal=z["ek_pal"], regel=z["ek_regel"],
                            kgm2=z["kgm2"], m2krt=z["m2krt"], m2pal=z["m2pal"], ab=z["ab"]))
        if z.get("platte"):
            t["fm"][-1]["platte"] = True
        if z.get("e"):
            t["fm"][-1].update(e=z["e"], typ=z.get("typ") or "Formteil")
    out = []
    for t in fliesen.values():
        # Gazzini-Namen enthalten einzelne Punkte als Platzhalter ("Beige . R11"), die weg
        t["n"] = re.sub(r"\s+", " ", re.sub(r"(^|\s)\.(?=\s|$)", " ", t["n"])).strip()
        t["fm"].sort(key=lambda x: (bool(x.get("e")), x["st"] or 0, [float(p.replace(",", ".")) for p in re.findall(r"[\d,]+", x["f"])][::-1], x["ob"]))
        if all((x["st"] or 0) >= 18 for x in t["fm"] if not x.get("e")) and any(not x.get("e") for x in t["fm"]):
            t["art"] = "Terrasse"
        t["id"] = re.sub(r"[^a-z0-9]+", "-", f"{t['h']} {t['s']} {t['n']}".lower()).strip("-")
        out.append(t)
    out.sort(key=lambda t: (t["h"], t["s"], t["n"]))
    return out


def main(roh: Path, ziel: Path):
    KOND.update(json.loads((roh / "konditionen.json").read_text()))
    zeilen = []
    zeilen += ariostea(roh / "ariostea" / "listino.xlsx")
    zeilen += gazzini(roh / "gazzini" / "listino.xlsx", roh / "gazzini" / "nettoliste.xlsx")
    for name in ("keope", "mirage"):
        for p in sorted((roh / name).glob("*.json")) if (roh / name).exists() else []:
            zeilen += json.loads(p.read_text())
    fliesen = gruppieren(zeilen)
    bericht = nummern_mod.zuordnen(fliesen, roh / "nummern")
    fliesen, _, _ = outdoor_zuordnen.zuordnen(fliesen)   # Ariostea 2 cm unter ihre Serie
    katalog = dict(version=1, stand=date.today().isoformat(), quellen={
        "Ariostea": "LISTINO DE dal 1.6.2026, Konditionen 21.05.2026",
        "Gazzini": "LISTINO 2026 NEU 24.08.2026, Nettoliste DE-AT 24.08.2026",
        "Keope": "Smart-Liste 04/2026, Contract/K2/Premium Nettopreise 2026",
        "Mirage": "Listino prezzi 2026 ab 01.04.2026, Konditionen 2026",
    }, fracht=KOND["fracht"], verpackung=KOND.get("verpackung", []), nummern_ohne_treffer=bericht["offen"], fliesen=fliesen)
    ziel.write_text(json.dumps(katalog, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(fliesen)} Fliesen, {sum(len(t['fm']) for t in fliesen)} Formate -> {ziel}")
    print(f"Nummern zugeordnet: {bericht['ok']}, ohne Treffer: {len(bericht['offen'])}")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
