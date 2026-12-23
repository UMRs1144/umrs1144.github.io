<?php

namespace Drupal\umrs1144;

use Drupal\umrs1144\Controller\Equipe;

/** Sources structurées utilisées par build_site.py, à éditer en amont du rendu. */
final class Rubriques {

  private const PERSONNE = ['membre' => 'Fiche publique', 'nom' => 'Nom affiché', 'role' => 'Mission ou fonction', 'qualification' => 'Qualification'];

  /** La présentation est propre à chaque langue. Le contenu appartient à l’actualité. */
  private const ACCUEIL = [
    'ciel' => 'Activer les étoiles sur grand écran',
    'titre_ciel' => 'Nom accessible des étoiles',
    'mouvement' => 'Animer le ciel à l’ouverture',
    'pause_ciel' => 'Commande pour arrêter le ciel',
    'reprise_ciel' => 'Commande pour relancer le ciel',
    'etoile1' => 'Étoile 1 · Destination',
    'etoile2' => 'Étoile 2 · Destination',
    'etoile3' => 'Étoile 3 · Destination',
    'etoile4' => 'Étoile 4 · Destination',
    'etoile5' => 'Étoile 5 · Destination',
    'sujet1' => 'Sujet de l’équipe 1 · 14 caractères',
    'sujet2' => 'Sujet de l’équipe 2 · 14 caractères',
    'sujet3' => 'Sujet de l’équipe 3 · 14 caractères',
    'sujet4' => 'Sujet de l’équipe 4 · 14 caractères',
    'sujet5' => 'Sujet de l’équipe 5 · 14 caractères',
    'principal' => 'Résultat principal', 'carte1' => 'Première carte', 'carte2' => 'Deuxième carte', 'carte3' => 'Troisième carte',
    'cible_reseau' => 'Destination du lien vers les coauteurs',
    'collaborations' => 'Afficher les collaborations', 'question' => 'Question avant le résumé',
    'lire' => 'Lien vers le Focus', 'contexte' => 'Nature de l’illustration', 'repere' => 'Lien vers les coauteurs',
    'titre' => 'Titre des collaborations', 'auteurs' => 'Périmètre des auteurs', 'explorer' => 'Lien vers la constellation',
    'destination' => 'Adresse des collaborations', 'selection' => 'Titre de la sélection', 'archives' => 'Lien vers les résultats',
    'catalogue' => 'Adresse des résultats', 'donnees' => 'Légende des figures de données',
    'publication' => 'Titre sans Focus illustré', 'questions' => 'Lien sans publication disponible',
  ];
  private const PLACES = ['principal', 'carte1', 'carte2', 'carte3'];

  public static function langueAccueil(string $page): ?string {
    return ['index.html' => 'fr', 'en.html' => 'en'][$page] ?? NULL;
  }

  public static function accueil(array $source, array $apercu): array {
    $choix = ['auto' => 'Automatique par date du Focus', 'off' => 'Masquer cet emplacement'];
    foreach ($apercu['choix'] as $id => $notice) {
      $choix[$id] = $notice['titre'];
    }
    $options = [
      'cible_reseau' => ['article' => 'Ouvrir l’article dans l’annuaire', 'rubrique' => 'Aller à la rubrique de l’accueil'],
      'collaborations' => ['oui' => 'Afficher', 'off' => 'Masquer'],
      'ciel' => ['oui' => 'Activer', 'off' => 'Désactiver'],
      'mouvement' => ['oui' => 'Activer', 'off' => 'Désactiver'],
    ];
    $equipes = ['off' => 'Masquer'];
    for ($i = 1; $i <= 5; $i++) {
      $equipes[$i] = 'Équipe ' . $i;
    }
    for ($i = 1; $i <= 5; $i++) {
      $options['etoile' . $i] = $equipes;
    }
    foreach (self::PLACES as $cle) {
      $options[$cle] = $choix;
      // Une référence devenue indisponible ne doit pas disparaître à la réouverture.
      if (!isset($choix[$source[$cle]])) {
        $options[$cle][$source[$cle]] = 'Indisponible, sélection automatique';
      }
    }
    return ['titre' => 'Sélection de l’accueil', 'bouton' => '', 'champs' => self::ACCUEIL,
      'lignes' => [array_intersect_key($source, self::ACCUEIL)], 'options' => $options,
      'aide' => 'Les emplacements automatiques suivent la date du Focus. Masquer un emplacement conserve la fiche. Modifiez le texte, la source et la photo dans les actualités de son équipe.'];
  }

  public static function selection(array $source, array $lignes, array $apercu, array &$attendus): array {
    $ligne = $lignes[0] ?? NULL;
    if (array_keys($lignes) !== [0] || !is_array($ligne) || array_diff_key($ligne, self::ACCUEIL)
        || array_diff_key(self::ACCUEIL, $ligne)) {
      throw new \InvalidArgumentException('Champs inconnus ou incomplets pour la sélection.');
    }
    $options = self::accueil($source, $apercu)['options'];
    $reserves = $equipes = [];
    foreach (self::ACCUEIL as $cle => $libelle) {
      $v = Equipe::texte($ligne[$cle], 240, $libelle, TRUE);
      if ($v === '' || (isset($options[$cle]) && !isset($options[$cle][$v]))) {
        throw new \InvalidArgumentException("Choix incorrect pour « $libelle ».");
      }
      if (str_starts_with($cle, 'sujet') && mb_strlen($v) > 14) {
        throw new \InvalidArgumentException("« $libelle » dépasse la place disponible.");
      }
      if (str_starts_with($cle, 'etoile') && $v !== 'off') {
        if (isset($equipes[$v])) {
          throw new \InvalidArgumentException("Deux étoiles pointent vers l’équipe $v. Choisissez une seule étoile par équipe.");
        }
        $equipes[$v] = TRUE;
      }
      if (in_array($cle, ['destination', 'catalogue'], TRUE)) {
        if (!preg_match('~^[a-z0-9-]+\.html(?:[?#][a-zA-Z0-9=&%#_-]+)?$~D', $v)) {
          throw new \InvalidArgumentException('Choisissez une page du site pour ce lien.');
        }
      }
      if (in_array($cle, self::PLACES, TRUE) && !in_array($v, ['auto', 'off'], TRUE)) {
        if (isset($reserves[$v])) {
          throw new \InvalidArgumentException('Choisissez des résultats différents pour chaque emplacement.');
        }
        $reserves[$v] = TRUE;
      }
      $source[$cle] = $v;
    }
    foreach (self::PLACES as $cle) {
      $v = $source[$cle];
      if ($v === 'off') {
        continue;
      }
      if (!isset($apercu['choix'][$v])) {
        $v = array_key_first(array_diff_key($apercu['choix'], $reserves));
        if ($v === NULL) {
          break;
        }
        $reserves[$v] = TRUE;
      }
      if (!preg_match('/^[a-z0-9-]{1,100}$/D', $v)) {
        throw new \InvalidArgumentException('Référence de résultat invalide.');
      }
      $attendus["content/actualites/$v.json"] = $apercu['choix'][$v]['sha'];
    }
    return $source;
  }

  private const RESEAU = [
    'selection' => 'Sélection dans la constellation', 'choix' => 'Menu des résultats',
    'ordre' => 'Ordre des résultats et des années', 'contacts' => 'Contacts directs autorisés',
    'interaction' => 'Activer la constellation interactive',
    'signature' => 'Signature complète', 'incomplet' => 'Signature incomplète',
    'unique' => 'Une seule fiche associée', 'lecture' => 'Lien de retour au résultat',
    'titre' => 'Titre du menu des résultats', 'auteurs' => 'Titre des signataires',
    'precision' => 'Note sur les affiliations', 'contact' => 'Lien de contact',
    'retour' => 'Retour à la constellation', 'liste' => 'Titre de la liste complète',
    'introduction' => 'Présentation de la liste', 'theses' => 'Titre des directions de thèse',
  ];
  private const OPTIONS_RESEAU = [
    'interaction' => ['oui' => 'Activer', 'off' => 'Désactiver'],
    'selection' => ['auto' => 'Présélectionner l’article', 'off' => 'Garder la vue générale'],
    'choix' => ['oui' => 'Afficher', 'off' => 'Masquer'],
    'ordre' => ['date' => 'Plus récents en premier', 'inverse' => 'Plus anciens en premier'],
    'contacts' => ['oui' => 'Afficher', 'off' => 'Masquer'],
  ];

  public static function chemin(string $page): ?string {
    if (preg_match('/^equipe-[1-5]\.html$/D', $page)) {
      return 'content/equipes/' . basename($page, '.html') . '.json';
    }
    return match ($page) {
      'membres.html' => 'content/reseau-fr.json',
      'people.html' => 'content/reseau-en.json',
      'index.html' => 'content/questions-equipes.json',
      'en.html' => 'content/questions-equipes-en.json',
      'unite.html' => 'content/organisation.json',
      'appels-offres.html' => 'content/appels-offres.json',
      'intranet.html' => 'content/intranet.json',
      default => NULL,
    };
  }

  private static function modele(string $page): array {
    return match ($page) {
      'membres.html', 'people.html' => [
        'reseau' => ['Collaborations et constellation', '', self::RESEAU],
      ],
      'index.html', 'en.html' => [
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
      'depot', 'reseau' => [$source[$cle]],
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
      if ($cle === 'reseau') {
        $rubriques[$cle]['options'] = self::OPTIONS_RESEAU;
        $rubriques[$cle]['aide'] = 'Modifiez chaque résultat et son lien dans Mon équipe. Les signatures proviennent du catalogue et les contacts des fiches publiques.';
      }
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
        if ($cle === 'reseau' && ($index !== 0 || array_diff_key($saisie, $champs + ['origine' => 0]) || array_diff_key($champs, $saisie))) {
          throw new \InvalidArgumentException('Champs inconnus ou incomplets pour les collaborations.');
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
          $maximum = $long ? 15000 : 1000;
          if ($cle === 'reseau') {
            $maximum = in_array($champ, ['precision', 'introduction'], TRUE) ? 250 : 96;
          }
          $valeur = Equipe::texte($valeur, $maximum, $label, !$long);
          if ($cle === 'reseau' && isset(self::OPTIONS_RESEAU[$champ]) && !isset(self::OPTIONS_RESEAU[$champ][$valeur])) {
            throw new \InvalidArgumentException("Choix incorrect pour « $label ».");
          }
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
        case 'reseau':
          $source[$cle] = $resultat[0];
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
