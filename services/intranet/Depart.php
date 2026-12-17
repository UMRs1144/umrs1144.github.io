<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\user\Entity\User;
use Drupal\webform\Entity\WebformSubmission;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

final class Depart extends FormBase {

  public static function acces(AccountInterface $account, $numero) {
    $admin = $account->isAuthenticated() && $account->hasPermission('administer users')
      && ($account->hasRole('administrator') || (int) $account->id() === 1);
    $d = $admin ? WebformSubmission::load($numero) : NULL;
    $uid = $d ? (int) $d->getOwnerId() : 0;
    return AccessResult::allowedIf($d && $d->getWebform()->id() === 'depart' && $d->isCompleted() && !$d->isDraft()
      && $uid > 1 && $uid !== (int) $account->id() && $d->access('view', $account) && User::load($uid))
      ->setCacheMaxAge(0);
  }

  public function getFormId() {
    return 'umrs1144_depart';
  }

  public function buildForm(array $form, FormStateInterface $form_state, $numero = 0) {
    $d = WebformSubmission::load($numero);
    $u = $d->getOwner();
    $form['#cache']['max-age'] = 0;
    $form_state->set('numero', $numero)->set('titulaire', $u->id());
    $form['identite'] = ['#type' => 'item', '#title' => 'Compte concerné',
      '#plain_text' => $u->getDisplayName() . ' · ' . $u->getEmail() . ' · ' . $d->getElementData('debut')];
    $etat = \Drupal::keyValue('umrs1144.departs')->get($numero, []);
    if (!$etat && $u->isActive()) {
      $form['confirmer'] = ['#type' => 'checkbox', '#title' => 'J’ai vérifié le compte et la date. Bloquer maintenant ce compte et le retirer des salons.',
        '#description' => 'Les sessions de ce compte seront fermées. Les messages et les documents seront conservés.', '#required' => TRUE];
    }
    else {
      $form['etat'] = ['#markup' => $u->isBlocked() ? '<p>Compte bloqué.</p>' : '<p>Compte réactivé depuis ce départ.</p>'];
    }
    foreach (['grr' => 'Retirer les accès au site de réservation GRR', 'fiche' => 'Mettre à jour la fiche du site public'] as $cle => $texte) {
      $form[$cle] = ['#type' => 'checkbox', '#title' => $texte, '#default_value' => $etat[$cle] ?? FALSE];
    }
    $form['valider'] = ['#type' => 'submit', '#value' => isset($form['confirmer']) ? 'Confirmer le départ' : 'Enregistrer la liste'];
    return $form;
  }

  public static function appliquer(AccountInterface $admin, int $numero, int $titulaire, bool $confirmation, bool $grr, bool $fiche): void {
    if (!self::acces($admin, $numero)->isAllowed() || (int) WebformSubmission::load($numero)->getOwnerId() !== $titulaire) {
      throw new AccessDeniedHttpException();
    }
    $db = \Drupal::database();
    $tx = $db->startTransaction();
    try {
      $db->select('webform_submission', 'w')->fields('w', ['sid'])->condition('sid', $numero)->forUpdate()->execute()->fetchField();
      $stock = \Drupal::keyValue('umrs1144.departs');
      if (!$stock->has($numero)) {
        $u = User::load($titulaire);
        if ($u->isActive()) {
          if (!$confirmation) {
            throw new AccessDeniedHttpException();
          }
          $u->block()->save();
        }
        $db->delete('umrs1144_membre')->condition('uid', $titulaire)->execute();
      }
      $stock->set($numero, ['grr' => $grr, 'fiche' => $fiche]);
    }
    catch (\Throwable $e) {
      $tx->rollBack();
      throw $e;
    }
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    self::appliquer($this->currentUser(), $form_state->get('numero'), $form_state->get('titulaire'),
      (bool) $form_state->getValue('confirmer'), (bool) $form_state->getValue('grr'), (bool) $form_state->getValue('fiche'));
    $this->messenger()->addStatus('Liste de départ enregistrée.');
  }

}
