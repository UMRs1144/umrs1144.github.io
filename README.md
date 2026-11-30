# Site provisoire de l'UMR-S 1144

Site statique de l'unité Inserm UMR-S 1144 « Optimisation Thérapeutique en Neuropharmacologie »,
reconstruit à partir de l'ancien site umrs1144.com (archive du Wayback Machine, avril 2026).
Il est conçu pour être hébergé gratuitement sur **GitHub Pages** en attendant le nouvel hébergement.

Aucun outil à installer : ce sont des pages HTML simples, une feuille de style et un petit script.

## Mettre le site en ligne (une seule fois)

1. Créer un compte ou, mieux, une **organisation** GitHub pour l'unité (par exemple `umr1144`),
   pour que le site ne dépende pas d'une seule personne.
2. Créer un dépôt **public** (par exemple `site`) et y déposer tout le contenu de ce dossier
   (bouton *Add file > Upload files*, en glissant les fichiers et dossiers, y compris `.github`).
3. Dans le dépôt : *Settings > Pages > Build and deployment > Source* : choisir **GitHub Actions**.
4. Le workflow « Publier le site » se lance tout seul (onglet *Actions*). Il récupère les images
   et PDF sur archive.org puis publie le site, en général en moins de deux minutes.
5. Adresse obtenue : `https://<organisation>.github.io/<dépôt>/`
   (ou `https://<organisation>.github.io/` si le dépôt s'appelle `<organisation>.github.io`).

Pour garder les images dans le dépôt lui-même (recommandé à terme), lancer une fois
`bash scripts/fetch_assets.sh` sur un ordinateur, puis déposer le contenu de `assets/img` et `assets/docs`.
Tant qu'une image manque, le site affiche automatiquement sa copie archivée.

## Garder l'adresse www.umrs1144.com (si l'unité contrôle encore le nom de domaine)

1. *Settings > Pages > Custom domain* : saisir `www.umrs1144.com` et enregistrer.
2. Chez le registraire du domaine, créer un enregistrement DNS `CNAME` :
   `www` → `<organisation>.github.io`.
3. Pour le domaine nu `umrs1144.com`, créer des enregistrements `A` vers
   185.199.108.153, 185.199.109.153, 185.199.110.153 et 185.199.111.153.
4. Cocher *Enforce HTTPS* une fois le certificat émis.

Les anciennes adresses (par exemple `42+organisation-de-lunite.html`) redirigent vers les nouvelles pages.

## Arborescence

Elle suit le document « Arborescence_UMRS1144_finale_AA » (novembre 2026).

| Rubrique | Pages |
| --- | --- |
| Laboratoire | `unite.html` (Présentation), `membres.html`, `plateaux.html` (Ressources technologiques), `actualites.html`, `acces.html` (Venir à l’UMR1144), `rejoindre.html` |
| Recherche | `equipes.html` (Nos équipes), `equipe-1.html` à `equipe-5.html`, `publications-equipe-2.html` |
| Activités scientifiques | `seminaires.html`, `theses.html`, `publications.html` |
| Formations | `formations.html` (masters, écoles doctorales, tutoriels) |
| En-tête | Rechercher (`recherche.html`), Contact (`contact.html`), Réserver (site GRR), EN (`en.html`) |

## Modifier le contenu

Chaque page est un fichier HTML que l'on peut modifier directement sur GitHub (icône crayon) ;
la publication suit automatiquement. Exceptions : les blocs placés entre deux commentaires
`<!-- nom:debut -->` et `<!-- nom:fin -->` sont **générés** (voir ci-dessous) : les modifier
dans les fichiers de données, pas dans la page.

- Ajouter une actualité : copier un bloc `<article class="news">` dans `actualites.html`
  (et, si besoin, une carte dans la section Actualités de `index.html`).
- Ajouter une image : la déposer dans `assets/img/` et l'appeler avec `<img src="assets/img/nom.jpg" alt="description">`.

## Données et blocs générés (Python 3, sans module supplémentaire)

- **Membres** : `data/membres.csv` (une ligne par personne, une seule fiche par membre).
  Ce fichier alimente l'annuaire (`membres.html`), la liste des membres de chaque équipe et la page
  `acces.html` (lieux de travail). Pour importer une nouvelle version de la liste Excel de l'unité :
  `python scripts/import_membres.py "liste.xlsx"` (module `openpyxl`). Les adresses électroniques
  et les liens de la feuille ne sont **pas** importés, le dépôt étant public.
- **Équipes** : `data/equipes.json` (intitulés, axes, co-direction, flux PubMed, illustration).
- **Menu et pied de page** : `partials/header.html` et `partials/footer.html`, recopiés dans toutes les pages.
- Après toute modification de ces fichiers : `python scripts/build_site.py`. Le script régénère les blocs,
  le menu, `sitemap.xml` et l'index de recherche (`assets/data/recherche.json`).
  Si `publications-equipe-2.html` est reconstruite, lancer `build_site.py` ensuite.
- **Flux PubMed** : `scripts/fetch_feeds.py` télécharge les flux des cinq équipes dans
  `assets/data/pubmed-equipe-N.json`. Le workflow le lance à chaque publication et chaque jour ;
  si PubMed ne répond pas, la version précédente est conservée.

## Outils de maintenance (facultatifs, Python 3 + Pillow)

- Adresse actuelle du site : https://umrs1144.github.io/.
  Si l'adresse change (par exemple retour à www.umrs1144.com), mettre à jour les balises
  `<link rel="canonical">` des pages, `sitemap.xml` et `robots.txt`.
- Après l'ajout d'une image dans `assets/img/` :
  `python scripts/optimize_images.py` (recompression et version WebP), puis
  `python scripts/add_picture_tags.py` (balises `<picture>`, `width` et `height`).
  Sans ces outils, une simple balise `<img>` fonctionne aussi.
- `publications-equipe-2.html` est produite par `scripts/build_publications_equipe2.py`
  à partir de la page archivée (mode d'emploi en tête du script). On peut aussi la modifier à la main.
- Vérification du HTML : `npx html-validate *.html` (règles dans `.htmlvalidate.json`).

## Identité visuelle

- Couleur principale : le bordeaux de l'Université Paris Cité (`#8a1538`, relevé sur u-paris.fr),
  avec des tons dérivés. Toutes les couleurs sont des variables en tête de `assets/css/style.css`.
- Titres en police serif du système (Palatino, Georgia...), texte courant en police sans serif du système :
  aucune police n'est téléchargée.
- Emblème, dessin de la cour et signatures des tutelles : fichiers d'origine dans `assets/brand/sources/`
  (non modifiés). `scripts/build_brand.mjs` en extrait les éléments, `scripts/build_brand_art.py` produit
  l'emblème recoloré, l'illustration d'accueil, les filigranes et l'icône d'onglet (`assets/img/brand/`).
  Les signatures Université Paris Cité et Inserm sont reprises telles quelles, sans modification.
- Image de partage sur les réseaux : `assets/img/brand/og-image.jpg`, source `assets/brand/og-image.html`.
- Icônes (adresse, réseau, orbite, une par équipe) : dessinées en SVG ; celles des équipes sont dans
  `scripts/build_site.py`.
- Illustrations des équipes et des formations (`assets/img/illu-*.jpg`) : images conceptuelles générées,
  issues de la maquette « UMR-S 1144 : Audit et maquette du nouveau site » ; elles ne représentent
  ni des résultats ni du matériel de l'unité.

## Ce qui a changé par rapport à l'ancien site

- Plus de publicité ni de scripts tiers, aucun cookie ; pages légères et adaptées au mobile.
- Formulaire de contact, espace membre, commentaires et flux RSS supprimés (ils nécessitaient un serveur PHP) :
  le contact se fait par courriel et l'espace membres pointe vers le site de réservation GRR.
- Listes de thèses, HDR et stages regroupées dans des sections repliables.
- Les mentions légales indiquent GitHub comme hébergeur.
