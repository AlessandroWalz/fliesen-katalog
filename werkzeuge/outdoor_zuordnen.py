"""Ariostea-Outdoor (2 cm, "antislip") zur passenden Serie stellen.

In der Ariostea-Liste stehen die 2-cm-Platten bei ihrer Serie (z. B. TWIN.S Anise "antislip"),
der Import legt sie aber als eigene Serie "Cm2 Outdoor" an. Wie bei Mirage sollen sie als
Formate unter der Farbe der Serie stehen (Hersteller > Serie > Farbe).

Die Formate der Outdoor-Farbe werden an die Innenfarbe angehängt, Ausstellungs-Nummern
zusammengelegt. Die alte id bleibt im Feld "alt" ([{id, ab}] mit ab = Index des ersten
übernommenen Formats), damit alte QR-Codes, eigene Nummern, Warenkorb und
"zuletzt angesehen" die Fliese weiter finden.

Aufruf: python3 outdoor_zuordnen.py katalog.json [ziel.json]
"""
import json
import re
import sys

OUTDOOR = "Cm2 Outdoor"
# Welche Serie gilt, wenn eine Farbe in mehreren Serien vorkommt (laut Preisliste 2026,
# Seite der Serie mit "antislip"). Ultra-Serien (6 mm Großplatten) nur, wenn sonst nichts passt.
VORRANG = ["Twin.s", "Astra", "Elementae Full Body", "Fragmenta Full Body", "Next", "Con.crea.",
           "Teknostone", "Mura", "Pietre Naturali High Tech"]


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def ziel_fuer(t: dict, fliesen: list[dict]) -> dict | None:
    n = norm(t["n"])
    kand = [x for x in fliesen if x["h"] == t["h"] and x["s"] != OUTDOOR
            and (norm(x["n"]) == n or norm(x["n"]) == norm(x["s"]) + n)]   # "Next Brick" = Serie Next + Brick
    if not kand:
        return None
    rang = lambda x: VORRANG.index(x["s"]) if x["s"] in VORRANG else len(VORRANG) + x["s"].startswith("Ultra")
    return sorted(kand, key=rang)[0]


def zuordnen(fliesen: list[dict]) -> tuple[list[dict], list[tuple[str, str]], list[str]]:
    zugeordnet, offen, raus = [], [], set()
    for t in fliesen:
        if t["h"] != "Ariostea" or t["s"] != OUTDOOR:
            continue
        z = ziel_fuer(t, fliesen)
        if not z:
            offen.append(t["id"])
            continue
        z.setdefault("alt", []).append({"id": t["id"], "ab": len(z["fm"])})
        z["fm"] += t["fm"]
        for n in t["nr"]:
            if n not in z["nr"]:
                z["nr"].append(n)
        z["pdf"] = z.get("pdf") or t.get("pdf")
        raus.add(t["id"])
        zugeordnet.append((t["id"], z["id"]))
    return [t for t in fliesen if t["id"] not in raus], zugeordnet, offen


if __name__ == "__main__":
    quelle = sys.argv[1]
    ziel = sys.argv[2] if len(sys.argv) > 2 else quelle
    k = json.load(open(quelle, encoding="utf-8"))
    k["fliesen"], ok, offen = zuordnen(k["fliesen"])
    for a, b in ok:
        print(f"  {a} -> {b}")
    print(f"{len(ok)} Outdoor-Farben zugeordnet, ohne Innenfarbe: {offen or 'keine'}")
    json.dump(k, open(ziel, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
