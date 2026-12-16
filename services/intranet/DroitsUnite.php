<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\Controller\Unite;
use Drupal\user\Entity\User;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/** Les responsables sont désignés par l'administration. Eux seuls peuvent déléguer. */
final class DroitsUnite extends FormBase {

  public function getFormId(): string {
    return 'umrs1144_droits_unite';
  }

  public function buildForm(array $form, FormStateInterface $form_state): array {
    $admin = $this->currentUser()->hasPermission('administer users');
    $droits = \Drupal::database()->select('umrs1144_unite', 'u')->fields('u')->execute()->fetchAllKeyed();
    $ids = \Drupal::entityQuery('user')->accessCheck(FALSE)->condition('status', 1)->condition('uid', 0, '>')->execute();
    $disponibles = $responsables = $delegues = [];
    foreach (User::loadMultiple(array_unique(array_merge($ids, array_keys($droits)))) as $uid => $membre) {
      if ($membre->hasPermission('administer users')) {
        continue;
      }
      $nom = $membre->getDisplayName() . ' (n° ' . $uid . ')' . ($membre->isActive() ? '' : ' — bloqué');
      if (!isset($droits[$uid])) {
        $disponibles[$uid] = $nom;
      }
      elseif ($droits[$uid]) {
        $responsables[$uid] = $nom;
      }
      else {
        $delegues[$uid] = $nom;
      }
    }
    asort($disponibles, SORT_NATURAL | SORT_FLAG_CASE);
    $form['retour'] = ['#type' => 'link', '#title' => '← Unité', '#url' => Url::fromRoute('umrs1144.unite')];
    $form['aide'] = ['#markup' => '<p>Les personnes désignées peuvent modifier et publier les pages du site public, les équipes et les fiches publiques. La délégation est réservée aux responsables et à l’administration.</p>'];
    $form['ajout'] = ['#type' => 'select', '#title' => 'Donner accès au site entier', '#empty_option' => 'Choisir un membre actif', '#options' => $disponibles];
    $form['responsable'] = ['#type' => 'checkbox', '#title' => 'Autoriser aussi cette personne à gérer les délégations', '#access' => $admin];
    $form['delegues'] = ['#type' => 'checkboxes', '#title' => 'Retirer l’accès des personnes cochées', '#options' => $delegues,
      '#description' => $delegues ? '' : 'Aucune délégation pour le moment.'];
    $form['responsables'] = ['#type' => 'checkboxes', '#title' => 'Responsables de l’unité', '#options' => $responsables, '#access' => $admin,
      '#description' => $responsables ? 'Cochez les responsables dont vous souhaitez retirer l’accès à Unité.' : 'Aucun responsable enregistré. Choisissez un compte actif et autorisez la gestion des délégations.'];
    $form['valider'] = ['#type' => 'submit', '#value' => 'Enregistrer les droits', '#button_type' => 'primary'];
    return $form;
  }

  public function submitForm(array &$form, FormStateInterface $form_state): void {
    $compte = $this->currentUser();
    if (!Unite::accesDroits($compte)->isAllowed()) {
      throw new AccessDeniedHttpException();
    }
    $admin = $compte->hasPermission('administer users');
    $db = \Drupal::database();
    $transaction = $db->startTransaction();
    try {
      $uid = (int) $form_state->getValue('ajout');
      if ($uid && User::load($uid)?->isActive()) {
        // Une attribution concurrente ne doit jamais rétrograder un responsable.
        $db->merge('umrs1144_unite')->insertFields(['responsable' => (int) ($admin && $form_state->getValue('responsable'))])
          ->keys(['uid' => $uid])->execute();
      }
      foreach (['delegues' => 0, 'responsables' => 1] as $champ => $niveau) {
        $retrait = array_filter($form_state->getValue($champ) ?? []);
        if ($retrait && (!$niveau || $admin)) {
          $db->delete('umrs1144_unite')->condition('responsable', $niveau)->condition('uid', $retrait, 'IN')->execute();
        }
      }
    }
    catch (\Throwable $e) {
      $transaction->rollBack();
      throw $e;
    }
    $this->messenger()->addStatus('Droits de publication de l’unité enregistrés.');
  }

}
