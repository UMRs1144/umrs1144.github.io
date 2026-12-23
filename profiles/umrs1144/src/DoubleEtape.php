<?php

namespace Drupal\umrs1144;

use Drupal\Core\Site\Settings;
use Drupal\umrs1144\Controller\Equipe;
use Drupal\user\Entity\User;
use Drupal\user\UserInterface;
use Symfony\Component\HttpFoundation\Request;

/** Les préférences sont séparées des comptes et des sessions Drupal existantes. */
final class DoubleEtape {

  const ATTENTE = 'umrs1144.verification';
  const RAPPEL = 'umrs1144.rappel';
  const APPAREIL = '__Host-umrs1144-verification';
  const DELAI = 30 * 86400;

  public static function regler() {
    return \Drupal::keyValue('umrs1144.connexion');
  }

  public static function temporaire() {
    return \Drupal::service('keyvalue.expirable')->get('umrs1144.connexion');
  }

  public static function privilegie(UserInterface $u): bool {
    return $u->hasPermission('administer users') || $u->hasPermission('administer site configuration')
      || $u->hasRole('gestionnaire') || $u->hasRole('administrator') || (bool) Equipe::equipesDe($u);
  }

  /** À l’installation pour les habilitations existantes, à la connexion pour une nouvelle habilitation. */
  public static function limite(UserInterface $u): ?int {
    if (!self::privilegie($u)) {
      return NULL;
    }
    $cle = 'delai.' . $u->id();
    $stock = self::regler();
    if (!$stock->has($cle)) {
      $stock->setIfNotExists($cle, time() + self::DELAI);
    }
    return (int) $stock->get($cle);
  }

  public static function options(UserInterface $u): array {
    return self::regler()->get($u->id(), []);
  }

  public static function methode(UserInterface $u): ?string {
    $choix = self::options($u);
    if (!empty($choix['methode'])) {
      return $choix['methode'];
    }
    $limite = self::limite($u);
    return $limite !== NULL && $limite <= time() ? 'courriel' : NULL;
  }

  private static function signer(string $texte): string {
    return hash_hmac('sha256', $texte, Settings::getHashSalt());
  }

  public static function empreinte(UserInterface $u): string {
    return self::signer(serialize([$u->id(), $u->getEmail(), $u->getPassword(), self::options($u)['version'] ?? '']));
  }

  public static function jeton(UserInterface $u, int $fin): string {
    return $fin . '.' . self::signer('appareil:' . self::empreinte($u) . ':' . $fin);
  }

  public static function reconnu(UserInterface $u, Request $r): bool {
    $valeur = (string) $r->cookies->get(self::APPAREIL);
    // Le point sépare deux champs. Convertir le tout peut faire interpréter
    // la suite comme une décimale ou un exposant et changer la date.
    $fin = (int) explode('.', $valeur, 2)[0];
    return $fin > time() && $fin <= time() + Connexion::DUREE && hash_equals(self::jeton($u, $fin), $valeur);
  }

  public static function necessaire(UserInterface $u, Request $r): bool {
    return self::methode($u) && !self::reconnu($u, $r);
  }

  public static function memoriser(UserInterface $u): void {
    $fin = time() + Connexion::DUREE;
    setcookie(self::APPAREIL, self::jeton($u, $fin), [
      'expires' => $fin, 'path' => '/', 'secure' => TRUE, 'httponly' => TRUE, 'samesite' => 'Lax',
    ]);
  }

  /** 160 bits, encodés en base 32 pour la saisie manuelle dans une application. */
  public static function secret(): string {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $secret = '';
    for ($i = 0; $i < 32; $i++) {
      $secret .= $alphabet[random_int(0, 31)];
    }
    return $secret;
  }

  public static function chiffrer(string $secret): string {
    $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
    return base64_encode($nonce . sodium_crypto_secretbox($secret, $nonce, hex2bin(self::signer('totp'))));
  }

  public static function dechiffrer(string $valeur): string {
    $octets = base64_decode($valeur, TRUE);
    $n = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
    return strlen($octets) < $n + SODIUM_CRYPTO_SECRETBOX_MACBYTES ? '' :
      (string) sodium_crypto_secretbox_open(substr($octets, $n), substr($octets, 0, $n), hex2bin(self::signer('totp')));
  }

  /** RFC 6238, SHA-1, six chiffres, pas de 30 secondes. */
  public static function code(string $secret, int $pas): string {
    if (!preg_match('/^[A-Z2-7]{32}$/D', $secret)) {
      throw new \InvalidArgumentException('Clé incorrecte.');
    }
    $bits = '';
    foreach (str_split($secret) as $lettre) {
      $bits .= sprintf('%05b', strpos('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', $lettre));
    }
    $cle = implode('', array_map(fn($bloc) => chr(bindec($bloc)), str_split($bits, 8)));
    $h = hash_hmac('sha1', pack('J', $pas), $cle, TRUE);
    $valeur = unpack('N', substr($h, ord($h[19]) & 15, 4))[1] & 0x7fffffff;
    return sprintf('%06d', $valeur % 1000000);
  }

  public static function verifierAppli(string $cle, string $code): bool {
    if (!$cle) {
      return FALSE;
    }
    $maintenant = intdiv(time(), 30);
    foreach ([$maintenant, $maintenant - 1, $maintenant + 1] as $pas) {
      if (hash_equals(self::code($cle, $pas), $code)) {
        return self::temporaire()->setWithExpireIfNotExists('pas.' . self::signer($cle . $pas), 1, 120);
      }
    }
    return FALSE;
  }

  public static function tentative(string $nom, UserInterface $u, int $nombre = 6): bool {
    $flood = \Drupal::flood();
    $cle = (string) $u->id();
    if (!$flood->isAllowed('umrs1144.' . $nom, $nombre, 600, $cle)) {
      return FALSE;
    }
    $flood->register('umrs1144.' . $nom, 600, $cle);
    return TRUE;
  }

  public static function envoyer(UserInterface $u, string $id): bool {
    if (!$u->getEmail() || !self::tentative('envoi', $u, 4)) {
      return FALSE;
    }
    $code = sprintf('%06d', random_int(0, 999999));
    self::temporaire()->setWithExpire('mail.' . $id, self::signer($id . $code), 600);
    $mail = \Drupal::service('plugin.manager.mail')->mail('umrs1144', 'verification', $u->getEmail(),
      $u->getPreferredLangcode(), ['code' => $code]);
    return !empty($mail['result']);
  }

  public static function commencer(UserInterface $u, Request $r, array $retour = []): void {
    $id = bin2hex(random_bytes(24));
    $session = $r->getSession();
    $session->migrate(TRUE);
    $methode = self::methode($u);
    $session->set(self::ATTENTE, [
      'uid' => $u->id(), 'id' => $id, 'fin' => time() + 600, 'preuve' => self::empreinte($u),
      'methode' => $methode, 'longue' => Connexion::memorisee($r), 'retour' => $retour,
    ]);
    $r->query->remove('destination');
    if ($methode === 'courriel' && !self::envoyer($u, $id)) {
      \Drupal::messenger()->addWarning('Envoi indisponible. Utilisez un code de secours ou recommencez dans dix minutes.');
    }
  }

  public static function enAttente(array $demande): ?UserInterface {
    if (($demande['fin'] ?? 0) <= time()) {
      return NULL;
    }
    $u = User::load($demande['uid']);
    return $u && $u->isActive() && hash_equals(self::empreinte($u), $demande['preuve'])
      && self::methode($u) === $demande['methode'] ? $u : NULL;
  }

  public static function secours(UserInterface $u, int $nombre = 8): array {
    $liste = [];
    $prefixe = 'secours.' . $u->id() . '.';
    for ($i = 0; $i < $nombre; $i++) {
      $code = bin2hex(random_bytes(10));
      self::regler()->set($prefixe . self::signer($code), self::empreinte($u));
      $liste[] = $code;
    }
    return $liste;
  }

  /** Supprime les empreintes des anciens codes, sans toucher aux sessions. */
  public static function oublier(int $uid): void {
    $stock = self::regler();
    foreach ($stock->getAllKeys() as $cle) {
      if (str_starts_with((string) $cle, 'secours.' . $uid . '.')) {
        $stock->delete($cle);
      }
    }
  }

  public static function changer(UserInterface $u, ?string $methode, string $secret = ''): void {
    self::oublier((int) $u->id());
    self::regler()->set($u->id(), ['methode' => $methode, 'version' => bin2hex(random_bytes(16)),
      'secret' => $secret ? self::chiffrer($secret) : '']);
  }

  public static function verifier(UserInterface $u, string $id, string $code, ?string $methode = NULL): bool {
    if (!self::tentative('verification', $u)) {
      return FALSE;
    }
    $verrou = 'umrs1144.verification.' . $u->id();
    if (!\Drupal::lock()->acquire($verrou, 10)) {
      return FALSE;
    }
    try {
      $stock = self::temporaire();
      if ($stock->has('utilise.' . $id)) {
        return FALSE;
      }
      $secours = 'secours.' . $u->id() . '.' . self::signer(strtolower($code));
      $valide = FALSE;
      if (hash_equals(self::empreinte($u), self::regler()->get($secours, ''))) {
        self::regler()->delete($secours);
        $valide = TRUE;
      }
      elseif (preg_match('/^[0-9]{6}$/D', $code)) {
        $valide = ($methode ?? self::methode($u)) === 'application'
          ? self::verifierAppli(self::dechiffrer(self::options($u)['secret'] ?? ''), $code)
          : hash_equals(self::signer($id . $code), $stock->get('mail.' . $id, ''));
      }
      if ($valide) {
        $stock->setWithExpire('utilise.' . $id, 1, 610);
        $stock->delete('mail.' . $id);
        \Drupal::flood()->clear('umrs1144.verification', (string) $u->id());
      }
      return $valide;
    }
    finally {
      \Drupal::lock()->release($verrou);
    }
  }

}
