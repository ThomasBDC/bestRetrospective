# Rétrospective

Une rétrospective annuelle jouable dans le navigateur. Tout le contenu vient d'un fichier de données : on change le fichier, on obtient une autre rétrospective.

```
npm install
npm run dev      # jouer en local
npm test         # vérifier la lecture des données et que tout reste accessible dans le monde
npm run build    # fabriquer le site statique dans dist/
```

## Ajouter une rétrospective

1. Créer un dossier `public/retros/<nom>/` avec un fichier `retro.json` et un sous-dossier `photos/`.
2. L'ouvrir avec `?retro=<nom>`, ou en faire celle par défaut dans `src/config.ts`.

`public/retros/demo/retro.json` sert de modèle complet. Seuls `titre`, `annee`, et pour chaque événement `date` et `titre`, sont obligatoires.

```json
{
  "titre": "Notre année",
  "sousTitre": "",
  "annee": 2026,
  "personnages": [
    { "id": "lou", "nom": "Lou", "cheveux": "#c9682f", "peau": "#f7d3b4", "haut": "#3f9a5d", "bas": "#5b4a3a", "coiffure": "long" }
  ],
  "mois": { "7": { "titre": "La plage", "resume": "Deux semaines de sel et de siestes." } },
  "evenements": [
    {
      "date": "2026-07-11",
      "dateFin": "2026-07-25",
      "titre": "Deux semaines à la mer",
      "lieu": "Belle-Île",
      "texte": "Lever à dix heures, baignade à onze.",
      "decor": "bateau",
      "photos": ["photos/mer.jpg", { "src": "photos/soir.jpg", "legende": "Le dernier soir." }],
      "paroles": [{ "qui": "lou", "dit": "Elle est bonne une fois qu'on y est." }]
    }
  ],
  "chiffres": [{ "valeur": "9 840 km", "legende": "parcourus cette année." }]
}
```

- **`decor`** : l'objet qui représente l'événement dans le jeu. Au choix : `tableau` (par défaut, montre la photo en miniature), `gateau`, `cadeau`, `maison`, `tente`, `feu`, `valise`, `avion`, `train`, `voiture`, `velo`, `bateau`, `scene`, `trophee`, `fusee`, `ordinateur`, `livre`, `table`, `coeur`, `landau`, `chat`.
- **`personnages`** : on choisit l'un d'eux pour jouer. `coiffure` : `court`, `long` ou `casquette`. Ceux qui ont une phrase dans `paroles` attendent à côté de l'événement (deux au maximum par événement).
- **`chiffres`** : les grands nombres du bilan, au pied de la grande horloge de décembre.

Une erreur dans le fichier s'affiche à l'ouverture, avec la liste de tout ce qu'il faut corriger.

## Ajouter un mode d'affichage

Un mode est un dossier `src/modes/<id>/` dont `index.ts` exporte `mount(root, retro)` et rend une fonction de nettoyage. Il suffit de l'inscrire dans `src/modes/registry.ts` ; on l'ouvre avec `?mode=<id>`. Les données (`src/retro/`) sont communes à tous les modes.

## Le jeu (`src/modes/rpg/`)

- `world/` : la carte, le chemin et le placement automatique des souvenirs. Sans dépendance au navigateur, donc testable.
- `render/` : tous les graphismes, dessinés par le code. Aucun fichier d'image externe.
- `ui/` : boîte de dialogue, photos, carnet.
