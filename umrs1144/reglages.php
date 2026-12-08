
// ---------------------------------------------------------------- UMR-S 1144
// Ajouté par services/intranet/reglages.php. L'installation copie ce fichier dans settings.php,
// puis y écrit l'accès à la base de données (settings.php n'est jamais dans le dépôt).
// Les documents sont rangés hors du dossier public : il faut être connecté pour les ouvrir.
$settings['file_private_path'] = dirname($app_root) . '/intranet-prive/fichiers';
$settings['config_sync_directory'] = dirname($app_root) . '/intranet-prive/configuration';
$settings['trusted_host_patterns'] = ['^intranet\.umrs1144\.fr$', '^127\.0\.0\.1$'];
// Permet aux mises à jour Git de remplacer les fichiers de sites/default.
$settings['skip_permissions_hardening'] = TRUE;
$config['system.logging']['error_level'] = 'hide';
