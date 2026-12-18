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

  /**
   * Dernière sauvegarde réussie, d’après ce que la tâche horaire enregistre (tache.php) : le journal
   * intranet-prive/sauvegarde.log, réécrit à chaque essai (« date Succès » ou « date message »), et les archives
   * quotidiennes vérifiées intranet-prive/sauvegardes/jour-AAAA-MM-JJ.zip. Sans trace, rien n’est supposé.
   */
  public static function sauvegarde(?string $prive = NULL): array {
    $prive ??= dirname((string) Settings::get('file_private_path', ''));
    $paris = new \DateTimeZone('Europe/Paris');
    $reussite = NULL;
    $avecHeure = FALSE;
    $echec = NULL;
    $journal = is_file("$prive/sauvegarde.log") && is_readable("$prive/sauvegarde.log") ? (string) file_get_contents("$prive/sauvegarde.log", FALSE, NULL, 0, 512) : '';
    if (preg_match('/^(\S+) (.+)$/', trim($journal), $m) && ($date = \DateTimeImmutable::createFromFormat(DATE_ATOM, $m[1]))) {
      $date = $date->setTimezone($paris);
      if ($m[2] === 'Succès') {
        [$reussite, $avecHeure] = [$date, TRUE];
      }
      else {
        $echec = $date;
      }
    }
    foreach (glob("$prive/sauvegardes/jour-*.zip") ?: [] as $archive) {
      if (!is_link($archive) && preg_match('/\/jour-(\d{4}-\d{2}-\d{2})\.zip$/D', $archive, $m)
          && ($jour = \DateTimeImmutable::createFromFormat('!Y-m-d', $m[1], $paris))
          && (!$reussite || $jour->format('Y-m-d') > $reussite->format('Y-m-d'))) {
        [$reussite, $avecHeure] = [$jour, FALSE];
      }
    }
    return ['reussite' => $reussite, 'heure' => $avecHeure, 'echec' => $echec];
  }

  private static function blocSauvegarde(): string {
    $etat = self::sauvegarde();
    $e = fn($t) => \Drupal\Component\Utility\Html::escape((string) $t);
    $quand = fn(\DateTimeImmutable $d, bool $heure) => '<time datetime="' . $d->format(DATE_ATOM) . '">'
      . $e(Accueil::dateLongue($d) . ($heure ? ' à ' . $d->format('H:i') : '')) . '</time>';
    $lignes = '';
    if ($etat['reussite']) {
      $recente = $etat['reussite'] >= self::maintenant()->modify('-2 days')->setTime(0, 0);
      $lignes .= '<p><span>Dernière sauvegarde réussie :</span> ' . $quand($etat['reussite'], $etat['heure'])
        . ' <span class="etat-pastille etat-pastille--' . ($recente ? 'traitee">À jour' : 'refusee">En retard') . '</span></p>';
    }
    else {
      $lignes .= '<p>Aucune sauvegarde réussie n’est enregistrée sur ce serveur.</p>';
    }
    if ($etat['echec'] && (!$etat['reussite'] || $etat['echec'] > $etat['reussite'])) {
      $lignes .= '<p><span>Dernier essai en échec :</span> ' . $quand($etat['echec'], TRUE) . '</p>';
    }
    return '<section class="stats-sauvegarde" aria-labelledby="stats-sauvegarde-titre"><h2 id="stats-sauvegarde-titre">Sauvegarde</h2>'
      . $lignes . '<p class="stats-note">D’après le journal et les archives de la sauvegarde nocturne de l’hébergement.</p></section>';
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
      'sauvegarde' => ['#markup' => \Drupal\Core\Render\Markup::create(self::blocSauvegarde())],
      'graphiques' => ['#markup' => \Drupal\Core\Render\Markup::create('<div class="stats-graphiques">' . implode('', $graphiques) . '</div>')],
      'lecture' => ['#markup' => '<p>Un membre actif a consulté au moins une page après connexion. Le comptage a commencé le ' . $premiere->format('d/m/Y') . '. La semaine commence le lundi à minuit, heure de Paris. La première semaine de mesure et les périodes en cours peuvent être incomplètes.</p>'],
      'semaines' => ['#type' => 'table', '#caption' => 'Les douze dernières semaines', '#header' => ['Semaine du', 'Membres actifs', 'Messages'], '#rows' => $semaines],
      'portee' => ['#markup' => '<p>Seuls les messages conservés dans le salon de l’unité et les salons ouverts sont comptés. Les demandes correspondent aux envois conservés, hors brouillons.</p>'],
      'mois' => ['#type' => 'table', '#caption' => 'Les douze derniers mois', '#header' => ['Mois', 'Demandes reçues'], '#rows' => $mensuel],
    ];
  }
}
