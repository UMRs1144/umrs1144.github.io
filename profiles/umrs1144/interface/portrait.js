/**
 * Cadrage commun à « Mon équipe » et à la publication du site.
 * Détection locale adaptée de pico.js (Nenad Markuš, MIT, voir pico/LICENSE.txt).
 * Aucune donnée de détection n’est conservée.
 */
const PortraitUMR = (() => {
  'use strict';
  const borner = (v, min, max) => Math.min(max, Math.max(min, v));

  // Cascade facefinder v3. Chaque arbre compare six paires de pixels avant
  // d’ajouter le score d’une feuille et d’éliminer les candidats trop faibles.
  function detecteur(octets) {
    const vue = new DataView(octets);
    const profondeur = vue.getInt32(8, true), nombre = vue.getInt32(12, true);
    if (profondeur !== 6 || nombre !== 468 || vue.byteLength !== 16 + nombre * 512) {
      throw new Error('Modèle de cadrage illisible.');
    }
    const tests = new Int8Array(octets);
    return function score(pixels, largeur, x, y, taille) {
      let somme = 0, seuil;
      for (let t = 16; t < tests.length; t += 512) {
        let noeud = 1;
        while (noeud < 64) {
          const i = t + (noeud - 1) * 4;
          const a = (y + ((tests[i] * taille) >> 8)) * largeur + x + ((tests[i + 1] * taille) >> 8);
          const b = (y + ((tests[i + 2] * taille) >> 8)) * largeur + x + ((tests[i + 3] * taille) >> 8);
          noeud = 2 * noeud + (pixels[a] <= pixels[b]);
        }
        somme += vue.getFloat32(t + 252 + 4 * (noeud - 64), true);
        seuil = vue.getFloat32(t + 508, true);
        if (somme <= seuil) return 0;
      }
      return somme - seuil;
    };
  }

  function visages(pixels, w, h, score) {
    const candidats = [];
    for (let s = 32; s <= Math.min(w, h); s *= 1.1) {
      const pas = Math.floor(s * .07), bord = Math.ceil(s / 2);
      for (let y = bord; y <= h - bord; y += pas) {
        for (let x = bord; x <= w - bord; x += pas) {
          const q = score(pixels, w, x, y, s);
          if (q > 0) candidats.push({x, y, s, q});
        }
      }
    }
    // Regrouper les votes autour de chaque visage, ignorer les réponses isolées.
    const groupes = [];
    for (const p of candidats.sort((a, b) => b.q - a.q)) {
      let groupe = groupes.find(g => Math.hypot(p.x - g.x, p.y - g.y) < .42 * Math.max(p.s, g.s));
      if (!groupe) {
        groupe = {x: 0, y: 0, s: 0, q: 0};
        groupes.push(groupe);
      }
      groupe.q += p.q;
      for (const k of ['x', 'y', 's']) groupe[k] += (p[k] - groupe[k]) * p.q / groupe.q;
    }
    return groupes.filter(g => g.q >= 16);
  }

  // Retirer les marges blanches ou noires d’une photo déjà mise en page.
  // Une ligne doit être unie sur toute sa largeur. Ne pas rogner un fond clair.
  function marges(pixels, w, h) {
    function bande(debut, pas, ligne, longueur, limite) {
      const blanc = pixels[debut] > 250;
      let n = 0;
      for (; n < limite * .4; n++) {
        for (let i = 0; i < longueur; i++) {
          const v = pixels[debut + pas * n + ligne * i];
          if (blanc ? v < 250 : v > 5) return n >= limite * .025 ? n : 0;
        }
      }
      return 0;
    }
    return {haut: bande(0, w, 1, w, h), bas: bande((h - 1) * w, -w, 1, w, h),
      gauche: bande(0, 1, w, h, w), droite: bande(w - 1, -1, w, h, w)};
  }

  function entier(w, h) {
    const taille = Math.max(w, h);
    return {x: (w - taille) / 2, y: (h - taille) / 2, taille};
  }

  function cadrage(image, toile, score) {
    const {width: largeur, height: hauteur} = image;
    const k = Math.min(1, 480 / Math.max(largeur, hauteur));
    const w = toile.width = Math.max(1, Math.round(largeur * k));
    const h = toile.height = Math.max(1, Math.round(hauteur * k));
    const ctx = toile.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;
    const pixels = new Uint8Array(w * h);
    for (let i = 0; i < pixels.length; i++) {
      pixels[i] = .299 * rgba[4 * i] + .587 * rgba[4 * i + 1] + .114 * rgba[4 * i + 2];
    }
    const trouves = visages(pixels, w, h, score);
    // Aucun choix arbitraire sur une photo de groupe ou un profil incertain.
    if (trouves.length !== 1) return null;
    const {x, y, s} = trouves[0];
    const {haut, bas, gauche, droite} = marges(pixels, w, h);
    const cote = Math.min(w - gauche - droite, h - haut - bas, s * 1.85);
    if (cote < s * 1.12) return null;
    // Un peu d’espace au-dessus de la tête, y compris sur les gros plans.
    const cx = Math.abs(w / 2 - x) < .16 * cote ? x + (w / 2 - x) * .4 : x;
    const sommet = y - Math.min(cote - .55 * s, Math.max(cote * .49, 1.04 * s));
    const taille = Math.min(largeur, hauteur, Math.round(cote / k));
    return {
      x: borner(Math.round(borner(cx - cote / 2, gauche, w - droite - cote) / k), 0, largeur - taille),
      y: borner(Math.round(borner(sommet, haut, h - bas - cote) / k), 0, hauteur - taille),
      taille,
    };
  }

  function dessiner(image, toile, cadre, maximum = 640) {
    const {x, y, taille} = cadre;
    const cote = Math.max(1, Math.min(maximum, Math.round(taille)));
    if (toile.width !== cote) toile.width = cote;
    if (toile.height !== cote) toile.height = cote;
    const ctx = toile.getContext('2d');
    ctx.fillStyle = '#f6f2ef';
    ctx.fillRect(0, 0, cote, cote);
    ctx.imageSmoothingQuality = 'high';
    const k = cote / taille;
    ctx.drawImage(image, -x * k, -y * k, image.width * k, image.height * k);
    return toile;
  }

  return {detecteur, cadrage, entier, dessiner};
})();
if (typeof module !== 'undefined') module.exports = PortraitUMR;
