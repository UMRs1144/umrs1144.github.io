<?php

/**
 * @file
 * Intranet de l'UMR-S 1144.
 */

/**
 * L'identifiant de connexion est l'adresse électronique ; on affiche le nom de la personne.
 */
function umrs1144_user_format_name_alter(&$name, $account) {
  if ($account->isAnonymous()) {
    return;
  }
  $user = \Drupal\user\Entity\User::load($account->id());
  if ($user && $user->hasField('field_nom_complet') && !$user->get('field_nom_complet')->isEmpty()) {
    $name = $user->get('field_nom_complet')->value;
  }
}

/**
 * Page de connexion : préciser l'identifiant.
 */
function umrs1144_form_user_login_form_alter(&$form) {
  $form['actions']['#weight'] = 10;
  $form['aide'] = [
    '#type' => 'link',
    '#title' => 'Mot de passe oublié ?',
    '#url' => \Drupal\Core\Url::fromRoute('user.pass'),
    '#weight' => 20,
  ];
  $form['duree'] = ['#markup' => '<p class="espace-session">Votre connexion reste active pendant 30 jours sur cet appareil.</p>', '#weight' => 21];
  $form['name']['#title'] = 'Adresse électronique professionnelle';
  $form['name']['#description'] = 'Les comptes sont créés par l’unité. Première connexion : utilisez le lien reçu par courriel.';
}

/**
 * Dernière étape de l'installation : préremplir le nom et l'adresse du site.
 */
function umrs1144_form_install_configure_form_alter(&$form) {
  $form['site_information']['site_name']['#default_value'] = 'Intranet UMR-S 1144';
  $form['site_information']['site_mail']['#default_value'] = 'contact@umrs1144.fr';
  $form['regional_settings']['site_default_country']['#default_value'] = 'FR';
  $form['regional_settings']['date_default_timezone']['#default_value'] = 'Europe/Paris';
}

/**
 * Implements hook_theme().
 */
function umrs1144_theme() {
  $templates = \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/templates';
  return [
    'page__espace' => ['base hook' => 'page', 'path' => $templates, 'template' => 'page--espace'],
    'umrs1144_salon' => ['variables' => ['messages' => [], 'flux' => NULL], 'path' => $templates],
    'umrs1144_accueil' => ['variables' => ['outils' => []], 'path' => $templates],
  ];
}

function umrs1144_theme_suggestions_page_alter(array &$suggestions, array $variables) {
  if (\Drupal::theme()->getActiveTheme()->getName() === 'olivero') {
    $suggestions[] = 'page__espace';
  }
}
