<?php

namespace Drupal\umrs1144;

use Drupal\umrs1144\Controller\Equipe;

/** Sources structurées utilisées par build_site.py, à éditer en amont du rendu. */
final class Rubriques {

  private const PERSONNE = ['membre' => 'Fiche publique', 'nom' => 'Nom affiché', 'role' => 'Mission ou fonction', 'qualification' => 'Qualification'];

  public static function chemin(string $page): ?string {
    if (preg_match('/^equipe-[1-5]\.html$/D', $page)) {
      return 'content/equipes/' . basename($page, '.html') . '.json';
    }
    return match ($page) {
      'index.html' => 'content/questions-equipes.json',
      'unite.html' => 'content/organisation.json',
      'appels-offres.html' => 'content/appels-offres.json',
      'intranet.html' => 'content/intranet.json',
      default => NULL,
    };
  }

  private static function modele(string $page): array {
    return match ($page) {
      'index.html' => [
        'questions' => ['Questions des équipes', '', ['q1' => 'Équipe 1', 'q2' => 'Équipe 2', 'q3' => 'Équipe 3', 'q4' => 'Équipe 4', 'q5' => 'Équipe 5']],
      ],
      'unite.html' => [
        'missions' => ['Missions transversales', 'Ajouter une mission', self::PERSONNE],
        'direction' => ['Direction', 'Ajouter une personne', self::PERSONNE],
      ],
      'appels-offres.html' => [
        'appels' => ['Appels d’offres', 'Ajouter un appel', ['titre' => 'Titre', 'financeur' => 'Financeur', 'resume' => 'Résumé', 'etape' => 'Étape', 'echeance' => 'Échéance (heure de Paris)', 'url' => 'Lien HTTPS']],
      ],
      'intranet.html' => [
        'introduction' => ['Présentation de l’intranet', '', ['presentation' => 'Présentation']],
        'depot' => ['Accès à l’intranet', '', ['titre' => 'Titre', 'url' => 'Lien', 'texte' => 'Texte']],
        'liens' => ['Ressources', 'Ajouter une ressource', ['titre' => 'Titre', 'url' => 'Lien', 'description' => 'Description']],
      ],
      default => [
        'codirection' => ['Codirection', 'Ajouter une personne', ['nom' => 'Nom et fonction']],
        'publications_phares' => ['Publications phares', 'Ajouter une publication', ['titre' => 'Titre', 'lien' => 'Lien', 'auteurs' => 'Auteurs', 'revue' => 'Revue', 'annee' => 'Année', 'resume' => 'Résumé original', 'description' => 'Description']],
      ],
    };
  }

  private static function lignes(array $source, string $cle): array {
    return match ($cle) {
      'questions' => [array_combine(array_map(fn($n) => 'q' . $n, array_keys($source)), $source)],
      'appels' => $source,
      'introduction' => [$source],
      'depot' => [$source['depot']],
      'codirection' => array_map(fn($nom) => ['nom' => $nom], $source[$cle] ?? []),
      default => $source[$cle] ?? [],
    };
  }

  public static function decrire(string $page, array $source): array {
    $rubriques = [];
    foreach (self::modele($page) as $cle => [$titre, $bouton, $champs]) {
      $lignes = [];
      foreach (self::lignes($source, $cle) as $i => $ligne) {
        $lignes[] = ['origine' => $i] + array_intersect_key($ligne, $champs);
      }
      $rubriques[$cle] = compact('titre', 'bouton', 'champs', 'lignes');
    }
    return $rubriques;
  }

  public static function appliquer(string $page, array $source, array $changements, array $membres, array &$attendus): array {
    $modele = self::modele($page);
    foreach ($changements as $cle => $liste) {
      if (!isset($modele[$cle]) || !is_array($liste) || !array_is_list($liste) || count($liste) > 500) {
        throw new \InvalidArgumentException('Rubrique inconnue ou liste incorrecte.');
      }
      [$titre, $bouton, $champs] = $modele[$cle];
      if (!$bouton && count($liste) !== 1) {
        throw new \InvalidArgumentException("La rubrique « $titre » est obligatoire.");
      }
      $originaux = self::lignes($source, $cle);
      $resultat = [];
      foreach ($liste as $saisie) {
        $index = $saisie['origine'] ?? NULL;
        if (!is_array($saisie) || ($index !== NULL && (!is_int($index) || !isset($originaux[$index])))) {
          throw new \InvalidArgumentException("Élément inconnu dans « $titre ».");
        }
        // Garder les champs hors formulaire (figures, crédits, icônes, etc.).
        $ligne = $originaux[$index] ?? [];
        unset($originaux[$index]);
        foreach ($champs as $champ => $label) {
          $valeur = $saisie[$champ] ?? '';
          if (($ligne[$champ] ?? '') === $valeur && $index !== NULL) {
            continue;
          }
          $long = in_array($champ, ['presentation', 'texte', 'resume', 'description'], TRUE);
          $valeur = Equipe::texte($valeur, $long ? 15000 : 1000, $label, !$long);
          if ($valeur === '' && $cle !== 'publications_phares') {
            throw new \InvalidArgumentException("$titre — Renseignez le champ « $label ».");
          }
          if ($champ === 'url' || $champ === 'lien') {
            $valeur = PagePublique::lien($valeur);
            if ($cle === 'appels' && !str_starts_with($valeur, 'https://')) {
              throw new \InvalidArgumentException('Utilisez une adresse HTTPS pour l’appel.');
            }
          }
          if ($champ === 'echeance') {
            $date = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $valeur, new \DateTimeZone('Europe/Paris'));
            if (!$date || $date->format('Y-m-d\TH:i') !== $valeur) {
              throw new \InvalidArgumentException('Vérifiez la date et l’heure de clôture.');
            }
            $valeur = $date->format(DATE_ATOM);
          }
          $ligne[$champ] = $valeur;
        }
        if (isset($champs['membre'])) {
          $nom = ($ligne['membre'] ?? '') . '.json';
          if (!isset($membres[$nom])) {
            throw new \InvalidArgumentException('Sélectionnez une fiche existante de l’annuaire public.');
          }
          $attendus['content/membres/' . $nom] = $membres[$nom];
        }
        if ($cle === 'appels' && $index === NULL) {
          $ligne['id'] = 'appel-' . bin2hex(random_bytes(8));
        }
        if ($cle === 'publications_phares' && (empty($ligne['titre']) || empty($ligne['lien']))) {
          throw new \InvalidArgumentException('Le titre et le lien de la publication sont obligatoires.');
        }
        $resultat[] = $ligne;
      }
      switch ($cle) {
        case 'questions':
          foreach ($champs as $champ => $label) {
            $source[substr($champ, 1)] = $resultat[0][$champ];
          }
          break;

        case 'appels':
          $source = $resultat;
          break;

        case 'introduction':
          $source['presentation'] = $resultat[0]['presentation'];
          break;

        case 'depot':
          $source['depot'] = $resultat[0];
          break;

        case 'codirection':
          $source[$cle] = array_column($resultat, 'nom');
          break;

        default:
          $source[$cle] = $resultat;
      }
    }
    return $source;
  }

}
