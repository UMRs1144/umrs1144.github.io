<?php

use Drupal\umrs1144\Form\Evenements;
use Drupal\user\Entity\User;

function controlePratique(bool $test, string $nom): void {
  if (!$test) {
    throw new RuntimeException($nom);
  }
}

$db = \Drupal::database();
$transaction = $db->startTransaction();
try {
  $personne = static function (array $roles = []) {
    $id = 'essai-' . bin2hex(random_bytes(6));
    $u = User::create(['name' => $id, 'mail' => $id . '@example.org', 'status' => 1, 'roles' => $roles]);
    $u->save();
    return $u;
  };
  $membre = $personne();
  $gestion = $personne(['gestionnaire']);
  $autre = $personne();
  controlePratique(!Evenements::acces($membre)->isAllowed() && Evenements::acces($gestion)->isAllowed(), 'Édition des événements');
  $id = $db->insert('umrs1144_evenement')->fields(['titre' => 'Essai', 'texte' => 'Test', 'date' => '2030-01-01'])->execute();
  controlePratique(Evenements::liste()[$id]['titre'] === 'Essai', 'Affichage interne');
}
finally {
  $transaction->rollBack();
  unset($transaction);
}
