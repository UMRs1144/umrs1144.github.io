<?php

use Drupal\umrs1144\Form\Evenements;
use Drupal\umrs1144\Form\Demandes;
use Drupal\webform\Entity\WebformSubmission;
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

  controlePratique(\Drupal::config('system.mail')->get('interface.default') === 'test_mail_collector', 'Collecteur de test indispensable');
  $demande = WebformSubmission::create(['webform_id' => 'secretariat', 'uid' => $membre->id(), 'in_draft' => FALSE,
    'data' => ['sujet' => 'mission', 'message' => 'Essai', 'urgence' => 'normale']]);
  $demande->save();
  $sid = $demande->id();
  controlePratique(isset(Demandes::liste($membre)[$sid]) && !isset(Demandes::liste($autre)[$sid]), 'Isolation des demandes');
  controlePratique(!Demandes::liste($autre, TRUE) && isset(Demandes::liste($gestion, TRUE)[$sid]), 'Suivi réservé');
  $compter = fn() => count(\Drupal::state()->get('system.test_mail_collector', []));
  $avant = $compter();
  foreach (['recue', 'encours', 'encours', 'traitee'] as $etat) {
    controlePratique(Demandes::changer($sid, $etat, $gestion), 'État');
  }
  controlePratique($compter() === $avant + 2 && !Demandes::liste($membre, FALSE, TRUE), 'Un courriel par changement');
  foreach (Demandes::BROUILLONS as $nom) {
    $brouillon = \Drupal\webform\Entity\Webform::load($nom);
    controlePratique($brouillon && !$brouillon->isOpen() && $brouillon->getSetting('purge_days') == 365, 'Brouillon fermé ' . $nom);
  }
}
finally {
  $transaction->rollBack();
  unset($transaction);
}
