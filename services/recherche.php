<?php
declare(strict_types=1);

// Même index public que explorer.js. Aucune base de données ni requête externe.
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$root = dirname(__DIR__);
$english = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) === '/search.html';
$language = $english ? 'en' : 'fr';
$page = file_get_contents($root . ($english ? '/search.html' : '/recherche.html'));
$index = json_decode(file_get_contents($root . '/assets/data/recherche.json'), true);

function escapeText(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function normalise(string $value): string {
    $value = strtr($value, [
        'à'=>'a','â'=>'a','ä'=>'a','á'=>'a','À'=>'a','Â'=>'a','Ä'=>'a','Á'=>'a','ç'=>'c','Ç'=>'c',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','É'=>'e','È'=>'e','Ê'=>'e','Ë'=>'e',
        'î'=>'i','ï'=>'i','Î'=>'i','Ï'=>'i','í'=>'i','Í'=>'i','ô'=>'o','ö'=>'o','Ô'=>'o','Ö'=>'o','ó'=>'o','Ó'=>'o',
        'ù'=>'u','û'=>'u','ü'=>'u','Ù'=>'u','Û'=>'u','Ü'=>'u','ú'=>'u','Ú'=>'u',
        'œ'=>'oe','Œ'=>'oe','æ'=>'ae','Æ'=>'ae','ñ'=>'n','Ñ'=>'n',
    ]);
    $value = preg_replace('/[\x{0300}-\x{036f}]/u', '', $value);
    return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower($value)));
}

function parameter(string $key): string {
    return is_string($_GET[$key] ?? null) ? trim($_GET[$key]) : '';
}

function urlFor(string $path, array $params): string {
    return escapeText($path . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986));
}

$guide = json_decode(file_get_contents($root . '/assets/data/pistes.json'), true);
$query = parameter('q');
if (!$index || !$guide || strlen($query) > 400 || !preg_match('//u', $query)) {
    echo $page;
    exit;
}
$filters = $guide['filtres'] === 'oui';
$scope = parameter('dans');
if (!isset($guide['types'][$scope]) || (!$filters && !in_array($scope, ['pages', 'membres'], true))) $scope = '';
$team = $filters && preg_match('/^[1-5]$/D', parameter('equipe')) ? parameter('equipe') : '';
$input = ['q' => $query, 'mode' => 'html'];
$params = $input + ['dans' => $scope, 'equipe' => $team];
$here = $english ? 'search.html' : 'recherche.html';
$other = $english ? 'recherche.html' : 'search.html';
$catalogue = $english ? 'publications-en.html' : 'publications.html';
$link = '<a class="search-clear" href="';
$page = str_replace($link . $here . '"', $link . urlFor($here, $input) . '"' . ($scope || $team ? '' : ' hidden'), $page);
$page = str_replace('href="' . $catalogue . '" id="paper-search"', 'href="' . urlFor($catalogue, ['q' => $query]) . '" id="paper-search"', $page);
$alternate = $params + ['page' => max(1, (int)parameter('page'))];
$page = str_replace('class="lang" href="' . $other . '"', 'class="lang" href="' . urlFor($other, $alternate) . '"', $page);
if ($query === '' && !$scope && !$team) {
    echo $page;
    exit;
}

$phrase = normalise(preg_replace_callback('/(?:[a-z]\.){2,}[a-z]?/i', static fn($m) => str_replace('.', '', $m[0]), $query));
$terms = array_unique(array_filter(explode(' ', $phrase), static fn($word) => strlen($word) > 1));
$topic = null;
foreach ($guide['sujets'] as $candidate) {
    if (in_array($phrase, $candidate['termes'], true)) {
        $topic = $candidate;
        break;
    }
}
$key = $topic['id'] ?? '';
$matches = [];
foreach ($index as $entry) {
    if (!$terms && !$team && !$scope) break;
    if (isset($entry['lang']) && $entry['lang'] !== $language) continue;
    if ($team && !in_array($team, $entry['eq'], true)) continue;
    $kind = $entry['k'];
    if ($scope === 'pages' ? $kind === 'membres' : $scope && $kind !== $scope) continue;
    $personEn = $english && $kind === 'membres';
    $title = normalise($entry['t']);
    $headings = normalise($personEn ? 'People' : implode(' ', $entry['h']));
    $original = $personEn ? $entry['role'] : $entry['x'];
    $text = normalise($original);
    $direct = $topic && in_array($key, $entry['direct'] ?? [], true);
    $match = $topic && in_array($key, $entry[$personEn ? 's_en' : 's'], true);
    $source = $entry['preuves'][$key] ?? null;
    $literal = $inTitle = $inHeadings = true;
    $points = 0;
    foreach ($terms as $term) {
        $a = str_contains($title, $term);
        $b = str_contains($headings, $term);
        $inTitle = $inTitle && $a;
        $inHeadings = $inHeadings && $b;
        $n = min(5, substr_count($text, $term));
        $points += 8 * (int)$a + 4 * (int)$b + $n;
        if (!$a && !$b && !$n) $literal = false;
    }
    if (!$literal && !$direct && !$match && !$source) continue;
    $score = $direct ? 110 : ($match ? 30 : 0);
    if ($phrase !== '') {
        $score += ($title === $phrase ? 100 : 0) + (str_contains($title, $phrase) ? 30 : 0);
        $score += ['resultats' => 34, 'equipes' => 22, 'projets' => 14][$kind] ?? 0;
        $score += ($source ? 12 : 0) + ($kind === 'publications' && isset($entry['en']) ? 10 : 0);
        if ($literal) $score += $points;
    }
    $reason = match (true) {
        !empty($entry['resume']) && $phrase !== '' && str_starts_with(normalise($entry['resume']), $phrase) => ['Question de recherche', 'Research question'],
        $direct => ['Équipe associée', 'Linked team'],
        !$literal && (bool)$source => ['Signature vérifiée', 'Verified byline'],
        !$literal && $match => ['Terme associé', 'Related term'],
        !$terms => ['Filtre', 'Filter'],
        $inTitle => ['Titre ou nom', 'Title or name'],
        $inHeadings => ['Rubrique ou identifiant', 'Heading or identifier'],
        default => ['Dans le texte', 'In the text'],
    };
    $matches[] = [$score, $entry, $reason[(int)$english], $source, $entry['resume'] ?? $original];
}
usort($matches, static fn($a, $b) => $b[0] <=> $a[0]);
$count = count($matches);
$size = (int)$guide['taille'];
$pages = (int)ceil($count / $size);
$current = max(1, min((int)parameter('page'), $pages));
$start = ($current - 1) * $size;
$label = $english ? ($count === 1 ? 'result' : 'results') : ($count > 1 ? 'résultats' : 'résultat');
$result = '<p class="tool-count">' . $count . ' ' . $label . '</p><ol class="search-results" start="' . ($start + 1) . '">';
foreach (array_slice($matches, $start, $size) as [, $entry, $reason, $source, $text]) {
    $url = $english && isset($entry['en']) ? $entry['en'] : $entry['u'];
    $heading = $entry['k'] === 'equipes' && !empty($entry['h'][0]) ? $entry['h'][0] : $entry['t'];
    $result .= '<li><a href="' . escapeText($url) . '">' . escapeText($heading) . '</a><div class="search-proof">';
    $names = $entry['k'] === 'equipes' ? [] : [$guide['types'][$entry['k']][(int)$english]];
    foreach ($entry['eq'] as $id) $names[] = ($english ? 'Team ' : 'Équipe ') . $id;
    $kind = implode(' · ', $names);
    $term = $topic[$english ? 'titre_en' : 'titre'] ?? '';
    $result .= '<span class="search-kind">' . escapeText($kind) . '</span><span>' . $reason . ($term === '' ? '' : ' · ' . escapeText($term)) . '</span>';
    if ($source) {
        $result .= '<a href="' . escapeText($source[(int)$english]) . '">' . ($english ? 'View record ' : 'Voir la notice ') . escapeText($source[2]) . '</a>';
    }
    $result .= '</div>';
    if ($text && preg_match('/^.{1,220}/us', $text, $m)) {
        $result .= '<p>' . escapeText($m[0]) . (strlen($m[0]) < strlen($text) ? '…' : '') . '</p>';
    }
    $result .= '</li>';
}
$result .= '</ol>';
if (!$count) $result .= '<p>' . escapeText($guide[$english ? 'vide_en' : 'vide']) . '</p>';
if ($pages > 1) {
    $result .= '<nav class="search-pager" aria-label="' . ($english ? 'Search result pages' : 'Pages de résultats') . '">';
    if ($current > 1) $result .= '<a href="' . urlFor($here, $params + ['page' => $current - 1]) . '#search-count">' . ($english ? 'Previous' : 'Précédents') . '</a>';
    $result .= '<span>' . $current . ' / ' . $pages . '</span>';
    if ($current < $pages) $result .= '<a href="' . urlFor($here, $params + ['page' => $current + 1]) . '#search-count">' . ($english ? 'Next' : 'Suivants') . '</a>';
    $result .= '</nav>';
}
foreach ([$scope, $team] as $choice) {
    if ($choice === '') continue;
    $option = '<option value="' . $choice . '"';
    $page = str_replace($option, $option . ' selected', $page);
}
$page = preg_replace_callback('/<!-- index-site:debut -->.*?<!-- index-site:fin -->/s',
    static fn() => $result, $page);
echo str_replace('id="q" name="q"', 'id="q" name="q" value="' . escapeText($query) . '"', $page);
