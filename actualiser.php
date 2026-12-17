<?php

/**
 * @file
 * Applique la nouvelle version dès son arrivée sur l'hébergement, sans attendre la tâche planifiée.
 *
 * Appelé par .github/workflows/intranet.yml avec ?version=… (contenu attendu de version.txt).
 * Aucun mot de passe n'est nécessaire : la page ne fait rien si la version est déjà appliquée, et n'essaie
 * qu'une fois chaque version. En cas d'échec, la tâche planifiée OVH reprend la main à l'heure suivante.
 * Réponses : a-jour, en-attente, en-cours, echec. Détails dans intranet-prive/actualisation.log.
 */

header_remove('X-Powered-By');
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

$prive = dirname(__DIR__) . '/intranet-prive';
$lire = static fn(string $fichier): string => is_file($fichier) ? trim((string) file_get_contents($fichier)) : '';
$version = $lire(__DIR__ . '/version.txt');

// version.txt est le dernier fichier écrit par Git : s'il est à jour, tout le reste l'est aussi.
if ($version === '' || ($_GET['version'] ?? '') !== $version) {
  exit('en-attente');
}
if ($lire("$prive/version-appliquee.txt") === $version) {
  exit('a-jour');
}
if (is_dir("$prive/actualisation.verrou")) {
  exit('en-cours');
}
if ($lire("$prive/version-essayee.txt") === $version) {
  exit('echec');
}
if (file_put_contents("$prive/version-essayee.txt", $version) === FALSE) {
  exit('echec');
}

ignore_user_abort(TRUE);
set_time_limit(0);
$php = PHP_BINDIR . '/php';
foreach ([PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION, '8.4'] as $numero) {
  if (@is_executable("/usr/local/php$numero/bin/php")) {
    $php = "/usr/local/php$numero/bin/php";
    break;
  }
}
putenv('HOME=' . dirname(__DIR__));
exec(escapeshellarg($php) . ' ' . escapeshellarg(__DIR__ . '/umrs1144/tache.php') . ' deploiement > ' . escapeshellarg("$prive/actualisation.log") . ' 2>&1');
if ($lire("$prive/version-appliquee.txt") === $version) {
  exit('a-jour');
}
clearstatcache();
echo is_dir("$prive/actualisation.verrou") ? 'en-cours' : 'echec';
