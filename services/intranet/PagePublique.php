<?php

namespace Drupal\umrs1144;

use Drupal\umrs1144\Controller\Equipe;

/**
 * Édition des pages sources. Les indices viennent toujours de la source relue
 * sur main. Ne jamais accepter de HTML, de chemin ou de sélecteur du navigateur.
 */
final class PagePublique {

  private array $morceaux;
  private array $champs = [];
  private array $ajouts = [];
  private array $retraits = [];
  private array $marques = [];
  private array $variantes = [];
  private array $ancres = [];
  private array $sommaire = [];

  public function __construct(string $source, bool $partiel = FALSE) {
    // Conserver les octets d'origine (SVG, entités, scripts, commentaires du
    // générateur, etc.). Seul le texte entre balises et quelques attributs
    // entre guillemets sont des points d'édition.
    $motif = <<<'REGEX'
~(<!-- ([a-z0-9:-]+):debut[^>]*-->.*?<!-- \2:fin -->|<!--.*?-->|<(script|style|svg|textarea|iframe)\b[^>]*>.*?</\3\s*>|<(?:[^<>"']++|"[^"]*"|'[^']*')++>)~is
REGEX;
    preg_match_all($motif, $source, $balises, PREG_OFFSET_CAPTURE);
    if (preg_last_error() !== PREG_NO_ERROR) {
      throw new \RuntimeException('Impossible de lire la structure de cette page.');
    }
    $position = 0;
    $this->morceaux = [];
    foreach ($balises[0] as [$balise, $debut]) {
      $this->morceaux[] = substr($source, $position, $debut - $position);
      $this->morceaux[] = $balise;
      $position = $debut + strlen($balise);
    }
    $this->morceaux[] = substr($source, $position);
    $this->analyser($partiel);
  }

  private function champ(int $index, string $groupe, string $type, string $libelle, string $valeur): void {
    $id = $type . $index;
    $this->champs[$id] = [
      'groupe' => $groupe, 'type' => $type, 'libelle' => $libelle,
      'valeur' => html_entity_decode($valeur, ENT_QUOTES | ENT_HTML5, 'UTF-8'),
    ];
    $this->marques[$index][] = $id;
  }

  private function emplacement(int $index, string $type, string $titre): void {
    $id = $type . $index;
    $this->ajouts[$id] = ['type' => $type, 'titre' => $titre];
    $this->marques[$index][] = $id;
  }

  /** Titre complet, y compris les mots en italique et les sauts de ligne. */
  private function titre(int $debut, bool $section): string {
    $titre = '';
    $lecture = !$section;
    for ($i = $debut + 1; $i < min($debut + 160, count($this->morceaux)); $i++) {
      $fragment = $this->morceaux[$i];
      if (preg_match('~^</?(?:section|article)\b|^</(?:h[1-3]|summary)>~i', $fragment)) {
        break;
      }
      if (preg_match('~^<h[1-3]\b~i', $fragment)) {
        $lecture = TRUE;
      }
      if ($lecture && $i % 2 === 0) {
        $titre .= ' ' . trim($fragment);
      }
    }
    $titre = html_entity_decode(trim(preg_replace('/\s+/', ' ', $titre)), ENT_QUOTES | ENT_HTML5);
    return mb_strimwidth($titre, 0, 76, '…');
  }

  private function analyser(bool $partiel): void {
    $actif = $partiel;
    $groupe = 'Présentation';
    $pile = [];
    $protege = -1;
    $sources = [];
    foreach ($this->morceaux as $i => $texte) {
      if ($i % 2 === 0) {
        $valeur = trim($texte);
        if ($actif && (end($pile)['nom'] ?? '') === 'figcaption'
            && in_array('text-figure', $pile[count($pile) - 2]['classe'] ?? [], TRUE)) {
          $this->champ($i, $groupe, 'texte', 'Légende et crédit', $valeur);
          $this->champs['texte' . $i]['legende'] = TRUE;
          continue;
        }
        if (!$actif || $valeur === '' || $valeur === '{accord}' || !preg_match('/[\p{L}\p{N}]/u', $valeur)) {
          continue;
        }
        $parent = end($pile)['nom'] ?? '';
        $libelle = match ($parent) {
          'h1', 'h2', 'h3', 'h4', 'h5', 'summary' => 'Titre',
          'a' => 'Libellé du lien', 'li' => 'Élément de liste',
          'strong', 'b' => 'Texte en gras', 'em', 'i' => 'Texte en italique',
          default => 'Texte',
        };
        $this->champ($i, $groupe, 'texte', $libelle, $valeur);
        continue;
      }
      if (!preg_match('~^<(/?)([a-z0-9-]+)\b~i', $texte, $m) || in_array($m[2], ['script', 'style', 'svg', 'iframe', 'template', 'textarea'], TRUE)) {
        if (!str_starts_with($texte, '<svg')) {
          $protege = $i;
        }
        continue;
      }
      $nom = strtolower($m[2]);
      if ($nom === 'main') {
        $actif = !$m[1];
        if (!$actif) {
          $this->emplacement($i, 'section', 'Fin de page');
        }
        continue;
      }
      if (!$actif) {
        continue;
      }
      if ($m[1]) {
        if (!$pile || end($pile)['nom'] !== $nom) {
          continue;
        }
        $element = array_pop($pile);
        $debut = $element['index'];
        $classe = $element['classe'];
        // Une figure est insérée après la balise fermante, jamais dans un lien,
        // un formulaire, un texte généré ni le paragraphe lui-même.
        if (!$partiel && $nom === 'p' && $debut > $protege
            && !array_intersect($classe, ['eyebrow', 'meta', 'visually-hidden', 'leads'])
            && !array_intersect(array_column($pile, 'nom'), ['a', 'form', 'button', 'dialog', 'nav', 'figure', 'template'])
            && in_array(end($pile)['nom'] ?? '', ['section', 'div', 'article', 'li', 'aside'], TRUE)) {
          $extrait = trim(strip_tags(implode('', array_slice($this->morceaux, $debut + 1, $i - $debut - 1))));
          if ($extrait !== '') {
            $this->emplacement($i + 1, 'illustration', $element['titre'] . ' · ' . mb_strimwidth(html_entity_decode($extrait), 0, 60, '…'));
            $this->ajouts['illustration' . ($i + 1)]['paragraphe'] = 'retrait' . $debut;
          }
        }
        if ($nom === 'section' && !$partiel && !$pile) {
          $this->emplacement($i + 1, 'section', 'Après « ' . $element['titre'] . ' »');
        }
        if (in_array('ed-list', $classe, TRUE)) {
          $this->emplacement($i, 'ecole', 'Écoles doctorales');
        }
        elseif ($nom === 'ul' && in_array('partner-list', end($pile)['classe'] ?? [], TRUE)) {
          $this->emplacement($i, 'partenaire', $element['titre']);
        }
        elseif (in_array('inst-logos', $classe, TRUE)) {
          $this->emplacement($i, 'logo', 'Tutelle ou partenaire');
        }
        elseif (in_array($nom, ['ul', 'ol'], TRUE) && !str_contains($this->morceaux[$debut], 'data-')) {
          $this->emplacement($i, 'lien', $element['titre']);
        }
        if ($nom === 'picture') {
          $sources = [];
        }
        // Un retrait ne doit jamais emporter un bloc généré ni un formulaire.
        $logo = $nom === 'a' && array_intersect(end($pile)['classe'] ?? [], ['partners-inner', 'inst-logos']);
        if (($logo || in_array('text-figure', $classe, TRUE) || in_array($nom, ['li', 'section', 'article', 'p'], TRUE)) && $debut > $protege) {
          $id = 'retrait' . $debut;
          $this->retraits[$id] = $i;
          $this->marques[$debut][] = $id;
        }
        continue;
      }

      preg_match('/\bclass="([^"]*)"/', $texte, $classes);
      $classe = explode(' ', $classes[1] ?? '');
      if (in_array($nom, ['input', 'form', 'button', 'select', 'video', 'audio'], TRUE)) {
        $protege = $i;
      }
      if ($nom === 'section' || $nom === 'article') {
        $groupe = $this->titre($i, TRUE) ?: 'Autres contenus';
        if (preg_match('/\sid="([a-z0-9-]+)"/i', $texte, $ancre)) {
          $this->ancres['retrait' . $i] = $ancre[1];
        }
      }
      if (in_array($nom, ['h1', 'h2', 'h3', 'summary'], TRUE)) {
        $groupe = $this->titre($i, FALSE) ?: $groupe;
      }
      if ($nom === 'a' && (end($pile)['nom'] ?? '') === 'li'
          && preg_match('/\shref="#([a-z0-9-]+)"/i', $texte, $ancre)) {
        $this->sommaire[$ancre[1]][] = 'retrait' . end($pile)['index'];
      }
      if ($nom === 'source' && (end($pile)['nom'] ?? '') === 'picture') {
        $sources[] = $i;
      }
      if ($nom === 'a' && preg_match('/\shref="([^"]*)"/', $texte, $adresse)) {
        $this->champ($i, $groupe, 'url', 'Destination du lien', $adresse[1]);
      }
      if ($nom === 'img' && preg_match('/\ssrc="([^"]*)"/', $texte, $src)) {
        $this->champ($i, $groupe, 'image', 'Image', $src[1]);
        $this->variantes[$i] = $sources;
        if (preg_match('/\salt="([^"]*)"/', $texte, $alt)) {
          $this->champ($i, $groupe, 'alt', 'Description de l’image', $alt[1]);
          if (in_array('text-figure', end($pile)['classe'] ?? [], TRUE)) {
            $this->champs['alt' . $i]['obligatoire'] = TRUE;
          }
        }
      }
      if (!in_array($nom, ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'], TRUE) && !str_ends_with($texte, '/>')) {
        $pile[] = ['nom' => $nom, 'index' => $i, 'classe' => $classe, 'titre' => $groupe];
      }
    }
  }

  /** Les commentaires de repérage appartiennent uniquement à l'aperçu isolé. */
  public function decrire(string $publique = ''): array {
    $apercu = $this->morceaux;
    // Le dépôt contient des instantanés plus anciens que le site. Actualiser
    // uniquement les blocs protégés de l’aperçu, jamais la source à écrire.
    if ($publique !== '') {
      foreach ($apercu as $i => $bloc) {
        if ($i % 2 && preg_match('~^<!-- ([a-z0-9:-]+):debut[^>]*-->~i', $bloc, $m)) {
          $nom = $m[1];
          $debut = strpos($publique, "<!-- $nom:debut");
          $fin = "<!-- $nom:fin -->";
          $position = $debut === FALSE ? FALSE : strpos($publique, $fin, $debut);
          if ($position !== FALSE) {
            $apercu[$i] = substr($publique, $debut, $position + strlen($fin) - $debut);
          }
        }
      }
    }
    foreach ($this->marques as $i => $ids) {
      $apercu[$i] = '<!--unite:' . implode(',', $ids) . '-->' . $apercu[$i];
    }
    return ['html' => implode('', $apercu), 'champs' => $this->champs, 'ajouts' => $this->ajouts];
  }

  public static function lien(mixed $valeur): string {
    $url = Equipe::texte($valeur, 1500, 'Adresse du lien', TRUE);
    if ($url !== '' && !preg_match('~[\s\\\\<>"\']~u', $url)
        && ((str_starts_with($url, 'https://') && filter_var($url, FILTER_VALIDATE_URL) && parse_url($url, PHP_URL_USER) === NULL)
          || preg_match('~^(?!//)[a-zA-Z0-9_./#?%-][^:]*$~D', $url)
          || (str_starts_with($url, 'mailto:') && filter_var(substr($url, 7), FILTER_VALIDATE_EMAIL)))) {
      return $url;
    }
    throw new \InvalidArgumentException('Indiquez un lien HTTPS, une adresse relative au site ou un lien mailto valide.');
  }

  /** Décoder puis réencoder côté serveur pour ne publier que les pixels. */
  private static function image(mixed $valeur, array &$images): string {
    if (!is_string($valeur) || count($images) >= 12 || !preg_match('~^data:image/(?:jpeg|png|webp);base64,~', $valeur, $prefixe)) {
      throw new \InvalidArgumentException('Choisissez une image PNG, JPEG ou WebP.');
    }
    $octets = base64_decode(substr($valeur, strlen($prefixe[0])), TRUE);
    $taille = $octets ? @getimagesizefromstring($octets) : FALSE;
    if (!$taille || !in_array($taille[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], TRUE)
        || strlen($octets) > Equipe::IMAGE_MAX || max($taille[0], $taille[1]) > 4096) {
      throw new \InvalidArgumentException('Image illisible ou trop grande (4 Mo au maximum).');
    }
    $png = $taille[2] !== IMAGETYPE_JPEG;
    $contenu = Equipe::pixels($octets, $png);
    $chemin = 'assets/img/unite/' . hash('sha256', $contenu) . ($png ? '.png' : '.jpg');
    $images[$chemin] = $contenu;
    return $chemin;
  }

  private static function figure(array $item, array $images): string {
    $src = $item['image'];
    [$w, $h] = getimagesizefromstring($images[$src]);
    return '<figure class="text-figure"><img loading="lazy" src="' . $src . '" width="' . $w . '" height="' . $h
      . '" alt="' . htmlspecialchars($item['alt']) . '"><figcaption>' . htmlspecialchars($item['legende']) . '</figcaption></figure>';
  }

  private static function ajout(string $type, array $valeurs, array &$images): string {
    $resoudre = static function ($valeur) use (&$images) {
      return self::image($valeur, $images);
    };
    if ($type === 'illustration') {
      $item = Equipe::illustrations([['apres' => 0] + $valeurs], $resoudre)[0];
      return self::figure($item, $images);
    }
    $titre = htmlspecialchars(Equipe::texte($valeurs['titre'] ?? '', 240, 'Titre', TRUE));
    if ($titre === '') {
      throw new \InvalidArgumentException('Donnez un titre ou un nom à chaque ajout.');
    }
    $texte = htmlspecialchars(Equipe::texte($valeurs['texte'] ?? '', 12000, 'Texte'));
    $url = $type === 'section' && empty($valeurs['url']) ? '' : htmlspecialchars(self::lien($valeurs['url'] ?? ''));
    $illustration = '';
    $logo = in_array($type, ['logo', 'partenaire'], TRUE);
    if ($logo || ($type === 'section' && !empty($valeurs['image']))) {
      $src = self::image($valeurs['image'] ?? NULL, $images);
      $alt = htmlspecialchars(Equipe::texte($valeurs['alt'] ?? '', 300, 'Description', TRUE)) ?: $titre;
      $taille = $logo ? 'max-height:48px;max-width:160px;width:auto;height:auto' : 'max-width:100%;height:auto';
      $illustration = '<img src="' . $src . '" alt="' . $alt . '" style="' . $taille . '">';
    }
    if ($logo) {
      $lien = '<a href="' . $url . '">' . $illustration . '</a>';
      return $type === 'partenaire' ? '<li>' . $lien . '</li>' : $lien;
    }
    if ($type === 'ecole') {
      $numero = htmlspecialchars(Equipe::texte($valeurs['numero'] ?? '', 32, 'Numéro', TRUE));
      return '<li><a href="' . $url . '"><span class="ed-num">' . $numero . '</span>' . $titre . '<small class="link-note">' . $texte . '</small></a></li>';
    }
    if ($type === 'lien') {
      return '<li><a href="' . $url . '">' . $titre . '</a></li>';
    }
    $paragraphes = preg_split('/\n\s*\n/', $texte, -1, PREG_SPLIT_NO_EMPTY);
    $figures = [];
    foreach (Equipe::illustrations($valeurs['illustrations'] ?? [], $resoudre) as $item) {
      $figures[min($item['apres'], count($paragraphes))][] = self::figure($item, $images);
    }
    $corps = implode('', $figures[0] ?? []);
    foreach ($paragraphes as $index => $p) {
      $corps .= '<p>' . nl2br($p, FALSE) . '</p>' . implode('', $figures[$index + 1] ?? []);
    }
    if ($url !== '') {
      $libelle = htmlspecialchars(Equipe::texte($valeurs['libelle'] ?? '', 160, 'Libellé', TRUE)) ?: $titre;
      $corps .= '<p><a href="' . $url . '">' . $libelle . '</a></p>';
    }
    return '<section class="block"><div class="container"><h2>' . $titre . '</h2>' . $illustration . $corps . '</div></section>';
  }

  public function appliquer(array $changements, array $ajouts, array $retraits, array &$images): string {
    $sortie = $this->morceaux;
    foreach ($changements as $id => $valeur) {
      if (!isset($this->champs[$id])) {
        throw new \InvalidArgumentException('Champ inconnu. Rouvrez la page.');
      }
      $type = $this->champs[$id]['type'];
      $i = (int) substr($id, strlen($type));
      if ($type === 'texte') {
        if (!empty($this->champs[$id]['legende'])) {
          $sortie[$i] = htmlspecialchars(Equipe::texte($valeur, 400, 'Légende', TRUE));
          continue;
        }
        $texte = htmlspecialchars(Equipe::texte($valeur, 20000, 'Texte'));
        $sortie[$i] = preg_replace_callback('/\S(?:.*\S)?/s', fn() => $texte, $sortie[$i], 1);
        continue;
      }
      if ($type === 'image') {
        $src = self::image($valeur, $images);
        foreach ($this->variantes[$i] as $source) {
          $sortie[$source] = '';
        }
        [$w, $h] = getimagesizefromstring($images[$src]);
        $sortie[$i] = preg_replace('/\s(?:srcset|sizes|width|height)="[^"]*"/', '', $sortie[$i]);
        $sortie[$i] = str_replace('<img ', '<img width="' . $w . '" height="' . $h . '" ', $sortie[$i]);
        $sortie[$i] = preg_replace('/\ssrc="[^"]*"/', ' src="' . $src . '"', $sortie[$i], 1);
        continue;
      }
      $attribut = $type === 'url' ? 'href' : 'alt';
      $texte = $type === 'url' ? self::lien($valeur) : Equipe::texte($valeur, 500, 'Description', TRUE);
      if (!empty($this->champs[$id]['obligatoire']) && ($texte === '' || mb_strlen($texte) > 300)) {
        throw new \InvalidArgumentException('Décrivez chaque illustration en 300 caractères au maximum.');
      }
      $sortie[$i] = preg_replace_callback('/\s' . $attribut . '="[^"]*"/', fn() => ' ' . $attribut . '="' . htmlspecialchars($texte) . '"', $sortie[$i], 1);
    }
    if (count($ajouts) > 60) {
      throw new \InvalidArgumentException('Publiez au maximum 60 ajouts à la fois.');
    }
    foreach (array_reverse($ajouts) as $ajout) {
      $id = $ajout['position'] ?? '';
      if (!isset($this->ajouts[$id])) {
        throw new \InvalidArgumentException('Emplacement inconnu.');
      }
      $type = $this->ajouts[$id]['type'];
      $i = (int) substr($id, strlen($type));
      $sortie[$i] = "\n" . self::ajout($type, $ajout, $images) . "\n" . $sortie[$i];
    }
    foreach ($retraits as $id) {
      foreach ($this->sommaire[$this->ancres[$id] ?? ''] ?? [] as $lien) {
        if (isset($this->retraits[$lien])) {
          $retraits[] = $lien;
        }
      }
    }
    foreach ($retraits as $id) {
      if (!isset($this->retraits[$id])) {
        throw new \InvalidArgumentException('Cet élément doit être conservé.');
      }
      $debut = (int) substr($id, strlen('retrait'));
      for ($i = $debut; $i <= $this->retraits[$id]; $i++) {
        $sortie[$i] = '';
      }
    }
    $texte = implode('', $sortie);
    foreach (array_keys($images) as $chemin) {
      if (!str_contains($texte, $chemin)) {
        unset($images[$chemin]);
      }
    }
    return $texte;
  }

}
