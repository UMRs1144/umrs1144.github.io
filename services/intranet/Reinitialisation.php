<?php

namespace Drupal\umrs1144\Controller;

use Drupal\umrs1144\DoubleEtape;
use Drupal\user\Controller\UserController;
use Drupal\user\Entity\User;
use Symfony\Component\HttpFoundation\Request;

/** Conserve la validation et la consommation du lien à usage unique de Drupal. */
final class Reinitialisation extends UserController {

  public function resetPassLogin($uid, $timestamp, $hash, Request $request) {
    $u = User::load($uid);
    if ($erreur = $this->determineErrorRedirect($u, $timestamp, $hash)) {
      return $erreur;
    }
    if ($request->attributes->get('umrs1144.verifie') !== $u->id() && DoubleEtape::necessaire($u, $request)) {
      DoubleEtape::commencer($u, $request, ['timestamp' => $timestamp, 'hash' => $hash]);
      return $this->redirect('umrs1144.verifier');
    }
    return parent::resetPassLogin($uid, $timestamp, $hash, $request);
  }

}
