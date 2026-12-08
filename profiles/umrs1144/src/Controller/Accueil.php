<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Link;
use Drupal\Core\Url;
use Symfony\Component\HttpFoundation\Request;

/**
 * Pages de l'intranet : accueil, documents, demandes.
 */
class Accueil extends ControllerBase {

  public function accueil() {
    $liens = [
      [Url::fromRoute('umrs1144.documents'), 'Documents internes', 'Formulaires, protocoles, comptes rendus et modèles de l’unité.'],
      [Url::fromRoute('umrs1144.demandes'), 'Faire une demande', 'Nouvel arrivant, problème d’équipement, question au secrétariat.'],
      [Url::fromUri('https://umr1144.mygrr.net/'), 'Réserver une salle ou un appareil', 'Site de réservation GRR.'],
      [Url::fromUri('https://umrs1144.fr/'), 'Site public de l’unité', 'umrs1144.fr'],
    ];
    if ($this->currentUser()->hasPermission('create document content')) {
      array_splice($liens, 1, 0, [[Url::fromRoute('node.add', ['node_type' => 'document']), 'Ajouter un document', 'Réservé aux gestionnaires.']]);
    }
    return $this->liste($liens) + ['#cache' => ['contexts' => ['user.permissions']]];
  }

  public function demandes() {
    $liens = [];
    foreach ($this->entityTypeManager()->getStorage('webform')->loadMultiple() as $formulaire) {
      if ($formulaire->isOpen() && !$formulaire->isTemplate() && $formulaire->access('submission_create')) {
        $liens[] = [$formulaire->toUrl(), $formulaire->label(), strip_tags((string) $formulaire->getDescription())];
      }
    }
    return $this->liste($liens) + ['#cache' => ['tags' => ['config:webform_list'], 'contexts' => ['user.roles']]];
  }

  public function documents(Request $requete) {
    $cherche = mb_substr(trim((string) $requete->query->get('q', '')), 0, 100);
    $stockage = $this->entityTypeManager()->getStorage('node');
    $ids = $stockage->getQuery()->accessCheck(TRUE)->condition('type', 'document')->condition('status', 1);
    if ($cherche !== '') {
      $ids->condition($ids->orConditionGroup()
        ->condition('title', $cherche, 'CONTAINS')
        ->condition('field_description', $cherche, 'CONTAINS')
        ->condition('field_fichiers.entity.filename', $cherche, 'CONTAINS'));
    }
    $groupes = [];
    foreach ($stockage->loadMultiple($ids->sort('title')->execute()) as $document) {
      $categorie = $document->get('field_categorie')->entity;
      $fichiers = [];
      foreach ($document->get('field_fichiers') as $element) {
        if ($fichier = $element->entity) {
          $fichiers[] = [
            '#type' => 'link',
            '#title' => $element->description ?: $fichier->getFilename(),
            '#url' => $fichier->createFileUrl() ? Url::fromUserInput($fichier->createFileUrl()) : Url::fromRoute('<none>'),
            '#suffix' => ' ',
          ];
        }
      }
      $groupes[$categorie ? $categorie->label() : 'Sans catégorie'][] = [
        ['data' => [
          ['#type' => 'link', '#title' => $document->label(), '#url' => $document->toUrl()],
          ['#plain_text' => $document->get('field_description')->isEmpty() ? '' : ' : ' . mb_strimwidth($document->get('field_description')->value, 0, 160, '…')],
        ]],
        ['data' => $fichiers],
        \Drupal::service('date.formatter')->format($document->getChangedTime(), 'custom', 'd/m/Y'),
      ];
    }
    ksort($groupes, SORT_LOCALE_STRING);
    $page = [
      '#cache' => [
        'tags' => ['node_list:document', 'taxonomy_term_list:categorie'],
        'contexts' => ['url.query_args:q', 'user.permissions'],
      ],
      'recherche' => [
        '#type' => 'inline_template',
        '#template' => '<form method="get" class="form-item"><label for="q" class="form-item__label">Rechercher un document</label> <input id="q" name="q" type="search" class="form-text form-element" value="{{ q }}"> <button type="submit" class="button button--primary">Rechercher</button></form>',
        '#context' => ['q' => $cherche],
      ],
    ];
    if ($this->currentUser()->hasPermission('create document content')) {
      $page['ajouter'] = Link::createFromRoute('Ajouter un document', 'node.add', ['node_type' => 'document'], ['attributes' => ['class' => ['button']]])->toRenderable();
    }
    if (!$groupes) {
      $page['vide'] = ['#markup' => '<p>' . ($cherche === '' ? 'Aucun document pour le moment.' : 'Aucun document ne correspond à cette recherche.') . '</p>'];
    }
    foreach ($groupes as $titre => $lignes) {
      $page[] = [
        'titre' => ['#type' => 'html_tag', '#tag' => 'h2', '#value' => htmlspecialchars((string) $titre)],
        'table' => ['#type' => 'table', '#header' => ['Document', 'Fichiers', 'Mis à jour'], '#rows' => $lignes],
      ];
    }
    return $page;
  }

  private function liste(array $liens): array {
    return [
      'liens' => [
        '#type' => 'inline_template',
        '#template' => '{% for l in liens %}<h2><a href="{{ l.url }}">{{ l.titre }}</a></h2><p>{{ l.texte }}</p>{% else %}<p>Aucun formulaire disponible.</p>{% endfor %}',
        '#context' => ['liens' => array_map(fn($l) => ['url' => $l[0]->toString(), 'titre' => $l[1], 'texte' => $l[2]], $liens)],
      ],
    ];
  }

}
