"""Farbe, Optik, Oberfläche und Rutschhemmung aus Namen und Texten ableiten (Schätzung, im Katalog änderbar)."""
import re

FARBEN = [  # Reihenfolge wichtig: Spezielles zuerst
    ("Anthrazit", r"antracite|anthrazit|graphite|grafite|piombo|ebano|iron|lava|basalto moro|dark grey|smoke"),
    ("Schwarz", r"\bnero\b|black|noir|marquinia|ink|licorice|dark emperador|sahara noir|basalto nero"),
    ("Weiß", r"bianco|white|blanc|ivory|avorio|statuario|calacatta|thassos|carrara|talc|chalk|panda|alaska|lumen|onice bianco|altissimo|cloud|uni ice|plaster|calce"),
    ("Grau", r"grey|gray|grigio|silver|argento|perla|pearl|cenere|cemento|steel|crete|dove|fog|storm|tortora|silicio|pietra di vals|piasentina|bardiglio|daino"),
    ("Beige", r"beige|crema|cremo|sabbia|sand|greige|travertin|limestone|botticino|nude|tan|taupe|brume|sabula|portland|miele|almond|dorato|gold|ivoire|perlato"),
    ("Braun", r"brown|marrone|noce|rovere|oak|quercia|moka|mocca|tobacco|umber|earth|mud|wood|jatoba|palissandro|bronze|teak|biarritz"),
    ("Grün", r"verde|green|emerald|sage|amazonite"),
    ("Blau", r"blu|blue|azul|azure|navy|bateig|sodalite"),
    ("Rot", r"rosso|red|marsala|brick|cotto|terracotta|orange|pesca"),
    ("Gelb", r"mustard|ochre|giallo|yellow"),
]

OPTIK = [
    ("Holzoptik", r"legni|wood|rovere|bois|oak|quercia|noce|teak|parquet|bamboo"),
    ("Marmoroptik", r"marmi|marble|marmo|calacatta|statuario|onice|onyx|arabescato|carrara|emperador|marquinia|venato|dolomite|thassos|botticino"),
    ("Betonoptik", r"cement|cemento|con\.?crea|concrete|resine|beton|urban|factory|platform|mood|plaster|calce|stage|met\b"),
    ("Terrazzo", r"terrazzo|fragmenta|elementae"),
    ("Steinoptik", r"pietr|stone|basalt|slate|ardesia|quarz|granit|limestone|travertin|lava|blauwsteen|astra|teknostone"),
    ("Uni", r"\buni\b|colou?r|tinte|iridium|luce"),
]

OB_DE = {
    "lucidato shiny": "poliert", "lucidato": "poliert", "polished": "poliert", "levigato lucidato": "poliert",
    "soft": "soft", "prelucidato (soft)": "soft", "naturale": "matt", "natural": "matt", "natural plus": "matt",
    "anticato": "antik", "active": "matt (Active)", "levigato silk": "seidenmatt", "antislip": "rutschhemmend",
    "antiscivolo": "rutschhemmend", "structured": "strukturiert", "strutturato": "strukturiert", "flamed": "geflammt",
    "lapped": "lappato", "top lapped": "lappato", "jewel": "Jewel", "cashmere": "Cashmere", "glint": "Glint",
    "naturale (luce)": "metallisch", "metal": "metallisch", "bamboo": "strukturiert",
}


def _suche(liste, text, sonst):
    t = text.lower()
    for name, muster in liste:
        if re.search(muster, t):
            return name
    return sonst


def farbe(text):
    return _suche(FARBEN, text, "Sonstige")


def optik(serie, name=""):
    return _suche(OPTIK, f"{serie} {name}", "Sonstige")


def oberflaeche_de(text, neu=None):
    t = str(text or "").strip().lower()
    if t in OB_DE:
        return OB_DE[t]
    for k in ("LUX", "LUCID", "POLISH", "LAPP", "LEVIG"):
        if k in t.upper():
            return "poliert" if k in ("LUX", "LUCID", "POLISH") else "lappato"
    if re.search(r"strutt|struct|grip|antislip|r11|outdoor", t):
        return "strukturiert"
    if "soft" in t:
        return "soft"
    return "matt"


def rutsch(text):
    m = re.search(r"\bR\s?(9|10|11|12|13)\b", str(text).upper())
    return f"R{m.group(1)}" if m else ""
