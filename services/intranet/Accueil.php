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
    // La liste d'accueil utilise seulement les salons du membre et leur état de lecture.
    // Les conversations privées restent dans le rail : l'accueil ne montre que les salons.
    $salons = array_values(array_filter(Salons::mesSalons((int) $this->currentUser()->id()), fn($s) => $s['conversation'] === ''));
    return [
      '#theme' => 'umrs1144_accueil',
      '#fil_actualites' => base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/fil-actualites.json',
      '#attached' => [
        'library' => ['umrs1144/actualites_unite'],
        // Les rendez-vous internes sont transmis avec l’accueil authentifié.
        'drupalSettings' => ['umrsVieUnite' => [
          [
            'date' => '2026-12-17',
            'titre' => 'Fête de Noël de l’unité',
            'texte' => 'Rendez-vous à 9 h en salle QUININE pour les présentations des doctorants, puis à 13 h 15 pour le repas de Noël et le concours de tenues. Escape game à 14 h 30. Repas et jeu sur inscription.',
            'url' => Url::fromRoute('umrs1144.noel_2026')->setAbsolute()->toString(),
            'lien' => 'Voir le programme',
          ],
        ]],
      ],
      '#salons' => $salons,
      // Faux tant que la base n'est pas mise à jour : la page reste utilisable, sans la rubrique des salons.
      '#pret' => Salons::pret(),
      '#cache' => ['max-age' => 0],
      '#outils' => [
        ['icone' => 'annuaire', 'url' => Url::fromRoute('umrs1144.annuaire')->toString(), 'titre' => 'Annuaire', 'texte' => 'Rechercher la fiche d’un membre de l’unité.'],
        ['icone' => 'dossier', 'url' => Url::fromRoute('umrs1144.documents')->toString(), 'titre' => 'Documents partagés', 'texte' => 'Déposer un fichier ou retrouver un document de l’unité.'],
        ['icone' => 'demande', 'url' => Url::fromRoute('umrs1144.demandes')->toString(), 'titre' => 'Faire une demande', 'texte' => 'Contacter le secrétariat, annoncer une arrivée ou signaler un problème.'],
        ['icone' => 'guide', 'url' => Url::fromRoute('umrs1144.tutoriels')->toString(), 'titre' => 'Tutoriels', 'texte' => 'Prendre en main l’intranet et consulter les guides de l’équipe.'],
        ['icone' => 'calendrier', 'url' => 'https://umr1144.mygrr.net/', 'titre' => 'Réservations', 'texte' => 'Réserver une salle ou un appareil dans GRR.'],
        ['icone' => 'envoi', 'url' => 'https://filesender.renater.fr/', 'titre' => 'FileSender RENATER', 'usage' => 'Fichiers volumineux', 'texte' => 'Envoyer des fichiers volumineux avec RENATER.'],
        ['icone' => 'administration', 'url' => 'https://francetransfert.numerique.gouv.fr/', 'titre' => 'Fichier', 'usage' => 'Échanges avec l’État', 'texte' => 'Échanger des fichiers volumineux avec les services de l’État.'],
        // L’entrée du portail initialise la session avant de rediriger vers /my.policy.
        ['icone' => 'assistants', 'url' => 'https://portail.nhds.inserm.fr/', 'titre' => 'Assistants IA Inserm', 'texte' => 'Accéder aux assistants IA du cloud Inserm.'],
        // Portail documentaire de l'Inserm : revues et bases réservées, connexion avec le compte Inserm.
        ['icone' => 'bibliotheque', 'url' => 'https://insermbiblio.inserm.fr/', 'titre' => 'InsermBiblio', 'usage' => 'Revues et bases de données', 'texte' => 'Lire les revues et interroger les bases de données de l’Inserm (compte Inserm).'],
        ['icone' => 'biblio', 'url' => Url::fromRoute('umrs1144.reviewhunter')->toString(), 'titre' => 'ReviewHunter', 'usage' => 'Bibliographie · Windows', 'texte' => 'Découvrir ReviewHunter et télécharger la dernière version pour Windows.'],
      ],
    ];
  }

  public function noel2026(): array {
    return ['#theme' => 'umrs1144_noel_2026'];
  }

  public function reviewHunter(): array {
    return [
      '#theme' => 'umrs1144_reviewhunter',
      '#attached' => ['library' => ['umrs1144/reviewhunter']],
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
