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

  public function confidentialite() {
    $journal = $this->config('dblog.settings');
    return [
      '#theme' => 'umrs1144_confidentialite',
      '#limite' => (int) $journal->get('row_limit'),
      '#cache' => ['tags' => $journal->getCacheTags()],
    ];
  }

  public function accueil() {
    // La liste d'accueil utilise seulement les salons du membre et leur état de lecture.
    // Les conversations privées restent dans le rail : l'accueil ne montre que les salons.
    $salons = array_values(array_filter(Salons::mesSalons((int) $this->currentUser()->id()), fn($s) => $s['conversation'] === ''));
    $q = mb_substr(trim((string) \Drupal::request()->query->get('q', '')), 0, 100);
    $res = ['salons' => [], 'personnes' => [], 'documents' => []];
    if ($q !== '') {
      $recherche = Request::create('/annuaire', 'GET', ['q' => $q]);
      $res['personnes'] = (new Annuaire())->page($recherche)['#membres'];
      $res['salons'] = self::chercherSalons($q, $this->currentUser());
      $res['documents'] = $this->selection($q);
    }
    $ouverts = [];
    foreach (\Drupal\umrs1144\Form\Demandes::liste($this->currentUser(), FALSE, TRUE) as $ligne) {
      $ouverts[] = ['titre' => $ligne['titre'], 'etat' => $ligne['etat'], 'code' => $ligne['code'], 'date' => $ligne['date']];
    }
    // Cartes personnelles, en tête de l’accueil. Une carte vide devient une seule ligne calme.
    $suivi = Url::fromRoute('umrs1144.mes_demandes')->toString();
    $nonlus = array_values(array_filter($salons, fn($s) => $s['nonlus']));
    $cartes = [
      ['cle' => 'salons', 'titre' => 'Salons non lus', 'vide' => 'Vous êtes à jour.',
        'items' => array_map(fn($s) => ['titre' => $s['nom'], 'url' => $s['url'],
          'meta' => $s['nonlus'] === 1 ? '1 message non lu' : ($s['nonlus'] > 99 ? '99+' : $s['nonlus']) . ' messages non lus'], $nonlus)],
      ['cle' => 'partages', 'titre' => 'Partagés avec moi', 'aide' => 'Ces sept derniers jours', 'vide' => 'Aucun nouveau document cette semaine.',
        'lien' => ['url' => Url::fromRoute('umrs1144.documents')->toString(), 'texte' => 'Tous les documents'],
        'items' => array_map(fn($d) => ['titre' => $d['titre'], 'url' => $d['url'], 'meta' => $d['date']], $this->selection(''))],
      ['cle' => 'demandes', 'titre' => 'Mes demandes', 'vide' => 'Aucune demande en attente.',
        'lien' => ['url' => $suivi, 'texte' => 'Suivre mes demandes'],
        'vide_lien' => ['url' => Url::fromRoute('umrs1144.demandes')->toString(), 'texte' => 'Faire une demande'],
        'items' => array_map(fn($d) => ['titre' => $d['titre'], 'url' => $suivi, 'etat' => $d['etat'], 'code' => $d['code'], 'meta' => $d['date']], $ouverts)],
    ];
    // Salutation : le prénom (premier mot du nom affiché), jamais une adresse ; la date du jour à Paris.
    $nom = trim((string) $this->currentUser()->getDisplayName());
    $prenom = str_contains($nom, '@') ? '' : explode(' ', $nom)[0];
    $jour = new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris'));
    return [
      '#theme' => 'umrs1144_accueil',
      '#salut' => ['prenom' => $prenom, 'date' => self::dateLongue($jour), 'iso' => $jour->format('Y-m-d')],
      '#fil_actualites' => base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/fil-actualites.json',
      '#attached' => [
        'library' => ['umrs1144/actualites_unite'],
        // Les rendez-vous internes sont transmis avec l’accueil authentifié.
        'drupalSettings' => ['umrsVieUnite' => array_values(\Drupal\umrs1144\Form\Evenements::liste())],
      ],
      '#frequentation' => \Drupal\umrs1144\Form\Demandes::acces($this->currentUser())->isAllowed(),
      '#gerer' => Salons::moderateur($this->currentUser()),
      '#salons' => $salons,
      '#perso' => ['q' => $q, 'resultats' => $res],
      '#cartes' => $cartes,
      // Faux tant que la base n'est pas mise à jour : la page reste utilisable, sans la rubrique des salons.
      '#pret' => Salons::pret(),
      '#cache' => ['max-age' => 0],
      '#outils' => [
        ['groupe' => 'unite', 'icone' => 'annuaire', 'url' => Url::fromRoute('umrs1144.annuaire')->toString(), 'titre' => 'Annuaire', 'texte' => 'Rechercher la fiche d’un membre de l’unité.'],
        ['groupe' => 'unite', 'icone' => 'dossier', 'url' => Url::fromRoute('umrs1144.documents')->toString(), 'titre' => 'Documents partagés', 'texte' => 'Déposer un fichier ou retrouver un document de l’unité.'],
        ['groupe' => 'unite', 'icone' => 'demande', 'url' => Url::fromRoute('umrs1144.demandes')->toString(), 'titre' => 'Faire une demande', 'texte' => 'Contacter le secrétariat, annoncer une arrivée ou signaler un problème.'],
        ['groupe' => 'unite', 'icone' => 'guide', 'url' => Url::fromRoute('umrs1144.tutoriels')->toString(), 'titre' => 'Tutoriels', 'texte' => 'Prendre en main l’intranet et consulter les guides de l’équipe.'],
        ['groupe' => 'externe', 'icone' => 'calendrier', 'url' => 'https://umr1144.mygrr.net/', 'titre' => 'Réservations', 'texte' => 'Réserver une salle ou un appareil dans GRR.'],
        ['groupe' => 'externe', 'icone' => 'envoi', 'url' => 'https://filesender.renater.fr/', 'titre' => 'FileSender RENATER', 'usage' => 'Fichiers volumineux', 'texte' => 'Envoyer des fichiers volumineux avec RENATER.'],
        ['groupe' => 'externe', 'icone' => 'administration', 'url' => 'https://francetransfert.numerique.gouv.fr/', 'titre' => 'France Transfert', 'usage' => 'Échanges avec l’État', 'texte' => 'Échanger des fichiers volumineux avec les services de l’État.'],
        // L’entrée du portail initialise la session avant de rediriger vers /my.policy.
        ['groupe' => 'externe', 'icone' => 'assistants', 'url' => 'https://portail.nhds.inserm.fr/', 'titre' => 'Assistants IA Inserm', 'texte' => 'Accéder aux assistants IA du cloud Inserm.'],
        // Portail documentaire de l'Inserm : revues et bases réservées, connexion avec le compte Inserm.
        ['groupe' => 'externe', 'icone' => 'bibliotheque', 'url' => 'https://insermbiblio.inserm.fr/', 'titre' => 'InsermBiblio', 'usage' => 'Revues et bases de données', 'texte' => 'Lire les revues et interroger les bases de données de l’Inserm (compte Inserm).'],
        ['groupe' => 'unite', 'icone' => 'biblio', 'url' => Url::fromRoute('umrs1144.reviewhunter')->toString(), 'titre' => 'ReviewHunter', 'usage' => 'Bibliographie · Windows', 'texte' => 'Découvrir ReviewHunter et télécharger la dernière version pour Windows.'],
      ],
    ];
  }

  /** « vendredi 18 décembre 2026 », sans dépendre des traductions importées. */
  public static function dateLongue(\DateTimeInterface $date): string {
    $jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    $mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    $numero = (int) $date->format('j');
    return $jours[(int) $date->format('w')] . ' ' . ($numero === 1 ? '1er' : $numero) . ' ' . $mois[(int) $date->format('n') - 1] . ' ' . $date->format('Y');
  }

  /** Une adhésion effective est exigée, même pour les gestionnaires. Aucune conversation. */
  public static function chercherSalons(string $q, \Drupal\Core\Session\AccountInterface $compte): array {
    if (!$compte->isAuthenticated() || !$q || !Salons::conversationsPretes()) {
      return [];
    }
    $db = \Drupal::database();
    $mot = '%' . $db->escapeLike($q) . '%';
    $req = $db->select('umrs1144_salon', 's');
    $req->innerJoin('umrs1144_membre', 'a', 's.id = a.salon AND a.uid = :moi', [':moi' => $compte->id()]);
    $messages = $db->select('umrs1144_message', 'm')->fields('m', ['id'])->where('m.salon = s.id');
    $messages->condition($messages->orConditionGroup()->condition('m.body', $mot, 'LIKE')->condition('m.titre', $mot, 'LIKE'));
    $req->fields('s')->isNull('s.conversation')->condition($req->orConditionGroup()->condition('s.nom', $mot, 'LIKE')->exists($messages));
    $liste = [];
    foreach ($req->orderBy('s.nom')->execute() as $s) {
      if (Salons::peutLire($s, $compte)) {
        $liste[] = ['nom' => $s->nom, 'id' => $s->id];
      }
    }
    return $liste;
  }

  private function selection(string $q): array {
    $stock = $this->entityTypeManager()->getStorage('node');
    $req = $stock->getQuery()->accessCheck(TRUE)->condition('type', 'document')->condition('status', 1);
    $limite = time() - 7 * 86400;
    if ($q !== '') {
      $req->condition($req->orConditionGroup()->condition('title', $q, 'CONTAINS')
        ->condition('field_description', $q, 'CONTAINS')->condition('field_fichiers.entity.filename', $q, 'CONTAINS'));
    }
    else {
      $req->condition('changed', $limite, '>=')->condition('uid', $this->currentUser()->id(), '<>');
    }
    $liste = [];
    foreach ($stock->loadMultiple($req->sort('changed', 'DESC')->execute()) as $doc) {
      if (!$doc->access('view')) {
        continue;
      }
      $partage = \Drupal::keyValue('umrs1144.partages')->get($doc->id(), []);
      $date = $partage[$this->currentUser()->id()] ?? $partage['groupe'] ?? $doc->getCreatedTime();
      if ($q === '' && ($date < $limite || ($doc->field_diffusion->value === 'choix'
          && !in_array((int) $this->currentUser()->id(), umrs1144_lecteurs_document($doc), TRUE))
          || (umrs1144_equipe_document($doc) && umrs1144_equipe_document($doc) !== Annuaire::equipe((int) $this->currentUser()->id())))) {
        continue;
      }
      $liste[] = ['titre' => $doc->label(), 'url' => $doc->toUrl()->toString(), 'date' => date('d/m/Y', (int) $date)];
    }
    return $liste;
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
    $liens = [[Url::fromRoute('umrs1144.mes_demandes'), 'Mes demandes', 'Consulter mes envois et leur état d’avancement.']];
    if (\Drupal\umrs1144\Form\Demandes::acces($this->currentUser())->isAllowed()) {
      $liens[] = [Url::fromRoute('umrs1144.suivi'), 'Suivi du secrétariat', 'Traiter les demandes des membres.'];
    }
    foreach ($this->entityTypeManager()->getStorage('webform')->loadMultiple() as $formulaire) {
      if ($formulaire->isOpen() && !$formulaire->isTemplate() && $formulaire->access('submission_create')) {
        $liens[] = [$formulaire->toUrl(), $formulaire->label(), strip_tags((string) $formulaire->getDescription())];
      }
    }
    return $this->liste($liens) + ['#cache' => ['tags' => ['config:webform_list'], 'contexts' => ['user.roles', 'user.permissions']]];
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
    $tri = $requete->query->get('tri') === 'date' ? 'date' : 'titre';
    if ($tri === 'date') {
      $ids->sort('changed', 'DESC');
    }
    $groupes = [];
    foreach ($stockage->loadMultiple($ids->sort('title')->execute()) as $document) {
      if (!$document->access('view')) {
        continue;
      }
      $categorie = $document->get('field_categorie')->entity;
      $fichiers = [];
      foreach ($document->get('field_fichiers') as $element) {
        if ($fichier = $element->entity) {
          $fichiers[] = ['nom' => $element->description ?: $fichier->getFilename(), 'url' => $fichier->createFileUrl()];
        }
      }
      $groupes[$tri === 'date' ? 'Dernières mises à jour' : ($categorie ? $categorie->label() : 'Sans catégorie')][] = [
        'titre' => $document->label(), 'url' => $document->toUrl()->toString(),
        'auteur' => $document->getOwner()?->getDisplayName() ?: 'Ancien membre',
        'equipe' => umrs1144_equipe_document($document),
        'modifier' => $document->access('update') && $document->hasField('field_diffusion') && $document->field_diffusion->access('edit')
          ? $document->toUrl('edit-form', ['fragment' => 'document-partage'])->toString() : '',
        'description' => mb_strimwidth((string) $document->get('field_description')->value, 0, 160, '…'),
        'fichiers' => $fichiers, 'restreint' => umrs1144_document_restreint($document),
        'date' => \Drupal::service('date.formatter')->format($document->getChangedTime(), 'custom', 'd/m/Y'),
      ];
    }
    ksort($groupes, SORT_LOCALE_STRING);
    return [
      '#theme' => 'umrs1144_documents', '#tri' => $tri, '#groupes' => $groupes, '#recherche' => $cherche,
      '#nombre' => array_sum(array_map('count', $groupes)),
      '#partage' => $this->entityTypeManager()->getAccessControlHandler('node')->createAccess('document'),
      '#cache' => [
        'tags' => ['node_list:document', 'taxonomy_term_list:categorie', 'file_list', 'user_list'],
        'contexts' => ['url.query_args:q', 'url.query_args:tri', 'user.permissions', 'user.node_grants:view'],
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
