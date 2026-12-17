<?php

/** Exécution locale uniquement. Le répertoire des archives est frère de fichiers, jamais son descendant. */
if (PHP_SAPI !== 'cli') {
  http_response_code(404);
  exit;
}

function conserverArchives(string $dossier, string $prefixe, int $nombre): void {
  $archives = array_filter(glob("$dossier/$prefixe-*.zip") ?: [],
    static fn($f) => preg_match('/^' . $prefixe . '-\d{4}-(?:\d{2}-\d{2}|S\d{2})\.zip$/D', basename($f)) && !is_link($f));
  rsort($archives, SORT_STRING);
  foreach (array_slice($archives, $nombre) as $archive) {
    if (!unlink($archive)) {
      throw new RuntimeException('Rotation impossible.');
    }
  }
}

function sauvegarder(string $racine, DateTimeImmutable $date): void {
  $prive = dirname($racine) . '/intranet-prive';
  $dossier = "$prive/sauvegardes";
  $fichiers = "$prive/fichiers";
  if ((!is_dir($dossier) && !mkdir($dossier, 0700)) || !is_dir($fichiers)
      || realpath($dossier) !== $dossier || realpath($fichiers) !== $fichiers) {
    throw new RuntimeException('Dossiers privés indisponibles.');
  }
  $jour = "$dossier/jour-" . $date->format('Y-m-d') . '.zip';
  $semaine = "$dossier/semaine-" . $date->format('o-\SW') . '.zip';
  $verrou = fopen("$dossier/execution.lock", 'c');
  if (!$verrou || !flock($verrou, LOCK_EX | LOCK_NB)) {
    throw new RuntimeException('Sauvegarde déjà en cours.');
  }
  $sql = "$dossier/creation.sql";
  $temp = "$dossier/creation.part";
  try {
    foreach ([$temp, $sql] as $reste) {
      if (is_file($reste)) {
        unlink($reste);
      }
    }
    if (!is_file($jour)) {
      $commande = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg("$racine/vendor/bin/drush.php")
        . ' --root=' . escapeshellarg($racine) . ' --uri=https://intranet.umrs1144.fr sql:dump'
        . ' --extra-dump=' . escapeshellarg('--quick --hex-blob --no-tablespaces --skip-lock-tables')
        . ' --result-file=' . escapeshellarg($sql);
      exec($commande . ' 2>&1', $sortie, $code);
      if ($code || !is_file($sql) || !filesize($sql)) {
        throw new RuntimeException('Export SQL impossible. Vérifier la disponibilité de mysqldump ou mariadb-dump.');
      }
      $zip = new ZipArchive();
      if ($zip->open($temp, ZipArchive::CREATE | ZipArchive::EXCL) !== TRUE
          || !$zip->addFile($sql, 'base.sql') || !$zip->addEmptyDir('fichiers')) {
        throw new RuntimeException('Création de l’archive impossible.');
      }
      $liste = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($fichiers, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::SELF_FIRST);
      foreach ($liste as $entree) {
        $chemin = $entree->getPathname();
        $nom = substr($chemin, strlen($prive) + 1);
        if ($entree->isLink() || !$entree->isReadable() ||
          !($entree->isDir() ? $zip->addEmptyDir($nom) : $entree->isFile() && $zip->addFile($chemin, $nom))) {
          throw new RuntimeException('Fichier privé inaccessible ou lien symbolique.');
        }
      }
      if (!$zip->close() || $zip->open($temp, ZipArchive::CHECKCONS) !== TRUE ||
          $zip->statName('base.sql')['size'] !== filesize($sql) || !$zip->close() || !rename($temp, $jour)) {
        throw new RuntimeException('Archive incomplète.');
      }
    }
    if (!is_file($semaine)) {
      if (!copy($jour, $temp) || !hash_equals(hash_file('sha256', $jour), hash_file('sha256', $temp)) || !rename($temp, $semaine)) {
        throw new RuntimeException('Copie hebdomadaire incomplète.');
      }
    }
    conserverArchives($dossier, 'jour', 7);
    conserverArchives($dossier, 'semaine', 4);
  }
  finally {
    foreach ([$temp, $sql] as $reste) {
      if (is_file($reste)) {
        unlink($reste);
      }
    }
    fclose($verrou);
  }
}
