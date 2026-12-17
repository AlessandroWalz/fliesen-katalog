"""Ausstellungs-Nummern den Fliesen zuordnen.

- Musterfliesen A142 (Ariostea): Blatt WAND (W1 ...), NEU A Ständer (S1 ...), NEU In Ausstellung (z. B. "11 F").
  Zuordnung über Farbe + Serie (+ Format).
- Terrassenplatten, Blatt "Intern Gesamt": Nr. 1 ... Zuordnung zuerst über die Art.-Nr., sonst über Name + Serie.
  Herstellerkürzel: A142 Ariostea, G101 Gazzini, KEO Keope, M123 Mirage.
"""
from __future__ import annotations

import re
from pathlib import Path

import openpyxl

KUERZEL = {"A142": "Ariostea", "G101": "Gazzini", "KEO": "Keope", "M123": "Mirage"}


def n(s):
    return re.sub(r"[^a-z0-9]", "", str(s or "").lower().replace("ultra", "").replace("high tech", "").replace("hightech", ""))


def _treffer(fliesen, hersteller, name, serie):
    nn, ns = n(name), n(serie)
    if not nn:
        return None
    kand = [t for t in fliesen if t["h"] == hersteller and n(t["n"]) == nn]
    if len(kand) > 1 and ns:
        k2 = [t for t in kand if ns in n(t["s"]) or n(t["s"]) in ns]
        kand = k2 or kand
    if not kand:
        kand = [t for t in fliesen if t["h"] == hersteller and (nn in n(t["n"]) or n(t["n"]) in nn) and len(n(t["n"])) > 3
                and (not ns or ns in n(t["s"]) or n(t["s"]) in ns)]
    return kand[0] if len(kand) == 1 else (kand[0] if kand and ns else None)


def zuordnen(fliesen: list[dict], ordner: Path) -> dict:
    ok, offen = 0, []
    nach_code = {}
    for t in fliesen:
        for x in t["fm"]:
            nach_code[n(x["code"])] = t

    def setze(t, nr, art):
        nonlocal ok
        eintrag = {"nr": nr, "art": art}
        if eintrag not in t["nr"]:
            t["nr"].append(eintrag)
            ok += 1

    p = ordner / "musterfliesen.xlsx"
    if p.exists():
        wb = openpyxl.load_workbook(p, read_only=True, data_only=True)
        for blatt in ("WAND", "NEU A Ständer", "NEU In Ausstellung"):
            if blatt not in wb.sheetnames:
                continue
            for r in wb[blatt].iter_rows(values_only=True):
                nr = str(r[0] or "").strip()
                if not nr or nr == "NR" or not re.match(r"^(W|S)?\d+(\s?[A-Z])?$", nr):
                    continue
                t = _treffer(fliesen, "Ariostea", r[1], r[2])
                if t:
                    setze(t, nr, "Fliese")
                else:
                    offen.append({"nr": nr, "art": "Fliese", "name": str(r[1] or "").strip(), "serie": str(r[2] or "").strip(),
                                  "hersteller": "Ariostea"})

    p = ordner / "terrassen.xlsx"
    if p.exists():
        wb = openpyxl.load_workbook(p, read_only=True, data_only=True)
        ws = wb["Intern Gesamt"] if "Intern Gesamt" in wb.sheetnames else wb.worksheets[0]
        akt = None
        for r in ws.iter_rows(values_only=True):
            if r[0] is not None and str(r[0]).strip().isdigit():
                akt = dict(nr=str(int(r[0])), name=r[1], serie=r[2], h=KUERZEL.get(str(r[3] or "").strip()), roh_h=str(r[3] or "").strip())
            elif akt is None or r[4] is None:
                continue
            code = n(r[4])
            t = nach_code.get(code) if code else None
            if not t and akt["h"]:
                t = _treffer(fliesen, akt["h"], akt["name"], akt["serie"])
            if t:
                setze(t, akt["nr"], "Terrasse")
                t["art"] = "Terrasse" if all((x["st"] or 0) >= 18 for x in t["fm"] if not x.get("e")) else t["art"]
                akt["gefunden"] = True
            elif r[0] is not None:
                akt["gefunden"] = False
            if r[0] is not None and not akt.get("gefunden"):
                offen.append({"nr": akt["nr"], "art": "Terrasse", "name": str(akt["name"] or "").strip(),
                              "serie": str(akt["serie"] or "").replace("\n", " ").strip(), "hersteller": akt["h"] or akt["roh_h"]})
        offen = [o for o in offen if not (o["art"] == "Terrasse" and any(
            {"nr": o["nr"], "art": "Terrasse"} in t["nr"] for t in fliesen))]
    return {"ok": ok, "offen": offen}
