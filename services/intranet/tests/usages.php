<?php

use Drupal\user\Entity\User;
use Drupal\umrs1144\Controller\Accueil;
use Drupal\umrs1144\Controller\Salons;
use Symfony\Component\HttpFoundation\Request;

function verifierUsages(bool $ok, string $nom) {
  if (!$ok) {
    throw new RuntimeException($nom);
  }
}

$db = \Drupal::database();
$tx = $db->startTransaction();
try {
  $creer = static function ($roles = []) {
    $nom = 'usages-' . bin2hex(random_bytes(5));
    $u = User::create(['name' => $nom, 'status' => 1, 'mail' => $nom . '@example.org', 'roles' => $roles]);
    $u->save();
    return $u;
  };
  $membre = $creer();
  $gestion = $creer(['gestionnaire']);
  $autre = $creer();
  $id = $db->insert('umrs1144_salon')->fields(['nom' => 'Essai', 'acces' => 'prive'])->execute();
  foreach ([$membre, $autre] as $u) {
    $db->insert('umrs1144_membre')->fields(['uid' => $u->id(), 'salon' => $id, 'role' => 'membre', 'rejoint' => time()])->execute();
  }
  $db->insert('umrs1144_message')->fields(['salon' => $id, 'uid' => $membre->id(), 'created' => time(), 'body' => 'Témoin confidentiel'])->execute();
  verifierUsages(!Accueil::chercherSalons('confidentiel', $gestion) && count(Accueil::chercherSalons('confidentiel', $membre)) === 1, 'Recherche limitée aux adhésions');
  $db->update('umrs1144_salon')->fields(['conversation' => 'p:10-11'])->condition('id', $id)->execute();
  verifierUsages(!Accueil::chercherSalons('confidentiel', $membre), 'Conversation exclue de l’accueil');
  $db->update('umrs1144_salon')->fields(['conversation' => NULL])->condition('id', $id)->execute();
}
finally {
  $tx->rollBack();
  unset($tx);
}
