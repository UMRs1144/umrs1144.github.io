<?php

/**
 * @file
 * Vérifie les illustrations dans une installation Drupal sans publier d’image.
 */

use Drupal\umrs1144\Controller\Equipe;
use Drupal\umrs1144\PagePublique;

$verifier = static function (bool $ok, string $raison): void {
  if (!$ok) {
    throw new RuntimeException($raison);
  }
};
$refuser = static function (callable $action): void {
  try {
    $action();
  }
  catch (InvalidArgumentException $e) {
    return;
  }
  throw new RuntimeException('Illustration invalide acceptée.');
};

$pixel = imagecreatetruecolor(5, 3);
ob_start();
imagepng($pixel);
$png = 'data:image/png;base64,' . base64_encode(ob_get_clean());
$figure = ['apres' => 1, 'image' => $png, 'alt' => 'Cellules & vaisseaux', 'legende' => 'Crédit "UMR"'];
$chemin = static fn($image) => 'assets/img/equipes/test.jpg';
$entree = Equipe::illustrations([$figure], $chemin)[0];
$verifier($entree['image'] === $chemin('') && $entree['apres'] === 1, 'Image de l’équipe non résolue.');
foreach ([['alt' => ' '], ['alt' => '<b>texte</b>'], ['apres' => -1], ['apres' => '1'], ['image' => ''], ['legende' => '<script>']] as $invalide) {
  $refuser(fn() => Equipe::illustrations([$invalide + $figure], $chemin));
}
$refuser(fn() => Equipe::illustrations(array_fill(0, 13, $figure), $chemin));

$debut = '<main><section><h2>Section</h2><p>Un <a href="index.html">lien</a>.</p>';
$fin = '<p>Suite</p><form><div><p>Formulaire</p></div></form></section></main>';
$protege = '<!-- unite:direction:debut --><p>Ancienne</p><!-- unite:direction:fin -->';
$source = $debut . $protege . $fin;
$page = new PagePublique($source);
$modele = $page->decrire(str_replace('Ancienne', 'Actuelle', $source));
$images = [];
$verifier(str_contains($modele['html'], 'Actuelle') && $page->appliquer([], [], [], $images) === $source, 'Les blocs protégés doivent changer uniquement dans l’aperçu.');
$positions = array_keys(array_filter($modele['ajouts'], fn($a) => $a['type'] === 'illustration'));
$verifier(count($positions) === 2, 'Les formulaires et blocs générés ne doivent pas recevoir de figure.');
$ajout = ['position' => $positions[0]] + $figure;
$refuser(fn() => $page->appliquer([], [['position' => 'illustration9999'] + $ajout], [], $images));
$refuser(fn() => $page->appliquer([], [['image' => 'https://example.org/a.jpg'] + $ajout], [], $images));
$refuser(fn() => $page->appliquer([], [['image' => 'data:image/png;base64,ZWNoZWM='] + $ajout], [], $images));

$html = $page->appliquer([], [$ajout], [], $images);
$verifier(count($images) === 1 && str_starts_with($html, $debut . "\n" . '<figure class="text-figure">')
  && str_ends_with($html, $protege . $fin) && str_contains($html, 'width="5" height="3" alt="Cellules &amp; vaisseaux"')
  && str_contains($html, 'Crédit &quot;UMR&quot;'), 'Emplacement, dimensions ou échappement incorrects.');
$pageImage = new PagePublique($html);
$champs = $pageImage->decrire()['champs'];
$legende = array_key_first(array_filter($champs, fn($c) => !empty($c['legende'])));
$alt = array_key_first(array_filter($champs, fn($c) => !empty($c['obligatoire'])));
$photo = array_key_first(array_filter($champs, fn($c) => $c['type'] === 'image'));
$refuser(fn() => $pageImage->appliquer([$alt => ''], [], [], $images));
$vide = $pageImage->appliquer([$photo => $png, $legende => '', $alt => 'Vaisseaux'], [], [], $images);
$verifier(str_contains($vide, 'alt="Vaisseaux"><figcaption></figcaption>'), 'Remplacement incorrect.');
$maj = (new PagePublique($vide))->appliquer([$legende => 'Nouvelle légende'], [], [], $images);
$verifier(str_contains($maj, '<figcaption>Nouvelle légende</figcaption>'), 'Légende vide non modifiable.');
preg_match('/<!--unite:(retrait\d+)--><figure/', $pageImage->decrire()['html'], $retrait);
$sans = $pageImage->appliquer([], [$ajout], [$retrait[1]], $images);
$verifier(substr_count($sans, '<figure') === 1 && str_contains($sans, $protege), 'Retrait de la mauvaise figure.');

$finPage = array_search('Fin de page', array_map(fn($p) => $p['titre'], $modele['ajouts']), TRUE);
$section = ['position' => $finPage, 'titre' => 'Découvrir', 'texte' => "Avant\n\nAprès", 'illustrations' => [$figure, $figure]];
$html = $page->appliquer([], [$section], [], $images);
$verifier(str_contains($html, '<p>Avant</p><figure') && str_contains($html, '</figure><figure') && str_contains($html, '</figure><p>Après</p>'), 'Ordre des illustrations incorrect.');

$racine = getenv('GITHUB_WORKSPACE') ?: dirname(__DIR__, 3);
$pied = new PagePublique(file_get_contents($racine . '/partials/footer.html'), TRUE);
$logos = array_filter($pied->decrire()['ajouts'], fn($a) => $a['type'] === 'partenaire');
$verifier(count($logos) === 3, 'Rubriques des partenaires non reconnues.');
$logo = ['position' => array_key_last($logos), 'titre' => 'Logo', 'url' => 'https://example.org/', 'image' => $png];
$verifier(str_contains($pied->appliquer([], [$logo], [], $images), '<li><a href="https://example.org/"><img'), 'Logo hors liste.');
