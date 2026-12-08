'use strict';

// Valide les deux fils avec la même horloge, sans dépendre du fuseau du poste.
const test = require('node:test');
const assert = require('node:assert/strict');
const {prochaine, duMois} = require('../../../assets/js/recurrence.js');
const publicSite = require('../../../assets/js/vie-equipe.js');
const intranet = require('../interface/actualites-unite.js');

const reunion = {
  id: 'https://umrs1144.fr/actualites.html#reunion', jour: '2027-03-22', heureLocale: '10:00',
  titre: 'Réunion de recherche', type: 'Agenda', lieu: 'Salle A', texte: 'Présentation des travaux.',
  recurrence: {frequence: 'hebdomadaire'},
};
const dates = (serie, mois) => duMois(serie, mois).map(item => item.jour);

test('Une réunion hebdomadaire garde son heure parisienne lors des changements d’heure', () => {
  for (const [maintenant, utc] of [
    ['2027-03-22T08:59:59Z', '2027-03-22T09:00:00Z'],
    ['2027-03-22T09:00:00Z', '2027-03-29T08:00:00Z'],
    ['2027-10-25T08:00:00Z', '2027-11-01T09:00:00Z'],
  ]) {
    const seance = prochaine(reunion, Date.parse(maintenant));
    assert.equal(seance.horaire, Date.parse(utc));
    assert.equal(seance.heureLocale, '10:00');
  }
});

test('Les séries par quinzaine sont ancrées sur la première date, avec une fin inclusive', () => {
  const serie = {...reunion, jour: '2026-12-28', recurrence: {frequence: 'quinzaine', fin: '2027-01-25'}};
  assert.deepEqual(dates(serie, '2026-12'), ['2026-12-28']);
  assert.deepEqual(dates(serie, '2027-01'), ['2027-01-11', '2027-01-25']);
  assert.equal(prochaine(serie, Date.parse('2027-01-25T09:00:00Z')), null);
});

test('Un jour mensuel absent est omis et une série sans fin reste consultable des décennies plus tard', () => {
  const serie = {...reunion, jour: '2026-01-31', recurrence: {frequence: 'mensuelle'}};
  assert.deepEqual(dates(serie, '2027-02'), []);
  assert.deepEqual(dates(serie, '2067-03'), ['2067-03-31']);
  assert.equal(prochaine(serie, Date.parse('2027-01-31T09:00:00Z')).jour, '2027-03-31');
  const bissextile = {...serie, jour: '2024-01-29'};
  assert.deepEqual(dates(bissextile, '2028-02'), ['2028-02-29']);
  assert.deepEqual(dates(bissextile, '2027-02'), []);
});

test('Les heures inexistantes sont omises et les heures répétées donnent une seule séance', () => {
  const serie = {...reunion, jour: '2027-03-21', heureLocale: '02:30'};
  assert.ok(!dates(serie, '2027-03').includes('2027-03-28'));
  const automne = duMois(serie, '2027-10').filter(item => item.jour === '2027-10-31');
  assert.equal(automne.length, 1);
  assert.equal(automne[0].horaire, Date.parse('2027-10-31T00:30:00Z'));
});

test('Le public et Drupal annoncent une séance par série et conservent les dates en archive', () => {
  const serie = {...reunion, recurrence: {frequence: 'hebdomadaire', fin: '2027-05-31'}};
  const publication = {url: serie.id, date: serie.jour, heure: serie.heureLocale, lieu: serie.lieu,
    titre: serie.titre, texte: serie.texte, recurrence: serie.recurrence, type: 'actualite'};
  const contenus = {evenements: [], soutenances: [], actualites: [publication]};
  // L’accueil public lit une carte seule, la page d’équipe lit aussi sa copie dans l’agenda.
  const fils = [
    (t, mois) => publicSite.preparer([serie], [], [], t, mois),
    (t, mois) => publicSite.preparer([serie], [serie], [], t, mois),
    (t, mois) => intranet.preparer(contenus, t, mois),
  ];
  for (const preparer of fils) {
    const edition = preparer(Date.parse('2027-03-23T00:00:00Z'), '2027-05');
    assert.deepEqual(edition.fil.map(item => item.jour), ['2027-03-29']);
    assert.equal(edition.fil[0].lieu, 'Salle A');
    assert.deepEqual(edition.calendrier.map(item => item.jour),
      ['2027-05-03', '2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31']);
    assert.equal(new Set(edition.calendrier.map(item => item.id)).size, 5);
    const archive = preparer(Date.parse('2027-06-01T12:00:00Z'), '2027-05');
    assert.equal(archive.fil.length, 0);
    assert.equal(archive.calendrier.length, 5);
  }
});

test('Les séances sans horaire restent dans le fil jusqu’à la fin du jour à Paris', () => {
  const serie = {...reunion, heureLocale: '', recurrence: {frequence: 'hebdomadaire', fin: reunion.jour}};
  assert.equal(prochaine(serie, Date.parse('2027-03-22T22:59:59Z')).jour, reunion.jour);
  assert.equal(prochaine(serie, Date.parse('2027-03-22T23:00:00Z')), null);
});

test('La dernière date représentable termine chaque série, même sans date de fin', () => {
  for (const frequence of ['hebdomadaire', 'quinzaine', 'mensuelle']) {
    const serie = {...reunion, jour: '9999-12-31', recurrence: {frequence}};
    assert.deepEqual(dates(serie, '9999-12'), [serie.jour]);
    assert.equal(prochaine(serie, Date.parse('9999-12-31T08:59:59Z')).jour, serie.jour);
    assert.equal(prochaine(serie, Date.parse('9999-12-31T09:00:00Z')), null);
    assert.equal(prochaine({...serie, heureLocale: ''}, Date.parse('9999-12-31T23:00:00Z')), null);
  }
});
