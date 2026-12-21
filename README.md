# Astride Melvin Fokam Ninyim — site personnel / personal website

Site bilingue (FR / EN), statique, auto-évolutif. Hébergement : GitHub + Vercel (gratuit).

```
my_website/
├── index.html                    # structure, Tailwind (CDN), polices, thème
├── app.js                        # rendu FR/EN, dark mode, filtres, modale d'étude de cas
├── data.json                     # TOUT le contenu : { meta, fr: {...}, en: {...} }
├── cv/
│   ├── CV_Astride_Fokam_FR.pdf   # bouton « Télécharger le CV » en mode FR
│   ├── CV_Astride_Fokam_EN.pdf   # bouton « Download Resume » en mode EN
│   └── …                         # tout autre CV (.pdf .docx .md .txt) est lu par l'agent
├── update_agent.py               # agent : CV + GitHub + veille web → LLM → patch bilingue de data.json
├── requirements.txt
├── .agent/state.json             # mémoire de l'agent (hash des CV, dépôts et publications déjà vus)
├── .github/workflows/auto-update.yml
├── vercel.json / .vercelignore
└── README.md
```

## Publier (≈ 10 min)

1. **GitHub** — créer un dépôt (ex. `MELAI-1/website`), puis dans ce dossier :
   ```bash
   git init -b main && git add . && git commit -m "Initial site"
   git remote add origin https://github.com/MELAI-1/website.git && git push -u origin main
   ```
2. **Vercel** — vercel.com → *Add New → Project* → importer le dépôt → Framework preset : **Other**, pas de
   commande de build, *Output directory* : racine. *Deploy*. Chaque push (y compris ceux de l'agent) redéploie.
   Domaine perso : *Settings → Domains*.
3. **Agent automatique** — dans le dépôt GitHub : *Settings → Secrets and variables → Actions* :
   - Secret `ANTHROPIC_API_KEY` **ou** `GEMINI_API_KEY` (un seul suffit ; Anthropic est prioritaire si les deux existent).
   - Optionnel : secret `SERPER_API_KEY` (recherche Google générale), variables `LLM_PROVIDER`
     (`anthropic` | `gemini`) et `LLM_MODEL` (par défaut `claude-sonnet-5-5` / `gemini-2.5-flash`).
   - *Settings → Actions → General → Workflow permissions* : **Read and write**.
   - Test : onglet *Actions → Auto-update site data → Run workflow*.

## Fonctionnement de l'agent

| Déclencheur | Action |
|---|---|
| Push dans `cv/**` | lit le(s) CV nouveau(x) ou modifié(s), même s'ils n'existent qu'en une langue |
| Dimanche 06:00 UTC | dépôts GitHub nouveaux/mis à jour + OpenAlex, Zenodo, ORCID, arXiv (+ Serper) |
| Manuel | `workflow_dispatch`, option *force* |

Si rien n'est nouveau, **aucun appel LLM** n'est fait. Sinon le LLM renvoie un *patch* (ajouts / mises à jour,
toujours en `fr` **et** `en`), que le script fusionne de façon déterministe : rien n'est supprimé, les ids
existants ne sont jamais dupliqués, et le fichier n'est écrit que si les branches FR et EN restent alignées.
Les liens des CV sont choisis par le script, jamais par le LLM (fichier canonique, sinon le PDF le plus récent
de la langue, sinon celui de l'autre langue).

En local :
```bash
pip install -r requirements.txt
ANTHROPIC_API_KEY=... python update_agent.py --dry-run   # affiche le patch sans rien écrire
python -m http.server 8000                               # puis http://localhost:8000
```

## Modifier le contenu à la main

👉 **Guide pas à pas : [MISE_A_JOUR.md](MISE_A_JOUR.md)** (recettes prêtes à copier, et `python check_data.py` pour vérifier avant de publier).

Tout est dans `data.json`. Règle d’or : chaque entrée existe dans `fr` **et** `en` avec le **même `id`**.
Dates : `AAAA-MM-JJ`, `AAAA-MM` ou `AAAA` (formatées automatiquement selon la langue).
Catégories de projets : `research` | `venture`. Types de parcours : `experience` | `education` | `honor` | `leadership`.
Une étude de cas est accessible directement par URL : `/#project=greenguard`.
