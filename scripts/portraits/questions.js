/** Réductions sans recadrage des images choisies par les cinq équipes. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createCanvas, loadImage} = require('@napi-rs/canvas');

async function variantes(racine) {
  const sources = new Set();
  const dossier = path.join(racine, 'content/equipes');
  for (const nom of fs.readdirSync(dossier).filter(f => /\.json$/.test(f))) {
    const t = JSON.parse(fs.readFileSync(path.join(dossier, nom), 'utf8'));
    for (const media of [t.visuel_question, t.scene_equipe]) {
      if (media?.affichage !== 'off' && media?.image) sources.add(media.image);
    }
    for (const section of [t, ...(t.axes || [])]) {
      for (const item of section.illustrations || []) sources.add(item.image);
    }
    sources.add(t.illustration);
  }
  for (const source of sources) {
    const chemin = path.resolve(racine, source.replace(/^\/+/, ''));
    if (!chemin.startsWith(path.join(racine, 'assets/img') + path.sep) || !/\.(jpe?g|png|webp)$/i.test(chemin)) {
      throw new Error('Image de question invalide');
    }
    if (!fs.existsSync(chemin)) continue;
    const image = await loadImage(fs.readFileSync(chemin));
    for (const w of [352, 640, 960]) {
      if (w >= image.width) continue;
      const h = Math.max(1, Math.round(image.height * w / image.width));
      const toile = createCanvas(w, h);
      const ctx = toile.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, w, h);
      fs.writeFileSync(chemin + '.question-' + w + '.webp', toile.toBuffer('image/webp', 86));
    }
  }
}

module.exports = variantes;
