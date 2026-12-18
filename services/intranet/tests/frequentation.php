<?php

use Drupal\Core\Session\AnonymousUserSession;
use Drupal\umrs1144\Controller\Frequentation;
use Drupal\user\Entity\User;
use Drupal\webform\Entity\WebformSubmission;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

function verifierTotaux(bool $ok, string $test) {
  if (!$ok) {
    throw new RuntimeException($test);
  }
}

$db = \Drupal::database();
$tx = $db->startTransaction();
try {
  $usager = static function (array $roles) {
    $nom = 'compteur-' . bin2hex(random_bytes(6));
    $u = User::create(['name' => $nom, 'mail' => $nom . '@example.org', 'status' => 1, 'roles' => $roles]);
    $u->save();
    return $u;
  };
  $membre = $usager([]);
  $gestion = $usager(['gestionnaire']);
  $admin = $usager(['administrator']);
  $anonyme = new AnonymousUserSession();
  $acces = fn($u) => \Drupal::service('access_manager')->checkNamedRoute('umrs1144.frequentation', [], $u);
  verifierTotaux(!$acces($membre) && !$acces($anonyme) && $acces($gestion) && $acces($admin), 'Accès aux totaux');
  $comptes = \Drupal::service('account_switcher');
  $page = new Frequentation();
  $comptes->switchTo($membre);
  try {
    $page->page();
    throw new RuntimeException('Contournement du contrôle de la route');
  }
  catch (AccessDeniedHttpException $e) {}
  $comptes->switchBack();
  $comptes->switchTo($gestion);
  $lire = fn() => $page->page()['semaines']['#rows'][0];
  $avant = $lire();
  foreach ([$anonyme, $membre, $membre, $gestion] as $u) {
    Frequentation::compter($u);
  }
  verifierTotaux($lire()[1] === $avant[1] + 2, 'Deux membres distincts dans la semaine');
  foreach ([['prive', NULL, 0], ['prive', 'p:', 0], ['prive', 'g:', 0], ['ouvert', 'g:', 0], ['ouvert', NULL, 1], ['tous', NULL, 1]] as [$type, $conversation, $plus]) {
    $salon = $db->insert('umrs1144_salon')->fields(['nom' => 'Témoin', 'acces' => $type,
      'conversation' => $conversation ? $conversation . bin2hex(random_bytes(8)) : NULL])->execute();
    $db->insert('umrs1144_membre')->fields(['uid' => $gestion->id(), 'salon' => $salon, 'role' => 'membre', 'rejoint' => time()])->execute();
    $db->insert('umrs1144_message')->fields(['salon' => $salon, 'created' => time(), 'body' => 'Témoin privé', 'uid' => $membre->id()])->execute();
    $avant[2] += $plus;
    verifierTotaux($lire()[2] === $avant[2], 'Aucune conversation ni aucun salon privé dans les totaux');
  }
  verifierTotaux(\Drupal::config('system.mail')->get('interface.webform') === 'test_mail_collector', 'Collecteur pour les formulaires');
  $nombre = fn() => $page->page()['mois']['#rows'][0][1];
  $n = $nombre();
  foreach ([TRUE, FALSE] as $brouillon) {
    $d = WebformSubmission::create(['webform_id' => 'secretariat', 'uid' => $membre->id(), 'in_draft' => $brouillon,
      'data' => ['sujet' => 'mission', 'message' => 'Témoin privé', 'urgence' => 'normale']]);
    $d->save();
    verifierTotaux($nombre() === $n + (int) !$brouillon, 'Envois du mois hors brouillons');
  }
  $rendu = json_encode($page->page(), JSON_UNESCAPED_UNICODE);
  verifierTotaux(!str_contains($rendu, 'Témoin') && !str_contains($rendu, 'compteur-') && !str_contains($rendu, '@example.org'), 'Totaux sans identité ni contenu');
  $db->insert('umrs1144_frequentation')->fields(['semaine' => 100, 'actifs' => 42])->execute();
  Frequentation::entretien();
  verifierTotaux(!$db->select('umrs1144_frequentation', 'f')->condition('semaine', 100)->countQuery()->execute()->fetchField(), 'Purge des anciens compteurs');
  // Sauvegarde : seules les traces laissées par la tâche horaire comptent, rien n’est supposé.
  $dossier = sys_get_temp_dir() . '/umrs1144-sauvegarde-' . bin2hex(random_bytes(4));
  mkdir("$dossier/sauvegardes", 0700, TRUE);
  try {
    verifierTotaux(Frequentation::sauvegarde($dossier) === ['reussite' => NULL, 'heure' => FALSE, 'echec' => NULL], 'Aucune sauvegarde sans trace');
    touch("$dossier/sauvegardes/jour-2026-03-02.zip");
    touch("$dossier/sauvegardes/semaine-2026-S10.zip");
    file_put_contents("$dossier/sauvegarde.log", "2026-03-03T03:05:00+01:00 Export SQL impossible.\n");
    $etat = Frequentation::sauvegarde($dossier);
    verifierTotaux($etat['reussite']->format('Y-m-d') === '2026-03-02' && !$etat['heure'] && $etat['echec']->format('d H:i') === '03 03:05', 'Archive retenue, échec signalé');
    file_put_contents("$dossier/sauvegarde.log", "2026-03-04T01:10:00+00:00 Succès\n");
    $etat = Frequentation::sauvegarde($dossier);
    verifierTotaux($etat['reussite']->format('Y-m-d H:i') === '2026-03-04 02:10' && $etat['heure'] && !$etat['echec'], 'Succès du journal, heure de Paris');
  }
  finally {
    array_map('unlink', glob("$dossier/sauvegardes/*") ?: []);
    @unlink("$dossier/sauvegarde.log");
    rmdir("$dossier/sauvegardes");
    rmdir($dossier);
  }
  $comptes->switchBack();
}
finally {
  $tx->rollBack();
  unset($tx);
}
