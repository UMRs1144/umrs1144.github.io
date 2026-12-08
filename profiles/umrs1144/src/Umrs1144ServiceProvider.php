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
  }

}
