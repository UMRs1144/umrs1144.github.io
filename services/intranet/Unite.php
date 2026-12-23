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
use Drupal\umrs1144\Rubriques;
use Drupal\user\Entity\User;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

/** Édition transversale du site public depuis les comptes de l'intranet. */
final class Unite extends ControllerBase {

  private const COMMUNS = [
    'partials/header.html' => 'En-tête et menu · Français',
    'partials/footer.html' => 'Tutelles, partenaires et pied de page · Français',
    'partials/header-en.html' => 'En-tête et menu · Anglais',
    'partials/footer-en.html' => 'Tutelles, partenaires et pied de page · Anglais',
    'partials/participation-formulaire.html' => 'Participation aux études · Formulaire',
    'partials/agenda.html' => 'Agenda des séminaires',
    'partials/fil-actualites.html' => 'Bandeau des actualités · Français',
    'partials/fil-actualites-en.html' => 'Bandeau des actualités · Anglais',
  ];

  public static function peutModifier(AccountInterface $compte, bool $deleguer = FALSE): bool {
    if (!$compte->isAuthenticated() || !User::load($compte->id())?->isActive()) {
      return FALSE;
    }
    $db = \Drupal::database();
    if (!$db->schema()->tableExists('umrs1144_unite')) {
      return FALSE;
    }
    if ($compte->hasPermission('administer users')) {
      return TRUE;
    }
    $requete = $db->select('umrs1144_unite', 'u')->condition('uid', $compte->id());
    if ($deleguer) {
      $requete->condition('responsable', 1);
    }
    return (bool) $requete->countQuery()->execute()->fetchField();
  }

  public static function acces(AccountInterface $account): AccessResult {
    return AccessResult::allowedIf(self::peutModifier($account))->setCacheMaxAge(0);
  }

  public static function accesDroits(AccountInterface $account): AccessResult {
    return AccessResult::allowedIf(self::peutModifier($account, TRUE))->setCacheMaxAge(0);
  }

  /** Inventaire produit par construire.sh à partir des pages qui ont un <main>. */
  private static function pages(): array {
    $profil = \Drupal::service('extension.list.profile')->getPath('umrs1144');
    $fichier = \Drupal::root() . '/' . $profil . '/interface/equipes/pages.json';
    $pages = json_decode(file_get_contents($fichier), TRUE, 512, JSON_THROW_ON_ERROR);
    $prioritaires = ['index.html' => 'Accueil · Français', 'en.html' => 'Accueil · Anglais', 'unite.html' => 'L’unité · Recherches, historique, direction et missions', 'unit.html' => 'L’unité · Anglais',
      'formations.html' => 'Formations et écoles doctorales · Français', 'training.html' => 'Formations et écoles doctorales · Anglais',
      'tutoriels.html' => 'Tutoriels · Français', 'tutorials.html' => 'Tutoriels · Anglais'];
    asort($pages, SORT_NATURAL | SORT_FLAG_CASE);
    return array_intersect_key($prioritaires, $pages) + self::COMMUNS + $pages;
  }

  public function editeur(): array {
    return [
      '#theme' => 'umrs1144_unite',
      '#pages' => self::pages(),
      '#droits' => self::peutModifier($this->currentUser(), TRUE),
      '#publication' => Depot::configure(),
      '#cache' => ['max-age' => 0],
      '#attached' => [
        'library' => ['umrs1144/unite'],
        'drupalSettings' => ['umrsUnite' => [
          'donnees' => Url::fromRoute('umrs1144.unite_donnees')->toString(),
          'publier' => Url::fromRoute('umrs1144.unite_publier')->toString(),
          'equipes' => Url::fromRoute('umrs1144.equipes')->toString(),
          'actualites' => Url::fromRoute('umrs1144.unite_actualites')->toString(),
          'etat' => Url::fromRoute('umrs1144.equipe_etat')->toString(),
          'jeton' => \Drupal::csrfToken()->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
          'publication' => Depot::configure(),
          'site' => Depot::SITE,
          'navigation' => file_get_contents(dirname(__DIR__, 2) . '/interface/equipes/navigation.svg'),
          'uid' => $this->currentUser()->id(),
        ]],
      ],
    ];
  }

  private static function verifierPage(mixed $page): void {
    if (!is_string($page) || !isset(self::pages()[$page])) {
      throw new \InvalidArgumentException('Page inconnue.');
    }
  }

  private static function apercuAccueil(string $langue): array {
    $texte = Depot::pagePublique("assets/data/selection-$langue.json");
    $valeur = json_decode($texte, TRUE);
    if (!is_array($valeur['choix'] ?? NULL) || !isset($valeur['grille'], $valeur['collaboration'])) {
      return [];
    }
    return $valeur;
  }

  public function donnees(Request $requete): JsonResponse {
    if (!self::peutModifier($this->currentUser())) {
      return new JsonResponse(['erreur' => 'Accès refusé.'], 403);
    }
    try {
      $page = $requete->query->get('page', '');
      self::verifierPage($page);
      $commit = Depot::tete();
      [$texte, $sha] = Depot::source($commit, $page);
      $commun = isset(self::COMMUNS[$page]);
      $publique = $commun ? '' : Depot::pagePublique($page);
      $donnees = (new PagePublique($texte, $commun))->decrire($publique);
      // Reprendre les styles déployés même si le gabarit source porte une empreinte ancienne.
      if ($publique && preg_match_all('~href="(assets/css/[a-z-]+\.css)\?v=([a-f0-9]+)"~', $publique, $styles, PREG_SET_ORDER)) {
        foreach ($styles as [$balise, $chemin, $version]) {
          $donnees['html'] = preg_replace('~href="' . preg_quote($chemin, '~') . '\?v=[a-f0-9]+"~', $balise, $donnees['html']);
        }
      }
      $donnees['version'] = $sha;
      $donnees['page'] = $page;
      if ($commun) {
        $donnees['page'] = str_ends_with($page, '-en.html') ? 'en.html' : 'index.html';
        if ($page === 'partials/participation-formulaire.html') {
          $donnees['page'] = 'participer-a-une-etude.html';
          $donnees['html'] = str_replace('{accord}', 'Consentement adapté à l’étude', $donnees['html']);
        }
        $cadre = Depot::pagePublique($donnees['page']);
        if (!$cadre) {
          [$cadre] = Depot::source($commit, $donnees['page']);
        }
        $partie = $donnees['html'];
        if (str_starts_with($page, 'partials/header') || str_starts_with($page, 'partials/footer')) {
          $nom = str_contains($page, 'header') ? 'en-tete' : 'pied';
          $donnees['html'] = preg_replace_callback("~<!-- $nom:debut -->.*?<!-- $nom:fin -->~s", fn() => $partie, $cadre);
        }
        else {
          $partie = preg_replace('~</?template\b[^>]*>~', '', $partie);
          $donnees['html'] = preg_replace_callback('~<main\b[^>]*>.*?</main>~s', fn() => '<main>' . $partie . '</main>', $cadre);
        }
      }
      if ($chemin = Rubriques::chemin($page)) {
        [$source, $donnees['revision']] = Depot::source($commit, $chemin);
        $donnees['rubriques'] = Rubriques::decrire($page, json_decode($source, TRUE, 512, JSON_THROW_ON_ERROR));
      }
      if (isset($donnees['rubriques']['science'])) {
        $donnees['ressources'] = [];
        $notices = json_decode(Depot::pagePublique('assets/data/sources-focus.json'), TRUE);
        $donnees['notices'] = is_array($notices) ? array_values(array_filter($notices, static fn($n) => !empty($n['affilie']))) : NULL;
        $equipes = [];
        foreach (Depot::dossier($commit, 'content/equipes') as $nom => $empreinte) {
          if (preg_match('/^equipe-[1-5]\.json$/D', $nom)) {
            $equipes["content/equipes/$nom"] = $empreinte;
          }
        }
        foreach (Depot::lireJson($commit, $equipes) as $equipe) {
          foreach ($equipe['ressources_ouvertes'] ?? [] as $entree) {
            if (($entree['affichage'] ?? '') === 'oui') {
              $donnees['ressources'][$equipe['num']][] = array_intersect_key($entree, Equipe::CHAMPS_RESSOURCE);
            }
          }
        }
      }
      $langue = Rubriques::langueAccueil($page);
      if ($langue && str_contains($texte, 'data-home="principal"')) {
        $apercu = self::apercuAccueil($langue);
        if ($apercu) {
          [$json, $empreinte] = Depot::source($commit, "content/accueil-$langue.json");
          $donnees['revisionAccueil'] = [$empreinte, hash('sha256', serialize($apercu))];
          $donnees['selection'] = $apercu;
          $donnees['rubriques']['accueil'] = Rubriques::accueil(json_decode($json, TRUE, 64, JSON_THROW_ON_ERROR), $apercu);
        }
        else {
          $donnees['attenteAccueil'] = TRUE;
        }
      }
      if ($page === 'unite.html') {
        $fichiers = [];
        foreach (Depot::dossier($commit, 'content/membres') as $nom => $empreinte) {
          if (preg_match('/^[a-z0-9-]+\.json$/D', $nom)) {
            $fichiers['content/membres/' . $nom] = $empreinte;
          }
        }
        $membres = [];
        foreach (Depot::lireJson($commit, $fichiers) as $chemin => $fiche) {
          $membres[basename($chemin, '.json')] = [
            'nom' => trim(($fiche['prenom'] ?? '') . ' ' . $fiche['nom']),
            'grade' => $fiche['grade'] ?? '', 'photo' => $fiche['photo'] ?? '',
          ];
        }
        uasort($membres, fn($a, $b) => strnatcasecmp($a['nom'], $b['nom']));
        $donnees['membres'] = $membres;
      }
      return new JsonResponse($donnees, 200, ['Cache-Control' => 'private, no-store']);
    }
    catch (\InvalidArgumentException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 400);
    }
    catch (\Exception $e) {
      return new JsonResponse(['erreur' => 'Lecture du site impossible. Réessayez dans quelques instants.'], 502);
    }
  }

  public function publier(Request $requete): JsonResponse {
    if (!self::peutModifier($this->currentUser())) {
      return new JsonResponse(['erreur' => 'Accès refusé.'], 403);
    }
    try {
      $corps = json_decode($requete->getContent(), TRUE, 64, JSON_THROW_ON_ERROR);
      $page = $corps['page'] ?? NULL;
      self::verifierPage($page);
      foreach (['champs', 'ajouts', 'retraits', 'rubriques'] as $cle) {
        if (!is_array($corps[$cle] ?? NULL)) {
          throw new \InvalidArgumentException('Modifications illisibles.');
        }
      }
      $commit = Depot::tete();
      $attendus = $ecrire = $images = [];
      if ($corps['champs'] || $corps['ajouts'] || $corps['retraits']) {
        [$source, $sha] = Depot::source($commit, $page);
        if ($sha !== ($corps['version'] ?? NULL)) {
          throw new ConflitException($page);
        }
        $modele = new PagePublique($source, isset(self::COMMUNS[$page]));
        $texte = $modele->appliquer($corps['champs'], $corps['ajouts'], $corps['retraits'], $images);
        // Ce formulaire est interpolé par le générateur. Ses deux variables
        // et le mécanisme de recueil du consentement restent sous son contrôle.
        if ($page === 'partials/participation-formulaire.html'
            && (substr_count($texte, '{id}') !== 1 || substr_count($texte, '{accord}') !== 1
              || strpbrk(str_replace(['{id}', '{accord}'], '', $texte), '{}') !== FALSE)) {
          throw new \InvalidArgumentException('Les accolades sont réservées au formulaire de participation.');
        }
        if ($texte !== $source) {
          $ecrire[$page] = $texte;
          $attendus[$page] = $sha;
        }
      }
      if (array_key_exists('accueil', $corps['rubriques'])) {
        $langue = Rubriques::langueAccueil($page);
        if (!$langue || !is_array($corps['rubriques']['accueil'])) {
          throw new \InvalidArgumentException('Réglages réservés aux pages d’accueil.');
        }
        $chemin = "content/accueil-$langue.json";
        [$json, $sha] = Depot::source($commit, $chemin);
        $apercu = self::apercuAccueil($langue);
        if (!$apercu || ($corps['revisionAccueil'] ?? NULL) !== [$sha, hash('sha256', serialize($apercu))]) {
          throw new ConflitException($chemin);
        }
        $source = json_decode($json, TRUE, 64, JSON_THROW_ON_ERROR);
        $resultat = Rubriques::selection($source, $corps['rubriques']['accueil'], $apercu, $attendus);
        unset($corps['rubriques']['accueil']);
        if ($resultat !== $source) {
          $ecrire[$chemin] = Equipe::json($resultat);
          $attendus[$chemin] = $sha;
        }
      }
      if ($corps['rubriques']) {
        $chemin = Rubriques::chemin($page);
        if (!$chemin) {
          throw new \InvalidArgumentException('Rubrique inconnue pour cette page.');
        }
        [$json, $sha] = Depot::source($commit, $chemin);
        if ($sha !== ($corps['revision'] ?? NULL)) {
          throw new ConflitException($chemin);
        }
        $source = json_decode($json, TRUE, 512, JSON_THROW_ON_ERROR);
        $membres = $page === 'unite.html' ? Depot::dossier($commit, 'content/membres') : [];
        $resultat = Rubriques::appliquer($page, $source, $corps['rubriques'], $membres, $attendus);
        if ($resultat !== $source) {
          $ecrire[$chemin] = Equipe::json($resultat);
          $attendus[$chemin] = $sha;
        }
      }
      if (!$ecrire) {
        throw new \InvalidArgumentException('Aucune modification à publier.');
      }
      $commit = Depot::enregistrer($ecrire, $images, [], $attendus, 'Intranet : mise à jour de ' . self::pages()[$page]);
      \Drupal::logger('umrs1144')->notice('Publication du site public (@page, @commit).', ['@page' => $page, '@commit' => $commit]);
      return new JsonResponse(['commit' => $commit], 200, ['Cache-Control' => 'private, no-store']);
    }
    catch (ConflitException $e) {
      return new JsonResponse(['erreur' => 'Cette page a changé depuis son ouverture. Votre brouillon est conservé. Comparez-le avec la nouvelle version avant de publier.'], 409);
    }
    catch (\InvalidArgumentException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 422);
    }
    catch (\JsonException | \TypeError $e) {
      return new JsonResponse(['erreur' => 'Les modifications sont illisibles ou trop volumineuses.'], 400);
    }
    catch (\Exception $e) {
      return new JsonResponse(['erreur' => 'Enregistrement non confirmé. Vérifiez la version du site avant de réessayer.'], 502);
    }
  }

}
