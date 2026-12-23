/** Vérifie aussi en local la déclaration du script d’aperçu contrôlée pendant la construction de Drupal. */
'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {join} = require('node:path');

test('la politique du navigateur autorise le script intégré de l’aperçu', () => {
  const fichier = nom => readFileSync(join(__dirname, '..', nom), 'utf8');
  const source = fichier('interface/equipe.js').match(/const SCRIPT_APERCU = \x60([\s\S]+?)\x60;/);
  assert.ok(source);
  const empreinte = createHash('sha256').update(source[1]).digest('base64');
  const directive = fichier('apache.conf').match(/\bscript-src\s+([^;]+)/);
  assert.ok(directive);
  assert.ok(directive[1].split(/\s+/).includes("'sha256-" + empreinte + "'"), 'Revoir le script intégré et son empreinte dans apache.conf.');
});
