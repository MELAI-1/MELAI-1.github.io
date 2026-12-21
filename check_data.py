"""Check data.json before publishing the site.

Usage:  python check_data.py
Prints every problem found, and exits with code 1 if there is any.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent
SECTIONS_WITH_IDS = ["news", "projects", "publications", "timeline"]
REQUIRED = {
    "news": ["id", "date", "tag", "title", "text"],
    "projects": ["id", "category", "year", "title", "summary"],
    "publications": ["id", "year", "type", "authors", "title", "venue"],
    "timeline": ["id", "type", "start", "title", "org"],
}
ALLOWED = {
    ("projects", "category"): {"research", "venture"},
    ("timeline", "type"): {"experience", "education", "honor", "leadership"},
}
DATE = re.compile(r"^\d{4}(-\d{2}(-\d{2})?)?$")

problems = []


def problem(msg):
    problems.append(msg)


try:
    data = json.loads((ROOT / "data.json").read_text(encoding="utf-8"))
except json.JSONDecodeError as e:
    print(f"❌ data.json is not valid JSON: line {e.lineno}, column {e.colno}: {e.msg}")
    print("   Usual causes: a missing comma, a trailing comma, or an unescaped quote.")
    sys.exit(1)

for lang in ("fr", "en"):
    if lang not in data:
        problem(f"missing top-level block '{lang}'")
if problems:
    print("\n".join("❌ " + p for p in problems))
    sys.exit(1)

fr, en = data["fr"], data["en"]
if set(fr) != set(en):
    problem(f"fr and en do not have the same sections: only in fr {set(fr) - set(en)}, only in en {set(en) - set(fr)}")

for sec in SECTIONS_WITH_IDS:
    a, b = fr.get(sec, []), en.get(sec, [])
    ids_fr, ids_en = [x.get("id") for x in a], [x.get("id") for x in b]
    for lang, ids in (("fr", ids_fr), ("en", ids_en)):
        dup = {i for i in ids if ids.count(i) > 1}
        if dup:
            problem(f"{lang}.{sec}: duplicated id(s) {sorted(dup)}")
    if set(ids_fr) != set(ids_en):
        problem(f"{sec}: ids differ between fr and en: only in fr {sorted(set(ids_fr) - set(ids_en))}, "
                f"only in en {sorted(set(ids_en) - set(ids_fr))}")
    for lang, items in (("fr", a), ("en", b)):
        for it in items:
            for field in REQUIRED[sec]:
                if not str(it.get(field, "")).strip():
                    problem(f"{lang}.{sec} '{it.get('id')}': missing field '{field}'")
            for (s, field), allowed in ALLOWED.items():
                if s == sec and field in it and it[field] not in allowed:
                    problem(f"{lang}.{sec} '{it.get('id')}': {field}='{it[field]}' must be one of {sorted(allowed)}")
            for field in ("date", "start", "end"):
                v = str(it.get(field, "")).strip()
                if v and v.lower() not in {"present", "aujourd'hui", "now"} and not DATE.match(v):
                    problem(f"{lang}.{sec} '{it.get('id')}': {field}='{v}' must look like 2026, 2026-12 or 2026-12-22")

for lang, block in (("fr", fr), ("en", en)):
    cv = block.get("profile", {}).get("cv", "")
    if cv and not cv.startswith("http") and not (ROOT / cv).exists():
        problem(f"{lang}.profile.cv points to '{cv}', which is not in the repository")

if problems:
    print("\n".join("❌ " + p for p in problems))
    print(f"\n{len(problems)} problem(s). Fix them before publishing.")
    sys.exit(1)
print("✅ data.json looks good: valid JSON, fr and en aligned, CV files found.")
