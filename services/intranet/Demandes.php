<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\Controller\Salons;
use Drupal\webform\Entity\WebformSubmission;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

final class Demandes extends FormBase {

  const BROUILLONS = ['mission', 'achat', 'informatique', 'badge', 'depart'];
  const TYPES = ['secretariat', 'arrivee', 'equipement', ...self::BROUILLONS];
  const ETATS = ['recue' => 'Reçue', 'encours' => 'En cours', 'traitee' => 'Traitée', 'refusee' => 'Refusée'];

  public static function acces(AccountInterface $account) {
    return AccessResult::allowedIf($account->isAuthenticated() && Salons::moderateur($account)
      && $account->hasPermission('view any webform submission'))->setCacheMaxAge(0);
  }

  public static function etat($id): string {
    return \Drupal::keyValue('umrs1144.demandes')->get($id, 'recue');
  }

  public static function liste(AccountInterface $compte, bool $gestion = FALSE, bool $ouvertes = FALSE): array {
    if (!$compte->isAuthenticated() || ($gestion && !self::acces($compte)->isAllowed())) {
      return [];
    }
    // Webform ne donne pas de droit global aux auteurs. La requête est limitée au titulaire.
    $requete = \Drupal::entityQuery('webform_submission')->accessCheck(FALSE)
      ->condition('webform_id', self::TYPES, 'IN')->condition('in_draft', 0)->condition('completed', 0, '>');
    if (!$gestion) {
      $requete->condition('uid', $compte->id());
    }
    $resultat = [];
    foreach (WebformSubmission::loadMultiple($requete->sort('completed', 'DESC')->execute()) as $id => $demande) {
      $etat = self::etat($id);
      if (($ouvertes && in_array($etat, ['traitee', 'refusee'], TRUE)) || ($gestion && !$demande->access('view', $compte))) {
        continue;
      }
      $resultat[$id] = ['id' => $id, 'titre' => $demande->getWebform()->label(), 'type' => $demande->getWebform()->id(),
        'date' => \Drupal::service('date.formatter')->format($demande->getCompletedTime(), 'custom', 'd/m/Y'),
        'etat' => self::ETATS[$etat], 'code' => $etat, 'demande' => $demande];
    }
    return $resultat;
  }

  public static function changer(int $id, string $etat, AccountInterface $acteur): bool {
    if (!isset(self::ETATS[$etat]) || !self::acces($acteur)->isAllowed()) {
      throw new AccessDeniedHttpException();
    }
    $verrou = 'umrs1144.demande.' . $id;
    if (!\Drupal::lock()->acquire($verrou, 90)) {
      return FALSE;
    }
    try {
      $d = WebformSubmission::load($id);
      if (!$d || !$d->isCompleted() || $d->isDraft() || !in_array($d->getWebform()->id(), self::TYPES, TRUE)
        || !$d->access('view', $acteur)) {
        throw new AccessDeniedHttpException();
      }
      if ($etat === self::etat($id)) {
        return TRUE;
      }
      $u = $d->getOwner();
      if (!$u || !$u->id() || !$u->getEmail()) {
        return FALSE;
      }
      $mail = \Drupal::service('plugin.manager.mail')->mail('umrs1144', 'demande', $u->getEmail(),
        $u->getPreferredLangcode(), ['numero' => $id, 'etat' => self::ETATS[$etat]]);
      if (empty($mail['result'])) {
        return FALSE;
      }
      \Drupal::keyValue('umrs1144.demandes')->set($id, $etat);
      return TRUE;
    }
    finally {
      \Drupal::lock()->release($verrou);
    }
  }

  public function getFormId() {
    return 'umrs1144_suivi';
  }

  public function buildForm(array $form, FormStateInterface $form_state) {
    $gestion = $this->getRouteMatch()->getRouteName() === 'umrs1144.suivi';
    $form['#cache']['max-age'] = 0;
    $form['#attached']['library'][] = 'umrs1144/demandes';
    $form['liens'] = ['#theme' => 'item_list', '#attributes' => ['class' => ['demandes-liens']], '#items' => [
      ['#type' => 'link', '#title' => 'Faire une demande', '#url' => Url::fromRoute('umrs1144.demandes')],
    ]];
    if (self::acces($this->currentUser())->isAllowed()) {
      $form['liens']['#items'][] = ['#type' => 'link', '#title' => $gestion ? 'Mes demandes' : 'Suivi du secrétariat',
        '#url' => Url::fromRoute($gestion ? 'umrs1144.mes_demandes' : 'umrs1144.suivi')];
    }
    if ($gestion) {
      $form['relecture'] = ['#type' => 'details', '#title' => 'Formulaires fermés à relire', '#access' => FALSE];
      foreach (\Drupal\webform\Entity\Webform::loadMultiple(self::BROUILLONS) as $id => $modele) {
        if (!$modele->isClosed()) {
          continue;
        }
        $form['relecture']['#access'] = TRUE;
        $liste = [];
        foreach ($modele->getElementsDecodedAndFlattened() as $element) {
          if (isset($element['#title']) && $element['#type'] !== 'webform_actions') {
            $liste[] = ['#plain_text' => $element['#title'] . (empty($element['#required']) ? '' : ' (obligatoire)')];
          }
        }
        $form['relecture'][$id] = ['#theme' => 'item_list', '#title' => $modele->label(), '#items' => $liste];
      }
    }
    $form['lignes'] = ['#tree' => TRUE, '#type' => 'container', '#attributes' => ['class' => ['suivi-demandes']]];
    foreach (self::liste($this->currentUser(), $gestion) as $id => $r) {
      $d = $r['demande'];
      // Une carte par demande : type, numéro, date et pastille d’état ; le détail s’ouvre au besoin.
      $e = fn($texte) => \Drupal\Component\Utility\Html::escape((string) $texte);
      $ligne = ['#type' => 'details', '#attributes' => ['class' => ['demande-carte']], '#title' => \Drupal\Core\Render\Markup::create(
        '<span class="demande-type">' . $e($r['titre']) . '</span>'
        . '<span class="demande-meta"><span class="demande-numero">n° ' . (int) $id . '</span> · <time>' . $e($r['date']) . '</time></span>'
        . '<span class="etat-pastille etat-pastille--' . $e($r['code']) . '">' . $e($r['etat']) . '</span>')];
      if ($gestion) {
        $ligne['fiche'] = $d->toLink('Consulter la demande')->toRenderable();
        if ($r['type'] === 'depart' && Depart::acces($this->currentUser(), $id)->isAllowed()) {
          $ligne['depart'] = ['#type' => 'link', '#title' => 'Liste de départ', '#prefix' => '<p>', '#suffix' => '</p>',
            '#url' => Url::fromRoute('umrs1144.depart', ['numero' => $id])];
        }
        $ligne['etat'] = ['#type' => 'select', '#title' => 'État', '#options' => self::ETATS, '#default_value' => self::etat($id)];
        $ligne['valider'] = ['#type' => 'submit', '#name' => 'changer' . $id, '#numero' => $id, '#value' => 'Mettre à jour'];
      }
      else {
        $elements = $d->getWebform()->getElementsDecodedAndFlattened();
        foreach ($d->getData() as $cle => $valeur) {
          if (!isset($elements[$cle]['#title']) || $valeur === NULL || $valeur === '') {
            continue;
          }
          $champ = $elements[$cle];
          $libelles = array_map(fn($v) => $champ['#options'][$v] ?? $v, array_filter((array) $valeur, 'is_scalar'));
          $ligne['champ_' . $cle] = ['#type' => 'item', '#title' => $champ['#title'], '#plain_text' => implode(', ', $libelles)];
        }
      }
      $form['lignes'][$id] = $ligne;
    }
    if (!\Drupal\Core\Render\Element::children($form['lignes'])) {
      $form['vide'] = ['#type' => 'container', '#attributes' => ['class' => ['demandes-vide']],
        'texte' => ['#markup' => '<p>' . ($gestion ? 'Aucune demande à suivre pour le moment.' : 'Vous n’avez encore fait aucune demande.') . '</p>'],
        'lien' => ['#type' => 'link', '#title' => $gestion ? 'Voir les formulaires de demande' : 'Faire une première demande',
          '#url' => Url::fromRoute('umrs1144.demandes'), '#attributes' => ['class' => ['demandes-premiere']]],
      ];
    }
    return $form;
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $id = (int) ($form_state->getTriggeringElement()['#numero'] ?? 0);
    if (!$id || $this->getRouteMatch()->getRouteName() !== 'umrs1144.suivi') {
      throw new AccessDeniedHttpException();
    }
    if (self::changer($id, $form_state->getValue(['lignes', $id, 'etat']), $this->currentUser())) {
      $this->messenger()->addStatus('État de la demande enregistré.');
    }
    else {
      $this->messenger()->addError('Mise à jour impossible. Vérifiez le courriel du demandeur et réessayez.');
    }
  }

}
