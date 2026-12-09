import json
import math
import re
from pathlib import Path

import pdfplumber

ROOT = Path(__file__).resolve().parents[1]
FILES = [
    (ROOT / "data/List_of_nearest_stars.pdf", "Nearest stars catalog", range(4, 11)),
    (ROOT / "data/List_of_star_systems_within_20–25_light-years.pdf", "20–25 light-years catalog", None),
    (ROOT / "data/List_of_star_systems_within_25–30_light-years.pdf", "25–30 light-years catalog", None),
]
RA_RE = re.compile(r"(\d{1,2})h\s*(\d{1,2})m\s*(\d{1,2}(?:\.\d+)?)s")
DEC_RE = re.compile(r"([+−–-])\s*(\d{1,2})°\s*(\d{1,2})′\s*(\d{1,3}(?:\.\d+)?)")
NUM_RE = re.compile(r"\d+(?:\.\d+)?")
PRIMARY_COMPONENT_RE = re.compile(r"(?:^|[\s(])A(?:a|b)?\d*(?=$|[\s)#,$‡§])", re.IGNORECASE)
COMPONENT_TOKEN = r"(?:Aa|Ab|Ba|Bb|[A-F])\d*"
COMPONENT_SPECTRAL_ENRICHMENTS = {
    ("chi1 orionis", "b"): ("M?V", "https://chview.nova.org/solcom/stars3/100-msp.htm"),
    ("gliese 867", "c"): ("M?Ve", "https://chview.nova.org/solcom/stars3/100-msp.htm"),
    ("wt 460", "b"): ("L1.0V", "https://recons.org/hrd.2010.0.html"),
}


def compact(value):
    return " ".join((value or "").replace("\u00a0", " ").split())


def parse_position(value):
    value = compact(value)
    ra = RA_RE.search(value)
    dec = DEC_RE.search(value)
    if not ra or not dec:
        return None
    hours, minutes, seconds = map(float, ra.groups())
    degrees, arcminutes, arcseconds = map(float, dec.groups()[1:])
    sign = -1 if dec.group(1) in "−–-" else 1
    ra_rad = math.radians((hours + minutes / 60 + seconds / 3600) * 15)
    dec_rad = math.radians(sign * (degrees + arcminutes / 60 + arcseconds / 3600))
    return ra_rad, dec_rad


def spectral_class(value):
    return re.sub(r"\[[^\]]+\]", "", compact(value)).strip()


def primary_component_rank(value):
    match = PRIMARY_COMPONENT_RE.search(compact(value))
    if not match:
        return None
    token = re.search(r"A(?:a|b)?\d*", match.group(), re.IGNORECASE).group().lower()
    return 0 if token == "a" else (1 if token.startswith("aa") else 2 if token.startswith("ab") else 3)


def parse_component(value):
    raw = re.sub(r"[#$‡§]", "", compact(value))
    if not raw:
        return None
    prefix = re.match(rf"^({COMPONENT_TOKEN})(?=\b|$)", raw, re.IGNORECASE)
    parenthetical = re.search(rf"\(\s*({COMPONENT_TOKEN})(?=\b|[,)]|$)", raw, re.IGNORECASE)
    suffix = re.search(rf"\s+({COMPONENT_TOKEN})\s*$", raw, re.IGNORECASE)
    match = prefix or parenthetical or suffix
    if not match:
        return None
    designation = match.group(1)
    if prefix:
        remainder = raw[match.end():].strip()
        name = remainder if remainder and not remainder.startswith("(") and not re.match(r"^[A-Z]\d", remainder, re.IGNORECASE) else ""
    else:
        name = raw[:match.start()].strip()
    return {"designation": designation, "name": name}


systems = []
primary_components = {}
components_by_system = {}
for path, source, pages in FILES:
    with pdfplumber.open(path) as pdf:
        page_indices = pages if pages is not None else range(len(pdf.pages))
        for page_index in page_indices:
            for table in pdf.pages[page_index].extract_tables():
                active_name = ""
                for row in table:
                    if len(row) < 6:
                        continue
                    name = compact(row[0])
                    if name:
                        active_name = name
                    component = compact(row[1] if len(row) > 1 else "")
                    component_info = parse_component(component)
                    if active_name and component_info:
                        system_key = re.sub(r"[#$‡§]", "", active_name).strip().casefold()
                        magnitude_index = 7 if source.startswith("Nearest") else 6
                        component_mag_text = compact(row[magnitude_index] if len(row) > magnitude_index else "")
                        component_mag_match = NUM_RE.search(component_mag_text)
                        component_spectral = spectral_class(row[5] if len(row) > 5 else "")
                        component_row = {
                            **component_info,
                            "spectral": component_spectral,
                            "magnitude": float(component_mag_match.group()) if component_mag_match else None,
                        }
                        by_designation = components_by_system.setdefault(system_key, {})
                        old_component = by_designation.get(component_info["designation"].casefold())
                        if old_component is None or (not old_component["name"] and component_row["name"]):
                            by_designation[component_info["designation"].casefold()] = component_row
                    rank = primary_component_rank(component)
                    if active_name and rank is not None:
                        primary_name = re.sub(r"[#$‡§]", "", active_name).strip().casefold()
                        component_magnitude = component_row["magnitude"] if component_info else None
                        component_spectral = component_row["spectral"] if component_info else spectral_class(row[5] if len(row) > 5 else "")
                        current = primary_components.get(primary_name)
                        candidate = (rank, component_spectral, component_magnitude, component_info["designation"] if component_info else "A")
                        if current is None or candidate[0] < current[0]:
                            primary_components[primary_name] = candidate
                    distance_text = compact(row[2] if len(row) > 2 else "")
                    coord_text = row[4] if len(row) > 4 else ""
                    position = parse_position(coord_text)
                    dist_match = NUM_RE.search(distance_text)
                    if not name or not position or not dist_match:
                        continue
                    distance = float(dist_match.group())
                    lower, upper = (0, 20.0) if source.startswith("Nearest") else ((20, 25) if source.startswith("20") else (25, 30))
                    if not lower < distance <= upper:
                        continue
                    ra, dec = position
                    x = distance * math.cos(dec) * math.cos(ra)
                    y = distance * math.cos(dec) * math.sin(ra)
                    z = distance * math.sin(dec)
                    spectral = spectral_class(row[5] if len(row) > 5 else "")
                    constellation = compact(row[3] if len(row) > 3 else "")
                    magnitude_index = 7 if source.startswith("Nearest") else 6
                    magnitude_text = compact(row[magnitude_index] if len(row) > magnitude_index else "")
                    magnitude_match = NUM_RE.search(magnitude_text)
                    apparent_magnitude = float(magnitude_match.group()) if magnitude_match else None
                    # Strip Wikipedia's visual emphasis markers from display labels.
                    clean_name = re.sub(r"[#$‡§]", "", name).strip()
                    systems.append({
                        "name": clean_name,
                        "distance": round(distance, 4),
                        "ra": round(math.degrees(ra) / 15, 5),
                        "dec": round(math.degrees(dec), 5),
                        "x": round(x, 5), "y": round(y, 5), "z": round(z, 5),
                        "spectral": spectral, "magnitude": apparent_magnitude,
                        "constellation": constellation,
                        "source": source,
                    })

# Keep one record per name if a catalog print repeats a row across pages.
unique = {}
for system in systems:
    unique.setdefault(system["name"].casefold(), system)
systems = sorted(unique.values(), key=lambda s: s["distance"])
for system in systems:
    primary = primary_components.get(system["name"].casefold())
    if primary:
        _, spectral, magnitude, component = primary
        if spectral:
            system["spectral"] = spectral
            system["classificationComponent"] = component
        if magnitude is not None:
            system["magnitude"] = magnitude
    components = components_by_system.get(system["name"].casefold(), {})
    if components:
        component_order = lambda item: (item["designation"].casefold()[0], item["designation"].casefold())
        system["components"] = sorted(components.values(), key=component_order)
        for component in system["components"]:
            enrichment = COMPONENT_SPECTRAL_ENRICHMENTS.get((system["name"].casefold(), component["designation"].casefold()))
            if enrichment:
                component["spectral"], component["spectralSource"] = enrichment
(ROOT / "data/star-systems.json").write_text(json.dumps(systems, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("systems", len(systems))
print("by source", {source: sum(1 for s in systems if s["source"] == source) for _, source, _ in FILES})
print("sample", systems[:3])
print("over 30 ly", sum(1 for s in systems if s["distance"] > 30))
