'use strict';

// Ces exemples isolés exercent les dates parisiennes quelle que soit la zone du poste.
const test = require('node:test');
const assert = require('node:assert/strict');
const {preparer, prochainMinuit} = require('../interface/actualites-unite.js');
const vide = {evenements: [], soutenances: [], actualites: []};
const these = {date: '2026-12-01', nom: 'Camille Exemple', titre: 'Thèse de test'};
const seance = {date: '2026-12-01T14:00:00+01:00', type: 'soutenance', nom: these.nom, titre: 'Soutenance de Camille Exemple'};
const confirme = {...vide, soutenances: [these], evenements: [seance]};
const edition = (donnees, instant) => preparer(donnees, Date.parse(instant));

test('La soutenance annoncée est remplacée à son horaire uniquement avec une confirmation', () => {
  const avant = edition(confirme, '2026-12-01T12:59:59Z');
  assert.equal(avant.fil[0].type, 'Soutenance');
  assert.equal(avant.revision, Date.parse(seance.date));
  const apres = edition(confirme, '2026-12-01T13:01:00Z');
  assert.deepEqual(apres.fil.map(item => item.type), ['Félicitations']);
  assert.equal(apres.calendrier.length, 1);
  assert.match(apres.fil[0].titre, /Camille Exemple/);
  const sansConfirmation = edition({...vide, evenements: [seance]}, '2026-12-02T12:00:00Z');
  assert.equal(sansConfirmation.fil.length, 0);
  assert.equal(sansConfirmation.calendrier[0].type, 'Soutenance');
});

test('Les félicitations expirent exactement à minuit parisien après le septième jour', () => {
  const fin = edition(confirme, '2026-12-08T22:59:59Z');
  assert.deepEqual(fin.fil.map(item => item.type), ['Félicitations']);
  assert.equal(fin.revision, Date.parse('2026-12-08T23:00:00Z'));
  const archive = edition(confirme, '2026-12-08T23:00:00Z');
  assert.equal(archive.fil.length, 0);
  assert.equal(archive.calendrier.length, 1);
  assert.equal(archive.calendrier[0].type, 'Soutenance');
  assert.doesNotMatch(archive.calendrier[0].titre, /Félicitations/);
});

test('Sans horaire connu, les félicitations commencent à la fin du jour confirmé', () => {
  const registre = {...vide, soutenances: [these]};
  assert.equal(edition(registre, '2026-12-01T22:59:59Z').fil.length, 0);
  assert.equal(edition(registre, '2026-12-01T23:00:00Z').fil[0].type, 'Félicitations');
});

test('Le prochain minuit tient compte des journées de 23 heures et de 25 heures', () => {
  assert.equal(prochainMinuit('2027-03-28'), Date.parse('2027-03-28T22:00:00Z'));
  assert.equal(prochainMinuit('2027-10-31'), Date.parse('2027-10-31T23:00:00Z'));
  const nuit = edition(vide, '2027-03-28T22:00:00Z');
  assert.equal(nuit.jour, '2027-03-29');
});

test('Seuls les articles et distinctions du mois de Paris figurent à la une', () => {
  const publications = [
    {type: 'prix', titre: 'Prix antérieur', date: '2024-10-02'},
    {type: 'prix', titre: 'Distinction institutionnelle', date: '2025-12-15'},
    {type: 'prix', titre: 'Prix du mois', date: '2026-12-01'},
    {type: 'actualite', titre: 'Article du mois précédent', date: '2026-11-30'},
    {type: 'prix', titre: 'Distinction future', date: '2026-12-09'},
    {type: 'actualite', titre: 'Financement annoncé', date: '2026-12-02'},
    {type: 'actualite', titre: 'Article ancien', date: '2025-12-16'},
  ];
  const bulletin = edition({...vide, actualites: publications}, '2026-12-08T18:00:00Z');
  assert.deepEqual(bulletin.fil.map(item => [item.type, item.jour]), [
    ['Distinction', '2026-12-01'], ['Actualité', '2026-12-02'],
  ]);
  assert.equal(bulletin.calendrier.length, 6);
  assert.ok(bulletin.calendrier.some(item => item.jour === '2025-12-15'));
  const janvier = edition({...vide, actualites: publications}, '2026-12-31T23:00:00Z');
  assert.equal(janvier.fil.length, 0);
  assert.ok(bulletin.calendrier.every(item => item.jour <= bulletin.jour));
});

test('Les soutenances à venir sont triées par date et partagent le fil avec les autres événements', () => {
  const evenements = [
    {...seance, date: '2027-01-10T15:00:00+01:00', titre: 'Seconde soutenance'},
    {...seance, date: '2026-12-20T14:00:00+01:00', titre: 'Première soutenance'},
    {date: '2026-12-12T09:00:00+01:00', titre: 'Séminaire', type: 'evenement'},
  ];
  const bulletin = edition({...vide, evenements}, '2026-12-08T18:00:00Z');
  assert.deepEqual(bulletin.fil.map(item => item.titre), ['Première soutenance', 'Séminaire', 'Seconde soutenance']);
});

test('Un rendez-vous interne est à la une jusqu’à la fin de son jour parisien puis reste au calendrier', () => {
  const fete = {date: '2026-12-17', titre: 'Fête de l’unité', texte: 'Repas et animations.'};
  const donnees = {...vide, vieUnite: [fete], evenements: [{...seance, date: '2026-12-17T16:00:00+01:00'}]};
  for (const instant of ['2026-12-08T12:00:00Z', '2026-12-17T22:59:59Z']) {
    const {fil, calendrier} = edition(donnees, instant);
    assert.equal(fil[0].titre, fete.titre);
    assert.equal(fil[0].horaire, null);
    assert.equal(calendrier.filter(item => item.jour === fete.date).length, 2);
  }
  const lendemain = edition(donnees, '2026-12-17T23:00:00Z');
  assert.ok(lendemain.fil.every(item => item.titre !== fete.titre));
  assert.ok(lendemain.calendrier.some(item => item.titre === fete.titre));
});

test('Un rendez-vous également annoncé au public conserve sa version interne sans doublon', () => {
  const fete = {titre: 'Fête de l’unité', date: '2026-12-17', texte: 'Annonce publique'};
  const interne = {...fete, texte: 'Détails internes', url: 'https://intranet.umrs1144.fr/noel-unite-2026', lien: 'Voir le programme'};
  const etat = edition({...vide, vieUnite: [interne], actualites: [fete]}, '2026-12-17T12:00Z');
  assert.deepEqual(etat.fil.map(a => a.texte), ['Détails internes']);
  assert.equal(etat.calendrier.length, 1);
  for (const item of [etat.fil[0], etat.calendrier[0]]) {
    assert.equal(item.url, interne.url);
    assert.equal(item.lien, interne.lien);
  }
});
