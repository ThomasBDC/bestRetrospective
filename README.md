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

- **`decor`** : l'objet qui représente l'événement dans le jeu. Au choix : `tableau` (par défaut, montre la photo en miniature), `gateau`, `cadeau`, `maison`, `tente`, `feu`, `valise`, `avion`, `train`, `voiture`, `velo`, `bateau`, `scene`, `trophee`, `fusee`, `ordinateur`, `livre`, `table`, `coeur`, `landau`, `chat`, `stade`, `cravate`.
- **`personnages`** : on choisit l'un d'eux pour jouer. `coiffure` : `court`, `long` ou `casquette`. Ceux qui ont une phrase dans `paroles` attendent à côté de l'événement (deux au maximum par événement).
- **`chiffres`** : les grands nombres du bilan, au pied de la grande horloge de décembre.

Une erreur dans le fichier s'affiche à l'ouverture, avec la liste de tout ce qu'il faut corriger.

## Choisir un mode

La page d'accueil propose l'aventure ou la keynote. Une fois dans un mode, le menu en haut à droite ramène à l'accueil de la rétrospective, pour en changer, ou à « Mes projets ». Pour envoyer quelqu'un droit dans un mode, ajouter `?mode=rpg` ou `?mode=keynote` à l'adresse. En quittant l'éditeur par ce menu, le travail en cours est enregistré comme avec le triangle « Jouer ».

## Modifier une rétrospective

On modifie toujours un projet en ligne : le créer ou l'ouvrir dans [« Mes projets »](#les-projets-en-ligne), puis « Modifier ». La rétrospective d'exemple du site se regarde seulement. En haut de l'éditeur, on choisit ce qu'il montre ; les deux vues modifient la même rétrospective :

- **Aventure** : la carte du jeu, où l'on place les objets.
- **Keynote** (ou `&vue=keynote` dans l'adresse) : la page de présentation, sans ses animations. Cliquer sur un écran ou une tuile ouvre son formulaire, et l'aperçu suit chaque changement. Le triangle, en haut, ouvre la vraie page.

La liste de droite est commune : le titre, les mois, les événements et les chiffres. Le crayon ouvre le formulaire.

### La carte et les événements

Sans rien faire, le jeu place les souvenirs et le décor tout seul. Pour choisir :

- **Poser** : glisser un objet de la palette sur la carte, ou cliquer dessus puis cliquer sur la carte autant de fois qu'on veut (Échap pour arrêter).
- **Déplacer** : glisser l'objet, ou les flèches du clavier. Glisser le sol déplace la vue, la molette zoome.
- **Relier à un événement** : cliquer sur l'objet et choisir l'événement, ou glisser l'événement depuis la liste de droite sur un objet. Lâché sur un sol libre, il y pose son propre objet.
- **Modifier un événement** : le crayon à côté de son nom, dans la liste de droite. Titre, dates, lieu, texte, objet, photos et phrases des personnages. « Ajouter » en crée un nouveau, dans le mois affiché.
- **Retirer** : Suppr. **Annuler / rétablir** : Ctrl+Z / Ctrl+Y. **Enregistrer** : Ctrl+S.

### Enregistrer

« Enregistrer » envoie le travail en ligne, pour toutes les personnes du projet : voir [Les projets en ligne](#les-projets-en-ligne).

« Télécharger », dans le menu « ⋯ », donne **un seul fichier** qui contient tout : événements, carte et photos. Il sert de copie de secours, ou à créer un autre projet.

Pour publier un de ces fichiers avec le site, le ranger dans `public/retros/<nom>/retro.json` et supprimer l'ancien `carte.json`.

**Seule exception, pour travailler sur le code** : avec `npm run dev`, on peut aussi modifier les rétrospectives de `public/retros/`. « Enregistrer » écrit alors directement `retro.json` et `carte.json` dans `public/retros/<nom>/`, seulement ceux qui ont changé. Les photos ajoutées vont tout de suite dans `photos/`. Supprimer `carte.json` rend la carte automatique.

Dans tous les cas, les photos sont réduites et perdent leurs données cachées (lieu, appareil).

Tant que ce n'est pas enregistré, un brouillon reste dans le navigateur et revient à la prochaine ouverture.

Un événement sans objet sur la carte est placé tout seul, donc on peut en ajouter dans `retro.json` après coup. L'éditeur donne un `"id"` à chaque événement quand il écrit `retro.json` : c'est lui qui fait le lien avec la carte. Sans `id`, le lien se fait par la date et le titre, et se perd si on les change à la main.

Le relief, l'eau et le chemin principal ne se modifient pas ; les petits chemins vers les événements se tracent tout seuls.

## Les projets en ligne

« Mes projets », sur la page d'accueil, demande un compte (adresse e-mail et mot de passe). « Nouveau projet » propose de partir de zéro ou d'importer un fichier. S'il reste une rétrospective dans le navigateur, du temps où l'éditeur les gardait là, la page propose de la mettre en ligne ou de la supprimer.

- **Renommer** : le bouton sur chaque projet. C'est le même titre que dans l'éditeur, et toutes les personnes du projet le voient changer.
- **Modifier à plusieurs** : le propriétaire saisit l'adresse de la personne et lui envoie lui-même le lien d'invitation. Le lien ne sert qu'une fois, avec cette adresse.
- **Enregistrer** : si quelqu'un a enregistré entre-temps, les changements des deux sont gardés. Si les deux ont changé la même chose, l'éditeur demande quelle version garder. « Enregistrer » sans rien avoir changé récupère les changements des autres.
- **Importer** : dans l'éditeur, menu « ⋯ », un fichier remplace tout le contenu du projet (ou seulement sa carte, si c'est une carte seule). On peut annuler, et les autres ne voient rien avant « Enregistrer ».
- **Faire regarder** : un projet est privé. Le propriétaire peut créer un lien de lecture, qui s'ouvre sans compte, et le couper. Une page déjà ouverte garde ses photos six heures au plus.

Le site n'envoie aucun e-mail. Les adresses ne sont donc pas vérifiées, et un mot de passe oublié se change dans Supabase (**Authentication > Users**).

### Relier un projet Supabase

Le site est relié au projet « best-retrospective » (région de Paris, offre gratuite). Sans visite pendant environ une semaine, Supabase le met en pause : il faut alors le réveiller depuis leur site. Pour en relier un autre :

1. Appliquer `supabase/migrations/` au projet.
2. **Authentication > Sign In / Providers > Email** : désactiver « Confirm email », et demander au moins 8 caractères au mot de passe.
3. Mettre l'adresse du projet et sa clé « publishable » dans `src/config.ts`. Cette clé est publique ; la clé « secret », elle, ne doit jamais s'y trouver. Sans ces deux valeurs, le site permet seulement de regarder.

### Essayer en local

Avec Docker : `npx supabase start`, puis un fichier `.env.local` avec `VITE_SUPABASE_URL=http://127.0.0.1:54321` et `VITE_SUPABASE_CLE=` suivi de la clé `PUBLISHABLE_KEY` affichée. `npm run test:acces` vérifie alors qui a le droit de quoi. À relancer après chaque changement des règles.

### Le code (`src/enligne/`)

`projets.ts` parle à Supabase, `fusion.ts` assemble deux versions (sans dépendance au navigateur, donc testable), `page.ts` est la page des projets, `ancienne.ts` récupère une rétrospective restée dans le navigateur. Supabase n'est chargé que si on ouvre un projet en ligne.

## La keynote

« Keynote », sur la page d'accueil (ou `?mode=keynote`), montre la même rétrospective comme une page de présentation : un grand écran par mois, un ou deux temps forts, puis les autres événements dans une grille, et les `chiffres` à la fin.

- **Seul** : on fait défiler la page, ou on choisit un mois en haut.
- **Devant du monde** : « Présenter » (ou F) passe en plein écran. Flèches, Espace, Entrée ou télécommande avancent d'un écran ; Échap sort.
- **Choisir les temps forts** : `"tempsFort": true` sur un événement le met en grand, `false` le laisse toujours dans la grille. Dans l'éditeur, c'est le champ « Dans la keynote ». Dès qu'un mois a un temps fort choisi, seuls ceux-là sont en grand. Sinon, le site prend les événements qui ont des photos, des phrases ou une date précise.
- Un événement qui couvre un mois entier (du 1er au dernier jour) s'affiche sans date.
- Un `chiffre` de 9 caractères au plus devient une tuile ; plus long, il prend un écran entier ; si sa légende commence par « guillemets », c'est une citation.

## Mettre en ligne

Le site est publié par GitHub Pages. Chaque envoi sur la branche `main` lance les tests, construit le site et le met en ligne (`.github/workflows/pages.yml`). Si un test échoue, la version en ligne ne change pas.

À faire une seule fois : sur GitHub, **Settings > Pages > Build and deployment > Source**, choisir **GitHub Actions**.

Tout ce qui se trouve dans `public/` est publié, y compris les photos qu'aucun événement n'utilise.

## Ajouter un mode d'affichage

Un mode est un dossier `src/modes/<id>/` dont `index.ts` exporte `mount(root, retro, menu)` et rend une fonction de nettoyage. `menu` est le menu du haut, à placer dans la barre du haut. Il faut ensuite inscrire le mode dans `src/modes/registry.ts` : il s'ouvre avec `?mode=<id>`. La page d'accueil (`src/accueil/`) a une carte par mode, à ajouter à la main. Les données (`src/retro/`) sont communes à tous les modes.

## La keynote (`src/modes/keynote/`)

`plan.ts` choisit les temps forts et range les tuiles, sans dépendance au navigateur. `index.ts` construit la page et gère le défilement. Les couleurs de chaque mois sont en haut de `style.css`.

## Le jeu (`src/modes/rpg/`)

- `world/` : la carte, le chemin et le placement automatique des souvenirs. Sans dépendance au navigateur, donc testable.
- `render/` : tous les graphismes, dessinés par le code. Aucun fichier d'image externe.
- `ui/` : boîte de dialogue, photos, carnet.

L'éditeur (`src/modes/editeur/`) réutilise le monde et les graphismes du jeu. Un nouvel objet s'ajoute dans `world/catalog.ts` et `render/sprites.ts` : il apparaît alors dans la palette.
