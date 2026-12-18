<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Session\AccountInterface;
use Drupal\Core\Site\Settings;
use Drupal\umrs1144\Form\Demandes;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\KernelEvents;

/** Un total par semaine, sans journal des pages visitées ni du temps de présence. */
final class Frequentation implements EventSubscriberInterface {

  public static function getSubscribedEvents(): array {
    return [KernelEvents::RESPONSE => ['visite', -15]];
  }

  private static function maintenant(): \DateTimeImmutable {
    return (new \DateTimeImmutable('@' . \Drupal::time()->getRequestTime()))->setTimezone(new \DateTimeZone('Europe/Paris'));
  }

  public function visite(ResponseEvent $event): void {
    if (!$event->isMainRequest() || !$event->getRequest()->isMethod('GET') || $event->getResponse()->getStatusCode() !== 200
      || !str_starts_with((string) $event->getResponse()->headers->get('Content-Type'), 'text/html')) {
      return;
    }
    try {
      self::compter(\Drupal::currentUser());
    }
    catch (\Exception $e) {
      // Ne bloquer ni une connexion ni la navigation en cas d’incident de comptage.
      \Drupal::logger('umrs1144')->warning('Le compteur hebdomadaire est indisponible.');
    }
  }

  public static function compter(AccountInterface $compte): void {
    if (!$compte->isAuthenticated() || !$compte->id()) {
      return;
    }
    $lundi = self::maintenant()->modify('monday this week')->setTime(0, 0);
    $semaine = $lundi->getTimestamp();
    $empreinte = hash_hmac('sha256', 'visite:' . $semaine . ':' . $compte->id(), Settings::getHashSalt());
    $vus = \Drupal::keyValueExpirable('umrs1144.visites');
    $db = \Drupal::database();
    if ($vus->has($empreinte) || !$db->schema()->tableExists('umrs1144_frequentation')) {
      return;
    }
    $verrou = 'umrs1144.visite.' . $empreinte;
    if (!\Drupal::lock()->acquire($verrou, 10)) {
      return;
    }
    try {
      if ($vus->has($empreinte)) {
        return;
      }
      $transaction = $db->startTransaction();
      try {
        $db->merge('umrs1144_frequentation')->insertFields(['actifs' => 1])
          ->key('semaine', $semaine)->expression('actifs', 'actifs + 1')->execute();
        $vus->setWithExpire($empreinte, TRUE, $lundi->modify('+1 week')->getTimestamp() - \Drupal::time()->getRequestTime());
      }
      catch (\Throwable $e) {
        $transaction->rollBack();
        throw $e;
      }
      finally {
        unset($transaction);
      }
    }
    finally {
      \Drupal::lock()->release($verrou);
    }
  }

  public static function entretien(): void {
    $db = \Drupal::database();
    if ($db->schema()->tableExists('umrs1144_frequentation')) {
      $limite = self::maintenant()->modify('monday this week')->setTime(0, 0)->modify('-11 weeks');
      $db->delete('umrs1144_frequentation')->condition('semaine', $limite->getTimestamp(), '<')->execute();
    }
  }

  /** Comptage en base, avec les bornes locales y compris lors des changements d’heure. */
  private static function totaux($requete, string $champ, \DateTimeImmutable $debut, string $pas): array {
    $periodes = [];
    for ($i = 0; $i < 12; $i++) {
      $fin = $debut->modify('+1 ' . $pas);
      $periodes[] = $debut;
      $requete->addExpression("COUNT(CASE WHEN $champ >= :debut$i AND $champ < :fin$i THEN 1 END)", 'total' . $i,
        [':debut' . $i => $debut->getTimestamp(), ':fin' . $i => $fin->getTimestamp()]);
      $debut = $debut->modify('-1 ' . $pas);
    }
    $resultat = $requete->condition($champ, $periodes[11]->getTimestamp(), '>=')->execute()->fetchAssoc();
    $totaux = [];
    foreach ($periodes as $i => $borne) {
      $totaux[$borne->getTimestamp()] = (int) $resultat['total' . $i];
    }
    return $totaux;
  }

  /**
   * Un graphique en barres : des chiffres agrégés seulement, aucune donnée individuelle.
   * Les barres sont des rectangles SVG (géométrie, aucun attribut style) ; le graphique est masqué aux lecteurs d’écran.
   */
  private static function graphique(string $titre, array $points): string {
    $max = max(1, ...array_map(fn($p) => (int) $p[1], $points));
    $e = fn($t) => \Drupal\Component\Utility\Html::escape((string) $t);
    $colonnes = '';
    foreach ($points as [$etiquette, $valeur]) {
      $hauteur = $valeur === NULL ? 0 : max($valeur ? 2 : 0, (int) round(100 * $valeur / $max));
      $colonnes .= '<div class="stats-colonne' . ($valeur === NULL ? ' stats-colonne--vide' : '') . '">'
        . '<span class="stats-valeur">' . ($valeur === NULL ? '–' : (int) $valeur) . '</span>'
        . '<svg class="stats-barre" viewBox="0 0 10 100" preserveAspectRatio="none" focusable="false"><rect x="0" y="' . (100 - $hauteur) . '" width="10" height="' . $hauteur . '"/></svg>'
        . '<span class="stats-etiquette">' . $e($etiquette) . '</span></div>';
    }
    return '<figure class="stats-graphique"><figcaption>' . $e($titre) . '</figcaption><div class="stats-barres" aria-hidden="true">' . $colonnes . '</div></figure>';
  }

  public function page(): array {
    if (!Demandes::acces(\Drupal::currentUser())->isAllowed()) {
      throw new AccessDeniedHttpException();
    }
    $db = \Drupal::database();
    $lundi = self::maintenant()->modify('monday this week')->setTime(0, 0);
    $mois = self::maintenant()->modify('first day of this month')->setTime(0, 0);
    $actifs = $db->select('umrs1144_frequentation', 'f')->fields('f', ['semaine', 'actifs'])->execute()->fetchAllKeyed();
    $debut = (int) \Drupal::state()->get('umrs1144.debut_mesure', \Drupal::time()->getRequestTime());
    $premiere = (new \DateTimeImmutable('@' . $debut))->setTimezone($lundi->getTimezone());
    $mesure = $premiere->modify('monday this week')->setTime(0, 0)->getTimestamp();

    // Même pour un gestionnaire participant, aucun salon privé ni aucune conversation.
    $messages = $db->select('umrs1144_message', 'm');
    $messages->innerJoin('umrs1144_salon', 's', 's.id = m.salon');
    $messages->condition('s.acces', ['ouvert', 'tous'], 'IN')->isNull('s.conversation');
    $semaines = [];
    foreach (self::totaux($messages, 'm.created', $lundi, 'week') as $date => $total) {
      $semaines[] = [$lundi->format('d/m/Y'), $date < $mesure ? 'Non mesuré' : (int) ($actifs[$date] ?? 0), $total];
      $lundi = $lundi->modify('-1 week');
    }
    $demandes = $db->select('webform_submission', 'w')->condition('w.webform_id', Demandes::TYPES, 'IN')->condition('w.in_draft', 0);
    $mensuel = [];
    foreach (self::totaux($demandes, 'w.completed', $mois, 'month') as $total) {
      $mensuel[] = [$mois->format('m/Y'), $total];
      $mois = $mois->modify('-1 month');
    }
    // Petits graphiques en barres, du plus ancien au plus récent ; les tableaux restent dessous pour les lecteurs d’écran.
    $chrono = array_reverse($semaines);
    $graphiques = [
      self::graphique('Membres actifs par semaine', array_map(fn($l) => [substr($l[0], 0, 5), is_int($l[1]) ? $l[1] : NULL], $chrono)),
      self::graphique('Messages par semaine', array_map(fn($l) => [substr($l[0], 0, 5), $l[2]], $chrono)),
      self::graphique('Demandes reçues par mois', array_map(fn($l) => [substr($l[0], 0, 3) . substr($l[0], -2), $l[1]], array_reverse($mensuel))),
    ];
    return [
      '#cache' => ['max-age' => 0],
      '#attached' => ['library' => ['umrs1144/statistiques']],
      'graphiques' => ['#markup' => \Drupal\Core\Render\Markup::create('<div class="stats-graphiques">' . implode('', $graphiques) . '</div>')],
      'lecture' => ['#markup' => '<p>Un membre actif a consulté au moins une page après connexion. Le comptage a commencé le ' . $premiere->format('d/m/Y') . '. La semaine commence le lundi à minuit, heure de Paris. La première semaine de mesure et les périodes en cours peuvent être incomplètes.</p>'],
      'semaines' => ['#type' => 'table', '#caption' => 'Les douze dernières semaines', '#header' => ['Semaine du', 'Membres actifs', 'Messages'], '#rows' => $semaines],
      'portee' => ['#markup' => '<p>Seuls les messages conservés dans le salon de l’unité et les salons ouverts sont comptés. Les demandes correspondent aux envois conservés, hors brouillons.</p>'],
      'mois' => ['#type' => 'table', '#caption' => 'Les douze derniers mois', '#header' => ['Mois', 'Demandes reçues'], '#rows' => $mensuel],
    ];
  }
}
