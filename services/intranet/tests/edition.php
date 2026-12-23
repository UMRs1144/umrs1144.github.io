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
  'index.html' => '<main><section><h2>Accueil</h2></section></main>',
  'en.html' => '<main><section><h2>Home</h2></section></main>',
  'content/questions-equipes.json' => Equipe::json(array_fill(1, 5, 'Question ?')),
  'content/questions-equipes-en.json' => Equipe::json(array_fill(1, 5, 'Question?')),
  'content/adresses.json' => Equipe::json(['adresses' => ['test@example.org']]),
  'content/equipes/equipe-1.json' => Equipe::json(['num' => 1, 'titre' => 'Équipe A', 'illustration' => 'a.jpg']),
  $fiche => Equipe::json(['equipe' => '1', 'nom' => 'Essai', 'prenom' => 'Lou', 'email' => 'test@example.org',
    'presentation_en' => 'Original', 'champ_inconnu' => 42]),
  'content/membres/autre.json' => Equipe::json(['equipe' => '2', 'nom' => 'Autre']),
];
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
  $autre = $modifier($initial, ['presentation' => 'Interdit']);
  $autre['membres'][0]['id'] = 'autre';
  $verifier($equipe->publier($requete($autre), 1)->getStatusCode() === 422, 'Autre équipe acceptée.');
  $changer->switchBack();
  $changer->switchTo($comptes['delegue']);
  $demande = $requete($modifier($initial, ['presentation' => 'Interdit']));
  $verifier($equipe->publier($demande, 1)->getStatusCode() === 403, 'Délégation étendue aux fiches.');
  $db->delete('umrs1144_delegue')->condition('uid', $comptes['delegue']->id())->execute();
  $verifier(!Equipe::accesEquipe($comptes['delegue'], 1)->isAllowed() && count($versions) === 1 && !$objets, 'Écriture ou accès après refus.');
  $changer->switchBack();

  // Une modification de l’accueil ne doit pas invalider une fiche indépendante.
  $changer->switchTo($comptes['direction']);
  $unite = new Unite();
  foreach (['index.html' => 'Repère', 'en.html' => 'Landmark'] as $page => $titre) {
    $donnees = $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
    $fin = array_search('Fin de page', array_column($donnees['ajouts'], 'titre'), TRUE);
    $verifier($fin !== FALSE, 'Emplacement de fin de page absent.');
    $position = array_keys($donnees['ajouts'])[$fin];
    $envoi = $requete(['page' => $page, 'version' => $donnees['version'], 'champs' => [], 'retraits' => [],
      'rubriques' => [], 'ajouts' => [['position' => $position, 'titre' => $titre]]]);
    $lire($unite->publier($envoi));
    $verifier($unite->publier($envoi)->getStatusCode() === 409, 'Source concurrente écrasée.');
    $relue = $lire($unite->donnees(Request::create('/', 'GET', ['page' => $page])));
    $verifier(str_contains($relue['html'], $titre), 'Section absente à la réouverture.');
  }
  $changer->switchBack();
  $changer->switchTo($comptes['chef']);
  $pixel = imagecreatetruecolor(5, 5);
  ob_start();
  imagejpeg($pixel);
  $photo = base64_encode(ob_get_clean());
  $modif = $modifier($initial, ['presentation' => 'Biographie', 'photo' => 'nouvelle:portrait']);
  $modif['images'] = ['nouvelle:portrait' => $photo];
  $lire($equipe->publier($requete($modif), 1));
  $apres = $lire($equipe->donnees(1));
  $f = $apres['membres'][0]['fiche'];
  $verifier($f['presentation'] === 'Biographie' && $f['presentation_en'] === 'Original' && $f['champ_inconnu'] === 42
    && base64_encode($versions[$tete][$f['photo']]) === $photo, 'Fiche ou portrait altéré.');
  $changer->switchBack();
  $changer->switchTo($comptes['direction']);
  $avant = $tete;
  $verifier($equipe->publier($demande, 1)->getStatusCode() === 409 && $tete === $avant, 'Conflit de fiche ignoré.');
  $lire($equipe->publier($requete($modifier($apres, ['photo' => ''])), 1));
  $final = $lire($equipe->donnees(1))['membres'][0]['fiche'];
  $verifier($final['photo'] === '' && $final['presentation'] === 'Biographie'
    && str_contains($versions[$tete]['index.html'], 'Repère') && str_contains($versions[$tete]['en.html'], 'Landmark'), 'Retrait ou conservation des autres contributions incorrect.');
  $changer->switchBack();
  echo "Édition simulée et contrôles des quatre rôles réussis.\n";
}
finally {
  $transaction->rollBack();
}
