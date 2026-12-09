<?php

use Drupal\umrs1144\Controller\Annuaire;
use Drupal\umrs1144\Controller\Salons;
use Drupal\user\Entity\User;
use Symfony\Component\HttpFoundation\Request;

// Exécuté par Drush dans la base d'essai du workflow.
$destinataire = User::create(['name' => 'collègue annuaire', 'status' => 1]);
$destinataire->save();
$uid = (int) $destinataire->id();
\Drupal::service('account_switcher')->switchTo(User::load(1));
$annuaire = new Annuaire();
foreach ([1, $uid] as $profil) {
  $page = $annuaire->page(Request::create('/annuaire/' . $profil), $profil);
  $html = (string) \Drupal::service('renderer')->renderRoot($page);
  if (($profil === 1 && str_contains($html, 'data-ecrire-a=')) ||
      ($profil === $uid && !str_contains($html, 'data-ecrire-a="' . $uid . '"'))) {
    throw new RuntimeException('Destinataire incorrect sur la fiche.');
  }
}
$salons = new Salons();
$requete = Request::create('/discussion/action/conversation', 'POST', ['uids' => [$uid]]);
$ouvrir = fn() => json_decode($salons->action($requete, 'conversation')->getContent(), TRUE);
$premiere = $ouvrir();
if (empty($premiere['ok']) || empty($premiere['url']) || $ouvrir() !== $premiere) {
  throw new RuntimeException('La réouverture doit retrouver la même conversation privée.');
}

$id = (int) basename($premiere['url']);
$agir = function (string $action, array $donnees = []) use ($salons, $id) {
  $requete = Request::create('/discussion/action/' . $action, 'POST', ['salon' => $id] + $donnees);
  $requete->attributes->set('action', $action);
  if ($salons->action($requete, $action)->getStatusCode() !== 200) {
    throw new RuntimeException("Action de conversation échouée : $action");
  }
};
$messages = fn() => array_column(json_decode($salons->flux(Request::create('/', 'GET', ['salon' => $id]))->getContent(), TRUE)['messages'], 'texte');
$agir('envoyer', ['texte' => 'Avant effacement']);
$agir('fermer-conversation');
if (in_array($id, array_column(Salons::mesSalons(1), 'id'))) {
  throw new RuntimeException('Conversation toujours dans le rail après fermeture.');
}
$ouvrir();
if ($messages() !== ['Avant effacement']) {
  throw new RuntimeException('La fermeture doit conserver les messages.');
}
$agir('effacer-historique');
$ouvrir();
if ($messages() !== []) {
  throw new RuntimeException('Historique personnel encore visible après réouverture.');
}
\Drupal::service('account_switcher')->switchTo($destinataire);
if ($messages() !== ['Avant effacement']) {
  throw new RuntimeException('Historique du destinataire altéré.');
}
$agir('envoyer', ['texte' => 'Après effacement']);
\Drupal::service('account_switcher')->switchBack();
if ($messages() !== ['Après effacement']) {
  throw new RuntimeException('Le nouveau message doit rester visible après effacement.');
}
