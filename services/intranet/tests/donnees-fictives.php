<?php

/**
 * @file
 * Données entièrement fictives pour les captures d’écran du workflow (base d’essai jetable).
 *
 * Usage : MOT_ESSAI=… php vendor/bin/drush.php php:script donnees-fictives.php
 * Aucun nom, aucune adresse ni aucun document réel : domaine réservé example.org, textes inventés.
 * Le mot de passe est tiré au hasard par le workflow et n’est jamais écrit dans le dépôt.
 */

use Drupal\node\Entity\Node;
use Drupal\user\Entity\User;
use Drupal\webform\Entity\WebformSubmission;

$mot = getenv('MOT_ESSAI');
if (!$mot || strlen($mot) < 16) {
  throw new RuntimeException('MOT_ESSAI absent ou trop court.');
}
// Aucun courriel ne quitte la base d’essai.
\Drupal::configFactory()->getEditable('system.mail')
  ->set('interface', ['default' => 'test_mail_collector', 'webform' => 'test_mail_collector'])->save();
$db = \Drupal::database();
$maintenant = \Drupal::time()->getRequestTime();

// Un identifiant volontairement différent de l’adresse pour le premier compte : la connexion accepte les deux.
$personnes = [
  ['camille.essai', 'camille.essai@example.org', 'Camille Essai', []],
  ['alex.fictif@example.org', 'alex.fictif@example.org', 'Alex Fictif', ['gestionnaire']],
  ['dominique.exemple@example.org', 'dominique.exemple@example.org', 'Dominique Exemple', []],
  ['sacha.modele@example.org', 'sacha.modele@example.org', 'Sacha Modèle', []],
  ['noa.demo@example.org', 'noa.demo@example.org', 'Noa Démo', []],
  ['lou.temoin@example.org', 'lou.temoin@example.org', 'Lou Témoin', []],
];
$comptes = [];
foreach ($personnes as [$nom, $mail, $complet, $roles]) {
  $u = user_load_by_mail($mail) ?: User::create(['name' => $nom, 'mail' => $mail, 'init' => $mail, 'status' => 1,
    'langcode' => 'fr', 'preferred_langcode' => 'fr', 'field_nom_complet' => $complet, 'roles' => $roles]);
  $u->setPassword($mot);
  $u->save();
  $comptes[] = $u;
}
[$camille, $alex, $dominique, $sacha, $noa, $lou] = $comptes;

$unite = (int) $db->query("SELECT id FROM {umrs1144_salon} WHERE acces = 'tous' ORDER BY id")->fetchField();
$salon = function (string $nom, string $description, string $icone, string $couleur, string $acces, array $membres) use ($db, $maintenant): int {
  $id = (int) $db->insert('umrs1144_salon')->fields(['nom' => $nom, 'description' => $description, 'icone' => $icone,
    'couleur' => $couleur, 'acces' => $acces, 'uid' => $membres[0]->id(), 'created' => $maintenant - 30 * 86400])->execute();
  foreach ($membres as $rang => $m) {
    $db->insert('umrs1144_membre')->fields(['salon' => $id, 'uid' => $m->id(), 'role' => $rang ? 'membre' : 'admin',
      'lu' => 0, 'rejoint' => $maintenant - 30 * 86400])->execute();
  }
  return $id;
};
$journal = $salon('Journal club', 'Un article par semaine, discuté le jeudi.', '', '#2f7d6d', 'ouvert', [$dominique, $camille, $sacha, $noa]);
$plateforme = $salon('Plateforme imagerie', 'Réservations, consignes et pannes du microscope.', '', '#5b5fc7', 'ouvert', [$sacha, $camille, $lou]);
$projet = $salon('Projet Alpha', 'Groupe de travail fictif.', '', '#d9822b', 'prive', [$camille, $dominique, $noa]);

$ecrire = function (int $salon, User $auteur, string $texte, int $age, ?string $titre = NULL, int $parent = 0) use ($db, $maintenant): int {
  return (int) $db->insert('umrs1144_message')->fields(['salon' => $salon, 'uid' => $auteur->id(), 'created' => $maintenant - $age,
    'body' => $texte, 'titre' => $titre, 'parent' => $parent, 'canal' => ''])->execute();
};
$ecrire($unite, $alex, 'Bienvenue sur l’intranet. Les salons remplacent les longues chaînes de courriels.', 3 * 86400);
$ecrire($unite, $dominique, 'Le séminaire de jeudi aura lieu en salle 2. @Camille Essai, peux-tu apporter l’adaptateur ?', 2 * 86400);
$ecrire($unite, $camille, 'Oui, je m’en occupe. Merci @Dominique Exemple.', 2 * 86400 - 600);
$ecrire($unite, $sacha, 'Rappel : la commande groupée de consommables part vendredi.', 3600);
$ecrire($journal, $dominique, 'Article de la semaine : une méthode fictive de mesure, à lire avant jeudi.', 26 * 3600);
$ecrire($journal, $noa, 'Je présenterai la figure 2. @Sacha Modèle, tu prends la discussion ?', 5000);
$sujet = $ecrire($journal, $camille, 'Proposez ici les articles des prochaines semaines.', 4 * 86400, 'Articles à venir');
$ecrire($journal, $sacha, 'Une revue sur les modèles animaux, publiée cette année.', 3 * 86400, NULL, $sujet);
$ecrire($plateforme, $lou, 'Le microscope sera en maintenance lundi matin.', 7200);
$ecrire($projet, $noa, 'Ordre du jour de la réunion fictive : budget, calendrier, questions diverses.', 86400);
// Camille a lu le salon de l’unité, pas les autres : la carte « Salons non lus » n’est pas vide.
$db->update('umrs1144_membre')->fields(['lu' => 0])->condition('uid', $camille->id())->execute();
\Drupal\umrs1144\Controller\Salons::mesSalons((int) $camille->id());

// Une conversation privée à deux, que les gestionnaires ne voient jamais.
$prive = (int) $db->insert('umrs1144_salon')->fields(['nom' => '', 'description' => '', 'icone' => '', 'couleur' => '#7b3fa0',
  'acces' => 'prive', 'uid' => $camille->id(), 'created' => $maintenant - 86400,
  'conversation' => 'p:' . min($camille->id(), $lou->id()) . '-' . max($camille->id(), $lou->id())])->execute();
foreach ([$camille, $lou] as $m) {
  $db->insert('umrs1144_membre')->fields(['salon' => $prive, 'uid' => $m->id(), 'role' => 'membre', 'lu' => 0, 'rejoint' => $maintenant - 86400])->execute();
}
$ecrire($prive, $lou, 'Peux-tu relire mon résumé fictif avant demain ?', 1800);

// Documents partagés : un fichier texte inventé par document.
$categories = \Drupal::entityTypeManager()->getStorage('taxonomy_term')->loadByProperties(['vid' => 'categorie']);
$categorie = fn(string $nom) => current(array_filter($categories, fn($t) => $t->label() === $nom))?->id();
$dossier = 'private://documents/essai';
\Drupal::service('file_system')->prepareDirectory($dossier, \Drupal\Core\File\FileSystemInterface::CREATE_DIRECTORY);
$documents = [
  ['Charte informatique fictive', 'Administratif', 'Règles d’usage des postes et du réseau, version de démonstration.', $alex, 'unite', []],
  ['Protocole de démonstration', 'Protocoles', 'Étapes d’une manipulation imaginaire.', $dominique, 'unite', []],
  ['Compte rendu du conseil fictif', 'Comptes rendus', 'Décisions prises lors d’une réunion inventée.', $sacha, 'choix', [$camille]],
  ['Modèle de diaporama', 'Modèles et logos', 'Gabarit neutre pour les présentations.', $noa, 'unite', []],
];
foreach ($documents as $rang => [$titre, $nomCategorie, $description, $auteur, $diffusion, $destinataires]) {
  $fichier = \Drupal::service('file.repository')->writeData("Document fictif : $titre\n", "$dossier/document-$rang.txt");
  $fichier->setOwnerId($auteur->id())->setPermanent();
  $fichier->save();
  $noeud = Node::create(['type' => 'document', 'title' => $titre, 'uid' => $auteur->id(), 'status' => 1,
    'field_categorie' => $categorie($nomCategorie), 'field_description' => $description,
    'field_fichiers' => [['target_id' => $fichier->id(), 'display' => 1]],
    'field_diffusion' => $diffusion, 'field_destinataires' => array_map(fn($u) => $u->id(), $destinataires),
    'created' => $maintenant - (5 - $rang) * 86400, 'changed' => $maintenant - (5 - $rang) * 86400]);
  $noeud->save();
}

// Demandes de Camille : une par état, pour les pastilles de suivi.
$etats = ['secretariat' => ['recue', ['sujet' => 'informatique', 'message' => 'Accès à l’imprimante du deuxième étage.', 'urgence' => 'normale']],
  'equipement' => ['encours', ['equipement' => 'Centrifugeuse de démonstration', 'probleme' => 'Bruit inhabituel.', 'utilisable' => 'incertain', 'urgence' => 'normale']],
  'arrivee' => ['traitee', ['nom' => 'Personne Fictive', 'statut' => 'stage', 'equipe' => '1', 'debut' => '2027-01-11']]];
foreach ($etats as $formulaire => [$etat, $donnees]) {
  $demande = WebformSubmission::create(['webform_id' => $formulaire, 'uid' => $camille->id(), 'in_draft' => FALSE, 'data' => $donnees]);
  $demande->save();
  \Drupal::keyValue('umrs1144.demandes')->set($demande->id(), $etat);
}

// Un rendez-vous interne et quelques semaines de fréquentation agrégée.
$db->insert('umrs1144_evenement')->fields(['titre' => 'Assemblée générale fictive', 'texte' => 'Bilan de l’année et projets.',
  'date' => date('Y-m-d', $maintenant + 9 * 86400)])->execute();
\Drupal::state()->set('umrs1144.debut_mesure', $maintenant - 70 * 86400);
$lundi = (new DateTimeImmutable('monday this week', new DateTimeZone('Europe/Paris')))->setTime(0, 0);
foreach ([14, 18, 11, 21, 17, 23, 19, 25, 22, 16] as $rang => $actifs) {
  $db->merge('umrs1144_frequentation')->key('semaine', $lundi->modify("-$rang weeks")->getTimestamp())->fields(['actifs' => $actifs])->execute();
}
// Sous MySQL, une table créée à la volée (cache, verrou) clôt la transaction en cours. Si l’objet Transaction
// survit jusqu’à l’arrêt de PHP, ses rappels partent après la fermeture de la connexion et le script échoue.
// On les exécute ici, connexion ouverte. Aucune donnée n’est annulée : la base a déjà tout validé.
gc_collect_cycles();
$transactions = $db->transactionManager();
$closes = \Closure::bind(fn() => $this->voidedItems, $transactions, \Drupal\Core\Database\Transaction\TransactionManagerBase::class)();
foreach ($closes as $id => $element) {
  $transactions->purge($element->name, $id);
}
echo "Données fictives prêtes" . ($closes ? ' (' . count($closes) . ' transaction close traitée)' : '') . ".\n";
