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
  $salons = new Salons();
  $basculer = \Drupal::service('account_switcher');
  $basculer->switchTo($gestion);
  $lire = fn(array $params) => $salons->flux(Request::create('/', 'GET', ['salon' => $id] + $params));
  verifierUsages($lire(['q' => 'confidentiel'])->getStatusCode() === 404 && $lire(['avant' => 999])->getStatusCode() === 404, 'Salon privé fermé au gestionnaire');
  $basculer->switchBack();
  $basculer->switchTo($membre);
  $ajouts = $db->insert('umrs1144_message')->fields(['salon', 'created', 'uid', 'body']);
  for ($i = 1; $i <= 85; $i++) {
    $ajouts->values([$id, time(), $membre->id(), 'Message ' . $i]);
  }
  $ajouts->execute();
  $fil = fn(array $p) => json_decode($lire($p)->getContent(), TRUE)['messages'];
  $recents = $fil([]);
  verifierUsages(count($recents) === 80 && count($fil(['avant' => $recents[0]['id']])) === 6 && count($fil(['q' => 'confidentiel'])) === 1, 'Pagination et recherche');
  $db->update('umrs1144_salon')->fields(['conversation' => 'p:10-11'])->condition('id', $id)->execute();
  $db->update('umrs1144_membre')->fields(['efface_jusque' => $recents[0]['id']])->condition('uid', $membre->id())->condition('salon', $id)->execute();
  verifierUsages(!$fil(['q' => 'confidentiel']) && !$fil(['avant' => $recents[0]['id']]), 'Historique effacé invisible');
  verifierUsages(\Drupal::config('system.mail')->get('interface.default') === 'test_mail_collector', 'Collecteur indispensable');
  $avant = count(\Drupal::state()->get('system.test_mail_collector', []));
  $texte = '@' . $autre->getDisplayName() . ' @' . $gestion->getDisplayName() . ' @' . $autre->getDisplayName();
  $salons->action(Request::create('/', 'POST', ['salon' => $id, 'texte' => $texte]), 'envoyer');
  $mails = \Drupal::state()->get('system.test_mail_collector', []);
  verifierUsages(count($mails) === $avant + 1 && end($mails)['to'] === $autre->getEmail(), 'Mention limitée aux participants');
  $basculer->switchBack();
  $basculer->switchTo($gestion);
  $titre = 'Diffusion-' . bin2hex(random_bytes(5));
  foreach (['choix', 'unite'] as $diffusion) {
    $doc = \Drupal\node\Entity\Node::create(['type' => 'document', 'title' => $titre . $diffusion, 'uid' => $membre->id(),
      'field_diffusion' => $diffusion, 'field_destinataires' => [$autre->id()], 'status' => 1]);
    $doc->save();
  }
  $docs = (new Accueil())->documents(Request::create('/documents', 'GET', ['tri' => 'date', 'q' => $titre]));
  verifierUsages($docs['#nombre'] === 1 && $docs['#groupes']['Dernières mises à jour'][0]['auteur'] === $membre->getDisplayName(), 'Tri et auteur des seuls documents accessibles');
  $basculer->switchBack();
}
finally {
  $tx->rollBack();
  unset($tx);
}
