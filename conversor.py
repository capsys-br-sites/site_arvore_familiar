import re
import pandas as pd

df = pd.read_csv("arvore-familysearch.csv")


def clean(val):
    return str(val or "").strip().replace("\r", "").replace("\n", " ")


def split_dates(dates_str):
    text = clean(dates_str)
    if not text or text.lower() in ("falecido", "falecida", "vivo", "viva"):
        return "", ""
    parts = re.split(r"[–-]", text)
    birth = parts[0].strip() if len(parts) > 0 else ""
    death = parts[1].strip() if len(parts) > 1 else ""
    if birth.lower() in ("falecido", "falecida", "vivo", "viva"):
        birth = ""
    if death.lower() in ("vivo", "viva"):
        death = ""
    return birth, death


lines = [
    "0 HEAD",
    "1 SOUR FAMILYSEARCH_CSV",
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
]

for idx, row in df.iterrows():
    xref = f"@I{idx + 1}@"
    name = clean(row.get("name"))
    sex_raw = clean(row.get("sex")).upper()
    sex = "M" if sex_raw.startswith("M") else ("F" if sex_raw.startswith("F") else "U")
    birth, death = split_dates(row.get("datesOrStatus"))
    fs_id = clean(row.get("id"))
    status = clean(row.get("datesOrStatus"))

    lines.append(f"0 {xref} INDI")
    lines.append(f"1 NAME {name}")
    lines.append(f"1 SEX {sex}")
    if birth:
        lines.append("1 BIRT")
        lines.append(f"2 DATE {clean(birth)}")
    if death:
        lines.append("1 DEAT")
        lines.append(f"2 DATE {clean(death)}")
    if fs_id or status:
        lines.append(f"1 NOTE FamilySearch ID: {fs_id} | Registro: {status}")

lines.append("0 TRLR")

with open("familia-daniel.ged", "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")

print(f"Gerado familia-daniel.ged com {len(df)} pessoas.")
