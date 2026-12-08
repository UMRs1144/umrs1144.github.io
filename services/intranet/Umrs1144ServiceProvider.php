<?php

namespace Drupal\umrs1144;

use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\DependencyInjection\ServiceProviderBase;

final class Umrs1144ServiceProvider extends ServiceProviderBase {

  public function alter(ContainerBuilder $container): void {
    $options = $container->getParameter('session.storage.options');
    $options['cookie_lifetime'] = 30 * 86400;
    $options['gc_maxlifetime'] = $options['cookie_lifetime'];
    $container->setParameter('session.storage.options', $options);

    // OVHcloud compresse les pages sans corriger la taille annoncée par Drupal (Content-Length) : le navigateur
    // attendait 5 secondes, à chaque page, des octets qui n'arrivent jamais. Sans taille annoncée, il n'attend plus.
    if ($container->hasDefinition('http_middleware.content_length')) {
      $container->removeDefinition('http_middleware.content_length');
    }
  }

}
