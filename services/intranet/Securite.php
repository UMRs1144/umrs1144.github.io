<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\umrs1144\DoubleEtape;
use Drupal\user\Entity\User;

/** Modification avec mot de passe et, si elle existe, seconde preuve actuelle. */
final class Securite extends FormBase {

  public function getFormId() {
    return 'umrs1144_securite';
  }

  public function buildForm(array $form, FormStateInterface $form_state) {
    $u = User::load($this->currentUser()->id());
    $session = $this->getRequest()->getSession();
    $form['#cache']['max-age'] = 0;
    \Drupal::service('page_cache_kill_switch')->trigger();
    if ($liste = $session->remove('umrs1144.codes')) {
      $form['liste'] = ['#theme' => 'item_list', '#title' => 'Conservez ces codes de secours en lieu sûr. Chaque code ne sert qu’une fois et cette liste ne sera plus affichée.', '#items' => $liste,
        '#wrapper_attributes' => ['class' => ['securite-codes']], '#weight' => -10];
    }
    $methode = DoubleEtape::methode($u);
    $fin = DoubleEtape::limite($u);
    $choix = ['courriel' => 'Courriel professionnel', 'application' => 'Application d’authentification'];
    if (!$fin || $fin > time()) {
      $choix['aucune'] = 'Sans seconde étape';
    }
    $form['#attributes']['class'][] = 'securite';
    $form['actuel'] = ['#markup' => '<p class="securite-actuel">Méthode actuelle : <strong>' . ($choix[$methode] ?? 'Sans seconde étape') . '</strong>. '
      . ($fin ? 'La seconde étape est obligatoire à compter du ' . date('d/m/Y', $fin) . ' pour vos responsabilités.' : 'La seconde étape est facultative.')
      . '</p>'];
    // Deux étapes visibles : choisir la méthode, puis confirmer son identité. Les champs gardent leurs noms.
    $form['choisir'] = ['#type' => 'container', '#attributes' => ['class' => ['securite-etape']],
      'titre' => ['#markup' => '<h2 class="securite-etape-titre"><span aria-hidden="true">1</span> Choisir la méthode</h2>']];
    $form['confirmer'] = ['#type' => 'container', '#attributes' => ['class' => ['securite-etape']],
      'titre' => ['#markup' => '<h2 class="securite-etape-titre"><span aria-hidden="true">2</span> Confirmer votre identité</h2>']];
    $form['choisir']['methode'] = ['#type' => 'radios', '#title' => 'Méthode souhaitée', '#options' => $choix,
      '#default_value' => $methode ?? 'courriel', '#required' => TRUE];
    $form['confirmer']['mot'] = ['#type' => 'password', '#title' => 'Mot de passe actuel', '#attributes' => ['autocomplete' => 'current-password']];
    if ($methode !== 'application') {
      $form['confirmer']['envoi'] = ['#type' => 'submit', '#value' => 'Recevoir un code par courriel', '#name' => 'envoi',
        '#limit_validation_errors' => [], '#submit' => ['::envoyer']];
    }
    $form['confirmer']['preuve'] = ['#type' => 'textfield', '#title' => $methode ? 'Code de la méthode actuelle ou code de secours' : 'Code reçu par courriel',
      '#description' => $methode ? 'Confirmez votre identité pour modifier ce réglage.' : 'Ce code est nécessaire si vous choisissez le courriel.',
      '#maxlength' => 24, '#attributes' => ['autocomplete' => 'one-time-code']];
    $cle = $session->get('umrs1144.inscription');
    if (!$cle || $cle['fin'] <= time()) {
      $cle = ['secret' => DoubleEtape::chiffrer(DoubleEtape::secret()), 'fin' => time() + 600];
      $session->set('umrs1144.inscription', $cle);
    }
    $form['choisir']['appli'] = ['#type' => 'details', '#title' => 'Configurer une application', '#open' => !$methode,
      '#states' => ['visible' => [':input[name="methode"]' => ['value' => 'application']]]];
    $form['choisir']['appli']['aide'] = ['#markup' => '<p>Dans votre application, ajoutez un compte avec une clé de configuration basée sur le temps. Saisissez cette clé dans les dix minutes.</p><code class="securite-cle">' . DoubleEtape::dechiffrer($cle['secret']) . '</code>'];
    $form['choisir']['appli']['nouveau'] = ['#type' => 'textfield', '#title' => 'Code à six chiffres de la nouvelle application',
      '#description' => $methode === 'application' ? 'Laissez vide pour conserver l’application actuelle.' : 'Validez la nouvelle clé avec le code affiché.', '#maxlength' => 6];
    $form['actions']['#type'] = 'actions';
    $form['actions']['valider'] = ['#type' => 'submit', '#value' => 'Enregistrer et renouveler les codes de secours', '#name' => 'valider', '#button_type' => 'primary'];
    $form['info'] = ['#markup' => '<p class="securite-info">Enregistrer oublie les appareils reconnus et remplace les anciens codes de secours. Les sessions ouvertes restent actives.</p>'];
    return $form;
  }

  public function envoyer(array &$form, FormStateInterface $form_state) {
    $u = User::load($this->currentUser()->id());
    $id = bin2hex(random_bytes(24));
    if (DoubleEtape::methode($u) !== 'application' && DoubleEtape::envoyer($u, $id)) {
      $this->getRequest()->getSession()->set('umrs1144.confirmation', $id);
      $this->messenger()->addStatus('Code envoyé. Il est valable dix minutes.');
    }
    else {
      $this->messenger()->addError('Envoi indisponible. Réessayez dans dix minutes.');
    }
    $form_state->setRedirect('umrs1144.securite');
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    if (($form_state->getTriggeringElement()['#name'] ?? '') === 'envoi') {
      return;
    }
    $u = User::load($this->currentUser()->id());
    if (!DoubleEtape::tentative('reglage', $u) || !\Drupal::service('user.auth')->authenticateAccount($u, (string) $form_state->getValue('mot'))) {
      $form_state->setErrorByName('mot', 'Vérifiez votre mot de passe. Après six tentatives, attendez dix minutes.');
      return;
    }
    $session = $this->getRequest()->getSession();
    $actuelle = DoubleEtape::methode($u);
    $choix = $form_state->getValue('methode');
    $secret = '';
    if ($choix === 'application') {
      $nouveau = trim((string) $form_state->getValue('nouveau'));
      if ($actuelle === 'application' && $nouveau === '') {
        $secret = DoubleEtape::dechiffrer(DoubleEtape::options($u)['secret']);
      }
      else {
        $cle = $session->get('umrs1144.inscription');
        $secret = DoubleEtape::dechiffrer($cle['secret']);
        if ($cle['fin'] <= time() || !DoubleEtape::verifierAppli($secret, $nouveau)) {
          $form_state->setErrorByName('nouveau', 'Vérifiez le code de la nouvelle application.');
          return;
        }
      }
    }
    if ($actuelle || $choix === 'courriel') {
      $id = $session->get('umrs1144.confirmation') ?? bin2hex(random_bytes(24));
      if (!DoubleEtape::verifier($u, $id, trim((string) $form_state->getValue('preuve')), $actuelle ?? 'courriel')) {
        $form_state->setErrorByName('preuve', 'Code incorrect ou expiré.');
        return;
      }
    }
    $form_state->set('secret', $secret);
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $u = User::load($this->currentUser()->id());
    $choix = $form_state->getValue('methode');
    $session = $this->getRequest()->getSession();
    $session->remove('umrs1144.inscription');
    $session->remove('umrs1144.confirmation');
    DoubleEtape::changer($u, $choix === 'aucune' ? NULL : $choix, $form_state->get('secret'));
    if ($choix !== 'aucune') {
      $session->set('umrs1144.codes', DoubleEtape::secours($u));
    }
    $this->messenger()->addStatus('Vos préférences de connexion ont été enregistrées.');
    $form_state->setIgnoreDestination(TRUE)->setRedirect('umrs1144.securite');
  }

}
