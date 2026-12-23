# Administration du site de l'UMR-S 1144

Interface : **https://umrs1144.fr/admin/**
Elle permet de gérer, sans toucher au code, les **membres**, le **contenu des équipes**,
les **actualités** (qui alimentent aussi les événements et les offres) et la **page Intranet** du site public.

L'intranet lui-même (documents, comptes, formulaires) se gère sur **https://intranet.umrs1144.fr/** :
voir le [guide de l'intranet](../services/intranet/LISEZMOI.md).

## Qui peut modifier

Toute personne ayant un **accès en écriture** au dépôt GitHub `UMRs1144/umrs1144.github.io`
(membre de l'organisation GitHub `UMRs1144` avec le rôle *Write*, *Maintain* ou *Admin*).
Pour ajouter un éditeur : organisation `UMRs1144` > *People* > *Invite member*, puis lui donner
l'accès en écriture au dépôt. Il est conseillé d'avoir **au moins deux propriétaires** de l'organisation.

## Se connecter (une fois par navigateur)

1. Sur GitHub : photo de profil > *Settings* > *Developer settings* > *Personal access tokens* >
   *Fine-grained tokens* > *Generate new token*.
2. *Resource owner* : **UMRs1144** ; *Repository access* : *Only select repositories* >
   **umrs1144.github.io** ; *Repository permissions* > **Contents : Read and write**.
   Choisir une date d'expiration (par exemple un an).
   Si l'organisation demande une approbation des jetons, un propriétaire l'accorde dans
   *Settings* > *Personal access tokens* de l'organisation.
3. Copier le jeton, ouvrir l'interface et cliquer sur **« Se connecter avec un jeton d'accès »**.

Le jeton reste dans le navigateur (stockage local). Ne jamais l'écrire dans un fichier du dépôt
ni l'envoyer par courriel. Pour se déconnecter : menu du compte, en haut à droite.

## Publier une modification

Chaque enregistrement crée un commit dans le dépôt. GitHub régénère alors les pages et publie
le site, en **1 à 2 minutes**. Pour suivre : onglet
[*Actions*](https://github.com/UMRs1144/umrs1144.github.io/actions) du dépôt. La modification est en ligne quand
**Publier le site**, puis **Préparer la version OVH**, ont une coche verte. Rechargez alors la page.
Les généalogies AcademicTree s'actualisent la nuit. Pour ne pas attendre : *Actions* > *Publier le site* > *Run workflow*.

Si un contenu est invalide (champ obligatoire vide, date mal saisie, image introuvable…),
la publication est **annulée** et le site en ligne reste dans son état précédent ;
le message d'erreur, en français, figure dans le journal de l'onglet *Actions*.

## Rubriques

| Rubrique | Ce qu'elle alimente |
| --- | --- |
| **Membres** | Page personnelle de chaque membre (`membres/<identifiant>.html` : photo, statut, équipe, lieux, ORCID, bouton « Contacter », publications récentes), annuaire, membres et doctorants de chaque équipe (corps de page et colonne de droite), liste des lieux de travail. Une fiche par personne. La catégorie sert aux filtres ; une fonction commençant par « Direct » place la personne dans le filtre *Direction*. Les techniciens et ingénieurs précèdent les doctorants dans les pages d’équipe et l’annuaire. Choisissez la catégorie *Stagiaire* pour un stage et laissez le groupe en mode automatique. Le champ *Rôle dans l’équipe* permet de préciser un groupe différent de celui déduit de la catégorie et du grade. |
| **Équipes** | Titre, présentation, co-direction, axes (intitulé et description), services, mots-clés, liens de publications, flux PubMed et illustration des cinq pages d'équipe et des cartes d'équipe. |
| **Actualités** | Page Actualités et les trois cartes de l'accueil. Case *Événement* : la page Colloques et séminaires. Catégorie *Annonce* : la page Rejoindre l'unité. |
| **Intranet** | Page Intranet du site public : texte d'accueil, bouton vers l'intranet et raccourcis. |

**Généalogie académique.** La petite branche près de « Profil ORCID » ouvre les lignées du membre. Le dessin présente jusqu’à trois générations. Chaque feuille porte le nom complet de son encadrant. Sélectionner un nom ou un rameau souligne son chemin depuis le tronc et donne accès à sa source. La loupe agrandit les arbres denses et un index présente aussi les liens sous forme de liste. Échap ou la croix referment la vue.

La publication de nuit recherche les membres de l’annuaire dans AcademicTree par ORCID ou par nom et affiliation, puis remonte chaque branche sur quatre générations quand la source les documente. Les générations plus anciennes déjà vérifiées sont conservées sur les branches confirmées. Un lien personnel validé peut aussi être renseigné dans le champ « Arbre Neurotree » de la fiche. [Relevé des profils vérifiés](../content/academic-tree-verifie.json)

Pour les profils signalés dont les relations AcademicTree restent indisponibles, la rubrique « Lignées doctorales » peut présenter les encadrements consignés dans theses.fr ou le Sudoc. Sur les fiches des encadrants signalés, « Thèses encadrées » réunit les notices du registre de l’unité et les [notices complémentaires](../content/academic-tree-theses.json). Les membres identifiés comme doctorants dans ces notices retrouvent leurs directions et codirections sur leur propre fiche. Une recherche par nom sur AcademicTree est proposée tant que le lien personnel est inconnu. La publication peut identifier ce lien à partir d’une direction de thèse documentée et retrouvée sur AcademicTree. [Notices doctorales retenues](../content/academic-tree-doctorats.json)

La publication de nuit vérifie si [l’export officiel de Stephen V. David](https://doi.org/10.5281/zenodo.4247418) a changé. Le site inclut un extrait local, sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), et garde un extrait utilisable si le service est indisponible. Pour l’actualiser manuellement, lancer `python3 scripts/fetch_academic_tree.py` puis `python3 scripts/build_site.py`. [Article de référence du projet](https://doi.org/10.1038/s41467-018-07034-y).

Doctorants : la liste suit theses.fr (registre national des thèses). Le registre se met à jour depuis un
ordinateur (`scripts/fetch_theses.py` puis `scripts/sync_doctorants.py`, voir le README), par exemple une fois
par mois ; on peut aussi créer une fiche ici (catégorie *Doctorant*).

Le texte des actualités et des présentations s'écrit en Markdown simple :
`**gras**`, `*italique*`, `[lien](https://…)`, listes avec `- `, intertitres avec `## `.

## Confidentialité

Le dépôt et le site sont **publics** : tout ce qui est saisi dans l'interface est visible par tous.
Les adresses électroniques **professionnelles** des membres sont publiées (décision de l'unité du 30/11/2026) :
elles servent au bouton « Contacter » et ne figurent dans les pages qu'à l'envers, reconstituées au clic,
pour échapper aux robots ; elles restent lisibles dans les fichiers du dépôt. Les membres doivent en être informés.
Photos : uniquement avec l'accord de la personne (dossier `assets/img/membres/`).
N'y saisir aucune adresse personnelle, aucune donnée de santé ni aucun document interne.
Les documents internes se déposent sur l'**intranet** (https://intranet.umrs1144.fr/), réservé aux personnes connectées.

## Ajouter les médias au fil de la collecte

- **Membres** · Utiliser la fiche de la personne, en vérifiant son équipe et son ORCID en cas d’homonymie. Ajouter la photo autorisée et les biographies relues. Chaque champ est indépendant. Sans photo, les initiales restent visibles. Pour retirer un portrait, vider le champ et enregistrer. L’historique Git public conserve les fichiers déjà déposés.
- **Équipes** · Dans **Illustration de la question scientifique**, renseigner l’image, sa nature, les descriptions pour lecteurs d’écran, les légendes française et anglaise et le crédit. Ajouter la licence et la source HTTPS si elles sont connues. Les données et schémas sont montrés en entier. Le cadrage concerne les seules images de contexte. Sans image dédiée, l’illustration principale reprend sa place. **Masquer** permet de retirer tout le visuel.
- **Vie de l’équipe** · Le même formulaire ajoute une scène sur les deux pages de l’équipe. L’emplacement disparaît quand il reste vide.

Le dépôt est public dès le téléversement, y compris pour un visuel masqué. Conserver hors du dépôt les propositions, les autorisations et les fichiers à vérifier. Pour prévisualiser un lot avant accord, voir [le guide du dépôt](../README.md#essayer-un-lot-de-médias-en-local).
