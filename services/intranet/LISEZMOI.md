# Intranet de l'unité (https://intranet.umrs1144.fr/)

Drupal, réservé aux personnes connectées : salons de discussion (façon messagerie d'équipe), documents partagés et
formulaires de demande.

## Mettre à jour le contenu

Tout se fait sur l'intranet, une fois connecté. Les changements sont visibles tout de suite et rien ne passe par GitHub.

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
| Supprimer un message d'un salon | Son auteur, ou un gestionnaire (sauf salons privés) | Survoler le message, puis la corbeille |

**Créer des comptes.** Collez une liste dont la première ligne donne les titres des colonnes, par exemple :

```
email;prenom;nom;role
prenom.nom@u-pariscite.fr;Prénom;Nom;membre
```

Le rôle est `membre` ou `gestionnaire`. Cliquez d'abord sur *Vérifier sans rien créer*, puis sur *Créer les comptes*.
Cochez la case du courriel pour envoyer à chaque personne son lien de première connexion.

Les demandes sont aussi envoyées à secretariat@umrs1144.fr et sont effacées de l'intranet au bout d'un an.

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
| `Salons.php`, `interface/salons.js`, `interface/salons.css` | Salons : discussion, forum, fichiers, membres |
| `umrs1144.links.yml`, `umrs1144.routing.yml` | Menu et adresses des pages |
| `umrs1144.install` | Champs, formulaires, droits et mises à jour de la base |

À respecter :

- `umrs1144_install()` n'a servi qu'à l'installation. Pour changer un champ, un formulaire, un droit ou un réglage du site
  en ligne, ajoutez la fonction suivante (`umrs1144_update_11006()`, puis 11007, etc.). Elle s'exécute toute seule,
  une seule fois. Ne renumérotez jamais une fonction déjà publiée.
- Un nouveau fichier placé directement dans ce dossier doit aussi être copié par `construire.sh`.
  Ceux du dossier `interface/` le sont déjà.
- Le dépôt est public : aucun mot de passe, aucune donnée personnelle, aucun document interne.

## En cas de croix rouge

- **« Version reçue mais pas appliquée »** : le code est arrivé, mais la base ou le cache n'a pas suivi. La tâche planifiée
  OVHcloud réessaie à l'heure suivante. Le détail est dans `intranet-prive/actualisation.log`, sur l'hébergement.
- **« La nouvelle version n'est pas arrivée sur OVHcloud »** : espace client OVHcloud > *Hébergements web* > *Mes sites* >
  menu ⋮ de l'intranet > *Déployer*, puis relancez le workflow avec *Re-run all jobs*.
- **Erreur à une autre étape** : rien n'a changé en ligne. Corrigez, puis enregistrez de nouveau sur `main`.

## Comment ça marche

- `.github/workflows/intranet.yml` construit le site, l'essaie, l'enregistre sur la branche `intranet`, suivie par OVHcloud
  (dossier `intranet`), puis appelle `actualiser.php`, qui met la base à jour et vide le cache.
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
- `umrs1144_update_11003` ajoute les salons (tables `umrs1144_salon`, `umrs1144_membre`, `umrs1144_reaction`, colonnes de
  `umrs1144_message`) et range les messages existants dans « Toute l’unité ». Elle n’ajoute que des tables et des
  colonnes et peut être rejouée sans effet. Tant qu’elle n’a pas tourné, les pages restent utilisables sans les salons.
- `construire.sh` reconstruit entièrement `profiles/umrs1144` : un fichier retiré ici disparaît aussi de la branche.
- Une connexion dure 30 jours sur l'appareil. La déconnexion invalide immédiatement la session.
