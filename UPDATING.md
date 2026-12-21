# Updating the website

**All the content lives in one file: [`data.json`](data.json).**
You never need to touch `index.html` or `app.js` to change the content.

The file has two blocks: **`en`** (English) and **`fr`** (French).
➡️ **Golden rule: every entry is added twice, once in `en` and once in `fr`, with the same `id`.**

---

## Option 1 — Edit directly on GitHub (nothing to install)

1. Open `data.json` on GitHub and click the pencil ✏️ (*Edit this file*).
2. Make your change (see the recipes below).
3. Click **Commit changes**.
4. The site updates itself in one to two minutes at https://melai-1.github.io.

Tip: before committing, paste the whole file into https://jsonlint.com to catch a missing comma or quote.

## Option 2 — Edit on your computer

```bash
# 1. edit data.json
# 2. check it
python check_data.py
# 3. preview at http://localhost:8000
python -m http.server 8000
# 4. publish
git add data.json && git commit -m "Update site content" && git push
```

---

## Recipes

### 📰 Add a news item (`news`)
Paste at the **top** of the `"news": [` list in `en`, then the French version in `fr`:

```json
{
  "id": "news-fdl-africa-2027",
  "date": "2026-12-23",
  "tag": "Programme",
  "title": "Short headline",
  "text": "One or two sentences.",
  "link": "https://..."
},
```

### 📄 Add a publication (`publications`)
```json
{
  "id": "pub-my-paper-2027",
  "year": "2027",
  "type": "paper",
  "authors": "Fokam Ninyim, A. M.",
  "title": "Paper title",
  "venue": "Conference or journal",
  "note": "Accepted · poster",
  "link": "https://doi.org/..."
},
```

### 🧪 Add a project (`projects`)
The easiest way is to **copy an existing project** and edit it.
- `category`: `research` or `venture`
- `featured`: `true` to highlight it, otherwise `false`
- `case` (the detailed case study) is optional.

Direct link to a project: `https://melai-1.github.io/#project=<id>`

### 🎓 Add an experience, degree or award (`timeline`)
```json
{
  "id": "tl-fdl-africa-2027",
  "type": "experience",
  "start": "2027-02",
  "end": "2027-03",
  "title": "Researcher",
  "org": "FDL Africa (Trillium Technologies)",
  "place": "Cape Town / remote",
  "text": "One sentence on what you did."
},
```
`type`: `experience`, `education`, `honor` or `leadership`.

### 📎 Replace the CV
Replace **`cv/CV_Astride_Fokam_EN.pdf`** with the new file, **keeping exactly the same name**.
To add a French CV, name it `cv/CV_Astride_Fokam_FR.pdf` and set
`"cv": "cv/CV_Astride_Fokam_FR.pdf"` in the `fr.profile` block.

### ✏️ Change the bio, title or links
`profile` block: `title`, `headline`, `bio`, `links` (in both `en` **and** `fr`).

---

## Dates
`2026`, `2026-12` or `2026-12-23`. The site formats them for each language.

## Common mistakes
| Problem | Fix |
|---|---|
| The page is blank | The JSON is broken (missing or extra comma). Run `python check_data.py` or use jsonlint.com |
| An entry shows in one language only | Add it to the other block too, with the same `id` |
| The CV button does not work | The file name in `cv/` does not match the one in `data.json` |
