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
  $salon = ['salon' => [], 'vue' => 'discussion', 'sujet' => NULL, 'membres' => [], 'peut' => [], 'liens' => [], 'compte_sujets' => 0,
    'compte_fichiers' => 0, 'sujets' => [], 'fichiers' => [], 'candidats' => [], 'icones' => [], 'couleurs' => []];
  return [
    'page__espace' => ['base hook' => 'page', 'path' => $templates, 'template' => 'page--espace'],
    'umrs1144_accueil' => ['variables' => ['outils' => [], 'salons' => [], 'prenom' => '', 'pret' => FALSE], 'path' => $templates],
    'umrs1144_tutoriels' => ['variables' => ['documents' => [], 'categorie' => '', 'partage' => FALSE], 'path' => $templates],
    'umrs1144_rail' => ['variables' => ['salons' => [], 'actif' => '', 'moi' => [], 'logo' => '', 'icones' => [], 'couleurs' => []], 'path' => $templates],
    'umrs1144_salons' => ['variables' => $salon, 'path' => $templates],
    'umrs1144_explorer' => ['variables' => ['salons' => []], 'path' => $templates],
  ];
}

function umrs1144_theme_suggestions_page_alter(array &$suggestions, array $variables) {
  if (\Drupal::theme()->getActiveTheme()->getName() === 'olivero') {
    $suggestions[] = 'page__espace';
  }
}

/**
 * Implements hook_preprocess_page().
 *
 * Pour les personnes connectées : le rail des salons à gauche de chaque page (rendu à part, jamais mis en cache)
 * et, dans les salons, une mise en page qui occupe tout l'écran.
 */
function umrs1144_preprocess_page(&$variables) {
  if (\Drupal::currentUser()->isAnonymous()) {
    return;
  }
  $route = \Drupal::routeMatch();
  $nom = (string) $route->getRouteName();
  $actif = match ($nom) {
    'umrs1144.salon' => (string) $route->getRawParameter('salon'),
    'umrs1144.discussion' => 'discussion',
    'umrs1144.explorer' => 'explorer',
    'umrs1144.accueil' => 'accueil',
    'umrs1144.documents' => 'documents',
    'umrs1144.tutoriels' => 'tutoriels',
    'umrs1144.demandes' => 'demandes',
    'entity.user.canonical', 'entity.user.edit_form' => 'compte',
    default => str_starts_with($nom, 'entity.webform.') ? 'demandes' : '',
  };
  $variables['rail'] = ['#lazy_builder' => [\Drupal\umrs1144\Controller\Salons::class . '::rail', [$actif]], '#create_placeholder' => TRUE];
  $variables['application'] = in_array($nom, ['umrs1144.discussion', 'umrs1144.salon'], TRUE);
}

/**
 * Implements hook_ENTITY_TYPE_access() pour les fichiers.
 *
 * Les pièces jointes des salons (private://salons/…) ne s'ouvrent que pour les personnes qui lisent le salon.
 */
function umrs1144_file_access(\Drupal\file\FileInterface $fichier, $operation, \Drupal\Core\Session\AccountInterface $compte) {
  if (!in_array($operation, ['download', 'view'], TRUE) || !str_starts_with($fichier->getFileUri(), 'private://salons/')) {
    return \Drupal\Core\Access\AccessResult::neutral();
  }
  $salon = \Drupal::database()->query('SELECT salon FROM {umrs1144_message} WHERE fid = :fid', [':fid' => $fichier->id()])->fetchField();
  $salon = $salon ? \Drupal\umrs1144\Controller\Salons::charger((int) $salon) : NULL;
  return \Drupal\Core\Access\AccessResult::allowedIf($salon && \Drupal\umrs1144\Controller\Salons::peutLire($salon, $compte))->setCacheMaxAge(0);
}

/**
 * Implements hook_file_download().
 *
 * Le module File ne sert que les fichiers rattachés à un champ ; les pièces jointes des salons sont servies ici,
 * aux seules personnes qui lisent le salon (voir umrs1144_file_access()).
 */
function umrs1144_file_download($uri) {
  if (!str_starts_with($uri, 'private://salons/')) {
    return NULL;
  }
  $fichier = \Drupal::service('file.repository')->loadByUri($uri);
  if (!$fichier || !$fichier->access('download')) {
    return -1;
  }
  return $fichier->getDownloadHeaders() + ['X-Content-Type-Options' => 'nosniff'];
}

/**
 * Implements hook_user_delete().
 *
 * Les messages restent (signés « Ancien membre ») ; les adhésions et réactions de la personne disparaissent.
 */
function umrs1144_user_delete(\Drupal\user\UserInterface $compte) {
  $base = \Drupal::database();
  if ($base->schema()->tableExists('umrs1144_membre')) {
    $base->delete('umrs1144_membre')->condition('uid', $compte->id())->execute();
    $base->delete('umrs1144_reaction')->condition('uid', $compte->id())->execute();
  }
}
