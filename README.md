# Astride Melvin Fokam Ninyim — personal website

Source of **[melai-1.github.io](https://melai-1.github.io)**: a bilingual (English / French), static,
dependency-free personal site, served by GitHub Pages.

```
├── index.html       # page structure, styles (Tailwind via CDN), fonts, theme
├── app.js           # renders every section from data.json, language and theme switch, filters, case-study modal
├── data.json        # ALL the content: { meta, fr: {...}, en: {...} }
├── cv/              # downloadable CV (CV_Astride_Fokam_EN.pdf)
├── check_data.py    # validates data.json before publishing
├── UPDATING.md      # step-by-step guide to update the content by hand
└── vercel.json      # optional: config if the site is also deployed on Vercel
```

## Updating the content

Everything is edited **by hand in a single file, `data.json`**: no build step, no framework, no automation.
See **[UPDATING.md](UPDATING.md)** for copy-paste recipes (news, publications, projects, experience, CV).

Before publishing, run:

```bash
python check_data.py
```

It checks that the JSON is valid, that the English and French blocks contain the same entries,
that dates are well formed and that the CV file exists.

## Running locally

```bash
python -m http.server 8000
# then open http://localhost:8000
```

## Publishing

Push to `main`. GitHub Pages rebuilds the site in one to two minutes.

## Licence

Content © Astride Melvin Fokam Ninyim. All rights reserved.
