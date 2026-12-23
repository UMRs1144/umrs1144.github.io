<img src="assets/img/brand/emblem.svg" width="68" alt="">

# UMR-S 1144 · Optimisation thérapeutique en neuropharmacologie

Bienvenue sur le dépôt du site de l’UMR-S 1144, unité de recherche de l’Inserm et de l’Université Paris Cité. Sur **[umrs1144.fr](https://umrs1144.fr/)**, découvrez les cinq équipes, les personnes qui les composent et leurs travaux.

[Rencontrer les équipes](https://umrs1144.fr/equipes.html) · [Trouver un membre](https://umrs1144.fr/membres.html#explorateur) · [Lire les publications](https://umrs1144.fr/publications.html) · [Suivre les thèses](https://umrs1144.fr/theses.html)

## Où faire une modification

| Vous souhaitez changer… | Où aller | En ligne après |
| --- | --- | --- |
| Un membre, une équipe, une actualité du site public | [Administration du site](https://umrs1144.fr/admin/) | 1 à 2 minutes |
| La page de son équipe, ses membres, leurs biographies et photos, ses actualités (chefs d’équipe) | [Mon équipe](https://intranet.umrs1144.fr/mon-equipe), sur l’intranet, avec aperçu ([mode d’emploi](services/intranet/LISEZMOI.md#mon-équipe--les-chefs-déquipe-modifient-leur-page-du-site-public)) | 2 à 3 minutes |
| Le texte, le design ou le code du site public | Ce dépôt, branche `main` | 1 à 2 minutes |
| Un document, un compte ou un formulaire de l’intranet | [L’intranet](https://intranet.umrs1144.fr/), une fois connecté | Tout de suite |
| Le design ou le fonctionnement de l’intranet | Ce dépôt, dossier [services/intranet/](services/intranet/LISEZMOI.md) | 1 à 2 minutes |

Il n’y a rien à faire chez OVHcloud. Les branches `ovh` et `intranet` sont réécrites automatiquement, il ne faut donc pas les modifier.

## Mettre à jour le site

Vous avez un portrait à ajouter, une actualité à partager ou un axe de recherche à préciser ? L’équipe éditoriale peut le faire depuis l’[administration du site](https://umrs1144.fr/admin/). Pour une première connexion, suivez le [guide d’administration](admin/LISEZMOI.md).

| Vous souhaitez… | Rubrique à ouvrir |
| --- | --- |
| Ajouter un portrait ou corriger une fonction | **Membres**. La fiche alimente aussi l’annuaire et la page de l’équipe. |
| Présenter un projet ou ajouter une photo au diaporama | **Équipes**. Ouvrez la fiche de l’équipe concernée. |
| Ajouter un financement à la page d’une équipe | Dans **Mon équipe**, ouvrez **Financements de l’équipe**, puis **Ajouter un financement**. Saisissez le nom de l’organisme et décrivez le projet soutenu. Vous pouvez joindre son logo et une traduction anglaise. La rubrique apparaît une fois le premier financement publié. |
| Afficher un compte officiel de l’unité en pied de page | Ouvrez **Réseaux sociaux de l’unité** et renseignez le nom et le lien HTTPS du compte. Laissez la liste vide tant que l’unité n’a pas fourni ses liens. |
| Annoncer un séminaire | Dans **Actualités**, cocher *Événement* pour alimenter l’agenda. |
| Publier une offre | Dans **Pages et réseaux**, choisir **Offres de recrutement**. Voir le guide ci-dessous. |
| Changer un lien de la page Intranet du site | **Intranet**. Cette page est publique. Les documents internes se déposent sur l’[intranet](https://intranet.umrs1144.fr/). |

L’enregistrement nécessite un accès en écriture au dépôt. Les contenus sont publics. Pour les portraits, demandez l’accord des personnes photographiées.

## Accueil et version anglaise

Les accueils français et anglais affichent les trois derniers **Focus** illustrés. Créez une actualité dans la rubrique **Résultats**. Indiquez la date du Focus, l’équipe, une photo et son texte alternatif. La date de publication du Focus détermine sa place dans le calendrier. Renseignez séparément l’année de publication de l’article pour l’afficher sur la carte et dans la liste. Dans le corps, résumez la question et le résultat, puis citez la revue, l’année de l’article et le lien PubMed ou DOI. Une photo différente peut être choisie pour l’accueil. Les cartes sont actualisées à chaque publication GitHub, selon la date de Paris. Les autres actualités complètent les cartes si nécessaire. La ligne du prochain rendez-vous reprend la première séance à venir de l’agenda, à l’heure de Paris. Les calendriers animés restent dans les actualités, les séminaires et les pages des équipes.

- Pour publier aussi en anglais, renseignez le **titre** et le **résumé anglais** dans Actualités. Complétez également le corps anglais pour chaque actualité hors appel d’offres. Les présentations scientifiques se trouvent dans [teams-en.json](content/teams-en.json) et les questions dans [questions-equipes-en.json](content/questions-equipes-en.json).
- La catégorie **Appels d’offres** classe l’article dans les archives des financements et le retire du fil général. Pour afficher une échéance, ajoutez-la dans [appels-offres.json](content/appels-offres.json) avec son fuseau horaire. Les champs `titre_en`, `resume_en` et `etape_en` alimentent la version anglaise. Les deux pages utilisent la même date limite et le même lien officiel.
- Les séminaires utilisent [le calendrier commun](assets/js/agenda-data.js). Le dernier tableau de chaque événement contient le titre, le sujet et éventuellement le lieu en anglais.
- Les quatre chiffres reprennent les équipes, les fiches de l’annuaire, les doctorats en cours et les notices du catalogue qui mentionnent explicitement l’affiliation à l’unité. Chaque chiffre ouvre sa source.

## Prévisualiser une modification

Depuis la racine du dépôt, lancez ces deux commandes avec Python 3, puis ouvrez [la version locale](http://localhost:8000/).

```sh
python3 scripts/build_site.py
python3 -m http.server 8000 --bind 127.0.0.1
```

Modifiez les fiches dans [content/](content/). Le menu et le pied de page se trouvent dans [partials/](partials/). Pour corriger un bloc HTML délimité par les commentaires `nom:debut` et `nom:fin`, modifiez sa source puis relancez la génération.

## Comment les changements arrivent en ligne

**Le site public.** Chaque modification de `main` déclenche **Publier le site** sur GitHub Actions. Ce workflow actualise les publications (PubMed et ORCID), génère les pages et les dépose sur GitHub Pages. **Préparer la version OVH** en reprend ensuite les fichiers pour alimenter la branche `ovh`, que l’intranet met en ligne sur **umrs1144.fr** (`services/intranet/publier-site.php`).

**L’ancienne adresse.** `umrs1144.github.io` renvoie vers la même page de **umrs1144.fr**. Ce renvoi vient du domaine personnalisé indiqué dans *Settings* > *Pages* : le retirer remettrait en ligne une copie du site, que les moteurs de recherche pourraient proposer à la place du vrai.

**L’intranet.** Une modification de `services/intranet/` déclenche **Mettre à jour l’intranet**, qui teste la nouvelle version, l’envoie à OVHcloud, puis met à jour la base et vide le cache.

**Vérifier que c’est en ligne.** Ouvrez le [journal des publications](https://github.com/UMRs1144/umrs1144.github.io/actions). Pour le site public, attendez la coche verte de **Publier le site**, puis celle de **Préparer la version OVH**. Pour l’intranet, une seule coche suffit, celle de **Mettre à jour l’intranet**. Une croix rouge signale une erreur, dont le détail est dans le journal. La croix « Workers Builds: umrs1144-candidatures » vient d’un ancien service Cloudflare et ne bloque rien.

**Ce qui attend la nuit.** Les généalogies AcademicTree demandent plusieurs minutes. Elles sont donc actualisées une fois par jour, vers 6 h ou 7 h. Pour ne pas attendre, par exemple après l’ajout d’un membre, ouvrez [Publier le site](https://github.com/UMRs1144/umrs1144.github.io/actions/workflows/pages.yml) et cliquez sur **Run workflow**.

<details>
<summary><strong>Repères pour la maintenance</strong></summary>

**Listes sans JavaScript**

La commande `python3 scripts/build_site.py` produit le HTML de l’annuaire, des cartes d’accueil, des vingt premières références et des archives annuelles bilingues. Les archives dans `publications/` sont générées à chaque déploiement et incluses dans le plan du site. Exécutez la commande avant de consulter le site en local.

**Publications et thèses.** PubMed et ORCID sont interrogés à chaque publication. Les scripts `fetch_publications.py` et `fetch_orcid.py` alimentent `assets/data/pubmed.json` et `assets/data/orcid.json`. Le script `fetch_citations.py` complète les références avec Europe PMC et Crossref. La construction hors ligne (`python3 scripts/build_site.py`) rapproche les DOI et PMID et génère le catalogue `publications.json`, les extraits des équipes et les fiches des membres à partir des mêmes références. Le rattachement actuel d’un auteur détermine ses équipes dans le catalogue. Le filtre d’affiliation exige une mention explicite de l’unité dans la notice.

 Le registre theses.fr ne répond pas aux serveurs de GitHub et s’actualise depuis un ordinateur. Pour reporter les changements du registre des thèses dans l’annuaire, lancez `python3 scripts/fetch_theses.py`, puis `python3 scripts/sync_doctorants.py` pour examiner les ajouts, mises à jour et retraits proposés. L’option `--appliquer` les enregistre. Le rattachement à une équipe doit être vérifiable. Les [HDR documentées](content/hdr.json), les [soutenances confirmées](content/soutenances-confirmees.json) et les [arrivées annoncées](content/theses-en-attente.json) complètent l’arbre doctoral.

**Import de l’annuaire.** Pour fusionner une liste Excel avec les fiches existantes, utilisez `python3 scripts/import_membres.py "liste.xlsx"` avec le module `openpyxl`. Le script conserve les fonctions déjà saisies dans l’administration.

Consultez la [charte graphique](https://umrs1144.fr/charte.html) en clair et en sombre. Les en-têtes de page utilisent trois variantes. La variante claire couvre les pages générales, la sombre les dons et la variante équipe associe la couleur du groupe à sa photographie. Le grand visuel de l’accueil est réservé aux deux pages d’accueil.

**Images et identité visuelle.** Les [sources graphiques](assets/brand/sources/) regroupent les dessins et les signatures institutionnelles. Les couleurs et les polices sont définies dans la [feuille de style](assets/css/style.css). À chaque publication, [le traitement des portraits](scripts/portraits/preparer.js) produit une photo carrée et une miniature WebP de 640 et 160 pixels au maximum. Le cadrage choisi dans « Mon équipe » est respecté. Pour les photos ajoutées depuis l’administration, un visage unique détecté sert de repère. En cas de doute, la photo reste entière.

Pour reproduire ce traitement localement, exécutez `npm ci --prefix scripts/portraits --ignore-scripts` puis `node scripts/portraits/preparer.js` avant la génération Python. Les fichiers sources restent inchangés. Sans ces deux étapes, le site utilise les images disponibles.

</details>

## Vérifier l’annuaire et les effectifs

Chaque fiche est comptée une seule fois dans son équipe, après rapprochement avec le registre et les soutenances confirmées. « N membres, dont M doctorants » inclut dans N les M doctorants en cours. Les thèses soutenues et les arrivées seulement annoncées restent consultables dans l’annuaire mais sont exclues de N et M. Une personne titulaire d’un poste actuel reste comptée au titre de ce poste. Les fiches sans équipe comptent uniquement dans le total de l’unité.

Avant de créer un lien de contact, vérifier son destinataire et l’inscrire dans **Adresses électroniques autorisées**. Le nom de fichier d’une fiche reprend le prénom puis le nom sans accents. Après génération, exécuter `python3 -m unittest discover -s scripts/tests` et `node --test scripts/tests/*.test.js`. Les deux suites bloquent la publication en cas d’erreur.

## Référencement

Le build produit les métadonnées et le plan de site pour le domaine officiel. Le fichier généré `assets/data/lastmod.json` conserve pour chaque URL l’empreinte du HTML et la date du dernier changement, heure de Paris. La publication reprend les empreintes du dernier déploiement réussi, y compris pour les archives générées. Une reconstruction identique conserve donc les dates. Les scripts externes à la page sont différés, y compris les modules ES dont le chargement est différé par défaut.

**Identité de l’unité.** Les deux pages d’accueil portent la fiche `UNIT_CARD` de `scripts/seo.py` : noms actuels et anciens, adresse, tutelles, identifiants ROR, IdRef, HAL, OpenAlex, Wikidata, ISNI et RNSR. La compléter si l’unité change de nom ou d’adresse.

**Homonymes et accès ouvert.** Les bibliographies exigent un ORCID concordant (y compris les travaux du profil ORCID) ou une signature non ambiguë avec affiliation à l’unité dans la notice. Une adresse ORCID contradictoire empêche la correspondance par nom. Dans **Publications et homonymes**, exclure un PMID ou DOI des fiches en cas de doute. L’article reste au catalogue. On peut aussi y indiquer un lien libre vérifié. Les identifiants PMC, liens HAL et DOI explicitement ouverts sont repris sans recherche supplémentaire. Les exports CSV, BibTeX et RIS portent sur toutes les pages de la sélection et reprennent les auteurs disponibles. La liste publique conserve l’exception éditoriale `profil_uniquement` des DOI réservés à une fiche.

## Navigation et recherche sans JavaScript

Les volets natifs des en-têtes restent utilisables au clavier et au toucher. Le script ajoute les flèches, Échap et le retour du focus. La correspondance `ENGLISH_PAGES` et les paires d’archives servent à la fois au sélecteur de langue et aux liens `hreflang`. Le français est la langue de repli.

Les deux pages de recherche proposent un index HTML généré à partir des entrées de `assets/data/recherche.json`. Sans JavaScript sur un serveur statique, le raccourci de l’accueil ouvre directement cet index. Sur umrs1144.fr, `scripts/preparer_ovh.py` active en plus les formulaires sans script. Le paramètre `mode=html` les dirige vers `services/recherche.php`, qui filtre le même index public sur le serveur et renvoie la page dans la langue de la requête.
## Publier une actualité

Dans **Actualités**, enregistrer en **brouillon**. Renseigner les textes français et anglais et la date de publication. Pour un événement, indiquer séparément la date de la rencontre. Pour un Focus, vérifier la revue, l’année de l’article et le lien PubMed ou DOI. Demander à l’équipe de relire les deux versions et de valider la référence, puis choisir **publié** et enregistrer. L’article, les listes, le calendrier, le moteur de recherche, le plan du site et les flux [français](https://umrs1144.fr/actualites.xml) et [anglais](https://umrs1144.fr/news.xml) sont régénérés ensemble. Repasser en brouillon retire la fiche du site. Le dépôt GitHub et son historique restent publics, y compris les fichiers sources des brouillons.

Pour les anciennes fiches sans date de publication connue, seule la date de l’événement est affichée. Les archives de 2017 à 2022 reprennent les titres et les crédits disponibles, sans reconstitution des articles.

### Pages anglaises

Pour chaque nouvelle page, ajouter sa paire dans ENGLISH_PAGES ou l’enregistrer lors de la génération. Le contrôle de publication exige des liens réciproques et l’indexation anglaise. Seuls la réponse 404, le guide de style interne et la porte d’entrée de l’intranet sont hors du parcours bilingue. Les fiches anglaises sont produites dans people/ à partir de l’annuaire. Saisir une biographie anglaise uniquement après validation par le membre. Les titres de thèse conservent leur langue d’origine.

## Publier une offre en deux minutes

Dans **Pages et réseaux → Offres de recrutement**, ajoutez une fiche. Choisissez un identifiant unique et stable, le type et l’équipe. Saisissez les dates de publication, de clôture et de début, puis vérifiez que le courriel de contact figure dans la liste des adresses de référence. Renseignez l’intitulé, la durée et le financement en français et en anglais. Si vous décrivez la mission, traduisez-la également. Faites relire la fiche, passez de **brouillon** à **publié** et enregistrez. Une fiche publiée incomplète bloque la génération. Les deux pages de recrutement, l’équipe et les flux RSS reprennent l’offre à la date de publication. La date limite est incluse, à l’heure de Paris. La génération quotidienne prévue à 5 h 17 UTC classe l’offre en archive le lendemain, retire son balisage JobPosting et la retire des flux. Conservez la fiche pour maintenir son adresse.

### Programmer une actualité

Avec le statut **publié**, une date de publication future masque la fiche, ses liens, ses versions linguistiques et ses entrées RSS, recherche et sitemap. La reconstruction quotidienne de 5 h 17 UTC la publie à partir du jour choisi, selon la date à Paris. Sans date de publication explicite, la date historique ou celle de l’événement sert de seuil. Un événement futur peut être annoncé dès la date de publication indiquée. Un brouillon ne paraît jamais automatiquement.

Le fil ajoute les publications datées au mois depuis la création de l’unité en 2014, les soutenances confirmées et les séminaires de l’agenda. Chaque mois regroupe les articles par équipe, sans attribuer de jour fictif aux dates incomplètes. Pour reprendre une entrée automatique dans une actualité rédigée, indiquer son identifiant dans **Entrée automatique remplacée**. La correspondance par titre et la présence du nom dans une annonce de soutenance sont aussi contrôlées.

### Périmètre du catalogue et citations

La vue par défaut et le compteur de l’accueil comptent les mêmes notices publiques portant l’affiliation de l’unité. La vue complète (`?unite=0`), les années et les bibliographies d’équipe couvrent également les travaux antérieurs des membres. Les exports reprennent la sélection entière, toutes pages de résultats confondues. Les chiffres par équipe peuvent se recouper. Une version libre non établie ne prouve pas que le texte est payant.

Le rapprochement utilise PMID, DOI et, sous conditions, le titre normalisé. Les prépublications identifiées sont regroupées avec leur article en conservant les autres identifiants. Les années manquantes sont recherchées dans les bibliographies et les métadonnées locales. Les travaux ambigus restent distincts. Un test borne le nombre de notices sans date à 25. Vérifier la source avant de modifier ce seuil.

`fetch_citations.py` conserve le dernier relevé Crossref daté dans `assets/data/citations.json`. La reconstruction quotidienne rafraîchit les compteurs par lots à partir de 30 jours. L’absence de relevé laisse le champ masqué. Aucun compteur n’est demandé au navigateur du visiteur.

### Registre des contrôles

| Contrôle | Vérification | Que faire en cas d’échec |
| --- | --- | --- |
| Construction, contenus et administration | Sources requises, champs des équipes, dates, types de contenus, repères des blocs et ressources | Corriger la valeur signalée dans le contenu ou le gabarit et reconstruire. |
| Portraits, tests Node et préparation existante | Cadrages et formats des fichiers existants | Vérifier le fichier signalé et les paramètres de cadrage. |
| Liens internes, ancres et courriels | Pages FR et EN, cibles et identifiants, destinataires approuvés | Corriger le lien à sa source ou faire confirmer l’adresse avant de la référencer. |
| Identités et équipes | Nom affiché, adresse de fiche, graphie, grades, responsables d’axe, direction et compteurs | Rapprocher la fiche et ses sources. Réserver **Nom affiché** au prénom et au nom complets dont les accents sont attestés. |
| Métadonnées et index | Titres et descriptions uniques, données structurées, dates, dimensions, scripts, plan de site, redirections | Corriger le générateur et comparer le HTML produit au plan de site. |
| Fils d’Ariane | Au moins deux étapes nommées et numérotées dans l’ordre, chacune avec une URL absolue dans le champ `item`. La dernière indique la page courante. | Vérifier les liens du fil et la fonction `breadcrumbs` dans `scripts/seo.py`. Les rubriques de menu sans page propre restent visibles mais sont exclues du JSON-LD. |
| Navigation et langues | Menus, équivalents réciproques, moteur de recherche, annuaires et équipes | Ajouter la traduction ou corriger les liens réciproques et l’index. |
| Publications | Attribution, exclusions, dédoublonnage, titres, plafonnement des sans-date, citations, archives, profils et chiffres | Vérifier DOI, PMID, ORCID, revue, année et alias avant de rapprocher deux travaux. |
| Publications phares | Un membre en première ou dernière signature | Demander la confirmation de l’équipe pour le signalement connu. Une nouvelle anomalie bloque la publication. |
| Actualités et flux | Statuts, échéances, doublons, liens, Focus et flux bilingues | Contrôler les dates, le statut, la référence et les traductions. |
| Agenda, vie de l’unité et appels d’offres | Affichage des événements, récurrences, dates limites, filtres et archives | Contrôler les données de l’agenda et les échéances. |
| Dons | Liens des équipes, FAQ, visibilité des mécènes et calculs | Revoir les liens et les cas limites des simulateurs avec la fondation. |
| Recrutement et formation | Offres complètes, archives après échéance, candidatures, parcours en deux langues | Corriger la fiche ou le formulaire commun et ses deux versions. |
| Réseaux sociaux | Bloc présent si et seulement si des comptes sont renseignés | Retirer les entrées incomplètes ou renseigner un compte officiel validé. |
| Typographie et accessibilité | Espaces insécables, guillemets, apostrophes, couleurs de texte sur les fonds de la charte à 4,5 pour 1, alternatives d’images et niveaux de titres | Corriger le texte, la palette ou le composant. Une alternative vide est réservée à un décor identifié. |
| En-têtes de sécurité | Scripts écrits dans les pages, ressources et formulaires tous prévus par la politique de contenu | Déplacer le script dans `assets/js/`, héberger la ressource sur le site ou ajouter l’adresse extérieure à `POLITIQUE` dans `scripts/preparer_ovh.py`. |
| Déclaration d’accessibilité, à la main | Pages `accessibilite.html` et `accessibility.html`, lien et état de conformité en pied de page | Mettre à jour après un audit ou une refonte, et au plus tard en décembre 2029. |
| Validation HTML locale | Structure du HTML selon `.htmlvalidate.json` | Corriger le gabarit puis reconstruire toutes les pages avant de relancer la validation. |
| Fraîcheur, avis non bloquant | Dates des événements annoncés, contradictions entre fiches et soutenances, arrivées annoncées depuis plus de six mois ou sans date | Vérifier le compte rendu de publication. Lever la mise en avant, confirmer la situation avec l’équipe ou compléter la date de première annonce. |
| Liens externes, chaque semaine | Les liens HTTP du site sont testés hors publication. Le ticket unique distingue les erreurs et les refus ou indisponibilités | Ouvrir le relevé, contrôler la cible manuellement puis remplacer ou supprimer le lien à la source. |
| Publication Pages et préparation OVHcloud | Construction, tests bloquants, déploiement et adaptation à l’hébergeur | Examiner le premier journal en échec, revenir à la dernière version validée et vérifier la remise en ligne. |
| Surveillance publique après déploiement et chaque jour | Pages clés, dernière révision de `main` en tête de `version-site.txt`, plan de site et quatre flux RSS | Après les nouvelles tentatives automatiques, comparer la version servie aux deux workflows, examiner les erreurs HTTP et vérifier les flux. |

Les contrôles locaux se lancent après `python3 scripts/build_site.py` avec `python3 -m unittest discover -s scripts/tests` et `node --test scripts/tests/*.test.js`. Le rapport de fraîcheur est accessible par `python3 scripts/freshness.py`. La date de bas de page suit la dernière modification du HTML public, ressources versionnées comprises. Le calcul exclut la date elle-même. La reconstruction quotidienne ne change donc pas la date d’une page identique.

### Revoir la constellation avant publication

Après la génération, servir la racine du site sur un port local. Avec Playwright pour Python et Chromium installés, lancer par exemple `python3 scripts/tests/visuels.py http://127.0.0.1:8000 ../captures`. Ce contrôle facultatif conserve quatre captures de l’annuaire (ordinateur et téléphone, français en clair et anglais en sombre). Il vérifie le clavier, les filtres de publications, la pagination et l’accès aux notices sans JavaScript. Garder les captures hors du dépôt.

### Essayer un lot de médias en local

Pour repérer les champs déjà remplis, lancer `python3 scripts/apercu_medias.py --inventaire`. Le résultat utilise les identifiants des fiches, sans les coordonnées. Une illustration principale déjà en place ne compte pas comme un nouveau visuel de question.

Conserver les fichiers à valider dans un dossier **hors du dépôt**, par exemple `../collecte/`. Un lot peut contenir une seule modification. Utiliser les identifiants de l’inventaire et des noms de fichiers relatifs au dossier du lot. Exemple de `../collecte/lot.json` à adapter avec les textes et crédits de l’équipe.

```json
{
  "membres": {
    "identifiant-de-la-fiche": {
      "photo": "portrait.jpg",
      "presentation": "Biographie en français",
      "presentation_en": "Biography in English"
    }
  },
  "equipes": {
    "equipe-4": {
      "visuel_question": {
        "image": "figure.png", "type": "schema",
        "alt": "Description du schéma", "alt_en": "Diagram description",
        "legende": "Légende", "legende_en": "Caption", "credit": "Auteur de la figure"
      }
    }
  }
}
```

```sh
npm ci --prefix scripts/portraits --ignore-scripts
python3 scripts/apercu_medias.py ../collecte/lot.json ../relecture
python3 -m http.server 8123 --bind 127.0.0.1 --directory ../relecture
```

Examiner sur [la copie locale](http://127.0.0.1:8123/) les deux langues, la fiche, l’annuaire et la page d’équipe. Les champs absents du lot gardent leur valeur. Pour simuler un retrait, utiliser `"photo": ""` ou `"visuel_question": {}`. Le champ `scene_equipe` accepte les mêmes clés que `visuel_question`. Les natures reconnues sont `donnees`, `schema`, `contexte` et `equipe`.

Ce dossier de travail contient les propositions et les sources. Garder la copie privée. Après validation des textes, des droits de diffusion et des crédits, publier les seuls éléments retenus depuis [l’administration](admin/LISEZMOI.md#ajouter-les-médias-au-fil-de-la-collecte) ou « Mon équipe ».

### Compter les publications communes

Dans la constellation, les signatures sont les identifiants de l’annuaire présents à la fois dans la liste d’auteurs et parmi les fiches associées à la notice. Une paire de personnes ne reçoit qu’un lien par article, même si plusieurs sources le décrivent. Chaque arc entre équipes indique un nombre de publications distinctes, quel que soit le nombre de cosignataires. Une publication de trois équipes alimente trois arcs. Les additions d’arcs ne donnent donc pas le total du catalogue.

Le nombre `articles_cosignes` dans `assets/data/membres.json` correspond aux notices publiques comptant au moins deux signatures identifiées, y compris au sein d’une seule équipe. `articles_rattaches` inclut les autres rapprochements de fiches. Ces notices restent accessibles dans [la liste complète](https://umrs1144.fr/publications/reseau.html). Une affiliation à l’unité et un rattachement actuel à une équipe sont deux informations distinctes. Les directions de thèse ont leur propre source et leur propre tracé.
