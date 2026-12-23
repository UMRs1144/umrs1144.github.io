<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\CsrfRequestHeaderAccessCheck;
use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Url;
use Drupal\umrs1144\ConflitException;
use Drupal\umrs1144\Depot;
use Drupal\umrs1144\PagePublique;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * « Mon équipe » : les chefs d'équipe modifient la page de leur équipe sur le site public, les fiches et
 * biographies de leurs membres, leurs photos et illustrations, avec un aperçu de la vraie page, puis publient.
 *
 * Sécurité : seuls les champs listés ci-dessous sont modifiables ; une fiche n'est accessible que si elle appartient
 * à l'équipe ; les textes ne peuvent contenir ni HTML ni lien javascript (le générateur du site conserve le HTML
 * des textes, il faut donc l'arrêter ici) ; les images sont des JPEG nommés par le serveur.
 */
final class Equipe extends ControllerBase {

  const NB_EQUIPES = 5;

  /** Catégories du site (scripts/build_site.py, CATEGORIES). */
  const CATEGORIES = [
    'permanent' => 'Personnel permanent', 'non-permanent' => 'Personnel non permanent', 'doctorant' => 'Doctorat en cours',
    'postdoc' => 'Post-doctorat', 'etudiant' => 'Étudiant ou étudiante', 'stagiaire' => 'Stagiaire', 'these-soutenue' => 'Thèse soutenue',
    'doctorat-annonce' => 'Arrivée en doctorat annoncée',
  ];

  /** Groupes de la page d'équipe (scripts/build_site.py, TEAM_ROLES), dans l'ordre d'affichage. */
  const ROLES = [
    'chef' => ['Chef d\'équipe', 'Chefs d\'équipe'],
    'hospitalo-universitaire' => ['Praticien hospitalier et enseignant-chercheur', 'Praticiens hospitaliers et enseignants-chercheurs'],
    'chercheur' => ['Chercheur', 'Chercheurs'],
    'enseignant-chercheur' => ['Enseignant-chercheur', 'Enseignants-chercheurs'],
    'praticien' => ['Praticien hospitalier', 'Praticiens hospitaliers'],
    'ingenieur-technicien' => ['Technicien ou ingénieur', 'Techniciens et ingénieurs'],
    'these-soutenue' => ['Thèse soutenue', 'Thèses soutenues'],
    'doctorat-annonce' => ['Arrivée en doctorat annoncée', 'Arrivées en doctorat annoncées'], 'doctorant' => ['Doctorant', 'Doctorants'],
    'etudiant' => ['Étudiant', 'Étudiants'], 'stagiaire' => ['Stagiaire', 'Stagiaires'],
    'gestionnaire' => ['Gestionnaire', 'Gestionnaires'], 'autre' => ['Autre membre', 'Autres membres'],
  ];

  const GRADES = ['PU-PH', 'MCU-PH', 'PR', 'MCF', 'DR', 'CR', 'PH', 'AHU', 'CCA', 'Postdoc', 'IR', 'IE', 'AI', 'ASI', 'TCH'];

  /** Champs d'une fiche membre modifiables depuis l'intranet => longueur maximale. */
  const CHAMPS_MEMBRE = [
    'prenom' => 60, 'nom' => 80, 'grade' => 40, 'categorie' => 20, 'role_equipe' => 30, 'fonction' => 200,
    'site' => 200, 'email' => 120, 'orcid' => 19, 'presentation' => 8000, 'presentation_en' => 8000, 'photo' => 200,
  ];

  private const REFERENCE = '~^https://(?:pubmed\.ncbi\.nlm\.nih\.gov/[1-9][0-9]{0,8}/?|doi\.org/10\.[0-9]{4,9}/[^\s<>"\\\\]+)$~iD';

  /** Champs simples de la fiche d'équipe => longueur maximale (axes, diaporama, listes : traités à part). */
  const CHAMPS_EQUIPE = ['titre' => 220, 'resume' => 700, 'presentation' => 10000, 'illustration' => 200, 'logo' => 200,
    'texte_question_fr' => 700, 'texte_question_en' => 700];

  /** Rubriques des actualités proposées aux équipes (filtres de la page Actualités du site). */
  const CATEGORIES_ACTU = ['Vie de l’unité', 'Résultats', 'Offre de stage', 'Congrès scientifiques', 'Appels d’offres', 'Publications et médias', 'Annonce', 'Hommage'];

  /** Champs texte d'une actualité => [longueur maximale, une seule ligne]. */
  const CHAMPS_ACTU = [
    'titre' => [200, TRUE], 'titre_en' => [200, TRUE], 'resume_en' => [400, TRUE], 'auteurs' => [300, TRUE],
    'alt_accueil' => [200, TRUE], 'alt_accueil_en' => [200, TRUE],
    'reseau' => [10, TRUE], 'libelle_reseau' => [90, TRUE], 'libelle_reseau_en' => [90, TRUE],
    'type_travail' => [20, TRUE], 'date_en_ligne' => [10, TRUE], 'relations' => [20, TRUE],
    'nature_image' => [20, TRUE], 'nature_accueil' => [20, TRUE], 'complements' => [10, TRUE],
    'credit_article' => [200, TRUE], 'limites' => [600, TRUE], 'limites_en' => [600, TRUE],
    'suite' => [400, TRUE], 'suite_en' => [400, TRUE],
    'legende' => [400, TRUE], 'legende_en' => [400, TRUE], 'credit_image' => [200, TRUE],
    'alt_en' => [200, TRUE], 'corps_en' => [15000, FALSE], 'revue_article' => [200, TRUE],
    'lien_article' => [500, TRUE], 'alt' => [200, TRUE], 'resume' => [400, TRUE], 'corps' => [15000, FALSE],
  ];

  const IMAGE_MAX = 4 * 1024 * 1024;

  // ------------------------------------------------------------------------------------------------ Droits

  private static function toutes(AccountInterface $compte): bool {
    return $compte->hasPermission('modifier toutes les equipes') || Unite::peutModifier($compte);
  }

  public static function accesEtudes(AccountInterface $account, $num): AccessResult {
    return self::accesDelegation($account, $num)->orIf(Unite::acces($account));
  }

  /** Équipes que la personne peut modifier (toutes pour un administrateur). */
  public static function equipesDe(AccountInterface $compte): array {
    if (self::toutes($compte)) {
      return range(1, self::NB_EQUIPES);
    }
    $base = \Drupal::database();
    if (!$base->schema()->tableExists('umrs1144_chef')) {
      return [];
    }
    $equipes = $base->select('umrs1144_chef', 'c')->fields('c', ['equipe'])->condition('uid', $compte->id());
    if ($base->schema()->tableExists('umrs1144_delegue')) {
      $equipes->union($base->select('umrs1144_delegue', 'd')->fields('d', ['equipe'])->condition('uid', $compte->id()));
    }
    $numeros = array_unique(array_map('intval', $equipes->execute()->fetchCol()));
    sort($numeros);
    return $numeros;
  }

  public static function estChef(AccountInterface $account, int $num): bool {
    return (bool) \Drupal::database()->select('umrs1144_chef', 'c')->condition('uid', $account->id())
      ->condition('equipe', $num)->countQuery()->execute()->fetchField();
  }

  public static function accesDelegation(AccountInterface $account, $num): AccessResult {
    return AccessResult::allowedIf($account->isAuthenticated() && in_array((int) $num, range(1, self::NB_EQUIPES), TRUE)
      && ($account->hasPermission('administer users') || self::estChef($account, (int) $num)))->setCacheMaxAge(0);
  }

  public static function accesListe(AccountInterface $account): AccessResult {
    return AccessResult::allowedIf($account->isAuthenticated() && self::equipesDe($account))->setCacheMaxAge(0);
  }

  public static function accesEquipe(AccountInterface $account, $num = 0): AccessResult {
    return AccessResult::allowedIf($account->isAuthenticated() && in_array((int) $num, self::equipesDe($account), TRUE))->setCacheMaxAge(0);
  }

  // ------------------------------------------------------------------------------------------------ Pages

  /** Choix de l'équipe (ouvre directement l'éditeur s'il n'y en a qu'une). */
  public function liste() {
    $equipes = self::equipesDe($this->currentUser());
    if (count($equipes) === 1) {
      return new RedirectResponse(Url::fromRoute('umrs1144.equipe', ['num' => $equipes[0]])->toString());
    }
    $dossier = \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/equipes';
    $catalogue = json_decode(file_get_contents(\Drupal::root() . '/' . $dossier . '/catalogue.json'), TRUE, 512, JSON_THROW_ON_ERROR);
    $choix = [];
    foreach ($equipes as $num) {
      $fiche = $catalogue[$num] ?? [];
      $choix[] = [
        'num' => $num,
        'titre' => $fiche['titre'] ?? '',
        'image' => isset($fiche['image']) ? base_path() . $dossier . '/' . $fiche['image'] : NULL,
        'url' => Url::fromRoute('umrs1144.equipe', ['num' => $num])->toString(),
      ];
    }
    return [
      '#theme' => 'umrs1144_equipes',
      '#equipes' => $choix,
      '#cache' => ['max-age' => 0],
    ];
  }

  /** L'éditeur (tout est ensuite chargé par interface/equipe.js). */
  public function editeur($num) {
    $num = (int) $num;
    $compte = $this->currentUser();
    return [
      '#theme' => 'umrs1144_equipe',
      '#num' => $num,
      '#publication' => Depot::configure(),
      '#fiches' => $num && (self::toutes($compte) || self::estChef($compte, $num)),
      '#delegation' => self::accesDelegation($compte, $num)->isAllowed() ? Url::fromRoute('umrs1144.equipe_delegation', ['num' => $num])->toString() : NULL,
      '#cache' => ['max-age' => 0],
      '#attached' => [
        'library' => ['umrs1144/equipe'],
        'drupalSettings' => ['umrsEquipe' => [
          'num' => $num,
          'uid' => $compte->id(),
          'jeton' => \Drupal::csrfToken()->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
          'donnees' => ($num ? Url::fromRoute('umrs1144.equipe_donnees', ['num' => $num]) : Url::fromRoute('umrs1144.unite_actualites_donnees'))->toString(),
          'page' => Url::fromRoute('umrs1144.equipe_page')->toString(),
          'publier' => ($num ? Url::fromRoute('umrs1144.equipe_publier', ['num' => $num]) : Url::fromRoute('umrs1144.unite_actualites_publier'))->toString(),
          'etat' => Url::fromRoute('umrs1144.equipe_etat')->toString(),
          'publication' => Depot::configure(),
          'site' => Depot::SITE,
          'planches' => file_get_contents(dirname(__DIR__, 2) . '/interface/equipes/planches.svg.html'),
          'modelePortrait' => base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/pico/visage.bin',
          'auteur' => (string) $compte->getDisplayName(),
          'categories' => self::CATEGORIES,
          'roles' => self::ROLES,
          'grades' => self::GRADES,
          'categoriesActu' => self::CATEGORIES_ACTU,
          'modeleFocus' => trim(file_get_contents(dirname(__DIR__, 2) . '/interface/resultat.html')),
          'modeleLecture' => trim(file_get_contents(dirname(__DIR__, 2) . '/interface/lecture.html')),
          'modeleQuestion' => trim(file_get_contents(dirname(__DIR__, 2) . '/interface/question.html')),
        ]],
      ],
    ];
  }

  // ------------------------------------------------------------------------------------------------ Données

  private function autorise(int $num): bool {
    return $num ? self::accesEquipe($this->currentUser(), $num)->isAllowed() : Unite::peutModifier($this->currentUser());
  }

  /**
   * Contenu de l'équipe au dernier commit : fiche d'équipe, fiches complètes de ses membres, liste légère des autres
   * membres (liens des responsables d'axe), actualités.
   */
  public function donnees($num): JsonResponse {
    $num = (int) $num;
    if (!$this->autorise($num)) {
      return new JsonResponse(['erreur' => 'Accès refusé.'], 403);
    }
    try {
      $commit = Depot::tete();
      // Même instantané que les fiches. Ne pas transmettre les coordonnées des
      // autres équipes pour prévisualiser une adresse en cours de saisie.
      [$referentiel] = Depot::source($commit, 'content/adresses.json');
      $adresses = json_decode($referentiel, TRUE)['adresses'] ?? NULL;
      if (!is_array($adresses) || array_filter($adresses, 'is_string') !== $adresses) {
        throw new \RuntimeException('Référentiel des contacts publics illisible.');
      }
      [$source] = Depot::source($commit, 'content/science-ouverte.json');
      $science = json_decode($source, TRUE, 64, JSON_THROW_ON_ERROR)['science'];
      $accueil = $questions = [];
      foreach (['fr', 'en'] as $langue) {
        [$source] = Depot::source($commit, "content/accueil-$langue.json");
        $accueil[$langue] = json_decode($source, TRUE, 64, JSON_THROW_ON_ERROR);
        if ($num) {
          $suffixe = $langue === 'fr' ? '' : '-en';
          [$source] = Depot::source($commit, "content/questions-equipes$suffixe.json");
          $questions[$langue] = json_decode($source, TRUE, 64, JSON_THROW_ON_ERROR)[$num] ?? '';
        }
      }
      if ($num) {
        [$source] = Depot::source($commit, 'content/teams-en.json');
        $questions['resume_en'] = json_decode($source, TRUE, 64, JSON_THROW_ON_ERROR)[$num]['summary'] ?? '';
      }
      $equipes = $num ? Depot::dossier($commit, 'content/equipes') : [];
      $membres = Depot::dossier($commit, 'content/membres');
      $actualites = Depot::dossier($commit, 'content/actualites');
      $chemins = ["content/equipes/equipe-$num.json" => $equipes["equipe-$num.json"] ?? ''];
      // Toutes les actualités : l'aperçu montre la page Actualités entière ; seules celles de l'équipe sont modifiables.
      foreach ($actualites as $nom => $empreinte) {
        if (str_ends_with($nom, '.json')) {
          $chemins['content/actualites/' . $nom] = $empreinte;
        }
      }
      foreach ($membres as $nom => $empreinte) {
        if (str_ends_with($nom, '.json')) {
          $chemins['content/membres/' . $nom] = $empreinte;
        }
      }
      $fiches = Depot::lireJson($commit, array_filter($chemins));
    }
    catch (\RuntimeException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 502, ['Cache-Control' => 'no-store']);
    }
    // Les routes Unité utilisent zéro pour les fiches et actualités sans équipe.
    $equipe = $num ? ($fiches["content/equipes/equipe-$num.json"] ?? NULL) : ['titre' => 'Actualités et fiches hors équipe'];
    if (!$equipe) {
      return new JsonResponse(['erreur' => "Fiche de l'équipe $num introuvable."], 404);
    }
    $editeFiches = self::toutes($this->currentUser()) || ($num && self::estChef($this->currentUser(), $num));
    $equipeMembres = [];
    $annuaire = [];
    $actus = [];
    $jour = (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('Y-m-d');
    foreach ($fiches as $chemin => $fiche) {
      if (str_starts_with($chemin, 'content/actualites/')) {
        $modifiable = (string) ($fiche['equipe'] ?? '') === ($num ? (string) $num : '');
        $date = ($fiche['date_publication'] ?? '') ?: ($fiche['date'] ?? '');
        if (!$modifiable && (($fiche['statut'] ?? 'publié') !== 'publié' || substr($date, 0, 10) > $jour)) {
          continue;
        }
        $actus[] = ['id' => basename($chemin, '.json'), 'sha' => $chemins[$chemin], 'fiche' => $fiche, 'modifiable' => $modifiable];
        continue;
      }
      if (!str_starts_with($chemin, 'content/membres/')) {
        continue;
      }
      $id = basename($chemin, '.json');
      $annuaire[] = ['id' => $id, 'prenom' => (string) ($fiche['prenom'] ?? ''), 'nom' => (string) ($fiche['nom'] ?? ''), 'equipe' => (string) ($fiche['equipe'] ?? '')];
      if ((string) ($fiche['equipe'] ?? '') === ($num ? (string) $num : '')) {
        if (!$editeFiches) {
          // L’aperçu d’une page déléguée ne nécessite aucun champ de rédaction individuelle.
          $fiche = array_intersect_key($fiche, array_flip(['nom', 'prenom', 'nom_affiche', 'grade', 'libelle_grade',
            'categorie', 'role_equipe', 'equipe', 'fonction', 'site', 'photo', 'orcid', 'email']));
          if (!in_array($fiche['email'] ?? '', $adresses, TRUE)) {
            unset($fiche['email']);
          }
        }
        $equipeMembres[] = ['id' => $id, 'sha' => $chemins[$chemin], 'fiche' => $fiche];
      }
    }
    return new JsonResponse([
      'commit' => $commit,
      'equipe' => ['sha' => $chemins["content/equipes/equipe-$num.json"] ?? '', 'fiche' => $equipe],
      'membres' => $equipeMembres,
      'contactsPublics' => array_values(array_map(static fn($adresse) => hash('sha256', $adresse), $adresses)),
      'annuaire' => $annuaire,
      'actualites' => $actus, 'accueil' => $accueil, 'questions' => $questions, 'science' => $science,
    ], 200, ['Cache-Control' => 'no-store']);
  }

  /** Page publique servie à l'aperçu : pages d'équipe et de membre, et le jeu d'icônes du site (intégré à l'aperçu). */
  public function page(Request $requete): Response {
    $chemin = (string) $requete->query->get('chemin', '');
    // Le navigateur a besoin d’une image de même origine pour recadrer un portrait public.
    if (preg_match('#^assets/img/membres/[a-zA-Z0-9_-]{1,120}\.(?:jpe?g|png|webp)$#iD', $chemin)) {
      $image = Depot::pagePublique($chemin);
      $info = @getimagesizefromstring($image);
      if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], TRUE) || strlen($image) > self::IMAGE_MAX) {
        return new Response('', 404);
      }
      return new Response($image, 200, ['Content-Type' => $info['mime'], 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }
    if ($chemin !== 'assets/data/sources-focus.json' && !preg_match('#^((equipe-[1-9]|index|en|actualites|membres|membres/[a-z0-9-]{1,90})\.html|assets/img/navigation\.svg)$#', $chemin)) {
      return new Response('', 404);
    }
    $html = Depot::pagePublique($chemin);
    return new Response($html, $html === '' ? 404 : 200, ['Content-Type' => 'text/plain; charset=utf-8', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
  }

  /** Avancement de la publication d'un commit. */
  public function etat(Request $requete): JsonResponse {
    $commit = (string) $requete->query->get('commit', '');
    if (!preg_match('/^[0-9a-f]{40}$/', $commit)) {
      return new JsonResponse(['erreur' => 'Commit inconnu.'], 400);
    }
    try {
      return new JsonResponse(Depot::etat($commit), 200, ['Cache-Control' => 'no-store']);
    }
    catch (\RuntimeException $e) {
      return new JsonResponse(['etat' => 'inconnu', 'erreur' => $e->getMessage()], 200, ['Cache-Control' => 'no-store']);
    }
  }

  // ------------------------------------------------------------------------------------------------ Publication

  /**
   * Corps JSON attendu :
   *   commit : commit lu par l'éditeur ;
   *   equipe : {sha, fiche} ou null si inchangée ;
   *   membres : [{id, sha, fiche}] modifiés (id vide et sha vide pour un nouveau membre) ;
   *   retirer : [{id, sha}] ;
   *   actualites : [{id, sha, fiche}] modifiées (id et sha vides pour une nouvelle) ; retirer_actualites : [{id, sha}] ;
   *   images : {clé « nouvelle:xxxx » => JPEG en base64}, clés utilisées à la place des chemins dans les fiches.
   */
  public function publier(Request $requete, $num): JsonResponse {
    $num = (int) $num;
    if (!$this->autorise($num)) {
      return new JsonResponse(['erreur' => 'Accès refusé.'], 403);
    }
    $corps = json_decode((string) $requete->getContent(), TRUE);
    if (!is_array($corps)) {
      return new JsonResponse(['erreur' => 'Requête illisible.'], 400);
    }
    try {
      if (array_diff_key($corps, array_flip(['commit', 'equipe', 'membres', 'retirer', 'actualites', 'retirer_actualites', 'images']))) {
        throw new \InvalidArgumentException('Champ hors du périmètre de cet éditeur.');
      }
      if (!$num && !empty($corps['equipe'])) {
        throw new \InvalidArgumentException('Ouvrez « Mon équipe » pour modifier une équipe.');
      }
      if ((!empty($corps['membres']) || !empty($corps['retirer'])) && !self::toutes($this->currentUser())
          && !self::estChef($this->currentUser(), $num)) {
        return new JsonResponse(['erreur' => 'La délégation concerne uniquement la page d’équipe.'], 403);
      }
      [$ecrire, $images, $supprimer, $attendus, $resume] = $this->preparer($num, $corps);
      if (!$ecrire && !$supprimer) {
        return new JsonResponse(['erreur' => 'Aucune modification à publier.'], 400);
      }
      $auteur = (string) $this->currentUser()->getDisplayName();
      $message = $num ? "Intranet : équipe $num mise à jour" : 'Intranet : fiches et actualités de l’unité';
      $commit = Depot::enregistrer($ecrire, $images, $supprimer, $attendus, $message);
      \Drupal::logger('umrs1144')->notice('Équipe @n publiée par @a (@c) : @r', ['@n' => $num, '@a' => $auteur, '@c' => substr($commit, 0, 7), '@r' => implode(' ; ', $resume)]);
      return new JsonResponse(['ok' => TRUE, 'commit' => $commit, 'resume' => $resume], 200, ['Cache-Control' => 'no-store']);
    }
    catch (ConflitException $e) {
      return new JsonResponse(['erreur' => $e->getMessage(), 'conflit' => TRUE], 409);
    }
    catch (\InvalidArgumentException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 422);
    }
    catch (\RuntimeException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 502);
    }
  }

  /**
   * Vérifie la demande contre le dépôt et prépare le commit : [écrire, images, supprimer, attendus, résumé].
   */
  private function preparer(int $num, array $corps): array {
    $commit = (string) ($corps['commit'] ?? '');
    if (!preg_match('/^[0-9a-f]{40}$/', $commit)) {
      throw new \InvalidArgumentException('Version de référence manquante : rechargez la page.');
    }
    // État de référence : celui que l'éditeur a lu (Depot::enregistrer vérifie ensuite qu'il est toujours à jour).
    $listeMembres = $num || !empty($corps['membres']) || !empty($corps['retirer']) ? Depot::dossier($commit, 'content/membres') : [];
    $listeEquipes = $num ? Depot::dossier($commit, 'content/equipes') : [];
    $cheminEquipe = "content/equipes/equipe-$num.json";
    $ecrire = $supprimer = $attendus = $resume = [];

    // Images envoyées : JPEG uniquement, nommés par le serveur.
    $images = [];
    $nouvelles = [];
    foreach ((array) ($corps['images'] ?? []) as $cle => $base64) {
      if (!preg_match('/^nouvelle:[a-z0-9]{6,20}$/', (string) $cle) || count($nouvelles) >= 20) {
        throw new \InvalidArgumentException('Image non reconnue.');
      }
      $octets = base64_decode((string) $base64, TRUE);
      $info = $octets === FALSE ? FALSE : @getimagesizefromstring($octets);
      if (!$info || $info[2] !== IMAGETYPE_JPEG || strlen($octets) > self::IMAGE_MAX || $info[0] > 4000 || $info[1] > 4000) {
        throw new \InvalidArgumentException('Une image n’est pas un JPEG valide de 4 Mo au plus.');
      }
      $nouvelles[(string) $cle] = $octets;
    }
    $utilisees = [];
    $image = function ($valeur, array $permises, string $dossier, string $prefixe, string $champ, bool $illustration = FALSE) use (&$nouvelles, &$images, &$utilisees) {
      $valeur = trim((string) $valeur);
      if ($valeur === '' || in_array($valeur, $permises, TRUE)) {
        return $valeur;
      }
      if (isset($utilisees[$prefixe][$valeur])) {
        return $utilisees[$prefixe][$valeur];
      }
      if (!isset($nouvelles[$valeur])) {
        throw new \InvalidArgumentException("$champ : image inconnue.");
      }
      $contenu = ($illustration || $dossier === 'assets/img/membres') ? self::pixels($nouvelles[$valeur], FALSE) : $nouvelles[$valeur];
      $chemin = "$dossier/$prefixe-" . substr(hash('sha256', $contenu), 0, 10) . '.jpg';
      $images[$chemin] = $contenu;
      return $utilisees[$prefixe][$valeur] = $chemin;
    };

    // ------------------------------------------------------------ Fiche d'équipe
    if (!empty($corps['equipe']['fiche'])) {
      $actuelle = Depot::lireJson($commit, [$cheminEquipe => $listeEquipes["equipe-$num.json"] ?? ''])[$cheminEquipe] ?? NULL;
      if (!$actuelle || ($corps['equipe']['sha'] ?? '') !== ($listeEquipes["equipe-$num.json"] ?? '')) {
        throw new ConflitException($cheminEquipe);
      }
      $f = (array) $corps['equipe']['fiche'];
      $autorises = self::CHAMPS_EQUIPE + array_flip(['financements', 'calendrier', 'illustrations', 'axes',
        'mots_cles', 'services', 'diaporama', 'visuel_question', 'scene_equipe', 'focus_question',
        'affichage_question', 'liens_question', 'parcours_question', 'ressources_ouvertes']);
      if (array_diff_key($f, $autorises)) {
        throw new \InvalidArgumentException('Champ non modifiable dans la page de cette équipe.');
      }
      $nouvelle = $actuelle;
      foreach (self::CHAMPS_EQUIPE as $champ => $max) {
        if (array_key_exists($champ, $f)) {
          $nouvelle[$champ] = self::texte($f[$champ], $max, "Équipe : $champ", !in_array($champ, ['presentation', 'resume'], TRUE));
        }
      }
      if (trim($nouvelle['titre'] ?? '') === '') {
        throw new \InvalidArgumentException('Le titre de l’équipe est obligatoire.');
      }
      // Images de la fiche : déjà présentes dans la fiche, ou nouvelles.
      $dejaLa = array_filter(array_merge([$actuelle['illustration'] ?? '', $actuelle['logo'] ?? ''], array_column($actuelle['diaporama'] ?? [], 'image')));
      $nouvelle['illustration'] = $image($nouvelle['illustration'] ?? '', $dejaLa, 'assets/img/equipes', "equipe-$num-carte", 'Illustration');
      if ($nouvelle['illustration'] === '') {
        throw new \InvalidArgumentException('L’illustration principale de l’équipe est obligatoire.');
      }
      foreach (['affichage_question', 'liens_question'] as $cle) {
        if (array_key_exists($cle, $f)) {
          if (!in_array($f[$cle], ['oui', 'off'], TRUE)) {
            throw new \InvalidArgumentException('Affichage de la question invalide.');
          }
          $nouvelle[$cle] = $f[$cle];
        }
      }
      if (array_key_exists('parcours_question', $f)) {
        $liens = $f['parcours_question'];
        if (!is_array($liens) || !array_is_list($liens) || count($liens) > 6) {
          throw new \InvalidArgumentException('Vérifiez la liste des liens de la question.');
        }
        $precedents = array_column($actuelle['parcours_question'] ?? [], NULL, 'cible');
        $nouvelle['parcours_question'] = [];
        foreach ($liens as $lien) {
          $cle = $lien['cible'] ?? NULL;
          if (!is_array($lien) || array_diff_key($lien, array_flip(['cible', 'fr', 'en', 'affichage']))
              || !in_array($cle, ['axes', 'membres', 'publications', 'plateaux', 'contact', 'annuaire'], TRUE)
              || !in_array($lien['affichage'] ?? 'oui', ['oui', 'off'], TRUE)
              || in_array($cle, array_column($nouvelle['parcours_question'], 'cible'), TRUE)) {
            throw new \InvalidArgumentException('Une destination manque, se répète ou n’est pas autorisée.');
          }
          $donnees = $precedents[$cle] ?? ['cible' => $cle];
          foreach (['fr', 'en', 'affichage'] as $champ) {
            if (array_key_exists($champ, $lien)) {
              $donnees[$champ] = self::texte($lien[$champ], 90, 'Lien de la question', TRUE);
            }
          }
          $nouvelle['parcours_question'][] = $donnees;
        }
      }
      foreach (['visuel_question', 'scene_equipe'] as $cle) {
        if (array_key_exists($cle, $f)) {
          $nouvelle[$cle] = self::mediaEquipe($f[$cle], $actuelle[$cle] ?? [], $image, $dejaLa, $num, $cle);
        }
      }
      if (array_key_exists('focus_question', $f)) {
        $id = self::texte($f['focus_question'], 100, 'Résultat', TRUE);
        if (!in_array($id, ['auto', 'off'], TRUE)) {
          $liste = Depot::dossier($commit, 'content/actualites');
          if (!preg_match('/^[a-z0-9-]+$/D', $id) || !isset($liste["$id.json"])) {
            throw new \InvalidArgumentException('Résultat introuvable.');
          }
          $chemin = "content/actualites/$id.json";
          $notice = Depot::lireJson($commit, [$chemin => $liste["$id.json"]])[$chemin];
          $jour = (new \DateTimeImmutable('now', new \DateTimeZone('Europe/Paris')))->format('Y-m-d');
          if ((string) ($notice['equipe'] ?? '') !== (string) $num || ($notice['categorie'] ?? '') !== 'Résultats'
              || !empty($notice['evenement']) || !preg_match(self::REFERENCE, $notice['lien_article'] ?? '') || empty($notice['annee_article'])
              || ($notice['statut'] ?? 'publié') !== 'publié' || (($notice['date_publication'] ?? '') ?: ($notice['date'] ?? '9999-12-31')) > $jour) {
            throw new \InvalidArgumentException('Choisissez un résultat publié par cette équipe.');
          }
          $attendus[$chemin] = $liste["$id.json"];
        }
        $nouvelle['focus_question'] = $id;
      }
      if (array_key_exists('logo', $f)) {
        $nouvelle['logo'] = $image($nouvelle['logo'], $dejaLa, 'assets/img/equipes', "equipe-$num-logo", 'Logo');
        if ($nouvelle['logo'] === '') {
          unset($nouvelle['logo']);
        }
      }
      if (array_key_exists('financements', $f)) {
        $logos = array_filter(array_column($actuelle['financements'] ?? [], 'logo'));
        $financements = [];
        foreach ((array) $f['financements'] as $i => $item) {
          $nom = 'Financement ' . ($i + 1);
          $ligne = [
            'organisme' => self::texte($item['organisme'] ?? '', 180, "$nom : organisme", TRUE),
            'texte' => self::texte($item['texte'] ?? '', 1200, "$nom : texte"),
            'texte_en' => self::texte($item['texte_en'] ?? '', 1200, "$nom : texte anglais"),
            'logo' => $image($item['logo'] ?? '', $logos, 'assets/img/equipes', "equipe-$num-financeur", "$nom : logo"),
          ];
          if (!array_filter($ligne, 'strlen')) {
            continue;
          }
          if ($ligne['organisme'] === '' || $ligne['texte'] === '') {
            throw new \InvalidArgumentException("$nom : indiquez l’organisme et décrivez le projet soutenu.");
          }
          $financements[] = $ligne;
        }
        if ($financements) {
          $nouvelle['financements'] = $financements;
        }
        else {
          unset($nouvelle['financements']);
        }
      }
      if (array_key_exists('calendrier', $f)) {
        $nouvelle['calendrier'] = self::calendrier($f['calendrier']);
      }
      // Seules des illustrations déjà rattachées à cette équipe ou envoyées
      // avec ce brouillon sont admises. Une permutation des axes reste possible.
      $publiees = [];
      foreach ([$actuelle, ...($actuelle['axes'] ?? [])] as $bloc) {
        foreach ($bloc['illustrations'] ?? [] as $figure) {
          $publiees[] = $figure['image'];
        }
      }
      $resoudre = fn($valeur) => $image($valeur, $publiees, 'assets/img/equipes', "equipe-$num-texte", 'Illustration dans le texte', TRUE);
      if (array_key_exists('illustrations', $f)) {
        $nouvelle['illustrations'] = self::illustrations($f['illustrations'], $resoudre);
        if (!$nouvelle['illustrations']) {
          unset($nouvelle['illustrations']);
        }
      }
      if (array_key_exists('axes', $f)) {
        $axes = [];
        foreach (array_slice((array) $f['axes'], 0, 15) as $i => $a) {
          $axe = [
            'titre' => self::texte($a['titre'] ?? '', 220, 'Axe ' . ($i + 1) . ' : titre', TRUE),
            'texte' => self::texte($a['texte'] ?? '', 8000, 'Axe ' . ($i + 1) . ' : texte'),
          ];
          if ($axe['titre'] === '') {
            throw new \InvalidArgumentException('Axe ' . ($i + 1) . ' : le titre est obligatoire.');
          }
          $question = self::texte($a['question'] ?? '', 260, 'Axe ' . ($i + 1) . ' : question', TRUE);
          if ($question !== '') {
            $axe['question'] = $question;
          }
          $libelle = self::texte($a['libelle'] ?? '', 30, 'Axe ' . ($i + 1) . ' : libellé', TRUE);
          if ($libelle !== '') {
            $axe['libelle'] = $libelle;
          }
          $responsables = self::listeTextes($a['responsables'] ?? [], 10, 80, 'Axe ' . ($i + 1) . ' : responsables');
          if ($responsables) {
            $axe['responsables'] = $responsables;
          }
          if (!empty($a['illustrations'])) {
            $axe['illustrations'] = self::illustrations($a['illustrations'], $resoudre);
          }
          $axes[] = $axe;
        }
        if (!$axes) {
          throw new \InvalidArgumentException('Gardez au moins un axe de recherche.');
        }
        $nouvelle['axes'] = $axes;
      }
      if (array_key_exists('ressources_ouvertes', $f)) {
        $nouvelle['ressources_ouvertes'] = self::ressources($f['ressources_ouvertes'], $actuelle['ressources_ouvertes'] ?? [], $num);
      }
      foreach (['mots_cles' => [30, 60], 'services' => [20, 200]] as $champ => [$n, $max]) {
        if (array_key_exists($champ, $f)) {
          $nouvelle[$champ] = self::listeTextes($f[$champ], $n, $max, $champ === 'services' ? 'Services associés' : 'Mots-clés');
        }
      }
      if (array_key_exists('diaporama', $f)) {
        $diapos = [];
        foreach (array_slice((array) $f['diaporama'], 0, 12) as $i => $d) {
          $diapo = ['image' => $image($d['image'] ?? '', $dejaLa, 'assets/img/equipes', "equipe-$num-diapo", 'Diaporama ' . ($i + 1))];
          if ($diapo['image'] === '') {
            throw new \InvalidArgumentException('Diaporama ' . ($i + 1) . ' : image manquante.');
          }
          // Même forme que les fiches existantes (legende, ajustement, conceptuelle toujours présents).
          $diapo['legende'] = self::texte($d['legende'] ?? '', 220, 'Diaporama ' . ($i + 1) . ' : légende', TRUE);
          $diapo['ajustement'] = ($d['ajustement'] ?? '') === 'contenir' ? 'contenir' : 'couvrir';
          $diapo['conceptuelle'] = !empty($d['conceptuelle']);
          $focal = (string) ($d['point_focal'] ?? '');
          if (in_array($focal, ['haut', 'bas'], TRUE)) {
            $diapo['point_focal'] = $focal;
          }
          $diapos[] = $diapo;
        }
        $nouvelle['diaporama'] = $diapos;
      }
      if (self::json($nouvelle) !== self::json($actuelle)) {
        $ecrire[$cheminEquipe] = self::json($nouvelle);
        $attendus[$cheminEquipe] = $listeEquipes["equipe-$num.json"];
        $resume[] = 'page de l’équipe';
      }
    }

    // ------------------------------------------------------------ Fiches des membres
    $modifies = array_slice((array) ($corps['membres'] ?? []), 0, 200);
    $retires = array_slice((array) ($corps['retirer'] ?? []), 0, 200);
    $lire = [];
    if (count($modifies) !== count((array) ($corps['membres'] ?? [])) || count($retires) !== count((array) ($corps['retirer'] ?? []))) {
      throw new \InvalidArgumentException('Trop de fiches dans le même envoi.');
    }
    foreach (array_merge($modifies, $retires) as $m) {
      $id = (string) ($m['id'] ?? '');
      if ($id !== '') {
        if (!preg_match('/^[a-z0-9-]{1,90}$/', $id) || !isset($listeMembres["$id.json"])) {
          throw new \InvalidArgumentException("Fiche « $id » introuvable.");
        }
        if (isset($lire["content/membres/$id.json"])) {
          throw new \InvalidArgumentException('Une fiche ne peut figurer deux fois dans le même envoi.');
        }
        $lire["content/membres/$id.json"] = $listeMembres["$id.json"];
      }
    }
    $actuels = $lire ? Depot::lireJson($commit, $lire) : [];
    $verifier = function (string $id, $sha) use ($actuels, $listeMembres, $num) {
      $fiche = $actuels["content/membres/$id.json"] ?? NULL;
      if (!$fiche || (string) ($fiche['equipe'] ?? '') !== ($num ? (string) $num : '')) {
        throw new \InvalidArgumentException('Cette fiche est rattachée à une autre équipe.');
      }
      if ((string) $sha !== $listeMembres["$id.json"]) {
        throw new ConflitException("content/membres/$id.json");
      }
      return $fiche;
    };
    $pris = array_map(fn($n) => basename($n, '.json'), array_keys($listeMembres));
    foreach ($modifies as $m) {
      $id = (string) ($m['id'] ?? '');
      $actuelle = $id !== '' ? $verifier($id, $m['sha'] ?? '') : ['prenom' => '', 'nom' => '', 'grade' => '', 'equipe' => (string) $num, 'categorie' => '', 'fonction' => '', 'orcid' => '', 'site' => '', 'email' => ''];
      $f = (array) ($m['fiche'] ?? []);
      if (array_diff_key($f, self::CHAMPS_MEMBRE + ['parcours_fiche' => TRUE])) {
        throw new \InvalidArgumentException('Champ de membre non modifiable.');
      }
      $nouvelle = $actuelle;
      if (array_key_exists('parcours_fiche', $f)) {
        $nouvelle['parcours_fiche'] = self::rubriquesFiche($f['parcours_fiche'], $actuelle['parcours_fiche'] ?? []);
      }
      unset($nouveauId);
      foreach (self::CHAMPS_MEMBRE as $champ => $max) {
        if (array_key_exists($champ, $f)) {
          $nouvelle[$champ] = self::texte($f[$champ], $max, "Fiche : $champ", !in_array($champ, ['presentation', 'presentation_en'], TRUE));
        }
      }
      $nouvelle['equipe'] = $num ? (string) $num : '';
      $qui = trim(($nouvelle['prenom'] ?? '') . ' ' . ($nouvelle['nom'] ?? ''));
      if (trim($nouvelle['nom'] ?? '') === '') {
        throw new \InvalidArgumentException('Le nom est obligatoire pour chaque membre.');
      }
      if (($nouvelle['email'] ?? '') !== '' && !preg_match('/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/', $nouvelle['email'])) {
        throw new \InvalidArgumentException("$qui : adresse électronique mal formée.");
      }
      if (($nouvelle['orcid'] ?? '') !== '' && !preg_match('/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/', $nouvelle['orcid'])) {
        throw new \InvalidArgumentException("$qui : identifiant ORCID mal formé (0000-0000-0000-0000).");
      }
      if (($nouvelle['categorie'] ?? '') !== '' && !isset(self::CATEGORIES[$nouvelle['categorie']])) {
        throw new \InvalidArgumentException("$qui : catégorie inconnue.");
      }
      if (($nouvelle['categorie'] ?? '') === 'doctorat-annonce' && $id === '') {
        throw new \InvalidArgumentException("$qui : une arrivée en doctorat annoncée se déclare auprès de l’administrateur (direction prévue).");
      }
      if (($nouvelle['role_equipe'] ?? '') !== '' && !isset(self::ROLES[$nouvelle['role_equipe']])) {
        throw new \InvalidArgumentException("$qui : rôle dans l’équipe inconnu.");
      }
      foreach (['role_equipe', 'presentation', 'photo'] as $facultatif) {
        if (($nouvelle[$facultatif] ?? NULL) === '' && !array_key_exists($facultatif, $actuelle)) {
          unset($nouvelle[$facultatif]);
        }
      }
      if (array_key_exists('photo', $nouvelle)) {
        $nouveauId = $id !== '' ? $id : self::identifiant($nouvelle, $pris);
        // Le suffixe évite un second recadrage des portraits validés dans l’éditeur.
        $nouvelle['photo'] = $image($nouvelle['photo'], array_filter([$actuelle['photo'] ?? '']), 'assets/img/membres', $nouveauId . '-cadre', "$qui : photo");
        if ($nouvelle['photo'] === '' && !array_key_exists('photo', $actuelle)) {
          unset($nouvelle['photo']);
        }
      }
      if ($id === '') {
        $id = $nouveauId ?? self::identifiant($nouvelle, $pris);
        $pris[] = $id;
        $attendus["content/membres/$id.json"] = '';
        $ecrire["content/membres/$id.json"] = self::json($nouvelle);
        $resume[] = "nouveau membre : $qui";
      }
      elseif (self::json($nouvelle) !== self::json($actuelle)) {
        $attendus["content/membres/$id.json"] = $listeMembres["$id.json"];
        $ecrire["content/membres/$id.json"] = self::json($nouvelle);
        $resume[] = "fiche de $qui";
      }
      unset($nouveauId);
    }

    // Départs : une fiche citée ailleurs (direction de l'unité, doctorat annoncé) ne peut pas disparaître d'ici.
    if ($retires) {
      $attendus['content/organisation.json'] = Depot::dossier($commit, 'content')['organisation.json'];
      $organisation = Depot::lireJson($commit, ['content/organisation.json' => $attendus['content/organisation.json']])['content/organisation.json'] ?? [];
      $cites = [];
      array_walk_recursive($organisation, function ($v, $k) use (&$cites) {
        if ($k === 'membre') {
          $cites[] = $v;
        }
      });
      foreach ($retires as $m) {
        $id = (string) ($m['id'] ?? '');
        $fiche = $verifier($id, $m['sha'] ?? '');
        if (in_array($id, $cites, TRUE)) {
          throw new \InvalidArgumentException(trim(($fiche['prenom'] ?? '') . ' ' . ($fiche['nom'] ?? '')) . ' figure dans l’organisation de l’unité : son départ se déclare auprès de la direction.');
        }
        $supprimer[] = "content/membres/$id.json";
        $attendus["content/membres/$id.json"] = $listeMembres["$id.json"];
        $resume[] = 'départ : ' . trim(($fiche['prenom'] ?? '') . ' ' . ($fiche['nom'] ?? ''));
      }
      // Les doctorats annoncés qui citent un partant se trouvent dans toute l'unité : vérification sur les fiches lues.
      $tous = [];
      foreach ($listeMembres as $nom => $sha) {
        $tous["content/membres/$nom"] = $sha;
      }
      foreach (Depot::lireJson($commit, $tous) as $chemin => $fiche) {
        $prevue = (string) ($fiche['direction_prevue'] ?? '');
        if ($prevue !== '' && in_array("content/membres/$prevue.json", $supprimer, TRUE) && !in_array($chemin, $supprimer, TRUE)) {
          throw new \InvalidArgumentException('Un doctorat annoncé est dirigé par une personne que vous retirez : prévenez l’administrateur.');
        }
      }
    }
    $this->preparerActualites($num, $corps, $commit, $image, $ecrire, $supprimer, $attendus, $resume);
    // Une image envoyée mais plus utilisée n'est pas enregistrée.
    return [$ecrire, $images, $supprimer, $attendus, $resume];
  }

  /**
   * Actualités de l'équipe : création, modification, retrait. Une actualité de l'unité ou d'une autre équipe est
   * refusée. Le HTML déjà présent dans un texte (références mises en forme par l'administrateur) peut être gardé
   * ou supprimé, jamais ajouté.
   */
  private function preparerActualites(int $num, array $corps, string $commit, callable $image, array &$ecrire, array &$supprimer, array &$attendus, array &$resume): void {
    $modifiees = $corps['actualites'] ?? [];
    $retirees = $corps['retirer_actualites'] ?? [];
    foreach ([$modifiees, $retirees] as $lot) {
      if (!is_array($lot) || !array_is_list($lot) || count($lot) > 50) {
        throw new \InvalidArgumentException('Vérifiez la liste des actualités. Maximum de 50 par opération.');
      }
    }
    if (!$modifiees && !$retirees) {
      return;
    }
    $liste = Depot::dossier($commit, 'content/actualites');
    $lire = [];
    foreach (array_merge($modifiees, $retirees) as $a) {
      if (!is_array($a) || !is_string($a['id'] ?? NULL) || array_diff_key($a, array_flip(['id', 'sha', 'fiche']))) {
        throw new \InvalidArgumentException('Opération inconnue sur une actualité.');
      }
      $id = $a['id'];
      if ($id !== '') {
        if (isset($lire["content/actualites/$id.json"])) {
          throw new \InvalidArgumentException('Actualité présente deux fois dans le même envoi.');
        }
        if (!preg_match('/^[a-z0-9-]{1,100}$/', $id) || !isset($liste["$id.json"])) {
          throw new \InvalidArgumentException("Actualité « $id » introuvable.");
        }
        $lire["content/actualites/$id.json"] = $liste["$id.json"];
      }
    }
    $actuelles = $lire ? Depot::lireJson($commit, $lire) : [];
    $verifier = function (string $id, $sha) use ($actuelles, $liste, $num): array {
      $fiche = $actuelles["content/actualites/$id.json"] ?? NULL;
      if (!$fiche || (string) ($fiche['equipe'] ?? '') !== ($num ? (string) $num : '')) {
        throw new \InvalidArgumentException('Cette actualité relève d’une autre rubrique.');
      }
      if ((string) $sha !== $liste["$id.json"]) {
        throw new ConflitException("content/actualites/$id.json");
      }
      return $fiche;
    };
    $pris = array_map(fn($n) => basename($n, '.json'), array_keys($liste));

    foreach ($modifiees as $a) {
      $id = (string) ($a['id'] ?? '');
      $actuelle = $id !== '' ? $verifier($id, $a['sha'] ?? '')
        : ['titre' => '', 'date' => '', 'categorie' => '', 'equipe' => (string) $num, 'auteurs' => '', 'image' => '', 'alt' => '', 'resume' => '', 'evenement' => FALSE, 'corps' => ''];
      $f = $a['fiche'] ?? NULL;
      $autorises = self::CHAMPS_ACTU + array_flip(['date', 'annee_article', 'categorie', 'evenement', 'heure',
        'lieu', 'recurrence', 'image', 'image_accueil', 'statut']);
      if (!is_array($f) || array_diff_key($f, $autorises)) {
        throw new \InvalidArgumentException('Champ non modifiable dans cette actualité.');
      }
      $nouvelle = $actuelle;
      $nom = 'Actualité « ' . mb_substr(trim((string) ($f['titre'] ?? $actuelle['titre'] ?? '')), 0, 60) . ' »';
      foreach (self::CHAMPS_ACTU as $champ => [$max, $ligne]) {
        if (array_key_exists($champ, $f)) {
          preg_match_all('/<[^>]*>/', (string) ($actuelle[$champ] ?? ''), $balises);
          $nouvelle[$champ] = self::texte($f[$champ], $max, "$nom : $champ", $ligne, $balises[0]);
        }
      }
      if (array_key_exists('lien_article', $f) && $nouvelle['lien_article'] !== ''
          && !preg_match(self::REFERENCE, $nouvelle['lien_article'])) {
        throw new \InvalidArgumentException('Indiquez le lien HTTPS de la notice PubMed ou du DOI.');
      }
      if (array_key_exists('statut', $f)) {
        if (!in_array($f['statut'], ['publié', 'brouillon'], TRUE)) {
          throw new \InvalidArgumentException('État de publication inconnu.');
        }
        $nouvelle['statut'] = $f['statut'];
      }
      if (array_key_exists('date', $f)) {
        $nouvelle['date'] = trim((string) $f['date']);
      }
      if (!self::dateValide($nouvelle['date'] ?? '')) {
        throw new \InvalidArgumentException("$nom : date manquante ou invalide.");
      }
      if (array_key_exists('annee_article', $f)) {
        $annee = trim((string) $f['annee_article']);
        if ($annee === '') {
          unset($nouvelle['annee_article']);
        }
        elseif (preg_match('/^[12][0-9]{3}$/D', $annee)) {
          $nouvelle['annee_article'] = $annee;
        }
        else {
          throw new \InvalidArgumentException("$nom : indiquez l’année de l’article sur quatre chiffres.");
        }
      }
      if (array_key_exists('categorie', $f)) {
        $categorie = trim((string) $f['categorie']);
        // Une rubrique ancienne reste acceptée telle quelle ; sinon, une des rubriques proposées.
        if (!in_array($categorie, self::CATEGORIES_ACTU, TRUE) && $categorie !== (string) ($actuelle['categorie'] ?? '')) {
          throw new \InvalidArgumentException("$nom : rubrique inconnue.");
        }
        $nouvelle['categorie'] = $categorie;
      }
      if (array_key_exists('evenement', $f)) {
        $nouvelle['evenement'] = !empty($f['evenement']);
      }
      self::reglerEvenement($nouvelle, $f, $nom);
      self::verifierResultat($nouvelle, $f);
      $nouvelle['equipe'] = $num ? (string) $num : '';
      if (trim((string) ($nouvelle['titre'] ?? '')) === '' || trim((string) ($nouvelle['categorie'] ?? '')) === '') {
        throw new \InvalidArgumentException("$nom : le titre et la rubrique sont obligatoires.");
      }
      if (trim((string) ($nouvelle['corps'] ?? '')) === '' && trim((string) ($nouvelle['resume'] ?? '')) === '') {
        throw new \InvalidArgumentException("$nom : écrivez au moins quelques lignes de texte.");
      }
      // Version anglaise : les deux champs vont ensemble (l'accueil anglais n'affiche que les actualités complètes).
      $en = [trim((string) ($nouvelle['titre_en'] ?? '')), trim((string) ($nouvelle['resume_en'] ?? ''))];
      if (($en[0] === '') !== ($en[1] === '')) {
        throw new \InvalidArgumentException("$nom : version anglaise, le titre et le résumé vont ensemble.");
      }
      if ($en[0] === '') {
        unset($nouvelle['titre_en'], $nouvelle['resume_en']);
      }
      if ($id === '') {
        $id = self::identifiantActu($nouvelle, $pris);
        $pris[] = $id;
      }
      if (array_key_exists('image', $f)) {
        $nouvelle['image'] = $image($f['image'], array_filter([$actuelle['image'] ?? '']), 'assets/img/actualites', $id, "$nom : image");
      }
      if (array_key_exists('image_accueil', $f)) {
        $nouvelle['image_accueil'] = $image($f['image_accueil'], array_filter([$actuelle['image_accueil'] ?? '']),
          'assets/img/actualites', $id . '-accueil', 'Image distincte de l’accueil', TRUE);
      }
      if (!empty($nouvelle['image_accueil']) && isset($f['image_accueil']) && empty($nouvelle['alt_accueil'])) {
        throw new \InvalidArgumentException('Décrivez la photographie distincte de l’accueil.');
      }
      if (empty($nouvelle['image']) && empty($nouvelle['image_accueil'])) {
        if (isset($f['image']) || isset($f['image_accueil'])) {
          $nouvelle['alt'] = '';
        }
      }
      elseif (trim((string) ($nouvelle['alt'] ?? '')) === '') {
        $nouvelle['alt'] = $nouvelle['titre'];                // usage du site : le titre décrit l'image
      }
      $titre = trim((string) $nouvelle['titre']);
      if (!isset($actuelles["content/actualites/$id.json"])) {
        $attendus["content/actualites/$id.json"] = '';
        $ecrire["content/actualites/$id.json"] = self::json($nouvelle);
        $resume[] = "nouvelle actualité : $titre";
      }
      elseif (self::json($nouvelle) !== self::json($actuelle)) {
        $attendus["content/actualites/$id.json"] = $liste["$id.json"];
        $ecrire["content/actualites/$id.json"] = self::json($nouvelle);
        $resume[] = "actualité : $titre";
      }
    }
    foreach ($retirees as $a) {
      $id = (string) ($a['id'] ?? '');
      $fiche = $verifier($id, $a['sha'] ?? '');
      if (isset($ecrire["content/actualites/$id.json"])) {
        unset($ecrire["content/actualites/$id.json"]);
      }
      $supprimer[] = "content/actualites/$id.json";
      $attendus["content/actualites/$id.json"] = $liste["$id.json"];
      $resume[] = 'actualité retirée : ' . trim((string) ($fiche['titre'] ?? $id));
    }
  }

  /** Identifiant d'une nouvelle actualité : début du titre et année (ex. seminaire-equipe-1-2026), unique. */
  private static function identifiantActu(array $fiche, array $pris): string {
    $base = \Drupal::transliteration()->transliterate((string) $fiche['titre'], 'fr');
    $base = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($base)), '-') ?: 'actualite';
    if (strlen($base) > 60) {
      $base = substr($base, 0, 60);
      $base = str_contains($base, '-') ? substr($base, 0, strrpos($base, '-')) : $base;
    }
    $annee = substr((string) $fiche['date'], 0, 4);
    if (!str_ends_with($base, "-$annee")) {
      $base .= "-$annee";
    }
    $id = $base;
    for ($i = 2; in_array($id, $pris, TRUE); $i++) {
      $id = "$base-$i";
    }
    return $id;
  }

  // ------------------------------------------------------------------------------------------------ Outils

  /**
   * Texte vérifié : longueur, caractères de contrôle, pas de HTML ni de lien autre que http(s), mailto ou relatif.
   * $ligne : une seule ligne (les retours à la ligne sont remplacés par des espaces).
   * $balisesPermises : balises HTML exactes déjà présentes dans le texte publié (gardées, jamais ajoutées).
   */
  public static function texte($valeur, int $max, string $champ, bool $ligne = FALSE, array $balisesPermises = []): string {
    if (!is_scalar($valeur) && $valeur !== NULL) {
      throw new \InvalidArgumentException("$champ : valeur non reconnue.");
    }
    $t = str_replace("\r\n", "\n", trim((string) $valeur));
    $t = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $t) ?? '';
    if ($ligne) {
      $t = preg_replace('/\s*\n\s*/u', ' ', $t);
    }
    if (mb_strlen($t) > $max) {
      throw new \InvalidArgumentException("$champ : $max caractères au plus.");
    }
    // $balisesPermises : balises déjà présentes dans le texte en ligne, qu'on peut garder telles quelles.
    if (preg_match('/<\s*[A-Za-z\/!?]/', $balisesPermises ? str_replace($balisesPermises, '', $t) : $t)) {
      throw new \InvalidArgumentException("$champ : le HTML n’est pas accepté. Utilisez **gras**, *italique*, [texte](https://adresse) et les listes « - ».");
    }
    if (preg_match_all('/\]\(([^)\s]+)\)/', $t, $liens)) {
      foreach ($liens[1] as $lien) {
        if (!preg_match('#^(https?://|mailto:|[A-Za-z0-9._/\#-]+$)#i', $lien)) {
          throw new \InvalidArgumentException("$champ : lien non accepté ($lien).");
        }
      }
    }
    return $t;
  }

  /** Les rubriques ont des identifiants stables, indépendants du titre ou de la langue. */
  private static function rubriquesFiche($liste, array $original): array {
    $cles = ['question', 'presentation', 'expertises', 'methodes', 'projets', 'focus', 'ressources', 'collaborations'];
    $precedentes = array_column($original, NULL, 'cible');
    if (!is_array($liste) || !array_is_list($liste) || count($liste) > count($cles)) {
      throw new \InvalidArgumentException('Vérifiez les rubriques de la fiche.');
    }
    $resultat = [];
    foreach ($liste as $rubrique) {
      $cle = $rubrique['cible'] ?? NULL;
      if (!is_array($rubrique) || !in_array($cle, $cles, TRUE) || isset($resultat[$cle])) {
        throw new \InvalidArgumentException('Rubrique inconnue ou en double.');
      }
      $valeurs = $precedentes[$cle] ?? ['cible' => $cle];
      $champs = ['cible', 'fr', 'en', 'visible_fr', 'visible_en'];
      if ($cle === 'focus') {
        $champs[] = 'selection';
        if (array_key_exists('selection', $rubrique)) {
          $ids = $rubrique['selection'];
          if (!is_array($ids) || !array_is_list($ids) || count($ids) > 100) {
            throw new \InvalidArgumentException('Sélection de Focus illisible.');
          }
          foreach ($ids as $id) {
            if (!is_string($id) || !preg_match('/^[a-z0-9-]{1,140}$/D', $id)) {
              throw new \InvalidArgumentException('Identifiant de Focus invalide.');
            }
          }
          // Simple filtre. Le lien auteur et la disponibilité sont revérifiés à chaque génération.
          $valeurs['selection'] = array_values(array_unique($ids));
        }
      }
      elseif ($cle !== 'presentation') {
        array_push($champs, 'texte_fr', 'texte_en');
      }
      if (array_diff_key($rubrique, array_flip($champs))) {
        throw new \InvalidArgumentException('Champ de fiche non modifiable.');
      }
      foreach (['fr', 'en'] as $langue) {
        $visible = "visible_$langue";
        if (array_key_exists($visible, $rubrique)) {
          if (!in_array($rubrique[$visible], ['oui', 'off'], TRUE)) {
            throw new \InvalidArgumentException('Choisissez Afficher ou Masquer.');
          }
          $valeurs[$visible] = $rubrique[$visible];
        }
        if (array_key_exists($langue, $rubrique)) {
          $valeurs[$langue] = self::texte($rubrique[$langue], 100, 'Titre de la rubrique', TRUE);
        }
        $texte = "texte_$langue";
        if (array_key_exists($texte, $rubrique)) {
          $valeurs[$texte] = self::texte($rubrique[$texte], $cle === 'question' ? 450 : 4000, "Fiche ($langue)", $cle === 'question');
          if (preg_match_all('/\]\(([^)\s]+)\)/', $valeurs[$texte], $liens)) {
            foreach ($liens[1] as $lien) {
              if (!str_starts_with($lien, 'https://') || !filter_var($lien, FILTER_VALIDATE_URL) ||
                  parse_url($lien, PHP_URL_USER) !== NULL || str_contains($lien, '\\')) {
                throw new \InvalidArgumentException('Utilisez une adresse https publique sans identifiants.');
              }
            }
          }
        }
      }
      $resultat[$cle] = $valeurs;
    }
    // Une mise à jour partielle ne supprime jamais les autres rubriques ni leurs champs inconnus.
    return array_values($resultat + $precedentes);
  }

  /** Après contrôle du format, ne conserver que les pixels, sans métadonnées. */
  public static function pixels(string $octets, bool $png): string {
    $taille = @getimagesizefromstring($octets);
    if (!$taille || $taille[0] * $taille[1] > 6000000 || !($image = @imagecreatefromstring($octets))) {
      throw new \InvalidArgumentException('Image illisible ou trop grande (6 millions de pixels au maximum).');
    }
    imagesavealpha($image, TRUE);
    ob_start();
    $png ? imagepng($image) : imagejpeg($image, NULL, 92);
    $contenu = ob_get_clean();
    if (!$contenu || strlen($contenu) > self::IMAGE_MAX) {
      throw new \InvalidArgumentException('Réduisez les dimensions de l’image avant de la publier.');
    }
    return $contenu;
  }

  /** Images placées entre les blocs de texte, jamais de HTML saisi librement. */
  public static function illustrations(mixed $liste, callable $resoudre): array {
    if (!is_array($liste) || !array_is_list($liste) || count($liste) > 12) {
      throw new \InvalidArgumentException('Une section accepte jusqu’à 12 illustrations.');
    }
    $resultat = [];
    foreach ($liste as $item) {
      $apres = $item['apres'] ?? NULL;
      $alt = self::texte($item['alt'] ?? '', 300, 'Description de l’image', TRUE);
      if (!is_int($apres) || $apres < 0 || $apres > 12000 || $alt === '' || !is_string($item['image'] ?? NULL) || !trim($item['image'])) {
        throw new \InvalidArgumentException('Vérifiez l’image, sa description et sa position dans le texte.');
      }
      $resultat[] = [
        'image' => $resoudre($item['image']),
        'alt' => $alt,
        'legende' => self::texte($item['legende'] ?? '', 400, 'Légende', TRUE),
        'apres' => $apres,
      ];
    }
    return $resultat;
  }

  /** Ne jamais accepter de fichier extérieur à l’équipe ni de balisage dans les légendes. */
  private static function mediaEquipe($champs, array $avant, callable $image, array $disponibles, int $num, string $cle): array {
    $limites = ['legende' => 450, 'legende_en' => 450, 'alt' => 220, 'alt_en' => 220, 'credit' => 220,
      'source' => 500, 'licence' => 120, 'type' => 12, 'affichage' => 4, 'cadre' => 10];
    if (!is_array($champs) || array_diff_key($champs, $limites + ['image' => TRUE])) {
      throw new \InvalidArgumentException('Champ non reconnu dans la photographie.');
    }
    $valeur = $avant;
    foreach ($limites as $nom => $max) {
      if (array_key_exists($nom, $champs)) {
        $valeur[$nom] = self::texte($champs[$nom], $max, 'Illustration · ' . $nom, TRUE);
      }
    }
    if (isset($champs['image'])) {
      $disponibles[] = $avant['image'] ?? '';
      $prefixe = $cle === 'scene_equipe' ? 'scene' : 'question';
      $valeur['image'] = $image($champs['image'], $disponibles, 'assets/img/equipes', "equipe-$num-$prefixe", 'Photographie', TRUE);
    }
    foreach (['type' => ['contexte', 'donnees', 'schema', 'equipe'], 'affichage' => ['oui', 'off'],
              'cadre' => ['entier', 'centre', 'haut', 'bas', 'gauche', 'droite']] as $nom => $options) {
      if (!empty($valeur[$nom]) && !in_array($valeur[$nom], $options, TRUE)) {
        throw new \InvalidArgumentException('Vérifiez la nature, le cadrage et la visibilité du visuel.');
      }
    }
    $url = $valeur['source'] ?? '';
    if ($url !== '' && (!filter_var($url, FILTER_VALIDATE_URL) || !str_starts_with($url, 'https://')
        || parse_url($url, PHP_URL_USER) !== NULL || parse_url($url, PHP_URL_PASS) !== NULL)) {
      throw new \InvalidArgumentException('Indiquez une source publique en HTTPS sans identifiants.');
    }
    if (!empty($valeur['image'])) {
      foreach (['alt', 'alt_en', 'legende', 'legende_en', 'credit', 'type'] as $nom) {
        if (empty($valeur[$nom])) {
          throw new \InvalidArgumentException('Précisez le type, le crédit, les descriptions et les légendes dans les deux langues.');
        }
      }
    }
    return $valeur;
  }

  public const CHAMPS_RESSOURCE = [
    'id' => 60, 'nature' => 16, 'affichage' => 3, 'titre' => 250, 'titre_en' => 250,
    'description' => 450, 'description_en' => 450, 'url' => 500, 'version' => 64,
    'pmid' => 9, 'licence' => 90, 'conditions' => 500,
  ];

  /** Conserver les identifiants de cette équipe et les champs hors formulaire. */
  private static function ressources($liste, array $original, int $num): array {
    if (!$num || !is_array($liste) || !array_is_list($liste) || count($liste) > 40) {
      throw new \InvalidArgumentException('Indiquez au plus quarante ressources de cette équipe.');
    }
    $anciennes = array_column($original, NULL, 'id');
    $resultat = $vues = [];
    $sources = NULL;
    foreach ($liste as $i => $saisie) {
      $nom = 'Ressource ' . ($i + 1);
      if (!is_array($saisie) || array_diff_key($saisie, self::CHAMPS_RESSOURCE)) {
        throw new \InvalidArgumentException("$nom. Champ non autorisé.");
      }
      $id = $saisie['id'] ?? '';
      if (!is_string($id) || ($id !== '' && !isset($anciennes[$id]))) {
        throw new \InvalidArgumentException("$nom. Identifiant inconnu ou répété.");
      }
      $r = $anciennes[$id] ?? ['id' => bin2hex(random_bytes(8))];
      unset($anciennes[$id], $saisie['id']);
      foreach ($saisie as $k => $v) {
        $r[$k] = self::texte($v, self::CHAMPS_RESSOURCE[$k], "$nom · $k", TRUE);
      }
      $type = $r['nature'] ?? '';
      if (!in_array($type, ['article', 'logiciel', 'donnees', 'protocole', 'atlas', 'depot'], TRUE)
          || !in_array($r['affichage'] ?? '', ['oui', 'off'], TRUE)) {
        throw new \InvalidArgumentException("$nom. Vérifiez la catégorie et la visibilité.");
      }
      foreach (['url', 'conditions'] as $champ) {
        if (($r[$champ] ?? '') !== '' && !str_starts_with(PagePublique::lien($r[$champ]), 'https://')) {
          throw new \InvalidArgumentException("$nom. Utilisez des liens publics HTTPS.");
        }
      }
      if (empty($r['licence']) !== empty($r['conditions'])) {
        throw new \InvalidArgumentException("$nom. Indiquez la licence et son lien ou laissez les deux champs vides.");
      }
      $pmid = $r['pmid'] ?? '';
      if ($type === 'article' && !$pmid) {
        throw new \InvalidArgumentException("$nom. Pour un article, indiquez son PMID. Le lien vient du catalogue.");
      }
      if ($type !== 'article' && (empty($r['titre']) || empty($r['titre_en']) || empty($r['version'])
          || empty($r['description']) || empty($r['description_en']) || empty($r['url']))) {
        throw new \InvalidArgumentException("$nom. Renseignez les deux titres, les deux descriptions, la version ou date et le lien public.");
      }
      $cle = $type === 'article' ? $pmid : $r['url'];
      if (isset($vues[$cle])) {
        throw new \InvalidArgumentException("$nom. Cette référence figure déjà dans la sélection.");
      }
      $vues[$cle] = TRUE;
      // Le retrait ou le masquage reste possible si la notice a disparu.
      if ($pmid !== '' && $r['affichage'] === 'oui') {
        $sources ??= json_decode(Depot::pagePublique('assets/data/sources-focus.json'), TRUE);
        if (!is_array($sources)) {
          throw new \InvalidArgumentException('Catalogue momentanément indisponible. Gardez le brouillon et réessayez.');
        }
        $trouvees = array_filter($sources, static fn($s) => $s['pmid'] === $pmid);
        $p = reset($trouvees);
        if (!preg_match('/^[1-9][0-9]{0,8}$/D', $pmid) || count($trouvees) !== 1 || empty($p['affilie'])
            || !in_array($num, $p['equipes'], TRUE) || ($type === 'article' && empty($p['lecture']))) {
          throw new \InvalidArgumentException("$nom. Vérifiez le PMID, l’affiliation et, pour un article, l’accès au texte.");
        }
      }
      $resultat[] = $r;
    }
    return $resultat;
  }

  /** Les personnes et les équipes proviennent uniquement des signatures déjà publiques. */
  private static function verifierResultat(array $n, array $champs): void {
    foreach ([
      'reseau' => ['auto', 'off'],
      'relations' => ['auto', 'auteurs', 'equipes', 'off'], 'complements' => ['auto', 'off'],
      'type_travail' => ['auto', 'article', 'revue', 'meta', 'synthese', 'autre'],
      'nature_image' => ['contexte', 'donnees'], 'nature_accueil' => ['contexte', 'donnees'],
    ] as $cle => $choix) {
      if (isset($champs[$cle]) && $n[$cle] !== '' && !in_array($n[$cle], $choix, TRUE)) {
        throw new \InvalidArgumentException('Choix inconnu pour cette fiche de résultat.');
      }
    }
    $date = $n['date_en_ligne'] ?? '';
    if ($date !== '' && (!self::dateValide($date) || $date > ($n['date_publication'] ?? $n['date']))) {
      throw new \InvalidArgumentException('Vérifiez la première mise en ligne. Elle doit précéder ou coïncider avec la date du Focus.');
    }
    if ($n['categorie'] !== 'Résultats' || ($n['statut'] ?? 'publié') === 'brouillon'
        || !array_intersect(['lien_article', 'annee_article', 'revue_article', 'date_en_ligne', 'statut', 'categorie', 'relations', 'reseau'], array_keys($champs))) {
      return;
    }
    $url = $n['lien_article'] ?? '';
    if (!$url && !str_starts_with(mb_strtolower($n['titre']), 'focus')) {
      return;
    }
    if (!$url || empty($n['annee_article']) || empty($n['revue_article'])) {
      throw new \InvalidArgumentException('Pour publier un Focus, indiquez la revue, son année et le lien PubMed ou DOI.');
    }
    $sources = json_decode(Depot::pagePublique('assets/data/sources-focus.json'), TRUE);
    if (!is_array($sources)) {
      throw new \InvalidArgumentException('Catalogue momentanément indisponible. Gardez le brouillon et réessayez.');
    }
    $pmid = preg_match('~^https://pubmed\.ncbi\.nlm\.nih\.gov/([1-9][0-9]{0,8})/?$~D', $url, $m);
    $valeur = $pmid ? $m[1] : strtolower(substr($url, strlen('https://doi.org/')));
    $champ = $pmid ? 'pmid' : 'doi';
    $sources = array_values(array_filter($sources, static fn($s) => $valeur !== '' && strtolower($s[$champ]) === $valeur));
    if (count($sources) !== 1) {
      throw new \InvalidArgumentException('La référence doit correspondre à une seule publication du catalogue. Vous pouvez conserver un brouillon.');
    }
    $notice = $sources[0];
    if ((!empty($notice['annee']) && $notice['annee'] !== $n['annee_article'])
        || ($date && !empty($notice['en_ligne']) && $date !== $notice['en_ligne'])
        || ($n['annee_article'] > substr($n['date'], 0, 4) && !$date && empty($notice['en_ligne']))) {
      throw new \InvalidArgumentException('Vérifiez l’année du numéro et la date de première publication en ligne.');
    }
  }

  /** Vérifie le jour civil, y compris pour les années bissextiles. */
  private static function dateValide($valeur): bool {
    return is_string($valeur) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $valeur, $d)
      && checkdate((int) $d[2], (int) $d[3], (int) $d[1]);
  }

  /** Une heure locale facultative utilise le même format pour les séances et le calendrier libre. */
  private static function heureEvenement($valeur, string $champ): string {
    $heure = self::texte($valeur, 5, $champ);
    if ($heure !== '' && !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/D', $heure)) {
      throw new \InvalidArgumentException("$champ : indiquez une heure valide.");
    }
    return $heure;
  }

  /** Applique les changements de séance à l'unique fiche qui porte toute la série. */
  private static function reglerEvenement(array &$article, array $changements, string $nom): void {
    if (empty($article['evenement'])) {
      unset($article['heure'], $article['lieu'], $article['recurrence']);
      return;
    }
    foreach (['heure', 'lieu'] as $champ) {
      if (array_key_exists($champ, $changements)) {
        $valeur = $champ === 'heure' ? self::heureEvenement($changements[$champ], $nom)
          : self::texte($changements[$champ], 180, "$nom : lieu", TRUE);
        if ($valeur === '') {
          unset($article[$champ]);
        }
        else {
          $article[$champ] = $valeur;
        }
      }
    }
    // Une modification partielle peut déplacer la première date sans renvoyer la règle.
    $regle = array_key_exists('recurrence', $changements) ? $changements['recurrence'] : ($article['recurrence'] ?? NULL);
    // Le CMS peut enregistrer l’objet facultatif vide pour un événement ponctuel.
    if ($regle === NULL || $regle === '' || (is_array($regle) && empty($regle['frequence']) && empty($regle['fin']))) {
      unset($article['recurrence']);
      return;
    }
    if (!is_array($regle) || !in_array($regle['frequence'] ?? NULL, ['hebdomadaire', 'quinzaine', 'mensuelle'], TRUE)) {
      throw new \InvalidArgumentException("$nom : fréquence de répétition inconnue.");
    }
    $serie = ['frequence' => $regle['frequence']];
    $fin = $regle['fin'] ?? '';
    if ($fin !== '') {
      if (!self::dateValide($fin) || $fin < $article['date']) {
        throw new \InvalidArgumentException("$nom : la fin de la répétition doit être une date valide à partir de la première séance.");
      }
      $serie['fin'] = $fin;
    }
    $article['recurrence'] = $serie;
  }

  private static function calendrier($valeurs): array {
    if (!is_array($valeurs) || !array_is_list($valeurs) || count($valeurs) > 100) {
      throw new \InvalidArgumentException('Le calendrier accepte 100 événements au maximum.');
    }
    $entrees = [];
    foreach ($valeurs as $i => $v) {
      $champ = 'Calendrier · événement ' . ($i + 1);
      $date = self::texte($v['date'] ?? '', 10, $champ);
      $titre = self::texte($v['titre'] ?? '', 180, $champ, TRUE);
      if (!$titre || !self::dateValide($date)) {
        throw new \InvalidArgumentException("$champ : indiquez un titre et une date valide.");
      }
      $entree = ['date' => $date, 'titre' => $titre, 'texte' => self::texte($v['texte'] ?? '', 1200, $champ)];
      $entree['heure'] = self::heureEvenement($v['heure'] ?? '', $champ);
      $entree['lieu'] = self::texte($v['lieu'] ?? '', 180, $champ, TRUE);
      $entrees[] = $entree;
    }
    return $entrees;
  }

  private static function listeTextes($valeurs, int $n, int $max, string $champ): array {
    $sortie = [];
    foreach (array_slice(is_array($valeurs) ? $valeurs : [], 0, $n) as $v) {
      $v = self::texte($v, $max, $champ, TRUE);
      if ($v !== '' && !in_array($v, $sortie, TRUE)) {
        $sortie[] = $v;
      }
    }
    return $sortie;
  }

  /** Identifiant d'une nouvelle fiche (prenom-nom, sans accents), unique dans l'annuaire. */
  private static function identifiant(array $fiche, array $pris): string {
    $base = \Drupal::transliteration()->transliterate(trim(($fiche['prenom'] ?? '') . ' ' . ($fiche['nom'] ?? '')), 'fr');
    $base = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($base)), '-') ?: 'membre';
    $base = substr($base, 0, 80);
    $id = $base;
    for ($i = 2; in_array($id, $pris, TRUE); $i++) {
      $id = "$base-$i";
    }
    return $id;
  }

  /** JSON au format des fichiers du dépôt (Python json.dump, indent=2, ensure_ascii=False), fin de ligne comprise. */
  public static function json(array $donnees): string {
    $texte = json_encode($donnees, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_LINE_TERMINATORS | JSON_PRESERVE_ZERO_FRACTION);
    return preg_replace_callback('/^( +)/m', fn($m) => str_repeat(' ', intdiv(strlen($m[1]), 2)), $texte) . "\n";
  }

}
