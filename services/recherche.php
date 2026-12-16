<?php
declare(strict_types=1);

// Même index public que main.js. Aucune base de données ni requête externe.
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
    return strtolower(strtr($value, [
        'à'=>'a','â'=>'a','ä'=>'a','À'=>'a','Â'=>'a','Ä'=>'a','ç'=>'c','Ç'=>'c',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','É'=>'e','È'=>'e','Ê'=>'e','Ë'=>'e',
        'î'=>'i','ï'=>'i','Î'=>'i','Ï'=>'i','ô'=>'o','ö'=>'o','Ô'=>'o','Ö'=>'o',
        'ù'=>'u','û'=>'u','ü'=>'u','Ù'=>'u','Û'=>'u','Ü'=>'u','œ'=>'oe','Œ'=>'oe'
    ]));
}

$query = is_string($_GET['q'] ?? null) ? trim($_GET['q']) : '';
$scope = in_array($_GET['dans'] ?? '', ['membres', 'pages'], true) ? $_GET['dans'] : '';
if (!$index || !$query || strlen($query) > 400 || !preg_match('//u', $query)) {
    echo $page;  // Sans requête exploitable, garder l’index alphabétique.
    exit;
}
$terms = array_unique(preg_split('/\s+/u', normalise($query), -1, PREG_SPLIT_NO_EMPTY));
$matches = [];
foreach ($index as $entry) {
    $member = isset($entry['en']);
    if ((!$member && $entry['lang'] !== $language) ||
        ($scope === 'membres' && !$member) || ($scope === 'pages' && $member)) continue;
    $personEn = $english && $member;
    $title = normalise($entry['t']);
    $headings = $personEn ? 'people' : normalise(implode(' ', $entry['h']));
    $text = normalise($personEn ? $entry['role'] : $entry['x']);
    $score = 0;
    foreach ($terms as $term) {
        $points = (str_contains($title, $term) ? 8 : 0) + (str_contains($headings, $term) ? 4 : 0)
            + min(5, substr_count($text, $term));
        if (!$points) continue 2;
        $score += $points;
    }
    $matches[] = [$score, $entry['t'], $personEn ? $entry['en'] : $entry['u']];
}
usort($matches, static fn($a, $b) => $b[0] <=> $a[0]);
$count = count($matches);
$label = $english ? ($count === 1 ? 'result' : 'results') : ($count > 1 ? 'résultats' : 'résultat');
$result = '<p class="tool-count">' . $count . ' ' . $label . '</p><ol class="search-results">';
foreach ($matches as [, $title, $href]) {
    $result .= '<li><a href="' . escapeText($href) . '">' . escapeText($title) . '</a></li>';
}
$result .= '</ol>';
if (!$count) {
    $result .= $english ? '<p>Try a shorter name or another keyword.</p>'
                        : '<p>Essayez un nom plus court ou un autre mot-clé.</p>';
}
if ($scope) {
    $option = '<option value="' . $scope . '"';
    $page = str_replace($option, $option . ' selected', $page);
}
$page = preg_replace_callback('/<!-- index-site:debut -->.*?<!-- index-site:fin -->/s',
    static fn() => $result, $page);
echo str_replace('id="q" name="q"', 'id="q" name="q" value="' . escapeText($query) . '"', $page);
