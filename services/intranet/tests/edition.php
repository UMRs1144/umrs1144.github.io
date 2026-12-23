<?php

/**
 * Essai Drush sur installation jetable. Le transport en mémoire ne possède
 * aucun client réseau et chaque commit conserve son propre instantané.
 */

use Drupal\Core\Site\Settings;
use Drupal\umrs1144\Controller\Equipe;
use Drupal\umrs1144\Controller\Unite;
use Drupal\umrs1144\Depot;
use Drupal\user\Entity\User;
use GuzzleHttp\Client;
use GuzzleHttp\Promise\Create;
use GuzzleHttp\Psr7\Response;
use Symfony\Component\HttpFoundation\Request;

if (PHP_SAPI !== 'cli' || getenv('UMRS_ESSAI') !== '1' || Depot::configure()) {
  throw new RuntimeException('Installation d’essai sans accès de publication requise.');
}
$verifier = static function ($ok, string $raison): void {
  if (!$ok) {
    throw new RuntimeException($raison);
  }
};
$fiche = 'content/membres/lou-essai.json';
$source = [
  'index.html' => '<main><div data-home="principal"></div><section><h2>Accueil</h2></section></main>',
  'en.html' => '<main><div data-home="principal"></div><section><h2>Home</h2></section></main>',
  'content/questions-equipes.json' => Equipe::json(array_fill(1, 5, 'Question ?')),
  'content/questions-equipes-en.json' => Equipe::json(array_fill(1, 5, 'Question?')),
  'content/teams-en.json' => Equipe::json([1 => ['summary' => 'Example']]),
  'content/adresses.json' => Equipe::json(['adresses' => ['test@example.org']]),
  'content/equipes/equipe-1.json' => Equipe::json(['num' => 1, 'titre' => 'Équipe A', 'illustration' => 'a.jpg', 'visuel_question' => ['archive' => 'intacte']]),
  $fiche => Equipe::json(['equipe' => '1', 'nom' => 'Essai', 'prenom' => 'Lou', 'email' => 'test@example.org',
    'presentation_en' => 'Original', 'champ_inconnu' => 42,
    'parcours_fiche' => [['cible' => 'question', 'texte_en' => 'Question?', 'ancien' => 12]]]),
  'content/membres/autre.json' => Equipe::json(['equipe' => '2', 'nom' => 'Autre']),
];
$source['assets/data/sources-focus.json'] = Equipe::json([
  ['annee' => '2024', 'doi' => '10.0000/exemple', 'pmid' => ''],
  ['pmid' => '1', 'annee' => '2025', 'doi' => '', 'affilie' => TRUE, 'lecture' => 'https://example.org/a', 'equipes' => [1]],
  ['pmid' => '2', 'annee' => '2025', 'doi' => '', 'affilie' => TRUE, 'lecture' => 'https://example.org/b', 'equipes' => [2]],
  ['pmid' => '3', 'annee' => '2025', 'doi' => '', 'affilie' => TRUE, 'equipes' => [1]],
]);
$source['publications.html'] = $source['publications-en.html'] = '<main><section><h2>Publications</h2></section></main>';
$source['content/science-ouverte.json'] = file_get_contents(getenv('GITHUB_WORKSPACE') . '/content/science-ouverte.json');
$article = ['id' => 'ancien', 'nature' => 'article', 'affichage' => 'oui', 'pmid' => '1'];
$outil = ['nature' => 'logiciel', 'affichage' => 'oui', 'url' => 'https://example.org/d', 'version' => '1.0',
  'titre' => 'Essai', 'titre_en' => 'Test', 'description' => 'Exemple', 'description_en' => 'Example',
  'licence' => 'Exemple', 'conditions' => 'https://example.org/conditions'];
$cheminEquipe = 'content/equipes/equipe-1.json';
$source[$cheminEquipe] = Equipe::json(json_decode($source[$cheminEquipe], TRUE) + ['ressources_ouvertes' =>
  [$article + ['inconnu' => 17], ['id' => 'masque', 'affichage' => 'off'] + $outil]]);
$resultat = 'content/actualites/essai.json';
$source[$resultat] = Equipe::json(['equipe' => '1', 'titre' => 'Focus · Essai', 'titre_en' => 'Focus · Example',
  'date' => '2025-01-03', 'categorie' => 'Résultats', 'resume' => 'Exemple.', 'resume_en' => 'Example.',
  'alt' => 'Illustration', 'alt_en' => 'Example', 'image' => 'assets/img/met-vaisseau.jpg',
  'revue_article' => 'Revue fictive', 'annee_article' => '2024', 'lien_article' => 'https://doi.org/10.0000/exemple',
  'evenement' => FALSE, 'inconnu' => 42]);
$source['content/actualites/non-publie.json'] = Equipe::json(['equipe' => '2', 'statut' => 'brouillon']);
$source['content/actualites/futur.json'] = Equipe::json(['equipe' => '2', 'date' => '2999-01-03']);
$source['recherche.html'] = $source['search.html'] = '<main><section><h2>Recherche</h2></section></main>';
$exploration = json_decode(file_get_contents(getenv('GITHUB_WORKSPACE') . '/content/exploration.json'), TRUE, 64, JSON_THROW_ON_ERROR);
$sujet = ['titre' => 'Essai', 'titre_en' => 'Test', 'synonymes' => '', 'synonymes_en' => '', 'nature' => 'theme', 'equipe' => '1', 'affichage' => 'oui'];
$exploration['sujets'] = [['id' => 'essai', 'archive' => 'avant'] + $sujet, ['id' => 'second', 'titre' => 'Deuxième', 'titre_en' => 'Second'] + $sujet];
$source['content/exploration.json'] = Equipe::json($exploration);
foreach (['fr', 'en'] as $langue) {
  $source[$langue === 'fr' ? 'membres.html' : 'people.html'] = '<main><section><h2>Annuaire</h2></section></main>';
  $carte = "content/reseau-$langue.json";
  $configuration = json_decode(file_get_contents(getenv('GITHUB_WORKSPACE') . '/' . $carte), TRUE, 64, JSON_THROW_ON_ERROR);
  $configuration['reseau']['inconnu'] = 35;
  $source[$carte] = Equipe::json($configuration);
  $chemin = "content/accueil-$langue.json";
  $configuration = json_decode(file_get_contents(getenv('GITHUB_WORKSPACE') . '/' . $chemin), TRUE, 64, JSON_THROW_ON_ERROR);
  $source[$chemin] = Equipe::json(['inconnu' => 31, 'principal' => 'auto'] + $configuration);
  $source["assets/data/selection-$langue.json"] = Equipe::json(['grille' => '', 'collaboration' => '',
    'choix' => ['essai' => ['titre' => 'Exemple', 'sha' => sha1($source[$resultat])]]]);
}
$tete = sha1(serialize($source));
$versions = [$tete => $source];
$objets = [];
$transport = static function ($req) use (&$versions, &$tete, &$objets) {
  $url = (string) $req->getUri();
  $corps = json_decode((string) $req->getBody(), TRUE);
  $repondre = static fn($v) => Create::promiseFor(new Response(200, [], is_string($v) ? $v : json_encode($v)));
  if (str_starts_with($url, Depot::SITE)) {
    return $repondre($versions[$tete][substr($url, strlen(Depot::SITE))]);
  }
  if (str_starts_with($url, Depot::BRUT . '/')) {
    [$revision, $chemin] = explode('/', substr($url, strlen(Depot::BRUT) + 1), 2);
    return $repondre($versions[$revision][$chemin]);
  }
  $route = substr($url, strlen(Depot::API));
  if (preg_match('~^/contents(?:/(.*))?\?ref=([0-9a-f]{40})$~D', $route, $m)) {
    $fichiers = $versions[$m[2]];
    if (isset($fichiers[$m[1]])) {
      $texte = $fichiers[$m[1]];
      return $repondre(['sha' => sha1($texte), 'encoding' => 'base64', 'content' => base64_encode($texte)]);
    }
    $liste = [];
    foreach ($fichiers as $nom => $texte) {
      if (dirname($nom) === ($m[1] ?: '.')) {
        $liste[] = ['name' => basename($nom), 'type' => 'file', 'sha' => sha1($texte)];
      }
    }
    return $repondre($liste);
  }
  if ($route === '/git/ref/heads/main') {
    return $repondre(['object' => ['sha' => $tete]]);
  }
  if ($route === '/git/commits/' . $tete) {
    return $repondre(['tree' => ['sha' => $tete]]);
  }
  if ($route === '/git/blobs') {
    $valeur = base64_decode($corps['content']);
    $objets[sha1($valeur)] = $valeur;
    return $repondre(['sha' => sha1($valeur)]);
  }
  if ($route === '/git/trees') {
    $arbre = $versions[$corps['base_tree']];
    foreach ($corps['tree'] as $ligne) {
      $arbre[$ligne['path']] = $ligne['content'] ?? $objets[$ligne['sha']];
    }
    $cle = sha1(serialize($arbre));
    $objets[$cle] = $arbre;
    return $repondre(['sha' => $cle]);
  }
  if ($route === '/git/commits' && $corps['parents'] === [$tete]) {
    $versions[$corps['tree']] = $objets[$corps['tree']];
    return $repondre(['sha' => $corps['tree']]);
  }
  if ($route === '/git/refs/heads/main' && !$corps['force']) {
    $tete = $corps['sha'];
    return $repondre([]);
  }
  throw new LogicException('Requête imprévue dans la simulation.');
};

$client = new Client(['handler' => $transport]);
Drupal::getContainer()->set('http_client', $client);
$verifier(Drupal::httpClient() === $client, 'Client d’essai absent.');
new Settings(['umrs1144_github_jeton' => 'simulation'] + Settings::getAll());
$db = Drupal::database();
$transaction = $db->startTransaction();
$changer = Drupal::service('account_switcher');
$requete = static fn($valeurs) => Request::create('/', 'POST', [], [], [], [], json_encode($valeurs));
$lire = static function ($reponse) use ($verifier) {
  $verifier($reponse->getStatusCode() === 200, 'Échec de l’éditeur, code ' . $reponse->getStatusCode());
  return json_decode($reponse->getContent(), TRUE, 512, JSON_THROW_ON_ERROR);
};
try {
  foreach (['chef', 'direction', 'delegue', 'ordinaire'] as $role) {
    $compte = User::create(['name' => 'Essai ' . $role, 'status' => 1]);
    $compte->save();
    $comptes[$role] = $compte;
  }
  foreach (['chef', 'delegue'] as $role) {
    $db->insert('umrs1144_' . $role)->fields(['uid' => $comptes[$role]->id(), 'equipe' => 1])->execute();
  }
  $db->insert('umrs1144_unite')->fields(['uid' => $comptes['direction']->id(), 'responsable' => 1])->execute();
  foreach ($comptes as $role => $compte) {
    $verifier(Equipe::accesEquipe($compte, 1)->isAllowed() === ($role !== 'ordinaire'), 'Accès équipe 1 incorrect.');
    $verifier(Equipe::accesEquipe($compte, 2)->isAllowed() === ($role === 'direction'), 'Accès équipe 2 incorrect.');
    $verifier(Unite::peutModifier($compte) === ($role === 'direction'), 'Accès unité incorrect.');
  }
  $changer->switchTo($comptes['chef']);
  $equipe = new Equipe();
  $initial = $lire($equipe->donnees(1));
  $verifier($initial['contactsPublics'] === [hash('sha256', 'test@example.org')] && count($initial['membres']) === 1, 'Référentiel ou périmètre incorrect.');
  $modifier = static fn($etat, $champs) => ['commit' => $etat['commit'], 'membres' => [
    ['id' => 'lou-essai', 'sha' => $etat['membres'][0]['sha'], 'fiche' => $champs],
  ]];
  $verifier(array_column($initial['actualites'], 'id') === ['essai'], 'Brouillon ou publication future hors équipe.');
  $actualite = static fn($etat, $champs) => ['commit' => $etat['commit'], 'actualites' => [
    ['id' => 'essai', 'sha' => $etat['actualites'][0]['sha'], 'fiche' => $champs],
  ]];
  $unite = new Unite();
  $verifier($unite->donnees(Request::create('/', 'GET', ['page' => 'index.html']))->getStatusCode() === 403
    && $unite->donnees(Request::create('/', 'GET', ['page' => 'people.html']))->getStatusCode() === 403
    && $unite->donnees(Request::create('/', 'GET', ['page' => 'publications.html']))->getStatusCode() === 403
    && $unite->donnees(Request::create('/', 'GET', ['page' => 'search.html']))->getStatusCode() === 403
    && $unite->publier($requete([]))->getStatusCode() === 403, 'Accès global accordé à une équipe.');
  foreach ([['principal' => 'essai'], ['equipe' => '2'], ['lien_article' => 'http://example.org'], ['statut' => 'secret'],
    ['date_en_ligne' => '2024-02-31'], ['date_en_ligne' => '2025-01-04'], ['annee_article' => '2013'],
    ['reseau' => 'non'], ['libelle_reseau_en' => str_repeat('a', 91)],
    ['nature_image' => 'photo'], ['relations' => 'autre'], ['type_travail' => 'rapport'],
    ['lien_article' => 'https://doi.org/10.0000/inconnu']] as $refus) {
    $lot = $actualite($initial, $refus) + $modifier($initial, ['presentation' => 'Ne pas écrire']);
    $verifier($equipe->publier($requete($lot), 1)->getStatusCode() === 422, 'Lot non autorisé accepté.');
  }
  $pageEquipe = static fn($etat, $champs) => ['commit' => $etat['commit'],
    'equipe' => ['sha' => $etat['equipe']['sha'], 'fiche' => $champs]];
  $verifier($initial['questions'] === ['fr' => 'Question ?', 'en' => 'Question?', 'resume_en' => 'Example'], 'Question ou langue incorrecte.');
  foreach ([[$article, $article], [['id' => 'inconnu'] + $article], [['pmid' => '2'] + $article],
    [['pmid' => '3'] + $article], [['equipe' => '2'] + $article], [['inconnu' => 81] + $article],
    [['url' => 'http://example.org'] + $outil], [['conditions' => 'https://test:secret@example.org'] + $outil],
    [['titre_en' => ''] + $outil], [['affichage' => 'auto'] + $outil], [['conditions' => ''] + $outil]] as $refus) {
    $invalide = $pageEquipe($initial, ['ressources_ouvertes' => $refus]) + $modifier($initial, ['presentation' => 'Ne pas écrire']);
    $verifier($equipe->publier($requete($invalide), 1)->getStatusCode() === 422, 'Ressource non autorisée acceptée.');
  }
  foreach ([['effectif' => []], ['science' => []], ['sujets' => []], ['recherche' => []], ['questions' => []], ['affichage_question' => 'autre'],
    ['parcours_question' => [['cible' => 'hors-site']]], ['parcours_question' => [['cible' => 'axes'], ['cible' => 'axes']]], ['focus_question' => 'non-publie'],
    ['focus_question' => 'futur'], ['scene_equipe' => ['image' => 'a.jpg']], ['visuel_question' => ['image' => 'autre.jpg']],
    ['scene_equipe' => ['source' => 'https://test:exemple@example.org']], ['visuel_question' => ['inconnu' => 42]],
    ['visuel_question' => ['type' => 'autre']], ['scene_equipe' => ['source' => 'http://example.org']]] as $refus) {
    $invalide = $pageEquipe($initial, $refus) + $modifier($initial, ['presentation' => 'Ne pas écrire']);
    $verifier($equipe->publier($requete($invalide), 1)->getStatusCode() === 422, 'Visuel ou résultat non autorisé accepté.');
  }
  foreach ([['equipe' => '2'], ['photo' => 'assets/img/membres/inconnu.jpg'], ['presentation_en' => '<i>HTML</i>'],
    ['parcours_fiche' => [['cible' => 'inconnu']]], ['parcours_fiche' => [['cible' => 'question', 'visible_en' => 'non']]],
    ['parcours_fiche' => [['cible' => 'question', 'ancien' => 13]]],
    ['parcours_fiche' => [['cible' => 'focus', 'selection' => ['../prive']]]],
    ['parcours_fiche' => [['cible' => 'question'], ['cible' => 'question']]],
    ['parcours_fiche' => [['cible' => 'ressources', 'texte_fr' => '[Essai](https://a:b@example.org/)']]]] as $refus) {
    $verifier($equipe->publier($requete($modifier($initial, $refus)), 1)->getStatusCode() === 422, 'Champs de membre invalides acceptés.');
  }
  $double = $modifier($initial, ['presentation' => 'Doublon']);
  $double['membres'][] = $double['membres'][0];
  $verifier($equipe->publier($requete($double), 1)->getStatusCode() === 422, 'Fiche en double acceptée.');
  $autre = $modifier($initial, ['presentation' => 'Interdit']);
  $autre['membres'][0]['id'] = 'autre';
  $verifier($equipe->publier($requete($autre), 1)->getStatusCode() === 422, 'Autre équipe acceptée.');
  $changer->switchBack();
  $changer->switchTo($comptes['delegue']);
  $apercuDelegue = $lire($equipe->donnees(1))['membres'][0]['fiche'];
  $verifier(!array_intersect_key($apercuDelegue, array_flip(['presentation_en', 'parcours_fiche', 'champ_inconnu']))
    && $apercuDelegue['nom'] === 'Essai', 'Une délégation reçoit les champs de rédaction individuels.');
  $demande = $requete($modifier($initial, ['presentation' => 'Interdit']));
  $verifier($equipe->publier($demande, 1)->getStatusCode() === 403, 'Délégation étendue aux fiches.');
  $db->delete('umrs1144_delegue')->condition('uid', $comptes['delegue']->id())->execute();
  $verifier($equipe->donnees(1)->getStatusCode() === 403
    && $equipe->publier($requete($actualite($initial, ['legende' => 'Refus'])), 1)->getStatusCode() === 403, 'Délégation révoquée ignorée.');
  $verifier(!Equipe::accesEquipe($comptes['delegue'], 1)->isAllowed() && count($versions) === 1 && !$objets, 'Écriture ou accès après refus.');
  $changer->switchBack();

  // Une modification de l’accueil ne doit pas invalider une fiche indépendante.
  $changer->switchTo($comptes['direction']);
  $unite = new Unite();
  $lireRecherche = static fn($page) => $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
  $science = $lireRecherche('publications.html');
  $verifier($science['ressources'][1] === [$article], 'Une ressource masquée ou un champ interne est exposé.');
  $ligne = $science['rubriques']['science']['lignes'][0];
  $ligne['titre_en'] = 'Open test';
  $ligne['ordre'] = '3 1 4 5 2';
  $ligne['atlas'] = 'off';
  $choix = ['page' => 'publications.html', 'version' => $science['version'], 'revision' => $science['revision'],
    'champs' => [], 'ajouts' => [], 'retraits' => [], 'rubriques' => ['science' => [$ligne]]];
  foreach (['ordre' => '1 1 3 4 5', 'article' => 'inconnu', 'titre' => '', 'inconnu' => 'test'] as $cle => $valeur) {
    $invalide = $choix;
    $invalide['rubriques']['science'][0][$cle] = $valeur;
    $verifier($unite->publier($requete($invalide))->getStatusCode() === 422, 'Sélection incorrecte acceptée.');
  }
  $lire($unite->publier($requete($choix)));
  $verifier($lireRecherche('publications-en.html')['rubriques']['science']['lignes'][0] === $ligne
    && $unite->publier($requete($choix))->getStatusCode() === 409, 'Sélection ou conflit de science ouverte perdu.');
  $donnees = $lireRecherche('recherche.html');
  $regles = $donnees['rubriques']['recherche']['lignes'][0];
  $regles['titre'] = 'Sujets de test';
  $regles['titre_en'] = 'Test topics';
  $regles['taille'] = '10';
  $regles['ordre_index'] = 'za';
  $regles['titre_index'] = 'Index de test';
  $regles['titre_index_en'] = 'Test index';
  [$premier, $second] = $donnees['rubriques']['sujets']['lignes'];
  $second['affichage'] = 'off';
  $premier['synonymes'] = 'Essais, Démonstration';
  $nouveau = ['titre' => 'Exemple', 'titre_en' => 'Example', 'nature' => 'methode', 'equipe' => '3'] + $sujet;
  $lot = ['page' => 'recherche.html', 'version' => $donnees['version'], 'revision' => $donnees['revision'],
    'champs' => [], 'ajouts' => [], 'retraits' => [], 'rubriques' => ['recherche' => [$regles], 'sujets' => [$second, $nouveau, $premier]]];
  $avant = $tete;
  foreach (['origine' => 0, 'id' => 'force', 'titre' => '', 'titre_en' => 'DEMONSTRATION', 'equipe' => '6',
    'nature' => 'autre', 'affichage' => TRUE, 'synonymes' => '<a>', 'synonymes_en' => str_repeat('a', 221)] as $cle => $valeur) {
    $invalide = $lot;
    $invalide['rubriques']['sujets'][1][$cle] = $valeur;
    $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, "Sujet incorrect accepté ($cle).");
  }
  foreach (['taille' => '0', 'ordre_index' => 'date', 'titre_index' => '', 'articles' => 'libres', 'origine' => NULL, 'ajout' => 'non'] as $cle => $valeur) {
    $invalide = $lot;
    $invalide['rubriques']['recherche'][0][$cle] = $valeur;
    $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, 'Réglage de recherche incorrect accepté.');
  }
  $invalide = $lot;
  unset($invalide['rubriques']['sujets'][2]['synonymes_en']);
  $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, 'Sujet incomplet accepté.');
  $lire($unite->publier($requete($lot)));
  $relue = $lireRecherche('search.html');
  $enregistres = json_decode($versions[$tete]['content/exploration.json'], TRUE)['sujets'];
  $verifier($relue['rubriques']['recherche']['lignes'][0] === $regles && $enregistres[2]['archive'] === 'avant'
    && $enregistres[0]['affichage'] === 'off' && $enregistres[2]['id'] === 'essai' && str_starts_with($enregistres[1]['id'], 'sujet-')
    && $relue['rubriques']['sujets']['lignes'][2]['synonymes'] === $premier['synonymes'], 'Sujet perdu.');
  $verifier($unite->publier($requete($lot))->getStatusCode() === 409, 'Conflit de recherche ignoré.');
  $lot['page'] = 'search.html';
  $lot['version'] = $relue['version'];
  $lot['revision'] = $relue['revision'];
  $lot['rubriques'] = ['sujets' => array_slice($relue['rubriques']['sujets']['lignes'], 1)];
  $lire($unite->publier($requete($lot)));
  $verifier(count($lireRecherche('recherche.html')['rubriques']['sujets']['lignes']) === 2, 'Retrait de sujet ignoré.');

  foreach (['membres.html' => 'fr', 'people.html' => 'en'] as $page => $langue) {
    $lireCarte = static fn() => $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
    $donnees = $lireCarte();
    $ligne = $donnees['rubriques']['reseau']['lignes'][0];
    $effectif = $donnees['rubriques']['effectif']['lignes'][0];
    $effectif['ordre'] = 'archives';
    $effectif['liens'] = 'off';
    $effectif['actuel'] = $langue === 'fr' ? 'En poste' : 'On staff';
    $ligne['ordre'] = 'inverse';
    $ligne['interaction'] = $ligne['contacts'] = $ligne['choix'] = $ligne['selection'] = 'off';
    $ligne['titre'] = $langue === 'fr' ? 'Choix' : 'Selection';
    $lot = ['page' => $page, 'version' => $donnees['version'], 'revision' => $donnees['revision'],
      'champs' => [], 'ajouts' => [], 'retraits' => [], 'rubriques' => ['reseau' => [$ligne], 'effectif' => [$effectif]]];
    $avant = $tete;
    foreach (['origine' => NULL, 'ordre' => 'complet', 'liens' => 'avec', 'titre' => '', 'total' => '',
      'nombre' => '1', 'url' => 'https://example.org/', 'intro' => str_repeat('é', 221)] as $cle => $valeur) {
      $invalide = $lot;
      $invalide['rubriques']['effectif'][0][$cle] = $valeur;
      $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, 'Effectif incorrect accepté.');
    }
    foreach (['origine' => NULL, 'ordre' => 'autre', 'interaction' => 'faux', 'contacts' => 'libres', 'titre' => '',
      'contact' => str_repeat('a', 97), 'ajout' => 'non'] as $cle => $valeur) {
      $invalide = $lot;
      $invalide['rubriques']['reseau'][0][$cle] = $valeur;
      $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, 'Réglage du réseau incorrect accepté.');
    }
    $invalide = $lot;
    unset($invalide['rubriques']['reseau'][0]['auteurs']);
    $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $tete === $avant, 'Réglage incomplet accepté.');
    $lire($unite->publier($requete($lot)));
    $verifier($lireCarte()['rubriques']['effectif']['lignes'][0] === $effectif, 'Réglage des effectifs perdu.');
    $verifier($lireCarte()['rubriques']['reseau']['lignes'][0] === $ligne
      && json_decode($versions[$tete]["content/reseau-$langue.json"], TRUE)['reseau']['inconnu'] === 35, 'Réglage des collaborations perdu.');
    $verifier($unite->publier($requete($lot))->getStatusCode() === 409, 'Conflit de réseau ignoré.');
  }
  foreach (['index.html' => 'Repère', 'en.html' => 'Landmark'] as $page => $titre) {
    $donnees = $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
    $fin = array_search('Fin de page', array_column($donnees['ajouts'], 'titre'), TRUE);
    $verifier($fin !== FALSE, 'Emplacement de fin de page absent.');
    $position = array_keys($donnees['ajouts'])[$fin];
    $langue = $page === 'index.html' ? 'fr' : 'en';
    $ligne = $donnees['rubriques']['accueil']['lignes'][0];
    $ligne['principal'] = 'essai';
    $ligne['carte2'] = 'off';
    $ligne['cible_reseau'] = 'rubrique';
    $ligne['etoile1'] = '2';
    $ligne['etoile2'] = '1';
    $ligne['sujet1'] = $titre;
    $ligne['sujet5'] = $titre . ' 5';
    $ligne['chiffre1'] = 'off';
    $ligne['chiffre3'] = 'teams';
    $ligne['chiffres_note'] = $titre;
    $ligne['chiffres_precision'] = 'off';
    $ligne['etoile3'] = 'off';
    $ligne['mouvement'] = 'off';
    $ligne['question'] = $titre . ' ?';
    $questions = $donnees['rubriques']['questions']['lignes'];
    $questions[0]['q1'] = $titre . ' 1 ?';
    $lot = ['page' => $page, 'version' => $donnees['version'], 'champs' => [], 'retraits' => [],
      'revision' => $donnees['revision'], 'revisionAccueil' => $donnees['revisionAccueil'],
      'rubriques' => ['accueil' => [$ligne], 'questions' => $questions], 'ajouts' => [['position' => $position, 'titre' => $titre]]];
    $avant = $tete;
    foreach (['chiffre1' => 'people', 'chiffre2' => 'nombre', 'chiffres_precision' => 'autre',
      'chiffres_titre' => str_repeat('a', 97), 'etoile1' => '6', 'etoile2' => '2', 'sujet1' => str_repeat('é', 15), 'ciel' => 'non',
      'cible_reseau' => 'externe', 'principal' => 'non-publie', 'carte1' => 'essai', 'destination' => 'https://example.org/', 'code' => 'inconnu'] as $cle => $valeur) {
      $invalide = $lot;
      $invalide['rubriques']['accueil'][0][$cle] = $valeur;
      $verifier($unite->publier($requete($invalide))->getStatusCode() === 422 && $avant === $tete, 'Rubrique invalide acceptée.');
    }
    $envoi = $requete($lot);
    $lire($unite->publier($envoi));
    $verifier($unite->publier($envoi)->getStatusCode() === 409, 'Source concurrente écrasée.');
    $relue = $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
    $verifier($relue['rubriques']['accueil']['lignes'][0] === $ligne
      && $relue['rubriques']['questions']['lignes'][0]['q1'] === $titre . ' 1 ?'
      && $relue['rubriques']['questions']['lignes'][0]['q5'] === $questions[0]['q5']
      && json_decode($versions[$tete]["content/accueil-$langue.json"], TRUE)['inconnu'] === 31, 'Réglage perdu.');
    $lot['revisionAccueil'] = $relue['revisionAccueil'];
    $lot['rubriques'] = ['accueil' => [['carte3' => 'off'] + $ligne]];
    $lot['ajouts'] = [];
    $verifier(str_contains($relue['html'], $titre), 'Section absente à la réouverture.');
  }
  $changer->switchBack();
  $changer->switchTo($comptes['chef']);
  $pixel = imagecreatetruecolor(5, 5);
  ob_start();
  imagejpeg($pixel);
  $photo = base64_encode(ob_get_clean());
  $modif = $modifier($initial, ['presentation' => 'Biographie', 'photo' => 'nouvelle:portrait',
    'parcours_fiche' => [['cible' => 'question', 'texte_fr' => 'Question de test ?', 'fr' => 'Sujet'],
      ['cible' => 'ressources', 'texte_fr' => '[Essai](https://example.org)', 'texte_en' => 'Test', 'visible_en' => 'off']]]);
  $modif += $actualite($initial, ['legende' => 'Essai autorisé', 'date_en_ligne' => '2023-12-01',
    'reseau' => 'off', 'libelle_reseau' => 'Explorer', 'libelle_reseau_en' => 'Explore',
    'limites' => 'Limite de test', 'limites_en' => 'Test limitation', 'type_travail' => 'revue', 'relations' => 'auteurs',
    'nature_image' => 'contexte', 'nature_accueil' => 'donnees', 'credit_image' => 'Crédit', 'alt_accueil' => 'Vue de test', 'alt_accueil_en' => 'Test view', 'image_accueil' => 'nouvelle:portrait']);
  $media = ['image' => 'nouvelle:portrait', 'alt' => 'Essai', 'alt_en' => 'Test', 'legende' => 'Exemple',
    'legende_en' => 'Example', 'credit' => 'Atelier', 'source' => 'https://example.org', 'licence' => 'CC0'];
  $modif += $pageEquipe($initial, ['ressources_ouvertes' => [$outil, $article], 'mots_cles' => ['Essai de recherche'], 'focus_question' => 'essai', 'liens_question' => 'oui',
    'parcours_question' => [['cible' => 'contact', 'fr' => 'Contacter', 'en' => 'Get in touch'], ['cible' => 'axes']],
    'visuel_question' => $media + ['type' => 'donnees'], 'scene_equipe' => $media + ['type' => 'equipe']]);
  $modif['images'] = ['nouvelle:portrait' => $photo];
  $lire($equipe->publier($requete($modif), 1));
  $apres = $lire($equipe->donnees(1));
  $page = $apres['equipe']['fiche'];
  $verifier(!empty($page['ressources_ouvertes'][0]['id']) && $page['ressources_ouvertes'][0]['titre_en'] === 'Test'
    && $page['ressources_ouvertes'][1]['inconnu'] === 17 && $apres['science']['titre_en'] === 'Open test', 'Ressource ou réglage collectif perdu.');
  $verifier($page['mots_cles'] === ['Essai de recherche'], 'Mot-clé de l’équipe perdu.');
  $verifier($page['parcours_question'][0]['en'] === 'Get in touch' && $page['visuel_question']['archive'] === 'intacte' && $page['focus_question'] === 'essai'
    && $page['scene_equipe']['type'] === 'equipe' && $page['visuel_question']['image'] !== $page['scene_equipe']['image']
    && isset($versions[$tete][$page['visuel_question']['image']], $versions[$tete][$page['scene_equipe']['image']]), 'Images ou champ ancien perdus.');
  $focus = $apres['actualites'][0]['fiche'];
  $verifier($focus['reseau'] === 'off' && $focus['libelle_reseau'] === 'Explorer' && $focus['libelle_reseau_en'] === 'Explore', 'Lien du résultat perdu.');
  $verifier($focus['relations'] === 'auteurs' && $focus['limites'] === 'Limite de test' && $focus['limites_en'] === 'Test limitation'
    && $focus['date_en_ligne'] === '2023-12-01' && $focus['legende'] === 'Essai autorisé' && $focus['resume_en'] === 'Example.' && $focus['inconnu'] === 42
    && $focus['image_accueil'] !== $focus['image'] && isset($versions[$tete][$focus['image_accueil']]), 'Image ou texte de résultat perdu.');
  $f = $apres['membres'][0]['fiche'];
  $verifier($f['presentation'] === 'Biographie' && $f['presentation_en'] === 'Original' && $f['champ_inconnu'] === 42
    && $f['parcours_fiche'][0]['ancien'] === 12 && $f['parcours_fiche'][0]['texte_en'] === 'Question?'
    && $f['parcours_fiche'][1]['visible_en'] === 'off'
    && getimagesizefromstring($versions[$tete][$f['photo']])[0] === getimagesizefromstring(base64_decode($photo))[0], 'Fiche ou portrait altéré.');
  $changer->switchBack();
  $changer->switchTo($comptes['direction']);
  $avant = $tete;
  $verifier($unite->publier($requete($lot))->getStatusCode() === 409 && $tete === $avant, 'Référence modifiée sans relecture.');
  $verifier($equipe->publier($demande, 1)->getStatusCode() === 409 && $tete === $avant, 'Conflit de fiche ignoré.');
  $retrait = $modifier($apres, ['photo' => '', 'parcours_fiche' => [
    ['cible' => 'ressources', 'visible_en' => 'oui'], ['cible' => 'question', 'visible_fr' => 'off']]]) + $actualite($apres, ['image_accueil' => '', 'statut' => 'brouillon']);
  $retrait += $pageEquipe($apres, ['ressources_ouvertes' => [['affichage' => 'off'] + $article], 'affichage_question' => 'off', 'focus_question' => 'off',
    'scene_equipe' => ['image' => '', 'affichage' => 'off'], 'visuel_question' => ['affichage' => 'off']]);
  $lire($equipe->publier($requete($retrait), 1));
  $retire = $lire($equipe->donnees(1))['actualites'][0]['fiche'];
  $verifier($retire['statut'] === 'brouillon' && empty($retire['image_accueil']) && $retire['image'] === $focus['image'], 'Retrait incomplet.');
  $masquee = $lire($equipe->donnees(1));
  $verifier(count($masquee['equipe']['fiche']['ressources_ouvertes']) === 1
    && $masquee['equipe']['fiche']['ressources_ouvertes'][0]['affichage'] === 'off'
    && $masquee['equipe']['fiche']['ressources_ouvertes'][0]['inconnu'] === 17, 'Masquage ou retrait de ressource ignoré.');
  $verifier($masquee['equipe']['fiche']['scene_equipe']['image'] === ''
    && $masquee['equipe']['fiche']['visuel_question']['image'] === $page['visuel_question']['image'], 'Retrait ou masquage incorrect.');
  $lire($equipe->publier($requete($pageEquipe($masquee, ['visuel_question' => ['affichage' => 'oui']])), 1));
  $verifier($lire($equipe->donnees(1))['equipe']['fiche']['visuel_question']['credit'] === 'Atelier', 'Crédit perdu.');
  $final = $lire($equipe->donnees(1))['membres'][0]['fiche'];
  $verifier($final['parcours_fiche'][0]['texte_en'] === 'Test' && $final['parcours_fiche'][1]['texte_fr'] === 'Question de test ?'
    && $final['parcours_fiche'][1]['ancien'] === 12 && $final['parcours_fiche'][1]['visible_fr'] === 'off', 'Ordre ou contenu perdu.');
  $verifier($final['photo'] === '' && $final['presentation'] === 'Biographie'
    && str_contains($versions[$tete]['index.html'], 'Repère') && str_contains($versions[$tete]['en.html'], 'Landmark'), 'Retrait ou conservation des autres contributions incorrect.');
  $changer->switchBack();
  echo "Édition simulée et contrôles des quatre rôles réussis.\n";
}
finally {
  $transaction->rollBack();
}
