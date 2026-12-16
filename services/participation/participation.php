<?php
// Réception sur le domaine de l’unité. Aucune candidature ne transite par GitHub.
declare(strict_types=1);

ini_set('display_errors', '0');
// Liste institutionnelle installée à côté du relais par preparer_ovh.py.
$destinataires = json_decode((string) @file_get_contents(__DIR__ . '/destinataires-etudes.json'), true);
const RETOUR = 'https://umrs1144.fr/participer-a-une-etude.html';
const EXPEDITEUR_ETUDES = 'candidatures@umrs1144.fr';

function resultat(int $code, string $titre, string $texte): never {
    http_response_code($code);
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('Referrer-Policy: no-referrer');
    header('X-Content-Type-Options: nosniff');
    $anglais = ($_POST['lang'] ?? '') === 'en';
    if ($anglais) {
        [$titre, $texte] = match ($code) {
            200 => ['Request received', 'Your contact request has been accepted for delivery to the unit and its administrative office.'],
            403, 405 => ['Study participation', 'Please use the form on the unit’s website.'],
            410 => ['Recruitment closed', 'This study is no longer accepting requests through this form.'],
            413 => ['Form too large', 'Please provide contact details only.'],
            422 => ['Check your contact details', 'Check your name, email address, optional phone number and consent to be contacted.'],
            429 => ['Too many requests', 'Please wait before trying again.'],
            default => ['Request not sent', 'Please try again later.'],
        };
    }
    $retour = $anglais ? 'https://umrs1144.fr/participate.html' : RETOUR;
    echo '<!DOCTYPE html><html lang="' . ($anglais ? 'en' : 'fr') . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<title>' . $titre . ' | UMR-S 1144</title><link rel="stylesheet" href="/assets/css/style.css"></head><body>'
        . '<main class="container"><p>UMR-S 1144</p><h1>' . $titre . '</h1><p>' . $texte . '</p>'
        . '<p><a href="' . $retour . '">' . ($anglais ? 'Back to studies' : 'Retour aux études') . '</a></p></main></body></html>';
    exit;
}

function champ(string $nom, int $limite): string {
    $valeur = $_POST[$nom] ?? '';
    if (!is_string($valeur) || !mb_check_encoding($valeur, 'UTF-8') || mb_strlen($valeur) > $limite
        || preg_match('/[\x00-\x1F\x7F]/', $valeur)) {
        resultat(422, 'Champ incorrect', 'Revenez au formulaire et vérifiez vos coordonnées.');
    }
    return trim($valeur);
}

function recu(): never {
    resultat(200, 'Votre demande a été transmise', 'Votre demande de contact a été prise en charge pour envoi à l’unité et à son secrétariat.');
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    resultat(405, 'Formulaire de participation', 'Utilisez le formulaire de la page des études.');
}
if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', ['https://umrs1144.fr', 'https://umrs1144.github.io'], true)) {
    resultat(403, 'Origine inconnue', 'Utilisez le formulaire du site de l’unité.');
}
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096 || $_FILES) {
    resultat(413, 'Formulaire trop volumineux', 'Seules les coordonnées sont attendues.');
}
$nom = champ('nom', 100);
$courriel = champ('courriel', 180);
$telephone = champ('telephone', 32);
$id = champ('etude', 24);
if ($nom === '' || !filter_var($courriel, FILTER_VALIDATE_EMAIL) || champ('accord', 3) !== 'oui'
    || ($telephone !== '' && !preg_match('/^\+?[0-9() .-]{5,32}$/D', $telephone))) {
    resultat(422, 'Coordonnées à vérifier', 'Vérifiez votre nom, votre adresse électronique, votre téléphone éventuel et votre accord pour être recontacté.');
}
$objet = 'Demande de contact pour de futures études';
if ($id !== 'unite') {
    $registre = @file_get_contents(dirname(__DIR__) . '/assets/data/etudes-ouvertes.json');
    $ouvertes = $registre !== false ? json_decode($registre, true) : null;
    if (!is_array($ouvertes)) {
        resultat(503, 'Vérification indisponible', 'Veuillez réessayer ultérieurement.');
    }
    if (!isset($ouvertes[$id])) {
        resultat(410, 'Recrutement indisponible', 'Cette annonce n’accepte plus de demandes par ce formulaire.');
    }
    $objet = 'Demande de contact pour l’étude : ' . $ouvertes[$id];
}
if (!$destinataires) {
    resultat(503, 'Envoi indisponible', 'Veuillez réessayer ultérieurement.');
}
// Fichier privé hors du site : empreintes salées pour le quota et la déduplication.
umask(0077);
$dossier = dirname(__DIR__, 2) . '/participation-etat';
if (!is_dir($dossier) && !@mkdir($dossier, 0700) && !is_dir($dossier)) {
    resultat(503, 'Envoi indisponible', 'Veuillez réessayer ultérieurement.');
}
$f = @fopen($dossier . '/compteurs.json', 'c+');
if (!$f || !flock($f, LOCK_EX)) {
    resultat(503, 'Envoi indisponible', 'Veuillez réessayer ultérieurement.');
}
function sauver($f, array $etat): void {
    rewind($f);
    ftruncate($f, 0);
    fwrite($f, json_encode($etat, JSON_THROW_ON_ERROR));
    fflush($f);
}
$etat = json_decode(stream_get_contents($f), true) ?? ['sel' => bin2hex(random_bytes(32)), 'essais' => [], 'recus' => []];
$maintenant = time();
$etat['essais'] = array_values(array_filter($etat['essais'], fn($e) => $e[1] > $maintenant - 3600));
$etat['recus'] = array_filter($etat['recus'], fn($t) => $t > $maintenant - 3600);
$ip = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? '', $etat['sel']);
$ref = hash_hmac('sha256', json_encode([$id, $nom, $courriel, $telephone]), $etat['sel']);
if (isset($etat['recus'][$ref])) recu();
if (count($etat['essais']) >= 50 || count(array_filter($etat['essais'], fn($e) => $e[0] === $ip && $e[1] > $maintenant - 60)) >= 4) {
    resultat(429, 'Trop de demandes', 'Veuillez patienter avant de réessayer.');
}
$etat['essais'][] = [$ip, $maintenant];
sauver($f, $etat);
$texte = "$objet\n\nNom : $nom\nCourriel : $courriel\n" . ($telephone !== '' ? "Téléphone : $telephone\n" : '')
    . "Accord pour être recontacté recueilli le " . gmdate('Y-m-d H:i') . " UTC.\n";
$entetes = ['From' => EXPEDITEUR_ETUDES, 'Reply-To' => $courriel, 'MIME-Version' => '1.0',
    'Content-Type' => 'text/plain; charset=UTF-8', 'Content-Transfer-Encoding' => 'base64'];
if (!mail(implode(', ', $destinataires), 'Demande de contact - UMR-S 1144', chunk_split(base64_encode($texte)),
        $entetes, '-f' . EXPEDITEUR_ETUDES)) {
    resultat(502, 'Envoi non confirmé', 'Votre demande n’a pas pu être transmise. Veuillez réessayer.');
}
$etat['recus'][$ref] = $maintenant;
sauver($f, $etat);
fclose($f);
recu();
