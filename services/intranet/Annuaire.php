<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Controller\ControllerBase;
use Drupal\user\UserInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Annuaire des comptes actifs et liens vers leurs fiches scientifiques publiques. */
class Annuaire extends ControllerBase {

  private function normaliser(string $texte): string {
    $ascii = \Drupal::transliteration()->transliterate($texte, 'fr');
    return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower($ascii)));
  }

  private function nom(UserInterface $compte): string {
    $nom = (string) $compte->getDisplayName();
    if (str_contains($nom, '@')) {
      return ucwords(str_replace(['.', '_'], ' ', strstr($nom, '@', TRUE)));
    }
    return $nom;
  }

  /** La requête vers le site public ne contient aucun nom ni terme recherché. */
  private function indexPublic(): array {
    $cle = 'umrs1144:annuaire_public';
    if ($cache = \Drupal::cache()->get($cle)) {
      return $cache->data;
    }
    $index = [];
    try {
      $reponse = \Drupal::httpClient()->get('https://umrs1144.fr/assets/data/membres.json', ['timeout' => 3]);
      $donnees = json_decode((string) $reponse->getBody(), TRUE, 512, JSON_THROW_ON_ERROR);
      foreach ($donnees['membres'] as $fiche) {
        if (!preg_match('~^membres/[a-z0-9-]+\.html$~D', $fiche['url'])) {
          continue;
        }
        $nom = $this->normaliser($fiche['prenom'] . ' ' . $fiche['nom']);
        $index[$nom][] = [
          'fonction' => $fiche['fonction'] ?: ($fiche['grade_label'] ?: $fiche['role_label']),
          'equipe' => $fiche['equipe'] ? 'Équipe ' . $fiche['equipe'] : '',
          'site' => $fiche['site'],
          'url' => 'https://umrs1144.fr/' . $fiche['url'],
        ];
      }
      $duree = 3600;
    }
    catch (\GuzzleHttp\Exception\GuzzleException | \JsonException $e) {
      // En l’absence de source récente, ne pas prolonger une habilitation.
      $index = [];
      $duree = 60;
    }
    \Drupal::cache()->set($cle, $index, time() + $duree);
    return $index;
  }

  /** Une modification libre du nom affiché ne confère jamais de nouveaux droits. */
  public static function identifier(UserInterface $compte): void {
    $annuaire = new self();
    $nom = $annuaire->normaliser($annuaire->nom($compte));
    \Drupal::keyValue('umrs1144.identites')->set($compte->id(), hash('sha256', $nom));
    drupal_static_reset('umrs1144.equipes');
  }

  private function rapprochement(): array {
    $comptes = $this->entityTypeManager()->getStorage('user')->loadByProperties(['status' => 1]);
    $noms = [];
    foreach ($comptes as $id => $compte) {
      if ($id) {
        $noms[$id] = $this->nom($compte);
      }
    }
    $cles = array_map([$this, 'normaliser'], $noms);
    $occurrences = array_count_values($cles);
    asort($cles, SORT_NATURAL);
    $public = $this->indexPublic();
    $fiches = [];
    foreach ($cles as $id => $cle) {
      $fiches[$id] = $occurrences[$cle] === 1 && count($public[$cle] ?? []) === 1 ? $public[$cle][0] : [];
    }
    return [$noms, $cles, $fiches];
  }

  public static function equipe(int $uid): int {
    $equipes = &drupal_static('umrs1144.equipes');
    if ($equipes === NULL) {
      $equipes = [];
      $identites = \Drupal::keyValue('umrs1144.identites')->getAll();
      if ($identites) {
        [, $cles, $fiches] = (new self())->rapprochement();
        foreach ($cles as $id => $cle) {
          if ($cle !== '' && ($identites[$id] ?? '') === hash('sha256', $cle)
              && preg_match('/^Équipe ([1-5])$/D', $fiches[$id]['equipe'] ?? '', $m)) {
            $equipes[$id] = (int) $m[1];
          }
        }
      }
    }
    return $equipes[$uid] ?? 0;
  }

  public function page(Request $requete, int $uid = 0): array {
    [$noms, $cles, $fiches] = $this->rapprochement();
    if ($uid && !isset($noms[$uid])) {
      throw new NotFoundHttpException();
    }
    $recherche = mb_substr(trim((string) $requete->query->get('q', '')), 0, 100);
    $mots = array_filter(explode(' ', $this->normaliser($recherche)), 'strlen');
    $membres = [];
    foreach ($cles as $id => $cle) {
      if ($uid && $uid !== $id) {
        continue;
      }
      $fiche = $fiches[$id];
      $texte = $cle . ' ' . $this->normaliser(($fiche['fonction'] ?? '') . ' ' . ($fiche['equipe'] ?? ''));
      if (!$uid && array_filter($mots, fn($mot) => !str_contains($texte, $mot))) {
        continue;
      }
      $membres[] = ['uid' => $id, 'nom' => $noms[$id], 'initiales' => Salons::initiales($noms[$id])] + $fiche;
    }
    $total = count($membres);
    $commun = [];
    $messagerie = $uid && Salons::conversationsPretes();
    if ($uid) {
      $filtreSalons = $messagerie ? ' WHERE s.conversation IS NULL' : '';
      $commun = \Drupal::database()->query('SELECT s.id, s.nom FROM {umrs1144_salon} s
        INNER JOIN {umrs1144_membre} moi ON moi.salon = s.id AND moi.uid = :moi
        INNER JOIN {umrs1144_membre} autre ON autre.salon = s.id AND autre.uid = :uid' . $filtreSalons . '
        ORDER BY s.nom', [':moi' => $this->currentUser()->id(), ':uid' => $uid])->fetchAllKeyed();
    }
    else {
      $page = \Drupal::service('pager.manager')->createPager($total, 24)->getCurrentPage();
      $membres = array_slice($membres, $page * 24, 24);
    }
    return [
      '#theme' => 'umrs1144_annuaire', '#title' => $uid ? $noms[$uid] : 'Annuaire',
      '#detail' => (bool) $uid, '#recherche' => $recherche, '#membres' => $membres,
      '#ecrire_en_prive' => $messagerie && $uid !== (int) $this->currentUser()->id(),
      '#total' => $total, '#commun' => $commun, '#pager' => $uid ? NULL : ['#type' => 'pager'],
      '#cache' => ['max-age' => 0],
    ];
  }

}
