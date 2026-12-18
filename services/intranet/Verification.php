<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\Controller\Reinitialisation;
use Drupal\umrs1144\DoubleEtape;
use Drupal\user\LoginFinalizer;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

final class Verification extends FormBase {

  public function getFormId() {
    return 'umrs1144_verifier';
  }

  public function buildForm(array $form, FormStateInterface $form_state) {
    $p = $this->getRequest()->getSession()->get(DoubleEtape::ATTENTE, []);
    $form['#cache']['max-age'] = 0;
    $form['retour'] = ['#type' => 'link', '#title' => 'Recommencer la connexion', '#url' => Url::fromRoute('user.login'), '#weight' => 10];
    if (!DoubleEtape::enAttente($p)) {
      $form['expiration'] = ['#markup' => '<p>La demande a expiré. Recommencez la connexion.</p>'];
      $form['retour']['#attributes']['class'] = ['button', 'button--primary'];
      return $form;
    }
    $form['code'] = [
      '#type' => 'textfield', '#title' => 'Code de vérification', '#required' => TRUE,
      '#description' => ($p['methode'] === 'application' ? 'Saisissez les six chiffres de votre application.' :
        'Saisissez les six chiffres envoyés à votre adresse professionnelle. Le code est valable dix minutes.')
        . ' Vous pouvez aussi utiliser un code de secours.',
      '#maxlength' => 24, '#attributes' => ['autocomplete' => 'one-time-code', 'autocapitalize' => 'none', 'autofocus' => 'autofocus'],
    ];
    $form['rester_connecte'] = ['#type' => 'hidden', '#value' => (int) $p['longue']];
    $form['actions']['#type'] = 'actions';
    $form['actions']['valider'] = ['#type' => 'submit', '#value' => 'Se connecter'];
    return $form;
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    $p = $this->getRequest()->getSession()->get(DoubleEtape::ATTENTE, []);
    $u = DoubleEtape::enAttente($p);
    if (!$u || !DoubleEtape::verifier($u, $p['id'], trim((string) $form_state->getValue('code')))) {
      $form_state->setErrorByName('code', 'Code incorrect ou expiré. Après six tentatives, attendez dix minutes.');
      return;
    }
    $form_state->set('preuve', $p['id']);
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $r = $this->getRequest();
    $p = $r->getSession()->remove(DoubleEtape::ATTENTE);
    if (!$p || $p['id'] !== $form_state->get('preuve') || !($u = DoubleEtape::enAttente($p))) {
      throw new AccessDeniedHttpException();
    }
    $r->attributes->set('umrs1144.verifie', $u->id());
    $r->attributes->set('umrs1144.longue', $p['longue']);
    $retour = $p['retour'];
    if (isset($retour['hash'])) {
      $form_state->setIgnoreDestination(TRUE);
      $form_state->setResponse(Reinitialisation::create(\Drupal::getContainer())
        ->resetPassLogin($u->id(), $retour['timestamp'], $retour['hash'], $r));
      return;
    }
    \Drupal::service(LoginFinalizer::class)->finalizeLogin($u);
    if ($p['longue']) {
      DoubleEtape::memoriser($u);
    }
    if (!empty($retour['destination'])) {
      $form_state->setRedirectUrl(Url::fromUserInput($retour['destination']));
    }
    else {
      $form_state->setRedirect('umrs1144.accueil');
    }
  }

}
