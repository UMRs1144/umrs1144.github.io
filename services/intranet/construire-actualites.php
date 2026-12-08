<?php
declare(strict_types=1);

// Génère le fil public en français embarqué dans le profil Drupal.
// Utilisation : php construire-actualites.php chemin/vers/fil-actualites.json
if (PHP_SAPI !== 'cli' || $argc !== 2) {
    exit(1);
}
$racine = dirname(__DIR__, 2);

/** Lit une source versionnée. Une source manquante ou invalide arrête la construction. */
function lireJson(string $fichier): array {
    return json_decode(file_get_contents($fichier), true, 512, JSON_THROW_ON_ERROR);
}

/** Conserve le jour civil donné par l’éditeur, y compris pour les dates ISO du CMS. */
function jour(string $valeur): string {
    $jour = substr($valeur, 0, 10);
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $jour);
    if (!$date || $date->format('Y-m-d') !== $jour) {
        throw new UnexpectedValueException("Date de publication ou de soutenance invalide : $valeur");
    }
    return $jour;
}

/** Reprend le tableau JSON exporté par le module de l’agenda du site public. */
function evenements(string $fichier): array {
    if (!preg_match('/^export const events\s*=\s*(\[.*\])\s*;?\s*\z/ms', file_get_contents($fichier), $export)) {
        throw new UnexpectedValueException("Tableau events introuvable dans $fichier");
    }
    $liste = [];
    // JavaScript autorise aussi une virgule après le dernier événement.
    $tableau = preg_replace('/,\s*\]\z/', ']', $export[1]);
    foreach (json_decode($tableau, true, 512, JSON_THROW_ON_ERROR) as [$date, $titre, $texte, $lieu]) {
        $soutenance = preg_match('/^Soutenance de (.+)$/u', $titre, $nom);
        $type = $soutenance ? 'soutenance' : 'evenement';
        $entree = compact('date', 'titre', 'texte', 'lieu', 'type');
        if ($soutenance) {
            $entree['nom'] = trim($nom[1]);
        }
        $liste[] = $entree;
    }
    return $liste;
}

/** Croise les confirmations de l’unité et les notices de thèses effectivement soutenues. */
function soutenances(array $confirmations, array $registre): array {
    $liste = [];
    $ids = [];
    // En cas de correction de date par l’ABES, la notice nationale définitive fait foi.
    $definitives = array_filter($registre, fn($these) => $these['statut'] === 'soutenue' && $these['soutenance']);
    foreach (array_merge($definitives, $confirmations) as $these) {
        $nom = trim($these['prenom'] . ' ' . $these['nom']);
        $date = jour($these['soutenance']);
        $cle = $date . '|' . mb_strtolower($nom, 'UTF-8');
        if (isset($ids[$these['id']]) || isset($liste[$cle])) {
            continue;
        }
        $ids[$these['id']] = true;
        $liste[$cle] = ['date' => $date, 'nom' => $nom, 'titre' => $these['titre']];
    }
    krsort($liste);
    return array_values($liste);
}

/** Utilise le résumé éditorial ou un extrait du premier paragraphe sans balisage. */
function extrait(array $article): string {
    $texte = trim($article['resume'] ?? '');
    if ($texte === '') {
        $texte = preg_split('/\R\s*\R/u', trim($article['corps'] ?? ''), 2)[0];
    }
    $texte = html_entity_decode(strip_tags($texte), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $texte = preg_replace('/\[([^\]]+)\]\([^)]+\)/u', '$1', $texte);
    $texte = trim(preg_replace('/\s+/u', ' ', str_replace('**', '', $texte)));
    if (mb_strlen($texte) > 220) {
        $texte = preg_replace('/\s+\S*$/u', '', mb_substr($texte, 0, 220)) . '…';
    }
    return $texte;
}

/** Reprend les rubriques du CMS et les distinctions documentées pour l’intranet. */
function actualites(string $racine): array {
    $liste = [];
    foreach (glob("$racine/content/actualites/*.json") as $fichier) {
        $article = lireJson($fichier);
        $entree = [
            'date' => jour($article['date']),
            'titre' => $article['titre'],
            'texte' => extrait($article),
            'type' => $article['categorie'] === 'Prix et distinctions' ? 'prix' : 'actualite',
            'url' => 'https://umrs1144.fr/actualites.html#' . rawurlencode(basename($fichier, '.json')),
        ];
        if (!empty($article['evenement'])) {
            $entree += array_intersect_key($article, array_flip(['evenement', 'heure', 'lieu']));
        }
        if (!empty($article['evenement']) && !empty($article['recurrence']['frequence'])) {
            $entree['recurrence'] = $article['recurrence'];
        }
        $liste[] = $entree;
    }
    foreach (lireJson(__DIR__ . '/distinctions.json') as $prix) {
        if (!str_starts_with($prix['url'], 'https://') || !filter_var($prix['url'], FILTER_VALIDATE_URL)) {
            throw new UnexpectedValueException('Fournir le lien de l’organisme qui a annoncé le prix.');
        }
        $liste[] = [
            'date' => jour($prix['date']),
            'titre' => $prix['titre'],
            'texte' => $prix['texte'],
            'type' => 'prix',
            'url' => $prix['url'],
        ];
    }
    usort($liste, fn($a, $b) => $b['date'] <=> $a['date']);
    return $liste;
}

$fil = [
    'evenements' => evenements("$racine/assets/js/agenda-data.js"),
    'soutenances' => soutenances(
        lireJson("$racine/content/soutenances-confirmees.json"),
        lireJson("$racine/assets/data/theses-unite.json")['theses']
    ),
    'actualites' => actualites($racine),
];
$json = json_encode($fil, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
if (file_put_contents($argv[1], $json . "\n") === false) {
    exit(1);
}
