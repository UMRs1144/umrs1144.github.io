/**
 * Compare le rendu JavaScript de « Mon équipe » (interface/equipe.js, RenduSite) à celui de scripts/build_site.py,
 * sur toutes les fiches réelles du dépôt. Lancer : node services/intranet/tests/equipe-rendu.test.js
 * (Python 3 requis). Les images sont comparées par leur adresse (le site ajoute les variantes WebP et les tailles).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');
const R = require('../interface/equipe.js');

const racine = path.resolve(__dirname, '..', '..', '..');
const attendu = JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', [path.join(__dirname, 'rendu_python.py')], {encoding: 'utf8', maxBuffer: 64 << 20}));
const lire = (p) => JSON.parse(fs.readFileSync(path.join(racine, p), 'utf8'));
const images = (html) => html.replace(/<picture\b[^>]*>.*?<\/picture>/gs, (p) => 'IMG(' + (p.match(/<img[^>]*?\ssrc="([^"]+)"/) || [])[1] + ')');

const fiches = fs.readdirSync(path.join(racine, 'content/membres')).filter((f) => f.endsWith('.json'))
  .map((f) => R.membre(f.slice(0, -5), lire('content/membres/' + f)));
const contacts = new Set(lire('content/adresses.json').adresses);
let echecs = 0, essais = 0;
function egal(nom, a, b) {
  essais++;
  if (a === b) return;
  echecs++;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  console.log('ÉCART ' + nom + '\n  js : ' + JSON.stringify(a.slice(Math.max(0, i - 60), i + 80)) + '\n  py : ' + JSON.stringify(b.slice(Math.max(0, i - 60), i + 80)));
}
const news = R.actusPubliees(R.trierActus(fs.readdirSync(path.join(racine, 'content/actualites')).filter((f) => f.endsWith('.json'))
  .map((f) => R.actualite(f.slice(0, -5), lire('content/actualites/' + f)))));
const Science = require('../interface/science.js');
const {notices, config, pages} = attendu.science;
const ressources = Object.fromEntries(Object.keys(attendu.equipes).map(num =>
  [num, lire('content/equipes/equipe-' + num + '.json').ressources_ouvertes]));
const selection = Science.selection(ressources, notices, config);
for (const en of [false, true]) egal('Science ouverte ' + en, Science.page(selection, config, en), pages[Number(en)]);
egal('Science masquée', Science.page(Science.selection(ressources, notices, {...config, affichage: 'off'}), config, false), '');
for (const [num, py] of Object.entries(attendu.equipes)) {
  const t = R.equipe(lire('content/equipes/equipe-' + num + '.json'));
  const premiere = selection.find(x => x.num === num);
  if (premiere) {
    t.science = [config.titre];
    t.science_path = [Science.pages[0] + '#' + premiere.id];
  }
  const flous = new Set([...py.entete.matchAll(/url\(&#39;([^&]+?)-flou\.jpg&#39;\)/g)].map((m) => m[1] + '.jpg'));
  const ctx = R.contexte({flous, contacts});
  const rows = R.trier(fiches.filter((m) => m.equipe === num));
  egal('équipe ' + num + ' vie', R.vieEquipe(t, news), py.vie);
  egal('équipe ' + num + ' entête', images(ctx.teamHero(t, rows)), images(py.entete));
  egal('équipe ' + num + ' onglets', ctx.teamTabs(t, py.formation), py.onglets);
  egal('équipe ' + num + ' présentation', images(R.md(t.presentation || '', 'lead-p', t.illustrations)), images(py.presentation));
  egal('équipe ' + num + ' axes', images(ctx.axesBlock(t, fiches)), images(py.axes));
  egal('équipe ' + num + ' membres', images(ctx.teamMembers(rows, num)), images(py.membres));
  egal('équipe ' + num + ' encart', images(ctx.teamAside(t, rows)), images(py.encart));
}
for (const m of fiches) egal('biographie ' + m.id, R.md(m.presentation), attendu.membres[m.id]);
// Le groupe reste distinct des étudiants, même avant la première inscription.
const stagiaire = R.membre('test-stage', {prenom: 'Test', nom: 'STAGE', equipe: '2', categorie: 'stagiaire'});
const etudiant = R.membre('test-master', {prenom: 'Test', nom: 'MASTER', equipe: '2', categorie: 'etudiant'});
egal('statut stagiaire', R.teamRole(stagiaire), 'stagiaire');
egal('statut étudiant', R.teamRole(etudiant), 'etudiant');
egal('stagiaire par groupe', R.teamRole({...etudiant, role_equipe: 'stagiaire'}), 'stagiaire');
egal('stagiaire par grade', R.teamRole({...etudiant, categorie: '', grade: 'Stagiaire'}), 'stagiaire');
const ordre = R.TEAM_ROLES.map(([cle]) => cle);
egal('place des techniciens', String(ordre.indexOf('ingenieur-technicien') < ordre.indexOf('doctorant')), 'true');
const essai = R.contexte({});
const cas = attendu.images;
egal('illustrations de présentation', images(R.md(cas.texte, 'lead-p', cas.figures)), images(cas.presentation));
egal('illustrations des axes', images(essai.axesBlock(R.equipe(cas.fiche), [])), images(cas.axes));
const avecStage = essai.teamMembers([stagiaire, etudiant], 2);
egal('une fiche stagiaire', String(avecStage.includes('Stagiaire <span class="count">(1)</span>')), 'true');
egal('lien de stage sans fiche', String(essai.teamMembers([], 2).includes('formations.html?stage=2#candidature')), 'true');
// Page Actualités (liste et filtres), à partir des mêmes fiches.
const ctxActus = R.contexte({});
const financeurs = R.equipe({num: 2, financements: attendu.financement.fiches});
egal('financements et logos', images(essai.teamFunding(financeurs)), images(attendu.financement.section));
egal('onglet de financement', essai.teamTabs(financeurs, false), attendu.financement.onglets);
egal('aucun financement', essai.teamFunding(R.equipe({num: 2, financements: [{}]})), '');
egal('actualités liste', images(ctxActus.newsList(news)), images(attendu.actualites.liste));
egal('actualités filtres', ctxActus.newsFilters(news), attendu.actualites.filtres);
const modele = fs.readFileSync(path.join(racine, 'partials/resultat.html'), 'utf8').trim();
for (const [langue, sujets] of Object.entries(attendu.focus)) {
  const mots = lire('content/accueil-' + langue + '.json');
  for (const [id, html] of Object.entries(sujets)) {
    const fiche = lire('content/actualites/' + id + '.json');
    egal(id + ' ' + langue, images(R.resultat(fiche, id, mots, modele, langue === 'en')), images(html));
  }
}
const lecture = fs.readFileSync(path.join(racine, 'partials/lecture.html'), 'utf8').trim();
for (const [langue, sujets] of Object.entries(attendu.lecture)) {
  for (const [id, [notice, html]] of Object.entries(sujets)) {
    const fiche = lire('content/actualites/' + id + '.json');
    egal('lecture ' + id + ' ' + langue, images(R.lecture(fiche, notice.doi || notice.pmid ? [notice] : [], lecture, langue === 'en')), images(html));
  }
}
const question = fs.readFileSync(path.join(racine, 'partials/question.html'), 'utf8').trim();
const visuel = html => html.replace(/<picture\b[^>]*>.*?<\/picture>/gs, extrait => images(extrait) + extrait.match(/ alt="[^"]*"/)?.[0]);
for (const [num, textes, options, en, blocs] of attendu.questions) {
  const t = R.equipe({...lire('content/equipes/equipe-' + num + '.json'), ...options});
  const rendu = R.planche(t, textes, news, question, en);
  for (const [cle, valeur] of Object.entries(blocs)) {
    egal('équipe ' + num + ' ' + cle + (en ? ' EN' : ' FR'), visuel(rendu[cle]), visuel(valeur));
  }
}
for (const [id, fiche, sujets, en, html] of attendu.profils) {
  const m = fiche ? R.membre(id, fiche) : fiches.find(m => m.id === id);
  egal('rubriques ' + id + (en ? ' EN' : ' FR'), R.profil(m, sujets, en, notices), html);
}
const serie = attendu.serie;
egal('série dans le calendrier d’équipe', R.vieEquipe({num: 1}, [serie.fiche]), serie.vie);
egal('série dans la page Actualités', ctxActus.newsList([serie.fiche]), serie.liste);
// Cas limites de la mise en forme (rendus par Python dans rendu_python.py).
for (const [texte, html] of attendu.cas) egal('cas ' + JSON.stringify(texte), R.md(texte), html);
const noticeReseau = {pmid: '123', ancre: 'pub-pmid-123', doi: '', auteurs: [['Test', 'exemple']]};
const articleReseau = {categorie: 'Résultats', lien_article: 'https://pubmed.ncbi.nlm.nih.gov/123/', libelle_reseau_en: 'Our <paper>'};
const lienReseau = (champs, anglais) => R.lecture({...articleReseau, ...champs}, [noticeReseau], lecture, anglais);
egal('collaboration sur la notice', String(lienReseau({}, true).includes('href="people.html#co-pub-pmid-123">Our &lt;paper&gt;')), 'true');
for (const exception of [{statut: 'brouillon'}, {reseau: 'off'}, {relations: 'equipes'}, {complements: 'off'}]) {
  egal('lien masqué ' + JSON.stringify(exception), String(lienReseau(exception, false).includes('#co-pub-')), 'false');
}
console.log(essais + ' blocs comparés, ' + echecs + ' écart(s).');
process.exitCode = echecs ? 1 : 0;
