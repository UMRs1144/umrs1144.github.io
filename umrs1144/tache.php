<?php

/**
 * @file
 * Termine les mises à jour de la base après une nouvelle version, vide le cache, puis lance l'entretien.
 *
 * Lancé par la tâche planifiée OVH (chaque heure) et, avec l'argument « deploiement » (sans l'entretien),
 * par actualiser.php juste après chaque déploiement.
 */

if (PHP_SAPI !== 'cli' && isset($_SERVER['REMOTE_ADDR'])) {
  http_response_code(404);
  exit;
}
$racine = dirname(__DIR__);
chdir($racine);
if (!is_file('sites/default/settings.php')) {
  exit("Intranet pas encore installé.\n");
}
// Les sous-commandes de Drush utilisent « /usr/bin/env php », y compris dans le cron OVH.
$chemin = getenv('PATH') ?: '/usr/bin:/bin';
putenv('PATH=' . dirname(PHP_BINARY) . PATH_SEPARATOR . $chemin);

// Site public : rattrape une publication que le workflow n'aurait pas mise en ligne. Un échec ne bloque pas l'entretien.
if (($argv[1] ?? '') === '') {
  echo "== site public\n";
  passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg("$racine/publier-site.php") . ' 2>&1');
  echo "\n";
}

// Une seule exécution à la fois. Un verrou de plus de 15 minutes vient d'une exécution interrompue.
$prive = dirname($racine) . '/intranet-prive';
$verrou = "$prive/actualisation.verrou";
if (is_dir($verrou) && time() - filemtime($verrou) > 900) {
  @rmdir($verrou);
}
if (!@mkdir($verrou)) {
  exit("Une actualisation est déjà en cours.\n");
}
register_shutdown_function(static fn() => @rmdir($verrou));

$version = is_file('version.txt') ? trim(file_get_contents('version.txt')) : '';
$commandes = ['updatedb -y', 'cache:rebuild'];
if (($argv[1] ?? '') !== 'deploiement') {
  array_push($commandes, 'locale:update', 'cron');
}
foreach ($commandes as $commande) {
  echo "== $commande\n";
  passthru(escapeshellarg(PHP_BINARY) . ' vendor/bin/drush.php --root=' . escapeshellarg($racine) . ' --uri=https://intranet.umrs1144.fr ' . $commande . ' 2>&1', $code);
  if ($code && in_array($commande, ['updatedb -y', 'cache:rebuild'], TRUE)) {
    exit($code);
  }
  if ($commande === 'cache:rebuild' && $version !== '') {
    file_put_contents("$prive/version-appliquee.txt", $version);
  }
}

// L’heure locale est explicite, y compris au changement d’heure. Réessai jusqu’à 6 h.
$maintenant = new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'));
if (($argv[1] ?? '') !== 'deploiement' && ((int) $maintenant->format('G') < 6 || ($argv[1] ?? '') === 'sauvegarde')) {
  umask(0077);
  require_once __DIR__ . '/sauvegarde.php';
  try {
    sauvegarder($racine, $maintenant);
    file_put_contents("$prive/sauvegarde.log", $maintenant->format(DATE_ATOM) . " Succès\n");
  }
  catch (Throwable $erreur) {
    file_put_contents("$prive/sauvegarde.log", $maintenant->format(DATE_ATOM) . ' ' . $erreur->getMessage() . "\n");
    fwrite(STDERR, "Échec de la sauvegarde. Consultez le journal privé.\n");
    exit(1);
  }
}
