<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Drupal\user\Entity\User;

final class DelegationEquipe extends FormBase {

  public function getFormId() {
    return 'umrs1144_delegation_equipe';
  }

  public function buildForm(array $form, FormStateInterface $form_state, $num = NULL) {
    $num = (int) $num;
    $form['#title'] = "Droits de modification · Équipe $num";
    $form['retour'] = ['#type' => 'link', '#title' => '← Page de l’équipe', '#url' => Url::fromRoute('umrs1144.equipe', ['num' => $num])];
    $form['aide'] = ['#markup' => '<p>Les membres désignés peuvent modifier et publier cette page, ses actualités et son calendrier. La gestion des droits reste réservée aux responsables et aux administrateurs.</p>'];
    $ids = \Drupal::database()->select('umrs1144_delegue', 'd')->fields('d', ['uid'])->condition('equipe', $num)->execute()->fetchCol();
    $chefs = \Drupal::database()->select('umrs1144_chef', 'c')->fields('c', ['uid'])->condition('equipe', $num)->execute()->fetchCol();
    $actifs = \Drupal::entityQuery('user')->accessCheck(FALSE)->condition('status', 1)->condition('uid', 0, '>')->sort('name')->execute();
    $attribues = $disponibles = [];
    foreach (User::loadMultiple(array_unique(array_merge($actifs, $ids))) as $uid => $membre) {
      if (in_array($uid, $ids)) {
        $attribues[$uid] = $membre->getDisplayName();
      }
      elseif (!in_array($uid, $chefs)) {
        $disponibles[$uid] = $membre->getDisplayName();
      }
    }
    $form['ajout'] = ['#type' => 'select', '#title' => 'Accorder le droit de modification à', '#empty_option' => 'Choisir un membre', '#options' => $disponibles];
    $form['retrait'] = ['#type' => 'checkboxes', '#title' => 'Membres désignés', '#options' => $attribues, '#description' => $attribues ? 'Cochez les personnes dont vous souhaitez retirer le droit.' : 'Aucune délégation pour le moment.'];
    $form['valider'] = ['#type' => 'submit', '#value' => 'Enregistrer les droits', '#button_type' => 'primary'];
    return $form;
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $num = (int) $this->getRouteMatch()->getParameter('num');
    $db = \Drupal::database();
    $transaction = $db->startTransaction();
    try {
      $uid = (int) $form_state->getValue('ajout');
      if ($uid && User::load($uid)?->isActive()) {
        $db->merge('umrs1144_delegue')->keys(['equipe' => $num, 'uid' => $uid])->execute();
      }
      $retirer = array_filter($form_state->getValue('retrait') ?? []);
      if ($retirer) {
        $db->delete('umrs1144_delegue')->condition('equipe', $num)->condition('uid', $retirer, 'IN')->execute();
      }
    }
    catch (\Throwable $e) {
      $transaction->rollBack();
      throw $e;
    }
    $this->messenger()->addStatus("Droits enregistrés pour l’équipe $num.");
  }

}
