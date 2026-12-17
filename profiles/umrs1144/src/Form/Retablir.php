<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Form\ConfirmFormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\DoubleEtape;
use Drupal\user\UserInterface;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

final class Retablir extends ConfirmFormBase {

  public static function acces(AccountInterface $account, UserInterface $user): AccessResult {
    return AccessResult::allowedIf($account->isAuthenticated() && $account->hasPermission('administer users')
      && (in_array('administrator', $account->getRoles(), TRUE) || (int) $account->id() === 1)
      && $account->id() != $user->id() && $user->isActive())->setCacheMaxAge(0);
  }

  public function getFormId() {
    return 'umrs1144_retablir';
  }

  public function getQuestion() {
    return 'Revenir à la vérification par courriel pour ce membre ?';
  }

  public function getDescription() {
    return 'Vérifiez son identité et son adresse professionnelle. Ses codes de secours et ses appareils reconnus seront oubliés.';
  }

  public function getCancelUrl() {
    return Url::fromRoute('entity.user.collection');
  }

  public function buildForm(array $form, FormStateInterface $form_state, ?UserInterface $user = NULL) {
    $form['membre'] = ['#plain_text' => $user->getDisplayName()];
    $form['mot'] = ['#type' => 'password', '#title' => 'Votre mot de passe d’administration', '#required' => TRUE];
    return parent::buildForm($form, $form_state);
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    $admin = \Drupal\user\Entity\User::load($this->currentUser()->id());
    if (!DoubleEtape::tentative('reglage', $admin) || !\Drupal::service('user.auth')->authenticateAccount($admin, (string) $form_state->getValue('mot'))) {
      $form_state->setErrorByName('mot', 'Vérifiez votre mot de passe. Après six tentatives, attendez dix minutes.');
    }
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $u = $this->getRouteMatch()->getParameter('user');
    if (!self::acces($this->currentUser(), $u)->isAllowed() || !$u->getEmail()) {
      throw new AccessDeniedHttpException();
    }
    DoubleEtape::changer($u, DoubleEtape::methode($u) ? 'courriel' : NULL);
    $this->messenger()->addStatus('La seconde étape a été réinitialisée.');
    $form_state->setRedirectUrl($this->getCancelUrl());
  }

}
