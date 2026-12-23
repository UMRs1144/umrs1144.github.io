<?php

/**
 * @file
 * Met en ligne la branche « ovh » sur https://umrs1144.fr/ (dossier voisin « site »), sans passer par le Git d'OVHcloud.
 *
 * Appelé par .github/workflows/ovh.yml avec ?version=… (commit attendu) après chaque publication, et chaque heure
 * par tache.php en secours. Aucun mot de passe n'est nécessaire : la page ne met en ligne que le dernier commit de la
 * branche « ovh » du dépôt officiel, quel que soit l'appelant, et ne fait rien s'il est déjà en ligne.
 * Réponses : a-jour, en-attente, en-cours, « echec : raison ». Historique dans intranet-prive/site-publication.log.
 */

const DEPOT = 'UMRs1144/umrs1144.github.io';
const BRANCHE = 'ovh';
const INDISPENSABLES = ['.htaccess', 'index.html', 'version-site.txt'];

$web = PHP_SAPI !== 'cli' && isset($_SERVER['REMOTE_ADDR']);
if ($web) {
  header_remove('X-Powered-By');
  header('Content-Type: text/plain; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Robots-Tag: noindex, nofollow');
}

// Les variables d'environnement ne servent qu'aux essais (tests/publier-site.py).
$site = getenv('PUBLICATION_SITE') ?: dirname(__DIR__) . '/site';
$prive = getenv('PUBLICATION_PRIVE') ?: dirname(__DIR__) . '/intranet-prive';
$github = getenv('PUBLICATION_GITHUB') ?: 'https://github.com';
$archives = getenv('PUBLICATION_ARCHIVES') ?: 'https://codeload.github.com';

/** Télécharge une adresse dans un fichier, ou renvoie son contenu. */
function telecharger(string $url, ?string $fichier = NULL): string {
  $sortie = $fichier === NULL ? NULL : fopen($fichier, 'wb');
  $c = curl_init($url);
  curl_setopt_array($c, [
    CURLOPT_FAILONERROR => TRUE,
    CURLOPT_CONNECTTIMEOUT => 15,
    CURLOPT_TIMEOUT => $sortie ? 120 : 20,
    CURLOPT_USERAGENT => 'intranet-umrs1144',
  ] + ($sortie ? [CURLOPT_FILE => $sortie] : [CURLOPT_RETURNTRANSFER => TRUE]));
  $reponse = curl_exec($c);
  $erreur = curl_error($c);
  if ($sortie) {
    fclose($sortie);
  }
  if ($reponse === FALSE) {
    throw new RuntimeException('GitHub ne répond pas (' . $erreur . ')');
  }
  return (string) $reponse;
}

/** Dernier commit de la branche, lu comme le ferait « git ls-remote » (sans limite d'appels de l'API). */
function dernierCommit(string $github): string {
  $refs = telecharger($github . '/' . DEPOT . '.git/info/refs?service=git-upload-pack');
  if (!preg_match('~^[0-9a-f]{4}([0-9a-f]{40}) refs/heads/' . BRANCHE . '$~m', $refs, $m)) {
    throw new RuntimeException('branche « ' . BRANCHE . ' » introuvable');
  }
  return $m[1];
}

/** Fichiers de l'archive : [chemin => [numéro, taille, crc]]. Tout chemin inattendu fait échouer la publication. */
function inventaire(ZipArchive $zip, string $commit): array {
  // GitHub inscrit le commit dans le commentaire de l'archive.
  if ($zip->getArchiveComment() !== $commit) {
    throw new RuntimeException('archive d’un autre commit');
  }
  $fichiers = [];
  for ($i = 0; $i < $zip->numFiles; $i++) {
    $s = $zip->statIndex($i);
    if ($s === FALSE) {
      throw new RuntimeException('archive illisible');
    }
    if (str_ends_with($s['name'], '/')) {
      continue;
    }
    // L'archive range tout dans un dossier « dépôt-commit ».
    $chemin = explode('/', $s['name'], 2)[1] ?? '';
    if ($chemin === '' || preg_match('~[\x00-\x1f\\\\]|(^|/)(\.{0,2}|\.git)(/|$)~', $chemin)) {
      throw new RuntimeException('chemin inattendu dans l’archive');
    }
    $fichiers[$chemin] = [$i, $s['size'], sprintf('%08x', $s['crc'])];
  }
  if (array_diff(INDISPENSABLES, array_keys($fichiers))) {
    throw new RuntimeException('archive incomplète');
  }
  return $fichiers;
}

/** Copie les fichiers nouveaux ou modifiés, retire ceux qui ont disparu. Renvoie [écrits, retirés]. */
function synchroniser(ZipArchive $zip, array $fichiers, array $avant, string $site): array {
  $a_ecrire = array_filter($fichiers, static fn($f, $chemin) => !is_file("$site/$chemin")
    || filesize("$site/$chemin") !== $f[1] || hash_file('crc32b', "$site/$chemin") !== $f[2], ARRAY_FILTER_USE_BOTH);
  // Images, styles et données avant les pages qui les utilisent ; version-site.txt en dernier, car il annonce la mise en ligne.
  $rang = static fn(string $chemin): int => $chemin === 'version-site.txt' ? 2 : (int) str_ends_with($chemin, '.html');
  uksort($a_ecrire, static fn($a, $b) => [$rang($a), $a] <=> [$rang($b), $b]);
  foreach ($a_ecrire as $chemin => [$numero, , $crc]) {
    $cible = "$site/$chemin";
    $dossier = dirname($cible);
    if (!is_dir($dossier) && !mkdir($dossier, 0755, TRUE) && !is_dir($dossier)) {
      throw new RuntimeException('dossier impossible à créer : ' . dirname($chemin));
    }
    // Fichier caché (jamais servi), contrôlé puis renommé : un visiteur ne voit jamais un fichier incomplet.
    $temp = $dossier . '/.publication-en-cours';
    $source = $zip->getStreamIndex($numero);
    if (!$source || file_put_contents($temp, $source) === FALSE || hash_file('crc32b', $temp) !== $crc) {
      @unlink($temp);
      throw new RuntimeException('copie incomplète : ' . $chemin);
    }
    chmod($temp, 0644);
    if (!rename($temp, $cible)) {
      @unlink($temp);
      throw new RuntimeException('écriture impossible : ' . $chemin);
    }
  }
  $retires = 0;
  foreach (array_diff($avant, array_keys($fichiers)) as $chemin) {
    if (is_file("$site/$chemin") && unlink("$site/$chemin")) {
      $retires++;
    }
  }
  return [count($a_ecrire), $retires];
}

/** Une publication complète, si nécessaire. */
function publier(string $site, string $prive, string $github, string $archives, string $attendu): string {
  $commit = dernierCommit($github);
  // GitHub peut mettre quelques secondes à annoncer le commit que le workflow vient d'envoyer.
  if ($attendu !== '' && $attendu !== $commit) {
    return 'en-attente';
  }
  $etat = is_file("$prive/site-publie.json") ? (json_decode((string) file_get_contents("$prive/site-publie.json"), TRUE) ?: []) : [];
  $empreinte = static fn(): string => is_file("$site/version-site.txt") ? hash_file('sha256', "$site/version-site.txt") : '';
  if (($etat['commit'] ?? '') === $commit && ($etat['empreinte'] ?? '') === $empreinte()) {
    return 'a-jour';
  }
  $archive = "$prive/site-publication.zip";
  $zip = new ZipArchive();
  try {
    telecharger($archives . '/' . DEPOT . '/zip/' . $commit, $archive);
    if ($zip->open($archive, ZipArchive::RDONLY) !== TRUE) {
      throw new RuntimeException('archive illisible');
    }
    $fichiers = inventaire($zip, $commit);
    $avant = $etat['fichiers'] ?? [];
    // Un site qui perdrait la moitié de ses fichiers d'un coup vient plus sûrement d'une erreur que d'un choix.
    if (count($fichiers) < count($avant) / 2) {
      throw new RuntimeException('plus de la moitié des fichiers a disparu, mise en ligne refusée');
    }
    [$ecrits, $retires] = synchroniser($zip, $fichiers, $avant, $site);
    $zip->close();
  }
  finally {
    @unlink($archive);
  }
  $etat = ['commit' => $commit, 'empreinte' => $empreinte(), 'fichiers' => array_map('strval', array_keys($fichiers))];
  if (file_put_contents("$prive/site-publie.json", json_encode($etat, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)) === FALSE) {
    throw new RuntimeException('état impossible à enregistrer');
  }
  journal($prive, "$commit en ligne : $ecrits fichiers écrits, $retires retirés");
  return 'a-jour';
}

/** Garde les 200 dernières lignes. */
function journal(string $prive, string $ligne): void {
  $fichier = "$prive/site-publication.log";
  $lignes = is_file($fichier) ? file($fichier, FILE_IGNORE_NEW_LINES) : [];
  $lignes[] = (new DateTimeImmutable('now', new DateTimeZone('Europe/Paris')))->format('d/m/Y H:i:s') . ' ' . $ligne;
  file_put_contents($fichier, implode("\n", array_slice($lignes, -200)) . "\n");
}

if (!is_dir($site) || !is_dir($prive)) {
  exit('echec : dossier du site ou dossier privé absent');
}
// Après un échec, la page attend une minute avant d'interroger de nouveau GitHub ; sinon, trois secondes.
$dernier = "$prive/site-dernier-essai.txt";
clearstatcache();
if ($web && is_file($dernier)) {
  $reponse = (string) file_get_contents($dernier);
  if (time() - filemtime($dernier) < ($reponse === '' ? 3 : 60)) {
    exit($reponse ?: 'en-attente');
  }
}
// Une seule publication à la fois. Un verrou de plus de 10 minutes vient d'une exécution interrompue.
$verrou = "$prive/site-publication.verrou";
if (is_dir($verrou) && time() - filemtime($verrou) > 600) {
  @rmdir($verrou);
}
if (!@mkdir($verrou)) {
  exit('en-cours');
}
register_shutdown_function(static fn() => @rmdir($verrou));
ignore_user_abort(TRUE);
set_time_limit(0);
try {
  file_put_contents($dernier, '');
  $attendu = $web && is_string($_GET['version'] ?? NULL) ? $_GET['version'] : '';
  echo publier($site, $prive, $github, $archives, $attendu);
}
catch (Throwable $e) {
  $reponse = 'echec : ' . ($e instanceof RuntimeException ? $e->getMessage() : 'erreur interne');
  file_put_contents($dernier, $reponse);
  journal($prive, 'echec : ' . $e->getMessage());
  echo $reponse;
}
