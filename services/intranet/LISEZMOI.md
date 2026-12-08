# Intranet de l'unité (https://intranet.umrs1144.fr/)

Drupal, réservé aux personnes connectées : documents internes et formulaires de demande.

- **Code** : ce dossier. `.github/workflows/intranet.yml` construit le site, l'essaie, puis l'enregistre sur la
  branche `intranet`, suivie par OVHcloud (dossier `intranet`). Les correctifs de sécurité sont repris chaque nuit.
- **Contenu, comptes et mots de passe** : uniquement sur l'hébergement (base de données, dossier `intranet-prive`).
- **Après une nouvelle version** : la tâche planifiée OVH `intranet/umrs1144/tache.php` met la base à jour.
- **Comptes** : *Personnes > Importer des membres (CSV)*. Rôle `gestionnaire` : gère les documents et lit les demandes.
- `umrs1144.install` ne sert qu'à la première installation : ensuite, tout se règle dans l'administration de Drupal.
