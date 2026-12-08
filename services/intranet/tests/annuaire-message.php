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
