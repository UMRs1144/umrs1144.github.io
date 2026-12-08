<?php

/**
 * @file
 * Tâche planifiée OVH : termine les mises à jour de la base après une nouvelle version, puis lance l'entretien.
 */

if (PHP_SAPI !== 'cli' && isset($_SERVER['REMOTE_ADDR'])) {
  http_response_code(404);
  exit;
}
chdir(dirname(__DIR__));
if (!is_file('sites/default/settings.php')) {
  exit("Intranet pas encore installé.\n");
}
// Les sous-commandes de Drush utilisent « /usr/bin/env php », y compris dans le cron OVH.
$chemin = getenv('PATH') ?: '/usr/bin:/bin';
putenv('PATH=' . dirname(PHP_BINARY) . PATH_SEPARATOR . $chemin);

foreach (['updatedb -y', 'cache:rebuild', 'locale:update', 'cron'] as $commande) {
  echo "== $commande\n";
  passthru(escapeshellarg(PHP_BINARY) . ' vendor/bin/drush.php --root=' . escapeshellarg(getcwd()) . ' --uri=https://intranet.umrs1144.fr ' . $commande . ' 2>&1', $code);
  if ($code && $commande === 'updatedb -y') {
    exit($code);
  }
}
