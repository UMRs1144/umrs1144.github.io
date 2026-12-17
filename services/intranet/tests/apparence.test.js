const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
test('Préférence du système puis choix manuel persistant', () => {
  const fichier = fs.readFileSync(require.resolve('../interface/apparence.js'), 'utf8');
  const media = {matches: false, addEventListener(type, cb) { this.changer = cb; }};
  const bouton = {setAttribute() {}, addEventListener(type, cb) { this.cliquer = cb; }};
  let choix = null;
  const contexte = {
    window: {matchMedia: () => media, addEventListener() {}},
    localStorage: {getItem: () => choix, setItem(cle, valeur) { choix = valeur; }},
    document: {documentElement: {dataset: {}}, querySelector: () => ({prepend() {}}), createElement: () => bouton},
  };
  const theme = () => contexte.document.documentElement.dataset.apparence;
  vm.runInNewContext(fichier, contexte);
  assert.equal(theme(), 'clair');
  media.matches = true;
  media.changer();
  assert.equal(theme(), 'sombre');
  bouton.cliquer();
  assert.equal(theme(), 'clair');
  media.changer();
  vm.runInNewContext(fichier, contexte);
  assert.equal(theme(), 'clair');
  bouton.cliquer();
  media.matches = false;
  media.changer();
  assert.equal(theme(), 'sombre');
});
