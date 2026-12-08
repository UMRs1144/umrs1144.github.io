# Intranet de l'unité (https://intranet.umrs1144.fr/)

Drupal, réservé aux personnes connectées : salon de discussion commun, documents partagés et formulaires de demande.

- **Code** : ce dossier. `.github/workflows/intranet.yml` construit le site, l'essaie, puis l'enregistre sur la
  branche `intranet`, suivie par OVHcloud (dossier `intranet`). Les correctifs de sécurité sont repris chaque nuit.
- **Contenu, comptes et mots de passe** : uniquement sur l'hébergement (base de données, dossier `intranet-prive`).
- **Après une nouvelle version** : le workflow appelle `actualiser.php`, qui met la base à jour et vide le cache dès
  l'arrivée du code. La tâche planifiée OVH `intranet/umrs1144/tache.php` (chaque heure) sert de secours et d'entretien.
- **Comptes** : *Personnes > Importer des membres (CSV)*. Rôle `gestionnaire` : gère les documents et lit les demandes.
- Les membres peuvent déposer un fichier et modifier leurs propres documents. Les fichiers restent dans le stockage privé Drupal.
- Le salon affiche les 60 derniers messages et s’actualise toutes les cinq secondes lorsqu’il est ouvert.
- Une connexion dure 30 jours sur l’appareil. La déconnexion invalide immédiatement la session.
- La mise à jour `umrs1144_update_11001` crée la table du salon et applique les droits de partage aux installations existantes.
