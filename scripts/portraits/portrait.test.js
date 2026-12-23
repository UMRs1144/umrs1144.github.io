'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createCanvas, loadImage} = require('@napi-rs/canvas');
const portrait = require('./portrait.js');
const {preparer} = require('./preparer.js');

function fond(w, h) {
  const toile = createCanvas(w, h);
  const c = toile.getContext('2d');
  c.fillStyle = '#795457';
  c.fillRect(0, 0, w, h);
  return toile;
}

// Géométrie indépendante des membres présents ou non dans l’annuaire.
function cadrer(image, centres) {
  return portrait.cadrage(image, createCanvas(1, 1), (_, w, x, y, s) =>
    centres.some(cx => Math.abs(cx - x) < 6 && Math.abs(110 - y) < 6 && Math.abs(s - 90) < 7) ? 5 : 0);
}

test('photo paysage, visage excentré et marges blanches', () => {
  const image = fond(480, 240);
  const contexte = image.getContext('2d');
  contexte.fillStyle = '#fff';
  contexte.fillRect(0, 0, 480, 40);
  contexte.fillRect(0, 190, 480, 50);
  const {x, y, taille} = cadrer(image, [390]);
  assert.equal(y, 40);
  assert.equal(taille, 150);
  assert.ok(Math.abs(x + taille / 2 - 390) < 6);
});

test('photo entière en cas de doute, sans étirement ni coupe', () => {
  const image = fond(480, 240);
  for (const centres of [[], [100, 370]]) assert.equal(cadrer(image, centres), null);
  const cadre = portrait.entier(480, 240);
  assert.deepEqual(cadre, {x: 0, y: -120, taille: 480});
  const ctx = portrait.dessiner(image, createCanvas(1, 1), cadre, 160).getContext('2d');
  assert.equal(ctx.getImageData(80, 38, 1, 1).data[0], 246);
  assert.equal(ctx.getImageData(80, 42, 1, 1).data[0], 121);
  assert.equal(portrait.dessiner(image, createCanvas(1, 1), cadre).width, 480);
});

test('orientation téléphonique, source intacte et tailles de publication', async t => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'portraits-'));
  t.after(() => fs.rmSync(dossier, {recursive: true, force: true}));
  const fichier = path.join(dossier, 'image.jpg');
  const jpg = fond(900, 600).toBuffer('image/jpeg');
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex');
  const original = Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]);
  fs.writeFileSync(fichier, original);
  await preparer(fichier);
  assert.deepEqual(fs.readFileSync(fichier), original);
  for (const [fin, taille] of [['.portrait.webp', 640], ['.portrait-mini.webp', 160]]) {
    const resultat = await loadImage(fs.readFileSync(fichier + fin));
    assert.deepEqual([resultat.width, resultat.height], [taille, taille]);
    const c = createCanvas(taille, taille).getContext('2d');
    c.drawImage(resultat, 0, 0);
    assert.ok(c.getImageData(5, taille / 2, 1, 1).data[0] > 225);
    assert.ok(c.getImageData(taille / 2, 5, 1, 1).data[0] < 145);
  }
});

test('petit portrait cadré, deux tailles sans agrandissement, remplacement complet', async t => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'portraits-'));
  t.after(() => fs.rmSync(dossier, {recursive: true, force: true}));
  const fichier = path.join(dossier, 'essai-cadre-a012345678.jpg');
  for (const taille of [30, 200]) {
    const source = fond(taille, taille).toBuffer('image/jpeg');
    fs.writeFileSync(fichier, source);
    await preparer(fichier);
    for (const [fin, max] of [['.portrait.webp', 640], ['.portrait-mini.webp', 160]]) {
      const image = await loadImage(fs.readFileSync(fichier + fin));
      assert.equal(image.width, Math.min(max, taille));
      assert.equal(image.width, image.height);
    }
    assert.deepEqual(fs.readFileSync(fichier), source);
  }
});
