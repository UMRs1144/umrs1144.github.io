<?php

namespace Drupal\umrs1144;

use GuzzleHttp\Exception\RequestException;
use GuzzleHttp\Pool;
use GuzzleHttp\Psr7\Request as Requete;

/**
 * Accès au dépôt GitHub du site public (https://umrs1144.fr/), dont le contenu est rangé dans content/*.json.
 *
 * Le dépôt reste la seule source du site : l'intranet lit les fiches d'un instantané cohérent (un commit précis de
 * main), puis enregistre les modifications en un commit (pages, fiches JSON et images ensemble).
 * GitHub Actions (« Publier le site ») vérifie, construit et publie ; un contenu invalide n'est jamais mis en ligne.
 *
 * Le jeton GitHub (fine-grained, dépôt UMRs1144/umrs1144.github.io, droits Contents : lecture et écriture,
 * Actions : lecture) ne vit que sur l'hébergement : $settings['umrs1144_github_jeton'] dans settings.php, ou la
 * page /admin/config/umrs1144/equipes (enregistré dans l'état Drupal, jamais exporté ni versionné).
 */
final class Depot {

  const DEPOT = 'UMRs1144/umrs1144.github.io';
  const BRANCHE = 'main';
  const API = 'https://api.github.com/repos/' . self::DEPOT;
  const BRUT = 'https://raw.githubusercontent.com/' . self::DEPOT;
  const SITE = 'https://umrs1144.fr/';

  /** Le jeton configuré, ou une chaîne vide. */
  public static function jeton(): string {
    $reglage = (string) \Drupal\Core\Site\Settings::get('umrs1144_github_jeton', '');
    return $reglage !== '' ? $reglage : (string) \Drupal::state()->get('umrs1144.github_jeton', '');
  }

  public static function configure(): bool {
    return self::jeton() !== '';
  }

  private static function entetes(): array {
    $entetes = ['Accept' => 'application/vnd.github+json', 'X-GitHub-Api-Version' => '2022-11-28', 'User-Agent' => 'intranet-umrs1144'];
    if (self::configure()) {
      $entetes['Authorization'] = 'Bearer ' . self::jeton();
    }
    return $entetes;
  }

  /** Appel de l'API GitHub ; renvoie le JSON décodé ou lève une \RuntimeException lisible. */
  public static function api(string $methode, string $chemin, ?array $corps = NULL): array {
    $options = ['headers' => self::entetes(), 'timeout' => 30, 'http_errors' => FALSE];
    if ($corps !== NULL) {
      $options['json'] = $corps;
    }
    $reponse = \Drupal::httpClient()->request($methode, str_starts_with($chemin, 'https://') ? $chemin : self::API . $chemin, $options);
    $code = $reponse->getStatusCode();
    $json = json_decode((string) $reponse->getBody(), TRUE) ?: [];
    if ($code >= 400) {
      $erreur = new \RuntimeException(match (TRUE) {
        $code === 401 => 'Jeton GitHub refusé (expiré ou révoqué) : prévenez l’administrateur de l’intranet.',
        $code === 403 => 'GitHub refuse l’accès (droits du jeton ou limite d’appels atteinte). Réessayez dans quelques minutes.',
        $code === 404 => 'Élément introuvable sur GitHub.',
        default => 'GitHub ne répond pas comme prévu (' . $code . ' : ' . ($json['message'] ?? 'erreur') . ').',
      }, $code);
      throw $erreur;
    }
    return $json;
  }

  /** Identifiant du dernier commit de main. */
  public static function tete(): string {
    return (string) self::api('GET', '/git/ref/heads/' . self::BRANCHE)['object']['sha'];
  }

  /**
   * Liste d'un dossier au commit donné : [nom de fichier => empreinte du blob].
   */
  public static function dossier(string $commit, string $chemin): array {
    $liste = [];
    $suffixe = $chemin === '.' ? '' : '/' . $chemin;
    foreach (self::api('GET', '/contents' . $suffixe . '?ref=' . $commit) as $entree) {
      if (($entree['type'] ?? '') === 'file') {
        $liste[$entree['name']] = $entree['sha'];
      }
    }
    return $liste;
  }

  /**
   * Fichiers JSON d'un commit, lus en parallèle et gardés en cache par empreinte de blob (un fichier inchangé
   * n'est jamais relu). $fichiers : [chemin => empreinte]. Renvoie [chemin => tableau décodé].
   */
  public static function lireJson(string $commit, array $fichiers): array {
    $cache = \Drupal::cache();
    $resultats = [];
    $manquants = [];
    foreach ($fichiers as $chemin => $empreinte) {
      $deja = $cache->get('umrs1144:blob:' . $empreinte);
      if ($deja) {
        $resultats[$chemin] = $deja->data;
      }
      else {
        $manquants[$chemin] = $empreinte;
      }
    }
    if ($manquants) {
      $client = \Drupal::httpClient();
      $chemins = array_keys($manquants);
      $requetes = function () use ($chemins, $commit) {
        foreach ($chemins as $chemin) {
          yield new Requete('GET', self::BRUT . '/' . $commit . '/' . implode('/', array_map('rawurlencode', explode('/', $chemin))), ['User-Agent' => 'intranet-umrs1144']);
        }
      };
      $erreurs = [];
      (new Pool($client, $requetes(), [
        'concurrency' => 12,
        'options' => ['timeout' => 30],
        'fulfilled' => function ($reponse, $index) use (&$resultats, &$erreurs, $chemins, $manquants, $cache) {
          $chemin = $chemins[$index];
          $donnees = json_decode((string) $reponse->getBody(), TRUE);
          if (!is_array($donnees)) {
            $erreurs[] = $chemin;
            return;
          }
          $resultats[$chemin] = $donnees;
          $cache->set('umrs1144:blob:' . $manquants[$chemin], $donnees, time() + 30 * 86400);
        },
        'rejected' => function ($raison, $index) use (&$erreurs, $chemins) {
          $erreurs[] = $chemins[$index];
        },
      ]))->promise()->wait();
      if ($erreurs) {
        throw new \RuntimeException('Lecture impossible sur GitHub : ' . implode(', ', array_slice($erreurs, 0, 3)) . '. Réessayez dans un instant.');
      }
    }
    return $resultats;
  }

  /** Lecture d’une source éditoriale de moins de 1 Mo, avec son empreinte Git. */
  public static function source(string $commit, string $chemin): array {
    $fichier = self::api('GET', '/contents/' . $chemin . '?ref=' . $commit);
    $texte = base64_decode($fichier['content'] ?? '', TRUE);
    if (!$texte || ($fichier['encoding'] ?? '') !== 'base64' || !isset($fichier['sha'])) {
      throw new \RuntimeException('Page illisible dans le dépôt du site.');
    }
    return [$texte, $fichier['sha']];
  }

  /**
   * Enregistre en un seul commit sur main.
   *
   * @param array $ecrire [chemin => contenu texte] (HTML et JSON)
   * @param array $images [chemin => octets] (images JPEG et PNG)
   * @param array $supprimer chemins à retirer
   * @param array $attendus [chemin => empreinte vue par l'éditeur, ou '' si le fichier ne doit pas exister] :
   *   si un fichier a changé entre-temps (autre éditeur, /admin, import), rien n'est enregistré.
   * @param string $message message du commit
   *
   * @return string identifiant du commit créé
   */
  public static function enregistrer(array $ecrire, array $images, array $supprimer, array $attendus, string $message): string {
    if (!self::configure()) {
      throw new \RuntimeException('La publication n’est pas encore activée : l’administrateur doit enregistrer le jeton GitHub.');
    }
    $blobs = [];
    for ($essai = 1; $essai <= 4; $essai++) {
      $tete = self::tete();
      // Vérifie que rien n'a bougé depuis la lecture de l'éditeur (un appel par dossier).
      $actuel = [];
      foreach (array_unique(array_map('dirname', array_keys($attendus))) as $dossier) {
        foreach (self::dossier($tete, $dossier) as $nom => $empreinte) {
          $actuel[$dossier === '.' ? $nom : $dossier . '/' . $nom] = $empreinte;
        }
      }
      foreach ($attendus as $chemin => $empreinte) {
        if (($actuel[$chemin] ?? '') !== $empreinte) {
          throw new ConflitException($chemin);
        }
      }
      // Vérifier le lot et toutes ses références avant de transférer une image.
      foreach ($images as $chemin => $octets) {
        $blobs[$chemin] ??= self::api('POST', '/git/blobs', ['content' => base64_encode($octets), 'encoding' => 'base64'])['sha'];
      }
      $arbre = [];
      foreach ($ecrire as $chemin => $contenu) {
        $arbre[] = ['path' => $chemin, 'mode' => '100644', 'type' => 'blob', 'content' => $contenu];
      }
      foreach ($blobs as $chemin => $empreinte) {
        $arbre[] = ['path' => $chemin, 'mode' => '100644', 'type' => 'blob', 'sha' => $empreinte];
      }
      foreach ($supprimer as $chemin) {
        $arbre[] = ['path' => $chemin, 'mode' => '100644', 'type' => 'blob', 'sha' => NULL];
      }
      $base = self::api('GET', '/git/commits/' . $tete)['tree']['sha'];
      $nouvelArbre = self::api('POST', '/git/trees', ['base_tree' => $base, 'tree' => $arbre])['sha'];
      $commit = self::api('POST', '/git/commits', ['message' => $message, 'tree' => $nouvelArbre, 'parents' => [$tete]])['sha'];
      try {
        self::api('PATCH', '/git/refs/heads/' . self::BRANCHE, ['sha' => $commit, 'force' => FALSE]);
        return $commit;
      }
      catch (\RuntimeException $e) {
        // 422 : main a avancé pendant l'enregistrement (autre publication) ; on recommence sur la nouvelle tête.
        if ($e->getCode() !== 422 || $essai === 4) {
          throw $e;
        }
        usleep(400000 * $essai);
      }
    }
    throw new \RuntimeException('Enregistrement impossible.');
  }

  /**
   * Avancement de la publication d'un commit : 'attente', 'construction', 'transfert', 'en-ligne' ou 'echec' (+ adresse du détail).
   *
   * « Publier le site » construit puis publie sur GitHub Pages ; « Préparer la version OVH » recopie ensuite le
   * site sur la branche suivie par l'hébergement de umrs1144.fr.
   */
  public static function etat(string $commit, bool $suite = FALSE): array {
    $executions = self::api('GET', '/actions/runs?head_sha=' . rawurlencode($commit) . '&per_page=20')['workflow_runs'] ?? [];
    $parNom = [];
    foreach ($executions as $e) {
      $parNom[$e['name']] ??= $e;
    }
    $publier = $parNom['Publier le site'] ?? NULL;
    $ovh = $parNom['Préparer la version OVH'] ?? NULL;
    // Un correctif ultérieur peut avoir publié la modification malgré l’échec du premier essai.
    if ((!$publier || $publier['status'] === 'completed') && self::enLigne($commit)) {
      return ['etat' => 'en-ligne'];
    }
    if (!$publier) {
      return ['etat' => 'attente'];
    }
    // Deux publications rapprochées : GitHub annule celle qui attendait et ne construit que la plus récente, qui
    // contient aussi ces modifications. On suit alors celle-là.
    if ($publier['status'] === 'completed' && $publier['conclusion'] === 'cancelled' && !$suite) {
      $suivantes = self::api('GET', '/actions/workflows/' . $publier['workflow_id'] . '/runs?branch=' . self::BRANCHE . '&event=push&per_page=10')['workflow_runs'] ?? [];
      foreach (array_reverse($suivantes) as $r) {
        if ($r['created_at'] > $publier['created_at'] && $r['conclusion'] !== 'cancelled') {
          return self::etat($r['head_sha'], TRUE);
        }
      }
      return ['etat' => 'construction', 'url' => $publier['html_url']];
    }
    if ($publier['status'] !== 'completed') {
      $etat = $publier['status'] === 'in_progress' ? 'construction' : 'attente';
      return ['etat' => $etat, 'url' => $publier['html_url']];
    }
    if ($publier['conclusion'] !== 'success') {
      return ['etat' => 'echec', 'phase' => 'construction', 'url' => $publier['html_url']];
    }
    if ($ovh && $ovh['status'] === 'completed' && $ovh['conclusion'] !== 'success') {
      return ['etat' => 'echec', 'phase' => 'transfert', 'url' => $ovh['html_url']];
    }
    return ['etat' => 'transfert', 'url' => $ovh['html_url'] ?? $publier['html_url']];
  }

  /** Confirmer une publication uniquement sur le domaine officiel. */
  private static function enLigne(string $commit): bool {
    $cle = 'umrs1144:publie:' . $commit;
    if (\Drupal::cache()->get($cle)) {
      return TRUE;
    }
    try {
      $version = \Drupal::httpClient()->get(self::SITE . 'version-site.txt', [
        'timeout' => 5, 'query' => ['v' => time()], 'headers' => ['Cache-Control' => 'no-cache'],
      ]);
      if (in_array($commit, explode("\n", trim((string) $version->getBody())), TRUE)) {
        \Drupal\Core\Cache\Cache::invalidateTags(['umrs1144:apercus']);
        \Drupal::cache()->set($cle, TRUE, time() + 1800);
        return TRUE;
      }
    }
    catch (\GuzzleHttp\Exception\GuzzleException $e) {
      // Réessayer au prochain contrôle, sans annoncer une mise en ligne non confirmée.
    }
    return FALSE;
  }

  /** Vérifie le jeton : renvoie un texte d'état pour la page d'administration. */
  public static function diagnostic(): string {
    if (!self::configure()) {
      return 'Aucun jeton : les chefs d’équipe peuvent préparer leurs modifications, mais pas les publier.';
    }
    try {
      $depot = self::api('GET', '');
      return !empty($depot['permissions']['push'])
        ? 'Jeton valide : publication active sur ' . self::DEPOT . '.'
        : 'Jeton reconnu, mais sans droit d’écriture sur ' . self::DEPOT . ' (Contents : Read and write).';
    }
    catch (\RuntimeException $e) {
      return $e->getMessage();
    }
  }

  /** Page publique du site, pour l'aperçu (gardée 5 minutes). */
  public static function pagePublique(string $chemin): string {
    $cle = 'umrs1144:apercu:' . $chemin;
    if ($deja = \Drupal::cache()->get($cle)) {
      return $deja->data;
    }
    try {
      $reponse = \Drupal::httpClient()->get(self::SITE . $chemin, ['timeout' => 20, 'headers' => ['User-Agent' => 'intranet-umrs1144']]);
    }
    catch (\GuzzleHttp\Exception\GuzzleException $e) {
      return '';
    }
    $html = (string) $reponse->getBody();
    \Drupal::cache()->set($cle, $html, time() + 300, ['umrs1144:apercus']);
    return $html;
  }

}
