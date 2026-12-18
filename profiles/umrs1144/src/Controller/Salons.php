<?php

namespace Drupal\umrs1144\Controller;

use Drupal\Component\Utility\Environment;
use Drupal\Core\Access\CsrfRequestHeaderAccessCheck;
use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Database\Connection;
use Drupal\Core\File\FileExists;
use Drupal\Core\File\FileSystemInterface;
use Drupal\Core\Security\TrustedCallbackInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\StringTranslation\ByteSizeMarkup;
use Drupal\Core\Url;
use Drupal\file\Entity\File;
use Drupal\user\Entity\User;
use Drupal\user\UserInterface;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Salons de l'unité : groupes de discussion, forums et fichiers partagés, façon messagerie d'équipe.
 *
 * Accès d'un salon : « tous » (toute l'unité, chacun en est membre), « ouvert » (chacun peut le lire et le
 * rejoindre) ou « prive » (lu et écrit par ses seuls membres, qui y invitent d'autres personnes).
 * Dans umrs1144_message, un message sans titre ni parent appartient à un canal du salon (colonne « canal », du
 * texte : '' pour la discussion principale, 'annonces' pour les annonces, ou l'identifiant en chiffres d'une
 * discussion de umrs1144_canal) ; un message avec titre ouvre un sujet de forum, et les réponses portent
 * l'identifiant du sujet dans « parent ».
 * Le canal « annonces » n'existe que dans le salon de toute l'unité : tous le lisent et y réagissent, seuls les
 * gestionnaires et administrateurs y publient.
 * Les fichiers joints sont privés (private://salons/N) : umrs1144_file_access() les réserve aux lecteurs du salon.
 */
final class Salons extends ControllerBase implements TrustedCallbackInterface {

  /**
   * Émojis du sélecteur et des réactions, par groupe.
   *
   * Une réaction est enregistrée par la position de son émoji dans la liste aplatie (self::emojis()) : ne jamais
   * retirer, déplacer ni insérer un émoji. En ajouter seulement à la fin du dernier groupe, ou dans un nouveau
   * groupe placé en dernier. Les six premiers forment la barre de réaction rapide.
   */
  const EMOJIS = [
    'Réactions rapides' => ['👍', '❤️', '😂', '🎉', '🙏', '👀'],
    'Visages' => ['😀', '😄', '😁', '😅', '🤣', '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😋', '😎', '🤓', '🧐', '🤔', '🤨', '😐', '🙄', '😏', '😬', '😌', '😴', '🥱', '😮', '😲', '😳', '🥺', '😢', '😭', '😤', '😡', '🤯', '🥳', '🤗', '🤭', '😷', '🤧'],
    'Gestes' => ['👋', '👌', '✌️', '🤞', '👏', '🙌', '💪', '🤝', '👎', '☝️', '👉', '✋'],
    'Fête' => ['💖', '💯', '✨', '🔥', '⭐', '🎂', '🎁', '🥂', '🍾', '🏆', '🥇', '🎯'],
    'Labo' => ['🧠', '🔬', '🧪', '🧫', '🧬', '💊', '💉', '🩺', '🦠', '🐭', '🐀', '📊', '📈', '📉', '🧮', '💻', '📝', '📚', '📎', '📌', '⏰', '☕', '🍕', '🍰'],
    'Symboles' => ['✅', '❌', '⚠️', '❓', '❗', '💡', '🚀', '🎓', '📣', '🔔'],
  ];

  /** Longueur maximale du nom d'une discussion, et nombre maximal de discussions par salon. */
  const NOM_CANAL = 40;
  const CANAUX_MAX = 30;

  /** Le choix enregistré en base pointe vers un symbole du fichier SVG de l’intranet. */
  private const PICTOGRAMMES = [
    '🧠' => ['cerveau', 'Cerveau'],
    '🔬' => ['microscope', 'Microscope'],
    '🧪' => ['eprouvette', 'Éprouvette'],
    '🧬' => ['adn', 'ADN'],
    '💊' => ['gelule', 'Gélule'],
    '🩺' => ['stethoscope', 'Stéthoscope'],
    '📚' => ['livres', 'Livres'],
    '📊' => ['graphique', 'Graphique'],
    '💻' => ['ordinateur', 'Ordinateur'],
    '🎓' => ['diplome', 'Diplôme'],
    '☕' => ['cafe', 'Café'],
    '🎉' => ['fete', 'Fête'],
    '💬' => ['discussion', 'Discussion'],
    '🌱' => ['pousse', 'Jeune pousse'],
    '🏃' => ['course', 'Course à pied'],
    '📣' => ['annonce', 'Annonce'],
  ];

  /** Teintes des salons et des personnes. */
  const COULEURS = ['#8a1538', '#c2185b', '#d9822b', '#2f7d6d', '#5b5fc7', '#7b3fa0', '#3f7cbf', '#9c5b3c'];

  /** Formats acceptés en pièce jointe (ni HTML ni SVG, qui pourraient contenir du code). */
  const EXTENSIONS = ['pdf', 'doc', 'docx', 'odt', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'txt', 'zip', 'jpg', 'jpeg', 'png', 'gif', 'webp'];

  /** Taille maximale d'une pièce jointe (limitée aussi par PHP sur l'hébergement). */
  const TAILLE_MAX = 25 * 1024 * 1024;

  /** Nombre de messages affichés dans un fil. */
  const FENETRE = 80;

  const VUES = ['annonces', 'discussion', 'forum', 'fichiers', 'membres'];

  public static function trustedCallbacks(): array {
    return ['rail'];
  }

  // ----------------------------------------------------------------------------------------------- Données

  private static function base(): Connection {
    return \Drupal::database();
  }

  /**
   * Vrai quand la base est à jour (umrs1144_update_11003 et 11007 passées).
   *
   * Sur l'hébergement, le nouveau code arrive quelques instants avant la mise à jour de la base : pendant ce temps,
   * les pages restent utilisables, sans salons.
   */
  public static function pret(): bool {
    static $pret = NULL;
    return $pret ??= self::base()->schema()->tableExists('umrs1144_salon') && self::base()->schema()->fieldExists('umrs1144_message', 'canal');
  }

  /** Taille maximale réelle d'une pièce jointe : 25 Mo, ou moins si PHP l'impose sur l'hébergement. */
  public static function tailleMax(): int {
    return (int) min(self::TAILLE_MAX, Environment::getUploadMaxSize());
  }

  /** Tous les émojis, dans l'ordre de leur position (valeur enregistrée pour une réaction). */
  public static function emojis(): array {
    static $liste = NULL;
    return $liste ??= array_merge(...array_values(self::EMOJIS));
  }

  /** Groupes du sélecteur d'émojis pour salons.js : nom, première position, nombre d'émojis. */
  private static function groupesEmojis(): array {
    $groupes = [];
    $debut = 0;
    foreach (self::EMOJIS as $nom => $liste) {
      $groupes[] = ['nom' => $nom, 'debut' => $debut, 'n' => count($liste)];
      $debut += count($liste);
    }
    return $groupes;
  }

  /**
   * Vrai quand les discussions multiples existent en base (umrs1144_update_11011 passée).
   *
   * Avant, chaque salon garde sa seule discussion principale : lecture et écriture fonctionnent comme avant.
   * Le rail (mesSalons, compteurs) n'utilise jamais ces tables.
   */
  public static function canauxPrets(): bool {
    static $prets = NULL;
    return $prets ??= self::base()->schema()->tableExists('umrs1144_canal') && self::base()->schema()->fieldExists('umrs1144_message', 'canal');
  }

  /**
   * Vrai quand les conversations privées existent en base (umrs1144_update_11012 passée).
   *
   * Une conversation est un salon privé (acces = 'prive') dont la colonne « conversation » est remplie : les règles
   * des salons privés s'y appliquent telles quelles (lecture, fichiers, explorateur, gestionnaires exclus).
   */
  public static function conversationsPretes(): bool {
    static $pretes = NULL;
    return $pretes ??= self::base()->schema()->fieldExists('umrs1144_salon', 'conversation');
  }

  /** Type de conversation : « p » à deux, « g » en groupe, chaîne vide pour un salon ordinaire. */
  public static function typeConversation(object $salon): string {
    return substr((string) ($salon->conversation ?? ''), 0, 1);
  }

  /** Participants d'un salon (uids), mis en cache pour la requête en cours. */
  private static array $participants = [];

  private static function participants(int $salon): array {
    return self::$participants[$salon] ??= array_map('intval', self::base()->select('umrs1144_membre', 'm')->fields('m', ['uid'])
      ->condition('salon', $salon)->orderBy('rejoint')->orderBy('uid')->execute()->fetchCol());
  }

  /** Une discussion de CE salon (jamais d'un autre), ou NULL. 0 désigne la discussion principale. */
  private static function canal(object $salon, int $id): ?object {
    if ($id <= 0 || !self::canauxPrets()) {
      return NULL;
    }
    return self::base()->select('umrs1144_canal', 'c')->fields('c')->condition('id', $id)->condition('salon', $salon->id)
      ->execute()->fetchObject() ?: NULL;
  }

  /**
   * Canal demandé, ramené à l'une de ses trois formes, toujours du texte (jamais 0, que MySQL confondrait avec '' et
   * 'annonces') : '' pour la discussion principale, 'annonces' pour les annonces du salon de toute l'unité, ou
   * l'identifiant en chiffres d'une discussion de CE salon. NULL quand la demande ne désigne rien dans ce salon.
   */
  private static function cleCanal(object $salon, $demande): ?string {
    $demande = trim((string) ($demande ?? ''));
    if ($demande === '' || $demande === '0') {
      return '';
    }
    if ($demande === 'annonces') {
      return self::aAnnonces($salon) ? 'annonces' : NULL;
    }
    return ctype_digit($demande) && self::canal($salon, (int) $demande) ? (string) (int) $demande : NULL;
  }

  /** Discussions d'un salon (en plus de la principale), dans l'ordre de création. */
  private static function canaux(object $salon): array {
    if (!self::canauxPrets()) {
      return [];
    }
    return self::base()->select('umrs1144_canal', 'c')->fields('c')->condition('salon', $salon->id)->orderBy('id')->execute()->fetchAll();
  }

  /** Un salon (ligne de umrs1144_salon) ou NULL. */
  public static function charger(int $id): ?object {
    if ($id <= 0) {
      return NULL;
    }
    return self::base()->select('umrs1144_salon', 's')->fields('s')->condition('id', $id)->execute()->fetchObject() ?: NULL;
  }

  /** L'adhésion d'une personne à un salon (rôle, dernier message lu) ou NULL. */
  public static function adhesion(int $salon, int $uid): ?object {
    return self::base()->select('umrs1144_membre', 'm')->fields('m')
      ->condition('salon', $salon)->condition('uid', $uid)->execute()->fetchObject() ?: NULL;
  }

  private static function historiquePret(): bool {
    static $pret;
    return $pret ??= self::base()->schema()->fieldExists('umrs1144_membre', 'efface_jusque');
  }

  public static function limiteHistorique(object $salon, AccountInterface $compte): int {
    return self::typeConversation($salon) === 'p'
      ? (int) (self::adhesion((int) $salon->id, (int) $compte->id())->efface_jusque ?? 0) : 0;
  }

  /** Gestionnaires et administrateurs modèrent les salons de l'unité et les salons ouverts. */
  public static function moderateur(AccountInterface $compte): bool {
    return in_array('gestionnaire', $compte->getRoles(), TRUE) || $compte->hasPermission('administer users');
  }

  public static function membre(object $salon, AccountInterface $compte): bool {
    return $compte->isAuthenticated() && ($salon->acces === 'tous' || self::adhesion((int) $salon->id, (int) $compte->id()));
  }

  /**
   * Compte d'administration technique (super-administrateur). Il est retiré des listes de membres et des présents
   * des salons, et de la liste d'invitation. Ses droits ne changent pas : il ne lit toujours ni salon privé
   * ni conversation privée (voir peutLire()), il n'y gagne donc aucune observation cachée.
   */
  public static function administration(AccountInterface $compte): bool {
    return (int) $compte->id() === 1 || in_array('administrator', $compte->getRoles(), TRUE);
  }

  /** Un salon privé n'est lisible que par ses membres, même pour les gestionnaires. */
  public static function peutLire(object $salon, AccountInterface $compte): bool {
    return $compte->isAuthenticated() && ($salon->acces !== 'prive' || self::membre($salon, $compte));
  }

  /** Gérer : renommer, supprimer des messages, supprimer le salon. */
  public static function gere(object $salon, AccountInterface $compte): bool {
    // Conversation privée : personne ne la gère (chacun supprime ses propres messages).
    if (self::typeConversation($salon) !== '') {
      return FALSE;
    }
    if ($salon->acces !== 'prive' && self::moderateur($compte)) {
      return TRUE;
    }
    $adhesion = self::adhesion((int) $salon->id, (int) $compte->id());
    return $adhesion && $adhesion->role === 'admin';
  }

  /** Le canal des annonces est propre au salon de toute l'unité. */
  public static function aAnnonces(object $salon): bool {
    return $salon->acces === 'tous';
  }

  public static function initiales(string $nom): string {
    $nom = preg_replace('/@.*/', '', $nom);
    $mots = preg_split('/[\s._\-’\']+/u', trim($nom), -1, PREG_SPLIT_NO_EMPTY) ?: ['?'];
    $lettres = mb_substr($mots[0], 0, 1) . (count($mots) > 1 ? mb_substr(end($mots), 0, 1) : mb_substr($mots[0], 1, 1));
    return mb_strtoupper($lettres);
  }

  /** Ce qu'il faut pour afficher une personne : nom, initiales, teinte, présence récente. */
  public static function personne(?UserInterface $compte, int $uid): array {
    $nom = $compte ? (string) $compte->getDisplayName() : 'Ancien membre';
    return [
      'uid' => $uid,
      'nom' => $nom,
      'initiales' => self::initiales($nom),
      'couleur' => self::COULEURS[$uid % count(self::COULEURS)],
      'actif' => $compte && \Drupal::time()->getRequestTime() - (int) $compte->getLastAccessedTime() < 600,
    ];
  }

  /** Emblème du salon commun ou logo d'une équipe reconnue par son nom complet. */
  private static function logoSalon(object $salon): ?string {
    if ($salon->acces === 'tous' && in_array($salon->icone, ['', '🧠'], TRUE)) {
      $fichier = 'interface/equipes/unite.svg';
    }
    else {
      // Un ancien salon d'équipe peut déjà avoir un émoji. Son logo officiel
      // est prioritaire pour ces seuls noms ; la valeur choisie reste en base.
      $nom = str_replace('é', 'e', mb_strtolower($salon->nom));
      $nom = trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $nom));
      $nom = preg_replace('/^salon (?:de l |de la |de |des )?/u', '', $nom);
      $fichier = match ($nom) {
        'equipe 2', 'team 2', 'mdot', 'equipe mdot', 'equipe 2 mdot', 'mdot equipe 2' => 'interface/equipes/equipe-2-logo.webp',
        'equipe 5', 'team 5', 'transand', 'equipe transand', 'transand team', 'equipe 5 transand', 'transand equipe 5' => 'interface/equipes/equipe-5-logo.png',
        default => NULL,
      };
    }
    return $fichier ? base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/' . $fichier : NULL;
  }

  /** Adresse des symboles, y compris lorsque Drupal est installé dans un sous-dossier. */
  private static function fichierPictogrammes(): string {
    return base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/interface/pictogrammes.svg#';
  }

  /** Les boutons radio conservent la valeur des anciens salons et annoncent le nom du dessin. */
  private static function choixPictogrammes(): array {
    $fichier = self::fichierPictogrammes();
    $choix = [];
    foreach (self::PICTOGRAMMES as $valeur => [$symbole, $nom]) {
      $choix[$valeur] = ['url' => $fichier . $symbole, 'nom' => $nom];
    }
    return $choix;
  }

  /** Les champs d'un salon prêts pour l'affichage. */
  public static function presenter(object $salon): array {
    $pictogramme = self::PICTOGRAMMES[$salon->icone] ?? NULL;
    $vue = [
      'id' => (int) $salon->id,
      'nom' => $salon->nom,
      'description' => $salon->description,
      'icone' => $salon->icone,
      'pictogramme' => $pictogramme ? self::fichierPictogrammes() . $pictogramme[0] : NULL,
      'logo' => self::logoSalon($salon),
      'couleur' => in_array($salon->couleur, self::COULEURS, TRUE) ? $salon->couleur : self::COULEURS[0],
      'acces' => $salon->acces,
      'initiales' => self::initiales($salon->nom),
      'url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id])->toString(),
      'conversation' => self::typeConversation($salon),
    ];
    return $vue['conversation'] === '' ? $vue : self::presenterConversation($salon, $vue);
  }

  /**
   * Une conversation vue par la personne connectée : le nom de son interlocuteur (à deux), ou le nom donné au groupe,
   * à défaut les prénoms des autres participants.
   */
  private static function presenterConversation(object $salon, array $vue): array {
    $moi = (int) \Drupal::currentUser()->id();
    $autres = array_values(array_filter(self::participants((int) $salon->id), fn($uid) => $uid !== $moi));
    $comptes = \Drupal::entityTypeManager()->getStorage('user')->loadMultiple($autres);
    $personnes = array_map(fn($uid) => self::personne($comptes[$uid] ?? NULL, $uid), $autres);
    $vue = ['participants' => count($autres) + 1, 'logo' => NULL, 'pictogramme' => NULL, 'icone' => '', 'description' => ''] + $vue;
    if ($vue['conversation'] === 'p') {
      $autre = $personnes[0] ?? self::personne(NULL, 0);
      return ['nom' => $autre['nom'], 'initiales' => $autre['initiales'], 'couleur' => $autre['couleur'], 'en_ligne' => $autre['actif']] + $vue;
    }
    $prenoms = array_map(fn($p) => explode(' ', $p['nom'])[0], $personnes);
    $nom = trim((string) $salon->nom);
    if ($nom === '') {
      $nom = match (TRUE) {
        !$prenoms => 'Groupe',
        count($prenoms) === 1 => $prenoms[0],
        count($prenoms) <= 3 => implode(', ', array_slice($prenoms, 0, -1)) . ' et ' . end($prenoms),
        default => implode(', ', array_slice($prenoms, 0, 3)) . ' et ' . (count($prenoms) - 3) . ' autres',
      };
    }
    $initiales = trim((string) $salon->nom) !== '' ? self::initiales($nom)
      : (mb_strtoupper(implode('', array_map(fn($p) => mb_substr($p, 0, 1), array_slice($prenoms, 0, 2)))) ?: 'G');
    return ['nom' => $nom, 'initiales' => $initiales, 'couleur' => self::COULEURS[(int) $salon->id % count(self::COULEURS)], 'en_ligne' => FALSE] + $vue;
  }

  private static function dernierMessage(int $salon = 0): int {
    $requete = self::base()->select('umrs1144_message', 'm');
    $requete->addExpression('MAX(id)');
    if ($salon) {
      $requete->condition('salon', $salon);
    }
    return (int) $requete->execute()->fetchField();
  }

  /**
   * Les salons d'une personne, dans l'ordre du rail, avec leur état de lecture.
   *
   * À la première visite, la personne devient membre des salons de toute l'unité (historique considéré lu).
   */
  public static function mesSalons(int $uid): array {
    if (!self::pret()) {
      return [];
    }
    $base = self::base();
    $manquants = $base->query("SELECT id FROM {umrs1144_salon} WHERE acces = 'tous' AND id NOT IN (SELECT salon FROM {umrs1144_membre} WHERE uid = :uid)", [':uid' => $uid])->fetchCol();
    foreach ($manquants as $id) {
      $base->merge('umrs1144_membre')->keys(['salon' => $id, 'uid' => $uid])
        ->insertFields(['salon' => $id, 'uid' => $uid, 'role' => 'membre', 'lu' => self::dernierMessage((int) $id), 'rejoint' => time()])
        ->execute();
    }
    $requete = $base->select('umrs1144_salon', 's')->fields('s');
    $requete->innerJoin('umrs1144_membre', 'm', 'm.salon = s.id AND m.uid = :moi', [':moi' => $uid]);
    $requete->addField('m', 'role');
    if (self::historiquePret()) {
      $requete->addField('m', 'ferme_apres');
    }
    $nonlus = self::salonsNonLus($uid);
    $lignes = $requete->execute()->fetchAll();
    // Conversations : participants et dernière activité lus en deux requêtes pour toutes.
    $ids = array_map(fn($l) => (int) $l->id, array_filter($lignes, fn($l) => self::typeConversation($l) !== ''));
    $activite = [];
    if ($ids) {
      $participants = array_fill_keys($ids, []);
      foreach ($base->query('SELECT salon, uid FROM {umrs1144_membre} WHERE salon IN (:ids[]) ORDER BY rejoint, uid', [':ids[]' => $ids]) as $r) {
        $participants[(int) $r->salon][] = (int) $r->uid;
      }
      self::$participants = $participants + self::$participants;
      $activite = $base->query('SELECT salon, MAX(id) FROM {umrs1144_message} WHERE salon IN (:ids[]) GROUP BY salon', [':ids[]' => $ids])->fetchAllKeyed();
    }
    $salons = [];
    foreach ($lignes as $ligne) {
      if (isset($ligne->ferme_apres) && (int) ($activite[$ligne->id] ?? 0) <= (int) $ligne->ferme_apres) {
        continue;
      }
      $salons[] = self::presenter($ligne) + ['role' => $ligne->role, 'nonlus' => $nonlus[$ligne->id] ?? 0, 'activite' => (int) ($activite[$ligne->id] ?? 0)];
    }
    usort($salons, fn($a, $b) => [$a['conversation'] !== '', $a['acces'] !== 'tous', -$a['activite'], mb_strtolower($a['nom'])]
      <=> [$b['conversation'] !== '', $b['acces'] !== 'tous', -$b['activite'], mb_strtolower($b['nom'])]);
    return $salons;
  }

  /** Cherche le premier nouveau message d’un autre membre, sans parcourir tout l’historique. */
  /** Nombre de messages non lus par salon (les seuls salons qui en ont), pour les pastilles et la feuille des salons. */
  private static function salonsNonLus(int $uid): array {
    $sql = 'SELECT m.salon, COUNT(msg.id) FROM {umrs1144_membre} m
      INNER JOIN {umrs1144_message} msg ON msg.salon = m.salon AND msg.id > m.lu AND msg.uid <> :auteur
      WHERE m.uid = :moi GROUP BY m.salon';
    return array_map('intval', self::base()->query($sql, [':moi' => $uid, ':auteur' => $uid])->fetchAllKeyed());
  }

  private function marquerLu(object $salon): void {
    $dernier = self::dernierMessage((int) $salon->id);
    self::base()->update('umrs1144_membre')->fields(['lu' => $dernier])
      ->condition('salon', $salon->id)->condition('uid', $this->currentUser()->id())->condition('lu', $dernier, '<')->execute();
  }

  /** Messages d'un fil : un canal (sujet 0 ; voir cleCanal()) ou un sujet de forum et ses réponses. */
  private function fil(object $salon, int $sujet, string $canal = '', int $avant = 0, string $q = ''): array {
    $requete = self::base()->select('umrs1144_message', 'm')->fields('m')->condition('salon', $salon->id);
    $requete->condition('m.id', self::limiteHistorique($salon, $this->currentUser()), '>');
    if ($avant > 0) {
      $requete->condition('m.id', $avant, '<');
    }
    if ($q !== '') {
      $mot = '%' . self::base()->escapeLike($q) . '%';
      $requete->condition($requete->orConditionGroup()->condition('body', $mot, 'LIKE')->condition('titre', $mot, 'LIKE'));
    }
    elseif ($sujet) {
      $requete->condition($requete->orConditionGroup()->condition('id', $sujet)->condition('parent', $sujet));
    }
    else {
      $requete->isNull('titre')->condition('parent', 0)->condition('canal', $canal);
    }
    $lignes = array_reverse($requete->orderBy('id', 'DESC')->range(0, self::FENETRE)->execute()->fetchAll());
    return $this->formater($lignes, $salon);
  }

  /** Transforme des messages en données pour salons.js (le texte reste brut : le navigateur l'insère comme texte). */
  private function formater(array $lignes, object $salon): array {
    if (!$lignes) {
      return [];
    }
    $moi = (int) $this->currentUser()->id();
    $gere = self::gere($salon, $this->currentUser());
    $ids = array_map('intval', array_column($lignes, 'id'));
    $reactions = [];
    $uids = array_map('intval', array_column($lignes, 'uid'));
    foreach (self::base()->select('umrs1144_reaction', 'r')->fields('r')->condition('message', $ids, 'IN')->execute() as $r) {
      $reactions[$r->message][$r->emoji][] = (int) $r->uid;
      $uids[] = (int) $r->uid;
    }
    $comptes = $this->entityTypeManager()->getStorage('user')->loadMultiple(array_unique($uids));
    $fichiers = File::loadMultiple(array_filter(array_map('intval', array_column($lignes, 'fid'))));
    $sortie = [];
    foreach ($lignes as $ligne) {
      $auteur = self::personne($comptes[$ligne->uid] ?? NULL, (int) $ligne->uid);
      $message = [
        'id' => (int) $ligne->id,
        'uid' => (int) $ligne->uid,
        'nom' => $auteur['nom'],
        'initiales' => $auteur['initiales'],
        'couleur' => $auteur['couleur'],
        'ts' => (int) $ligne->created,
        'titre' => $ligne->titre,
        'texte' => $ligne->body,
        'supprimable' => $gere || (int) $ligne->uid === $moi,
        'reactions' => [],
        'fichier' => NULL,
      ];
      foreach ($reactions[$ligne->id] ?? [] as $rang => $qui) {
        $message['reactions'][] = [
          'rang' => (int) $rang,
          'e' => self::emojis()[$rang] ?? '?',
          'n' => count($qui),
          'moi' => in_array($moi, $qui, TRUE),
          'qui' => implode(', ', array_map(fn($u) => isset($comptes[$u]) ? $comptes[$u]->getDisplayName() : 'Ancien membre', $qui)),
        ];
      }
      if ($ligne->fid && isset($fichiers[$ligne->fid])) {
        $message['fichier'] = self::fichier($fichiers[$ligne->fid]);
      }
      $sortie[] = $message;
    }
    return $sortie;
  }

  /** Nom, adresse, taille et nature d'une pièce jointe. */
  private static function fichier(File $fichier): array {
    $nom = $fichier->getFilename();
    return [
      'nom' => $nom,
      'url' => $fichier->createFileUrl(),
      'taille' => (string) ByteSizeMarkup::create((int) $fichier->getSize()),
      'ext' => mb_strtolower(pathinfo($nom, PATHINFO_EXTENSION)),
      'image' => str_starts_with((string) $fichier->getMimeType(), 'image/'),
    ];
  }

  /** Les membres d'un salon, administrateurs puis personnes présentes, puis par nom. */
  private function membres(object $salon): array {
    $stockage = $this->entityTypeManager()->getStorage('user');
    $roles = [];
    if ($salon->acces === 'tous') {
      $comptes = $stockage->loadByProperties(['status' => 1]);
    }
    else {
      $roles = self::base()->select('umrs1144_membre', 'm')->fields('m', ['uid', 'role'])->condition('salon', $salon->id)->execute()->fetchAllKeyed();
      $comptes = array_filter($stockage->loadMultiple(array_keys($roles)), fn($c) => $c->isActive());
    }
    // Le compte d'administration n'est jamais listé comme membre (ses accès ne changent pas pour autant).
    $comptes = array_filter($comptes, fn($c) => !self::administration($c));
    $membres = [];
    foreach ($comptes as $uid => $compte) {
      $membres[] = self::personne($compte, (int) $uid) + ['admin' => ($roles[$uid] ?? '') === 'admin'];
    }
    usort($membres, fn($a, $b) => [!$a['admin'], !$a['actif'], mb_strtolower($a['nom'])] <=> [!$b['admin'], !$b['actif'], mb_strtolower($b['nom'])]);
    return $membres;
  }

  // ----------------------------------------------------------------------------------------------- Pages

  /**
   * Rail des salons, à gauche de chaque page (rendu à part pour chaque personne, jamais mis en cache).
   */
  public static function rail(string $actif): array {
    $compte = \Drupal::currentUser();
    $salons = self::mesSalons((int) $compte->id());
    if ($actif === 'discussion' && $salons) {
      $actif = (string) $salons[0]['id'];
    }
    return [
      '#theme' => 'umrs1144_rail',
      '#salons' => $salons,
      '#actif' => $actif,
      '#moi' => self::personne(User::load($compte->id()), (int) $compte->id()),
      '#logo' => base_path() . \Drupal::service('extension.list.profile')->getPath('umrs1144') . '/logo.svg',
      '#icones' => self::choixPictogrammes(),
      '#couleurs' => self::COULEURS,
      '#unite' => Unite::peutModifier($compte),
      '#equipe' => Equipe::equipesDe($compte) ? Url::fromRoute('umrs1144.equipes')->toString() : '',
      '#conversations' => self::conversationsPretes(),
      '#attached' => [
        'library' => ['umrs1144/salons'],
        'drupalSettings' => ['umrsSalons' => [
          'jeton' => \Drupal::csrfToken()->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
          'tailleMax' => self::tailleMax(),
          'tailleTexte' => (string) ByteSizeMarkup::create(self::tailleMax()),
          'activite' => Url::fromRoute('umrs1144.activite')->toString(),
          'action' => Url::fromRoute('umrs1144.action', ['action' => 'envoyer'])->toString(),
        ]],
      ],
      '#cache' => ['max-age' => 0],
    ];
  }

  /** Un salon : annonces, discussion, forum, fichiers ou membres. */
  public function salon(Request $requete, $salon = 0): array {
    if (!self::pret()) {
      return ['#markup' => '<p class="salons-vide">Les salons arrivent : la mise à jour de l’intranet se termine. Revenez dans une minute.</p>', '#cache' => ['max-age' => 0]];
    }
    $compte = $this->currentUser();
    if (!(int) $salon) {
      $mes = self::mesSalons((int) $compte->id());
      $salon = $mes ? $mes[0]['id'] : 0;
    }
    $ligne = self::charger((int) $salon);
    if (!$ligne) {
      if ((int) $salon) {
        throw new NotFoundHttpException();
      }
      return ['#markup' => '<p class="salons-vide">Aucun salon pour le moment.</p>', '#cache' => ['max-age' => 0]];
    }
    // Un salon privé reste invisible à qui n'en est pas membre.
    if (!self::peutLire($ligne, $compte)) {
      throw new NotFoundHttpException();
    }
    $vue = in_array($requete->query->get('vue'), self::VUES, TRUE) ? $requete->query->get('vue') : 'discussion';
    $conversation = self::typeConversation($ligne);
    // Pas de forum dans une conversation, pas d'annonces hors du salon de toute l'unité.
    if (($conversation !== '' && $vue === 'forum') || ($vue === 'annonces' && !self::aAnnonces($ligne))) {
      $vue = 'discussion';
    }
    $sujet = NULL;
    if ($conversation === '' && ($id = (int) $requete->query->get('sujet'))) {
      $sujet = self::base()->select('umrs1144_message', 'm')->fields('m')->condition('id', $id)->condition('salon', $ligne->id)
        ->condition('parent', 0)->isNotNull('titre')->execute()->fetchObject();
      if (!$sujet) {
        throw new NotFoundHttpException();
      }
      $vue = 'forum';
    }
    // Une autre discussion du salon : cherchée dans CE salon seulement (sinon 404, sans rien révéler).
    $canal = NULL;
    if (!$sujet && $vue !== 'annonces' && ($id = (int) $requete->query->get('canal'))) {
      $canal = self::canal($ligne, $id);
      if (!$canal) {
        throw new NotFoundHttpException();
      }
      $vue = 'discussion';
    }
    $membre = self::membre($ligne, $compte);
    if ($membre) {
      $this->marquerLu($ligne);
    }
    $membres = $this->membres($ligne);
    $s = self::presenter($ligne);
    $peut = [
      'ecrire' => $membre,
      'historique' => $membre && $conversation === 'p' && self::historiquePret(),
      'notifications' => $membre && self::base()->schema()->fieldExists('umrs1144_membre', 'notifie'),
      'abonne' => isset(self::adhesion((int) $ligne->id, (int) $compte->id())->notifie),
      'annoncer' => self::aAnnonces($ligne) && self::gere($ligne, $compte),
      // Une conversation garde ses participants : pour ajouter quelqu'un, on en ouvre une autre (historique protégé).
      'inviter' => $membre && $ligne->acces !== 'tous' && $conversation === '',
      'rejoindre' => !$membre && $ligne->acces === 'ouvert',
      // Une conversation à deux ne se quitte pas ; un groupe, si.
      'quitter' => $membre && $ligne->acces !== 'tous' && $conversation !== 'p',
      'ecrire_en_prive' => self::conversationsPretes(),
      'gerer' => self::gere($ligne, $compte),
      'supprimer' => self::gere($ligne, $compte) && $ligne->acces !== 'tous',
      'creer_canal' => $membre && self::canauxPrets() && $conversation === '',
      // Renommer : la personne qui a ouvert la discussion (si elle est membre) ou un responsable du salon.
      'regler_canal' => $canal && ((((int) $canal->uid === (int) $compte->id()) && $membre) || self::gere($ligne, $compte)),
      // Supprimer (avec les messages et fichiers des autres) : responsables du salon seulement.
      'supprimer_canal' => $canal && self::gere($ligne, $compte),
    ];
    $lien = fn(array $q = []) => Url::fromRoute('umrs1144.salon', ['salon' => $ligne->id], ['query' => $q])->toString();

    $variables = [
      'salon' => $s + ['membres' => count($membres)],
      'vue' => $vue,
      'sujet' => $sujet ? ['id' => (int) $sujet->id, 'titre' => $sujet->titre] : NULL,
      'canal' => $canal ? ['id' => (int) $canal->id, 'nom' => $canal->nom, 'description' => $canal->description] : NULL,
      'canaux' => array_map(fn($c) => [
        'id' => (int) $c->id,
        'nom' => $c->nom,
        'url' => $lien(['canal' => $c->id]),
        'actif' => $canal && (int) $canal->id === (int) $c->id,
      ], self::canaux($ligne)),
      'membres' => $membres,
      'moi' => (int) $compte->id(),
      'peut' => $peut,
      'liens' => [
        'annonces' => self::aAnnonces($ligne) ? $lien(['vue' => 'annonces']) : NULL,
        'discussion' => $lien(),
        'forum' => $lien(['vue' => 'forum']),
        'fichiers' => $lien(['vue' => 'fichiers']),
        'membres' => $lien(['vue' => 'membres']),
      ],
      'compte_annonces' => (int) self::base()->query("SELECT COUNT(id) FROM {umrs1144_message} WHERE salon = :s AND canal = 'annonces'", [':s' => $ligne->id])->fetchField(),
      'compte_sujets' => (int) self::base()->query('SELECT COUNT(id) FROM {umrs1144_message} WHERE salon = :s AND parent = 0 AND titre IS NOT NULL', [':s' => $ligne->id])->fetchField(),
      'compte_fichiers' => (int) self::base()->query('SELECT COUNT(id) FROM {umrs1144_message} WHERE salon = :s AND fid IS NOT NULL AND id > :limite', [':s' => $ligne->id, ':limite' => self::limiteHistorique($ligne, $compte)])->fetchField(),
      'sujets' => [],
      'fichiers' => [],
      'candidats' => [],
    ];
    if ($vue === 'forum' && !$sujet) {
      $variables['sujets'] = $this->sujets($ligne, $lien);
    }
    if ($vue === 'fichiers') {
      $variables['fichiers'] = $this->fichiers($ligne);
    }
    if ($peut['inviter']) {
      $deja = array_column($membres, 'uid');
      foreach ($this->entityTypeManager()->getStorage('user')->loadByProperties(['status' => 1]) as $uid => $c) {
        if (!in_array((int) $uid, $deja, TRUE) && !self::administration($c)) {
          $variables['candidats'][] = self::personne($c, (int) $uid);
        }
      }
      usort($variables['candidats'], fn($a, $b) => strcasecmp($a['nom'], $b['nom']));
    }

    $reglages = [
      'salon' => (int) $ligne->id,
      'moi' => (int) $compte->id(),
      'peutEcrire' => $membre,
      'reactions' => self::emojis(),
      'groupes' => self::groupesEmojis(),
      'extensions' => self::EXTENSIONS,
    ];
    if ($vue === 'discussion' || $vue === 'annonces' || $sujet) {
      $cle = $sujet ? '' : ($vue === 'annonces' ? 'annonces' : ($canal ? (string) $canal->id : ''));
      $messages = $this->fil($ligne, $sujet ? (int) $sujet->id : 0, $cle);
      $reglages += [
        // Toujours du texte : '', 'annonces' ou l'identifiant d'une discussion (voir cleCanal()).
        'canal' => $cle,
        'sujet' => $sujet ? (int) $sujet->id : 0,
        'flux' => Url::fromRoute('umrs1144.messages')->toString(),
        'mentions' => $membre ? array_values(array_map(fn($m) => $m['nom'], array_filter($membres, fn($m) => $m['uid'] !== (int) $compte->id()))) : [],
        // Affichage seulement : les noms des membres du salon deviennent des pastilles dans les messages.
        'noms' => array_values(array_unique(array_column($membres, 'nom'))),
        'monNom' => self::personne(User::load($compte->id()), (int) $compte->id())['nom'],
        'messages' => $messages,
        'sig' => md5(json_encode($messages)),
      ];
    }
    return [
      '#title' => $s['nom'],
      '#theme' => 'umrs1144_salons',
      '#icones' => self::choixPictogrammes(),
      '#couleurs' => self::COULEURS,
      '#attached' => ['library' => ['umrs1144/salons'], 'drupalSettings' => ['umrsSalons' => $reglages]],
      '#cache' => ['max-age' => 0],
    ] + array_combine(array_map(fn($k) => "#$k", array_keys($variables)), $variables);
  }

  /** Sujets du forum, du plus récemment actif au plus ancien. */
  private function sujets(object $salon, callable $lien): array {
    $base = self::base();
    $lignes = $base->select('umrs1144_message', 'm')->fields('m')->condition('salon', $salon->id)->condition('parent', 0)
      ->isNotNull('titre')->execute()->fetchAllAssoc('id');
    if (!$lignes) {
      return [];
    }
    $reponses = [];
    $requete = $base->select('umrs1144_message', 'm')->fields('m', ['parent'])->condition('parent', array_keys($lignes), 'IN')->groupBy('parent');
    $requete->addExpression('COUNT(id)', 'n');
    $requete->addExpression('MAX(created)', 'derniere');
    foreach ($requete->execute() as $r) {
      $reponses[$r->parent] = $r;
    }
    $comptes = $this->entityTypeManager()->getStorage('user')->loadMultiple(array_unique(array_column($lignes, 'uid')));
    $dates = \Drupal::service('date.formatter');
    $sujets = [];
    foreach ($lignes as $id => $l) {
      $activite = max((int) $l->created, (int) ($reponses[$id]->derniere ?? 0));
      $sujets[] = [
        'titre' => $l->titre,
        'extrait' => mb_strimwidth(preg_replace('/\s+/u', ' ', $l->body), 0, 180, '…'),
        'auteur' => self::personne($comptes[$l->uid] ?? NULL, (int) $l->uid),
        'reponses' => (int) ($reponses[$id]->n ?? 0),
        'activite' => $activite,
        'date' => $dates->format($activite, 'custom', 'd/m/Y à H:i'),
        'url' => $lien(['sujet' => $id]),
      ];
    }
    usort($sujets, fn($a, $b) => $b['activite'] <=> $a['activite']);
    return $sujets;
  }

  /** Fichiers partagés dans le salon, du plus récent au plus ancien. */
  private function fichiers(object $salon): array {
    $lignes = self::base()->select('umrs1144_message', 'm')->fields('m', ['id', 'uid', 'created', 'fid'])->condition('salon', $salon->id)
      ->condition('m.id', self::limiteHistorique($salon, $this->currentUser()), '>')->isNotNull('fid')->orderBy('id', 'DESC')->range(0, 300)->execute()->fetchAll();
    $fichiers = File::loadMultiple(array_map('intval', array_column($lignes, 'fid')));
    $comptes = $this->entityTypeManager()->getStorage('user')->loadMultiple(array_unique(array_column($lignes, 'uid')));
    $dates = \Drupal::service('date.formatter');
    $liste = [];
    foreach ($lignes as $l) {
      if (isset($fichiers[$l->fid])) {
        $liste[] = self::fichier($fichiers[$l->fid]) + [
          'auteur' => self::personne($comptes[$l->uid] ?? NULL, (int) $l->uid)['nom'],
          'date' => $dates->format($l->created, 'custom', 'd/m/Y'),
        ];
      }
    }
    return $liste;
  }

  /** Salons ouverts que chacun peut rejoindre. */
  public function explorer(): array {
    if (!self::pret()) {
      return ['#markup' => '<p class="salons-vide">Les salons arrivent : la mise à jour de l’intranet se termine.</p>', '#cache' => ['max-age' => 0]];
    }
    $moi = (int) $this->currentUser()->id();
    $base = self::base();
    $mes = $base->select('umrs1144_membre', 'm')->fields('m', ['salon'])->condition('uid', $moi)->execute()->fetchCol();
    $requete = $base->select('umrs1144_salon', 's')->fields('s')->condition('acces', 'ouvert')->orderBy('nom');
    $effectifs = $base->query('SELECT salon, COUNT(uid) FROM {umrs1144_membre} GROUP BY salon')->fetchAllKeyed();
    $salons = [];
    foreach ($requete->execute() as $ligne) {
      if (isset($ligne->ferme_apres) && (int) ($activite[$ligne->id] ?? 0) <= (int) $ligne->ferme_apres) {
        continue;
      }
      $salons[] = self::presenter($ligne) + ['membre' => in_array($ligne->id, $mes), 'effectif' => (int) ($effectifs[$ligne->id] ?? 0)];
    }
    return [
      '#theme' => 'umrs1144_explorer',
      '#salons' => $salons,
      '#cache' => ['max-age' => 0],
    ];
  }

  /** État des seuls salons du membre, sans lire le contenu ni acquitter les messages. */
  public function activite(): JsonResponse {
    $nonlus = self::pret() ? self::salonsNonLus((int) $this->currentUser()->id()) : [];
    return new JsonResponse(['nonlus' => (object) $nonlus], 200, ['Cache-Control' => 'private, no-store']);
  }

  /** Le fil ouvert renvoie aussi l’activité du rail dans la même requête. */
  public function flux(Request $requete): JsonResponse {
    $entetes = ['Cache-Control' => 'private, no-store'];
    if (!self::pret()) {
      return new JsonResponse(['erreur' => 'Mise à jour en cours.'], 503, $entetes);
    }
    $salon = self::charger((int) $requete->query->get('salon'));
    if (!$salon || !self::peutLire($salon, $this->currentUser())) {
      return new JsonResponse(['erreur' => 'Salon introuvable.'], 404, $entetes);
    }
    // Un onglet ouvert avant la mise à jour n'envoie pas de canal : c'est la discussion principale.
    $canal = self::cleCanal($salon, $requete->query->get('canal'));
    if ($canal === NULL) {
      return new JsonResponse(['erreur' => 'Discussion introuvable.'], 404, $entetes);
    }
    $q = mb_substr(trim((string) $requete->query->get('q', '')), 0, 100);
    $avant = max(0, (int) $requete->query->get('avant', 0));
    if ($q !== '' && !self::membre($salon, $this->currentUser())) {
      return new JsonResponse(['erreur' => 'Recherche réservée aux membres.'], 403, $entetes);
    }
    $messages = $this->fil($salon, (int) $requete->query->get('sujet'), $canal, $avant, $q);
    $sig = md5(json_encode($messages));
    if (!$avant && $q === '' && self::membre($salon, $this->currentUser())) {
      $this->marquerLu($salon);
    }
    $reponse = ['sig' => $sig, 'nonlus' => (object) self::salonsNonLus((int) $this->currentUser()->id())];
    if ($sig !== (string) $requete->query->get('sig')) {
      $reponse['messages'] = $messages;
    }
    return new JsonResponse($reponse, 200, $entetes);
  }

  // ----------------------------------------------------------------------------------------------- Actions

  /**
   * Point d'entrée des actions (POST avec le jeton anti-falsification de la session).
   */
  public function action(Request $requete, string $action): JsonResponse {
    $actions = [
      'envoyer' => 'envoyer',
      'supprimer' => 'supprimerMessage',
      'reagir' => 'reagir',
      'creer' => 'creer',
      'modifier' => 'modifier',
      'abonner' => 'notifications',
      'desabonner' => 'notifications',
      'inviter' => 'inviter',
      'rejoindre' => 'rejoindre',
      'quitter' => 'quitter',
      'supprimer-salon' => 'supprimerSalon',
      'creer-canal' => 'creerCanal',
      'modifier-canal' => 'modifierCanal',
      'supprimer-canal' => 'supprimerCanal',
      'personnes' => 'personnes',
      'conversation' => 'ouvrirConversation',
      'fermer-conversation' => 'rangerConversation',
      'effacer-historique' => 'rangerConversation',
    ];
    if (!isset($actions[$action])) {
      return new JsonResponse(['erreur' => 'Action inconnue.'], 404);
    }
    if (!self::pret()) {
      return new JsonResponse(['erreur' => 'Mise à jour de l’intranet en cours : réessayez dans une minute.'], 503);
    }
    // Envoi plus gros que post_max_size : PHP a vidé toute la requête, le salon même est inconnu.
    if (!$requete->request->count() && !$requete->files->count() && (int) $requete->server->get('CONTENT_LENGTH') > 0) {
      return new JsonResponse(['erreur' => 'Fichier trop volumineux : ' . ByteSizeMarkup::create(self::tailleMax()) . ' au plus.'], 413);
    }
    try {
      return new JsonResponse(['ok' => TRUE] + $this->{$actions[$action]}($requete), 200, ['Cache-Control' => 'no-store']);
    }
    catch (\DomainException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 403);
    }
    catch (\InvalidArgumentException $e) {
      return new JsonResponse(['erreur' => $e->getMessage()], 400);
    }
  }

  /** Salon désigné par la requête, s'il est lisible. */
  private function salonDemande(Request $requete): object {
    $salon = self::charger((int) $requete->request->get('salon'));
    if (!$salon || !self::peutLire($salon, $this->currentUser())) {
      throw new \DomainException('Salon introuvable.');
    }
    return $salon;
  }

  /** Préférence personnelle, liée à l’adhésion et supprimée quand on quitte le salon. */
  private function notifications(Request $requete): array {
    $salon = $this->salonDemande($requete);
    $uid = (int) $this->currentUser()->id();
    if (!self::adhesion((int) $salon->id, $uid)) {
      throw new \DomainException('Rejoignez le salon pour recevoir ses notifications.');
    }
    $abonner = $requete->attributes->get('action') === 'abonner';
    $maj = self::base()->update('umrs1144_membre')->condition('salon', $salon->id)->condition('uid', $uid);
    if ($abonner) {
      $maj->isNull('notifie')->fields(['notifie' => self::dernierMessage((int) $salon->id)]);
    }
    else {
      $maj->fields(['notifie' => NULL]);
    }
    $maj->execute();
    return [];
  }

  private function messageDemande(Request $requete): object {
    $message = self::base()->select('umrs1144_message', 'm')->fields('m')->condition('id', (int) $requete->request->get('message'))->execute()->fetchObject();
    $salon = $message ? self::charger((int) $message->salon) : NULL;
    if (!$salon || (int) $message->id <= self::limiteHistorique($salon, $this->currentUser())) {
      throw new \InvalidArgumentException('Ce message n’existe plus.');
    }
    return $message;
  }

  private function envoyer(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if (!self::membre($salon, $this->currentUser())) {
      throw new \DomainException('Rejoignez le salon pour écrire.');
    }
    $texte = trim(str_replace("\r\n", "\n", (string) $requete->request->get('texte', '')));
    $titre = trim(preg_replace('/\s+/u', ' ', (string) $requete->request->get('titre', '')));
    $parent = (int) $requete->request->get('parent', 0);
    $piece = $requete->files->get('fichier');
    $canal = self::cleCanal($salon, $requete->request->get('canal'));
    if ($canal === NULL) {
      throw new \InvalidArgumentException('Cette discussion n’existe plus.');
    }
    if ($canal === 'annonces') {
      if (!self::gere($salon, $this->currentUser())) {
        throw new \DomainException('Seuls les gestionnaires de l’intranet publient des annonces.');
      }
      $titre = '';
      $parent = 0;
    }
    if (mb_strlen($texte) > 4000) {
      throw new \InvalidArgumentException('Message trop long : 4 000 caractères au plus.');
    }
    if ($texte === '' && !$piece) {
      throw new \InvalidArgumentException('Écrivez un message ou joignez un fichier.');
    }
    if (self::typeConversation($salon) !== '' && ($titre !== '' || $parent)) {
      throw new \InvalidArgumentException('Une conversation privée n’a pas de forum.');
    }
    if ($titre !== '') {
      if (mb_strlen($titre) > 150) {
        throw new \InvalidArgumentException('Titre trop long : 150 caractères au plus.');
      }
      $parent = 0;
    }
    if ($parent) {
      $existe = self::base()->select('umrs1144_message', 'm')->fields('m', ['id'])->condition('id', $parent)
        ->condition('salon', $salon->id)->condition('parent', 0)->isNotNull('titre')->execute()->fetchField();
      if (!$existe) {
        throw new \InvalidArgumentException('Ce sujet n’existe plus.');
      }
    }
    // Les sujets du forum et leurs réponses restent dans la discussion principale.
    if ($titre !== '' || $parent) {
      $canal = '';
    }
    $fichier = $piece ? $this->deposer($piece, (int) $salon->id) : NULL;
    $champs = [
      'uid' => $this->currentUser()->id(),
      'created' => \Drupal::time()->getRequestTime(),
      'body' => $texte,
      'salon' => $salon->id,
      'parent' => $parent,
      'canal' => $canal,
      'titre' => $titre === '' ? NULL : $titre,
      'fid' => $fichier?->id(),
    ];
    $id = self::base()->insert('umrs1144_message')->fields($champs)->execute();
    if ($fichier) {
      \Drupal::service('file.usage')->add($fichier, 'umrs1144', 'umrs1144_message', $id);
    }
    $this->marquerLu($salon);
    if (str_contains($texte, '@')) {
      $this->notifierMentions($salon, $texte);
    }
    return [
      'id' => (int) $id,
      'url' => $titre !== '' ? Url::fromRoute('umrs1144.salon', ['salon' => $salon->id], ['query' => ['sujet' => $id]])->toString() : NULL,
    ];
  }

  /** Une notification par personne, sans transmettre le texte ou le nom du salon. */
  private function notifierMentions(object $salon, string $texte): void {
    $noms = [];
    foreach ($this->membres($salon) as $m) {
      $noms[mb_strtolower($m['nom'])][] = $m['uid'];
    }
    uksort($noms, fn($a, $b) => strlen($b) <=> strlen($a));
    $texte = mb_strtolower($texte);
    foreach ($noms as $nom => $ids) {
      $motif = '/(?<![\pL\pN._-])@' . preg_quote((string) $nom, '/') . '(?=$|[\s,;:!?.)])/u';
      $texte = preg_replace($motif, ' ', $texte, -1, $nombre);
      if (!$nombre || count($ids) !== 1 || $ids[0] === (int) $this->currentUser()->id()) {
        continue;
      }
      $u = User::load($ids[0]);
      if (!$u?->isActive() || !$u->getEmail() || !self::membre($salon, $u) || !self::peutLire($salon, $u)) {
        continue;
      }
      $cle = $this->currentUser()->id() . ':' . $u->id();
      if (\Drupal::flood()->isAllowed('umrs1144.mention', 10, 600, $cle)) {
        \Drupal::flood()->register('umrs1144.mention', 600, $cle);
        \Drupal::service('plugin.manager.mail')->mail('umrs1144', 'mention', $u->getEmail(),
          $u->getPreferredLangcode(), ['salon' => (int) $salon->id]);
      }
    }
  }

  /** Range une pièce jointe dans le stockage privé et la rend permanente. */
  private function deposer($piece, int $salon): File {
    $max = self::tailleMax();
    if (!$piece instanceof UploadedFile || !$piece->isValid()) {
      throw new \InvalidArgumentException('Le fichier n’a pas pu être reçu (' . ByteSizeMarkup::create($max) . ' au plus).');
    }
    $nom = mb_substr(basename($piece->getClientOriginalName()), 0, 200);
    $ext = mb_strtolower(pathinfo($nom, PATHINFO_EXTENSION));
    if (!in_array($ext, self::EXTENSIONS, TRUE)) {
      throw new \InvalidArgumentException('Format non accepté. Formats possibles : ' . implode(', ', self::EXTENSIONS) . '.');
    }
    if ($piece->getSize() > $max) {
      throw new \InvalidArgumentException('Fichier trop volumineux : ' . ByteSizeMarkup::create($max) . ' au plus.');
    }
    $systeme = \Drupal::service('file_system');
    $dossier = 'private://salons/' . $salon;
    $systeme->prepareDirectory($dossier, FileSystemInterface::CREATE_DIRECTORY | FileSystemInterface::MODIFY_PERMISSIONS);
    // Nom sur le disque : lettres sans accents, chiffres et tirets, puis l'extension contrôlée.
    $racine = preg_replace('/[^A-Za-z0-9_-]+/', '-', \Drupal::transliteration()->transliterate(pathinfo($nom, PATHINFO_FILENAME), 'fr'));
    $racine = trim(substr($racine, 0, 80), '-') ?: 'fichier';
    $uri = $systeme->getDestinationFilename("$dossier/$racine.$ext", FileExists::Rename);
    if (!$uri || !$systeme->moveUploadedFile($piece->getRealPath(), $uri)) {
      throw new \InvalidArgumentException('Le fichier n’a pas pu être enregistré.');
    }
    $systeme->chmod($uri);
    $fichier = File::create([
      'uri' => $uri,
      'filename' => $nom,
      'filemime' => \Drupal::service('file.mime_type.guesser')->guessMimeType($uri),
      'uid' => $this->currentUser()->id(),
    ]);
    $fichier->setPermanent();
    $fichier->save();
    return $fichier;
  }

  /** Efface des messages, leurs réactions et leurs fichiers. */
  private static function effacer(array $ids): void {
    if (!$ids) {
      return;
    }
    $base = self::base();
    $fids = $base->select('umrs1144_message', 'm')->fields('m', ['fid'])->condition('id', $ids, 'IN')->isNotNull('fid')->execute()->fetchCol();
    foreach (File::loadMultiple($fids) as $fichier) {
      \Drupal::service('file.usage')->delete($fichier, 'umrs1144', NULL, NULL, 0);
      $fichier->delete();
    }
    $base->delete('umrs1144_reaction')->condition('message', $ids, 'IN')->execute();
    $base->delete('umrs1144_message')->condition('id', $ids, 'IN')->execute();
  }

  private function supprimerMessage(Request $requete): array {
    $message = $this->messageDemande($requete);
    $salon = self::charger((int) $message->salon);
    if (!$salon || ((int) $message->uid !== (int) $this->currentUser()->id() && !self::gere($salon, $this->currentUser()))) {
      throw new \DomainException('Vous ne pouvez pas supprimer ce message.');
    }
    $ids = [(int) $message->id];
    // Supprimer un sujet de forum supprime aussi ses réponses.
    if ($message->titre !== NULL) {
      $ids = array_merge($ids, self::base()->select('umrs1144_message', 'm')->fields('m', ['id'])->condition('parent', $message->id)->execute()->fetchCol());
    }
    self::effacer($ids);
    return ['url' => $message->titre !== NULL ? Url::fromRoute('umrs1144.salon', ['salon' => $salon->id], ['query' => ['vue' => 'forum']])->toString() : NULL];
  }

  private function reagir(Request $requete): array {
    $message = $this->messageDemande($requete);
    $salon = self::charger((int) $message->salon);
    if (!$salon || !self::membre($salon, $this->currentUser())) {
      throw new \DomainException('Rejoignez le salon pour réagir.');
    }
    $rang = (int) $requete->request->get('rang', -1);
    if (!isset(self::emojis()[$rang])) {
      throw new \InvalidArgumentException('Réaction inconnue.');
    }
    $cle = ['message' => (int) $message->id, 'uid' => (int) $this->currentUser()->id(), 'emoji' => $rang];
    $supprimees = self::base()->delete('umrs1144_reaction')->condition('message', $cle['message'])
      ->condition('uid', $cle['uid'])->condition('emoji', $rang)->execute();
    if (!$supprimees) {
      self::base()->insert('umrs1144_reaction')->fields($cle)->execute();
    }
    return [];
  }

  /** Nom et description d'une discussion, lus dans le formulaire et contrôlés ($sauf : discussion renommée). */
  private function champsCanal(Request $requete, object $salon, int $sauf = 0): array {
    $nom = ltrim(trim(preg_replace('/\s+/u', ' ', (string) $requete->request->get('nom', ''))), '# ');
    $description = trim(preg_replace('/\s+/u', ' ', (string) $requete->request->get('description', '')));
    if ($nom === '' || mb_strlen($nom) > self::NOM_CANAL) {
      throw new \InvalidArgumentException('Donnez à la discussion un nom de 1 à ' . self::NOM_CANAL . ' caractères.');
    }
    if (mb_strlen($description) > 200) {
      throw new \InvalidArgumentException('Description trop longue : 200 caractères au plus.');
    }
    $pris = ['discussion'];
    foreach (self::canaux($salon) as $c) {
      if ((int) $c->id !== $sauf) {
        $pris[] = mb_strtolower($c->nom);
      }
    }
    if (in_array(mb_strtolower($nom), $pris, TRUE)) {
      throw new \InvalidArgumentException('Une discussion porte déjà ce nom dans ce salon.');
    }
    return ['nom' => $nom, 'description' => $description];
  }

  /** Discussion désignée par la requête, cherchée dans le salon désigné. */
  private function canalDemande(Request $requete, object $salon): object {
    $canal = self::canal($salon, (int) $requete->request->get('canal'));
    if (!$canal) {
      throw new \InvalidArgumentException('Cette discussion n’existe plus.');
    }
    return $canal;
  }

  /** Ouvrir une discussion dans un salon : tout membre du salon. */
  private function creerCanal(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if (!self::membre($salon, $this->currentUser())) {
      throw new \DomainException('Rejoignez le salon pour y ouvrir une discussion.');
    }
    if (self::typeConversation($salon) !== '') {
      throw new \DomainException('Une conversation privée n’a qu’un seul fil.');
    }
    if (!self::canauxPrets()) {
      throw new \DomainException('Mise à jour de l’intranet en cours : réessayez dans une minute.');
    }
    if (count(self::canaux($salon)) >= self::CANAUX_MAX) {
      throw new \InvalidArgumentException('Ce salon compte déjà ' . self::CANAUX_MAX . ' discussions.');
    }
    $id = self::base()->insert('umrs1144_canal')->fields($this->champsCanal($requete, $salon) + [
      'salon' => $salon->id,
      'uid' => $this->currentUser()->id(),
      'created' => \Drupal::time()->getRequestTime(),
    ])->execute();
    return ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id], ['query' => ['canal' => $id]])->toString()];
  }

  /** Renommer une discussion : la personne qui l'a ouverte (si elle est membre) ou un responsable du salon. */
  private function modifierCanal(Request $requete): array {
    $salon = $this->salonDemande($requete);
    $canal = $this->canalDemande($requete, $salon);
    $compte = $this->currentUser();
    $auteur = (int) $canal->uid === (int) $compte->id() && self::membre($salon, $compte);
    if (!$auteur && !self::gere($salon, $compte)) {
      throw new \DomainException('Seuls la personne qui a ouvert cette discussion et les responsables du salon peuvent la modifier.');
    }
    self::base()->update('umrs1144_canal')->fields($this->champsCanal($requete, $salon, (int) $canal->id))->condition('id', $canal->id)->execute();
    return ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id], ['query' => ['canal' => $canal->id]])->toString()];
  }

  /** Supprimer une discussion avec ses messages et ses fichiers : responsables du salon seulement. */
  private function supprimerCanal(Request $requete): array {
    $salon = $this->salonDemande($requete);
    $canal = $this->canalDemande($requete, $salon);
    if (!self::gere($salon, $this->currentUser())) {
      throw new \DomainException('Seuls les responsables du salon peuvent supprimer une discussion.');
    }
    self::effacer(self::base()->select('umrs1144_message', 'm')->fields('m', ['id'])
      ->condition('salon', $salon->id)->condition('canal', (string) $canal->id)->execute()->fetchCol());
    self::base()->delete('umrs1144_canal')->condition('id', $canal->id)->execute();
    return ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id])->toString()];
  }

  /** Nom, description, icône, teinte et accès lus dans le formulaire d'un salon. */
  private function champsSalon(Request $requete): array {
    $p = $requete->request;
    $nom = trim(preg_replace('/\s+/u', ' ', (string) $p->get('nom', '')));
    if ($nom === '' || mb_strlen($nom) > 60) {
      throw new \InvalidArgumentException('Donnez au salon un nom de 1 à 60 caractères.');
    }
    $description = trim(preg_replace('/\s+/u', ' ', (string) $p->get('description', '')));
    if (mb_strlen($description) > 200) {
      throw new \InvalidArgumentException('Description trop longue : 200 caractères au plus.');
    }
    $icone = (string) $p->get('icone', '');
    $couleur = (string) $p->get('couleur', '');
    return [
      'nom' => $nom,
      'description' => $description,
      'icone' => isset(self::PICTOGRAMMES[$icone]) ? $icone : '',
      'couleur' => in_array($couleur, self::COULEURS, TRUE) ? $couleur : self::COULEURS[0],
      'acces' => $p->get('acces') === 'prive' ? 'prive' : 'ouvert',
    ];
  }

  private function creer(Request $requete): array {
    $champs = $this->champsSalon($requete);
    $base = self::base();
    $uid = (int) $this->currentUser()->id();
    $id = $base->insert('umrs1144_salon')->fields($champs + ['uid' => $uid, 'created' => time()])->execute();
    $base->insert('umrs1144_membre')->fields(['salon' => $id, 'uid' => $uid, 'role' => 'admin', 'lu' => self::dernierMessage(), 'rejoint' => time()])->execute();
    return ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $id], ['query' => $champs['acces'] === 'prive' ? ['inviter' => 1] : []])->toString()];
  }

  private function modifier(Request $requete): array {
    $salon = $this->salonDemande($requete);
    // Sans ce refus, le formulaire d'un salon pourrait rendre une conversation « ouverte » à tous.
    if (self::typeConversation($salon) !== '') {
      throw new \DomainException('Une conversation privée ne se modifie pas.');
    }
    if (!self::gere($salon, $this->currentUser())) {
      throw new \DomainException('Seuls les responsables du salon peuvent le modifier.');
    }
    $champs = $this->champsSalon($requete);
    if ($salon->acces === 'tous') {
      $champs['acces'] = 'tous';
    }
    self::base()->update('umrs1144_salon')->fields($champs)->condition('id', $salon->id)->execute();
    return [];
  }

  private function inviter(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if (self::typeConversation($salon) !== '') {
      throw new \DomainException('Pour ajouter quelqu’un, ouvrez une nouvelle conversation avec toutes ces personnes.');
    }
    if ($salon->acces === 'tous' || !self::membre($salon, $this->currentUser())) {
      throw new \DomainException('Seuls les membres du salon peuvent inviter.');
    }
    $uids = array_slice(array_unique(array_map('intval', $requete->request->all('uids'))), 0, 500);
    $ajouts = 0;
    // Seules les nouvelles publications postérieures à l’invitation déclenchent le point.
    $dernier = self::dernierMessage((int) $salon->id);
    foreach ($this->entityTypeManager()->getStorage('user')->loadMultiple($uids) as $compte) {
      if ($compte->isActive() && !self::adhesion((int) $salon->id, (int) $compte->id())) {
        self::base()->merge('umrs1144_membre')->keys(['salon' => $salon->id, 'uid' => $compte->id()])
          ->insertFields(['salon' => $salon->id, 'uid' => $compte->id(), 'role' => 'membre', 'lu' => $dernier, 'rejoint' => time()])->execute();
        $ajouts++;
      }
    }
    if (!$ajouts) {
      throw new \InvalidArgumentException('Choisissez au moins une personne.');
    }
    return ['n' => $ajouts, 'url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id])->toString()];
  }

  private function rejoindre(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if ($salon->acces !== 'ouvert') {
      throw new \DomainException('Ce salon est sur invitation.');
    }
    self::base()->merge('umrs1144_membre')->keys(['salon' => $salon->id, 'uid' => $this->currentUser()->id()])
      ->insertFields(['salon' => $salon->id, 'uid' => $this->currentUser()->id(), 'role' => 'membre', 'lu' => self::dernierMessage((int) $salon->id), 'rejoint' => time()])
      ->execute();
    return ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $salon->id])->toString()];
  }

  private function quitter(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if ($salon->acces === 'tous') {
      throw new \DomainException('On ne quitte pas le salon de toute l’unité.');
    }
    if (self::typeConversation($salon) === 'p') {
      throw new \DomainException('Une conversation à deux ne se quitte pas.');
    }
    $base = self::base();
    $base->delete('umrs1144_membre')->condition('salon', $salon->id)->condition('uid', $this->currentUser()->id())->execute();
    // Un salon privé sans aucun membre ne serait plus jamais lisible : il disparaît avec ses messages et ses fichiers.
    $restants = (int) $base->query('SELECT COUNT(uid) FROM {umrs1144_membre} WHERE salon = :s', [':s' => $salon->id])->fetchField();
    if (!$restants && $salon->acces === 'prive') {
      self::supprimerTout((int) $salon->id);
      return ['url' => Url::fromRoute('umrs1144.discussion')->toString()];
    }
    // Un salon garde toujours un responsable : le membre le plus ancien prend le relais (pas dans une conversation).
    $admins = self::typeConversation($salon) !== '' ? 1 : $base->query("SELECT COUNT(uid) FROM {umrs1144_membre} WHERE salon = :s AND role = 'admin'", [':s' => $salon->id])->fetchField();
    if (!$admins) {
      $suivant = $base->query('SELECT uid FROM {umrs1144_membre} WHERE salon = :s ORDER BY rejoint, uid', [':s' => $salon->id])->fetchField();
      if ($suivant) {
        $base->update('umrs1144_membre')->fields(['role' => 'admin'])->condition('salon', $salon->id)->condition('uid', $suivant)->execute();
      }
    }
    return ['url' => Url::fromRoute('umrs1144.discussion')->toString()];
  }

  private function supprimerSalon(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if ($salon->acces === 'tous' || !self::gere($salon, $this->currentUser())) {
      throw new \DomainException('Seuls les responsables du salon peuvent le supprimer.');
    }
    self::supprimerTout((int) $salon->id);
    return ['url' => Url::fromRoute('umrs1144.discussion')->toString()];
  }

  /** La fermeture et l’effacement s’appliquent uniquement à la personne connectée. */
  private function rangerConversation(Request $requete): array {
    $salon = $this->salonDemande($requete);
    if (self::typeConversation($salon) !== 'p' || !self::historiquePret()) {
      throw new \DomainException('Cette action est réservée aux conversations à deux.');
    }
    $dernier = max(self::dernierMessage((int) $salon->id), self::limiteHistorique($salon, $this->currentUser()));
    $maj = self::base()->update('umrs1144_membre')
      ->condition('salon', $salon->id)->condition('uid', $this->currentUser()->id());
    $champs = ['ferme_apres' => $dernier];
    if ($requete->attributes->get('action') === 'effacer-historique') {
      $champs['efface_jusque'] = $dernier;
      $maj->condition('efface_jusque', $dernier, '<=');
    }
    $maj->fields($champs)->execute();
    self::base()->update('umrs1144_membre')->fields(['lu' => $dernier])
      ->condition('salon', $salon->id)->condition('uid', $this->currentUser()->id())->condition('lu', $dernier, '<')->execute();
    return ['url' => Url::fromRoute('umrs1144.discussion')->toString()];
  }

  /** Personnes avec qui ouvrir une conversation : les comptes actifs, sauf soi (chargées à l'ouverture de la fenêtre). */
  private function personnes(Request $requete): array {
    $moi = (int) $this->currentUser()->id();
    $liste = [];
    foreach ($this->entityTypeManager()->getStorage('user')->loadByProperties(['status' => 1]) as $uid => $compte) {
      if ((int) $uid > 0 && (int) $uid !== $moi) {
        $p = self::personne($compte, (int) $uid);
        $liste[] = ['uid' => $p['uid'], 'nom' => $p['nom'], 'initiales' => $p['initiales'], 'couleur' => $p['couleur']];
      }
    }
    usort($liste, fn($a, $b) => strcasecmp($a['nom'], $b['nom']));
    return ['personnes' => $liste];
  }

  /**
   * Ouvre une conversation privée avec une ou plusieurs personnes.
   *
   * À deux, elle est unique : la rouvrir ramène à la même (clé « p:petit-grand », index unique en base).
   * En groupe, chaque ouverture crée un groupe aux participants fixes : pour ajouter quelqu'un, on en ouvre un autre,
   * si bien que personne ne découvre un historique écrit sans lui. Tous les participants ont le rôle « membre ».
   */
  private function ouvrirConversation(Request $requete): array {
    if (!self::conversationsPretes()) {
      throw new \DomainException('Mise à jour de l’intranet en cours : réessayez dans une minute.');
    }
    $moi = (int) $this->currentUser()->id();
    $uids = array_values(array_unique(array_filter(array_map('intval', $requete->request->all('uids')), fn($u) => $u > 0 && $u !== $moi)));
    if (!$uids) {
      throw new \InvalidArgumentException('Choisissez au moins une personne.');
    }
    if (count($uids) > 49) {
      throw new \InvalidArgumentException('Une conversation réunit 50 personnes au plus : créez plutôt un salon privé.');
    }
    $comptes = array_filter($this->entityTypeManager()->getStorage('user')->loadMultiple($uids), fn($c) => $c->isActive());
    if (count($comptes) !== count($uids)) {
      throw new \InvalidArgumentException('Une des personnes choisies n’a pas de compte actif.');
    }
    $nom = trim(preg_replace('/\s+/u', ' ', (string) $requete->request->get('nom', '')));
    if (mb_strlen($nom) > 60) {
      throw new \InvalidArgumentException('Nom trop long : 60 caractères au plus.');
    }
    $tous = array_merge([$moi], $uids);
    sort($tous);
    $deux = count($tous) === 2;
    $cle = $deux ? 'p:' . implode('-', $tous) : 'g:' . bin2hex(random_bytes(12));
    $base = self::base();
    $lien = fn($id) => ['url' => Url::fromRoute('umrs1144.salon', ['salon' => $id])->toString()];
    $existante = fn() => $base->query('SELECT id FROM {umrs1144_salon} WHERE conversation = :c', [':c' => $cle])->fetchField();
    if ($deux && ($id = $existante())) {
      if (self::historiquePret()) {
        $base->update('umrs1144_membre')->fields(['ferme_apres' => NULL])->condition('salon', $id)->condition('uid', $moi)->execute();
      }
      return $lien($id);
    }
    try {
      $id = (int) $base->insert('umrs1144_salon')->fields([
        'nom' => $deux ? '' : $nom, 'description' => '', 'icone' => '', 'couleur' => self::COULEURS[0],
        'acces' => 'prive', 'conversation' => $cle, 'uid' => $moi, 'created' => time(),
      ])->execute();
    }
    catch (\Drupal\Core\Database\IntegrityConstraintViolationException $e) {
      // Ouverte au même instant par l'autre personne : c'est la même conversation.
      return $lien($existante());
    }
    $insertion = $base->insert('umrs1144_membre')->fields(['salon', 'uid', 'role', 'lu', 'rejoint']);
    foreach ($tous as $uid) {
      $insertion->values([$id, $uid, 'membre', 0, time()]);
    }
    $insertion->execute();
    return $lien($id);
  }

  /** Supprime un salon avec ses messages, ses fichiers et ses membres. */
  public static function supprimerTout(int $salon): void {
    $base = self::base();
    self::effacer($base->select('umrs1144_message', 'm')->fields('m', ['id'])->condition('salon', $salon)->execute()->fetchCol());
    $base->delete('umrs1144_membre')->condition('salon', $salon)->execute();
    if (self::canauxPrets()) {
      $base->delete('umrs1144_canal')->condition('salon', $salon)->execute();
    }
    $base->delete('umrs1144_salon')->condition('id', $salon)->execute();
  }

}
