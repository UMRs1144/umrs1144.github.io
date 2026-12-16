const test = require('node:test');
const assert = require('node:assert/strict');
const {preparer} = require('../../assets/js/vie-equipe.js');

const nouvelle = (id, jour) => ({id, jour, titre: id});
const these = (nom, soutenance, statut = 'soutenue') => ({id: nom, prenom: 'Camille', nom, soutenance, statut});

test('À minuit à Paris, les archives quittent le fil et les annonces futures restent visibles', () => {
  const nouvelles = [nouvelle('réunion', '2026-12-01'), nouvelle('vœux', '2027-01-01')];
  const evenements = [nouvelle('séminaire', '2027-02-01')];
  const edition = preparer(nouvelles, evenements, [], Date.parse('2026-12-31T23:00:00Z'), '2026-12');
  assert.deepEqual(edition.fil.map(a => a.id), ['séminaire', 'vœux']);
  assert.ok(edition.calendrier.some(a => a.id === 'réunion'));
});

test('Les félicitations traversent le changement de mois et expirent au huitième jour', () => {
  const theses = [these('A', '2026-12-25'), these('B', '2026-12-24'), these('C', '2026-12-30', 'en cours')];
  const edition = preparer([], [], [], Date.parse('2027-01-01T10:00:00Z'), undefined, theses);
  assert.deepEqual(edition.fil.map(a => a.id), ['these|A']);
});

test('Le jour même, une soutenance confirmée passe de l’annonce aux félicitations à son horaire', () => {
  const jour = '2026-12-08';
  const horaire = Date.parse(jour + 'T13:00:00Z');
  const evenements = [{id: 'seance', jour, horaire, type: 'Soutenance', titre: 'Soutenance de Camille A'}];
  const edition = t => preparer([], evenements, [], t, undefined, [these('A', jour), these('B', jour)]);
  assert.deepEqual(edition(horaire - 1).fil.map(a => a.type), ['Soutenance']);
  assert.deepEqual(edition(horaire).fil.map(a => a.type), ['Félicitations']);
  assert.equal(edition(horaire).calendrier.length, 1);
});

test('Les publications de remplacement respectent aussi le mois courant', () => {
  const publications = [nouvelle('ancienne', '2026-11-30'), nouvelle('récente', '2026-12-01')];
  const edition = preparer([], [], publications, Date.parse('2026-12-08T15:00:00Z'));
  assert.deepEqual(edition.fil.map(a => a.id), ['récente']);
  assert.equal(edition.calendrier.length, 2);
});

test('Une fête en tête du fil jusqu’à minuit à Paris, sans masquer la soutenance du même jour', () => {
  const fete = {...nouvelle('fete', '2026-12-17'), une: true};
  const soutenance = {...nouvelle('these', '2026-12-17'), horaire: Date.parse('2026-12-17T15:00:00Z')};
  const fil = t => preparer([fete], [soutenance], [], Date.parse(t));
  for (const t of ['2026-12-14T12:00Z', '2026-12-17T22:59Z']) {
    assert.equal(fil(t).fil[0].id, 'fete');
    assert.deepEqual(fil(t).calendrier.map(e => e.id), ['fete', 'these']);
  }
  assert.equal(fil('2026-12-17T23:00Z').fil.length, 0);
  assert.equal(fil('2026-12-17T23:00Z').calendrier.length, 2);
});

test('Limiter le défilement de l’accueil conserve toutes les dates du calendrier', () => {
  const events = Array.from({length: 12}, (_, i) => nouvelle('séance ' + i, '2027-01-' + (10 + i)));
  const now = Date.parse('2027-01-02T10:00Z');
  const home = preparer([], events, [], now, undefined, [], false, 6);
  assert.deepEqual(home.fil, events.slice(0, 6));
  assert.deepEqual(home.calendrier, events);
  assert.deepEqual(preparer([], events, [], now).fil, events);
});

test('Une carte fixe reste dans le calendrier sans doublon dans le fil', () => {
  const focus = {...nouvelle('Focus', '2026-12-01'), carteAccueil: true};
  const rencontre = nouvelle('Rencontre', '2026-12-03');
  const home = preparer([focus, rencontre], [], [], Date.parse('2026-12-10T10:00Z'), undefined, [], false, 6);
  assert.deepEqual(home.fil, [rencontre]);
  assert.deepEqual(home.calendrier, [focus, rencontre]);
});
