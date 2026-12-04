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
| Formations | `formations.html` (parcours, écoles doctorales, candidatures) |
| Tutoriels | `tutoriels.html` (démarches pratiques de l’unité) |
| En-tête | Rechercher (`recherche.html`), Intranet (`intranet.html`), Contact (`contact.html`), Réserver (site GRR), EN (`en.html`) |

## Modifier le contenu

Chaque page est un fichier HTML que l'on peut modifier directement sur GitHub (icône crayon) ;
la publication suit automatiquement. Exceptions : les blocs placés entre deux commentaires
`<!-- nom:debut -->` et `<!-- nom:fin -->` sont **générés** (voir ci-dessous) : les modifier
dans les fichiers de données, pas dans la page.

- Ajouter une actualité : copier un bloc `<article class="news">` dans `actualites.html`
  (et, si besoin, une carte dans la section Actualités de `index.html`).
- Ajouter une image : la déposer dans `assets/img/` et l'appeler avec `<img src="assets/img/nom.jpg" alt="description">`.

## Administration (type WordPress) et contenus

- **Interface d'administration : https://umrs1144.github.io/admin/** (mode d'emploi : `admin/LISEZMOI.md`).
  Elle gère les membres, le contenu des équipes, les actualités et la page Intranet, sans toucher au code.
  Connexion par jeton GitHub personnel ; seules les personnes ayant un accès en écriture au dépôt peuvent enregistrer.
- Chaque membre a sa page `membres/<identifiant>.html` (photo, statut, équipe, ORCID, bouton « Contacter », publications
  récentes trouvées dans les flux PubMed de l'unité), générée à partir de sa fiche.
- Les contenus sont des fichiers JSON dans `content/` (un fichier par membre, par équipe, par actualité,
  plus `content/intranet.json`). On peut aussi les modifier directement sur GitHub.
- À chaque modification, GitHub Actions lance `scripts/build_site.py`, qui régénère les blocs des pages
  (entre `<!-- nom:debut -->` et `<!-- nom:fin -->`), le menu, le pied de page, `sitemap.xml` et l'index
  de recherche, puis publie. Un contenu invalide annule la publication (le site en ligne ne change pas).
- Pour travailler sur un ordinateur : `python scripts/build_site.py` (Python 3, sans module supplémentaire).
- **Liste Excel des membres** : `python scripts/import_membres.py "liste.xlsx"` (module `openpyxl`) fusionne
  la liste dans `content/membres/` sans rien supprimer ni écraser les fonctions saisies dans l'administration.
  Les adresses électroniques et les liens de la feuille ne sont pas importés (le dépôt est public).
- **Doctorants et thèses (theses.fr)** : `scripts/fetch_theses.py` télécharge les thèses de l'unité depuis theses.fr
  (registre national, ABES) vers `assets/data/theses-unite.json` ; la page Thèses et soutenances en affiche les thèses
  en cours et celles soutenues depuis 2019. GitHub Actions interroge le registre chaque jour. Une tâche
  Codex quotidienne interroge aussi l’ABES depuis un autre environnement réseau et enregistre dans le dépôt
  les notices modifiées. Le registre conserve l’équipe déjà renseignée pour un doctorant. À défaut,
  il prend celle du premier directeur ou codirecteur identifié dans l’annuaire et rattaché à une équipe.
  Sans rattachement vérifiable, la notice est écartée et la synchronisation ne crée aucune fiche.
  La dernière version complète reste disponible si la source est inaccessible.
  L’arbre doctoral relie ces notices aux membres dont l’HDR est attestée par une source publique
  dans `content/hdr.json`. Pour ajouter une habilitation, associer l’identifiant du membre à sa source.
  Les soutenances déjà tenues et confirmées par l’unité sont consignées dans `content/soutenances-confirmees.json`
  avec la date réelle, le titre, les encadrants et l’identifiant ABES ou un identifiant local préfixé par `unite-`.
  La construction rapproche ces confirmations des notices nationales et alimente la frise et l’arbre avec le même statut.
  Une arrivée annoncée est rattachée à l’identifiant de son encadrant dans `direction_prevue` et apparaît séparément
  des inscriptions dans l’arbre jusqu’à l’identification de la notice de thèse.
  Pour mettre aussi l’annuaire à jour manuellement
  (nouveaux doctorants, docteurs à retirer) : `python scripts/fetch_theses.py` puis
  `python scripts/sync_doctorants.py` (aperçu) et `python scripts/sync_doctorants.py --appliquer`.
- **Flux PubMed** : `scripts/fetch_feeds.py` télécharge les flux des cinq équipes (adresse dans la fiche
  de chaque équipe) dans `assets/data/pubmed-equipe-N.json`, à chaque publication et chaque jour ;
  si PubMed ne répond pas, la version précédente est conservée.
- **Intranet** (`intranet.html`) : page publique de liens, non référencée ; les documents internes sont
  déposés dans l'espace Fichiers de La Suite numérique (connexion ProConnect), jamais sur ce site.
- Menu et pied de page : `partials/header.html` et `partials/footer.html`.
- `publications-equipe-2.html` est produite une fois pour toutes par `scripts/build_publications_equipe2.py`
  (source : page archivée) ; lancer `build_site.py` ensuite.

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
