# Mettre à jour mon site en 5 minutes

**Tout le contenu du site est dans un seul fichier : [`data.json`](data.json).**
Tu n'as jamais besoin de toucher à `index.html` ou `app.js`.

Le fichier a deux blocs : **`fr`** (français) et **`en`** (anglais).
➡️ **Règle d'or : chaque ajout se fait deux fois, une fois dans `fr` et une fois dans `en`, avec le même `id`.**

---

## La méthode la plus simple : directement sur GitHub (sans rien installer)

1. Ouvre `data.json` sur GitHub et clique sur le crayon ✏️ (*Edit this file*).
2. Fais ta modification (voir les recettes ci-dessous).
3. En bas, clique sur **Commit changes**.
4. Le site se met à jour tout seul en 1 à 2 minutes sur https://melai-1.github.io.

💡 Avant de valider, copie tout le fichier dans https://jsonlint.com pour vérifier qu'il n'y a pas d'erreur de virgule ou de guillemet.

## La méthode sur ton ordinateur

```bash
# 1. modifier data.json
# 2. vérifier
python check_data.py
# 3. voir le site en local : http://localhost:8000
python -m http.server 8000
# 4. publier
git add data.json && git commit -m "Update site content" && git push
```

`check_data.py` vérifie que le JSON est valide, que `fr` et `en` ont les mêmes entrées, que les dates sont au bon format et que le CV existe.

---

## Les recettes

### 📰 Ajouter une actualité (`news`)
Copie ce bloc **en haut** de la liste `"news": [` dans `fr`, puis la version anglaise dans `en` :

```json
{
  "id": "news-fdl-africa-2027",
  "date": "2026-12-23",
  "tag": "Programme",
  "title": "Titre court de l'actualité",
  "text": "Une ou deux phrases.",
  "link": "https://..."
},
```

### 📄 Ajouter une publication (`publications`)
```json
{
  "id": "pub-mon-article-2027",
  "year": "2027",
  "type": "paper",
  "authors": "Fokam Ninyim, A. M.",
  "title": "Titre de l'article",
  "venue": "Nom de la conférence ou de la revue",
  "note": "Accepté · poster",
  "link": "https://doi.org/..."
},
```

### 🧪 Ajouter un projet (`projects`)
Le plus simple : **copie un projet existant** et modifie-le.
- `category` : `research` ou `venture`
- `featured` : `true` pour l'afficher en avant, sinon `false`
- `case` (l'étude de cas détaillée) est facultatif.

Lien direct vers un projet : `https://melai-1.github.io/#project=<id>`

### 🎓 Ajouter une expérience, un diplôme ou un prix (`timeline`)
```json
{
  "id": "tl-fdl-africa-2027",
  "type": "experience",
  "start": "2027-02",
  "end": "2027-03",
  "title": "Researcher",
  "org": "FDL Africa (Trillium Technologies)",
  "place": "Cape Town / remote",
  "text": "Une phrase sur ce que tu as fait."
},
```
`type` : `experience`, `education`, `honor` ou `leadership`.

### 📎 Changer de CV
Remplace le fichier **`cv/CV_Astride_Fokam_EN.pdf`** par ton nouveau CV, **en gardant exactement le même nom**.
Si tu ajoutes un CV en français, nomme-le `cv/CV_Astride_Fokam_FR.pdf`, puis dans `data.json` mets
`"cv": "cv/CV_Astride_Fokam_FR.pdf"` dans le bloc `fr.profile`.

### ✏️ Changer ta bio, ton titre ou tes liens
Bloc `profile` : champs `title`, `headline`, `bio`, `links` (dans `fr` **et** `en`).

---

## Les dates
`2026`, `2026-12` ou `2026-12-23`. Le site les affiche automatiquement dans la bonne langue.

## Les erreurs les plus fréquentes
| Erreur | Solution |
|---|---|
| Le site devient blanc | Le JSON est cassé : une virgule manque ou est en trop. Lance `python check_data.py` ou utilise jsonlint.com |
| Une entrée n'apparaît que dans une langue | Ajoute-la aussi dans l'autre bloc, avec le même `id` |
| Le bouton CV ne marche pas | Le nom du fichier dans `cv/` ne correspond pas à celui écrit dans `data.json` |

## Et la mise à jour automatique ?
Le script `update_agent.py` peut aussi mettre à jour `data.json` tout seul chaque dimanche (voir le `README.md`).
Il ne supprime jamais rien. Tes modifications manuelles restent prioritaires.
