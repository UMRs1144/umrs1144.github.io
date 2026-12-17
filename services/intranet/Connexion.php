<?php

namespace Drupal\umrs1144;

use Drupal\Core\Session\SessionConfiguration;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Durée du cookie Drupal et échéance absolue conservée dans la session.
 */
final class Connexion extends SessionConfiguration implements EventSubscriberInterface {

  public const DUREE = 90 * 86400;
  public const DUREE_ORDINAIRE = 30 * 86400;
  public const ECHEANCE = 'umrs1144_connexion_echeance';

  public static function memorisee(Request $request): bool {
    if ($request->attributes->has('umrs1144.longue')) {
      return $request->attributes->get('umrs1144.longue');
    }
    $form = $request->request->all();
    return $request->isMethod('POST') && in_array($form['form_id'] ?? NULL, ['user_login_form', 'umrs1144_verifier'], TRUE)
      && ($form['rester_connecte'] ?? NULL) === '1';
  }

  public function getOptions(Request $request): array {
    $options = parent::getOptions($request);
    $options['cookie_lifetime'] = self::memorisee($request) ? self::DUREE : 0;
    return $options;
  }

  public static function getSubscribedEvents(): array {
    // Après l'ouverture de la session, avant l'authentification Drupal (priorité 300).
    return [
      KernelEvents::REQUEST => ['verifierEcheance', 310],
      \Drupal\Core\Routing\RoutingEvents::ALTER => 'routes',
    ];
  }

  public function routes(\Drupal\Core\Routing\RouteBuildEvent $event): void {
    $event->getRouteCollection()->get('user.reset.login')?->setDefault('_controller',
      Controller\Reinitialisation::class . '::resetPassLogin');
  }

  public function verifierEcheance(RequestEvent $event): void {
    $request = $event->getRequest();
    if (!$event->isMainRequest() || !$request->hasPreviousSession()) {
      return;
    }
    $session = $request->getSession();
    if (!$session->has('uid')) {
      return;
    }
    // Les sessions ouvertes avant l'ajout de la case gardent leur échéance de 30 jours.
    $fin = $session->get(self::ECHEANCE) ?? $session->getMetadataBag()->getCreated() + self::DUREE_ORDINAIRE;
    if ($fin <= \Drupal::time()->getRequestTime()) {
      $session->invalidate();
    }
  }

}
