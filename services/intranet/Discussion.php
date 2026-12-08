<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Url;
use Symfony\Component\HttpFoundation\JsonResponse;

/**
 * Salon partagé de l'unité. Les auteurs sont déterminés par la session Drupal.
 */
final class Discussion extends FormBase {

  public function getFormId(): string {
    return 'umrs1144_discussion';
  }

  public function buildForm(array $form, FormStateInterface $form_state): array {
    $form['#attached']['library'][] = 'umrs1144/discussion';
    $form['salon'] = [
      '#theme' => 'umrs1144_salon',
      '#messages' => $this->messages(),
      '#flux' => Url::fromRoute('umrs1144.messages')->toString(),
    ];
    $form['message'] = [
      '#type' => 'textarea',
      '#title' => 'Votre message',
      '#rows' => 2,
      '#required' => TRUE,
      '#attributes' => ['maxlength' => 2000, 'placeholder' => 'Écrire aux membres de l’unité…'],
    ];
    $form['actions']['#type'] = 'actions';
    $form['actions']['envoyer'] = ['#type' => 'submit', '#value' => 'Envoyer', '#button_type' => 'primary'];
    return $form;
  }

  public function validateForm(array &$form, FormStateInterface $form_state): void {
    $texte = trim($form_state->getValue('message'));
    if ($texte === '' || mb_strlen($texte) > 2000) {
      $form_state->setErrorByName('message', 'Écrivez un message de 1 à 2 000 caractères.');
    }
    $form_state->setValue('message', $texte);
  }

  public function submitForm(array &$form, FormStateInterface $form_state): void {
    \Drupal::database()->insert('umrs1144_message')->fields([
      'uid' => $this->currentUser()->id(),
      'created' => \Drupal::time()->getRequestTime(),
      'body' => $form_state->getValue('message'),
    ])->execute();
    $form_state->setRedirect('umrs1144.discussion');
  }

  public function flux(): JsonResponse {
    return new JsonResponse($this->messages(), 200, ['Cache-Control' => 'private, no-store']);
  }

  private function messages(): array {
    $rows = \Drupal::database()->select('umrs1144_message', 'm')->fields('m')
      ->orderBy('id', 'DESC')->range(0, 60)->execute()->fetchAll();
    $users = \Drupal::entityTypeManager()->getStorage('user')->loadMultiple(array_unique(array_column($rows, 'uid')));
    $messages = [];
    foreach (array_reverse($rows) as $row) {
      $nom = isset($users[$row->uid]) ? $users[$row->uid]->getDisplayName() : 'Ancien membre';
      $messages[] = [
        'id' => (int) $row->id,
        'nom' => $nom,
        'date' => \Drupal::service('date.formatter')->format($row->created, 'custom', 'd/m à H:i'),
        'texte' => $row->body,
      ];
    }
    return $messages;
  }

}
