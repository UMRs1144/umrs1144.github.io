'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {simulerPortraits, focusLies} = require('../interface/equipe.js');

test('aucune association sur le seul nom, aucune écriture pendant la simulation', () => {
  const fiches = new Map([['a', {sha: '1', fiche: {photo: 'a.jpg'}}], ['b', {sha: '2', fiche: {}}]]);
  const avant = structuredClone(fiches);
  const a = {id: 'a', fichier: {name: 'b.jpg', type: 'image/jpeg'}, action: 'remplacement', version: '1'};
  const b = {id: 'b', fichier: {name: 'a.jpg', type: 'image/jpeg'}, action: 'ajout', version: '2'};
  assert.deepEqual(simulerPortraits([a, b], fiches), []);
  for (const cas of [[], [b, b], [{...b, version: '0'}], [{...a, action: 'ajout'}], [{...b, action: 'remplacement'}],
    [{...b, id: ''}], [{...a, id: 'autre'}], [{...a, fichier: null}], Array(21).fill(a)]) {
    assert.ok(simulerPortraits(cas, fiches).length);
  }
  assert.deepEqual(fiches, avant);
  fiches.get('b').modifie = true;
  assert.equal(simulerPortraits([a, b], fiches).length, 1);
});

test('liens de Focus limités à une référence certaine et aux signataires autorisés', () => {
  const notice = {pmid: '123', doi: '', auteurs: [['Test', 'a']]};
  const item = {categorie: 'Résultats', lien_article: 'https://pubmed.ncbi.nlm.nih.gov/123/'};
  assert.deepEqual(focusLies('a', [item], [notice]), [item]);
  assert.deepEqual(focusLies('a', [item], [notice, notice]), []);
  assert.deepEqual(focusLies('b', [item], [notice]), []);
  assert.deepEqual(focusLies('a', [{...item, relations: 'equipes'}], [notice]), []);
});
