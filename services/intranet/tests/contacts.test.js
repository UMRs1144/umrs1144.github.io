'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash, webcrypto} = require('node:crypto');
const R = require('../interface/equipe.js');
globalThis.crypto ??= webcrypto;

const adresse = 'test@example.org';
const empreintes = new Set([createHash('sha256').update(adresse).digest('hex')]);
const fiche = {prenom: 'Lou', nom: "D'Essai", categorie: 'permanent', equipe: '1', presentation: 'Biographie', photo: 'portrait.jpg'};

test('Un contact validé est identique sur la fiche et dans la liste', async () => {
  const m = R.membre('essai', {...fiche, email: ' ' + adresse + ' '});
  const ctx = R.contexte({contacts: await R.contactsPublics([m], empreintes)});
  for (const html of [ctx.teamMembers([m], 1), ctx.memberHero(m)]) {
    assert.ok(html.includes('mailto:' + adresse));
    assert.ok(html.includes('portrait.jpg'));
  }
});

test('Le repli du contact et le retrait du portrait ne modifient pas le brouillon', async () => {
  const m = R.membre('essai', {...fiche, email: 'autre@example.org', photo: ''});
  for (const liste of [empreintes, new Set(), undefined]) {
    const ctx = R.contexte({contacts: await R.contactsPublics([m], liste)});
    assert.doesNotMatch(ctx.teamMembers([m], 1), /person-mail|portrait.jpg/);
    const html = ctx.memberHero(m);
    assert.match(html, /Écrire via le secrétariat/);
    assert.match(html, /member-initials/);
    assert.doesNotMatch(html, /autre@example.org/);
    assert.equal(m.email, 'autre@example.org');
    assert.equal(m.presentation, fiche.presentation);
    assert.equal(m.photo, '');
  }
});
