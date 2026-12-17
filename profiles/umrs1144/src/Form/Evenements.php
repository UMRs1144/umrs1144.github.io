<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\Controller\Salons;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

final class Evenements extends FormBase {

  public static function acces(AccountInterface $account) {
    return AccessResult::allowedIf($account->isAuthenticated() && Salons::moderateur($account))->setCacheMaxAge(0);
  }

  public static function liste(): array {
    $db = \Drupal::database();
    if (!$db->schema()->tableExists('umrs1144_evenement')) {
      return [];
    }
    return $db->select('umrs1144_evenement', 'e')->fields('e')->orderBy('date')->execute()->fetchAllAssoc('id', \PDO::FETCH_ASSOC);
  }

  public function getFormId() {
    return 'umrs1144_evenements';
  }

  public function buildForm(array $form, FormStateInterface $form_state, $numero = 0) {
    $liste = self::liste();
    if ($numero && !isset($liste[$numero])) {
      throw new NotFoundHttpException();
    }
    $form['liste'] = ['#theme' => 'item_list', '#title' => 'Calendrier interne', '#items' => []];
    foreach ($liste as $id => $r) {
      $form['liste']['#items'][] = ['#type' => 'link', '#title' => implode('/', array_reverse(explode('-', $r['date']))) . ' · ' . $r['titre'],
        '#url' => Url::fromRoute('umrs1144.evenements', ['numero' => $id])];
    }
    $form['ajout'] = ['#type' => 'link', '#title' => 'Ajouter un événement', '#url' => Url::fromRoute('umrs1144.evenements')];
    $form_state->set('numero', (int) $numero);
    foreach (['date' => ['date', 'Date'], 'titre' => ['textfield', 'Titre'], 'texte' => ['textarea', 'Programme ou lieu'],
      'url' => ['url', 'Lien vers le programme (facultatif)']] as $cle => [$type, $titre]) {
      $form[$cle] = ['#type' => $type, '#title' => $titre, '#default_value' => $liste[$numero][$cle] ?? '', '#required' => $cle !== 'url'];
    }
    $form['titre']['#maxlength'] = 160;
    $form['url']['#maxlength'] = 512;
    $form['actions']['#type'] = 'actions';
    $form['actions']['save'] = ['#type' => 'submit', '#value' => 'Enregistrer'];
    if ($numero) {
      $form['suppression'] = ['#type' => 'checkbox', '#title' => 'Je confirme le retrait de cet événement'];
      $form['actions']['retirer'] = ['#type' => 'submit', '#name' => 'retirer', '#value' => 'Retirer cet événement'];
    }
    return $form;
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    if ($form_state->getValue('url') && !str_starts_with($form_state->getValue('url'), 'https://')) {
      $form_state->setErrorByName('url', 'Utilisez un lien HTTPS.');
    }
    if ($form_state->getTriggeringElement()['#name'] === 'retirer' && !$form_state->getValue('suppression')) {
      $form_state->setErrorByName('suppression', 'Confirmez le retrait avant de continuer.');
    }
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $id = $form_state->get('numero');
    $db = \Drupal::database();
    if ($id && $form_state->getTriggeringElement()['#name'] === 'retirer') {
      $db->delete('umrs1144_evenement')->condition('id', $id)->execute();
    }
    else {
      $valeurs = array_intersect_key($form_state->getValues(), array_flip(['date', 'titre', 'texte', 'url']));
      $valeurs['lien'] = $valeurs['url'] ? 'Voir le programme' : '';
      $requete = $id ? $db->update('umrs1144_evenement')->condition('id', $id) : $db->insert('umrs1144_evenement');
      $requete->fields($valeurs)->execute();
    }
    $this->messenger()->addStatus('Calendrier mis à jour.');
    $form_state->setRedirect('umrs1144.evenements');
  }

}
