#!/usr/bin/env python3
"""
update_agent.py — keeps data.json (FR + EN) in sync with CVs, GitHub and the web.

What it does
------------
1. Reads every file in ./cv (.pdf, .docx, .md, .txt) and detects new / changed ones by hash.
2. Queries the GitHub API for the user's public (non-fork) repositories and spots new or updated ones.
3. Watches the web for new public work: OpenAlex, Zenodo, ORCID, arXiv
   (+ an optional general web search through Serper.dev if SERPER_API_KEY is set).
4. If anything is new, asks an LLM (Claude or Gemini) for a *patch*: new or updated entries,
   each written in BOTH French and English.
5. Merges that patch into data.json deterministically: nothing is ever deleted, existing
   ids are never overwritten wholesale, and the FR / EN branches must keep identical ids.
   If validation fails, data.json is left untouched.

Usage
-----
    python update_agent.py                 # normal run
    python update_agent.py --dry-run       # show the patch, do not write
    python update_agent.py --force         # call the LLM even if nothing looks new
    python update_agent.py --seed-state    # record current sources as "already seen", no LLM call
    python update_agent.py --skip-web --skip-github

Environment
-----------
    ANTHROPIC_API_KEY   or   GEMINI_API_KEY      (one is required unless --seed-state)
    LLM_PROVIDER        auto | anthropic | gemini   (default: auto, prefers Anthropic)
    LLM_MODEL           override the model id
    GITHUB_TOKEN        optional, raises the GitHub API rate limit (set automatically in Actions)
    GITHUB_USER         default: MELAI-1
    SEARCH_NAME         default: Astride Melvin Fokam Ninyim
    ORCID_ID            default: value in data.json meta.orcid
    SERPER_API_KEY      optional, enables a Google-style web search
"""
from __future__ import annotations

import argparse
import copy
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / "data.json"
CV_DIR = ROOT / "cv"
STATE_PATH = ROOT / ".agent" / "state.json"

LANGS = ("fr", "en")
COLLECTIONS = ("news", "projects", "publications", "timeline")
CV_EXTS = {".pdf", ".docx", ".md", ".txt"}
CANONICAL_CV = {"fr": "CV_Astride_Fokam_FR.pdf", "en": "CV_Astride_Fokam_EN.pdf"}

REQUIRED = {
    "news": ["id", "date", "title", "text"],
    "projects": ["id", "category", "year", "title", "summary", "case"],
    "publications": ["id", "year", "type", "title", "authors", "venue"],
    "timeline": ["id", "type", "start", "title", "org"],
}
ALLOWED_ENUMS = {
    ("projects", "category"): {"research", "venture"},
    ("publications", "type"): {"paper", "poster", "preprint", "thesis", "software", "talk"},
    ("timeline", "type"): {"experience", "education", "honor", "leadership"},
}
PROFILE_EDITABLE = {"role", "headline", "bio", "highlights", "interests", "location"}

DEFAULT_MODELS = {"anthropic": "claude-sonnet-5-5", "gemini": "gemini-2.5-flash"}
HTTP_TIMEOUT = 30
UA = {"User-Agent": "personal-site-update-agent/1.0"}


def log(msg: str) -> None:
    print(f"[agent] {msg}", flush=True)


# ─────────────────────────────── utilities ────────────────────────────────
def load_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def save_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def http_get(url: str, headers: dict | None = None, params: dict | None = None) -> requests.Response | None:
    for attempt in range(3):
        try:
            r = requests.get(url, headers={**UA, **(headers or {})}, params=params, timeout=HTTP_TIMEOUT)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(2 * (attempt + 1))
                continue
            return r
        except requests.RequestException as e:
            log(f"GET {url} failed ({e}); retry {attempt + 1}/3")
            time.sleep(2 * (attempt + 1))
    return None


# ─────────────────────────────── 1. CVs ───────────────────────────────────
def extract_text(path: Path) -> str:
    ext = path.suffix.lower()
    try:
        if ext == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(str(path))
            return "\n".join((p.extract_text() or "") for p in reader.pages)
        if ext == ".docx":
            import docx  # python-docx

            d = docx.Document(str(path))
            parts = [p.text for p in d.paragraphs]
            for table in d.tables:
                for row in table.rows:
                    parts.append(" | ".join(c.text for c in row.cells))
            return "\n".join(parts)
        return path.read_text(encoding="utf-8", errors="ignore")
    except Exception as e:  # a broken file must not stop the run
        log(f"could not read {path.name}: {e}")
        return ""


FR_WORDS = {"le", "la", "les", "des", "et", "du", "en", "pour", "avec", "sur", "une", "dans", "expérience", "formation", "compétences", "langues", "université", "maîtrise", "doctorat"}
EN_WORDS = {"the", "and", "of", "for", "with", "on", "in", "a", "an", "experience", "education", "skills", "languages", "university", "master", "research"}


def detect_lang(text: str, filename: str) -> str:
    name = filename.lower()
    if re.search(r"(^|[_\-\s.])fr([_\-\s.]|$)", name):
        return "fr"
    if re.search(r"(^|[_\-\s.])en([_\-\s.]|$)", name):
        return "en"
    words = re.findall(r"[a-zà-ÿ]+", text.lower())
    fr = sum(w in FR_WORDS for w in words)
    en = sum(w in EN_WORDS for w in words)
    return "fr" if fr > en else "en"


def scan_cvs(state: dict) -> tuple[list[dict], list[dict]]:
    """Returns (all_cvs, changed_cvs)."""
    all_cvs, changed = [], []
    if not CV_DIR.exists():
        return all_cvs, changed
    seen = state.setdefault("cv_hashes", {})
    for path in sorted(CV_DIR.iterdir()):
        if not path.is_file() or path.suffix.lower() not in CV_EXTS:
            continue
        digest = sha256(path)
        text = extract_text(path)
        info = {
            "file": path.name,
            "path": f"cv/{path.name}",
            "hash": digest,
            "lang": detect_lang(text, path.name),
            "mtime": path.stat().st_mtime,
            "is_pdf": path.suffix.lower() == ".pdf",
            "text": re.sub(r"[ \t]+", " ", text).strip()[:15000],
        }
        all_cvs.append(info)
        if seen.get(path.name) != digest:
            changed.append(info)
    return all_cvs, changed


def choose_cv_links(all_cvs: list[dict]) -> dict[str, str]:
    """Resume button target per language; falls back to the other language if one is missing."""
    pdfs = [c for c in all_cvs if c["is_pdf"]]
    pick: dict[str, str] = {}
    for lang in LANGS:
        canonical = next((c for c in pdfs if c["file"] == CANONICAL_CV[lang]), None)
        same = sorted((c for c in pdfs if c["lang"] == lang), key=lambda c: c["mtime"], reverse=True)
        chosen = canonical or (same[0] if same else None)
        if chosen:
            pick[lang] = chosen["path"]
    for lang in LANGS:
        if lang not in pick:
            other = "en" if lang == "fr" else "fr"
            if other in pick:
                pick[lang] = pick[other]
    return pick


# ─────────────────────────────── 2. GitHub ────────────────────────────────
def scan_github(user: str, state: dict, data: dict) -> list[dict]:
    headers = {"Accept": "application/vnd.github+json"}
    token = os.getenv("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = http_get(f"https://api.github.com/users/{user}/repos", headers, {"per_page": 100, "sort": "pushed"})
    if r is None or r.status_code != 200:
        log(f"GitHub API unavailable ({getattr(r, 'status_code', 'n/a')})")
        return []
    known_links = json.dumps(data["en"]["projects"]).lower()
    seen = state.setdefault("repos", {})
    changes = []
    for repo in r.json():
        if repo.get("fork") or repo.get("archived") or repo.get("private"):
            continue
        name, pushed = repo["name"], repo.get("pushed_at") or ""
        is_new = name not in seen
        is_updated = not is_new and pushed > seen[name]
        if not (is_new or is_updated):
            continue
        if name.lower() == user.lower() or name.lower().endswith(".github.io"):
            seen[name] = pushed
            continue
        readme = ""
        rr = http_get(f"https://api.github.com/repos/{user}/{name}/readme", {**headers, "Accept": "application/vnd.github.raw"})
        if rr is not None and rr.status_code == 200:
            readme = re.sub(r"<[^>]+>", "", rr.text)[:3500]
        changes.append({
            "repo": name,
            "url": repo["html_url"],
            "description": repo.get("description") or "",
            "language": repo.get("language"),
            "topics": repo.get("topics", []),
            "homepage": repo.get("homepage") or "",
            "stars": repo.get("stargazers_count", 0),
            "created_at": repo.get("created_at"),
            "pushed_at": pushed,
            "status": "new" if is_new else "updated",
            "already_on_site": f"github.com/{user}/{name}".lower() in known_links,
            "readme_excerpt": readme,
        })
    return changes


def mark_github_seen(changes: list[dict], state: dict) -> None:
    for c in changes:
        state.setdefault("repos", {})[c["repo"]] = c["pushed_at"]


# ─────────────────────────────── 3. Web watch ─────────────────────────────
def _name_tokens(name: str) -> list[str]:
    return [t.lower() for t in name.split() if len(t) > 2]


def _mentions_author(text: str, name: str) -> bool:
    low = text.lower()
    toks = _name_tokens(name)
    # require the two family-name tokens ("fokam", "ninyim") to avoid homonyms
    return all(t in low for t in toks[-2:])


def scan_web(name: str, orcid: str | None, state: dict) -> list[dict]:
    found: list[dict] = []

    # OpenAlex (scholarly works)
    r = http_get("https://api.openalex.org/works", params={"search": f'"{name}"', "per-page": 25})
    if r is not None and r.status_code == 200:
        for w in r.json().get("results", []):
            authors = ", ".join(a["author"]["display_name"] for a in w.get("authorships", []))
            if not _mentions_author(authors, name):
                continue
            found.append({"source": "openalex", "id": w.get("doi") or w.get("id"), "title": w.get("title"),
                          "date": w.get("publication_date"), "authors": authors,
                          "venue": ((w.get("primary_location") or {}).get("source") or {}).get("display_name"),
                          "url": w.get("doi") or w.get("id")})

    # Zenodo (software, datasets, posters, preprints)
    r = http_get("https://zenodo.org/api/records", params={"q": f'creators.name:"{name.split()[-2]} {name.split()[-1]}"', "size": 25, "sort": "mostrecent"})
    if r is not None and r.status_code == 200:
        for h in r.json().get("hits", {}).get("hits", []):
            m = h.get("metadata", {})
            authors = ", ".join(c.get("name", "") for c in m.get("creators", []))
            if not _mentions_author(authors, name):
                continue
            found.append({"source": "zenodo", "id": h.get("conceptdoi") or h.get("doi"), "title": m.get("title"),
                          "date": m.get("publication_date"), "authors": authors,
                          "venue": f"Zenodo ({(m.get('resource_type') or {}).get('title', '')})",
                          "url": f"https://doi.org/{h.get('conceptdoi') or h.get('doi')}",
                          "description": re.sub(r"<[^>]+>", "", m.get("description", ""))[:800]})

    # ORCID public record
    if orcid:
        r = http_get(f"https://pub.orcid.org/v3.0/{orcid}/works", {"Accept": "application/json"})
        if r is not None and r.status_code == 200:
            for g in r.json().get("group", []):
                s = (g.get("work-summary") or [{}])[0]
                title = ((s.get("title") or {}).get("title") or {}).get("value")
                pd = s.get("publication-date") or {}
                year = (pd.get("year") or {}).get("value")
                ext = ((s.get("external-ids") or {}).get("external-id") or [])
                url = next((e.get("external-id-url", {}) or {} for e in ext), {}).get("value") if ext else None
                found.append({"source": "orcid", "id": f"orcid:{s.get('put-code')}", "title": title, "date": year,
                              "venue": (s.get("journal-title") or {}).get("value") if s.get("journal-title") else s.get("type"),
                              "url": url or f"https://orcid.org/{orcid}"})

    # arXiv
    fam = name.split()[-2:]
    r = http_get("https://export.arxiv.org/api/query", params={"search_query": f'au:"{fam[0]}_{fam[1]}" OR au:"{" ".join(fam)}"', "max_results": 20})
    if r is not None and r.status_code == 200:
        for entry in re.findall(r"<entry>(.*?)</entry>", r.text, re.S):
            title = re.sub(r"\s+", " ", (re.search(r"<title>(.*?)</title>", entry, re.S) or [None, ""])[1]).strip()
            link = (re.search(r"<id>(.*?)</id>", entry) or [None, ""])[1]
            authors = ", ".join(re.findall(r"<name>(.*?)</name>", entry))
            if title and _mentions_author(authors, name):
                found.append({"source": "arxiv", "id": link, "title": title, "authors": authors, "url": link,
                              "date": ((re.search(r"<published>(.*?)</published>", entry) or [None, ""])[1])[:10]})

    # Optional general web search (Serper.dev — Google results)
    key = os.getenv("SERPER_API_KEY")
    if key:
        try:
            resp = requests.post("https://google.serper.dev/search", timeout=HTTP_TIMEOUT,
                                 headers={"X-API-KEY": key, "Content-Type": "application/json"},
                                 json={"q": f'"{name}"', "num": 20})
            if resp.ok:
                for it in resp.json().get("organic", []):
                    blob = f"{it.get('title', '')} {it.get('snippet', '')}"
                    if _mentions_author(blob, name) or "fokam" in blob.lower():
                        found.append({"source": "web", "id": it.get("link"), "title": it.get("title"),
                                      "url": it.get("link"), "snippet": it.get("snippet"), "date": it.get("date")})
        except requests.RequestException as e:
            log(f"Serper search failed: {e}")

    seen = set(state.setdefault("web_ids", []))
    fresh, ids = [], set()
    for f in found:
        fid = str(f.get("id") or f.get("url") or f.get("title"))
        if fid and fid not in seen and fid not in ids:
            ids.add(fid)
            f["id"] = fid
            fresh.append(f)
    return fresh


def mark_web_seen(items: list[dict], state: dict) -> None:
    ids = state.setdefault("web_ids", [])
    for it in items:
        if it["id"] not in ids:
            ids.append(it["id"])


# ─────────────────────────────── 4. LLM ───────────────────────────────────
SYSTEM_PROMPT = """You maintain the bilingual (French / English) data file of a personal academic and entrepreneurial website.
The site owner is a researcher AND an entrepreneur. You receive the current data and NEW source material
(CV text, GitHub repositories, web findings). Return ONLY a JSON patch, no prose, no markdown fences.

Absolute rules:
1. Every new or updated entry MUST be provided in BOTH "fr" and "en", native-level and professional.
   Translate faithfully when a source exists in only one language. French uses correct accents and typography.
2. Never invent facts, numbers, awards, venues, co-authors or dates. Use only what the sources state.
   If a detail is uncertain, leave it out. Do not inflate results.
3. Never duplicate: if something already exists (same project, publication, job, award — even under a
   different wording), put changes in "update" with its existing id, or skip it.
4. New ids are lowercase kebab-case, prefixed: news-, pub-, tl-; project ids are short slugs. Shared between fr and en.
5. Dates: "YYYY-MM-DD", "YYYY-MM" or "YYYY". Timeline "end" is "" for ongoing roles and single-date honors.
6. Keep the existing tone: concise, precise, editorial. Case studies have three paragraphs: problem, method, results.
7. Add a news item for each genuinely notable new development (new paper, award, release, position) — not for
   routine commits. A newly published repository that is a real research or product project deserves a project
   entry (category "research" or "venture") and usually one news item.
8. Do not touch: name, email, CV links, ui strings. Do not delete anything.

Patch schema (omit empty parts):
{
  "summary": "one-line English description of what changed",
  "add": {
    "news":         [{"id": "...", "fr": {"date","tag","title","text","link"}, "en": {...same keys}}],
    "projects":     [{"id": "...", "fr": {"category","featured","year","title","summary","tags":[],"status",
                       "case":{"problem","method","results"},"stack":[],"links":{"github","demo","paper"}}, "en": {...}}],
    "publications": [{"id": "...", "fr": {"year","type","authors","title","venue","note","link"}, "en": {...}}],
    "timeline":     [{"id": "...", "fr": {"type","start","end","title","org","place","text"}, "en": {...}}]
  },
  "update": {
    "<collection>": [{"id": "<existing id>", "fr": {<only changed fields>}, "en": {<same fields>}}]
  },
  "profile": {"fr": {<subset of: role, headline, bio, highlights, interests, location>}, "en": {...}},
  "skills":  {"fr": [{"group","items":[]}], "en": [...]}   // only new items/groups; existing ones are kept
}
Allowed values — projects.category: research | venture; publications.type: paper | poster | preprint | thesis |
software | talk; timeline.type: experience | education | honor | leadership.
If nothing deserves a change, return {"summary": "no change"}."""


def build_user_prompt(data: dict, cvs: list[dict], repos: list[dict], web: list[dict]) -> str:
    current = {lang: {k: v for k, v in data[lang].items() if k != "ui"} for lang in LANGS}
    parts = [
        f"TODAY: {dt.date.today().isoformat()}",
        "CURRENT DATA (do not repeat it, only patch it):",
        json.dumps(current, ensure_ascii=False),
    ]
    if cvs:
        parts.append("NEW OR CHANGED CV FILES (may be French or English only — always produce both languages):")
        for c in cvs:
            parts.append(f"--- {c['file']} (detected language: {c['lang']}) ---\n{c['text']}")
    if repos:
        parts.append("GITHUB REPOSITORIES — NEW OR UPDATED SINCE LAST RUN:")
        parts.append(json.dumps(repos, ensure_ascii=False))
    if web:
        parts.append("WEB FINDINGS — NOT SEEN BEFORE (verify they really concern the site owner before using):")
        parts.append(json.dumps(web, ensure_ascii=False))
    parts.append("Return the JSON patch now.")
    return "\n\n".join(parts)


def call_llm(system: str, user: str) -> str:
    provider = os.getenv("LLM_PROVIDER", "auto").lower()
    if provider == "auto":
        provider = "anthropic" if os.getenv("ANTHROPIC_API_KEY") else "gemini" if os.getenv("GEMINI_API_KEY") else ""
    if not provider:
        raise RuntimeError("No LLM key: set ANTHROPIC_API_KEY or GEMINI_API_KEY.")
    model = os.getenv("LLM_MODEL") or DEFAULT_MODELS[provider]
    log(f"calling {provider} / {model}")

    if provider == "anthropic":
        r = requests.post(
            "https://api.anthropic.com/v1/messages",
            timeout=300,
            headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": model, "max_tokens": 16000, "temperature": 0.2, "system": system,
                  "messages": [{"role": "user", "content": user}]},
        )
        r.raise_for_status()
        return "".join(b.get("text", "") for b in r.json().get("content", []) if b.get("type") == "text")

    if provider == "gemini":
        r = requests.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            timeout=300,
            headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"], "content-type": "application/json"},
            json={"systemInstruction": {"parts": [{"text": system}]},
                  "contents": [{"role": "user", "parts": [{"text": user}]}],
                  "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json", "maxOutputTokens": 16000}},
        )
        r.raise_for_status()
        cands = r.json().get("candidates", [])
        return "".join(p.get("text", "") for p in (cands[0]["content"]["parts"] if cands else []))

    raise RuntimeError(f"Unknown LLM_PROVIDER '{provider}'")


def parse_patch(text: str) -> dict:
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < 0:
        raise ValueError("LLM returned no JSON object")
    return json.loads(text[start:end + 1])


# ─────────────────────────────── 5. Merge ─────────────────────────────────
class PatchError(Exception):
    pass


def _check_entry(col: str, entry_id: str, body: dict) -> None:
    missing = [k for k in REQUIRED[col] if k != "id" and not body.get(k)]
    if missing:
        raise PatchError(f"{col}/{entry_id}: missing {missing}")
    for (c, field), allowed in ALLOWED_ENUMS.items():
        if c == col and body.get(field) not in allowed:
            raise PatchError(f"{col}/{entry_id}: invalid {field}={body.get(field)!r}")
    if col == "projects":
        case = body.get("case") or {}
        if not all(case.get(k) for k in ("problem", "method", "results")):
            raise PatchError(f"projects/{entry_id}: incomplete case study")


def _deep_merge(dst: dict, src: dict) -> None:
    for k, v in src.items():
        if k == "id":
            continue
        if isinstance(v, dict) and isinstance(dst.get(k), dict):
            _deep_merge(dst[k], v)
        else:
            dst[k] = v


def apply_patch(data: dict, patch: dict) -> tuple[dict, list[str]]:
    new = copy.deepcopy(data)
    changes: list[str] = []

    for col, items in (patch.get("add") or {}).items():
        if col not in COLLECTIONS:
            continue
        existing = {e["id"] for e in new["en"][col]} | {e["id"] for e in new["fr"][col]}
        for item in items or []:
            eid = str(item.get("id", "")).strip()
            if not eid or not all(isinstance(item.get(l), dict) for l in LANGS):
                raise PatchError(f"add/{col}: entry without id or without both languages: {eid!r}")
            if eid in existing:
                log(f"skip add {col}/{eid}: id exists")
                continue
            for lang in LANGS:
                body = {"id": eid, **{k: v for k, v in item[lang].items() if k != "id"}}
                _check_entry(col, eid, body)
                if col in ("news",):
                    new[lang][col].insert(0, body)
                else:
                    new[lang][col].append(body)
            existing.add(eid)
            changes.append(f"+ {col}/{eid}")

    for col, items in (patch.get("update") or {}).items():
        if col not in COLLECTIONS:
            continue
        for item in items or []:
            eid = item.get("id")
            if not all(isinstance(item.get(l), dict) for l in LANGS):
                raise PatchError(f"update/{col}/{eid}: both languages are required")
            if set(item["fr"]) != set(item["en"]):
                raise PatchError(f"update/{col}/{eid}: fr and en must change the same fields")
            targets = {l: next((e for e in new[l][col] if e["id"] == eid), None) for l in LANGS}
            if not all(targets.values()):
                log(f"skip update {col}/{eid}: unknown id")
                continue
            for lang in LANGS:
                _deep_merge(targets[lang], item[lang])
                _check_entry(col, eid, targets[lang])
            changes.append(f"~ {col}/{eid}")

    prof = patch.get("profile") or {}
    if all(isinstance(prof.get(l), dict) for l in LANGS):
        keys = (set(prof["fr"]) & set(prof["en"])) & PROFILE_EDITABLE
        for lang in LANGS:
            for k in keys:
                if prof[lang][k]:
                    new[lang]["profile"][k] = prof[lang][k]
        if keys:
            changes.append(f"~ profile ({', '.join(sorted(keys))})")

    skills = patch.get("skills") or {}
    if all(isinstance(skills.get(l), list) for l in LANGS) and len(skills["fr"]) == len(skills["en"]):
        added = 0
        for i in range(len(skills["en"])):
            gfr, gen = skills["fr"][i], skills["en"][i]
            idx = next((j for j, g in enumerate(new["en"]["skills"]) if g["group"].lower() == str(gen.get("group", "")).lower()), None)
            if idx is None:
                new["fr"]["skills"].append({"group": gfr["group"], "items": list(gfr.get("items", []))})
                new["en"]["skills"].append({"group": gen["group"], "items": list(gen.get("items", []))})
                added += 1
                continue
            for lang, g in (("fr", gfr), ("en", gen)):
                cur = new[lang]["skills"][idx]["items"]
                for it in g.get("items", []):
                    if it not in cur:
                        cur.append(it)
                        added += 1
        if added:
            changes.append(f"~ skills (+{added})")

    validate(new)
    return new, changes


def validate(data: dict) -> None:
    for lang in LANGS:
        if lang not in data:
            raise PatchError(f"missing language branch {lang}")
    for col in COLLECTIONS:
        ids_fr = [e["id"] for e in data["fr"][col]]
        ids_en = [e["id"] for e in data["en"][col]]
        if sorted(ids_fr) != sorted(ids_en):
            raise PatchError(f"{col}: fr/en ids differ: {set(ids_fr) ^ set(ids_en)}")
        if len(set(ids_en)) != len(ids_en):
            raise PatchError(f"{col}: duplicate ids")
    if len(data["fr"]["skills"]) != len(data["en"]["skills"]):
        raise PatchError("skills: fr/en group count differs")


# ─────────────────────────────── main ─────────────────────────────────────
def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--seed-state", action="store_true")
    ap.add_argument("--skip-web", action="store_true")
    ap.add_argument("--skip-github", action="store_true")
    args = ap.parse_args()

    data = load_json(DATA_PATH, None)
    if data is None:
        log("data.json not found")
        return 1
    validate(data)
    state = load_json(STATE_PATH, {})

    user = os.getenv("GITHUB_USER") or data.get("meta", {}).get("github_user") or "MELAI-1"
    name = os.getenv("SEARCH_NAME") or data["en"]["profile"]["name"]
    orcid = os.getenv("ORCID_ID") or data.get("meta", {}).get("orcid")

    all_cvs, changed_cvs = scan_cvs(state)
    log(f"CVs: {len(all_cvs)} file(s), {len(changed_cvs)} new/changed")
    repos = [] if args.skip_github else scan_github(user, state, data)
    log(f"GitHub: {len(repos)} new/updated repo(s)")
    web = [] if args.skip_web else scan_web(name, orcid, state)
    log(f"Web: {len(web)} unseen item(s)")

    # Resume links are handled deterministically, never by the LLM.
    links = choose_cv_links(all_cvs)
    cv_changed = False
    for lang, path in links.items():
        if data[lang]["profile"].get("cv") != path:
            data[lang]["profile"]["cv"] = path
            cv_changed = True
            log(f"resume link ({lang}) -> {path}")

    def commit_state() -> None:
        for c in all_cvs:
            state.setdefault("cv_hashes", {})[c["file"]] = c["hash"]
        mark_github_seen(repos, state)
        mark_web_seen(web, state)
        state["last_run"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        if not args.dry_run:
            save_json(STATE_PATH, state)

    if args.seed_state:
        commit_state()
        if cv_changed and not args.dry_run:
            save_json(DATA_PATH, data)
        log("state seeded; no LLM call")
        return 0

    nothing_new = not (changed_cvs or repos or web)
    if nothing_new and not args.force:
        if cv_changed and not args.dry_run:
            data["meta"]["last_updated"] = dt.date.today().isoformat()
            save_json(DATA_PATH, data)
        commit_state()
        log("nothing new; done")
        return 0

    prompt = build_user_prompt(data, changed_cvs or (all_cvs if args.force else []), repos, web)
    patch = None
    for attempt in range(2):
        try:
            patch = parse_patch(call_llm(SYSTEM_PROMPT, prompt))
            new_data, changes = apply_patch(data, patch)
            break
        except (ValueError, PatchError, json.JSONDecodeError) as e:
            log(f"patch rejected ({e}); attempt {attempt + 1}/2")
            prompt += f"\n\nYOUR PREVIOUS PATCH WAS REJECTED: {e}. Fix it and return the full corrected JSON patch."
            patch = None
        except requests.HTTPError as e:
            log(f"LLM HTTP error: {e} — {getattr(e.response, 'text', '')[:500]}")
            return 1
    if patch is None:
        log("no valid patch; data.json left unchanged")
        return 1

    log(f"LLM summary: {patch.get('summary', '')}")
    for c in changes:
        log(c)

    if args.dry_run:
        print(json.dumps(patch, ensure_ascii=False, indent=2))
        return 0

    if changes or cv_changed:
        new_data.setdefault("meta", {})["last_updated"] = dt.date.today().isoformat()
        save_json(DATA_PATH, new_data)
        log("data.json updated")
    commit_state()
    return 0


if __name__ == "__main__":
    sys.exit(main())
