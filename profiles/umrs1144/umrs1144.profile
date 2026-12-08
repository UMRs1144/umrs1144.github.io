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
