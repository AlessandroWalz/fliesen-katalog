"""Farbe, Optik, Oberfläche und Rutschhemmung aus Namen und Texten ableiten (Schätzung, im Katalog änderbar)."""
import re

FARBEN = [  # Reihenfolge wichtig: Spezielles zuerst
    ("Anthrazit", r"antracite|anthracite|anthrazit|graphite|grafite|piombo|ebano|iron|lava|basalto moro|dark grey|smoke"),
    ("Schwarz", r"\bnero\b|black|noir|marquinia|ink|licorice|dark emperador|sahara noir|basalto nero"),
    ("Weiß", r"bianco|white|blanc|ivory|avorio|statuario|calacatta|thassos|carrara|talc|chalk|panda|alaska|lumen|onice bianco|altissimo|cloud|uni ice|plaster|calce"),
    ("Grau", r"grey|gray|grigio|silver|argento|perla|pearl|cenere|cemento|steel|crete|dove|fog|storm|tortora|silicio|pietra di vals|pietra di lavis|bagnolo|pietra di barge|ardesia|piasentina|bardiglio|daino"),
    ("Beige", r"beige|crema|cremo|sabbia|sand|greige|travertin|limestone|botticino|nude|tan|taupe|brume|sabula|portland|miele|almond|dorato|gold|ivoire|perlato|clay|cream|honey|avana|bressa|bone"),
    ("Braun", r"brown|marrone|noce|rovere|oak|quercia|moka|mocca|tobacco|umber|earth|mud|wood|jatoba|palissandro|bronze|teak|biarritz|walnut|coffee|caramel"),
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


# Stückartikel: italienische Bezeichnung -> kurzer deutscher Typ ("Sockel", "Stufe Winkel rechts", "Mosaik 5×5")
STUECK_WORT = {
    "BATTISCOPA": "Sockel", "BATT": "Sockel", "BAT": "Sockel", "SKIRTING": "Sockel",
    "GRADINO": "Stufe", "SCALINO": "Stufe", "STEP": "Stufe", "ANGOLARE": "Winkel", "ANG": "Winkel", "ELLE": "Winkel",
    "MOSAICO": "Mosaik", "MOS": "Mosaik", "MOSAIC": "Mosaik", "DECORO": "Dekor", "DECORI": "Dekor", "DECOR": "Dekor",
    "ELEMENTO": "Element", "DX": "rechts", "SX": "links", "ESAGONO": "Sechseck", "INTARSIO": "Intarsie",
    "LISTELLO": "Listello", "TORELLO": "Torello", "MATITA": "Matita", "Q-ROUND": "Abschlussprofil", "BORDO": "Bordüre",
    "SPACCATELLA": "Fischgrät", "FISH": "Fischgrät", "CHEVRON": "Chevron", "MURETTO": "Mauerwerk", "FRAME": "Rahmen",
    "PORTNOY": "Portnoy", "A": "A", "B": "B", "G": "G", "L": "L",
    "ANGOLO": "Winkel", "BORDURA": "Bordüre", "LONDON": "London", "BTS": "Sockel", "BULLNOSE": "Bullnose",
    "MESH": "Mosaik", "BASKETWAVE": "Korbgeflecht", "ARABESQUE": "Arabeske", "MULTILEVEL": "Multilevel", "HB": "Fischgrät",
    "SPINA": "Fischgrät", "GR": "Stufe", "GRAD": "Stufe", "COPERTINA": "Abdeckung", "MATTONCINO": "Riemchen", "TOZZETTO": "Tozzetto", "PROFILO": "Profil", "TERMINALE": "Endstück",
}


def stueck_typ(text, ohne=""):
    t = str(text or "").upper()
    for w in str(ohne or "").upper().split():
        t = re.sub(r"(?<![A-Z0-9])" + re.escape(w) + r"(?![A-Z0-9])", " ", t)
    aus, masse = [], []
    for w in re.split(r"[\s.]+", t):
        w = w.strip("()*,;")
        if re.match(r"^\d+(,\d+)?X\d+(,\d+)?$", w):
            masse.append(w.replace("X", "×").lower())
        elif re.match(r"^\d+T$", w):
            masse.append(w)
        elif w in STUECK_WORT and STUECK_WORT[w] not in aus:
            aus.append(STUECK_WORT[w])
    if len(aus) == 1 and aus[0] in ("A", "B", "G", "L"):
        aus = []
    if masse and not any(a in ("Mosaik", "Sockel", "Stufe", "Dekor", "Listello") for a in aus):
        aus.insert(0, "Mosaik")
    if aus and aus[0] == "Winkel":
        aus.insert(0, "Stufe")
    return " ".join(aus + masse[:1]) or "Formteil"
