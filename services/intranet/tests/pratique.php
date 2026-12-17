<?php

use Drupal\umrs1144\Form\Evenements;
use Drupal\umrs1144\Form\Demandes;
use Drupal\umrs1144\Form\Depart;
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

  controlePratique(\Drupal::config('system.mail')->get('interface.webform') === 'test_mail_collector' && \Drupal::config('system.mail')->get('interface.default') === 'test_mail_collector', 'Collecteur de test indispensable');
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
  $admin = User::load(1);
  $depart = WebformSubmission::create(['webform_id' => 'depart', 'uid' => $autre->id(), 'in_draft' => FALSE,
    'data' => ['debut' => '2030-01-01']]);
  $depart->save();
  $num = $depart->id();
  controlePratique(!Depart::acces($gestion, $num)->isAllowed() && !Depart::acces($membre, $num)->isAllowed()
    && !Depart::acces($admin, $sid)->isAllowed() && Depart::acces($admin, $num)->isAllowed(), 'Liste réservée aux administrateurs');
  \Drupal\umrs1144\Controller\Salons::mesSalons($autre->id());
  $message = $db->insert('umrs1144_message')->fields(['uid' => $autre->id(), 'body' => 'Témoin', 'created' => time()])->execute();
  Depart::appliquer($admin, $num, $autre->id(), TRUE, FALSE, FALSE);
  Depart::appliquer($admin, $num, $autre->id(), FALSE, TRUE, TRUE);
  controlePratique(User::load($autre->id())->isBlocked() && User::load($membre->id())->isActive()
    && !$db->select('umrs1144_membre', 'm')->condition('uid', $autre->id())->countQuery()->execute()->fetchField()
    && $db->select('umrs1144_message', 'm')->condition('id', $message)->countQuery()->execute()->fetchField(), 'Départ sans perte de message');

  $equipe = $personne();
  $simule = [];
  foreach ([[$membre, 1], [$equipe, 1], [$gestion, 2]] as [$u, $num]) {
    $cle = str_replace('-', ' ', $u->getAccountName());
    $simule[$cle][] = ['equipe' => 'Équipe ' . $num];
  }
  \Drupal::cache()->set('umrs1144:annuaire_public', $simule, time() + 30);
  drupal_static_reset('umrs1144.equipes');
  $doc = \Drupal\node\Entity\Node::create(['type' => 'document', 'title' => 'Interne', 'uid' => $membre->id(),
    'status' => 1, 'field_diffusion' => 'equipe', 'field_destinataires' => [$gestion->id()]]);
  $doc->save();
  controlePratique(umrs1144_equipe_document($doc) === 1 && $doc->field_destinataires->isEmpty(), 'Équipe de destination');
  foreach ([[$membre, TRUE], [$gestion, FALSE], [$equipe, TRUE]] as [$u, $visible]) {
    controlePratique(umrs1144_node_access($doc, 'view', $u)->isForbidden() !== $visible, 'Accès direct équipe');
    $droits = umrs1144_node_grants($u, 'view');
    $accord = array_filter(umrs1144_node_access_records($doc), fn($regle) => in_array($regle['gid'], $droits[$regle['realm']] ?? [], TRUE));
    controlePratique((bool) $accord === $visible, 'Liste et recherche équipe');
  }
  $simule[str_replace('-', ' ', $equipe->getAccountName())][] = ['equipe' => 'Équipe 2'];
  \Drupal::cache()->set('umrs1144:annuaire_public', $simule, time() + 30);
  drupal_static_reset('umrs1144.equipes');
  controlePratique(umrs1144_node_access($doc, 'view', $equipe)->isForbidden(), 'Homonymie');
}
finally {
  $transaction->rollBack();
  unset($transaction);
}
