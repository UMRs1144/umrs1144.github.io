// Captures des écrans principaux, sur une installation d’essai peuplée de membres fictifs (tests/donnees-fictives.php).
// Usage : MOT_ESSAI=… node captures.js http://127.0.0.1:8090 DOSSIER
// Deux largeurs (390 et 1440 px), deux apparences, deux langues.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [base, sortie] = process.argv.slice(2);
const mot = process.env.MOT_ESSAI;
if (!base || !sortie) throw new Error('Usage : node captures.js BASE DOSSIER');
if (!mot) throw new Error('MOT_ESSAI absent.');

const COMPTES = {membre: 'camille.essai@example.org', gestionnaire: 'alex.fictif@example.org'};
// Écran, chemin, compte. « salon » : le salon de toute l’unité, créé à l’installation.
const ECRANS = [
  ['accueil', 'accueil', 'membre'],
  ['salon', 'discussion/1', 'membre'],
  ['documents', 'documents', 'membre'],
  ['demandes', 'demandes', 'membre'],
  ['mes-demandes', 'mes-demandes', 'membre'],
  ['annuaire', 'annuaire', 'membre'],
  ['tutoriels', 'tutoriels', 'membre'],
  ['mon-compte', 'user', 'membre'],
  ['statistiques', 'statistiques', 'gestionnaire'],
];
const LARGEURS = [390, 1440];
const APPARENCES = ['clair', 'sombre'];
const LANGUES = ['fr', 'en'];
// Pages en plein écran (application) : capture de la fenêtre seulement.
const APPLICATION = new Set(['salon']);

let total = 0;

async function regler(page, apparence, langue) {
  await page.evaluate(([a, l]) => {
    localStorage.setItem('umrs1144-apparence', a);
    localStorage.setItem('umrs1144-langue', l);
  }, [apparence, langue]);
}

async function capturer(page, nom, largeur, apparence, langue) {
  // Laisser les scripts dessiner (fil, calendrier, traduction).
  await page.waitForTimeout(900);
  const dossier = path.join(sortie, `${largeur}-${apparence}-${langue}`);
  fs.mkdirSync(dossier, {recursive: true});
  const fichier = path.join(dossier, nom + '.png');
  if (APPLICATION.has(nom)) {
    await page.screenshot({path: fichier});
  }
  else {
    // Fenêtre agrandie à la hauteur de la page : la barre fixe reste en bas de l’image, pas au milieu.
    const hauteur = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({width: largeur, height: Math.min(Math.max(hauteur, 800), 6000)});
    await page.waitForTimeout(200);
    await page.screenshot({path: fichier});
    await page.setViewportSize({width: largeur, height: 900});
  }
  total++;
}

(async () => {
  fs.mkdirSync(sortie, {recursive: true});
  const navigateur = await chromium.launch();
  const erreurs = [];
  try {
    for (const largeur of LARGEURS) {
      // Page de connexion : sans compte.
      const visiteur = await navigateur.newContext({viewport: {width: largeur, height: 900}});
      const accueil = await visiteur.newPage();
      for (const apparence of APPARENCES) {
        for (const langue of LANGUES) {
          await accueil.goto(base + '/user/login');
          await regler(accueil, apparence, langue);
          await accueil.goto(base + '/user/login');
          await capturer(accueil, 'connexion', largeur, apparence, langue);
        }
      }
      await visiteur.close();

      for (const [role, courriel] of Object.entries(COMPTES)) {
        const ecrans = ECRANS.filter(e => e[2] === role);
        const contexte = await navigateur.newContext({viewport: {width: largeur, height: 900}});
        const page = await contexte.newPage();
        page.on('pageerror', e => erreurs.push(`${role} ${largeur} : ${e.message}`));
        await page.goto(base + '/user/login');
        await page.fill('#edit-name', courriel);
        await page.fill('#edit-pass', mot);
        await Promise.all([page.waitForNavigation(), page.click('#edit-submit')]);
        if (!new URL(page.url()).pathname.startsWith('/accueil')) throw new Error(role + ' : connexion impossible (' + page.url() + ')');
        for (const apparence of APPARENCES) {
          for (const langue of LANGUES) {
            await regler(page, apparence, langue);
            for (const [nom, chemin] of ecrans) {
              const reponse = await page.goto(base + '/' + chemin);
              if (!reponse || reponse.status() !== 200) {
                erreurs.push(`${nom} (${largeur}, ${apparence}, ${langue}) : réponse ${reponse ? reponse.status() : 'absente'}`);
                continue;
              }
              await capturer(page, nom, largeur, apparence, langue);
            }
          }
        }
        await contexte.close();
      }
    }
  }
  finally {
    await navigateur.close();
  }

  const bilan = `${total} captures (390 et 1440 px, clair et sombre, français et anglais).`;
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '# Captures\n\n' + bilan + '\n');
  console.log(bilan);
  if (erreurs.length) {
    console.error('Erreurs :\n' + erreurs.join('\n'));
    process.exit(1);
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
