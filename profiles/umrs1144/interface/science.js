/** Aperçu bilingue commun aux deux éditeurs. Le site public sert du HTML sans script. */
const ScienceOuverte = (() => {
  'use strict';
  const categories = {
    article: ['Article', 'Article'], logiciel: ['Logiciel', 'Software'], donnees: ['Jeu de données', 'Dataset'],
    protocole: ['Protocole', 'Protocol'], atlas: ['Atlas', 'Atlas'], depot: ['Dépôt', 'Repository'],
  };
  const champs = ['id', 'nature', 'affichage', 'pmid', 'url', 'titre', 'titre_en', 'version',
    'description', 'description_en', 'licence', 'conditions'];
  const echapper = s => String(s || '').replace(/[&<>"']/g, c =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;'})[c]);
  const lien = (url, nom) => '<a href="' + echapper(url) + '">' + echapper(nom) + '</a>';
  function publicHTTPS(url) {
    if (!/^https:\/\/[^\s\\<>"']+$/.test(url || '')) return false;
    try {
      const cible = new URL(url);
      return !cible.username && !cible.password;
    } catch { return false; }
  }
  const pages = ['publications/science-ouverte.html', 'publications/open-science.html'];

  function selection(equipes, notices, config) {
    if (config?.affichage !== 'oui' || !Array.isArray(notices)) return [];
    const liste = [];
    for (const num of new Set(config.ordre.trim().split(/\s+/))) {
      if (!/^[1-5]$/.test(num)) continue;
      for (const [i, r] of (equipes[num] || []).entries()) {
        if (r.affichage !== 'oui' || !Object.hasOwn(categories, r.nature) || config[r.nature] !== 'oui') continue;
        const articles = r.pmid ? notices.filter(a => a.pmid === r.pmid) : [];
        const p = articles[0] || {};
        if (r.pmid && (articles.length !== 1 || !p.affilie || !p.equipes.includes(Number(num)))) continue;
        const article = r.nature === 'article';
        const url = article ? p.lecture : r.url;
        if (!publicHTTPS(url) || (article && !p.titre) || (r.conditions && !publicHTTPS(r.conditions))) continue;
        if (!article && !(r.titre && r.titre_en && r.description && r.description_en && r.version)) continue;
        const id = 'r-' + num + '-' + (r.id || 'apercu-' + i);
        if (/^r-[1-5]-[a-z0-9-]{1,60}$/.test(id)) liste.push({id, num, r, p, url, article});
      }
    }
    return liste;
  }

  function page(liste, regles, anglais) {
    if (!liste.length) return '';
    const tr = (fr, en) => anglais ? en : fr;
    const texte = (cle, obj = regles) => echapper(obj[cle + tr('', '_en')]);
    const groupe = (liens, titre = '') => liens.length ? '<p>' + (titre ? titre + ' · ' : '') + liens.join(' · ') + '</p>' : '';
    const accueil = lien(tr('index.html', 'en.html'), tr('Accueil', 'Home'));
    const retour = lien(tr('publications.html', 'publications-en.html'), 'Publications');
    const nav = new Map(), corps = [];
    for (const {id, num, r, p, url, article} of liste) {
      const equipe = tr('Équipe ', 'Team ') + num;
      if (!nav.has(num)) nav.set(num, lien('#' + id, equipe));
      const genres = {synthese: tr('Synthèse', 'Review'), revue: tr('Revue de la littérature', 'Literature review'),
        meta: tr('Revue systématique et méta-analyse', 'Systematic review and meta-analysis')};
      const genre = (article && genres[p.type]) || categories[r.nature][Number(anglais)];
      const meta = [genre, article ? p.annee : r.version, article && p.revue].filter(Boolean).join(' · ');
      const refs = [], focus = anglais ? p.focus_en : p.focus;
      if (p.pmid) refs.push(lien('https://pubmed.ncbi.nlm.nih.gov/' + p.pmid + '/', 'PMID ' + p.pmid));
      if (p.doi) refs.push(lien('https://doi.org/' + p.doi, 'DOI ' + p.doi));
      if (focus) refs.push(lien(tr('actualites/', 'news/') + focus + '.html', tr('Lire le Focus', 'Read the highlight')));
      const auteurs = (p.auteurs || []).map(([nom, mid]) => lien(tr('membres/', 'people/') + mid + '.html', nom));
      let droits = tr('Vérifiez les droits auprès de la source avant toute réutilisation.',
        'Check the terms with the source before reusing this work.');
      if (r.licence && r.conditions) {
        droits = lien(r.conditions, r.licence);
        if (r.conditions === 'https://creativecommons.org/licenses/by/4.0/') droits += tr(
          ' · Citez les auteurs et la source, indiquez la licence et signalez les modifications.',
          ' · Credit the authors and source, link to the licence and indicate changes.');
      }
      const description = texte('description', r);
      corps.push('<article class="open-entry t' + num + '" id="' + id + '"><div><p class="eyebrow">'
        + lien(tr('equipe-', 'team-') + num + '.html', equipe) + ' · ' + echapper(meta) + '</p><h2>'
        + (article ? echapper(p.titre) : texte('titre', r)) + '</h2>' + (description ? '<p>' + description + '</p>' : '')
        + groupe(refs) + groupe(auteurs, tr('Signataires dans l’annuaire', 'Authors in the directory')) + '</div>'
        + '<div class="open-use"><a class="btn btn-accent" href="' + echapper(url) + '">' + texte(article ? 'lire' : 'ouvrir')
        + ' →</a><p class="eyebrow">' + texte('usage') + '</p><p>' + droits + '</p></div></article>');
    }
    return '<section class="page-hero"><div class="container"><nav class="breadcrumb" aria-label="' + tr('Fil d’Ariane', 'Breadcrumb')
      + '">' + accueil + ' / ' + retour + ' / ' + texte('titre') + '</nav>'
      + '<h1>' + texte('titre') + '</h1><p>' + texte('intro') + '</p></div></section>'
      + '<div class="container open-works"><nav aria-label="' + tr('Équipes', 'Teams') + '">'
      + [...nav.values()].join('') + '</nav>' + corps.join('') + '</div>';
  }
  return {categories, champs, pages, selection, page};
})();
if (typeof module !== 'undefined') module.exports = ScienceOuverte;
