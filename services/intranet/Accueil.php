<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Url;
use Drupal\umrs1144\Controller\Salons;
use Symfony\Component\HttpFoundation\Request;

/**
 * Pages de l'intranet : accueil, documents, demandes.
 */
class Accueil extends ControllerBase {

  public function accueil() {
    // Les salons de la personne, chacun avec son dernier message de discussion ou de forum.
    $moi = (int) $this->currentUser()->id();
    $salons = Salons::mesSalons($moi);
    $base = \Drupal::database();
    $derniers = [];
    if ($salons) {
      $ids = $base->query('SELECT MAX(id) FROM {umrs1144_message} WHERE salon IN (:salons[]) GROUP BY salon', [':salons[]' => array_column($salons, 'id')])->fetchCol();
      $lignes = $ids ? $base->select('umrs1144_message', 'm')->fields('m')->condition('id', $ids, 'IN')->execute()->fetchAllAssoc('salon') : [];
      $comptes = $this->entityTypeManager()->getStorage('user')->loadMultiple(array_unique(array_column($lignes, 'uid')));
      foreach ($lignes as $salon => $l) {
        $texte = $l->titre ?: ($l->body !== '' ? $l->body : 'a partagé un fichier');
        $derniers[$salon] = [
          'nom' => isset($comptes[$l->uid]) ? $comptes[$l->uid]->getDisplayName() : 'Ancien membre',
          'texte' => mb_strimwidth(preg_replace('/\s+/u', ' ', $texte), 0, 90, '…'),
        ];
      }
    }
    foreach ($salons as &$s) {
      $s['dernier'] = $derniers[$s['id']] ?? NULL;
    }
    $nom = (string) $this->currentUser()->getDisplayName();
    return [
      '#theme' => 'umrs1144_accueil',
      '#salons' => $salons,
      // Faux tant que la base n'est pas mise à jour : la page reste utilisable, sans la rubrique des salons.
      '#pret' => Salons::pret(),
      '#prenom' => str_contains($nom, '@') ? '' : strtok($nom, ' '),
      '#cache' => ['max-age' => 0],
      '#outils' => [
        ['icone' => 'dossier', 'url' => Url::fromRoute('umrs1144.documents')->toString(), 'titre' => 'Documents partagés', 'texte' => 'Déposer un fichier ou retrouver un document de l’unité.'],
        ['icone' => 'demande', 'url' => Url::fromRoute('umrs1144.demandes')->toString(), 'titre' => 'Faire une demande', 'texte' => 'Contacter le secrétariat, annoncer une arrivée ou signaler un problème.'],
        ['icone' => 'guide', 'url' => Url::fromRoute('umrs1144.tutoriels')->toString(), 'titre' => 'Tutoriels', 'texte' => 'Prendre en main l’intranet et consulter les guides de l’équipe.'],
        ['icone' => 'calendrier', 'url' => 'https://umr1144.mygrr.net/', 'titre' => 'Réservations', 'texte' => 'Réserver une salle ou un appareil dans GRR.'],
      ],
    ];
  }

  public function tutoriels(): array {
    $categorie = $this->entityTypeManager()->getStorage('taxonomy_term')->load(
      \Drupal::state()->get('umrs1144.categorie_tutoriels', 0)
    );
    $documents = [];
    if ($categorie) {
      $stockage = $this->entityTypeManager()->getStorage('node');
      $ids = $stockage->getQuery()->accessCheck(TRUE)
        ->condition('type', 'document')->condition('status', 1)
        ->condition('field_categorie', $categorie->id())->sort('title')->execute();
      foreach ($stockage->loadMultiple($ids) as $document) {
        $documents[] = $document->toLink()->toRenderable();
      }
    }
    return [
      '#theme' => 'umrs1144_tutoriels',
      '#documents' => $documents,
      '#categorie' => $categorie ? $categorie->label() : '',
      '#partage' => $categorie && $this->entityTypeManager()->getAccessControlHandler('node')->createAccess('document'),
      '#cache' => [
        'tags' => ['node_list:document', 'taxonomy_term_list:categorie'],
        'contexts' => ['user.permissions', 'user.node_grants:view'],
      ],
    ];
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
          $fichiers[] = ['nom' => $element->description ?: $fichier->getFilename(), 'url' => $fichier->createFileUrl()];
        }
      }
      $groupes[$categorie ? $categorie->label() : 'Sans catégorie'][] = [
        'titre' => $document->label(), 'url' => $document->toUrl()->toString(),
        'modifier' => $document->access('update') && $document->hasField('field_diffusion') && $document->field_diffusion->access('edit')
          ? $document->toUrl('edit-form', ['fragment' => 'document-partage'])->toString() : '',
        'description' => mb_strimwidth((string) $document->get('field_description')->value, 0, 160, '…'),
        'fichiers' => $fichiers, 'restreint' => umrs1144_document_restreint($document),
        'date' => \Drupal::service('date.formatter')->format($document->getChangedTime(), 'custom', 'd/m/Y'),
      ];
    }
    ksort($groupes, SORT_LOCALE_STRING);
    return [
      '#theme' => 'umrs1144_documents', '#groupes' => $groupes, '#recherche' => $cherche,
      '#nombre' => array_sum(array_map('count', $groupes)),
      '#partage' => $this->entityTypeManager()->getAccessControlHandler('node')->createAccess('document'),
      '#cache' => [
        'tags' => ['node_list:document', 'taxonomy_term_list:categorie', 'file_list'],
        'contexts' => ['url.query_args:q', 'user.permissions', 'user.node_grants:view'],
      ],
    ];
  }

  private function liste(array $liens): array {
    return [
      'liens' => [
        '#type' => 'inline_template',
        '#template' => '<div class="espace-demandes">{% for l in liens %}<a href="{{ l.url }}"><strong>{{ l.titre }}</strong><small>{{ l.texte }}</small></a>{% else %}<p>Aucun formulaire disponible.</p>{% endfor %}</div>',
        '#context' => ['liens' => array_map(fn($l) => ['url' => $l[0]->toString(), 'titre' => $l[1], 'texte' => $l[2]], $liens)],
      ],
    ];
  }

}
