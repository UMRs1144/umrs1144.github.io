<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\user\Entity\User;

/**
 * Crée les comptes à partir d'une liste CSV collée dans la page.
 */
class ImportMembres extends FormBase {

  public function getFormId() {
    return 'umrs1144_import_membres';
  }

  public function buildForm(array $form, FormStateInterface $form_state) {
    $form['liste'] = [
      '#type' => 'textarea',
      '#title' => 'Liste',
      '#rows' => 14,
      '#required' => TRUE,
      '#description' => 'Première ligne : les titres des colonnes. « email » est obligatoire ; « prenom », « nom » et « role » (membre, gestionnaire) sont facultatifs. Séparateur : point-virgule, virgule ou tabulation. Les adresses déjà connues sont ignorées.',
    ];
    $form['inviter'] = [
      '#type' => 'checkbox',
      '#title' => 'Envoyer à chaque nouvelle personne le courriel avec son lien de première connexion',
    ];
    $form['verifier'] = ['#type' => 'submit', '#value' => 'Vérifier sans rien créer', '#name' => 'verifier'];
    $form['creer'] = ['#type' => 'submit', '#value' => 'Créer les comptes', '#name' => 'creer', '#button_type' => 'primary'];
    return $form;
  }

  /**
   * Transforme le texte en liste de [email, nom complet, rôle].
   */
  public static function lire(string $texte): array {
    $lignes = preg_split('/\R/u', trim(preg_replace('/^\x{FEFF}/u', '', $texte)));
    $separateur = ';';
    foreach ([';', "\t", ','] as $s) {
      if (str_contains($lignes[0], $s)) {
        $separateur = $s;
        break;
      }
    }
    $translit = \Drupal::transliteration();
    $noms = [
      'email' => ['email', 'mail', 'courriel', 'adresse', 'adresse mail', 'adresse email', 'adresse electronique', 'e-mail'],
      'prenom' => ['prenom', 'first name', 'firstname'],
      'nom' => ['nom', 'name', 'last name', 'lastname', 'nom complet'],
      'role' => ['role'],
    ];
    $colonnes = [];
    foreach (str_getcsv(array_shift($lignes), $separateur, '"', '') as $i => $titre) {
      $titre = strtolower(trim($translit->transliterate((string) $titre, 'fr')));
      foreach ($noms as $cle => $possibles) {
        if (in_array($titre, $possibles, TRUE) && !isset($colonnes[$cle])) {
          $colonnes[$cle] = $i;
        }
      }
    }
    if (!isset($colonnes['email'])) {
      return ['erreur' => 'Colonne « email » introuvable dans la première ligne.'];
    }
    $personnes = $refus = [];
    foreach ($lignes as $n => $ligne) {
      if (trim($ligne, " \t;,") === '') {
        continue;
      }
      $c = str_getcsv($ligne, $separateur, '"', '');
      $lu = fn($cle) => isset($colonnes[$cle]) ? trim((string) ($c[$colonnes[$cle]] ?? '')) : '';
      $email = mb_strtolower($lu('email'));
      if (!\Drupal::service('email.validator')->isValid($email) || mb_strlen($email) > 60) {
        $refus[] = 'ligne ' . ($n + 2) . ' : « ' . mb_substr($lu('email'), 0, 60) . ' »';
        continue;
      }
      $role = strtolower($lu('role'));
      $personnes[$email] = [$email, trim($lu('prenom') . ' ' . $lu('nom')), $role === 'gestionnaire' ? 'gestionnaire' : ''];
    }
    return ['personnes' => $personnes, 'refus' => $refus];
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    $lu = self::lire((string) $form_state->getValue('liste'));
    if (isset($lu['erreur'])) {
      $form_state->setErrorByName('liste', $lu['erreur']);
    }
    $form_state->set('lu', $lu);
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $lu = $form_state->get('lu');
    $creer = ($form_state->getTriggeringElement()['#name'] ?? '') === 'creer';
    $form_state->setRebuild(!$creer);
    $nouveaux = $connus = $echecs = [];
    foreach ($lu['personnes'] as [$email, $nom, $role]) {
      if (user_load_by_mail($email) || user_load_by_name($email)) {
        $connus[] = $email;
        continue;
      }
      $nouveaux[] = $nom === '' ? $email : "$nom ($email)" . ($role ? ' gestionnaire' : '');
      if (!$creer) {
        continue;
      }
      $compte = User::create([
        'name' => $email,
        'mail' => $email,
        'init' => $email,
        'status' => 1,
        'pass' => \Drupal::service('password_generator')->generate(32),
        'langcode' => 'fr',
        'preferred_langcode' => 'fr',
        'field_nom_complet' => $nom,
      ]);
      if ($role) {
        $compte->addRole($role);
      }
      $compte->save();
      if ($form_state->getValue('inviter') && !_user_mail_notify('register_admin_created', $compte)) {
        $echecs[] = $email;
      }
    }
    $message = $this->messenger();
    $message->addStatus(($creer ? 'Comptes créés : ' : 'Comptes à créer : ') . count($nouveaux) . ($nouveaux ? '. ' . implode(', ', $nouveaux) : ''));
    if ($connus) {
      $message->addWarning('Déjà inscrits, ignorés : ' . implode(', ', $connus));
    }
    if ($lu['refus']) {
      $message->addWarning('Adresses non valides, ignorées : ' . implode(', ', $lu['refus']));
    }
    if ($echecs) {
      $message->addError('Courriel non envoyé : ' . implode(', ', $echecs));
    }
  }

}
