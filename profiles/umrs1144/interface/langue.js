/* Interface en anglais. Les textes écrits par les membres, les noms et les pièces jointes restent dans leur langue. */
(() => {
  'use strict';
  const cle = 'umrs1144-langue';
  const lexique = new Map(`
Importer plusieurs portraits|Import several portraits
Portraits à associer|Portraits to match
Choisir une fiche|Choose a profile
Choisir|Choose
Simuler|Simulate
Vérifiez les accords de diffusion. Associez chaque fichier à une fiche. La simulation ne modifie rien. Annuler un cadrage annule tout le lot.|Check consent for publication. Assign each file to a profile. Simulating makes no changes. Cancelling one crop cancels the entire batch.
Cadrer les portraits et ajouter au brouillon|Crop portraits and add to draft
Lot ajouté au brouillon. Relisez les fiches avant publication.|Batch added to draft. Check each profile before publishing.
Choisissez une fiche de votre équipe.|Choose a profile on your team.
Cette fiche apparaît deux fois.|This profile appears twice.
Le portrait a déjà changé.|The portrait has already changed.
Confirmez l’ajout ou le remplacement.|Confirm addition or replacement.
Choisissez de 1 à 20 fichiers.|Choose 1 to 20 files.
Choisissez une image JPEG, PNG ou WebP.|Choose a JPEG, PNG or WebP image.
Publiez les images en plusieurs fois.|Publish these images in smaller batches.
Retirer le portrait ?|Remove the portrait?
Après publication, les initiales reprendront sa place. L’historique du dépôt et les caches peuvent conserver une copie.|After publication, initials will replace the portrait. The repository history and caches may retain a copy.
Relisez les différences. Seuls les champs cochés reprendront votre brouillon.|Review the differences. Only checked fields will use your draft values.
Rubriques de la fiche|Profile sections
Les rubriques vides restent invisibles. Demandez à la personne de rédiger sa question ou sa mission. Utilisez des liens https publics.|Empty sections stay hidden. Ask the person to write their question or describe their role. Use public https links.
Fiche (FR)|Profile (FR)
Rubriques (EN)|Sections (EN)
Visibilité (FR)|Visibility (FR)
Visibilité (EN)|Visibility (EN)
Titre (FR)|Heading (FR)
Titre (EN)|Heading (EN)
Ma mission|My role
Ma question de recherche|My research question
Présentation|Biography
Expertises|Expertise
Projets|Projects
Méthodes|Methods
Outils et méthodes|Tools and methods
Résultats en lumière|Research highlights
Ressources|Resources
Sans sélection, tous les résultats signés sont inclus. Masquez la rubrique pour ne rien afficher.|Leave the selection empty to include all signed results. Hide this section to display none.
Aucun Focus associé à cette fiche.|No Focus articles linked to this profile.
Catalogue indisponible.|Catalogue unavailable.
Activer les étoiles sur grand écran|Enable stars on large screens
Nom accessible des étoiles|Accessible name of the stars
Animer le ciel à l’ouverture|Animate the sky on page load
Commande pour arrêter le ciel|Pause control label
Commande pour relancer le ciel|Resume control label
Étoile 1 · Destination|Star 1 · Target
Étoile 2 · Destination|Star 2 · Target
Étoile 3 · Destination|Star 3 · Target
Étoile 4 · Destination|Star 4 · Target
Étoile 5 · Destination|Star 5 · Target
Sujet de l’équipe 1 · 14 caractères|Topic of team 1 · 14 characters
Sujet de l’équipe 2 · 14 caractères|Topic of team 2 · 14 characters
Sujet de l’équipe 3 · 14 caractères|Topic of team 3 · 14 characters
Sujet de l’équipe 4 · 14 caractères|Topic of team 4 · 14 characters
Sujet de l’équipe 5 · 14 caractères|Topic of team 5 · 14 characters
Chiffres clés|Key figures
Titre des chiffres clés|Key figures heading
Premier indicateur|First figure
Deuxième indicateur|Second figure
Troisième indicateur|Third figure
Quatrième indicateur|Fourth figure
Libellé des équipes|Team label
Libellé de l’effectif actuel|Current members label
Libellé des doctorants|PhD students label
Libellé des publications affiliées|Affiliated publications label
Afficher la note de lecture|Show the explanatory note
Note de lecture des chiffres|Note on the figures
Équipes de recherche|Research teams
Membres actuels|Current members
Doctorants|PhD students
Publications affiliées|Affiliated publications
Chaque chiffre ouvre ses données. Les dates, les valeurs et les destinations sont calculées. Masquer un indicateur conserve sa source.|Each figure links to its records. Dates, figures and destinations are calculated automatically. Hiding a figure keeps its source.
Effectifs et statuts|Headcount and status
Afficher les accès par statut|Show links by status
Ordre des effectifs|Order of headcounts
Afficher la méthode de calcul|Show how members are counted
Titre de la méthode|Counting method heading
Explication des effectifs|Note on the headcount
Thèses soutenues|Completed PhDs
Arrivées annoncées|Incoming PhD students
Toutes les fiches|All profiles
Effectif actuel en premier|Current members first
Autres fiches en premier|Other profiles first
Les effectifs proviennent des fiches et du registre des thèses. Chaque lien ouvre le groupe correspondant. Le classement des fiches se règle dans Mon équipe.|Counts come from the profiles and thesis register. Each link opens the relevant group. Edit profile status in My team.
Choisissez chaque indicateur une seule fois.|Choose each figure only once.
Ordre des étoiles|Star order
Le sujet de chaque étoile apparaît aussi au-dessus de la question, même sur téléphone. Masquer une étoile retire son sujet des deux emplacements. Choisissez le visuel et le résultat dans Mon équipe.|The topic of each star also appears above the team’s question, even on phones. Hiding a star removes the topic from both places. Choose the image and result in My team.
Activer|Enable
Désactiver|Disable
Étoiles et mouvement|Stars and motion
Sélection de l’accueil|Homepage selection
Résultat principal|Featured result
Première carte|First card
Deuxième carte|Second card
Troisième carte|Third card
Afficher les collaborations|Show collaborations
Question avant le résumé|Question before the summary
Lien vers le Focus|Focus link
Nature de l’illustration|Purpose of the image
Lien vers les coauteurs|Co-author link
Titre des collaborations|Collaborations heading
Périmètre des auteurs|Authors included
Lien vers la constellation|Link to the constellation
Adresse des collaborations|Collaborations URL
Titre de la sélection|Highlights heading
Lien vers les résultats|Results link
Adresse des résultats|Results URL
Automatique par date du Focus|Automatic by Focus date
Masquer cet emplacement|Hide this slot
Afficher|Show
Masquer|Hide
Indisponible, sélection automatique|Unavailable, automatic selection
Les emplacements automatiques suivent la date du Focus. Masquer un emplacement conserve la fiche. Modifiez le texte, la source et la photo dans les actualités de son équipe.|Automatic slots follow the Focus date. Hiding a slot preserves the article. Edit its text, source and image under the team’s news.
La sélection est en cours de publication. Rouvrez la page dans quelques instants.|The selection is being published. Reopen this page shortly.
Légende des figures de données|Label for data figures
Titre sans Focus illustré|Heading when there is no illustrated Focus
Lien sans publication disponible|Link when no paper is available
Type de travail|Type of work
Selon la notice|Use the catalogue record
Article de recherche|Research article
Revue de la littérature|Literature review
Synthèse|Review
Revue systématique et méta-analyse|Systematic review and meta-analysis
Ne pas préciser|Leave unspecified
Première publication en ligne|First published online
Laissez vide pour utiliser la notice. Vérifiez la date en ligne si le numéro paraît plus tard.|Leave blank to use the record. Check the online date if the issue appears later.
Compléments bibliographiques|Additional bibliographic details
Source saisie uniquement|Only the source entered
Liens vers les signataires|Links to authors
Profils et équipes du catalogue|Profiles and teams from the catalogue
Profils seuls|Profiles only
Équipes seules|Teams only
Dans le texte, précisez le contexte, la méthode, la population ou le modèle et le résultat. Utilisez des liens vérifiés pour les ressources.|Describe the background, method, population or model and findings in the body. Use verified links to resources.
Science ouverte|Open science
Retirer cette ressource de la sélection ? La publication source sera conservée.|Remove this resource from the selection? The source publication will be preserved.
Afficher la rubrique|Show section
Ordre des cinq équipes|Order of the five teams
Science ouverte · FR|Open science · FR
Science ouverte · EN|Open science · EN
Lire l’article · FR|Read article · FR
Lire l’article · EN|Read article · EN
Ouvrir la ressource · FR|Open resource · FR
Ouvrir la ressource · EN|Open resource · EN
Réutilisation · FR|Reuse · FR
Réutilisation · EN|Reuse · EN
Logiciels|Software
Jeux de données|Datasets
Protocoles|Protocols
Dépôts|Repositories
Ajouter une ressource|Add a resource
Catégorie de ressource|Resource type
Logiciel|Software
Jeu de données|Dataset
Protocole|Protocol
Dépôt|Repository
Ressources (FR)|Resources (FR)
Ressources (EN)|Resources (EN)
Lien pérenne HTTPS|Permanent HTTPS link
Version ou date|Version or date
PMID de l’article associé|Related article PMID
Licence et version|Licence and version
Lien HTTPS vers la licence|HTTPS link to the licence
Le titre et le lien de lecture proviennent du catalogue.|The catalogue supplies the title and full text link.
Vérifiez l’attribution à l’équipe et l’accès public. Pour un article, indiquez son PMID. Laissez les deux champs de licence vides si les droits ne sont pas établis.|Check team attribution and public access. Enter the PMID for an article. Leave both licence fields blank if the terms are unknown.
Aperçu de cette équipe avec les catégories activées dans Unité. La première ressource visible ouvre sa sélection.|Preview of this team with categories enabled in Unit. The first visible resource leads its selection.
Saisissez les cinq numéros séparés par des espaces. La première équipe visible ouvre la sélection. Modifiez chaque ressource dans Mon équipe. Désactiver la rubrique ou une catégorie conserve ses sources.|Enter all five numbers separated by spaces. The first visible team leads the selection. Edit individual resources in My team. Disabling a section or category preserves its sources.
Recherche et filtres|Search and filters
Sujets et synonymes|Topics and synonyms
Ajouter un sujet|Add a topic
Afficher les sujets|Display topics
Activer les filtres détaillés|Enable detailed filters
Inclure les articles affiliés et leurs signatures|Include affiliated publications and bylines
Résultats par page|Results per page
Index des publications · FR|Publication index · FR
Index des publications · EN|Publication index · EN
Ordre des titres de publications|Publication title order
Titre des sujets · FR|Topic heading · FR
Titre des sujets · EN|Topic heading · EN
Toutes les équipes · FR|All teams · FR
Toutes les équipes · EN|All teams · EN
Effacer les filtres · FR|Clear filters · FR
Effacer les filtres · EN|Clear filters · EN
Aide sans résultat · FR|No results message · FR
Aide sans résultat · EN|No results message · EN
Terme · FR|Term · FR
Terme · EN|Term · EN
Synonymes et sigles · FR|Synonyms and acronyms · FR
Synonymes et sigles · EN|Synonyms and acronyms · EN
Catégorie du sujet|Topic category
Équipe associée|Linked team
Utiliser ce sujet|Use this topic
Thèmes|Topics
Pathologies|Conditions
Retirer ce sujet dans les deux langues ?|Remove this topic in both languages?
Utilisez les termes vérifiés dans les travaux de l’équipe. Séparez les synonymes par des virgules. L’ordre est conservé dans chaque catégorie. Désactiver un sujet retire ses correspondances dans les deux langues.|Use terms verified in the team’s work. Separate synonyms with commas. Order is preserved within each category. Disabling a topic removes its matching rules in both languages.
Ces réglages sont communs aux deux langues. Masquer le menu des sujets conserve les synonymes actifs. Les articles proviennent du catalogue public de l’unité.|These settings apply to both languages. Hiding the topic menu keeps synonyms active. Publications come from the unit’s public catalogue.
Collaborations et constellation|Collaborations and constellation
Destination du lien vers les coauteurs|Where the co-author link leads
Ouvrir l’article dans l’annuaire|Open the article in the directory
Aller à la rubrique de l’accueil|Go to the homepage section
Sélection dans la constellation|Selection in the constellation
Activer la constellation interactive|Enable the interactive constellation
Signature complète|Full byline
Signature incomplète|Partial byline
Une seule fiche associée|Only one linked profile
Lien de retour au résultat|Link back to the story
Menu des résultats|Research story menu
Ordre des résultats et des années|Order of stories and years
Contacts directs autorisés|Approved direct contacts
Titre du menu des résultats|Research story menu title
Titre des signataires|Authors heading
Note sur les affiliations|Note on affiliations
Lien de contact|Contact link
Retour à la constellation|Back to the constellation
Titre de la liste complète|Title of the full list
Présentation de la liste|List introduction
Titre des directions de thèse|PhD supervision heading
Présélectionner l’article|Preselect the paper
Garder la vue générale|Keep the overview
Plus récents en premier|Newest first
Plus anciens en premier|Oldest first
Modifiez chaque résultat et son lien dans Mon équipe. Les signatures proviennent du catalogue et les contacts des fiches publiques.|Edit individual stories and their links in My team. The catalogue supplies the bylines and public profiles supply the contacts.
Collaboration dans l’annuaire|Collaboration in the directory
Si la signature et les liens sont confirmés|If authorship and links are confirmed
Lien vers la collaboration (FR)|Collaboration link (FR)
Lien vers la collaboration (EN)|Collaboration link (EN)
Limites (FR)|Limitations (FR)
Limites (EN)|Limitations (EN)
Question suivante (FR)|Next question (FR)
Question suivante (EN)|Next question (EN)
Image du Focus|Focus image
Crédit du Focus si les images diffèrent|Focus credit if images differ
Nature de l’image distincte|Type of separate image
Image de contexte|Context image
Données de l’étude|Study data
Lire le Focus en français|Read the Focus in French
Lire le Focus en anglais|Read the Focus in English
Liens vers les signataires et la source|Links to authors and source
Choix inconnu pour cette fiche de résultat.|Unknown option for this result.
Vérifiez la première mise en ligne. Elle doit précéder ou coïncider avec la date du Focus.|Check the date of online publication. It must fall on or before the Focus date.
Pour publier un Focus, indiquez la revue, son année et le lien PubMed ou DOI.|To publish a Focus, enter the journal, issue year and PubMed or DOI link.
Catalogue momentanément indisponible. Gardez le brouillon et réessayez.|The catalogue is temporarily unavailable. Keep the draft and try again.
La référence doit correspondre à une seule publication du catalogue. Vous pouvez conserver un brouillon.|The reference must match a single paper in the catalogue. You can keep a draft.
Vérifiez l’année du numéro et la date de première publication en ligne.|Check the issue year and the first online publication date.
Question et images de l’équipe|Team question and images
La direction modifie les questions dans les pages d’accueil de l’unité.|The unit management team can edit questions on the French and English homepages.
Question sur la page de l’équipe|Question on the team page
Liens vers les ressources|Resource links
Résultat associé|Related result
Dernier résultat de cette équipe|Latest result from this team
Résultat indisponible|Result unavailable
Image de la question|Research question image
Scène auprès des membres|Team photograph by the list of members
Visibilité|Visibility
Image utilisée|Selected image
Image importée|Uploaded image
Type d’image|Image type
Schéma|Diagram
Vie de l’équipe|Team life
Gauche|Left
Droite|Right
Utilisez une copie autorisée sans donnée personnelle. Un changement d’image efface ses légendes et crédits dans le brouillon.|Use a copy cleared for publication with no personal data. Changing the image clears its captions and credits in the draft.
Seules les images de contexte peuvent être recadrées. Vérifiez les deux langues avant de publier.|Only context photographs can be cropped. Check both languages before publishing.
Description accessible (FR)|Alt text (FR)
Description accessible (EN)|Alt text (EN)
Légende (FR)|Caption (FR)
Légende (EN)|Caption (EN)
Crédit public|Public credit
Source ou DOI en HTTPS|Source or DOI over HTTPS
Licence publique|Public licence
Question et accueil (FR)|Question and homepage (FR)
Question et accueil (EN)|Question and homepage (EN)
Page de l’équipe|Team page
La page a changé pendant votre absence.|The page has changed since your last visit.
Gardez la version en ligne ou reprenez vos changements après vérification.|Keep the published version or restore your changes after review.
Garder la version en ligne|Keep published version
Reprendre ces champs|Restore these fields
Remplacer|Replace
Résumés et liens de la question|Summaries and question links
Un champ vide reprend le texte de la carte ou le libellé habituel.|Leave a field empty to use the card text or default link label.
Résumé (FR)|Summary (FR)
Résumé (EN)|Summary (EN)
Libellé (FR)|Link text (FR)
Libellé (EN)|Link text (EN)
Plateaux|Facilities
Résultat et source|Result and source
Choisissez Résultats. Utilisez deux phrases validées, une référence vérifiée et une image autorisée. La direction choisit la mise en avant.|Choose Results. Use two approved sentences, a verified reference and an image cleared for use. Unit management selects the featured result.
Revue scientifique|Journal
Lien PubMed ou DOI|PubMed or DOI link
Image distincte de l’accueil|Separate homepage image
Par défaut, la photo de l’actualité.|Defaults to the news image.
Conservez les échelles et les annotations.|Keep scale bars and annotations visible.
Description de l’image distincte|Separate homepage image description in French
Retrait de l’image distincte|Remove the separate homepage image
Retrait de la référence|Remove the reference
Légende de contexte|Context caption in French
Crédit de l’image|Image credit
Aperçu du résultat en français|Preview the result in French
Aperçu du résultat en anglais|Preview the result in English
Aperçu des actualités|Preview news
État de publication|Publication status
Retiré du site, fiche conservée|Unpublished, record retained
Questions des équipes|Team questions
Aller au contenu principal|Skip to main content
Pendant 90 jours. À réserver à votre appareil personnel.|For 90 days. Only use this on your personal device.
Actualités de l’unité|Unit news
Aucun nouveau document.|No new documents.
Aucun document|No documents
Aucun salon|No rooms
Aucun membre|No members
Suivi du secrétariat|Secretariat dashboard
Question ou demande au secrétariat|Contact the secretariat
Annoncer un nouvel arrivant|Announce an arrival
Signaler un problème d’équipement|Report an equipment issue
Notifications par courriel désactivées|Email notifications off
Notifications par courriel activées|Email notifications on
Rappel horaire si de nouveaux messages restent à lire.|Hourly reminder if you have unread messages.
fichiers|files
annonces|announcements
Discussion générale|General discussion
Accès restreint|Restricted
Données personnelles|Privacy notice
Retour à la connexion|Back to sign in
Fréquentation de l’intranet|Intranet usage
Accueil|Home
Accueil de l’intranet|Intranet home
Mon espace|My workspace
Mode sombre|Dark mode
Se connecter|Sign in
Connexion|Sign in
Se déconnecter|Sign out
Fermer votre session sur cet appareil ?|Sign out on this device?
Déconnexion|Sign out
Mon compte|My account
Compte|Account
Adresse électronique professionnelle|Work email
Adresse électronique|Email
Mot de passe|Password
Première connexion : cliquez sur « Réinitialiser votre mot de passe » et indiquez votre adresse professionnelle.|To sign in for the first time, select “Reset your password” and enter your work email.
Réinitialiser votre mot de passe|Reset your password
Réinitialiser le mot de passe|Reset password
Envoyer le lien de réinitialisation|Send password reset link
Envoyer|Send
Rester connecté sur cet appareil|Stay signed in on this device
L’espace des|The members’
membres.|area.
Site public de l’unité|Unit website
Connexion en deux étapes|Two-step login
Recevoir un code par courriel|Email me a code
Enregistrer et renouveler les codes de secours|Save and replace recovery codes
Choisir ma méthode|Choose my method
Premiers pas|Getting started
Vos salons|Your rooms
Salons et outils|Rooms and tools
Salons non lus|Unread rooms
Mes salons|My rooms
Partagés avec moi|Shared with me
Ces sept derniers jours|Last seven days
Mes demandes|My requests
Demandes|Requests
Suivi des demandes|Request tracking
En cours|In progress
Reçue|Received
Traitée|Completed
Gérer les événements internes|Manage internal events
Événements internes|Internal events
Ajouter un événement|Add event
Retirer cet événement|Remove event
Enregistrer la liste|Save checklist
Confirmer le départ|Confirm departure
Vous êtes à jour.|You’re all caught up.
Aucune demande en attente.|No open requests.
Outils|Tools
Annuaire|Directory
Annuaire de l’unité|Unit directory
Rechercher|Search
Rechercher dans l’intranet|Search the intranet
Documents, membres, mes salons|Documents, members, my rooms
Documents partagés|Shared documents
Partager un document|Share a document
Toute l’unité|Entire unit
Mon équipe|My team
Salons|Rooms
Sauvegarde|Backup
Dernière sauvegarde réussie :|Last successful backup:
Dernier essai en échec :|Last attempt failed:
À jour|Up to date
En retard|Overdue
Aucune sauvegarde réussie n’est enregistrée sur ce serveur.|No successful backup is recorded on this server.
D’après le journal et les archives de la sauvegarde nocturne de l’hébergement.|Based on the log and archives of the host’s nightly backup.
Cette page n’est pas ouverte à votre compte. Si vous pensez en avoir besoin, faites une demande au secrétariat.|This page is not open to your account. If you think you need it, send a request to the office.
Cette adresse ne mène à aucune page. Elle a peut-être été déplacée ou retirée.|This address leads to no page. It may have been moved or removed.
Retour à l’accueil|Back to home
Demande envoyée|Request sent
Voir mes demandes|See my requests
Choisir la méthode|Choose the method
Confirmer votre identité|Confirm your identity
Membres actifs par semaine|Active members per week
Messages par semaine|Messages per week
Demandes reçues par mois|Requests received per month
Aucune demande à suivre pour le moment.|No requests to track for now.
Vous n’avez encore fait aucune demande.|You have not made any requests yet.
Voir les formulaires de demande|See the request forms
Faire une première demande|Make your first request
Identité|Identity
Sans équipe rattachée|No team assigned
Responsable d’équipe|Team leader
Gestionnaire de l’intranet|Intranet manager
Administration du site|Site administration
Membre de l’unité|Unit member
Sécurité|Security
Seconde étape activée|Second step enabled
Seconde étape à activer|Second step to enable
Seconde étape non activée|Second step not enabled
Code par courriel professionnel|Code by work email
Facultative, mais recommandée.|Optional, but recommended.
Gérer la connexion en deux étapes|Manage two-step sign-in
Changer le mot de passe|Change password
Un courriel vous prévient quand quelqu’un vous mentionne.|An email lets you know when someone mentions you.
Courriels des nouveaux messages activés pour :|New message emails are on for:
Aucun salon ne vous envoie les nouveaux messages par courriel.|No room sends you new messages by email.
Pour changer, ouvrez le salon et utilisez son bouton Notifications.|To change this, open the room and use its Notifications button.
Langue|Language
L’interface s’affiche en français ou en anglais sur cet appareil.|The interface is shown in French or English on this device.
Docs · Documents partagés|Docs · Shared documents
Demandes · Faire une demande|Requests · Submit a request
Réserver · Réservations (GRR)|Book · Bookings (GRR)
Équipe · Mon équipe : page publique, membres et biographies|Team · My team: public page, members and biographies
Outils de l’unité|Unit tools
Outils externes|External tools
Aucun nouveau document cette semaine.|No new documents this week.
Tous les documents|All documents
Suivre mes demandes|Track my requests
Prochain rendez-vous|Next event
Bonjour|Hello
Documents, membres, salons|Documents, people, rooms
Plus|More
Navigation principale|Main navigation
Conversations privées|Private conversations
Réserver une salle ou un appareil|Book a room or an instrument
(s’ouvre hors de l’intranet)|(opens outside the intranet)
1 message non lu|1 unread message
Adresse courriel|Email address
Aucune version|No revision
Informations sur les versions|Revision information
Concordance des mots de passe :|Passwords match:
Sécurité du mot de passe :|Password strength:
Langue du site|Site language
Requis si vous souhaitez modifier l'|Required if you want to change the
adresse de courriel|Email address
ou le champ|or
mot de passe|Password
ci-dessous.|below.
Réinitialisez votre mot de passe|Reset your password
Vous n'êtes pas autorisé(e) à accéder à cette page.|You are not authorized to access this page.
Élément joint|Attachment
Taille|Size
Soumissions|Submissions
Envoyer les instructions de réinitialisation du mot de passe par e-mail.|Send password reset instructions via email.
L'adresse électronique n'est pas rendue publique. Elle sera uniquement utilisée si vous devez être contacté à propos de votre compte ou si vous vous êtes inscrit(e) à des notifications.|The email address is not made public. It will only be used if you need to be contacted about your account or for opted-in notifications.
La langue de préférence pour les courriels de ce compte. Elle est aussi considérée comme la langue des informations de profil de ce compte.|This account’s preferred language for emails. It is also assumed to be the primary language of this account’s profile information.
Pour modifier le mot de passe actuel, saisissez le nouveau mot de passe dans les deux champs de texte.|To change the current password, enter the new password in both fields.
Sélectionnez l'heure locale et le fuseau horaire souhaité. Les dates et heures seront affichées selon ce fuseau horaire sur l'ensemble du site.|Select the desired local time and time zone. Dates and times throughout this site will be displayed using this time zone.
Des membres choisis|Selected members
Par catégorie et titre|Category and title
Plus récents d’abord|Newest first
Ordre des documents|Document order
Rechercher un document|Find a document
Titre, fichier ou mot-clé|Title, file or keyword
Effacer la recherche|Clear search
Modifier le partage|Edit sharing
Faire une demande|Submit a request
Envoyer la demande|Send request
Voir les formulaires|View forms
Tutoriels|Tutorials
Guides de l’équipe|Team guides
Aucun guide partagé pour le moment.|No guides shared yet.
Partager un tutoriel|Share a tutorial
Réservations|Bookings
Réserver|Book
Réservations (GRR)|Bookings (GRR)
Rechercher la fiche d’un membre de l’unité.|Find a unit member’s profile.
Déposer un fichier ou retrouver un document de l’unité.|Upload a file or find a unit document.
Contacter le secrétariat, annoncer une arrivée ou signaler un problème.|Contact the secretariat, announce an arrival or report a problem.
Prendre en main l’intranet et consulter les guides de l’équipe.|Learn the intranet and read the team guides.
Réserver une salle ou un appareil dans GRR.|Book a room or equipment in GRR.
Fichiers volumineux|Large files
Échanges avec l’État|Government exchanges
Assistants IA Inserm|Inserm AI assistants
Revues et bases de données|Journals and databases
Bibliographie · Windows|References · Windows
Télécharger pour Windows (.exe)|Download for Windows (.exe)
Installer ReviewHunter|Install ReviewHunter
Retour aux outils|Back to tools
Consulter les actualités et l’agenda de l’unité|Unit news and events
Calendrier de l’unité|Unit calendar
Toutes les actualités|All news
Voir l’annonce|View announcement
Mois précédent|Previous month
Mois suivant|Next month
À suivre|Coming up
Explorer les salons ouverts|Explore open rooms
Explorer les salons|Explore rooms
Salons ouverts|Open rooms
Explorer|Explore
Discussion de l’unité|Unit discussion
Discussions|Discussions
Ouvrir la discussion de l’unité|Open unit discussion
Ouvrir la discussion|Open discussion
Canaux|Channels
Canaux du salon|Room channels
Fermer les canaux|Close channels
Partage|Sharing
Créer un salon|Create a room
Créer le salon|Create room
Nom du salon|Room name
Nom du groupe|Group name
Initiales du salon|Room initials
Membres du salon|Room members
Réglages du salon|Room settings
Rechercher dans ce salon|Search this room
Afficher les messages précédents|Show earlier messages
Revenir au fil|Back to thread
Nouveau sujet|New topic
Publier le sujet|Post topic
Ouvrir un sujet|Start a topic
Ouvrir une discussion|Start a discussion
Retour au forum|Back to forum
Supprimer la discussion|Delete discussion
Supprimer le salon|Delete room
Supprimer le message|Delete message
Écrire en privé|Send a private message
Nouvelle conversation privée|New private conversation
Nouvelle conversation|New conversation
Ouvrir la conversation|Open conversation
Fermer la conversation|Close conversation
Effacer mon historique|Clear my history
Membres|Members
membres|members
Rejoindre|Join
Rejoindre le salon|Join room
Rejoindre pour écrire|Join to post
Quitter le salon|Leave room
Quitter le groupe|Leave group
Inviter|Invite
Inviter des membres|Invite members
Mentionner un membre|Mention a member
Envoyer un message|Send a message
Votre message|Your message
Joindre des fichiers|Attach files
Partager des fichiers|Share files
Insérer un émoji|Insert an emoji
Choisir un émoji|Choose an emoji
Plus de réactions|More reactions
Privé|Private
Ouvert|Open
Nom|Name
Titre|Title
Couleur|Colour
Icône|Icon
Enregistrer|Save
Modifier|Edit
Ajouter|Add
Publier|Publish
Supprimer|Delete
Mettre à jour|Update
Annuler|Cancel
Tout annuler|Cancel all
Fermer|Close
Ouvrir|Open
Suivant|Next
Précédent|Previous
Télécharger|Download
Contacter|Contact
Voir dans l’annuaire|View in directory
Rechercher un membre de l’unité|Find a unit member
Chercher une personne|Find a person
Nom, prénom, fonction ou équipe|Name, role or team
← Retour à l’annuaire|← Back to directory
Équipe|Team
Unité|Unit
Unité · Modifier le site public|Unit · Edit the public website
Unité · site public|Unit · website
Mon équipe : page publique, membres et biographies|My team: public page, members and biographies
Gestion de l’équipe|Team management
Gérer les droits|Manage permissions
Enregistrer les droits|Save permissions
Publier les modifications|Publish changes
Modifier le site|Edit website
Revenir à l’édition|Back to editing
Page en ligne|Live page
En ligne sur umrs1144.fr|Live on umrs1144.fr
Aucune modification en attente|No pending changes
Vérifier à nouveau|Check again
Échec de la construction du site|Website build failed
Échec du transfert vers OVHcloud|Transfer to OVHcloud failed
Vos modifications sont enregistrées. Prévenez l’administration du site. Vous pouvez vérifier à nouveau sans renvoyer vos modifications.|Your changes have been saved. Notify the site administrator. You can check again without resubmitting your changes.
Le site a été généré. La mise en ligne sur umrs1144.fr reste à confirmer. Inutile de soumettre vos modifications à nouveau.|The site has been built. Publication on umrs1144.fr is still unconfirmed. You do not need to resubmit your changes.
Suivre la publication|Track publication
Vérifier la publication|Check publication
Échec de publication|Publication failed
Mise en ligne à vérifier|Check publication status
Publication en cours|Publishing
Publication terminée|Published
Voir la page|View page
Enregistrement des modifications|Saving changes
En attente de démarrage|Waiting to start
Vérification et construction du site|Checking and building the website
Mise en ligne sur umrs1144.fr|Publishing to umrs1144.fr
En ligne|Live
Page en ligne ↗|Live page ↗
Vérifier sans rien créer|Preview without creating accounts
Créer les comptes|Create accounts
Équipes et membres|Teams and members
Études et recrutement|Studies and recruitment
Créer une collection|Create a collection
Ordinateur|Computer
Téléphone|Phone
Intranet|Intranet
Docs|Docs
Un groupe pour une équipe, un projet, un journal club ou la pause café.|A group for a team, a project, a journal club or the coffee break.
Journal club neuro|Neuro journal club
Description|Description
(facultative)|(optional)
(facultatif)|(optional)
Ce qu’on y partage|What people share here
Qui peut y entrer ?|Who can join?
privé|private
Tous les membres de l’unité peuvent le lire et le rejoindre.|All unit members can read and join it.
Sur invitation : seuls ses membres le voient.|Invitation only: only its members can see it.
Privée : seules les personnes choisies la voient, ni les gestionnaires ni les autres membres.|Private: only the people you choose can see it, not managers or other members.
Chargement des membres…|Loading members…
Projet IRM, bureau 214…|MRI project, office 214…
Aucun autre membre pour le moment.|No other members yet.
Cerveau|Brain
Microscope|Microscope
Éprouvette|Test tube
ADN|DNA
Gélule|Capsule
Stéthoscope|Stethoscope
Livres|Books
Graphique|Chart
Diplôme|Graduation cap
Café|Coffee
Fête|Party
Discussion|Discussion
Jeune pousse|Seedling
Course à pied|Running
Annonce|Announcement
Documents|Documents
Défilement des actualités|News rotation
Actualité précédente|Previous news item
Actualité suivante|Next news item
Pause|Pause
Reprendre|Resume
Mettre le défilement en pause|Pause rotation
Reprendre le défilement|Resume rotation
Aucune actualité ce mois-ci|No updates this month
Aucune annonce récente|No recent announcements
Activité non lue|Unread activity
Envoyer des fichiers volumineux avec RENATER.|Send large files with RENATER.
Échanger des fichiers volumineux avec les services de l’État.|Exchange large files with government services.
Accéder aux assistants IA du cloud Inserm.|Open the AI assistants of the Inserm cloud.
Lire les revues et interroger les bases de données de l’Inserm (compte Inserm).|Read journals and search Inserm databases (Inserm account).
Découvrir ReviewHunter et télécharger la dernière version pour Windows.|Discover ReviewHunter and download the latest version for Windows.
Trouvez votre|Find your
groupe.|group.
Un salon ouvert à toute l’unité.|A room open to the whole unit.
Aucun salon ouvert pour le moment|No open rooms yet
Lancez le premier : une équipe, un projet, un journal club, la pause café…|Start the first one: a team, a project, a journal club, the coffee break…
Afficher les canaux|Show channels
Messages|Messages
messages|messages
discussion|discussion
Forum|Forum
forum|forum
Conversation privée|Private conversation
Groupe privé|Private group
Déposez vos fichiers|Drop your files
Ils seront joints à votre message.|They will be attached to your message.
Les informations officielles de l’unité, publiées par les gestionnaires.|Official unit information, posted by managers.
Les sujets restent au calme, loin du flot de la discussion.|Topics stay calm, away from the flow of the discussion.
Tout ce qui a été partagé dans ce salon.|Everything shared in this room.
Glissez des fichiers ici pour les ajouter.|Drag files here to add them.
Tout ce qui a été partagé dans ce salon. Glissez des fichiers ici pour les ajouter.|Everything shared in this room. Drag files here to add them.
Visible de vous deux seulement.|Visible only to the two of you.
Fichiers à envoyer|Files to send
Votre message…|Your message…
Répondre…|Reply…
Répondre au sujet…|Reply to topic…
Publier une annonce pour toute l’unité…|Post an announcement to the whole unit…
Émojis|Emojis
Entrée|Enter
pour envoyer ·|to send ·
Maj|Shift
pour aller à la ligne · glissez ou collez des fichiers|for a new line · drag or paste files
Seuls les gestionnaires publient ici. Pour répondre ou poser une question, passez par la discussion.|Only managers post here. To reply or ask a question, use the discussion.
Vous lisez ce salon en visite.|You are visiting this room.
Pas encore de sujet|No topics yet
Une question de méthode, un protocole à discuter, un article à lire ensemble ? Ouvrez le premier sujet.|A question about methods, a protocol to discuss, a paper to read together? Start the first topic.
Aucun fichier partagé|No shared files
Glissez des fichiers ici, ou joignez-les à un message. Ils restent privés : seuls les lecteurs du salon peuvent les ouvrir.|Drag files here, or attach them to a message. They stay private: only people who can read this room can open them.
responsable|admin
Actif à l’instant|Active now
Une question, une proposition, un article…|A question, a proposal, a paper…
Message|Message
Fichier joint|Attached file
western-blot|western-blot
De quoi on parle ici|What this is about
Les personnes choisies voient aussitôt le salon dans leur rail.|The people you choose see the room in their sidebar straight away.
Tous les membres de l’unité sont déjà dans ce salon.|All unit members are already in this room.
Le logo officiel s’affiche tant que ce salon porte le nom de l’équipe.|The official logo is shown while this room has the team’s name.
Récents|Recent
Supprimer ce sujet et toutes ses réponses ?|Delete this topic and all its replies?
Supprimer ce message ?|Delete this message?
Aucun message trouvé.|No messages found.
Pas encore d’annonce|No announcements yet
Les informations importantes pour toute l’unité apparaîtront ici.|Important information for the whole unit will appear here.
Écrivez le premier message.|Write the first message.
Aucun message pour le moment.|No messages yet.
Connexion interrompue : nouvelle tentative automatique.|Connection lost: retrying automatically.
L’action n’a pas abouti. Réessayez.|That did not work. Please try again.
Fichier trop volumineux.|File too large.
Les autres fichiers sont partagés : rechargez la page pour les voir.|The other files are shared: reload the page to see them.
Aujourd’hui|Today
Hier|Yesterday
Les salons arrivent : la mise à jour de l’intranet se termine. Revenez dans une minute.|Rooms are on their way: the intranet update is finishing. Come back in a minute.
Les salons arrivent : la mise à jour de l’intranet se termine.|Rooms are on their way: the intranet update is finishing.
Mise à jour en cours.|Update in progress.
Recherche réservée aux membres.|Search is for members only.
Rejoignez le salon pour recevoir ses notifications.|Join the room to receive its notifications.
Ce message n’existe plus.|This message no longer exists.
Rejoignez le salon pour écrire.|Join the room to post.
Cette discussion n’existe plus.|This discussion no longer exists.
Seuls les gestionnaires de l’intranet publient des annonces.|Only intranet managers post announcements.
Message trop long : 4 000 caractères au plus.|Message too long: 4,000 characters maximum.
Écrivez un message ou joignez un fichier.|Write a message or attach a file.
Une conversation privée n’a pas de forum.|A private conversation has no forum.
Titre trop long : 150 caractères au plus.|Title too long: 150 characters maximum.
Ce sujet n’existe plus.|This topic no longer exists.
Description trop longue : 200 caractères au plus.|Description too long: 200 characters maximum.
Une discussion porte déjà ce nom dans ce salon.|A discussion with this name already exists in this room.
Rejoignez le salon pour y ouvrir une discussion.|Join the room to start a discussion.
Une conversation privée n’a qu’un seul fil.|A private conversation has only one thread.
Mise à jour de l’intranet en cours : réessayez dans une minute.|The intranet is being updated: try again in a minute.
Donnez au salon un nom de 1 à 60 caractères.|Give the room a name of 1 to 60 characters.
Fiche du membre|Member profile
Consulter la fiche sur le site de l’unité|View the profile on the unit website
Salons en commun|Rooms in common
Vous ne partagez aucun salon avec ce membre.|You share no rooms with this member.
Aucun membre trouvé. Essayez avec une partie du nom.|No members found. Try part of the name.
Aucun document ne correspond à cette recherche. Essayez un autre mot-clé.|No documents match this search. Try another keyword.
Les documents partagés avec vous ou avec toute l’unité apparaîtront ici.|Documents shared with you or with the whole unit will appear here.
Administratif|Administration
Hygiène et sécurité|Health and safety
Ressources humaines|Human resources
Protocoles|Protocols
Comptes rendus|Minutes
Modèles et logos|Templates and logos
Consulter mes envois et leur état d’avancement.|See what I sent and its progress.
Traiter les demandes des membres.|Handle members’ requests.
Aucun formulaire disponible.|No forms available.
Mission, commande, informatique, documents administratifs.|Travel, orders, IT, administrative documents.
À remplir par la personne qui accueille, avant l’arrivée.|To be filled in by the host, before the arrival.
Appareil commun, salle, paillasse. En cas de danger, prévenez d’abord de vive voix.|Shared equipment, room, bench. If there is any danger, tell someone in person first.
Demander une mission|Request a work trip
Voyage professionnel et prise en charge.|Business travel and expenses.
Demander un achat|Request a purchase
Fournitures, matériel ou prestation.|Supplies, equipment or services.
Signaler un problème informatique|Report an IT problem
Ne communiquez jamais de mot de passe.|Never share a password.
Demander un badge ou un accès|Request a badge or access
Précisez les locaux concernés.|Say which rooms are concerned.
Signaler mon départ|Announce my departure
Cette demande concerne uniquement votre propre compte.|This request only concerns your own account.
Sujet|Subject
Mission|Work trip
Commande|Order
Informatique|IT
Document administratif|Administrative document
Autre|Other
Votre demande|Your request
Urgence|Urgency
Normale|Normal
Urgente|Urgent
Prénom et nom de la personne|First name and surname
Statut|Status
Stagiaire|Intern
Doctorant|PhD student
Post-doctorant|Postdoc
Personnel permanent ou contractuel|Permanent or contract staff
Visiteur|Visitor
Équipe 1|Team 1
Équipe 2|Team 2
Équipe 3|Team 3
Équipe 4|Team 4
Équipe 5|Team 5
Services communs|Shared services
Date d’arrivée|Arrival date
Date de départ prévue|Planned departure date
Besoins|Needs
Badge|Badge
Bureau|Office
Compte informatique|IT account
Accès au site de réservation|Access to the booking site
Compte intranet|Intranet account
Précisions|Details
Appareil ou salle|Equipment or room
Emplacement|Location
Que se passe-t-il ?|What is happening?
Encore utilisable ?|Still usable?
Oui|Yes
Non|No
Je ne sais pas|I don’t know
Objet de la mission|Purpose of the trip
Destination|Destination
Date de départ|Departure date
Date de retour|Return date
Transport et hébergement|Travel and accommodation
Financement envisagé|Planned funding
Achat et justification|Purchase and reason
Fournisseur ou référence|Supplier or reference
Quantité|Quantity
Montant estimé en euros|Estimated amount in euros
Matériel ou logiciel|Hardware or software
Localisation|Location
Que se passe-t-il ? Ne saisissez aucun mot de passe.|What is happening? Do not type any password.
Impact sur votre travail|Impact on your work
Accès souhaité|Access needed
Site et locaux|Site and rooms
Date de début|Start date
Fin de validité|End of validity
Motif de la demande|Reason for the request
Date prévue du départ|Planned departure date
Équipe ou service|Team or service
Éléments à transmettre et matériel à restituer|Items to hand over and equipment to return
Envoi|Submission
- Sélectionner -|- Select -
- Aucun -|- None -
Résultats|Results
Votre demande a été envoyée au secrétariat. Vous serez recontacté par courriel.|Your request has been sent to the secretariat. You will hear back by email.
Formulaires fermés à relire|Closed forms to review
Consulter la demande|View request
Liste de départ|Departure checklist
État|Status
Refusée|Declined
État de la demande enregistré.|Request status saved.
Mise à jour impossible. Vérifiez le courriel du demandeur et réessayez.|Update failed. Check the requester’s email and try again.
Aucune demande pour le moment.|No requests yet.
Compte concerné|Account concerned
J’ai vérifié le compte et la date. Bloquer maintenant ce compte et le retirer des salons.|I have checked the account and the date. Block this account now and remove it from the rooms.
Les sessions de ce compte seront fermées. Les messages et les documents seront conservés.|This account’s sessions will be closed. Messages and documents will be kept.
Compte bloqué.|Account blocked.
Compte réactivé depuis ce départ.|Account reactivated since this departure.
Retirer les accès au site de réservation GRR|Remove access to the GRR booking site
Mettre à jour la fiche du site public|Update the public website profile
Liste de départ enregistrée.|Departure checklist saved.
Calendrier interne|Internal calendar
Date|Date
Programme ou lieu|Programme or venue
Lien vers le programme (facultatif)|Link to the programme (optional)
Je confirme le retrait de cet événement|I confirm removing this event
Utilisez un lien HTTPS.|Use an HTTPS link.
Confirmez le retrait avant de continuer.|Confirm the removal before continuing.
Voir le programme|View programme
Calendrier mis à jour.|Calendar updated.
Le compteur hebdomadaire est indisponible.|The weekly counter is unavailable.
Non mesuré|Not measured
Les douze dernières semaines|The last twelve weeks
Semaine du|Week of
Membres actifs|Active members
Les douze derniers mois|The last twelve months
Mois|Month
Demandes reçues|Requests received
Seuls les messages conservés dans le salon de l’unité et les salons ouverts sont comptés. Les demandes correspondent aux envois conservés, hors brouillons.|Only messages kept in the unit room and in open rooms are counted. Requests are the stored submissions, drafts excluded.
Conservez ces codes de secours en lieu sûr. Chaque code ne sert qu’une fois et cette liste ne sera plus affichée.|Keep these recovery codes somewhere safe. Each code works once and this list will not be shown again.
Courriel professionnel|Work email
Application d’authentification|Authenticator app
Sans seconde étape|No second step
Méthode actuelle :|Current method:
. La seconde étape est facultative.|. The second step is optional.
Méthode souhaitée|Preferred method
Mot de passe actuel|Current password
Code de la méthode actuelle ou code de secours|Code from the current method or recovery code
Code reçu par courriel|Code received by email
Confirmez votre identité pour modifier ce réglage.|Confirm your identity to change this setting.
Ce code est nécessaire si vous choisissez le courriel.|This code is needed if you choose email.
Configurer une application|Set up an app
Dans votre application, ajoutez un compte avec une clé de configuration basée sur le temps. Saisissez cette clé dans les dix minutes.|In your app, add an account with a time-based setup key. Enter this key within ten minutes.
Code à six chiffres de la nouvelle application|Six-digit code from the new app
Laissez vide pour conserver l’application actuelle.|Leave empty to keep the current app.
Validez la nouvelle clé avec le code affiché.|Confirm the new key with the code shown.
Enregistrer oublie les appareils reconnus et remplace les anciens codes de secours. Les sessions ouvertes restent actives.|Saving forgets recognised devices and replaces the old recovery codes. Open sessions stay active.
Code envoyé. Il est valable dix minutes.|Code sent. It is valid for ten minutes.
Envoi indisponible. Réessayez dans dix minutes.|Sending is unavailable. Try again in ten minutes.
Vérifiez le code de la nouvelle application.|Check the code from the new app.
Code incorrect ou expiré.|Wrong or expired code.
Vos préférences de connexion ont été enregistrées.|Your sign-in preferences have been saved.
Vérifiez votre mot de passe. Après six tentatives, attendez dix minutes.|Check your password. After six attempts, wait ten minutes.
Recommencer la connexion|Start signing in again
La demande a expiré. Recommencez la connexion.|The request has expired. Sign in again.
Code de vérification|Verification code
Saisissez les six chiffres de votre application.|Enter the six digits from your app.
Saisissez les six chiffres envoyés à votre adresse professionnelle. Le code est valable dix minutes.|Enter the six digits sent to your work email. The code is valid for ten minutes.
Vous pouvez aussi utiliser un code de secours.|You can also use a recovery code.
Code incorrect ou expiré. Après six tentatives, attendez dix minutes.|Wrong or expired code. After six attempts, wait ten minutes.
Clé incorrecte.|Wrong key.
Envoi indisponible. Utilisez un code de secours ou recommencez dans dix minutes.|Sending is unavailable. Use a recovery code or try again in ten minutes.
Réinitialiser la seconde étape|Reset the second step
Revenir à la vérification par courriel pour ce membre ?|Switch this member back to email verification?
Vérifiez son identité et son adresse professionnelle. Ses codes de secours et ses appareils reconnus seront oubliés.|Check their identity and work email. Their recovery codes and recognised devices will be forgotten.
Votre mot de passe d’administration|Your administrator password
La seconde étape a été réinitialisée.|The second step has been reset.
Un membre actif a consulté au moins une page après connexion.|An active member viewed at least one page after signing in.
GESTION BIBLIOGRAPHIQUE|REFERENCE MANAGEMENT
Windows uniquement pour le moment|Windows only for now
Dernière version · ReviewHunter-Setup.exe|Latest version · ReviewHunter-Setup.exe
Rassemblez vos articles dans une bibliothèque sur votre ordinateur. Classez vos références par projet, annotez les PDF et insérez vos citations dans Word ou LaTeX.|Gather your papers in a library on your computer. Sort references by project, annotate PDFs and insert citations in Word or LaTeX.
Ouvrez|Open
dans vos téléchargements et suivez les instructions. Python est déjà inclus.|in your downloads and follow the instructions. Python is already included.
Lancez ReviewHunter depuis le menu Démarrer. Créez une collection au nom de votre projet pour y regrouper vos lectures.|Start ReviewHunter from the Start menu. Create a collection named after your project to group your reading.
Ajouter un article|Add a paper
Collez le DOI d’un article pour récupérer sa référence. Vous pouvez aussi importer les références citées dans un document Word ou PDF.|Paste a paper’s DOI to fetch its reference. You can also import the references cited in a Word or PDF document.
Si Windows ne reconnaît pas l’éditeur ou si votre établissement bloque l’installation, contactez votre service informatique.|If Windows does not recognise the publisher, or your institution blocks the installation, contact your IT department.
Consulter les notes de version sur GitHub|Read the release notes on GitHub
Créer Document|Create Document
Catégorie|Category
Fichiers|Files
Ajouter un nouveau fichier|Add a new file
Un nombre illimité de fichiers peuvent être transférés dans ce champ.|Unlimited number of files can be uploaded to this field.
Transférer|Upload
Message du journal de version|Revision log message
Décrire brièvement les modifications apportées.|Briefly describe the changes you have made.
Pas encore enregistré|Not saved yet
Qui peut consulter ce document ?|Who can see this document?
Filtrer les membres par nom|Filter members by name
Cochez les personnes qui pourront lire et télécharger le document. Sans destinataire, il reste réservé à son auteur et aux administrateurs.|Tick the people who will be able to read and download the document. With no recipient, only its author and the administrators can see it.
Les administrateurs du site conservent leur accès.|Site administrators keep their access.
Les administrateurs du site conservent leur accès. Le partage par équipe nécessite une correspondance unique dans l’annuaire.|Site administrators keep their access. Sharing with a team needs a single match in the directory.
Aperçu|Preview
Publié|Published
Informations de révision|Revision information
Créer une nouvelle révision|Create new revision
Dernière sauvegarde|Last saved
Auteur|Author
Retirer|Remove
Nom du fichier|File name
Opérations|Operations
Confirmer le mot de passe|Confirm password
Force du mot de passe :|Password strength:
Les mots de passe correspondent :|Passwords match:
oui|yes
non|no
Faible|Weak
Moyen|Fair
Bon|Good
Fort|Strong
Photo|Picture
Fuseau horaire|Time zone
Paramètres régionaux|Locale settings
Nom d’utilisateur|Username
Activer/désactiver l'affichage des onglets|Toggle tabs as a menu
Onglets principaux|Primary tabs
Voir|View
Membre depuis|Member for
Historique|History
Le contenu a été enregistré.|The content has been saved.
Message d’état|Status message
Message d’erreur|Error message
Message d’avertissement|Warning message
Messages d’erreur|Error messages
Messages d’état|Status messages
Ce champ est requis.|This field is required.
Accès refusé|Access denied
Vous n’êtes pas autorisé à accéder à cette page.|You are not authorized to access this page.
Page introuvable|Page not found
La page demandée n’a pas pu être trouvée.|The requested page could not be found.
Afficher le mot de passe|Show password
Masquer le mot de passe|Hide password
Menu principal|Main menu
Fil d’Ariane|Breadcrumb
Pagination|Pagination
Page suivante|Next page
Page précédente|Previous page
Première page|First page
Dernière page|Last page
Page actuelle|Current page
`.trim().split('\n').map(ligne => ligne.split('|')));

  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const DATE = new RegExp('^(?:(' + JOURS.join('|') + ') )?(\\d{1,2})(?:er)? (' + MOIS.join('|') + ')(?: (\\d{4}))?(?: à (\\d{1,2})(?::| h )(\\d{2}))?$', 'i');
  const UNITES = {o: 'B', Ko: 'KB', Mo: 'MB', Go: 'GB'};
  const pluriel = (n, un, plusieurs) => n + ' ' + (Number(n) === 1 ? un : plusieurs);
  const taille = texte => texte.replace(/(\d+(?:,\d+)?) (o|Ko|Mo|Go)\b/g, (_, n, u) => n.replace(',', '.') + ' ' + UNITES[u]);
  const guillemets = texte => '“' + texte + '”';
  const nom = texte => rendre(texte, '*') ?? texte;

  /** Une date écrite en toutes lettres, rendue par Intl dans la langue choisie. */
  function date(texte) {
    const m = texte.match(DATE);
    if (!m) return null;
    const annee = m[4] ? Number(m[4]) : new Date().getFullYear();
    const jour = new Date(annee, MOIS.indexOf(m[3].toLowerCase()), Number(m[2]), m[5] ? Number(m[5]) : 12, m[6] ? Number(m[6]) : 0);
    const options = {day: 'numeric', month: 'long'};
    if (m[1]) options.weekday = 'long';
    if (m[4]) options.year = 'numeric';
    const resultat = new Intl.DateTimeFormat('en-GB', options).format(jour);
    return m[5] ? resultat + ' at ' + String(m[5]).padStart(2, '0') + ':' + m[6] : resultat;
  }

  /** Libellés qui contiennent un nom, un nombre ou une date. ATTRIBUT : seulement dans un libellé accessible ou une bulle. */
  const ATTRIBUT = true;
  const motifs = [
    [/^Mon compte : (.+)$/, (_, n) => 'My account: ' + n],
    [/^Bonjour (.+)$/, (_, n) => 'Hello ' + n],
    [/^n° (\d+)$/, (_, n) => 'no. ' + n],
    [/^Obligatoire à compter du (\S+) pour vos responsabilités\.$/, (_, d) => 'Required from ' + d + ' because of your responsibilities.'],
    [/^Écrire en privé à (.+)$/, (_, n) => 'Send a private message to ' + n],
    [/^Envoyer un message à (.+)$/, (_, n) => 'Send a message to ' + n],
    [/^Conversation avec (.+)$/, (_, n) => 'Conversation with ' + nom(n), ATTRIBUT],
    [/^Groupe (.+)$/, (_, n) => 'Group ' + nom(n), ATTRIBUT],
    [/^(.+), activité non lue$/, (_, n) => nom(n) + ', unread activity'],
    [/^(\d+\+?) messages non lus$/, (_, n) => n + ' unread messages'],
    [/^Réagir (.+)$/u, (_, e) => 'React with ' + e, ATTRIBUT],
    [/^Retirer (.+)$/, (_, n) => 'Remove ' + n, ATTRIBUT],
    [/^(Toute l’unité|Ouvert|Privé|Conversation privée|Groupe privé) · (\d+) membres?$/, (_, a, n) => nom(a) + ' · ' + pluriel(n, 'member', 'members')],
    [/^(\d+) membres?$/, (_, n) => pluriel(n, 'member', 'members')],
    [/^(\d+) membres? pour « (.+) »$/, (_, n, q) => pluriel(n, 'member', 'members') + ' for ' + guillemets(q)],
    [/^(\d+) documents?$/, (_, n) => pluriel(n, 'document', 'documents')],
    [/^(\d+) documents? pour « (.+) »$/, (_, n, q) => pluriel(n, 'document', 'documents') + ' for ' + guillemets(q)],
    [/^(\d+) réponses?$/, (_, n) => pluriel(n, 'reply', 'replies')],
    [/^Voir les (\d+) membres$/, (_, n) => 'View all ' + n + ' members'],
    [/^Résultats pour « (.+) » ·$/, (_, q) => 'Results for ' + guillemets(q) + ' ·'],
    [/^Dans le forum de (.+)\.$/, (_, n) => 'In the ' + nom(n) + ' forum.'],
    [/^Un fil à part dans (.+) : un projet, une manip, un journal club…$/, (_, n) => 'A separate thread in ' + nom(n) + ': a project, an experiment, a journal club…'],
    [/^Modifier #(.+)$/, (_, n) => 'Edit #' + n],
    [/^Inviter dans (.+)$/, (_, n) => 'Invite to ' + nom(n)],
    [/^Ils seront partagés dans (.+)\.$/, (_, n) => 'They will be shared in ' + nom(n) + '.'],
    [/^Visible de vous (\d+) seulement\.$/, (_, n) => 'Visible only to the ' + n + ' of you.'],
    [/^Écrire dans #(.+) de (.+)…$/, (_, c, s) => 'Message #' + c + ' in ' + nom(s) + '…'],
    [/^Écrire à (.+)…$/, (_, n) => 'Message ' + n + '…'],
    [/^Quitter « (.+) » \?$/, (_, n) => 'Leave ' + guillemets(nom(n)) + '?'],
    [/^Vous êtes la dernière personne de « (.+) » : en le quittant, (la conversation|le salon), ses messages et ses fichiers seront supprimés\. Continuer \?$/,
      (_, n, quoi) => 'You are the last person in ' + guillemets(n) + '. If you leave, the ' + (quoi === 'le salon' ? 'room' : 'conversation') + ', its messages and its files will be deleted. Continue?'],
    [/^Effacer votre historique avec (.+) \? Les messages et les fichiers de cette conversation disparaîtront pour vous\. L’autre personne conservera son historique\. Cette action est définitive\.$/,
      (_, n) => 'Clear your history with ' + n + '? The messages and files of this conversation will disappear for you. The other person keeps their history. This cannot be undone.'],
    [/^Supprimer #(.+), ses messages et ses fichiers \?$/, (_, n) => 'Delete #' + n + ', its messages and its files?'],
    [/^Supprimer définitivement « (.+) », ses messages et ses fichiers \?$/, (_, n) => 'Permanently delete ' + guillemets(n) + ', its messages and its files?'],
    [/^Créer le groupe \((\d+) personnes\)$/, (_, n) => 'Create group (' + n + ' people)'],
    [/^Envoi (\d+) sur (\d+)…$/, (_, a, b) => 'Sending ' + a + ' of ' + b + '…'],
    [/^Envoi de (\d+) fichiers…$/, (_, n) => 'Sending ' + n + ' files…'],
    [/^(.+) : format non accepté\.$/, (_, n) => n + ': format not accepted.'],
    [/^Fichier trop volumineux : (.+) au plus\.$/, (_, n) => 'File too large: ' + taille(n) + ' maximum.'],
    [/^(.+) : fichier trop volumineux : (.+) au plus\.$/, (_, f, n) => f + ': file too large: ' + taille(n) + ' maximum.'],
    [/^Format non accepté\. Formats possibles : (.+)\.$/, (_, n) => 'Format not accepted. Accepted formats: ' + n + '.'],
    [/^Le fichier n’a pas pu être reçu \((.+) au plus\)\.$/, (_, n) => 'The file could not be received (' + taille(n) + ' maximum).'],
    [/^Donnez à la discussion un nom de 1 à (\d+) caractères\.$/, (_, n) => 'Give the discussion a name of 1 to ' + n + ' characters.'],
    [/^Ce salon compte déjà (\d+) discussions\.$/, (_, n) => 'This room already has ' + n + ' discussions.'],
    [/^(\d+) fichiers au plus par envoi\.$/, (_, n) => n + ' files maximum per upload.'],
    [/^(.+) · Mis à jour le (\d{2}\/\d{2}\/\d{4})$/, (_, a, d) => a + ' · Updated ' + d],
    [/^de (.+)$/, (_, n) => 'for ' + n],
    [/^(.+) · (\d{2}\/\d{2}\/\d{4}) · (Reçue|En cours|Traitée|Refusée) \(n° (\d+)\)$/, (_, t, d, e, n) => nom(t) + ' · ' + d + ' · ' + nom(e) + ' (no. ' + n + ')'],
    [/^(Reçue|En cours|Traitée|Refusée) · (\d{2}\/\d{2}\/\d{4})$/, (_, e, d) => nom(e) + ' · ' + d],
    [/^(.+) \(obligatoire\)$/, (_, n) => nom(n) + ' (required)'],
    [/^(.*\d{2}\/\d{2}\/\d{4}) à (\d{2}:\d{2})$/, (_, d, h) => d + ' at ' + h],
    [/^([\d,]+ (?:o|Ko|Mo|Go))( · .*)?$/, (_, t, reste) => taille(t) + (reste || '')],
    [/^Limité à (.+)\.$/, (_, n) => taille(n) + ' limit.'],
    [/^Types autorisés : (.+)\.$/, (_, n) => 'Allowed types: ' + n + '.'],
    [/^\. La seconde étape est obligatoire à compter du (\S+) pour vos responsabilités\.$/, (_, d) => '. The second step is required from ' + d + ' because of your responsibilities.'],
    [/^Un membre actif a consulté au moins une page après connexion\. Le comptage a commencé le (\S+)\. La semaine commence le lundi à minuit, heure de Paris\. La première semaine de mesure et les périodes en cours peuvent être incomplètes\.$/,
      (_, d) => 'An active member viewed at least one page after signing in. Counting started on ' + d + '. Weeks start on Monday at midnight, Paris time. The first week measured and the current periods may be incomplete.'],
    [/^Le comptage a commencé le (\S+)\. La semaine commence le lundi à minuit, heure de Paris\. La première semaine de mesure et les périodes en cours peuvent être incomplètes\.$/,
      (_, d) => 'Counting started on ' + d + '. Weeks start on Monday at midnight, Paris time. The first week measured and the current periods may be incomplete.'],
    [/^À partir du (\S+), un code sera demandé à la connexion\.$/, (_, d) => 'From ' + d + ', a code will be requested when you sign in.'],
    [/^Équipe (.+)$/, (_, n) => 'Team ' + n],
    [/^Demande n° (\d+)$/, (_, n) => 'Request no. ' + n],
  ];

  /** Traduction anglaise d'un libellé français, ou null s'il n'est pas connu. */
  function rendre(francais, attribut = 'texte') {
    const mot = francais.trim();
    if (!mot) return null;
    let anglais = lexique.get(mot);
    if (anglais === undefined) {
      anglais = date(mot);
      for (const [motif, remplacer, reserve] of motifs) {
        if (anglais !== null) break;
        if ((!reserve || attribut !== 'texte') && motif.test(mot)) anglais = mot.replace(motif, remplacer);
      }
    }
    if (anglais === null || anglais === undefined) return null;
    return francais.replace(mot, () => anglais);
  }
  const originaux = new WeakMap();
  // Ce que les membres écrivent ou nomment : messages, titres, descriptions, fichiers, actualités, guides.
  const contenu = [
    'script', 'style', 'textarea', 'svg', 'code', 'pre', '[contenteditable]', '[data-guide]', '[translate="no"]',
    '.salons-corps > p', '.salons-corps > h3', '.salons-corps > header > strong', '.salons-fichier', '.salons-image',
    '.salons-description', '.salons-nom-canal', '.salons-sujet-corps > strong', '.salons-sujet-corps > span',
    '.salons-fichier-carte > strong', '.salons-carte p[title]',
    '.doc-carte h3', '.doc-carte > p', '.doc-fichiers', '.tutoriels-equipe li',
    '.actu-edition h3', '.actu-edition p', '.actu-piste', '.ck-editor',
  ].join(', ');
  let anglais = false;
  try { anglais = localStorage.getItem(cle) === 'en'; } catch { /* Préférence locale facultative. */ }

  function convertir(noeud, attribut, valeur) {
    if (!valeur || !valeur.trim()) return;
    const memo = originaux.get(noeud) || {};
    const connu = memo[attribut];
    const initial = connu && (connu.en === valeur || connu.fr === valeur) ? connu.fr : valeur;
    if (!connu || connu.fr !== initial) {
      const en = rendre(initial, attribut);
      memo[attribut] = {fr: initial, en};
      originaux.set(noeud, memo);
    }
    const resultat = anglais ? (memo[attribut].en ?? initial) : initial;
    if (resultat === valeur) return;
    if (attribut === 'texte') noeud.data = resultat;
    else if (attribut === 'value') noeud.value = resultat;
    else noeud.setAttribute(attribut, resultat);
  }

  const ATTRIBUTS = ['title', 'aria-label', 'placeholder', 'alt', 'data-court'];

  // Les attributs d'une zone de saisie restent des libellés de l'interface.
  const contenuAttributs = '[contenteditable], [data-guide], [translate="no"], .salons-corps > p, .ck-editor';

  function traduireElement(element) {
    if (element.closest(contenuAttributs)) return;
    for (const nom of ATTRIBUTS) if (element.hasAttribute(nom)) convertir(element, nom, element.getAttribute(nom));
    if (element.matches('input[type="submit"], input[type="button"]')) convertir(element, 'value', element.value);
  }

  function traduireTexte(noeud) {
    const parent = noeud.parentElement;
    if (!parent || parent.closest(contenu)) return;
    convertir(noeud, 'texte', noeud.data);
  }

  function traduire(racine) {
    if (racine.nodeType === Node.TEXT_NODE) { traduireTexte(racine); return; }
    if (racine.nodeType !== Node.ELEMENT_NODE) return;
    traduireElement(racine);
    for (const element of racine.querySelectorAll('[title], [aria-label], [placeholder], [alt], [data-court], input[type="submit"], input[type="button"]')) traduireElement(element);
    const visite = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
    while (visite.nextNode()) traduireTexte(visite.currentNode);
  }

  let titreOriginal = '';
  function titre() {
    const actuel = document.title;
    const marque = actuel.startsWith('● ') ? '● ' : '';
    const sans = actuel.slice(marque.length);
    const traduit = parties => parties.split(' | ').map(p => rendre(p, '*') ?? p).join(' | ');
    if (!titreOriginal || (sans !== titreOriginal && sans !== traduit(titreOriginal))) titreOriginal = sans;
    const voulu = marque + (anglais ? traduit(titreOriginal) : titreOriginal);
    if (actuel !== voulu) document.title = voulu;
  }

  /** Interface publique : les scripts de l'intranet l'utilisent pour leurs dates et leurs confirmations. */
  window.UMRSLangue = {
    anglais: () => anglais,
    locale: () => (anglais ? 'en-GB' : 'fr-FR'),
    t: francais => (anglais ? rendre(String(francais), '*') ?? String(francais) : String(francais)),
  };

  function installer() {
    const theme = document.querySelector('.apparence-bouton');
    let bouton = null;
    if (theme) {
      const cadre = document.createElement('div');
      cadre.className = 'preferences-intranet';
      bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'langue-bouton';
      bouton.setAttribute('translate', 'no');
      theme.before(cadre);
      cadre.append(bouton, theme);
    }
    function appliquer() {
      document.documentElement.lang = anglais ? 'en' : 'fr';
      if (bouton) {
        bouton.textContent = anglais ? 'FR' : 'EN';
        bouton.lang = anglais ? 'fr' : 'en';
        bouton.setAttribute('aria-label', anglais ? 'FR, passer en français' : 'EN, switch to English');
      }
      for (const choix of document.querySelectorAll('[data-choix-langue]')) {
        choix.setAttribute('aria-pressed', String((choix.dataset.choixLangue === 'en') === anglais));
      }
      traduire(document.body);
      titre();
    }
    function choisir(voulu) {
      if (voulu === anglais) return;
      anglais = voulu;
      try { localStorage.setItem(cle, anglais ? 'en' : 'fr'); } catch { /* Page en cours. */ }
      appliquer();
      document.dispatchEvent(new CustomEvent('umrs:langue', {detail: {anglais}}));
    }
    bouton?.addEventListener('click', () => choisir(!anglais));
    // Mon compte : deux boutons explicites, Français et English.
    document.addEventListener('click', e => {
      const choix = e.target.closest?.('[data-choix-langue]');
      if (choix) choisir(choix.dataset.choixLangue === 'en');
    });
    // Drupal identifie le bouton par sa valeur française. Conserver cette valeur à la soumission.
    document.addEventListener('formdata', e => {
      for (const action of e.target.querySelectorAll('input[type="submit"][name]')) {
        const original = originaux.get(action)?.value;
        if (original && e.formData.get(action.name) === original.en) e.formData.set(action.name, original.fr);
      }
    }, true);
    appliquer();
    new MutationObserver(changements => {
      if (!anglais) return;
      for (const changement of changements) {
        if (changement.type === 'attributes') traduireElement(changement.target);
        else if (changement.type === 'characterData') traduireTexte(changement.target);
        else for (const ajout of changement.addedNodes) traduire(ajout);
      }
    }).observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTS});
    const balise = document.querySelector('title');
    if (balise) new MutationObserver(() => { if (anglais) titre(); }).observe(balise, {childList: true, characterData: true, subtree: true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer);
  else installer();
})();
