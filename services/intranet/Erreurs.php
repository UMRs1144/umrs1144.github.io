<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Core\Routing\RouteSubscriberBase;
use Drupal\Core\Url;
use Symfony\Component\Routing\RouteCollection;

/**
 * Pages d’erreur 403 et 404 de l’intranet, en français et dans la même coque que les autres pages.
 *
 * Les visiteurs non connectés gardent le formulaire de connexion en guise de page 403 (réglage page.403) :
 * cette page-ci ne s’affiche qu’aux personnes connectées qui ouvrent une adresse qui ne leur est pas ouverte.
 */
final class Erreurs extends RouteSubscriberBase {

  protected function alterRoutes(RouteCollection $collection) {
    foreach (['system.403' => ['refus', 'Accès refusé'], 'system.404' => ['introuvable', 'Page introuvable']] as $nom => [$methode, $titre]) {
      if ($route = $collection->get($nom)) {
        $route->setDefault('_controller', self::class . '::' . $methode);
        $route->setDefault('_title', $titre);
      }
    }
  }

  public function refus(): array {
    return self::carte('Cette page n’est pas ouverte à votre compte. Si vous pensez en avoir besoin, faites une demande au secrétariat.', [
      ['Retour à l’accueil', Url::fromRoute('umrs1144.accueil'), TRUE],
      ['Faire une demande', Url::fromRoute('umrs1144.demandes'), FALSE],
    ]);
  }

  public function introuvable(): array {
    if (\Drupal::currentUser()->isAnonymous()) {
      return self::carte('Cette adresse ne mène à aucune page. Elle a peut-être été déplacée ou retirée.', [
        ['Se connecter', Url::fromRoute('user.login'), TRUE],
      ]);
    }
    $carte = self::carte('Cette adresse ne mène à aucune page. Elle a peut-être été déplacée ou retirée.', [
      ['Retour à l’accueil', Url::fromRoute('umrs1144.accueil'), TRUE],
      ['Documents partagés', Url::fromRoute('umrs1144.documents'), FALSE],
    ]);
    // La recherche de l’accueil, pour retrouver ce qui a changé d’adresse.
    $carte['recherche'] = [
      '#type' => 'inline_template', '#weight' => 1,
      '#template' => '<form class="espace-etat-recherche" method="get" action="{{ action }}" role="search">'
        . '<input type="search" name="q" maxlength="100" placeholder="Documents, membres, salons" aria-label="Rechercher dans l’intranet">'
        . '<button type="submit" class="button">Rechercher</button></form>',
      '#context' => ['action' => Url::fromRoute('umrs1144.accueil')->toString()],
    ];
    return $carte;
  }

  /**
   * Une carte calme : l’emblème, une phrase, une ou deux actions.
   */
  public static function carte(string $texte, array $actions, string $titre = ''): array {
    $liens = [];
    foreach ($actions as $i => [$libelle, $url, $principal]) {
      $liens[$i] = ['#type' => 'link', '#title' => $libelle, '#url' => $url,
        '#attributes' => ['class' => $principal ? ['button', 'button--primary'] : ['button']]];
    }
    return [
      '#type' => 'container', '#attributes' => ['class' => ['espace-etat']],
      '#cache' => ['contexts' => ['user.roles:authenticated']],
      'embleme' => ['#markup' => '<span class="espace-etat-embleme" aria-hidden="true"></span>', '#weight' => -3],
      'titre' => $titre === '' ? [] : ['#markup' => '<h2 class="espace-etat-titre">' . \Drupal\Component\Utility\Html::escape($titre) . '</h2>', '#weight' => -2],
      'texte' => ['#markup' => '<p class="espace-etat-texte">' . \Drupal\Component\Utility\Html::escape($texte) . '</p>', '#weight' => -1],
      'actions' => ['#type' => 'container', '#attributes' => ['class' => ['espace-etat-actions']], '#weight' => 2] + $liens,
    ];
  }

}
