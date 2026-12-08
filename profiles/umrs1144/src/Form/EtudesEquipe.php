<?php

namespace Drupal\umrs1144\Form;

use Drupal\Core\Form\FormBase;
use Drupal\Core\Form\FormStateInterface;
use Drupal\Core\Link;
use Drupal\umrs1144\ConflitException;
use Drupal\umrs1144\Depot;
use Drupal\umrs1144\Controller\Equipe;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/** Annonces publiques seulement. Les candidatures sont traitées sur le site public. */
final class EtudesEquipe extends FormBase {

  public function getFormId() {
    return 'umrs1144_etudes_equipe';
  }

  public function buildForm(array $form, FormStateInterface $form_state, $num = NULL, $id = 'nouvelle') {
    $num = (int) $num;
    $form['#title'] = "Recrutement pour les études · Équipe $num";
    $form['retour'] = Link::createFromRoute('← Page de l’équipe', 'umrs1144.equipe', ['num' => $num])->toRenderable();
    try {
      $commit = Depot::tete();
      $liste = Depot::dossier($commit, 'content/etudes');
      $fichiers = [];
      foreach ($liste as $nom => $sha) {
        if (preg_match("/^e$num-[a-f0-9]{16}\.json$/D", $nom)) {
          $fichiers["content/etudes/$nom"] = $sha;
        }
      }
      $annonces = Depot::lireJson($commit, $fichiers);
    }
    catch (\Exception $e) {
      $this->messenger()->addError('Impossible de charger les annonces. Réessayez dans quelques instants.');
      return $form;
    }
    $liens = [];
    foreach ($annonces as $chemin => $fiche) {
      $liens[] = Link::createFromRoute($fiche['titre'] . ($fiche['ouverte'] ? ' · recrutement ouvert' : ' · clôturée'), 'umrs1144.etudes',
        ['num' => $num, 'id' => basename($chemin, '.json')])->toRenderable();
    }
    $form['annonces'] = ['#theme' => 'item_list', '#title' => 'Annonces de l’équipe', '#items' => $liens, '#empty' => 'Aucune annonce pour le moment.'];
    $nouvelle = $id === 'nouvelle';
    $chemin = "content/etudes/$id.json";
    if (!$nouvelle && !isset($annonces[$chemin])) {
      throw new NotFoundHttpException();
    }
    if (!$nouvelle) {
      $form['nouvelle'] = Link::createFromRoute('Créer une autre annonce', 'umrs1144.etudes', ['num' => $num])->toRenderable();
    }
    $valeurs = $annonces[$chemin] ?? [];
    $form['editeur'] = ['#type' => 'fieldset', '#title' => $nouvelle ? 'Nouvelle annonce' : 'Modifier l’annonce'];
    $champs = [
      'titre' => ['Titre de l’étude', 160], 'resume' => ['Objectif et déroulement', 1500],
      'public' => ['Qui peut participer ?', 400], 'lieu' => ['Lieu ou participation à distance', 200],
      'formulaire' => ['Formulaire institutionnel de l’étude (facultatif)', 500],
    ];
    foreach ($champs as $cle => [$titre, $max]) {
      $form['editeur'][$cle] = ['#type' => match ($cle) { 'resume', 'public' => 'textarea', 'formulaire' => 'url', default => 'textfield' },
        '#title' => $titre, '#default_value' => $valeurs[$cle] ?? '', '#maxlength' => $max, '#required' => $cle !== 'formulaire'];
    }
    $form['editeur']['formulaire']['#description'] = 'Laissez vide pour utiliser le formulaire de contact de l’unité. Sinon, indiquez le lien HTTPS du formulaire public autorisé pour cette étude.';
    $form['editeur']['ouverte'] = ['#type' => 'checkbox', '#title' => 'Recrutement ouvert sur le site public', '#default_value' => $valeurs['ouverte'] ?? TRUE];
    // L’empreinte affichée est signée pour cette équipe et cette session.
    $chemin = $nouvelle ? sprintf('content/etudes/e%d-%s.json', $num, bin2hex(random_bytes(8))) : $chemin;
    $sha = $fichiers[$chemin] ?? '';
    $form['chemin'] = ['#type' => 'hidden', '#default_value' => $chemin];
    $form['revision'] = ['#type' => 'hidden', '#default_value' => $sha];
    $form['signature'] = ['#type' => 'hidden', '#default_value' => \Drupal::csrfToken()->get("etude:$chemin:$sha")];
    $form['publier'] = ['#type' => 'submit', '#value' => 'Publier les modifications', '#button_type' => 'primary', '#disabled' => !Depot::configure()];
    if (!Depot::configure()) {
      $form['aide'] = ['#plain_text' => 'Un administrateur doit configurer la publication du site pour activer ce bouton.'];
    }
    return $form;
  }

  public function validateForm(array &$form, FormStateInterface $form_state) {
    $chemin = $form_state->getValue('chemin');
    $sha = $form_state->getValue('revision');
    if (!\Drupal::csrfToken()->validate($form_state->getValue('signature'), "etude:$chemin:$sha")) {
      $form_state->setErrorByName('revision', 'Cette version du formulaire a expiré. Rouvrez l’annonce.');
    }
    $url = trim($form_state->getValue('formulaire') ?? '');
    if ($url !== '' && (!filter_var($url, FILTER_VALIDATE_URL) || !str_starts_with($url, 'https://') || parse_url($url, PHP_URL_USER) !== NULL)) {
      $form_state->setErrorByName('formulaire', 'Saisissez un lien HTTPS public sans identifiants.');
    }
    foreach (['resume' => 1500, 'public' => 400] as $champ => $max) {
      if (mb_strlen(trim($form_state->getValue($champ))) > $max) {
        $form_state->setErrorByName($champ, "Limitez ce texte à $max caractères.");
      }
    }
  }

  public function submitForm(array &$form, FormStateInterface $form_state) {
    $chemin = $form_state->getValue('chemin');
    $num = (int) $this->getRouteMatch()->getParameter('num');
    if (!preg_match("~^content/etudes/e$num-[a-f0-9]{16}\.json$~D", $chemin) || !Equipe::accesDelegation($this->currentUser(), $num)->isAllowed()) {
      throw new \Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException();
    }
    $fiche = ['ouverte' => (bool) $form_state->getValue('ouverte')];
    foreach (['titre', 'resume', 'public', 'lieu', 'formulaire'] as $champ) {
      $fiche[$champ] = trim($form_state->getValue($champ) ?? '');
    }
    try {
      Depot::enregistrer([$chemin => Equipe::json($fiche)], [], [], [$chemin => $form_state->getValue('revision')], "Mettre à jour une annonce d’étude de l’équipe $num");
    }
    catch (ConflitException $e) {
      $this->messenger()->addError('Cette annonce a changé depuis son ouverture. Copiez votre texte puis rouvrez l’annonce avant de republier.');
      $form_state->disableRedirect();
      return;
    }
    catch (\Exception $e) {
      $this->messenger()->addError('Publication non confirmée. Vérifiez la liste des annonces avant de réessayer.');
      $form_state->disableRedirect();
      return;
    }
    $this->messenger()->addStatus('Annonce enregistrée. Le site public sera actualisé après sa prochaine publication.');
    $form_state->setRedirect('umrs1144.etudes', ['num' => $num, 'id' => basename($chemin, '.json')]);
  }

}
