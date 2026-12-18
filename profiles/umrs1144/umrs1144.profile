<?php

/**
 * @file
 * Intranet de l'UMR-S 1144.
 */

use Drupal\umrs1144\Connexion;
use Drupal\umrs1144\DoubleEtape;
use Drupal\umrs1144\Controller\Annuaire;
use Drupal\user\Entity\User;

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
  array_unshift($form['#submit'], 'umrs1144_avant_connexion');
  $form['#submit'][] = 'umrs1144_apres_connexion';
  array_unshift($form['#validate'], 'umrs1144_identifiant_connexion');
  $form['actions']['#weight'] = 10;
  $form['actions']['submit']['#button_type'] = 'primary';
  $form['aide'] = [
    '#type' => 'link',
    '#title' => 'Réinitialiser votre mot de passe',
    '#url' => \Drupal\Core\Url::fromRoute('user.pass'),
    '#weight' => 20,
  ];
  $form['rester_connecte'] = [
    '#type' => 'checkbox',
    '#title' => 'Rester connecté sur cet appareil',
    '#description' => 'Pendant 90 jours. À réserver à votre appareil personnel.',
    '#default_value' => 0,
    '#weight' => 5,
  ];
  $form['name']['#title'] = 'Adresse électronique professionnelle';
  $form['name']['#description'] = 'Première connexion : cliquez sur « Réinitialiser votre mot de passe » et indiquez votre adresse professionnelle.';
}

/**
 * Le lien du rail porte le jeton de Drupal et déconnecte en un clic. La confirmation ne reste
 * qu’en secours (lien ancien ou jeton expiré) : entièrement en français, retour à l’accueil.
 */
function umrs1144_form_user_logout_confirm_alter(&$form) {
  $form['#title'] = 'Se déconnecter';
  $form['description'] = ['#markup' => '<p data-libelle>Fermer votre session sur cet appareil ?</p>'];
  $form['actions']['submit']['#value'] = 'Se déconnecter';
  $form['actions']['submit']['#button_type'] = 'primary';
  $form['actions']['cancel'] = ['#type' => 'link', '#title' => 'Annuler', '#url' => \Drupal\Core\Url::fromRoute('umrs1144.accueil'),
    '#attributes' => ['class' => ['button']]];
  $form['#attributes']['class'][] = 'espace-confirmation';
  $form['#attributes']['class'][] = 'espace-etat';
  $form['embleme'] = ['#markup' => '<span class="espace-etat-embleme" aria-hidden="true"></span>', '#weight' => -100];
}

/**
 * Confirmation d’une demande : la même carte calme que les autres pages d’état, avec la suite utile.
 */
function umrs1144_preprocess_webform_confirmation(&$variables) {
  $variables['attributes']['class'][] = 'espace-etat';
  $variables['message'] = [
    'embleme' => ['#markup' => '<span class="espace-etat-embleme" aria-hidden="true"></span>'],
    'titre' => ['#markup' => '<h2 class="espace-etat-titre">Demande envoyée</h2>'],
    'texte' => ['#type' => 'container', '#attributes' => ['class' => ['espace-etat-texte']], 'message' => $variables['message']],
    'actions' => ['#type' => 'container', '#attributes' => ['class' => ['espace-etat-actions']],
      'suivi' => ['#type' => 'link', '#title' => 'Voir mes demandes', '#url' => \Drupal\Core\Url::fromRoute('umrs1144.mes_demandes'), '#attributes' => ['class' => ['button', 'button--primary']]],
      'accueil' => ['#type' => 'link', '#title' => 'Retour à l’accueil', '#url' => \Drupal\Core\Url::fromRoute('umrs1144.accueil'), '#attributes' => ['class' => ['button']]],
    ],
  ];
  $variables['back'] = FALSE;
}

function umrs1144_form_user_pass_alter(&$form) {
  $form['name']['#title'] = 'Adresse électronique professionnelle';
  $form['actions']['submit']['#value'] = 'Envoyer le lien de réinitialisation';
  $form['actions']['submit']['#button_type'] = 'primary';
}

function umrs1144_avant_connexion(&$form, $state) {
  $u = User::load($state->get('uid'));
  $r = \Drupal::request();
  if ($u && DoubleEtape::necessaire($u, $r)) {
    $cible = $r->query->get('destination', '');
    $locale = str_starts_with($cible, '/') && !\Drupal\Component\Utility\UrlHelper::isExternal($cible);
    DoubleEtape::commencer($u, $r, ['destination' => $locale ? $cible : '']);
    // Le gestionnaire standard n’ouvre pas de session sans cet identifiant.
    $state->set('uid', NULL)->setIgnoreDestination(TRUE)->setRedirect('umrs1144.verifier');
  }
}

/**
 * Le champ demande l’adresse professionnelle, mais certains comptes anciens ont un identifiant différent.
 * Les deux sont acceptés : une adresse est remplacée par l’identifiant de son compte avant le contrôle
 * de Drupal, sans modifier le compte. Le mot de passe, la limitation des essais et la seconde étape restent
 * ceux de Drupal et de DoubleEtape. Un compte bloqué ou une adresse inconnue donnent l’erreur habituelle.
 */
function umrs1144_identifiant_connexion(&$form, $state) {
  $saisie = trim((string) $state->getValue('name'));
  if (!str_contains($saisie, '@') || user_load_by_name($saisie)) {
    return;
  }
  $comptes = \Drupal::entityTypeManager()->getStorage('user')->loadByProperties(['mail' => $saisie]);
  $compte = count($comptes) === 1 ? reset($comptes) : NULL;
  if ($compte && $compte->isActive()) {
    $state->setValueForElement($form['name'], $compte->getAccountName());
  }
}

/**
 * Sans destination, Drupal ouvre la fiche du compte : on préfère l’accueil personnel.
 * Une destination demandée l’emporte toujours (Drupal l’applique après ce choix), et l’attente
 * de la seconde étape garde sa propre redirection vers la vérification.
 */
function umrs1144_apres_connexion(&$form, $state) {
  $suite = $state->getRedirect();
  if ($state->get('uid') && $suite instanceof \Drupal\Core\Url && $suite->isRouted() && $suite->getRouteName() === 'entity.user.canonical') {
    $state->setRedirect('umrs1144.accueil');
  }
}

/**
 * Fixe l’échéance une seule fois, après une authentification réussie.
 */
function umrs1144_user_login($account) {
  $request = \Drupal::request();
  $session = $request->getSession();
  $session->remove(DoubleEtape::ATTENTE);
  if ($request->attributes->get('umrs1144.verifie') !== $account->id() && DoubleEtape::necessaire($account, $request)) {
    // Aucun autre mécanisme de connexion, y compris JSON, ne peut sauter le contrôle.
    $session->invalidate();
    \Drupal::currentUser()->setAccount(new \Drupal\Core\Session\AnonymousUserSession());
    throw new \Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException();
  }
  $fin = DoubleEtape::limite($account);
  if ($fin && !DoubleEtape::methode($account)) {
    \Drupal::messenger()->addWarning(\Drupal\Core\Render\Markup::create(
      'À partir du ' . date('d/m/Y', $fin) . ', un code sera demandé à la connexion. <a href="/mon-compte/verification">Choisir ma méthode</a>.'));
  }
  $duree = Connexion::memorisee($request) ? Connexion::DUREE : Connexion::DUREE_ORDINAIRE;
  $request->getSession()->set(Connexion::ECHEANCE, \Drupal::time()->getRequestTime() + $duree);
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
  $salon = ['salon' => [], 'vue' => 'discussion', 'sujet' => NULL, 'membres' => [], 'peut' => [], 'liens' => [], 'compte_annonces' => 0, 'compte_sujets' => 0,
    'compte_fichiers' => 0, 'sujets' => [], 'fichiers' => [], 'candidats' => [], 'icones' => [], 'couleurs' => [],
    // Discussion ouverte (NULL : la principale) et autres discussions du salon.
    'canal' => NULL, 'canaux' => [],
    // Personne connectée (pour « Écrire en privé » à côté des autres membres).
    'moi' => 0];
  return [
    'page__espace' => ['base hook' => 'page', 'path' => $templates, 'template' => 'page--espace'],
    'umrs1144_annuaire' => ['variables' => ['detail' => FALSE, 'ecrire_en_prive' => FALSE, 'membres' => [], 'recherche' => '', 'total' => 0, 'commun' => [], 'pager' => NULL], 'path' => $templates],
    'umrs1144_compte' => ['variables' => ['personne' => [], 'securite' => [], 'suivis' => []], 'path' => $templates],
    'umrs1144_accueil' => ['variables' => ['salut' => [], 'cartes' => [], 'perso' => [], 'frequentation' => FALSE, 'gerer' => FALSE, 'fil_actualites' => '', 'outils' => [], 'salons' => [], 'pret' => FALSE], 'path' => $templates],
    'umrs1144_confidentialite' => ['variables' => ['limite' => 0], 'path' => $templates],
    'umrs1144_noel_2026' => ['variables' => [], 'path' => $templates],
    'umrs1144_documents' => ['variables' => ['tri' => 'titre', 'groupes' => [], 'recherche' => '', 'partage' => FALSE, 'nombre' => 0], 'path' => $templates],
    'umrs1144_reviewhunter' => ['variables' => [], 'path' => $templates],
    'umrs1144_tutoriels' => ['variables' => ['documents' => [], 'categorie' => '', 'partage' => FALSE], 'path' => $templates],
    'umrs1144_rail' => ['variables' => ['salons' => [], 'actif' => '', 'moi' => [], 'logo' => '', 'icones' => [], 'couleurs' => [], 'equipe' => '', 'unite' => FALSE, 'conversations' => FALSE], 'path' => $templates],
    'umrs1144_salons' => ['variables' => $salon, 'path' => $templates],
    'umrs1144_explorer' => ['variables' => ['salons' => []], 'path' => $templates],
    'umrs1144_unite' => ['variables' => ['pages' => [], 'droits' => FALSE, 'publication' => FALSE], 'path' => $templates],
    'umrs1144_equipe' => ['variables' => ['num' => 0, 'publication' => FALSE, 'delegation' => NULL, 'fiches' => FALSE], 'path' => $templates],
    'umrs1144_equipes' => ['variables' => ['equipes' => []], 'path' => $templates],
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
  $variables['notice'] = \Drupal::routeMatch()->getRouteName() === 'umrs1144.confidentialite';
  if (\Drupal::currentUser()->isAnonymous()) {
    return;
  }
  $route = \Drupal::routeMatch();
  $nom = (string) $route->getRouteName();
  $actif = match ($nom) {
    'umrs1144.salon' => (string) $route->getRawParameter('salon'),
    'umrs1144.discussion' => 'discussion',
    'umrs1144.explorer' => 'explorer',
    'umrs1144.annuaire', 'umrs1144.fiche' => 'annuaire',
    'umrs1144.accueil', 'umrs1144.noel_2026', 'umrs1144.reviewhunter' => 'accueil',
    'umrs1144.documents' => 'documents',
    'umrs1144.tutoriels' => 'tutoriels',
    'umrs1144.demandes' => 'demandes',
    'umrs1144.unite', 'umrs1144.unite_droits', 'umrs1144.unite_actualites' => 'unite',
    'umrs1144.equipes', 'umrs1144.equipe' => 'equipe',
    'entity.user.canonical', 'entity.user.edit_form' => 'compte',
    default => str_starts_with($nom, 'entity.webform.') ? 'demandes' : '',
  };
  $variables['rail'] = ['#lazy_builder' => [\Drupal\umrs1144\Controller\Salons::class . '::rail', [$actif]], '#create_placeholder' => TRUE];
  $variables['application'] = in_array($nom, ['umrs1144.discussion', 'umrs1144.salon', 'umrs1144.equipe', 'umrs1144.unite', 'umrs1144.unite_actualites'], TRUE);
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
  $message = \Drupal::database()->query('SELECT id, salon FROM {umrs1144_message} WHERE fid = :fid', [':fid' => $fichier->id()])->fetchObject();
  $salon = $message ? \Drupal\umrs1144\Controller\Salons::charger((int) $message->salon) : NULL;
  $visible = $salon && \Drupal\umrs1144\Controller\Salons::peutLire($salon, $compte)
    && (int) $message->id > \Drupal\umrs1144\Controller\Salons::limiteHistorique($salon, $compte);
  return ($visible ? \Drupal\Core\Access\AccessResult::allowed() : \Drupal\Core\Access\AccessResult::forbidden())->setCacheMaxAge(0);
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
  \Drupal::keyValue('umrs1144.identites')->delete($compte->id());
  DoubleEtape::oublier((int) $compte->id());
  DoubleEtape::regler()->delete($compte->id());
  DoubleEtape::regler()->delete('delai.' . $compte->id());
  $base = \Drupal::database();
  foreach (['umrs1144_chef', 'umrs1144_delegue', 'umrs1144_unite'] as $table) {
    if ($base->schema()->tableExists($table)) {
      $base->delete($table)->condition('uid', $compte->id())->execute();
    }
  }
  if ($base->schema()->tableExists('umrs1144_membre')) {
    $base->delete('umrs1144_membre')->condition('uid', $compte->id())->execute();
    $base->delete('umrs1144_reaction')->condition('uid', $compte->id())->execute();
  }
}

/**
 * Les anciens documents n'ont pas de champ de diffusion renseigné.
 */
function umrs1144_document_restreint($node): bool {
  return $node->bundle() === 'document' && $node->hasField('field_diffusion') && in_array($node->field_diffusion->value, ['choix', 'equipe'], TRUE);
}

function umrs1144_lecteurs_document($node): array {
  $ids = $node->field_diffusion->value === 'choix' ? array_column($node->field_destinataires->getValue(), 'target_id') : [];
  $ids[] = $node->getOwnerId();
  return array_unique(array_filter(array_map('intval', $ids)));
}

/**
 * Implements hook_node_grants() et hook_node_access_records().
 * Drupal applique ces droits aux requêtes, aux pages et aux fichiers privés référencés.
 */
function umrs1144_node_grants($account, $op) {
  if (!$account->isAuthenticated() || $op !== 'view') {
    return [];
  }
  $droits = ['umrs1144_membre' => [(int) $account->id()], 'umrs1144_unite' => [1]];
  if ($equipe = Annuaire::equipe((int) $account->id())) {
    $droits['umrs1144_equipe'] = [$equipe];
  }
  return $droits;
}

function umrs1144_node_access_records($node) {
  if ($node->bundle() !== 'document' || !$node->isPublished()) {
    return [];
  }
  if (!umrs1144_document_restreint($node)) {
    return [['realm' => 'umrs1144_unite', 'gid' => 1, 'grant_view' => 1, 'grant_update' => 0, 'grant_delete' => 0]];
  }
  $records = [];
  if ($equipe = umrs1144_equipe_document($node)) {
    $records[] = ['realm' => 'umrs1144_equipe', 'gid' => $equipe, 'grant_view' => 1, 'grant_update' => 0, 'grant_delete' => 0];
  }
  // Un document orphelin sans destinataire doit également écarter le droit global par défaut.
  foreach (umrs1144_lecteurs_document($node) ?: [0] as $id) {
    $records[] = ['realm' => 'umrs1144_membre', 'gid' => $id, 'grant_view' => 1, 'grant_update' => 0, 'grant_delete' => 0];
  }
  return $records;
}

function umrs1144_node_access($node, $operation, $account) {
  $result = \Drupal\Core\Access\AccessResult::neutral();
  if ($node->bundle() !== 'document') {
    return $result;
  }
  if ($account->isAnonymous()) {
    return \Drupal\Core\Access\AccessResult::forbidden()->addCacheContexts(['user.roles:authenticated']);
  }
  if (!$node->isDefaultRevision()) {
    $courant = \Drupal::entityTypeManager()->getStorage('node')->load($node->id());
  }
  foreach (array_filter([$node, $courant ?? NULL]) as $version) {
    $equipe = umrs1144_equipe_document($version);
    if ($equipe) {
      $result->setCacheMaxAge(0);
    }
    if (umrs1144_document_restreint($version) && !($equipe && $equipe === Annuaire::equipe((int) $account->id())) && !in_array((int) $account->id(), umrs1144_lecteurs_document($version), TRUE)
        && !$account->hasPermission('bypass node access')) {
      return \Drupal\Core\Access\AccessResult::forbidden()->cachePerUser()->cachePerPermissions()->addCacheableDependency($version);
    }
    $result->addCacheableDependency($version);
  }
  return $result->cachePerUser();
}

function umrs1144_node_presave($node) {
  if ($node->bundle() !== 'document' || !$node->hasField('field_destinataires')) {
    return;
  }
  if ($node->hasField('field_partage_equipe')) {
    $equipe = NULL;
    if ($node->field_diffusion->value === 'equipe') {
      $original = $node->getOriginal();
      $equipe = ($original ? umrs1144_equipe_document($original) : 0) ?: Annuaire::equipe((int) $node->getOwnerId());
    }
    $node->set('field_partage_equipe', $equipe);
  }
  if ($node->field_diffusion->value !== 'choix') {
    $node->set('field_destinataires', []);
  }
}

function umrs1144_form_node_form_alter(&$form, $form_state) {
  if ($form_state->getFormObject()->getEntity()->bundle() !== 'document' || !isset($form['field_diffusion']['widget'], $form['field_destinataires']['widget'])) {
    return;
  }
  $node = $form_state->getFormObject()->getEntity();
  $form['field_diffusion']['#attributes']['id'] = 'document-partage';
  if (($form['field_diffusion']['widget']['#type'] ?? '') !== 'radios' || !isset($form['field_destinataires']['widget']['#options'])) {
    return;
  }
  if (!$node->isNew() && $node->field_diffusion->isEmpty()) {
    $form['field_diffusion']['widget']['#default_value'] = 'unite';
  }
  $form['field_diffusion']['widget']['#description'] = 'Les administrateurs du site conservent leur accès.';
  $equipe = umrs1144_equipe_document($node) ?: Annuaire::equipe((int) $node->getOwnerId());
  if (!$equipe && $node->field_diffusion->value !== 'equipe') {
    unset($form['field_diffusion']['widget']['#options']['equipe']);
    $form['field_diffusion']['widget']['#description'] .= ' Le partage par équipe nécessite une correspondance unique dans l’annuaire.';
  }
  elseif ($equipe) {
    $form['field_diffusion']['widget']['#options']['equipe'] = 'Mon équipe (équipe ' . $equipe . ')';
  }
  $dest = &$form['field_destinataires'];
  $dest['#states']['visible'] = [':input[name="field_diffusion"]' => ['value' => 'choix']];
  $dest['widget']['#description'] = 'Cochez les personnes qui pourront lire et télécharger le document. Sans destinataire, il reste réservé à son auteur et aux administrateurs.';
  asort($dest['widget']['#options'], SORT_NATURAL | SORT_FLAG_CASE);
  $dest['#attributes']['class'][] = 'partage-destinataires';
  $form['#attached']['library'][] = 'umrs1144/documents';
  $form['#attached']['library'][] = 'umrs1144/langue';
}

/**
 * Modifier le contenu d'un document ne donne pas le droit d'élargir sa diffusion.
 */
function umrs1144_entity_field_access($operation, $definition, $account, $items = NULL) {
  if ($operation === 'edit' && $items && in_array($definition->getName(), ['field_diffusion', 'field_destinataires'], TRUE)) {
    $node = $items->getEntity();
    if ($node->getEntityTypeId() === 'node' && $node->bundle() === 'document' && !$node->isNew()) {
      $interdit = $account->id() != $node->getOwnerId() && !$account->hasPermission('bypass node access');
      return \Drupal\Core\Access\AccessResult::forbiddenIf($interdit)->cachePerUser()->cachePerPermissions()->addCacheableDependency($node);
    }
  }
  return \Drupal\Core\Access\AccessResult::neutral();
}

/** Envoie un rappel groupé des nouvelles publications non lues par abonnement. */
function umrs1144_cron() {
  \Drupal\umrs1144\Controller\Frequentation::entretien();
  $db = \Drupal::database();
  if (!$db->schema()->fieldExists('umrs1144_membre', 'notifie')) {
    return;
  }
  // Drupal sérialise les exécutions de cron. Un échec de transport est réessayé.
  $sql = 'SELECT a.uid, a.salon, a.notifie, MAX(m.id) AS dernier
    FROM {umrs1144_membre} a INNER JOIN {umrs1144_message} m ON m.salon = a.salon
    WHERE a.notifie IS NOT NULL AND m.id > a.notifie AND m.id > a.lu AND m.uid <> a.uid
    GROUP BY a.uid, a.salon, a.notifie';
  foreach ($db->query($sql)->fetchAll() as $avis) {
    $compte = \Drupal\user\Entity\User::load($avis->uid);
    if (!$compte || !$compte->isActive() || !$compte->getEmail()) {
      continue;
    }
    $adhesion = \Drupal\umrs1144\Controller\Salons::adhesion($avis->salon, $avis->uid);
    if (!isset($adhesion->notifie) || (int) $adhesion->notifie !== (int) $avis->notifie || $adhesion->lu >= $avis->dernier) {
      continue;
    }
    $message = \Drupal::service('plugin.manager.mail')->mail('umrs1144', 'discussion', $compte->getEmail(),
      $compte->getPreferredLangcode(), ['salon' => (int) $avis->salon]);
    if (!empty($message['result'])) {
      $db->update('umrs1144_membre')->fields(['notifie' => $avis->dernier])
        ->condition('salon', $avis->salon)->condition('uid', $avis->uid)->condition('notifie', $avis->notifie)->execute();
    }
  }
}

/** Le nom du salon, les auteurs et les messages restent sur l’intranet. */
function umrs1144_mail($key, &$message, $params) {
  if ($key === 'demande') {
    $message['subject'] = 'Intranet UMR-S 1144 · Suivi de votre demande';
    $message['body'][] = 'Demande n° ' . $params['numero'] . ' · ' . $params['etat'] . ".\nhttps://intranet.umrs1144.fr/mes-demandes";
  }
  if ($key === 'verification') {
    $message['subject'] = 'Intranet UMR-S 1144 · Code de vérification';
    $message['body'][] = 'Votre code est ' . $params['code'] . '. Il est valable dix minutes. Ne le communiquez à personne.';
  }
  if ($key === 'mention') {
    $message['subject'] = 'Intranet UMR-S 1144 · Vous avez été mentionné';
    $message['body'][] = 'Une personne vous a mentionné dans une discussion. Ouvrir la discussion sur https://intranet.umrs1144.fr/discussion/' . (int) $params['salon'];
  }
  if ($key === 'discussion') {
    $message['subject'] = 'Intranet UMR-S 1144 — nouveaux messages';
    $chemin = \Drupal\Core\Url::fromRoute('umrs1144.salon', ['salon' => $params['salon']])->toString();
    $message['body'][] = "De nouveaux messages vous attendent sur l’intranet.\n\nOuvrir le salon : https://intranet.umrs1144.fr" . $chemin;
    $message['body'][] = 'Vous recevez ce courriel car vous avez activé les notifications de ce salon. Vous pouvez les désactiver dans le salon.';
  }
}

/** Accès direct depuis Mon compte, et depuis la fiche d’un membre pour un administrateur. */
function umrs1144_user_view_alter(array &$build, $compte) {
  $moi = \Drupal::currentUser();
  if ($compte->id() == $moi->id() && $moi->isAuthenticated()) {
    // Mon compte : une vraie page (identité, sécurité, notifications, langue) à la place des champs bruts.
    foreach (\Drupal\Core\Render\Element::children($build) as $cle) {
      $build[$cle]['#access'] = FALSE;
    }
    $build['compte'] = umrs1144_mon_compte($compte);
  }
  elseif (\Drupal\umrs1144\Form\Retablir::acces($moi, $compte)->isAllowed()) {
    $build['verification'] = ['#type' => 'link', '#title' => 'Réinitialiser la seconde étape',
      '#url' => \Drupal\Core\Url::fromRoute('umrs1144.retablir', ['user' => $compte->id()])];
  }
  $build['#cache']['contexts'][] = 'user';
}

/** Données de la page « Mon compte ». Rien d’autre que ce que la personne sait déjà d’elle-même. */
function umrs1144_mon_compte($compte): array {
  $uid = (int) $compte->id();
  $personne = \Drupal\umrs1144\Controller\Salons::personne($compte, $uid);
  $equipe = Annuaire::equipe($uid);
  $roles = [];
  if ($equipe && \Drupal\umrs1144\Controller\Equipe::estChef($compte, $equipe)) {
    $roles[] = 'Responsable d’équipe';
  }
  if ($compte->hasRole('gestionnaire')) {
    $roles[] = 'Gestionnaire de l’intranet';
  }
  if ($compte->hasRole('administrator')) {
    $roles[] = 'Administration du site';
  }
  $methode = \Drupal\umrs1144\DoubleEtape::methode($compte);
  $limite = \Drupal\umrs1144\DoubleEtape::limite($compte);
  $methodes = ['courriel' => 'Code par courriel professionnel', 'application' => 'Application d’authentification'];
  $securite = $methode
    ? ['etat' => 'active', 'texte' => 'Seconde étape activée', 'detail' => $methodes[$methode] ?? '']
    : ($limite
      ? ['etat' => 'requise', 'texte' => 'Seconde étape à activer', 'detail' => 'Obligatoire à compter du ' . date('d/m/Y', $limite) . ' pour vos responsabilités.']
      : ['etat' => 'facultative', 'texte' => 'Seconde étape non activée', 'detail' => 'Facultative, mais recommandée.']);
  $suivis = [];
  $db = \Drupal::database();
  if ($db->schema()->fieldExists('umrs1144_membre', 'notifie')) {
    $requete = $db->select('umrs1144_membre', 'm');
    $requete->innerJoin('umrs1144_salon', 's', 's.id = m.salon');
    $requete->fields('s', ['id', 'nom'])->condition('m.uid', $uid)->isNotNull('m.notifie')->isNull('s.conversation')->orderBy('s.nom');
    foreach ($requete->execute() as $ligne) {
      $suivis[] = ['nom' => $ligne->nom, 'url' => \Drupal\Core\Url::fromRoute('umrs1144.salon', ['salon' => $ligne->id])->toString()];
    }
  }
  return [
    '#theme' => 'umrs1144_compte',
    '#personne' => $personne + ['courriel' => $compte->getEmail(), 'equipe' => $equipe ? 'Équipe ' . $equipe : '', 'roles' => $roles ?: ['Membre de l’unité']],
    '#securite' => $securite + ['url' => \Drupal\Core\Url::fromRoute('umrs1144.securite')->toString(),
      'mot_de_passe' => $compte->toUrl('edit-form')->toString()],
    '#suivis' => $suivis,
    '#attached' => ['library' => ['umrs1144/compte']],
    '#cache' => ['max-age' => 0],
  ];
}

function umrs1144_webform_submission_delete($demande) {
  \Drupal::keyValue('umrs1144.departs')->delete($demande->id());
  \Drupal::keyValue('umrs1144.demandes')->delete($demande->id());
}

function umrs1144_equipe_document($node): int {
  return $node->bundle() === 'document' && $node->hasField('field_partage_equipe') && $node->field_diffusion->value === 'equipe'
    ? (int) $node->field_partage_equipe->value : 0;
}

function umrs1144_user_insert($compte) {
  if ($compte->id()) {
    Annuaire::identifier($compte);
  }
}

function umrs1144_user_update($compte) {
  if (\Drupal::currentUser()->hasPermission('administer users')) {
    Annuaire::identifier($compte);
  }
}

/** Un changement de texte seul ne vaut pas nouveau partage. */
function umrs1144_node_update($node) {
  if ($node->bundle() !== 'document' || !($avant = $node->getOriginal())) {
    return;
  }
  $stock = \Drupal::keyValue('umrs1144.partages');
  $dates = $stock->get($node->id(), []);
  if ($avant->field_diffusion->value !== $node->field_diffusion->value || !$avant->isPublished()) {
    $dates = ['groupe' => time()];
  }
  elseif ($node->field_diffusion->value === 'choix') {
    $ids = umrs1144_lecteurs_document($node);
    $dates = array_intersect_key($dates, array_flip([...$ids, 'groupe']));
    foreach (array_diff($ids, umrs1144_lecteurs_document($avant)) as $id) {
      $dates[$id] = time();
    }
  }
  $stock->set($node->id(), $dates);
}

function umrs1144_node_delete($node) {
  \Drupal::keyValue('umrs1144.partages')->delete($node->id());
}

/**
 * Implements hook_library_info_alter().
 *
 * Le script des options de Webform utilise jQuery sans le déclarer : sur les formulaires de demande, il pouvait
 * s'exécuter avant jQuery et lever une erreur.
 */
function umrs1144_library_info_alter(&$libraries, $extension) {
  if ($extension === 'webform' && isset($libraries['webform.element.options'])) {
    $dependances = $libraries['webform.element.options']['dependencies'] ?? [];
    $libraries['webform.element.options']['dependencies'] = array_values(array_unique([...$dependances, 'core/jquery', 'core/drupal']));
  }
}

/** Pictogrammes d’installation, sans mise en cache hors ligne des pages privées. */
function umrs1144_page_attachments(array &$attachments) {
  $chemin = base_path() . 'profiles/umrs1144/interface/';
  $attachments['#attached']['html_head_link'][] = [['rel' => 'manifest', 'href' => $chemin . 'intranet.webmanifest']];
  $attachments['#attached']['html_head_link'][] = [['rel' => 'apple-touch-icon', 'sizes' => '180x180', 'href' => $chemin . 'embleme-180.png']];
  $attachments['#attached']['html_head'][] = [['#tag' => 'meta', '#attributes' => ['name' => 'theme-color', 'content' => '#591335']], 'umrs1144_theme'];
  // La police des titres est demandée d’emblée sur les pages de l’intranet (pas dans le thème d’administration).
  if (\Drupal::theme()->getActiveTheme()->getName() === 'olivero') {
    $attachments['#attached']['html_head_link'][] = [['rel' => 'preload', 'href' => $chemin . 'fonts/newsreader-normal.woff2',
      'as' => 'font', 'type' => 'font/woff2', 'crossorigin' => 'anonymous']];
  }
}

/** Sur sa propre page, le titre devient « Mon compte » : le nom figure déjà dans la carte d’identité. */
function umrs1144_preprocess_page_title(&$variables) {
  $route = \Drupal::routeMatch();
  $compte = $route->getParameter('user');
  if ($route->getRouteName() === 'entity.user.canonical' && $compte && (int) $compte->id() === (int) \Drupal::currentUser()->id()) {
    $variables['title'] = 'Mon compte';
  }
  $variables['#cache']['contexts'][] = 'user';
  $variables['#cache']['contexts'][] = 'route';
}
