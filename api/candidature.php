<?php
// Réception des candidatures sur https://umrs1144.fr/ (hébergement OVHcloud).
// Copié vers /api/candidature.php par scripts/preparer_ovh.py. Même protocole que worker.mjs,
// qui reste utilisé par https://umrs1144.github.io/. Garder la liste des destinataires identique.
// Les documents sont envoyés par courriel et ne sont pas enregistrés sur le serveur.
declare(strict_types=1);

const ORIGINE = 'https://umrs1144.fr';
const EXPEDITEUR = 'candidatures@umrs1144.fr';
const DESTINATAIRES = [
    'unite' => ['secretariat.u1144@inserm.fr'],
    '1' => ['frank.bellivier@inserm.fr', 'cynthia.marie-claire@u-pariscite.fr'],
    '2' => ['bruno.megarbane@aphp.fr', 'nadia.benturquia@u-pariscite.fr'],
    '3' => ['xavier.decleves@u-pariscite.fr', 'salvatore.cisternino@jvr.aphp.fr'],
    '4' => ['benoit.ho-tin-noe@inserm.fr', 'mikael.mazighi@aphp.fr'],
    '5' => ['francois.mouton-liger@inserm.fr'],
];
const MOTIFS = ['Stage', 'Doctorat', 'Post-doctorat', 'Emploi', 'Autre projet'];
const TAILLE_MAX = 5000000;
const PAR_MINUTE = 4;    // envois par adresse IP
const PAR_HEURE = 60;    // envois au total (quota OVH : 200 par heure)

ini_set('display_errors', '0');

function repondre(int $code, string $message): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode(['message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function champ(string $nom, int $limite): string
{
    $valeur = $_POST[$nom] ?? '';
    if (!is_string($valeur) || !mb_check_encoding($valeur, 'UTF-8')) return '';
    $valeur = str_replace("\r\n", "\n", $valeur);
    return mb_strlen($valeur) > $limite ? '' : trim($valeur);
}

function pdf(string $nom): ?string
{
    $f = $_FILES[$nom] ?? null;
    if (!$f || !is_int($f['error']) || $f['error'] !== UPLOAD_ERR_OK || $f['size'] < 1 || $f['size'] > TAILLE_MAX) return null;
    if (!is_uploaded_file($f['tmp_name'])) return null;
    $contenu = file_get_contents($f['tmp_name']);
    return $contenu !== false && str_contains(substr($contenu, 0, 1024), '%PDF-') ? $contenu : null;
}

// Compteurs placés hors du dossier public. Seules des empreintes y figurent, jamais l'adresse IP ni le dossier.
function ouvrirCompteurs()
{
    $dossier = getenv('CANDIDATURES_ETAT') ?: dirname(__DIR__, 2) . '/candidatures-etat';
    if (!is_dir($dossier) && !@mkdir($dossier, 0700, true) && !is_dir($dossier)) return null;
    $f = @fopen($dossier . '/compteurs.json', 'c+');
    return $f && flock($f, LOCK_EX) ? $f : null;
}

function ecrireCompteurs($f, array $etat): void
{
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, json_encode($etat));
    fflush($f);
}

function encoderEntete(string $texte): string
{
    return mb_encode_mimeheader($texte, 'UTF-8', 'B', "\r\n");
}

$methode = $_SERVER['REQUEST_METHOD'] ?? '';
if ($methode === 'GET') repondre(200, 'Relais de candidatures configuré.');
if ($methode !== 'POST') repondre(405, 'Utilisez le formulaire de candidature.');
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== ORIGINE) repondre(403, 'Origine non autorisée.');
if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 2 * TAILLE_MAX + 100000) repondre(413, 'Dossier trop volumineux.');

$route = champ('destination', 8);
$identite = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', champ('identite', 100));
$courriel = champ('courriel', 180);
$motif = champ('motif', 24);
$projet = champ('projet', 3000);
$reference = strtolower(champ('reference', 36));
if (!isset(DESTINATAIRES[$route]) || $identite === '' || $projet === ''
    || !filter_var($courriel, FILTER_VALIDATE_EMAIL) || !in_array($motif, MOTIFS, true)
    || !preg_match('/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D', $reference)) {
    repondre(400, 'Vérifiez les champs du formulaire.');
}
$cv = pdf('cv');
$lettre = pdf('lettre');
if ($cv === null || $lettre === null) repondre(400, 'Joignez deux fichiers PDF de 5 Mo maximum chacun.');

$f = ouvrirCompteurs();
if (!$f) repondre(503, 'Envoi direct indisponible. Vous pouvez préparer un courriel depuis le formulaire.');
$etat = json_decode(stream_get_contents($f) ?: '', true);
$maintenant = time();
if (!is_array($etat) || !isset($etat['sel'], $etat['essais'], $etat['envois'])) {
    $etat = ['sel' => bin2hex(random_bytes(16)), 'essais' => [], 'envois' => []];
}
$etat['essais'] = array_values(array_filter($etat['essais'], fn($e) => $e[0] > $maintenant - 3600));
$etat['envois'] = array_filter($etat['envois'], fn($t) => $t > $maintenant - 86400);
$cle = hash_hmac('sha256', $reference, $etat['sel']);
if (isset($etat['envois'][$cle])) {
    // Même dossier renvoyé après une coupure : il est déjà parti.
    repondre(200, 'Votre candidature a été prise en charge pour envoi.');
}
$ip = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? '', $etat['sel']);
$recents = count(array_filter($etat['essais'], fn($e) => $e[1] === $ip && $e[0] > $maintenant - 60));
if ($recents >= PAR_MINUTE || count($etat['essais']) >= PAR_HEURE) {
    repondre(429, 'Patientez une minute avant de réessayer.');
}
$etat['essais'][] = [$maintenant, $ip];
ecrireCompteurs($f, $etat);

$equipe = $route === 'unite' ? 'Toute l’unité' : 'Équipe ' . $route;
$limite = 'umrs1144_' . bin2hex(random_bytes(12));
$texte = implode("\r\n", ['Candidature reçue par le formulaire de umrs1144.fr.', 'Pour répondre au candidat, utilisez « Répondre ».', '',
    'Nom : ' . $identite, 'Adresse : ' . $courriel, 'Destinataire : ' . $equipe, 'Démarche : ' . $motif, '',
    str_replace("\n", "\r\n", $projet), '']);
$corps = "--$limite\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
    . chunk_split(base64_encode($texte));
foreach (['CV.pdf' => $cv, 'Lettre-de-motivation.pdf' => $lettre] as $nom => $contenu) {
    $corps .= "--$limite\r\nContent-Type: application/pdf; name=\"$nom\"\r\n"
        . "Content-Disposition: attachment; filename=\"$nom\"\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($contenu));
}
$corps .= "--$limite--\r\n";
$entetes = [
    'From' => encoderEntete('UMR-S 1144 · Candidatures') . ' <' . EXPEDITEUR . '>',
    'Reply-To' => $courriel,
    'MIME-Version' => '1.0',
    'Content-Type' => "multipart/mixed; boundary=\"$limite\"",
];
$parti = mail(implode(', ', DESTINATAIRES[$route]), encoderEntete('Candidature · ' . $motif . ' · ' . $equipe),
    $corps, $entetes, '-f' . EXPEDITEUR);
if (!$parti) repondre(502, 'L’envoi n’a pas pu être confirmé.');
$etat['envois'][$cle] = $maintenant;
ecrireCompteurs($f, $etat);
repondre(200, 'Votre candidature a été prise en charge pour envoi.');
