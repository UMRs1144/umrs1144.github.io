<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\umrs1144\Depot;
use Drupal\user\Entity\User;

/**
 * Administration de « Mon équipe » : qui modifie la page de quelle équipe, et jeton de publication GitHub.
 *
 * Les responsables sont choisis parmi les comptes de l'intranet (pas déduits des textes du site) ; on peut en
 * désigner plusieurs par équipe, par exemple les co-directeurs et une personne déléguée.
 */
class ResponsablesEquipes extends FormBase {

  public function getFormId() {
    return 'umrs1144_responsables_equipes';
  }

  public function buildForm(array $form, FormStateInterface $form_state) {
    $base = \Drupal::database();
    $actuels = [];
    foreach ($base->query('SELECT uid, equipe FROM {umrs1144_chef}') as $ligne) {
      $actuels[(int) $ligne->equipe][] = (int) $ligne->uid;
    }
    $form['aide'] = ['#markup' => '<p>Les personnes choisies ouvrent <strong>Mon équipe</strong> dans l’intranet : elles modifient la page de leur équipe sur umrs1144.fr, les fiches, biographies et photos de ses membres, puis publient. Les administrateurs ont accès à toutes les équipes.</p>'];
    $form['equipes'] = ['#tree' => TRUE];
    for ($n = 1; $n <= \Drupal\umrs1144\Controller\Equipe::NB_EQUIPES; $n++) {
      $form['equipes'][$n] = [
        '#type' => 'entity_autocomplete',
        '#target_type' => 'user',
        '#tags' => TRUE,
        '#title' => "Équipe $n",
        '#default_value' => User::loadMultiple($actuels[$n] ?? []),
        '#description' => 'Tapez le début d’un nom ou d’une adresse ; séparez plusieurs personnes par une virgule.',
        '#maxlength' => 1024,
      ];
    }
    $form['github'] = [
      '#type' => 'details',
      '#title' => 'Publication sur le site public',
      '#open' => !Depot::configure(),
    ];
    $form['github']['etat'] = ['#markup' => '<p><strong>' . htmlspecialchars(Depot::diagnostic()) . '</strong></p>'];
    $form['github']['jeton'] = [
      '#type' => 'password',
      '#title' => 'Nouveau jeton GitHub',
      '#description' => 'GitHub > Settings > Developer settings > Fine-grained tokens : dépôt UMRs1144/umrs1144.github.io seulement, droits « Contents : Read and write » et « Actions : Read-only ». Laisser vide pour garder le jeton actuel. Il reste sur l’hébergement et n’est jamais affiché.',
      '#attributes' => ['autocomplete' => 'off'],
    ];
    $form['github']['oublier'] = ['#type' => 'checkbox', '#title' => 'Effacer le jeton enregistré (la publication s’arrête)'];
    $form['enregistrer'] = ['#type' => 'submit', '#value' => 'Enregistrer', '#button_type' => 'primary'];
    return $form;
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $base = \Drupal::database();
    $transaction = $base->startTransaction();
    $base->delete('umrs1144_chef')->execute();
    foreach ((array) $form_state->getValue('equipes') as $n => $choix) {
      foreach (array_unique(array_column((array) $choix, 'target_id')) as $uid) {
        $base->insert('umrs1144_chef')->fields(['uid' => (int) $uid, 'equipe' => (int) $n])->execute();
      }
    }
    unset($transaction);
    $jeton = trim((string) $form_state->getValue('jeton'));
    if ($form_state->getValue('oublier')) {
      \Drupal::state()->delete('umrs1144.github_jeton');
    }
    elseif ($jeton !== '') {
      \Drupal::state()->set('umrs1144.github_jeton', $jeton);
    }
    $this->messenger()->addStatus('Responsables enregistrés. ' . Depot::diagnostic());
  }

}
