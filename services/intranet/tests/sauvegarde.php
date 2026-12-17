<?php

require 'umrs1144/sauvegarde.php';

umask(0077);
$prive = dirname(getcwd()) . '/intranet-prive';
$jour = new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'));
if (!is_dir("$prive/fichiers")) {
  mkdir("$prive/fichiers", 0700, TRUE);
}
file_put_contents("$prive/fichiers/temoin.txt", 'Fichier témoin');
$dossier = "$prive/sauvegardes";
if (!is_dir($dossier)) {
  mkdir($dossier, 0700);
}
for ($i = 1; $i <= 12; $i++) {
  touch("$dossier/jour-" . $jour->modify("-$i days")->format('Y-m-d') . '.zip');
  touch("$dossier/semaine-" . $jour->modify("-$i weeks")->format('o-\SW') . '.zip');
}
sauvegarder(getcwd(), $jour);
sauvegarder(getcwd(), $jour);
if (count(glob("$dossier/jour-*.zip")) !== 7 || count(glob("$dossier/semaine-*.zip")) !== 4) {
  throw new RuntimeException('Rotation ou répétition incorrecte.');
}
$zip = new ZipArchive();
if ($zip->open("$dossier/jour-" . $jour->format('Y-m-d') . '.zip') !== TRUE ||
    !$zip->extractTo("$prive/restauration", ['base.sql', 'fichiers/temoin.txt']) ||
    file_get_contents("$prive/restauration/fichiers/temoin.txt") !== 'Fichier témoin') {
  throw new RuntimeException('Restauration impossible.');
}
