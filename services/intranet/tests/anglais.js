/**
 * Mode anglais : charge les pages principales avec la préférence « en » et échoue si un libellé français connu
 * de l'interface reste visible ou annoncé (texte, bulle, libellé accessible, texte indicatif, bouton).
 *
 * Usage : MOT_ESSAI=… node anglais.js http://127.0.0.1:8090
 * Les comptes sont ceux de donnees-fictives.php. Les textes écrits par les membres ne sont pas contrôlés.
 */
'use strict';
const {chromium} = require('playwright');

const base = (process.argv[2] || 'http://127.0.0.1:8090').replace(/\/$/, '');
const mot = process.env.MOT_ESSAI;
if (!mot) throw new Error('MOT_ESSAI absent.');

// Libellés de l'interface, comparés au texte entier d'un nœud ou d'un attribut.
const LIBELLES = `
Accueil|Annuaire|Documents partagés|Demandes|Tutoriels|Réserver|Compte|Déconnexion|Se déconnecter|Se connecter|Connexion
Mon compte|Mon espace|Rechercher|Effacer la recherche|Salons non lus|Partagés avec moi|Mes demandes|Suivi des demandes
Vous êtes à jour.|Aucune demande en attente.|Aucun nouveau document.|Ces sept derniers jours|Vos salons|Outils|Explorer
Créer un salon|Actualités de l’unité|Toutes les actualités|À suivre|Reprendre|Mois précédent|Mois suivant
Discussion générale|annonces|fichiers|membres|Membres|Partage|Canaux du salon|Fermer les canaux
Afficher les canaux|Votre message|Envoyer|Entrée|pour envoyer ·|Rechercher dans ce salon|Réglages du salon|Quitter le salon
Notifications par courriel activées|Notifications par courriel désactivées|Inviter des membres|Rejoindre|responsable
Aujourd’hui|Hier|Actif à l’instant|Écrire en privé|Plus de réactions|Supprimer|Modifier|Annuler|Enregistrer|Fermer|Ouvrir
Toute l’unité|Privé|Ouvert|Conversation privée|Groupe privé|Nouveau sujet|Pas encore de sujet|Aucun fichier partagé
Rechercher un document|Titre, fichier ou mot-clé|Ordre des documents|Par catégorie et titre|Plus récents d’abord
Partager un document|Modifier le partage|Accès restreint|Rechercher un membre de l’unité|Nom, prénom, fonction ou équipe
Salons en commun|Faire une demande|Envoyer la demande|Votre demande|Sujet|Urgence|Reçue|En cours|Traitée|Refusée|État
Consulter la demande|Mettre à jour|Aucune demande pour le moment.|Statistiques|Fréquentation de l’intranet|Semaine du
Membres actifs|Mois|Demandes reçues|Non mesuré|Les douze dernières semaines|Les douze derniers mois
Connexion en deux étapes|Méthode souhaitée|Mot de passe actuel|Mot de passe|Adresse électronique professionnelle
Recevoir un code par courriel|Courriel professionnel|Application d’authentification|Sans seconde étape|Premiers pas
Données personnelles|Mode sombre|Mode clair|Aller au contenu principal|Rester connecté sur cet appareil
Qui peut consulter ce document ?|Catégorie|Titre|Fichiers|Des membres choisis|Filtrer les membres par nom
Page introuvable|Accès refusé|Retour à l’accueil|Choisir la méthode|Confirmer votre identité|Demande envoyée|Voir mes demandes
Membres actifs par semaine|Messages par semaine|Demandes reçues par mois|Revenir au fil|Sécurité
`.trim().split(/\n|\|/).map(t => t.trim()).filter(Boolean);
const MOIS = 'janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre';
const JOURS = 'lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche';
// Fragments propres à l'interface, cherchés dans le texte : dates écrites, phrases générées par les scripts.
const MOTIFS = [
  new RegExp('\\b\\d{1,2}(?:er)? (?:' + MOIS + ')\\b', 'i'),
  new RegExp('^(?:' + MOIS + ') \\d{4}$', 'i'),
  new RegExp('^(?:' + JOURS + ')\\b', 'i'),
  /Mis à jour le|activité non lue|Écrire en privé à|Écrire dans #|Réagir |Mettre le défilement en pause|Actualité (?:précédente|suivante)|\d+ membres?$|\(n° \d+\)|\(obligatoire\)/,
];
// Ce que les membres écrivent ou nomment reste dans sa langue (même liste que langue.js).
const CONTENU = [
  'script', 'style', 'textarea', 'svg', 'code', 'pre', '[contenteditable]', '[data-guide="fr"]', '[translate="no"]', '[lang="fr"]',
  '#toolbar-administration', '.salons-corps > p', '.salons-corps > h3', '.salons-corps > header > strong', '.salons-fichier',
  '.salons-image', '.salons-description', '.salons-nom-canal', '.salons-sujet-corps > strong', '.salons-sujet-corps > span',
  '.salons-fichier-carte > strong', '.salons-carte p[title]', '.doc-carte h3', '.doc-carte > p', '.doc-fichiers',
  '.tutoriels-equipe li', '.actu-edition h3', '.actu-edition p', '.actu-piste', '.ck-editor',
].join(', ');

const PAGES = {
  membre: ['accueil', 'discussion/1', 'discussion/2?vue=forum', 'discussion/2?vue=fichiers', 'discussion/2?vue=membres',
    'discussion/explorer', 'documents', 'demandes', 'demandes/secretariat', 'mes-demandes', 'annuaire', 'tutoriels', 'user',
    'mon-compte/verification', 'node/add/document', 'confidentialite', 'page-inexistante', 'admin/people', 'user/logout/confirm',
    'demandes/secretariat/confirmation'],
  gestionnaire: ['accueil', 'discussion/1?vue=annonces', 'suivi-demandes', 'statistiques', 'evenements'],
};
const COMPTES = {membre: 'camille.essai@example.org', gestionnaire: 'alex.fictif@example.org'};

function fautes(textes) {
  return [...new Set(textes.filter(t => LIBELLES.includes(t.replace(/^@[a-z-]+: /, '')) || MOTIFS.some(m => m.test(t.replace(/^@[a-z-]+: /, '')))))];
}

async function releve(page, contenu) {
  return page.evaluate(selecteur => {
    const textes = [];
    const visible = e => e.closest('.visually-hidden') || e.offsetParent || getComputedStyle(e).position === 'fixed';
    const parcours = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (parcours.nextNode()) {
      const noeud = parcours.currentNode;
      const parent = noeud.parentElement;
      if (!noeud.data.trim() || !parent || parent.closest(selecteur) || !visible(parent)) continue;
      textes.push(noeud.data.trim().replace(/\s+/g, ' '));
    }
    for (const e of document.querySelectorAll('[aria-label], [title], [placeholder], input[type="submit"]')) {
      if (e.closest('[data-guide="fr"], [translate="no"], [lang="fr"], #toolbar-administration')) continue;
      for (const nom of ['aria-label', 'title', 'placeholder']) if (e.getAttribute(nom)) textes.push('@' + nom + ': ' + e.getAttribute(nom).trim());
      if (e.matches('input[type="submit"]') && visible(e)) textes.push('@value: ' + e.value.trim());
    }
    textes.push('@title: ' + document.title);
    return textes;
  }, contenu);
}

(async () => {
  const navigateur = await chromium.launch();
  const erreurs = [];
  try {
    for (const [role, chemins] of Object.entries(PAGES)) {
      const contexte = await navigateur.newContext({viewport: {width: 1280, height: 900}});
      await contexte.addInitScript(() => localStorage.setItem('umrs1144-langue', 'en'));
      const page = await contexte.newPage();
      page.on('pageerror', e => erreurs.push(page.url().replace(base, '') + ' (' + role + ') : erreur JavaScript : ' + e.message));
      await page.goto(base + '/user/login');
      if (role === 'membre') {
        for (const faute of fautes(await releve(page, CONTENU))) erreurs.push('user/login : ' + faute);
      }
      await page.fill('#edit-name', COMPTES[role]);
      await page.fill('#edit-pass', mot);
      await Promise.all([page.waitForNavigation(), page.click('#edit-submit')]);
      if (!new URL(page.url()).pathname.startsWith('/accueil')) throw new Error(role + ' : connexion impossible (' + page.url() + ')');
      for (const chemin of chemins) {
        const reponse = await page.goto(base + '/' + chemin);
        const attendu = {'page-inexistante': 404, 'admin/people': 403}[chemin] || 200;
        if (!reponse || reponse.status() !== attendu) {
          erreurs.push(chemin + ' : réponse ' + (reponse ? reponse.status() : 'absente'));
          continue;
        }
        // Laisser les scripts dessiner le fil, le calendrier et les dialogues.
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(400);
        if (await page.evaluate(() => document.documentElement.lang) !== 'en') erreurs.push(chemin + ' : la page n’est pas passée en anglais');
        for (const faute of fautes(await releve(page, CONTENU))) erreurs.push(chemin + ' (' + role + ') : ' + faute);
      }
      await contexte.close();
    }
  }
  finally {
    await navigateur.close();
  }
  if (erreurs.length) {
    console.error('Libellés français en mode anglais :\n' + erreurs.join('\n'));
    process.exit(1);
  }
  console.log('Mode anglais : aucun libellé français connu sur ' + Object.values(PAGES).flat().length + ' pages.');
})().catch(e => { console.error(e); process.exit(1); });
