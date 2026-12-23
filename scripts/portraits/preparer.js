/** Prépare les deux formats publics des seules photos rattachées à une fiche.
 * Les originaux ne sont jamais modifiés. Exécuter avant scripts/build_site.py.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createCanvas, loadImage} = require('@napi-rs/canvas');
const portrait = require('./portrait.js');
const racine = path.resolve(__dirname, '../..');
const modele = fs.readFileSync(path.join(__dirname, 'pico/visage.bin'));
const score = portrait.detecteur(new Uint8Array(modele).buffer);

async function preparer(fichier) {
  // Décoder des octets locaux uniquement. Le décodeur applique l’orientation EXIF.
  const image = await loadImage(fs.readFileSync(fichier));
  // Garder le cadrage déjà validé dans « Mon équipe », même s’il est manuel.
  const valide = /-cadre-[0-9a-f]{10}\.jpg$/.test(fichier) && image.width === image.height;
  const cadre = valide ? null : portrait.cadrage(image, createCanvas(1, 1), score);
  if (!valide && !cadre) console.log('Photo entière conservée pour', path.basename(fichier));
  for (const [suffixe, taille, qualite] of [['.portrait.webp', 640, 90], ['.portrait-mini.webp', 160, 84]]) {
    const toile = portrait.dessiner(image, createCanvas(1, 1), cadre || portrait.entier(image.width, image.height), taille);
    fs.writeFileSync(fichier + suffixe, toile.toBuffer('image/webp', qualite));
  }
}

async function main() {
  const dossier = path.join(racine, 'content/membres');
  const photos = new Set();
  for (const fiche of fs.readdirSync(dossier).filter(n => n.endsWith('.json'))) {
    const {photo} = JSON.parse(fs.readFileSync(path.join(dossier, fiche), 'utf8'));
    if (!photo?.trim()) continue;
    const source = path.resolve(racine, photo.trim().replace(/^\/+/, ''));
    if (!source.startsWith(path.join(racine, 'assets') + path.sep) || !/\.(jpe?g|png|webp|gif)$/i.test(source)) {
      throw new Error('Photo de membre invalide dans ' + fiche);
    }
    photos.add(source);
  }
  for (const fichier of photos) await preparer(fichier);
  await require('./questions.js')(racine);
  console.log(photos.size + ' portrait(s) et miniature(s) préparés.');
}

if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = {preparer};
