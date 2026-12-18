<?php

namespace Drupal\umrs1144;

use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\DependencyInjection\ServiceProviderBase;

final class Umrs1144ServiceProvider extends ServiceProviderBase {

  public function alter(ContainerBuilder $container): void {
    $container->register('umrs1144.frequentation', Controller\Frequentation::class)->addTag('event_subscriber');
    $container->register('umrs1144.erreurs', Controller\Erreurs::class)->addTag('event_subscriber');
    $options = $container->getParameter('session.storage.options');
    $options['cookie_lifetime'] = 0;
    $options['gc_maxlifetime'] = Connexion::DUREE;
    $container->setParameter('session.storage.options', $options);

    $container->getDefinition('session_configuration')->setClass(Connexion::class)->addTag('event_subscriber');

    $container->removeDefinition('response_generator_subscriber');

    // OVHcloud compresse les pages sans corriger la taille annoncée par Drupal (Content-Length) : le navigateur
    // attendait 5 secondes, à chaque page, des octets qui n'arrivent jamais. Sans taille annoncée, il n'attend plus.
    if ($container->hasDefinition('http_middleware.content_length')) {
      $container->removeDefinition('http_middleware.content_length');
    }
  }

}
