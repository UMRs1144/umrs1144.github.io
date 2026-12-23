<?php

use Drupal\umrs1144\DoubleEtape as Etape;
use Drupal\umrs1144\Form\Retablir;
use Drupal\user\Entity\User;
use Symfony\Component\HttpFoundation\Request;

function verifierEtape(bool $ok, string $texte) {
  if (!$ok) {
    throw new RuntimeException($texte);
  }
}

$db = \Drupal::database();
$transaction = $db->startTransaction();
try {
  $membre = User::create(['name' => 'verification-' . bin2hex(random_bytes(5)), 'status' => 1]);
  $membre->save();
  $admin = User::load(1);
  verifierEtape(Etape::privilegie($admin) && !Etape::privilegie($membre), 'Rôles initiaux');
  verifierEtape(!Retablir::acces($admin, $admin)->isAllowed() && Retablir::acces($admin, $membre)->isAllowed(), 'Protection du dernier administrateur');
  foreach (['umrs1144_unite', 'umrs1144_chef', 'umrs1144_delegue'] as $table) {
    $champs = ['uid' => $membre->id()];
    if ($table !== 'umrs1144_unite') {
      $champs['equipe'] = 1;
    }
    $db->insert($table)->fields($champs)->execute();
    verifierEtape(Etape::privilegie($membre) && !Etape::methode($membre), 'Délai ' . $table);
    Etape::regler()->set('delai.' . $membre->id(), time() - 1);
    verifierEtape(Etape::methode($membre) === 'courriel', 'Obligation ' . $table);
    $db->delete($table)->condition('uid', $membre->id())->execute();
    verifierEtape(!Etape::methode($membre), 'Fin de responsabilité');
    Etape::regler()->delete('delai.' . $membre->id());
  }
  $membre->addRole('gestionnaire');
  verifierEtape(Etape::privilegie($membre) && !Retablir::acces($membre, $admin)->isAllowed(), 'Gestionnaire');
  $membre->removeRole('gestionnaire');
  $membre->addRole('administrator');
  verifierEtape(Etape::privilegie($membre), 'Administrateur');
  $membre->removeRole('administrator');
  // Vecteur public de la RFC 6238, annexe B, ramené à six chiffres.
  verifierEtape(Etape::code('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1) === '287082', 'RFC 6238');
  $secret = Etape::secret();
  Etape::changer($membre, 'application', $secret);
  $code = Etape::code($secret, intdiv(time(), 30));
  verifierEtape(Etape::verifier($membre, 'appli1', $code) && !Etape::verifier($membre, 'appli2', $code), 'Réutilisation du code');
  $secours = Etape::secours($membre)[0];
  verifierEtape(Etape::verifier($membre, 's1', $secours) && !Etape::verifier($membre, 's2', $secours), 'Secours à usage unique');
  $r = Request::create('/');
  $r->cookies->set(Etape::APPAREIL, Etape::jeton($membre, time() - 1));
  verifierEtape(!Etape::reconnu($membre, $r), 'Expiration de l’appareil');
  // La date doit rester exacte quelle que soit la suite du séparateur.
  $debut = time() + 600;
  for ($i = 0; $i < 256; $i++) {
    $r->cookies->set(Etape::APPAREIL, Etape::jeton($membre, $debut + $i));
    verifierEtape(Etape::reconnu($membre, $r), 'Lecture de la date de validité');
  }
  $r->cookies->set(Etape::APPAREIL, Etape::jeton($membre, time() + 3600));
  verifierEtape(Etape::reconnu($membre, $r) && !Etape::reconnu($admin, $r), 'Appareil lié au compte');
  Etape::changer($membre, 'courriel');
  verifierEtape(!Etape::reconnu($membre, $r), 'Révocation des appareils');
}
finally {
  $transaction->rollBack();
  unset($transaction);
}
