<?php

// Uniquement depuis le terminal privé de l’hébergement, en dernier recours.
use Drupal\umrs1144\DoubleEtape;
use Drupal\user\Entity\User;

if (PHP_SAPI !== 'cli' || !defined('STDIN') || !stream_isatty(STDIN)) {
  throw new RuntimeException('Terminal privé requis.');
}
$admins = [];
foreach (User::loadMultiple(\Drupal::entityQuery('user')->accessCheck(FALSE)->condition('status', 1)->execute()) as $compte) {
  if (($compte->hasRole('administrator') || (int) $compte->id() === 1) && $compte->hasPermission('administer users')) {
    $admins[] = $compte;
  }
}
if (count($admins) !== 1) {
  throw new RuntimeException('Adressez-vous à un autre administrateur.');
}
echo 'Code de secours à usage unique du dernier administrateur : ' . DoubleEtape::secours($admins[0], 1)[0] . PHP_EOL;
