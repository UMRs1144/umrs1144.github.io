# Intranet de l'unité (https://intranet.umrs1144.fr/)

Drupal, réservé aux personnes connectées : salons de discussion (façon messagerie d'équipe), documents partagés,
formulaires de demande et deux éditeurs pour https://umrs1144.fr/, **Mon équipe** et **Unité**.

## Mettre à jour le contenu

Les contenus internes restent dans Drupal. Seules les publications destinées au site public passent par GitHub.

| Pour… | Qui | Où |
| --- | --- | --- |
| Partager un document | Tous les membres | *Documents* > *Partager un document*. Choisir « Toute l’unité » ou « Des membres choisis », cocher les destinataires et enregistrer. Les administrateurs conservent leur accès. |
| Partager un tutoriel | Tous les membres pouvant créer un document | *Tutoriels* > *Partager un tutoriel*. Choisir la catégorie indiquée sur la page et joindre le fichier. |
| Changer les destinataires | Auteur ou administrateur | *Documents* > *Modifier le partage*, choisir les membres et enregistrer. Les documents antérieurs restent accessibles à l’unité. |
| Modifier un document | Son auteur ou un gestionnaire | *Documents*, ouvrir le document, puis *Modifier* |
| Supprimer un document | Gestionnaire | *Documents*, ouvrir le document, puis *Supprimer* |
| Ajouter ou renommer une catégorie | Gestionnaire | https://intranet.umrs1144.fr/admin/structure/taxonomy/manage/categorie/overview |
| Lire les demandes reçues | Gestionnaire | https://intranet.umrs1144.fr/admin/structure/webform |
| Changer les questions d'un formulaire | Administrateur | Même adresse, puis ouvrir le formulaire |
| Créer des comptes | Administrateur | https://intranet.umrs1144.fr/admin/people/importer |
| Bloquer un compte après un départ | Administrateur | https://intranet.umrs1144.fr/admin/people |
| Créer un salon, inviter, régler | Tous les membres | Bouton *+* du rail de gauche, puis *Inviter* ou ⚙ dans le salon |
| Ouvrir une discussion ou un sujet dans un salon | Membres du salon | *+* à côté de *Discussions* ou de *Forum*, dans la colonne du salon |
| Renommer une discussion | Qui l'a ouverte, ou un responsable du salon | *Modifier*, en haut de la discussion |
| Supprimer une discussion (avec ses messages et fichiers) | Responsables du salon | *Modifier*, puis *Supprimer la discussion* |
| Écrire en privé à quelqu'un | Tous les membres | Bulle à côté de son nom dans la liste des membres, ou bouton bulle du rail |
| Ranger une conversation à deux | Chaque participant | La croix *Fermer la conversation* retire la conversation de votre barre. Un nouveau message la fait réapparaître. Vous pouvez aussi la rouvrir depuis l’annuaire. |
| Effacer son historique privé | Chaque participant | Cliquer sur la corbeille *Effacer mon historique*, puis confirmer. Les anciens messages et fichiers disparaissent pour vous. L’autre personne conserve sa copie. |
| Ouvrir un groupe privé | Tous les membres | Bouton bulle du rail, choisir plusieurs personnes (nom facultatif) |
| Supprimer un message d'un salon | Son auteur, ou un gestionnaire (sauf salons privés) | Survoler le message, puis la corbeille |

**Créer des comptes.** Collez une liste dont la première ligne donne les titres des colonnes, par exemple :

```
email;prenom;nom;role
prenom.nom@u-pariscite.fr;Prénom;Nom;membre
```

Le rôle est `membre` ou `gestionnaire`. Cliquez d'abord sur *Vérifier sans rien créer*, puis sur *Créer les comptes*.
Cochez la case du courriel pour envoyer à chaque personne son lien de première connexion.

Les demandes sont aussi envoyées à secretariat@umrs1144.fr et sont effacées de l'intranet au bout d'un an.

## Alimenter le bandeau d’actualités de l’accueil

Le bandeau reprend les événements de l’agenda public (`assets/js/agenda-data.js`). Pour annoncer une soutenance, renseigner son horaire et reprendre le libellé « Soutenance de Prénom Nom ». Après la soutenance, enregistrer la confirmation dans `content/soutenances-confirmees.json`, ou attendre que la notice de theses.fr indique « soutenue ». Les félicitations s’affichent jusqu’au septième jour inclus après la soutenance.

Le bandeau présente les articles et distinctions publiés pendant le mois en cours, selon la date à Paris. Les mois précédents restent consultables dans le calendrier. Pour annoncer un prix obtenu, choisir la catégorie *Prix et distinctions*, nommer la personne ou l’équipe lauréate et la récompense, puis citer l’annonce de l’organisme dans l’article. Utiliser la date de publication de l’annonce. Pour une distinction dont la source se trouve uniquement sur un site externe, ajouter une entrée dans `services/intranet/distinctions.json` avec la date de publication, le titre, un court texte et le lien HTTPS vers l’annonce. Saisir chaque distinction dans une seule de ces deux sources.

La construction de l’intranet régénère automatiquement `profiles/umrs1144/interface/fil-actualites.json`. Pour vérifier le contenu avant publication, exécuter `php services/intranet/construire-actualites.php fil-actualites.json` depuis la racine du dépôt.

## Unité — modifier le site public

Le bouton **Unité**, tout à droite des outils après **Équipe**, ouvre `/unite`. Il est réservé aux comptes habilités.

1. Choisissez la page et la langue. Pour un élément commun à plusieurs pages, choisissez directement l’en-tête, le pied de page, le bandeau ou le formulaire.
2. Cliquez sur un texte dans l’aperçu ou recherchez un mot dans la colonne de gauche. Corrigez le champ correspondant. Pour illustrer un passage, choisissez **Image après ce paragraphe** ou **Insérer une image dans le texte**. **Ajouter une section** propose un titre, du texte, des images et un lien. Choisissez son emplacement après une section ou en fin de page.
3. Vérifiez le résultat sur ordinateur ou téléphone. Le brouillon de chaque page reste dans l’onglet du navigateur. **Tout annuler** efface uniquement le brouillon de la page ouverte.
4. Cliquez sur **Publier** et relisez le récapitulatif avant de confirmer. Les textes et les illustrations choisis deviennent publics dans le dépôt et sur le site. Une version modifiée entre-temps doit être relue. L’éditeur conserve le brouillon pour permettre de recopier le texte.

### Publier un résultat sur l’accueil

| Objet et source | Accès et parcours | Vérification et retrait |
| --- | --- | --- |
| Focus, illustration, référence et traduction dans `content/actualites/` | Responsable habilité ou délégation active pour les actualités de cette équipe, **Mon équipe → Actualités → Résultats**. Pour la direction, **Unité → Équipes et membres**, puis l’équipe. Pour une actualité générale, **Unité → Actualités**. | Renseignez la revue, son année, le lien HTTPS PubMed ou DOI, le résumé et la description de l’image. Vérifiez les deux aperçus du résultat et celui des actualités. Retirez la photo propre à l’accueil pour réutiliser celle du récit. Choisissez **Retiré du site, fiche conservée** pour dépublier. Le dépôt et son historique restent publics. Ne placez aucune information confidentielle dans une fiche. |
| Mise en avant, ordre, libellés, liens et visibilité dans `content/accueil-fr.json` et `content/accueil-en.json` | Direction habilitée, **Unité → Accueil · Français** ou **Accueil · Anglais → Sélection de l’accueil** | Choisissez le résultat principal et les trois positions. Chaque sujet ne peut occuper qu’une place. Le mode automatique suit les dates éditoriales et ignore les fiches en attente. Masquer la position conserve la source. Rétablissez le mode automatique pour la réactiver. Les coauteurs viennent de la notice identifiée dans le catalogue et suivent l’ordre de signature. |
| Questions dans `content/questions-equipes.json` et `content/questions-equipes-en.json` | Direction habilitée, **Unité → Accueil** dans la langue concernée, puis **Questions des équipes** | Vérifiez les cinq liens, puis la page de l’unité qui reprend également ces questions. Les intitulés officiels restent distincts. |

Avant de publier, vérifiez l’aperçu aux deux largeurs et relisez le récapitulatif. Utilisez **Tout annuler** pour abandonner la modification. Après confirmation, attendez la mise en ligne puis rouvrez la page. Si la sélection ou une notice a changé, gardez le texte du brouillon et comparez-le avec la nouvelle version. Une délégation d’équipe ne permet pas de choisir le résultat principal, de modifier les autres équipes ou de changer les droits.

| Pour modifier | Ouvrir |
| --- | --- |
| Direction et missions transversales | **L’unité · Recherches, historique, direction et missions**, puis choisir une fiche publique, préciser la fonction et la qualification. Les boutons **Monter** et **Descendre** règlent l’ordre. |
| Accueil et questions de recherche | **Accueil · Français** ou **Accueil · Anglais**. Les questions françaises sont aussi reprises sur la page de l’unité. |
| Logos et liens des tutelles et partenaires | **En-tête et menu** ou **Tutelles, partenaires et pied de page**, puis **Ajouter un logo à une rubrique** dans la langue concernée |
| Écoles doctorales | **Formations et écoles doctorales**, puis **Ajouter une école doctorale** |
| Tutoriels publics | **Tutoriels**, puis rechercher le passage à corriger. Le retrait d’une section enlève aussi son entrée dans le sommaire. |
| Équipes et annuaire public | **Équipes et membres** pour les cinq équipes. Pour la codirection et les publications phares, choisir la page de l’équipe dans **Unité**. Pour une fiche sans rattachement, ouvrir **Actualités → Membres hors équipe**. |
| Annonces et événements | **Actualités** pour l’unité ou **Mon équipe → Actualités** pour une équipe |
| Appels et recrutements | Choisir **Appels d’offres en cours** ou **Participer à une étude** |

Les données importées automatiquement (bibliographies, registre des thèses), les scripts et le fonctionnement des formulaires restent gérés par leurs sources. Les blocs générés sont protégés. Les images du site sont réencodées sur le serveur avant publication. Aucun document privé de Drupal ne peut être sélectionné comme source par l’éditeur.

### Illustrer une section

Dans **Mon équipe**, ouvrez la présentation ou la description d’un axe. Dans **Unité**, vous pouvez aussi illustrer le texte d’une nouvelle section. Une ligne vide sépare deux paragraphes.

1. Placez le curseur dans un paragraphe et cliquez sur **Image**. Sélectionnez un fichier JPEG, PNG ou WebP que vous pouvez publier.
2. Vérifiez **Emplacement**. Vous pouvez choisir le début du texte ou la fin d’un paragraphe. Une liste ou un intertitre forme un bloc entier.
3. Décrivez ce que montre l’image pour les personnes qui ne la voient pas. Ajoutez si besoin une légende et le crédit photographique. Le site conserve les proportions du visuel.
4. Vérifiez l’aperçu sur les deux largeurs avant de publier. Vous pouvez remplacer ou retirer une image indépendamment du texte. Dans **Unité**, cliquez sur une image publiée pour retrouver ses champs.

Les illustrations de **Mon équipe** accompagnent la version française du texte. Les pages de l’unité en français et en anglais s’éditent séparément.

### Qui peut publier

- L’administration des comptes désigne les responsables dans **Personnes → Droits de l’unité**. La mise à jour 11014 tente une première attribution aux deux membres de la direction identifiés dans un instantané public fixe. Elle exige un seul compte actif dont l’adresse de création et l’adresse courante correspondent. Vérifiez les deux attributions après mise à jour, notamment si une adresse diffère ou si le dépôt était indisponible.
- Les responsables ouvrent **Unité → Gérer les droits** pour ajouter un compte actif ou retirer une délégation. Les personnes désignées peuvent publier sur tout le site et modifier les fiches publiques. Seuls les responsables et l’administration peuvent déléguer.
- Les droits restent dans la table Drupal `umrs1144_unite`. Les fonctions affichées sur le site public et les droits des équipes restent indépendants. Une nouvelle installation commence avec l’administration comme seul accès. Les éditeurs utilisent le même jeton de publication que **Mon équipe**.

## Mon équipe : les chefs d'équipe modifient leur page du site public

Bouton « Équipe » de la barre d’outils (visible des seules personnes désignées), adresse `/mon-equipe`.

- **Page de l'équipe** : nom, présentation, axes de recherche (titre, numéro, responsables, description), bandeau d'images,
  image de la carte, logo, mots-clés, services associés.
- **Calendrier** dans « Page de l’équipe » : ajouter, dater, modifier ou retirer un événement, puis publier. L’onglet « Actualités » alimente le fil défilant de cette équipe. Une actualité marquée comme événement apparaît aussi au calendrier. Le calendrier accepte une heure de Paris et un lieu facultatifs.
- **Réunion récurrente** : dans « Actualités », cocher « Ajouter cet événement au calendrier », saisir la date de la première séance puis choisir la répétition (semaine, quinzaine ou mois). L’heure de Paris, le lieu et la date de fin sont facultatifs. Une seule fiche permet de modifier ou de retirer toute la série. Le calendrier de l’équipe affiche chaque séance et le bandeau annonce la prochaine.
- **Gérer les droits** : un responsable choisit un compte actif de l’intranet pour lui confier l’édition de cette page et peut retirer son droit à tout moment. La délégation reste dans Drupal. Elle ne donne ni la gestion des délégations ni la modification des fiches individuelles.
- **Membres** : fiche de chaque membre (identité, grade, groupe, fonction, lieu, adresse, ORCID), **biographie** et
  **photo** (recadrée dans le navigateur, métadonnées et position GPS retirées), ajout d'un membre.
  Dans « Photo », choisir une photo individuelle. L’éditeur propose un cadre carré autour du visage.
  Si la détection est incertaine, il montre la photo entière. Ajuster le zoom puis déplacer l’image avec la souris, le doigt ou les flèches.
  « Auto » rétablit la proposition quand elle existe. « Centrer » garde le zoom et « Photo entière » revient à 100 %.
  Vérifier la photo avant de choisir « Appliquer ».
  « Recadrer » permet de recommencer. Seul le JPEG recadré est conservé dans le brouillon et envoyé à la publication.
  Après rechargement, utiliser « Remplacer » avec le fichier original pour retrouver les parties coupées.
  Un responsable peut ouvrir une fiche depuis la liste ou l’aperçu pour la corriger ou la supprimer.
  En cas de départ, choisir « Supprimer la fiche », vérifier le nom puis « Retirer à la publication ».
  « Annuler le retrait » reste disponible en tête de liste jusqu’à « Publier ». Le compte intranet est conservé.
  Pour un changement d’équipe, demander le transfert à l’administrateur.
- **Actualités** : rédiger, modifier ou retirer les actualités **de l'équipe** (titre, date, rubrique, événement,
  image, résumé, texte, version anglaise facultative). Elles paraissent sur la page Actualités, l’accueil selon la sélection de l’unité et, pour un événement, l'agenda des séminaires. Une mise en forme HTML déjà posée par l'administrateur
  (références) peut être gardée ou supprimée, pas ajoutée. Les actualités générales se modifient dans **Unité**.
- **Contacter** : écrire à toute l'équipe ou à un groupe (adresses en copie cachée), ou copier les adresses.
- **Aperçu** à droite : la vraie page de umrs1144.fr, en version ordinateur ou téléphone, mise à jour à chaque frappe.
  Rien n'est en ligne avant « Publier ». Le brouillon reste sur l'ordinateur tant qu'il n'est pas publié.
- **Publier** : un seul commit sur `main` (fiches et images ensemble, auteur enregistré dans le journal privé de Drupal), puis la
  construction habituelle du site. L'éditeur indique le temps écoulé et une estimation (environ une minute). Après fermeture de la
  fenêtre, « Suivre la publication » permet de revenir au suivi dans le même onglet, même après un rechargement.
  La confirmation attend que la version soit visible sur umrs1144.fr. En cas d’échec ou de délai dépassé,
  « Vérifier à nouveau » contrôle la mise en ligne sans créer de seconde publication. Une publication ultérieure
  peut inclure les modifications déjà enregistrées. Les pages sont reconstruites avec les bibliographies déjà
  en ligne. Les nouveaux articles issus de PubMed ou d’ORCID sont récupérés lors de la prochaine
  actualisation complète, chaque nuit ou sur lancement manuel de « Publier le site ». Un contenu
  refusé par la construction ne change rien en ligne.

| Pour… | Qui | Où |
| --- | --- | --- |
| Désigner les responsables d'une équipe (plusieurs possibles) | Administrateur | https://intranet.umrs1144.fr/admin/config/umrs1144/equipes |
| Activer la publication (une fois, puis à l'expiration du jeton) | Administrateur | Même page, rubrique « Publication sur le site public » |
| Ouvrir toutes les équipes à un gestionnaire | Administrateur | Droit « Modifier la page de toutes les équipes » |
| Publications phares, flux PubMed, co-direction, doctorat annoncé, actualités de l'unité | Administrateur du site | `/admin` du site ou `content/` sur GitHub |

**Jeton de publication.** GitHub > *Settings* > *Developer settings* > *Fine-grained tokens* > *Generate new token* :
propriétaire `UMRs1144`, dépôt `umrs1144.github.io` seulement, droits *Contents : Read and write* et
*Actions : Read-only*, durée d'un an. Collez-le dans la page d'administration ci-dessus : il est enregistré dans la base de
l'hébergement, jamais dans le dépôt ni affiché. On peut aussi l'écrire dans `settings.php` :
`$settings['umrs1144_github_jeton'] = '…';`. Sans jeton, les chefs d'équipe préparent tout, mais ne publient pas.

**Garde-fous** (vérifiés par le serveur, pas seulement par la page) : chaque éditeur ne modifie que les fiches de la rubrique ouverte ;
seuls les champs listés dans `Equipe.php` changent (les autres champs d'une fiche sont conservés) ; ni HTML ni lien
`javascript:` dans les textes (le site recopierait le HTML) ; images JPEG de 4 Mo au plus, nommées par le serveur ;
si une fiche a changé entre-temps sur GitHub (autre éditeur, `/admin`, import Excel), rien n'est écrit et l'éditeur
propose de recharger en réappliquant le brouillon ; une personne citée dans `organisation.json` ou comme direction d'un
doctorat annoncé ne peut pas être retirée d'ici.

**Contacts dans l’aperçu.** Dans **Mon équipe → Membres → Coordonnées**, vérifiez le bouton de la fiche
sur ordinateur et téléphone avant de publier. Les responsables habilités et la direction peuvent modifier la
fiche. Une délégation de page seule ne le permet pas. Le lien direct apparaît uniquement pour une adresse
référencée dans **Adresses électroniques autorisées**. Sinon, le visiteur passe par le secrétariat.
L’adresse saisie reste dans la source publique. Pour retirer le lien direct, videz le champ, vérifiez l’aperçu,
confirmez la publication puis rouvrez la fiche.

**Contrôle de fidélité.** `node services/intranet/tests/equipe-rendu.test.js` compare le rendu de
`interface/equipe.js` à celui de `scripts/build_site.py` sur les fiches réelles. Un écart bloque le déploiement
de l’intranet lors d’une modification de main. Les mises à jour de sécurité planifiées continuent.
Le test Drush `tests/edition.php` exige une installation jetable sans jeton configuré et simule le dépôt en mémoire.

## Mettre à jour le design ou le fonctionnement

1. Modifiez les fichiers de ce dossier, jamais la branche `intranet`, qui est réécrite à chaque mise à jour.
2. Enregistrez sur `main`, directement ou par une pull request.
3. Suivez [Mettre à jour l'intranet](https://github.com/UMRs1144/umrs1144.github.io/actions/workflows/intranet.yml).
   La coche verte arrive en 1 à 2 minutes et veut dire que la nouvelle version est en ligne.
4. Rechargez la page de l'intranet (Ctrl+F5 si l'ancienne version s'affiche encore).

| Fichier | Contenu |
| --- | --- |
| `interface/espace.css` | Couleurs, polices, mise en page |
| `interface/templates/` | Structure des pages : cadre général, rail des salons, accueil, salons |
| `Accueil.php` | Accueil, liste des documents et liste des demandes |
| `Salons.php`, `interface/salons.js`, `interface/salons.css` | Salons : annonces, discussion, forum, fichiers, membres |
| `Unite.php`, `PagePublique.php`, `Rubriques.php`, `DroitsUnite.php`, `interface/unite.js`, `interface/unite.css` | Édition du site public, aperçu et délégations de l’unité |
| `Equipe.php`, `Depot.php`, `ResponsablesEquipes.php`, `interface/equipe.js`, `interface/equipe.css` | Mon équipe : droits et validation, accès à GitHub, administration, éditeur et aperçu |
| `umrs1144.links.yml`, `umrs1144.routing.yml` | Menu et adresses des pages |
| `umrs1144.install` | Champs, formulaires, droits et mises à jour de la base |

À respecter :

- `umrs1144_install()` n'a servi qu'à l'installation. Pour changer un champ, un formulaire, un droit ou un réglage du site
  en ligne, ajoutez la fonction suivante (`umrs1144_update_11015()`, puis 11016, etc.). Elle s'exécute toute seule,
  une seule fois. Ne renumérotez jamais une fonction déjà publiée.
- Un nouveau fichier placé directement dans ce dossier doit aussi être copié par `construire.sh`.
  Ceux du dossier `interface/` le sont déjà.
- Le dépôt est public : aucun mot de passe, aucune donnée personnelle, aucun document interne.

Le mode sombre est activé par défaut. Le bouton « Mode sombre » en haut à droite permet de changer de thème. Le navigateur mémorise le choix.

Le bouton « EN » passe l’interface en anglais. Les traductions sont dans `interface/langue.js` : une ligne
`texte français|English text` par libellé, et des motifs pour les libellés qui contiennent un nom, un nombre ou une date.
Les messages, titres, descriptions et fichiers des membres restent dans leur langue. Un nouveau libellé de l’interface
doit recevoir sa ligne. Le job « interface » du workflow ouvre les pages principales en anglais avec des membres fictifs
(`tests/donnees-fictives.php`) et échoue si un libellé français connu y reste (`tests/anglais.js`).

## En cas de croix rouge

- **« Version reçue mais pas appliquée »** : le code est arrivé, mais la base ou le cache n'a pas suivi. La tâche planifiée
  OVHcloud réessaie à l'heure suivante. Le détail est dans `intranet-prive/actualisation.log`, sur l'hébergement.
- **« La nouvelle version n'est pas arrivée sur OVHcloud »** : espace client OVHcloud > *Hébergements web* > *Mes sites* >
  menu ⋮ de l'intranet > *Déployer*, puis relancez le workflow avec *Re-run all jobs*.
- **« Version prête, mais pas mise en ligne »** (workflow *Préparer la version OVH*) : la raison est affichée dans le journal
  du workflow et dans `intranet-prive/site-publication.log`. La tâche planifiée réessaie à l'heure suivante.
- **Erreur à une autre étape** : rien n'a changé en ligne. Corrigez, puis enregistrez de nouveau sur `main`.

## Comment ça marche

- `.github/workflows/intranet.yml` construit le site, l'essaie, l'enregistre sur la branche `intranet`, suivie par OVHcloud
  (dossier `intranet`), puis appelle `actualiser.php`, qui met la base à jour et vide le cache.
- **Site public** : `publier-site.php` met en ligne la branche `ovh` dans le dossier voisin `site`. Il est appelé par
  `.github/workflows/ovh.yml` après chaque publication, et chaque heure par `tache.php`. Il compare les fichiers, n'écrit que
  ceux qui ont changé et termine par `version-site.txt`. Il ne dépend pas de Drupal ni du Git d'OVHcloud.
- Les correctifs de sécurité de Drupal sont repris chaque nuit de la même façon.
- La tâche planifiée OVHcloud `intranet/umrs1144/tache.php` passe chaque heure, pour l'entretien et en secours.
  OVHcloud ne permet pas une fréquence plus élevée.
- Le contenu, les comptes et les mots de passe restent sur l'hébergement (base de données, dossier `intranet-prive`).
- **Salons** : rail des salons à gauche de chaque page. Chaque salon a une discussion, un forum (sujets et réponses),
  ses fichiers et ses membres. « Toute l’unité » réunit tout le monde ; chacun peut créer un salon **ouvert** (lisible et
  rejoignable par tous) ou **privé** (visible de ses seuls membres, qui y invitent). Le fil affiche les 80 derniers
  messages et s’actualise toutes les quatre secondes s’il est ouvert. Pièces jointes de 25 Mo au plus (ou la limite PHP
  de l’hébergement si elle est plus basse), ni HTML ni SVG, rangées dans `private://salons/N` et servies par
  `umrs1144_file_download()` aux seuls lecteurs du salon. Les gestionnaires modèrent « Toute l’unité » et les salons
  ouverts, jamais les salons privés. Un salon privé quitté par son dernier membre est supprimé.
- **Discussions, émojis, fichiers** : chaque salon a sa discussion principale (`# discussion`) et autant de discussions
  que ses membres en ouvrent (table `umrs1144_canal`, `umrs1144_update_11011`). Elles partagent la colonne
  `canal` des annonces, toujours du **texte** : `''` pour la principale, `'annonces'`, ou l'identifiant de la discussion
  en chiffres (jamais `0`, que MySQL confondrait avec les deux autres). Les sujets du forum restent communs au salon. Les non-lus se comptent par salon.
  Bouton 😊 pour insérer un émoji ; « + » sous un message pour réagir avec n'importe lequel. La liste est
  `Salons::EMOJIS` : une réaction est enregistrée par la position de son émoji, donc on n'y ajoute qu'à la fin.
  Fichiers : trombone (plusieurs à la fois), glisser-déposer sur la discussion ou les fichiers, ou coller une capture
  d'écran ; chacun part dans son propre message.
- **Conversations privées** : à deux ou en groupe, visibles de leurs seuls participants (ni les gestionnaires, ni
  l'explorateur). Techniquement, ce sont des salons **privés** dont la colonne `conversation` est remplie (`p:12-34` à
  deux, unique ; `g:…` en groupe ; `umrs1144_update_11012`) : toutes les protections des salons privés s'y appliquent,
  fichiers compris. Personne ne les gère ; on ne les modifie pas et on n'y invite pas (pour ajouter quelqu'un, on ouvre
  un nouveau groupe, et personne ne découvre ainsi un historique écrit sans lui). On quitte un groupe, pas une
  conversation à deux. Elles apparaissent en ronds dans le rail, pas sur l'accueil.
- `umrs1144_update_11003` ajoute les salons (tables `umrs1144_salon`, `umrs1144_membre`, `umrs1144_reaction`, colonnes de
  `umrs1144_message`) et range les messages existants dans « Toute l’unité ». Elle n’ajoute que des tables et des
  colonnes et peut être rejouée sans effet. Tant qu’elle n’a pas tourné, les pages restent utilisables sans les salons.
- **Annonces** : canal propre à « Toute l’unité ». Tous les membres le lisent et y réagissent ; seuls les gestionnaires et
  les administrateurs y publient. `umrs1144_update_11007` ajoute la colonne `canal` de `umrs1144_message`, sans toucher
  aux messages existants.
- `construire.sh` reconstruit entièrement `profiles/umrs1144` : un fichier retiré ici disparaît aussi de la branche.
- La case « Rester connecté sur cet appareil » mémorise la connexion pendant 90 jours à compter de l’identification. Par défaut, le cookie expire à la fermeture du navigateur. Le bouton « Se déconnecter » met immédiatement fin à la session.

### Annonces de recrutement pour les études

Dans **Mon équipe → Études et recrutement**, les responsables désignés et les administrateurs peuvent créer une annonce, la modifier ou décocher **Recrutement ouvert sur le site public** pour la retirer. La publication utilise le même accès GitHub que la page de l’équipe. Le dépôt ne contient que les annonces publiques, dans `content/etudes/`. Les demandes de contact passent par le relais du site public ou par le formulaire institutionnel indiqué pour l’étude.

## Connexion en deux étapes

Le délai des comptes habilités au déploiement commence à la mise à jour 11015. Pour les nouveaux responsables, il commence à la première connexion avec cette habilitation. La connexion par lien à usage unique passe aussi par la vérification. Le code par courriel et le lien dépendent de la même boîte : privilégier l’application pour les administrateurs. Les clés des applications sont chiffrées à partir du secret Drupal de l’hébergement. Le conserver séparément pour la reprise.

Après vérification de l’identité et de l’adresse professionnelle, un autre administrateur peut ouvrir la fiche du membre puis « Réinitialiser la seconde étape ». Aucun administrateur ne peut réinitialiser sa propre protection par cette voie. Si le dernier administrateur perd tous ses moyens de vérification, le responsable de l’hébergement peut générer un seul code de secours depuis un terminal privé à la racine Drupal avec `php vendor/bin/drush.php php:script umrs1144/secours.php`. Ne pas rediriger la sortie et ne jamais exécuter cette opération dans un workflow. Après usage, renouveler les codes dans Mon compte.

## Sauvegardes privées

La tâche horaire crée une archive entre minuit et 6 h (Paris), puis une copie au premier succès de chaque semaine ISO. Les 7 dernières journées et 4 dernières semaines restent dans `intranet-prive/sauvegardes` avec `base.sql` et le répertoire `fichiers`. Un échec laisse les générations précédentes intactes. Vérifier `intranet-prive/sauvegarde.log`, la place disponible, ZipArchive et mysqldump ou mariadb-dump sur le compte OVHcloud. La commande privée `php umrs1144/tache.php sauvegarde` permet aussi de lancer l’entretien et la sauvegarde du jour. Le déploiement web n’exécute aucune sauvegarde.

Pour un exercice de reprise, utiliser une base vide et un répertoire privé isolé. Décompresser l’archive, importer base.sql avec le client MySQL puis restaurer fichiers à côté de la nouvelle racine Drupal. Reprendre séparément les paramètres privés de l’hébergement et le secret Drupal, vérifier les droits et la lecture d’un témoin, puis reconstruire le cache. Ne jamais déposer une archive dans le dépôt ou sous la racine web.

### Résultats expliqués et références

Dans **Mon équipe → Actualités → Résultat et source**, ou via **Unité** pour la direction, ouvrez la fiche de l’équipe concernée. Le titre peut être une question. Dans le résumé, séparez l’observation de sa portée ou de sa limite. Le corps conserve les paragraphes, intertitres et liens vérifiés. Il peut préciser les connaissances antérieures, la méthode et la population étudiée. Les champs « Limites » et « Question suivante » sont facultatifs et indépendants en français et en anglais. Le retrait de la mise en avant dans l’accueil ne retire jamais l’actualité.

- La date de l’actualité pilote le classement et la programmation à Paris. L’année du numéro et la date de première publication en ligne s’affichent séparément. N’utilisez pas la date d’un Focus pour dater une découverte. Si le numéro est futur, renseignez la date de parution en ligne attestée.
- Utilisez un lien PubMed ou DOI du catalogue. Les compléments des notices existantes dans `content/publications-focus.json` proviennent des champs électroniques, des types et du statut d’accès ouvert d’Europe PMC, vérifiés le 23 décembre 2026 avec le PMID et le DOI. Ils ne remplacent pas les textes de l’unité. L’option « Source saisie uniquement » masque les liens et dates importés. Choisissez le type et la date pour une nouvelle notice. Si elle est absente ou ambiguë, conservez le brouillon en attendant la mise à jour du catalogue.
- Les profils et les équipes proviennent de la notice identifiée, selon l’annuaire actuel. La liste ne prétend pas reconstituer des affiliations historiques. Leur affichage se règle ensemble ou séparément. Changer la source actualise ces liens. Les publications retirées et les signatures non résolues ne produisent aucun lien de personne.
- Marquez chaque visuel comme image de contexte ou donnée de l’étude. Gardez les légendes, barres d’échelle et crédits. Une image distincte de l’accueil possède sa propre description et son propre rôle. Le crédit du Focus sert en cas de visuels différents. Vérifiez les deux aperçus de lecture et les deux aperçus d’accueil, y compris au format téléphone.
- L’autorisation s’applique à chaque actualité de `content/actualites/`. Une délégation active de page autorise uniquement les opérations prévues dans cette équipe. Elle ne modifie ni les droits, ni les autres équipes, ni le choix global de la direction. La publication vérifie aussi la révision de la fiche. En cas de conflit, relisez la version courante avant de ressaisir vos changements.
- Dans **Unité → Accueil → Sélection de l’accueil**, chaque langue possède ses libellés de remplacement. Sans Focus illustré éligible, l’emplacement principal automatique propose une publication affiliée, ou les questions des équipes. Masquez cet emplacement pour désactiver aussi le remplacement. Une image absente n’efface ni le corps ni la référence de l’archive.

### Questions et photographies des équipes

Dans **Mon équipe → Page de l’équipe → Question et images de l’équipe**, le chef habilité ou une délégation active de page peut régler sa propre page. La direction accède aux mêmes pages depuis **Unité**. La question officielle reste commune avec l’accueil de chaque langue. Seule la direction la modifie dans **Unité → Accueil**. L’éditeur lit les deux fichiers `content/questions-equipes*.json` et le résumé anglais de `content/teams-en.json` à la révision ouverte.

- Dans `content/equipes/equipe-N.json`, `affichage_question` commande le bloc de la page. Les champs `texte_question_fr` et `texte_question_en` facultatifs le résument. Vides, ils reprennent les résumés existants. `liens_question` et `parcours_question` règlent visibilité, ordre et noms FR et EN des destinations autorisées. Choisissez le dernier résultat de l’équipe, une fiche publiée avec année et DOI ou PubMed, ou masquez le résultat avec `focus_question`. Une fiche retirée ne s’affiche plus.
- `visuel_question` concerne l’accueil et la page d’équipe. Sans choix, la carte de l’équipe fournit l’illustration. `scene_equipe` est indépendante et se place auprès des personnes. Réutilisez un visuel de l’équipe ou chargez une copie autorisée. Un changement de fichier réinitialise ses informations dans le brouillon. Renseignez type, descriptions et légendes dans chaque langue, crédit public et, si disponibles, licence et source HTTPS. Le cadrage est réservé aux photographies de contexte. Les figures et les groupes restent entiers.
- Prévisualisez la page et les deux extraits bilingues, aussi en largeur téléphone. Vérifiez le récapitulatif puis publiez. Rouvrez l’éditeur après déploiement. Masquer conserve les informations. Retirer détache la copie et rétablit le choix automatique pour la question. Masquez le visuel si aucune image ne doit paraître. Le diaporama et la carte gardent leurs propres réglages.
- Le serveur vérifie l’accès de page, la version, les champs et chaque destination. Un visiteur, un autre compte sans mandat et une délégation révoquée restent exclus. Une image hors équipe ou un résultat non admissible fait refuser le lot entier. Aucune preuve privée d’autorisation ni donnée clinique ne doit être saisie, même dans un champ masqué.

### Fiches et portraits

Ouvrir **Mon équipe**, puis **Membres**. La direction peut aussi y accéder depuis **Unité**. Pour une personne sans rattachement, utiliser les fiches hors équipe. Les délégations de page ne permettent pas de publier des fiches.

- Demander à la personne de rédiger sa question de recherche ou sa mission. Ouvrir les rubriques souhaitées, préparer chaque langue, puis contrôler **Fiche (FR)** et **Rubriques (EN)**. Les flèches changent l’ordre. Le réglage de visibilité conserve le texte. Une rubrique vide reste masquée. Les liens de ressources doivent être publics et utiliser HTTPS.
- La rubrique des Focus ne peut montrer que des résultats publiés, reliés à un article unique et à un identifiant de signataire confirmé. Sans sélection elle suit ces résultats automatiquement. Pour la désactiver, choisir **Masquer**. Un changement de libellé ou de visibilité ne modifie ni l’article ni son attribution.
- Recueillir l’accord de diffusion avant tout import. Dans **Importer plusieurs portraits**, choisir les fichiers sur le poste, identifier chaque fiche par son nom et son identifiant, puis choisir **Ajouter** ou **Remplacer**. Ne jamais valider un homonyme incertain. **Simuler** ne change ni les fiches ni le brouillon. Corriger chaque conflit. Vérifier les cadrages un à un. Annuler un cadrage abandonne le lot.
- Relire les fiches, le rendu des cartes et le récapitulatif avant de publier. Si une fiche a changé, comparer avec la version en ligne. Après mise en ligne, vérifier son portrait dans les deux langues, la liste et les pages d’équipe. Pour corriger le cadrage, réutiliser l’original sur le poste.
- **Retirer** dans la zone Photo rétablit les initiales sans retirer la fiche. Après confirmation et publication, la copie du site exclut les images et dérivés sans fiche. Une image partagée reste utilisée par les autres fiches qui la référencent. Signaler séparément les résidus éventuels dans les caches et l’historique public du dépôt. Masquer un champ ne rend pas sa source confidentielle.
