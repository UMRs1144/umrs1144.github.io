/**
 * @file
 * Mon équipe : éditeur de la page publique d'une équipe, avec aperçu de la vraie page de umrs1144.fr.
 *
 * 1. RenduSite : copie fidèle, en JavaScript, des fonctions de scripts/build_site.py qui produisent les blocs
 *    d'une page d'équipe et le haut d'une fiche membre (md, md_inline, team_hero, axes_block, team_members…).
 *    Toute évolution de ces fonctions côté Python doit être reportée ici ; tests/equipe-rendu.test.js compare
 *    les deux sur les vraies fiches.
 * 2. L'application : charge les fiches du dépôt, garde un brouillon (modifications champ par champ, sur cet
 *    ordinateur), affiche l'aperçu, publie, puis suit la mise en ligne.
 *
 * Tout texte saisi est inséré dans l'éditeur avec textContent ; dans l'aperçu, il passe par esc() comme sur le site,
 * et l'aperçu tourne dans un cadre isolé (sandbox sans même origine).
 */
const RenduSite = (function () {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

  /** norm() : minuscules sans accents, espaces simplifiés. */
  const norm = (s) => String(s || '').normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  const W = '[\\p{L}\\p{N}_]';   // \w de Python (Unicode)

  /** md_inline() : **gras**, *italique* / _italique_, [lien](url), échappements \*. */
  function mdInline(t) {
    const keep = [];
    t = t.replace(/\\([\\`*_{}[\]()#+\-.!<>])/g, (m, c) => { keep.push(c); return '\u0000' + (keep.length - 1) + '\u0000'; });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => '<a href="' + url.replace(/"/g, '%22') + '">' + txt + '</a>');
    t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    t = t.replace(new RegExp('(?<![\\p{L}\\p{N}_*])\\*(?!\\s)(.+?)(?<!\\s)\\*(?![\\p{L}\\p{N}_*])', 'gu'), '<em>$1</em>');
    t = t.replace(new RegExp('(?<!' + W + ')_(?!\\s)(.+?)(?<!\\s)_(?!' + W + ')', 'gu'), '<em>$1</em>');
    keep.forEach((v, i) => { t = t.split('\u0000' + i + '\u0000').join(v === '<' || v === '>' ? esc(v) : v); });
    return t;
  }

  /** md() : paragraphes, listes « - », titres ## et ###, blocs HTML bruts (refusés à la publication). */
  function md(text, firstClass, illustrations = [], source = s => s) {
    const out = [];
    const blocs = String(text || '').replace(/\r\n/g, '\n').trim().split(/\n\s*\n/);
    for (const block of blocs) {
      if (!block.trim()) continue;
      const lines = block.split('\n').map((l) => l.replace(/\s+$/, ''));
      if (lines[0].replace(/^\s+/, '').startsWith('<')) {
        out.push(block.trim());
      }
      else if (lines.filter((l) => l.trim()).every((l) => /^\s*[-*] /.test(l))) {
        out.push('<ul>\n' + lines.filter((l) => l.trim()).map((l) => '<li>' + mdInline(l.replace(/^\s*[-*] /, '')) + '</li>').join('\n') + '\n</ul>');
      }
      else if (lines[0].startsWith('### ')) {
        out.push('<h4>' + mdInline(lines[0].slice(4)) + '</h4>');
      }
      else if (lines[0].startsWith('## ')) {
        out.push('<h3>' + mdInline(lines[0].slice(3)) + '</h3>');
      }
      else {
        const cls = firstClass && !out.length ? ' class="' + firstClass + '"' : '';
        out.push('<p' + cls + '>' + mdInline(lines.map((l) => l.trim()).join(' ')) + '</p>');
      }
    }
    const longueur = out.length;
    for (const item of [...illustrations].sort((a, b) => a.apres - b.apres).reverse()) {
      const legende = item.legende ? '<figcaption>' + esc(item.legende) + '</figcaption>' : '';
      out.splice(Math.min(item.apres, longueur), 0, '<figure class="text-figure"><picture><img src="'
        + esc(source(item.image)) + '" loading="lazy" alt="' + esc(item.alt) + '"></picture>' + legende + '</figure>');
    }
    return out.join('\n');
  }

  const SVG = (corps) => '<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    + 'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + corps + '</svg>';
  const COURRIER = '<rect x="3" y="5.5" width="18" height="13" rx="2" fill="currentColor" fill-opacity=".18"/><path d="m3.5 7 8.5 6.5L20.5 7"/>';
  const ORCID_ICON = '<svg class="orcid-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="12" fill="#A6CE39"/><circle cx="7.6" cy="6.9" r="1.15" fill="#fff"/>'
    + '<path fill="#fff" d="M6.7 9.4h1.8v8.2H6.7z"/><path fill="#fff" fill-rule="evenodd" '
    + 'd="M10.4 9.4h3.4c2.6 0 4.3 1.7 4.3 4.1s-1.7 4.1-4.3 4.1h-3.4zm1.8 1.5v5.2h1.5c1.6 0 2.6-1 2.6-2.6s-1-2.6-2.6-2.6z"/></svg>';

  const CATEGORIES = {
    'permanent': 'Personnel permanent', 'non-permanent': 'Personnel non permanent', 'these-soutenue': 'Thèse soutenue',
    'doctorat-annonce': 'Arrivée en doctorat annoncée', 'doctorant': 'Doctorat en cours', 'postdoc': 'Post-doctorat',
    'etudiant': 'Étudiant ou étudiante', 'stagiaire': 'Stagiaire',
  };
  const TEAM_ROLES = [
    ['chef', "Chef d'équipe", "Chefs d'équipe"],
    ['hospitalo-universitaire', 'Praticien hospitalier et enseignant-chercheur', 'Praticiens hospitaliers et enseignants-chercheurs'],
    ['chercheur', 'Chercheur', 'Chercheurs'],
    ['enseignant-chercheur', 'Enseignant-chercheur', 'Enseignants-chercheurs'], ['praticien', 'Praticien hospitalier', 'Praticiens hospitaliers'],
    ['ingenieur-technicien', 'Technicien ou ingénieur', 'Techniciens et ingénieurs'],
    ['these-soutenue', 'Thèse soutenue', 'Thèses soutenues'], ['doctorat-annonce', 'Arrivée en doctorat annoncée', 'Arrivées en doctorat annoncées'],
    ['doctorant', 'Doctorant', 'Doctorants'], ['etudiant', 'Étudiant', 'Étudiants'],
    ['stagiaire', 'Stagiaire', 'Stagiaires'], ['gestionnaire', 'Gestionnaire', 'Gestionnaires'],
    ['autre', 'Autre membre', 'Autres membres'],
  ];
  const GRADES = {
    'PU-PH': 'Professeur des universités - praticien hospitalier', 'MCU-PH': 'Maître de conférences des universités - praticien hospitalier',
    'MCF': 'Maître de conférences', 'PR': 'Professeur des universités', 'PU': 'Professeur des universités', 'DR': 'Directeur de recherche',
    'DR émérite': 'Directeur de recherche émérite', 'CR': 'Chargé de recherche', 'PH': 'Praticien hospitalier',
    'AHU': 'Assistant hospitalo-universitaire', 'Postdoc': 'Chercheur post-doctoral', 'IE': "Ingénieur d'études", 'AI': 'Assistant ingénieur',
    'TCH': 'Technicien',
  };

  /**
   * Membre préparé comme load_members() : champs en texte, nom complet. `source` résout une image (chemin du dépôt
   * ou image nouvellement ajoutée) en adresse affichable.
   */
  function membre(id, fiche) {
    const m = {id, parcours_fiche: fiche.parcours_fiche};
    for (const k of ['prenom', 'nom', 'grade', 'equipe', 'categorie', 'fonction', 'orcid', 'site', 'email', 'photo', 'presentation', 'presentation_en', 'role_equipe', 'direction_these', 'these_url', 'libelle_grade']) {
      m[k] = String(fiche[k] ?? '').trim();
    }
    const affiche = fiche.nom_affiche?.trim();
    if (affiche && norm(affiche) === norm((m.prenom + ' ' + m.nom).trim())) {
      m.nom = affiche.slice(m.prenom.length).trim();
      m.prenom = affiche.slice(0, m.prenom.length);
    }
    m.nom = m.nom.toUpperCase();
    if (/^(tech|tch)$/i.test(m.grade)) m.grade = 'TCH';
    m.nom_complet = (m.prenom + ' ' + m.nom).trim();
    return m;
  }

  const trier = (liste) => liste.slice().sort((a, b) => {
    const x = norm(a.nom), y = norm(b.nom);
    return x < y ? -1 : x > y ? 1 : (norm(a.prenom) < norm(b.prenom) ? -1 : norm(a.prenom) > norm(b.prenom) ? 1 : 0);
  });

  function teamRole(m) {
    const num = m.equipe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (m.equipe && new RegExp("co-direction de l'équipe " + num + '(?![\\p{L}\\p{N}_])', 'iu').test(m.fonction)) return 'chef';
    if (m.role_equipe === 'chef') return 'chef';
    if (['PUPH', 'MCUPH', 'MCFPH'].includes(m.grade.replace(/[-\s]+/g, '').toUpperCase())) return 'hospitalo-universitaire';
    if (m.role_equipe) return m.role_equipe;
    if (['doctorant', 'doctorat-annonce', 'these-soutenue', 'etudiant', 'stagiaire'].includes(m.categorie)) return m.categorie;
    const g = m.grade.toUpperCase().replace(/ /g, '');
    if (g === 'STAGIAIRE') return 'stagiaire';
    if (g.startsWith('DR') || g.startsWith('CR') || g === 'POSTDOC') return 'chercheur';
    if (['PU', 'MCU', 'MCF', 'PR', 'AHU', 'CCA'].some((p) => g.startsWith(p))) return 'enseignant-chercheur';
    if (g.startsWith('PH')) return 'praticien';
    if (['IE', 'IR', 'AI', 'ASI', 'TCH', 'TECH', 'ADJ'].some((p) => g.startsWith(p))) return 'ingenieur-technicien';
    return 'autre';
  }

  function initials(m) {
    const first = m.prenom.replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 1);
    const last = m.nom.replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 1);
    return (first + last).toUpperCase();
  }

  const memberUrl = (m) => 'membres/' + m.id + '.html';

  // Les coordonnées saisies restent dans la fiche. Seuls les liens de l'aperçu
  // suivent la liste publique utilisée par load_members() sur la même révision.
  async function contactsPublics(membres, empreintes) {
    const adresses = new Set(membres.map(m => m.email).filter(Boolean));
    const publics = new Set();
    if (!globalThis.crypto?.subtle || !empreintes?.size) return publics;
    await Promise.all([...adresses].map(async adresse => {
      const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(adresse));
      const empreinte = Array.from(new Uint8Array(octets), n => n.toString(16).padStart(2, '0')).join('');
      if (empreintes.has(empreinte)) publics.add(adresse);
    }));
    return publics;
  }

  /** Fabrique les fonctions de rendu pour un contexte : portraits de l'équipe, résolution des images. */
  function contexte(opts) {
    const actifs = rows => rows.filter(m => !['these-soutenue', 'doctorat-annonce'].includes(m.categorie));
    const source = opts.source || ((s) => s);
    const flous = opts.flous || new Set();     // images qui ont une variante floutée (-flou.jpg) sur le site
    const pic = (src, alt, lazy = true) => '<picture><img src="' + esc(source(src, lazy)) + '"' + (lazy ? ' loading="lazy"' : '') + ' alt="' + esc(alt || '') + '"></picture>';

    function avatar(m, size) {
      const cls = 'avatar' + (size ? ' avatar-' + size : '') + ' t' + (m.equipe || '0');
      const src = m.photo;
      if (src) return '<span class="' + cls + ' has-photo" aria-hidden="true">' + pic(src) + '</span>';
      return '<span class="' + cls + '" aria-hidden="true">' + esc(initials(m)) + '</span>';
    }

    const mailLink = (m) => opts.contacts?.has(m.email)
      ? '<a class="person-mail" href="mailto:' + esc(m.email) + '">' + SVG(COURRIER) + '<span>Contacter</span></a>' : '';
    const orcidLink = (m) => m.orcid
      ? '<a class="orcid" href="https://orcid.org/' + m.orcid + '" aria-label="Profil ORCID de ' + esc(m.nom_complet) + '">' + ORCID_ICON + '<span>ORCID</span></a>' : '';

    function carousel(slides, label) {
      const fig = (sl, i) => {
        let cls = sl.ajustement === 'contenir' ? 'carousel-slide fit-contain' : 'carousel-slide';
        cls += ({haut: ' focus-top', bas: ' focus-bottom'})[sl.point_focal || ''] || '';
        const cap = sl.legende || '';
        const base = sl.image.replace(/^\//, '');
        const fond = flous.has(base) ? base.replace(/\.[^.]+$/, '') + '-flou.jpg' : source(sl.image);
        const style = sl.ajustement === 'contenir' ? ' style="background-image: url(&#39;' + esc(fond) + '&#39;)"' : '';
        return '<figure class="' + cls + '"' + style + '>' + pic(sl.image, sl.conceptuelle ? '' : cap, i !== 0)
          + (cap ? '<figcaption>' + esc(cap) + '</figcaption>' : '') + '</figure>';
      };
      if (slides.length === 1) return '<div class="carousel single">' + fig(slides[0], 0) + '</div>';
      return '<section class="carousel" data-carousel aria-roledescription="carrousel" aria-label="' + esc(label) + '">\n'
        + '  <div class="carousel-track" tabindex="0">' + slides.map(fig).join('') + '</div>\n'
        + '  <div class="carousel-controls js-only"><button type="button" class="carousel-prev" aria-label="Image précédente">'
        + '<span aria-hidden="true">&#8249;</span></button><div class="carousel-dots"></div>'
        + '<button type="button" class="carousel-next" aria-label="Image suivante"><span aria-hidden="true">&#8250;</span></button></div>\n'
        + '  <p class="visually-hidden carousel-status" aria-live="polite"></p>\n</section>';
    }

    function teamHero(t, members) {
      // Même planche, légende et liens de codirection que sur la page publique.
      const title = t.titre.match(/^(.+?)\s*«\s*(Transand)\s*»$/);
      if (t.num === 5 && title && t.diaporama.length === 1) {
        const slide = t.diaporama[0];
        const names = t.codirection.map(label => {
          const plain = label.split(' (')[0].replace(/^(Pr|Dr) /, '');
          const matches = members.filter(m => m.equipe === '5' && norm(m.nom_complet) === norm(plain));
          return matches.length === 1 ? '<a href="' + memberUrl(matches[0]) + '">' + esc(label) + '</a>' : esc(label);
        });
        return '<section class="team-hero team-plate"><div class="container team-hero-text"><div>'
          + '<a class="plate-back" href="equipes.html"><span aria-hidden="true">←</span> Les cinq équipes</a>'
          + '<p class="eyebrow team-eyebrow t5">Équipe 5 · UMR-S 1144</p>'
          + '<h1>' + esc(title[2]) + '</h1><p class="plate-subtitle">' + esc(title[1]) + '</p>'
          + (names.length ? '<p class="leads"><span>Codirection</span>' + names.join(' et ') + '</p>' : '')
          + '</div><figure>' + pic(slide.image, '', false) + (t.logo ? pic(t.logo, 'Logo de l’équipe 5', false) : '')
          + '<figcaption>' + esc(slide.legende || '') + '</figcaption></figure></div></section>';
      }
      const banner = t.diaporama.length ? carousel(t.diaporama, "Images de l'équipe " + t.num) : '';
      return '<section class="team-hero">' + (banner ? '<div class="team-banner">' + banner + '</div>' : '') + '<div class="container team-hero-text">'
        + '<nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a> / Recherche / '
        + '<a href="equipes.html">Nos équipes</a> / Équipe ' + t.num + '</nav><div class="team-title">'
        + (t.logo ? '<div class="team-logo">' + pic(t.logo, "Logo de l'équipe " + t.num, false) + '</div>' : '') + '<div>'
        + '<p class="eyebrow team-eyebrow t' + t.num + '">Équipe ' + t.num + '</p><h1>' + esc(t.titre) + '</h1>'
        + (t.codirection.length ? '<p class="leads">' + esc(t.codirection.join(' et ')) + '</p>' : '') + '</div></div></div></section>';
    }

    function teamFunding(t) {
      if (!t.financements?.length) return '';
      const rows = t.financements.map(f => '<li>' + (f.logo ? pic(f.logo) : '')
        + '<div><h3>' + esc(f.organisme.trim()) + '</h3><p>' + esc(f.texte.trim()) + '</p></div></li>');
      return '<section class="team-funding" id="financements" aria-labelledby="titre-financements">'
        + '<h2 id="titre-financements">Financements de l’équipe</h2><ul>' + rows.join('') + '</ul></section>';
    }

    function teamTabs(t, avecFormation) {
      const tabs = [];
      if (t.presentation || t.illustrations?.length) tabs.push(['presentation', 'Présentation']);
      tabs.push(['axes', 'Axes de recherche'], ['membres', 'Membres'], ['vie-equipe', 'Actualités de l’équipe'], ['recrutement', 'Recrutement'], ['publications', 'Publications récentes']);
      if (t.financements?.length) tabs.splice(-2, 0, ['financements', 'Financements']);
      if (avecFormation) tabs.push(['formation', 'Formation']);
      if (t.publications_phares.length) tabs.push(['publications-phares', 'Publications phares']);
      const icons = {recrutement: 'join', 'vie-equipe': 'news', presentation: 'institute', axes: 'network', membres: 'people', publications: 'book', financements: 'support', formation: 'degree', 'publications-phares': 'feature'};
      return '<nav class="section-tabs" aria-label="Sections de la page"><div class="container"><ul>'
        + tabs.map(([k, v]) => '<li><a href="#' + k + '"><svg class="section-icon" width="20" height="20" aria-hidden="true" focusable="false">'
          + '<use href="assets/img/navigation.svg#' + icons[k] + '"/></svg>' + esc(v) + '</a></li>').join('') + '</ul></div></nav>';
    }

    function personLink(label, annuaire) {
      const toks = (x) => norm(x).replace(/-/g, ' ').replace(/\./g, ' ').split(' ').filter(Boolean);
      const parts = toks(label);
      if (!parts.length) return esc(label);
      const initial = parts.length > 1 && parts[0].length === 1 ? parts[0] : '';
      const family = initial ? parts.slice(1) : parts;
      const hits = annuaire.filter((m) => {
        const noms = new Set(toks(m.nom));
        const prenoms = toks(m.prenom);
        return family.every((f) => noms.has(f)) && (!initial || (prenoms.length && prenoms[0][0] === initial));
      });
      return hits.length === 1 ? '<a href="' + memberUrl(hits[0]) + '">' + esc(label) + '</a>' : esc(label);
    }

    function axesBlock(t, annuaire) {
      const labels = t.axes.map((a, i) => (a.libelle || '').trim() || 'Axe ' + (i + 1));
      const links = t.axes.map((a, i) => '<a href="#axe-' + (i + 1) + '" title="' + esc(a.titre) + '">' + esc(labels[i]) + '</a>').join('');
      const out = ['<nav class="axes-nav" aria-label="Accéder à un axe de recherche">' + links + '</nav>', '<div class="axes-detail">'];
      t.axes.forEach((a, i) => {
        const n = i + 1;
        const resp = (a.responsables || []).filter((r) => String(r).trim());
        out.push('<section class="axe" id="axe-' + n + '" aria-labelledby="titre-axe-' + n + '">');
        out.push('  <h3 id="titre-axe-' + n + '"><span class="axe-num">' + esc(labels[i]) + '</span>' + esc(a.titre) + '</h3>');
        if (a.question) out.push('  <p class="axe-question">' + esc(a.question) + '</p>');
        if (a.texte || a.illustrations?.length) out.push('  <div class="axe-text">' + md(a.texte, '', a.illustrations, source) + '</div>');
        if (resp.length) {
          const role = resp.length > 1 ? 'Responsables scientifiques' : 'Responsable scientifique';
          out.push('  <p class="axe-leads"><span>' + role + '</span> ' + resp.map((r) => personLink(r, annuaire)).join(', ') + '</p>');
        }
        out.push('</section>');
      });
      out.push('</div>');
      return out.join('\n');
    }

    function teamMembers(rows, num) {
      rows = actifs(rows);
      const card = (m) => {
        const src = m.photo;
        const image = src ? pic(src) : '<span class="person-initials">' + esc(initials(m)) + '</span>';
        const extra = m.categorie === 'doctorant' && m.fonction.startsWith('Thèse : ') ? '<p class="person-card-topic">' + esc(m.fonction.slice(8)) + '</p>' : '';
        const role = teamRole(m) === 'doctorant' ? '' : m.grade;
        return '<li class="person-card">\n  <a class="person-photo" href="' + memberUrl(m) + '" tabindex="-1" aria-hidden="true">' + image + '</a>\n'
          + '  <h4 class="person-card-name"><a href="' + memberUrl(m) + '">' + esc(m.prenom) + ' <span class="nom">' + esc(m.nom) + '</span></a></h4>\n'
          + '  ' + (role ? '<p class="person-card-role">' + esc(role) + '</p>\n  ' : '') + extra + '<p class="person-card-links">' + mailLink(m) + orcidLink(m) + '</p>\n</li>';
      };
      const nDoc = rows.filter(m => m.categorie === 'doctorant').length;
      const out = ['<p class="count-line"><span data-team-count="' + esc(num) + '">' + rows.length + ' membre' + (rows.length === 1 ? '' : 's')
        + ', dont ' + nDoc + ' doctorant' + (nDoc > 1 ? 's' : '') + '</span></p>'];
      for (const [key, one, many] of TEAM_ROLES) {
        const group = rows.filter((m) => teamRole(m) === key);
        if (!group.length && key !== 'stagiaire') continue;
        let heading = group.length === 1 ? one : many;
        let body = '';
        if (group.length) {
          heading += ' <span class="count">(' + group.length + ')</span>';
          body = '<ul class="people-grid">' + group.map(card).join('\n') + '</ul>';
        }
        let anchor = '';
        let width = Math.min(group.length, 6);
        if (key === 'stagiaire') {
          anchor = ' id="stagiaires"';
          width = Math.max(2, width);
          body += '<a class="stage-link" href="formations.html?stage=' + Number(num) + '#candidature">Candidater à un stage <span aria-hidden="true">→</span></a>';
        }
        out.push('<div class="people-group"' + anchor + ' style="--n: ' + width + '"><h3 class="team-members-sub">' + heading + '</h3>\n' + body + '</div>');
      }
      return out[0] + '\n<div class="people-groups">' + out.slice(1).join('\n') + '</div>';
    }

    function teamAside(t, rows) {
      rows = actifs(rows);
      const parts = ['<a class="support-team" href="soutenir.html?equipe=' + esc(t.num) + '#preparer">Soutenir cette équipe →</a>',
        '<p><a href="publications/equipe-' + esc(t.num) + '.html">Publications de l’équipe →</a></p>'];
      if (t.science) parts.push('<p><a href="' + esc(t.science_path[0]) + '">' + esc(t.science[0]) + ' →</a></p>');
      if (t.codirection.length) parts.push('  <h3>Co-direction</h3>\n  <p>' + t.codirection.map(esc).join('<br>') + '</p>');
      if (rows.length) {
        const groups = [];
        for (const [key, one, many] of TEAM_ROLES) {
          const group = rows.filter((m) => teamRole(m) === key);
          if (group.length) {
            groups.push('    <h4>' + (group.length === 1 ? one : many) + ' <span class="count">(' + group.length + ')</span></h4>\n    <ul class="aside-members">'
              + group.map((m) => '<li><a href="' + memberUrl(m) + '">' + avatar(m, 'thumb') + '<span class="aside-person"><span class="aside-first">' + esc(m.prenom)
                + '</span><span class="nom">' + esc(m.nom) + '</span></span></a></li>').join('') + '</ul>');
          }
        }
        parts.push('  <h3 class="aside-members-title">Membres de l\'équipe <span class="count">(' + rows.length + ')</span></h3>\n  <div class="aside-groups">\n' + groups.join('\n') + '\n  </div>');
      }
      if (t.services.length) parts.push('  <h3>Services associés</h3>\n  <ul>' + t.services.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>');
      if (t.mots_cles.length) parts.push('  <h3>Mots-clés</h3>\n  <ul class="tags">' + t.mots_cles.map((k) => '<li>' + esc(k) + '</li>').join('') + '</ul>');
      const links = t.flux ? ['<li><a href="' + esc(t.flux) + '">Flux RSS PubMed</a></li>'] : [];
      for (const p of t.publications) links.push('<li><a href="' + esc(p.url || '') + '">' + esc(p.titre || '') + '</a></li>');
      if (links.length) parts.push('  <h3>Publications</h3>\n  <ul>' + links.join('\n') + '</ul>');
      parts.push('  <h3>Autres équipes</h3>\n  <ul><li><a href="equipes.html">Nos équipes</a></li></ul>');
      return parts.join('\n');
    }

    /** Haut de la fiche membre (photo, nom, statut, boutons) et colonne d'informations, comme member_main(). */
    function memberHero(m, t) {
      const gradeTitle = m.libelle_grade || GRADES[m.grade] || '';
      const gradeLine = (gradeTitle ? gradeTitle + ' (' + m.grade + ')' : m.grade) || CATEGORIES[m.categorie] || '';
      let eyebrow = t ? 'Équipe ' + m.equipe : 'UMR-S 1144';
      if (m.grade && CATEGORIES[m.categorie]) eyebrow += ' · ' + CATEGORIES[m.categorie];
      const src = m.photo;
      const photo = m.photo ? pic(m.photo, 'Photo de ' + m.nom_complet, false) : src ? pic(src, '', false) : '<span class="member-initials" aria-hidden="true">' + esc(initials(m)) + '</span>';
      const direct = opts.contacts?.has(m.email);
      const email = direct ? m.email : 'secretariat.u1144@inserm.fr?subject=' + encodeURIComponent('À l’attention de ' + m.nom_complet).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
      const buttons = ['<a class="btn btn-accent btn-contact" href="mailto:' + esc(email) + '">' + SVG(COURRIER)
        + (direct ? 'Contacter' : 'Écrire via le secrétariat') + '</a>'];
      if (m.orcid) buttons.push('<a class="btn btn-outline" href="https://orcid.org/' + m.orcid + '">' + ORCID_ICON + 'Profil ORCID</a>');
      const fonction = m.fonction && !m.fonction.startsWith('Thèse : ');
      return '<section class="page-hero member-hero t' + (m.equipe || '0') + '"><div class="container member-hero-grid">\n'
        + '  <div class="member-photo' + (m.photo ? ' has-portrait' : '') + '">' + photo + '</div>\n  <div>\n'
        + '    <nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a> / Laboratoire / <a href="membres.html">Membres</a> / ' + esc(m.nom_complet) + '</nav>\n'
        + '    <p class="eyebrow team-eyebrow t' + (m.equipe || '0') + '">' + esc(eyebrow) + '</p>\n    <h1>' + esc(m.prenom) + ' <span class="nom">' + esc(m.nom) + '</span></h1>\n'
        + '    <p class="member-grade">' + esc(gradeLine) + '</p>\n' + (fonction ? '    <p class="member-fonction">' + esc(m.fonction) + '</p>\n' : '')
        + '    <div class="btn-row">' + buttons.join('') + '</div>\n  </div>\n</div></section>';
    }

    function memberFacts(m, t) {
      const gradeTitle = m.libelle_grade || GRADES[m.grade] || '';
      const gradeLine = (gradeTitle ? gradeTitle + ' (' + m.grade + ')' : m.grade) || CATEGORIES[m.categorie] || '';
      return '  <h2>Informations</h2>\n  <dl class="facts">'
        + (t ? '<dt>Équipe</dt><dd><a href="equipe-' + m.equipe + '.html">Équipe ' + m.equipe + '</a><br><span class="meta">' + esc(t.titre) + '</span></dd>' : '')
        + (gradeLine ? '<dt>Statut</dt><dd>' + esc(gradeLine) + '</dd>' : '')
        + (m.fonction && !m.fonction.startsWith('Thèse : ') ? '<dt>Fonction</dt><dd>' + esc(m.fonction) + '</dd>' : '')
        + (m.site ? '<dt>Lieu de travail</dt><dd>' + m.site.split(' / ').map((x) => esc(x.trim())).join('<br>') + '</dd>' : '') + '</dl>';
    }

    function newsFigure(n) {
      if (n.image) return '<figure>' + pic(n.image, n.alt || '') + '</figure>';
      return '<figure><img src="assets/actualites/' + n.category_key + '.svg" width="600" height="360" alt="" loading="lazy"></figure>';
    }

    function datesActu(n) {
      const date = (jour, prefixe) => jour ? prefixe + ' <time datetime="' + esc(jour) + '">' + esc(jour.split('-').reverse().join('/')) + '</time>' : '';
      return [date(n.date_publication, 'Publié le'), date(n.date_evenement, 'Événement le'), horaireActu(n)].filter(Boolean).join(' · ');
    }

    function extraitActu(n) {
      const texte = n.corps_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        .replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
      const extrait = n.texte || n.resume || (texte.length <= 170 ? texte : texte.slice(0, 170).replace(/ [^ ]*$/, '') + '…');
      return extrait === n.titre ? n.corps_html : '<p>' + esc(extrait) + '</p>';
    }

    function newsList(news) {
      const annees = [...new Set(news.map(n => n.date.slice(0, 4)))];
      const liens = annees.map(a => '<a href="#year-' + esc(a) + '">' + esc(a) + '</a>').join(' · ');
      let html = '<div id="archives"><nav class="year-jump" aria-label="Par année">' + liens + '</nav>';
      for (const annee of annees) {
        html += '<section class="news-year" id="year-' + esc(annee) + '"><h2>' + esc(annee) + '</h2>';
        for (const n of news) {
          if (!n.date.startsWith(annee)) continue;
          const groupes = n.groupes?.length ? n.groupes.join(' ') : n.equipe;
          html += '<article class="news" id="' + esc(n.id) + '" data-categorie="' + n.category_key + '" data-equipe="' + esc(groupes) + '">'
            + newsFigure(n) + '<div><div class="meta"><span class="badge">' + esc(n.categorie) + '</span>' + datesActu(n) + ' </div>'
            + '<h3><a href="actualites/' + esc(n.id) + '.html">' + esc(n.titre) + '</a></h3>' + extraitActu(n) + '</div></article>';
        }
        html += '</section>';
      }
      return html + '<nav class="story-nav" id="story-pager" hidden aria-label="Pagination"><button type="button" class="btn btn-outline">Page précédente</button>'
        + '<span></span><button type="button" class="btn btn-outline">Page suivante</button></nav></div>';
    }

    function newsFilters(news) {
      const filtre = (nom, label, options) => '<label>' + label + '<select name="' + nom + '"><option value="">Toutes</option>'
        + [...new Map(options)].map(([k, v]) => '<option value="' + esc(k) + '">' + esc(v) + '</option>').join('') + '</select></label>';
      return '<div class="story-filters" hidden id="news-filters">'
        + filtre('categorie', 'Catégorie', news.map(n => [n.category_key, n.categorie]))
        + filtre('equipe', 'Équipe', [1, 2, 3, 4, 5].map(n => [n, n]))
        + filtre('annee', 'Année', news.map(n => [n.date.slice(0, 4), n.date.slice(0, 4)]))
        + '<button type="button" class="btn btn-outline">Réinitialiser</button></div>';
    }

    return {avatar, carousel, teamHero, teamTabs, teamFunding, axesBlock, personLink, teamMembers, teamAside, memberHero, memberFacts, newsFigure, newsList, newsFilters};
  }

  // Clés des illustrations de rubrique dans scripts/bulletins.py.
  const RUBRIQUES = {'Résultats': 'scope', 'Publications et médias': 'book', 'Vie de l’unité': 'teams',
    'Vie du laboratoire': 'lab', 'Séminaire': 'calendar', 'Soutenance': 'degree', 'Congrès scientifiques': 'network',
    'Prix et distinctions': 'diploma', 'Hommage': 'garden', 'Appels d’offres': 'clipboard', 'Publications du mois': 'chart',
    'Offre de stage': 'join', 'Annonce': 'news'};

  /** Actualité préparée comme load_news(). */
  function actualite(id, fiche) {
    const n = Object.assign({}, fiche, {id});
    n.date = String(n.date || '').slice(0, 10);
    n.category_key = RUBRIQUES[n.categorie] || 'news';
    if (n.evenement) n.date = n.date_evenement = n.date_evenement || n.date;
    else n.date = n.date_publication = n.date_publication || n.date;
    n.date_fr = n.date.slice(8, 10) + '/' + n.date.slice(5, 7) + '/' + n.date.slice(0, 4);
    n.equipe = String(n.equipe || '');
    n.corps_html = md(n.corps || '');
    return n;
  }

  function actusPubliees(liste) {
    const jour = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Paris'}).format(new Date());
    return liste.filter(n => n.statut !== 'brouillon' && n.category_key !== 'clipboard' && (n.date_publication || n.date) <= jour);
  }

  /** Ordre de la page : (date, identifiant) décroissants. */
  const trierActus = (liste) => liste.sort((a, b) => (a.date === b.date ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.date < b.date ? 1 : -1));

  /** Équipe préparée comme load_teams(). */
  function equipe(fiche) {
    const t = Object.assign({}, fiche);
    t.num = parseInt(t.num, 10);
    t.axes = (t.axes || []).map((a) => {
      a = typeof a === 'string' ? {titre: a} : Object.assign({}, a);
      a.texte = a.texte || '';
      a.libelle = (a.libelle || '').trim();
      a.responsables = (a.responsables || []).filter((r) => String(r).trim());
      return a;
    });
    for (const k of ['codirection', 'services', 'mots_cles', 'publications', 'diaporama', 'publications_phares']) t[k] = t[k] || [];
    t.financements = (t.financements || []).filter(f => f.organisme?.trim() && f.texte?.trim());
    return t;
  }

  /** Métadonnées de la série, identiques au rendu des fiches du site public. */
  function attributsRecurrence(item) {
    const regle = item.recurrence;
    if (!regle?.frequence) return '';
    const attributs = {frequence: regle.frequence, fin: regle.fin, heure: item.heure, lieu: item.lieu};
    return Object.entries(attributs).filter(([, valeur]) => valeur)
      .map(([nom, valeur]) => ' data-' + nom + '="' + esc(valeur) + '"').join('');
  }

  function horaireActu(item, details = true) {
    if (!item.evenement) return '';
    const regle = item.recurrence;
    const frequences = {hebdomadaire: 'Chaque semaine', quinzaine: 'Toutes les deux semaines', mensuelle: 'Chaque mois'};
    let cadence = frequences[regle?.frequence] || '';
    if (cadence && regle.fin) cadence += ' jusqu’au ' + regle.fin.split('-').reverse().join('/');
    return (details ? [cadence, item.heure, item.lieu] : [cadence]).filter(Boolean).map(esc).join(' · ');
  }

  function dateActu(item, fil = false) {
    if (item.categorie === 'Résultats' && item.annee_article) {
      const annee = esc(String(item.annee_article));
      const extra = fil ? ' data-focus-date="' + esc(item.date) + '"' : '';
      return '<time datetime="' + annee + '"' + extra + '>Article de ' + annee + '</time>';
    }
    return '<time datetime="' + esc(item.date || '') + '">' + esc(fil ? item.date : item.date_fr) + '</time>';
  }

  function vieEquipe(t, news) {
    const article = (item) => '<article' + attributsRecurrence(item) + (item.a_la_une && item.evenement ? ' data-une' : '') + '>' + dateActu(item, true) + '<h3>' + esc(item.titre || '') + '</h3>'
      + (item.heure || item.lieu ? '<small data-heure="' + esc(item.heure) + '" data-lieu="' + esc(item.lieu) + '">' + esc([item.heure, item.lieu].filter(Boolean).join(' · ')) + '</small>' : '')
      + (horaireActu(item, false) ? '<span class="meta">' + horaireActu(item, false) + '</span>' : '')
      + (item.texte ? '<p>' + esc(item.texte) + '</p>' : '')
      + (item.id ? '<a href="actualites/' + esc(item.id) + '.html">Lire l’actualité</a>' : '') + '</article>';
    const actualites = news.filter(n => n.equipe === String(t.num)).map(n => ({...n, texte: n.resume}));
    const agenda = [...(t.calendrier || []), ...actualites.filter(n => n.evenement)]
      .sort((a, b) => ((a.date || '') + (a.heure || '')).localeCompare((b.date || '') + (b.heure || '')));
    return '<umrs-vie-equipe data-equipe="' + esc(t.num) + '"><section class="ve-agenda"><h2>Calendrier de l’équipe</h2><div data-evenements>' + agenda.map(article).join('')
      + '</div></section><section class="ve-actus"><h2>Actualités de l’équipe</h2><div data-actualites>' + (actualites.map(article).join('') || '<p>Aucune actualité publiée pour le moment.</p>')
      + '</div></section></umrs-vie-equipe>';
  }

  function parcours() {
    return ['axes', 'membres', 'publications', 'plateaux', 'contact', 'annuaire']
      .map(cible => ({cible, affichage: cible === 'annuaire' ? 'off' : 'oui'}));
  }

  function resultatEquipe(item, num) {
    return item.equipe === String(num) && item.categorie === 'Résultats' && !item.evenement && item.annee_article
      && /^https:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov\/[1-9][0-9]{0,8}\/?|doi\.org\/10\.[0-9]{4,9}\/[^\s<>"\\]+)$/i.test(item.lien_article);
  }

  /** Même source que scripts/team_media.py, seuls les visuels de l’équipe sont réutilisables. */
  function planche(t, questions, news, modele, en, source = valeur => valeur) {
    const tr = (fr, an) => en ? an : fr;
    const n = String(t.num);
    const lien = (url, nom) => '<a href="' + esc(url) + '">' + esc(nom) + '</a>';
    const articles = news.filter(a => a.equipe === n);
    function figure(cle, lieu) {
      const m = t[cle] || {};
      const image = m.image || (cle === 'visuel_question' && t.illustration);
      if (!image || m.affichage === 'off') return '';
      const existante = (t.diaporama || []).find(x => x.image === image) || {};
      const article = articles.find(x => x.image === image) || {};
      const alt = tr('alt', 'alt_en'), legende = tr('legende', 'legende_en');
      const description = m.image ? m[alt] || '' : (existante[alt] || article[alt] || existante[legende] || '');
      const titre = m.image ? m[legende] || '' : (existante[legende] || article[alt] || '');
      const role = {contexte: tr('Image de contexte', 'Context image'), donnees: tr('Données de l’étude', 'Study data'),
        schema: tr('Schéma', 'Diagram'), equipe: tr('Vie de l’équipe', 'Team life')}[m.type];
      const thumb = lieu === 'home';
      const url = source(image);
      const infos = (thumb && !m.type ? [] : [role, titre]).concat([m.credit, m.licence]).filter(Boolean).map(esc);
      if (!thumb) {
        infos.push(lien(url, tr('Agrandir l’image', 'View full image')));
        if (m.source?.startsWith('https://')) infos.push(lien(m.source, 'Source'));
      }
      const cadre = m.type === 'contexte' && ['haut','centre','bas','gauche','droite'].includes(m.cadre) ? ' frame-' + m.cadre : '';
      const reprise = lieu === 'detail' && (en ? t.illustration === image : existante.image === image);
      const tag = reprise ? 'div' : 'figure', sub = reprise ? 'p' : 'figcaption';
      const art = reprise ? '' : '<picture><img class="' + (thumb ? 'question-illustration' : 'field-image')
        + '" src="' + esc(url) + '" alt="' + esc(description) + '"></picture>';
      return '<' + tag + ' class="field-view field-' + lieu + cadre + '">' + art
        + (infos.length ? '<' + sub + '>' + infos.join(' · ') + '</' + sub + '>' : '') + '</' + tag + '>';
    }
    const a = articles.find(item => resultatEquipe(item, n) && ['auto', item.id].includes(t.focus_question || 'auto')
      && (!en || (item.titre_en && item.resume_en)));
    const focus = a ? '<p class="team-finding"><span>Focus · ' + esc(a.annee_article) + '</span>'
      + lien(tr('actualites/', 'news/') + a.id + '.html', (en ? a.titre_en : a.titre).replace(/^Focus · /, '')) + '</p>' : '';
    const destinations = {
      axes: ['#axes', tr('Axes de recherche', 'Research themes')], membres: ['#membres', tr('Membres', 'People')],
      publications: ['publications/' + tr('equipe-', 'team-') + n + '.html', 'Publications'],
      plateaux: [tr('plateaux.html', 'facilities.html'), tr('Plateaux', 'Facilities')],
      contact: [tr('contact.html', 'contact-en.html'), 'Contact'],
      annuaire: [tr('membres.html', 'people.html') + '?equipe=' + n, tr('Annuaire', 'Directory')],
    };
    const chemins = t.parcours_question || parcours();
    const paths = chemins.filter(l => l.affichage !== 'off' && Object.hasOwn(destinations, l.cible)).map(l => {
      const [url, label] = destinations[l.cible];
      return lien(url, l[tr('fr', 'en')] || label);
    }).join('');
    const text = en ? questions.en : questions.fr;
    const resume = t[tr('texte_question_fr', 'texte_question_en')] || (en ? questions.resume_en : t.resume);
    const valeurs = {number: esc(n), question: esc(text).replace(/ \?/g, ' ?'), summary: resume ? '<p>' + esc(resume) + '</p>' : '',
      paths: t.liens_question === 'off' ? '' : paths,
      figure: figure('visuel_question', 'detail'), focus};
    return {question: !text || t.affichage_question === 'off' ? '' : modele.replace(/\{([a-z]+)\}/g, (mot, nom) => valeurs[nom] ?? mot),
      focus, carte: figure('visuel_question', 'home'), scene: figure('scene_equipe', 'scene')};
  }

  function titresFiche(m) {
    const support = ['ingenieur-technicien', 'gestionnaire'].includes(teamRole(m));
    return {
      question: support ? ['Ma mission', 'My role'] : ['Ma question de recherche', 'My research question'],
      presentation: ['Présentation', 'Biography'], expertises: ['Expertises', 'Expertise'],
      methodes: support ? ['Outils et méthodes', 'Tools and methods'] : ['Méthodes', 'Methods'],
      projets: ['Projets', 'Projects'], focus: ['Résultats en lumière', 'Research highlights'],
      ressources: ['Ressources', 'Resources'], collaborations: ['Collaborations', 'Collaborations'],
    };
  }

  function rubriques(m) {
    const titres = titresFiche(m);
    const liste = (m.parcours_fiche || []).filter(r => Object.hasOwn(titres, r.cible));
    for (const cible of Object.keys(titres)) if (!liste.some(r => r.cible === cible)) liste.push({cible});
    return liste;
  }

  function focusLies(id, sujets, sources) {
    return sujets.filter(f => f.categorie === 'Résultats' && !['off', 'equipes'].includes(f.relations)
      && reference(f.lien_article || '', sources).r.auteurs?.some(([, mid]) => mid === id));
  }

  function profil(m, sujets, anglais, notices = []) {
    const lang = anglais ? 'en' : 'fr', titres = titresFiche(m);
    const blocs = [];
    for (const item of rubriques(m)) {
      if (item['visible_' + lang] === 'off') continue;
      const cle = item.cible;
      let corps = '';
      if (cle === 'presentation') corps = md(anglais ? m.presentation_en : m.presentation);
      else if (cle === 'focus') {
        const liens = sujets.filter(s => (!anglais || (s.titre_en && s.resume_en))
          && (!item.selection?.length || item.selection.includes(s.id))).map(s => '<li><a href="'
            + (anglais ? 'news/' : 'actualites/') + esc(s.id) + '.html">' + esc(anglais ? s.titre_en : s.titre) + '</a></li>');
        if (liens.length) corps = '<ul>' + liens.join('') + '</ul>';
      }
      else corps = md(item['texte_' + lang]);
      if (cle === 'ressources') {
        const path = anglais ? 'publications/open-science.html' : 'publications/science-ouverte.html';
        const ressources = (notices || []).filter(p => p.science && p.auteurs.some(([, id]) => id === m.id)).flatMap(p => p.science);
        if (ressources.length) corps += '<ul>' + ressources.map(r => '<li><a href="' + path + '#' + esc(r[0]) + '">'
          + esc(r[anglais ? 2 : 1]) + '</a></li>').join('') + '</ul>';
      }
      if (corps) blocs.push('<section class="profile-' + cle + '"><h2>' + esc(item[lang]?.trim() || titres[cle][anglais ? 1 : 0])
        + '</h2>' + corps + '</section>');
    }
    return blocs.length ? '<div class="profile-editorial">' + blocs.join('') + '</div>' : '';
  }

  /** Aucun rapprochement sur le nom de fichier ou sur le patronyme. */
  function simulerPortraits(lignes, fiches) {
    const vus = new Set(), erreurs = [];
    for (const {id, action, fichier, version} of lignes) {
      const m = fiches.get(id);
      let erreur = '';
      if (!m) erreur = 'Choisissez une fiche de votre équipe.';
      else if (vus.has(id)) erreur = 'Cette fiche apparaît deux fois.';
      else if (version !== m.sha || m.modifie) erreur = 'Le portrait a déjà changé.';
      else if (!['ajout', 'remplacement'].includes(action) || !!m.fiche.photo !== (action === 'remplacement')) {
        erreur = 'Confirmez l’ajout ou le remplacement.';
      }
      else if (!fichier || !['image/jpeg', 'image/png', 'image/webp'].includes(fichier.type)) erreur = 'Choisissez une image JPEG, PNG ou WebP.';
      if (erreur) erreurs.push([fichier?.name || '', erreur]);
      vus.add(id);
    }
    if (!lignes.length || lignes.length > 20) erreurs.push(['', 'Choisissez de 1 à 20 fichiers.']);
    return erreurs;
  }

  function reference(url, sources) {
    const pmid = url.match(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/([1-9][0-9]{0,8})\/?$/)?.[1];
    const doi = url.match(/^https:\/\/doi\.org\/(10\.[0-9]{4,9}\/[^\s<>"\\]+)$/i)?.[1]?.toLowerCase();
    const notices = sources.filter(r => (pmid && r.pmid === pmid) || (doi && r.doi.toLowerCase() === doi));
    const r = notices.length === 1 ? notices[0] : {};
    return {r, pmid, doi};
  }

  function lecture(f, sources, modele, anglais, source = valeur => valeur) {
    const tr = (fr, en) => anglais ? en : fr;
    const cle = nom => f[anglais ? nom + '_en' : nom];
    const url = f.lien_article || '';
    const {r, pmid, doi} = reference(url, sources);
    const refs = f.complements === 'off' ? {} : r;
    const lien = (href, texte) => '<a href="' + esc(href) + '">' + esc(texte) + '</a>';
    const plus = (nom, titre) => cle(nom) ? '<h2>' + titre + '</h2><p>' + esc(cle(nom)) + '</p>' : '';
    const type = !f.type_travail || f.type_travail === 'auto' ? r.type : f.type_travail;
    const genres = {revue: tr('Revue de la littérature', 'Literature review'), article: tr('Article de recherche', 'Research article'),
      meta: tr('Revue systématique et méta-analyse', 'Systematic review and meta-analysis'), synthese: tr('Synthèse', 'Review')};
    const journal = [f.revue_article, f.annee_article].filter(Boolean).join(', ');
    const liens = [];
    if (pmid || refs.pmid) liens.push(lien(pmid ? url : 'https://pubmed.ncbi.nlm.nih.gov/' + refs.pmid + '/', 'PMID ' + (pmid || refs.pmid)));
    if (doi || refs.doi) liens.push(lien(doi ? url : 'https://doi.org/' + refs.doi, 'DOI ' + (refs.doi || doi)));
    if (/^PMC[0-9]+$/.test(refs.ouvert)) liens.push(lien('https://pmc.ncbi.nlm.nih.gov/articles/' + refs.ouvert + '/', tr('Texte intégral libre', 'Open full text')));
    else if (refs.acces) liens.push(lien(refs.acces, tr('Texte intégral libre', 'Open full text')));
    for (const [id] of refs.science || []) liens.push(lien(tr('publications/science-ouverte.html', 'publications/open-science.html')
      + '#' + id, tr('Accès et réutilisation', 'Access and reuse')));
    if (!pmid && !doi && /^https:\/\//.test(url)) liens.push(lien(url, tr('Consulter la source', 'View source')));
    if (f.categorie === 'Résultats' && !f.evenement && (!f.statut || f.statut === 'publié') && f.reseau !== 'off'
        && (!f.relations || f.relations === 'auto') && f.complements !== 'off' && r.auteurs?.length
        && /^pub-(?:pmid-[1-9][0-9]{0,8}|[a-f0-9]{20})$/.test(r.ancre)) {
      liens.push(lien(tr('membres.html#co-', 'people.html#co-') + r.ancre, cle('libelle_reseau') || tr('Explorer les collaborations', 'Explore collaborations')));
    }
    const date = f.date_en_ligne || refs.en_ligne || '';
    const role = f.nature_image === 'donnees' ? tr('Données de l’étude', 'Study data') : tr('Image de contexte', 'Context image');
    const words = [role, (!f.image_accueil && cle('legende')) || cle('alt'), f.image_accueil ? f.credit_article : f.credit_image].filter(Boolean);
    const auteurs = (r.auteurs || []).map(([nom, mid]) => lien(tr('membres/', 'people/') + mid + '.html', nom));
    const equipes = (r.equipes || []).map(i => lien(tr('equipe-', 'team-') + i + '.html', tr('Équipe ', 'Team ') + i));
    const liste = items => items.length ? '<ul><li>' + items.join('</li><li>') + '</li></ul>' : '';
    const liensEquipe = (['off', 'equipes'].includes(f.relations) ? '' : liste(auteurs)) + (['off', 'auteurs'].includes(f.relations) ? '' : liste(equipes));
    const valeurs = {
      body: md(cle('corps')) || '<p>' + esc(cle('resume')) + '</p>',
      limits: plus('limites', tr('Limites', 'Limitations')), next: plus('suite', tr('Question suivante', 'Next question')),
      image: f.image ? '<figure><picture><img src="' + esc(source(f.image)) + '" alt="' + esc(cle('alt')) + '"></picture><figcaption>'
        + esc(words.join(' · ')) + '</figcaption></figure>'
        : '<figure><img src="assets/actualites/' + (RUBRIQUES[f.categorie] || 'news') + '.svg" width="600" height="360" alt="" loading="lazy"></figure>',
      heading: tr('Référence de l’article', 'Article reference'), info: esc([genres[type], journal].filter(Boolean).join(' · ')),
      date: date ? '<p>' + tr('En ligne le ', 'First online ') + '<time datetime="' + esc(date) + '">'
        + esc(tr(date.split('-').reverse().join('/'), date)) + '</time></p>' : '',
      links: liens.map(a => '<p>' + a + '</p>').join(''),
      people: liensEquipe ? '<section class="focus-people"><h2>' + tr('Retrouver les signataires', 'Find the authors')
        + '</h2><p class="eyebrow">' + tr('Dans l’annuaire de l’unité', 'In the unit directory') + '</p>' + liensEquipe + '</section>' : '',
    };
    return modele.replace(/\{([a-z]+)\}/g, (mot, nom) => valeurs[nom] ?? mot);
  }

  /** Même gabarit pour le résultat mis en avant et son aperçu isolé. */
  function resultat(f, id, labels, modele, anglais, source = valeur => valeur) {
    const cle = nom => f[anglais ? nom + '_en' : nom];
    const image = f.image_accueil || f.image;
    const alt = f.image_accueil && (f.alt_accueil || f.alt_accueil_en) ? cle('alt_accueil') : cle('alt');
    const url = f.lien_article || '';
    const pmid = url.match(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/([1-9][0-9]{0,8})\/?$/);
    const doi = url.match(/^https:\/\/doi\.org\/(10\.[0-9]{4,9}\/[^\s<>"\\]+)$/i);
    if (f.categorie !== 'Résultats' || f.evenement || (!pmid && !doi) || !image || !cle('titre')
        || !cle('resume') || !alt || !f.revue_article || !f.annee_article) return '';
    const data = (f.image_accueil ? f.nature_accueil : f.nature_image) === 'donnees';
    if (data) modele = modele.replace('data-label="contexte"', 'data-label="donnees"');
    const valeurs = {
      team: f.equipe ? ' · ' + (anglais ? 'Team ' : 'Équipe ') + esc(f.equipe) : '',
      year: esc(f.annee_article), title: esc(cle('titre').replace(/^Focus · /, '')),
      question: esc(labels.question), answer: esc(cle('resume')),
      story: (anglais ? 'news/' : 'actualites/') + esc(id) + '.html', lire: esc(labels.lire),
      url: esc(url), journal: esc(f.revue_article), reference: pmid ? 'PMID ' + pmid[1] : 'DOI ' + esc(doi[1].toLowerCase()),
      link: '<a class="read-on" href="#collaborations"><span data-label="repere">' + esc(labels.repere)
        + '</span> <span aria-hidden="true">↓</span></a>',
      picture: '<picture><img src="' + esc(source(image).replace(/^\//, '')) + '" alt="' + esc(alt) + '"></picture>',
      contexte: esc(data ? labels.donnees : labels.contexte), caption: esc(cle('legende') || alt),
      credit: f.credit_image ? ' · ' + esc(f.credit_image) : '',
    };
    return modele.replace(/\{([a-z]+)\}/g, (mot, nom) => valeurs[nom] ?? mot);
  }

  return {rubriques, titresFiche, profil, focusLies, simulerPortraits, parcours, planche, resultatEquipe, lecture, resultat, vieEquipe, actusPubliees, esc, norm, md, mdInline, membre, equipe, trier, teamRole, initials, contexte, contactsPublics, actualite, trierActus, CATEGORIES, TEAM_ROLES, GRADES};
})();

if (typeof module !== 'undefined') {
  module.exports = RenduSite;
}

// ======================================================================================================= Application
(function () {
  'use strict';
  if (typeof Drupal === 'undefined' || typeof document === 'undefined') return;

  const R = () => drupalSettings.umrsEquipe;
  const MEDIAS = ['visuel_question', 'scene_equipe'];
  const CHAMPS_MEDIA = ['image', 'alt', 'alt_en', 'legende', 'legende_en', 'credit', 'licence', 'source', 'type', 'affichage', 'cadre'];
  const CHAMPS_EQUIPE = ['titre', 'resume', 'presentation', 'illustrations', 'axes', 'mots_cles', 'services', 'diaporama', 'illustration', 'logo', 'calendrier', 'financements',
    ...MEDIAS, 'ressources_ouvertes', 'parcours_question', 'texte_question_fr', 'texte_question_en', 'affichage_question', 'liens_question', 'focus_question'];
  const CHAMPS_MEMBRE = ['prenom', 'nom', 'grade', 'categorie', 'role_equipe', 'fonction', 'site', 'email', 'orcid', 'presentation', 'presentation_en', 'parcours_fiche', 'photo'];
  const CHAMPS_ACTU = ['titre', 'date', 'annee_article', 'categorie', 'evenement', 'heure', 'lieu', 'recurrence', 'auteurs', 'image', 'alt', 'resume', 'corps', 'titre_en', 'resume_en',
    'statut', 'revue_article', 'lien_article', 'corps_en', 'image_accueil', 'legende', 'legende_en', 'alt_en', 'credit_image', 'alt_accueil', 'alt_accueil_en',
    'reseau', 'libelle_reseau', 'libelle_reseau_en',
    'type_travail', 'date_en_ligne', 'relations', 'complements', 'nature_image', 'nature_accueil', 'credit_article', 'limites', 'limites_en', 'suite', 'suite_en'];
  const FREQUENCES = {hebdomadaire: 'Chaque semaine', quinzaine: 'Toutes les deux semaines', mensuelle: 'Chaque mois'};
  const copie = (x) => JSON.parse(JSON.stringify(x));
  const pareil = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

  /** État : ce qui est en ligne (origine) et le brouillon. */
  const S = {
    commit: '', origEquipe: null, origMembres: new Map(), equipe: null, membres: new Map(), nouveaux: [],
    retires: new Set(), images: {}, photos: new Set(), annuaire: [], flous: new Set(), onglet: 'page', ouvert: null, pages: {}, apercu: 'equipe',
    blocsVus: {}, cadrePret: false, publication: null,
    // Actualités : toutes celles du site (aperçu) ; seules celles de l'équipe (modifiables) entrent dans le brouillon.
    origActus: new Map(), actus: new Map(), actusNouvelles: [], actusRetirees: new Set(), actuOuverte: null,
  };

  // ------------------------------------------------------------------------------------------------- Petits outils
  /** Crée un élément : h('button.eq-bouton', {type: 'button', onclick}, 'Texte', enfant…). Texte toujours en textContent. */
  function h(sel, attrs, ...enfants) {
    const [tag, ...classes] = sel.split('.');
    const e = document.createElement(tag || 'div');
    if (classes.length) e.className = classes.join(' ');
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else if (k === 'html') e.innerHTML = v;            // réservé aux icônes écrites ici
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of enfants.flat()) {
      if (c === null || c === undefined || c === false) continue;
      e.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return e;
  }
  const $ = (sel, racine = document) => racine.querySelector(sel);
  const ICONES = {
    centre: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
    reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
    recadrer: '<path d="M6 3v15h15M3 6h15v15"/>',
    haut: '<path d="m6 14 6-6 6 6"/>', bas: '<path d="m6 10 6 6 6-6"/>', croix: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    retour: '<path d="M15 6l-6 6 6 6"/>', courrier: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6.5L20.5 7"/>',
    copier: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    oeil: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    crayon: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', depart: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  };
  const icone = (nom, taille = 18) => h('span.eq-icone', {'aria-hidden': 'true', html: '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICONES[nom] + '</svg>'});
  const nouvelleCle = () => 'nouvelle:' + Math.random().toString(36).slice(2, 12).padEnd(8, '0');
  function sourceImage(v, mini = false) {
    if (v?.startsWith('nouvelle:')) return S.images[v] || '';
    return v && S.photos.has(v) ? v.replace(/^\/+/, '') + (mini === true ? '.portrait-mini.webp' : '.portrait.webp') : v;
  }

  /** Axes dépliés dans le formulaire (gardés d'un redessin à l'autre, jamais enregistrés). */
  const AXES_OUVERTS = new WeakSet();

  let minuteur = null;
  /** Après chaque saisie : brouillon enregistré, compteur et aperçu mis à jour (regroupés). */
  function change(cible) {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { sauver(); compteur(); apercu(cible); }, 180);
  }

  // ------------------------------------------------------------------------------------------------- Chargement
  async function charger() {
    const panneau = $('[data-eq-panneau]');
    try {
      const reponse = await fetch(R().donnees, {credentials: 'same-origin'});
      const d = await reponse.json();
      if (!reponse.ok) throw new Error(d.erreur || 'Lecture impossible.');
      S.commit = d.commit;
      S.accueil = d.accueil;
      S.science = d.science;
      S.questions = d.questions || {};
      S.empreintes = new Set(d.contactsPublics);
      d.equipe.fiche = normaliser(d.equipe.fiche);
      S.origEquipe = d.equipe;
      for (const {id, fiche} of d.membres) fiche.parcours_fiche = RenduSite.rubriques(RenduSite.membre(id, fiche));
      S.origMembres = new Map(d.membres.map((m) => [m.id, m]));
      S.annuaire = d.annuaire;
      S.equipe = copie(d.equipe.fiche);
      S.membres = new Map(d.membres.map((m) => [m.id, copie(m.fiche)]));
      S.nouveaux = [];
      S.retires = new Set();
      S.images = {};
      S.photos = new Set(d.membres.map(m => m.fiche.photo?.trim()).filter(Boolean));
      d.actualites.forEach((a) => { a.fiche = normaliserActu(a.fiche); });
      S.origActus = new Map(d.actualites.map((a) => [a.id, a]));
      S.actus = new Map(d.actualites.map((a) => [a.id, copie(a.fiche)]));
      S.actusNouvelles = [];
      S.actusRetirees = new Set();
      if (S.actuOuverte && !actuDe(S.actuOuverte)) S.actuOuverte = null;
      reprendreBrouillon();
      $('[data-eq-titre]').textContent = !R().num ? 'Actualités et fiches hors équipe' : 'Équipe ' + R().num + ' · ' + (S.equipe.titre || '').replace(/\s*«.*$/, '');
      $('[data-eq-en-ligne]').href = R().site + (R().num ? 'equipe-' + R().num + '.html' : 'actualites.html');
      dessiner();
      compteur();
      await ouvrirApercu(S.onglet === 'actualites' ? 'actualites' : 'equipe');
    }
    catch (e) {
      panneau.replaceChildren(h('div.eq-erreur', {role: 'alert'}, h('strong', {}, 'Le site public n’a pas pu être lu.'), h('p', {}, e.message),
        h('button.eq-bouton', {type: 'button', onclick: () => location.reload()}, 'Réessayer')));
      $('[data-eq-etat]').textContent = 'Erreur de lecture';
    }
  }

  /** Même forme pour l'origine et le brouillon (listes présentes, axes en objets) : pas de fausse modification. */
  function normaliser(f) {
    f = copie(f);
    f.parcours_question ||= RenduSite.parcours();
    for (const k of MEDIAS) f[k] = Object.assign({}, f[k]);
    f.axes = (f.axes || []).map((a) => (typeof a === 'string' ? {titre: a, texte: ''} : a));
    f.axes.forEach((a) => { a.texte = a.texte || ''; a.responsables = a.responsables || []; a.illustrations = a.illustrations || []; });
    for (const k of ['mots_cles', 'services', 'diaporama', 'calendrier', 'financements', 'illustrations', 'ressources_ouvertes']) f[k] = f[k] || [];
    return f;
  }

  /** Même forme pour l'origine et le brouillon d'une actualité (champs absents = vides). */
  function normaliserActu(f) {
    f = copie(f);
    for (const k of CHAMPS_ACTU) if (k !== 'evenement' && k !== 'recurrence') f[k] = f[k] ?? '';
    f.statut ||= 'publié';
    f.recurrence = f.recurrence || null;
    f.evenement = !!f.evenement;
    return f;
  }

  const actuModifiable = (id) => !!(S.origActus.get(id) || {}).modifiable;

  // ------------------------------------------------------------------------------------------------- Brouillon
  /** Les modifications, champ par champ, par rapport à ce qui est en ligne. */
  function differences() {
    const d = {equipe: {}, membres: {}, nouveaux: S.nouveaux, retires: [...S.retires], actus: {}, actusNouvelles: S.actusNouvelles, actusRetirees: [...S.actusRetirees]};
    for (const [id, fiche] of S.actus) {
      if (!actuModifiable(id) || S.actusRetirees.has(id)) continue;
      const orig = S.origActus.get(id).fiche;
      const champs = {};
      for (const k of CHAMPS_ACTU) if (!pareil(fiche[k], orig[k])) champs[k] = fiche[k];
      if (Object.keys(champs).length) d.actus[id] = champs;
    }
    for (const k of CHAMPS_EQUIPE) {
      if (!pareil(S.equipe[k], S.origEquipe.fiche[k])) d.equipe[k] = S.equipe[k];
    }
    for (const [id, fiche] of S.membres) {
      const orig = S.origMembres.get(id).fiche;
      const champs = {};
      for (const k of CHAMPS_MEMBRE) if (!pareil(fiche[k], orig[k])) champs[k] = fiche[k] ?? '';
      if (Object.keys(champs).length && !S.retires.has(id)) d.membres[id] = champs;
    }
    return d;
  }

  function nombreModifs(d = differences()) {
    return Object.keys(d.equipe).length + Object.values(d.membres).reduce((n, c) => n + Object.keys(c).length, 0) + d.nouveaux.length + d.retires.length
      + Object.keys(d.actus).length + d.actusNouvelles.length + d.actusRetirees.length;
  }

  const cleBrouillon = () => R().num ? 'umrs-equipe-' + R().num : 'umrs-hors-equipe-' + R().uid;

  let stockageLimite = false;
  function sauver() {
    if (S.bloque || !S.origEquipe) return;
    stockageLimite = false;
    const d = differences();
    if (!nombreModifs(d)) {
      localStorage.removeItem(cleBrouillon());
      return;
    }
    // Une suppression ne doit pas être reportée sur une version différente de la fiche.
    d.versionEquipe = S.origEquipe.sha;
    d.avant = Object.fromEntries(Object.keys(d.equipe).map(k => [k, S.origEquipe.fiche[k]]));
    d.versionsMembres = Object.fromEntries(Object.keys(d.membres).map(id => [id, S.origMembres.get(id).sha]));
    d.avantMembres = Object.fromEntries(Object.entries(d.membres).map(([id, champs]) =>
      [id, Object.fromEntries(Object.keys(champs).map(k => [k, S.origMembres.get(id).fiche[k]]))]));
    d.versionsRetraits = Object.fromEntries(d.retires.map((id) => [id, S.origMembres.get(id).sha]));
    const utilisees = JSON.stringify(d).match(/nouvelle:[a-z0-9]+/g) || [];
    const images = Object.fromEntries(utilisees.map((k) => [k, S.images[k]]).filter(([, v]) => v));
    try {
      localStorage.setItem(cleBrouillon(), JSON.stringify({d, images, quand: Date.now()}));
    }
    catch (e) {
      stockageLimite = true;
      try { localStorage.setItem(cleBrouillon(), JSON.stringify({d, images: {}, quand: Date.now()})); } catch (e2) { /* stockage plein */ }
    }
  }

  function reprendreBrouillon() {
    let b = null;
    try { b = JSON.parse(localStorage.getItem(cleBrouillon()) || 'null'); } catch (e) { b = null; }
    if (!b || !b.d) return;
    let retraitIgnore = false;
    Object.assign(S.images, b.images || {});
    const conflits = [];
    for (const [k, v] of Object.entries(b.d.equipe || {})) {
      if (b.d.versionEquipe && b.d.versionEquipe !== S.origEquipe.sha && !pareil(S.equipe[k], b.d.avant?.[k])
          && !pareil(S.equipe[k], v)) conflits.push({obj: S.equipe, k, v, nom: k});
      else S.equipe[k] = v;
    }
    if ($('[data-onglet="membres"]')) {
      for (const [id, champs] of Object.entries(b.d.membres || {})) {
        const obj = S.membres.get(id);
        if (!obj) { retraitIgnore = true; continue; }
        for (const [k, v] of Object.entries(champs)) {
          if (!CHAMPS_MEMBRE.includes(k)) continue;
          const avant = b.d.avantMembres?.[id], nom = nomPublie(id) + ' · ' + k;
          if (b.d.versionsMembres?.[id] === S.origMembres.get(id).sha || pareil(obj[k], v) || (avant && pareil(avant[k], obj[k]))) {
            obj[k] = v;
          }
          else if (k === 'parcours_fiche' && Array.isArray(avant?.[k])) {
            // Le déplacement d’une rubrique ne doit pas écraser une traduction déposée entre-temps.
            const ordre = liste => liste.map(r => r.cible);
            const serveur = new Map(obj[k].map(r => [r.cible, r]));
            for (const r of v) {
              const ancien = avant[k].find(item => item.cible === r.cible);
              const actuel = serveur.get(r.cible);
              if (!ancien || !actuel) continue;
              for (const champ of ['fr', 'en', 'texte_fr', 'texte_en', 'visible_fr', 'visible_en', 'selection']) {
                if (pareil(ancien[champ], r[champ]) || pareil(actuel[champ], r[champ])) continue;
                if (pareil(ancien[champ], actuel[champ])) actuel[champ] = r[champ];
                else conflits.push({obj: actuel, k: champ, v: r[champ], nom: nom + ' · ' + r.cible + ' · ' + champ});
              }
            }
            if (!pareil(ordre(v), ordre(avant[k])) && !pareil(ordre(v), ordre(obj[k]))) {
              const nouveau = [...new Set([...ordre(v), ...serveur.keys()])].map(id => serveur.get(id)).filter(Boolean);
              if (pareil(ordre(avant[k]), ordre(obj[k]))) obj[k] = nouveau;
              else conflits.push({obj, k, v: nouveau, nom: nom + ' · ordre'});
            }
          }
          else conflits.push({obj, k, v, nom});
        }
      }
      S.nouveaux = (b.d.nouveaux || []).filter((n) => n && n.fiche);
      for (const id of b.d.retires || []) {
        if (S.origMembres.has(id) && b.d.versionsRetraits?.[id] === S.origMembres.get(id).sha) S.retires.add(id);
        else retraitIgnore = true;
      }
    }
    for (const [id, champs] of Object.entries(b.d.actus || {})) if (S.actus.has(id) && actuModifiable(id)) Object.assign(S.actus.get(id), champs);
    S.actusNouvelles = (b.d.actusNouvelles || []).filter((n) => n && n.fiche);
    for (const id of b.d.actusRetirees || []) if (actuModifiable(id)) S.actusRetirees.add(id);
    if (conflits.length) {
      const d = $('[data-eq-dialogue]');
      const rester = ev => ev.preventDefault();
      d.addEventListener('cancel', rester);
      const finir = () => {
        d.removeEventListener('cancel', rester);
        dessinerGarde();
        change();
      };
      dialogue('La page a changé pendant votre absence.', [
        h('p', {}, 'Relisez les différences. Seuls les champs cochés reprendront votre brouillon.'),
        ...conflits.map(c => {
          c.choix = h('input', {type: 'checkbox'});
          return h('p', {}, h('label', {}, c.choix, ' ', c.nom), h('br'),
            JSON.stringify(c.obj[c.k] ?? ''), h('br'), '→ ', JSON.stringify(c.v));
        }),
      ], [['Garder la version en ligne', finir], ['Reprendre ces champs', () => {
        for (const c of conflits) if (c.choix.checked) c.obj[c.k] = c.v;
        finir();
      }, 'plein']]);
    }
    if (retraitIgnore) {
      notifier('Brouillon repris. Certaines suppressions n’ont pas été reprises. Vérifiez les fiches concernées avant de publier.');
      return;
    }
    notifier('Brouillon du ' + new Date(b.quand).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'}) + ' repris.', 'info');
  }

  function compteur() {
    const n = nombreModifs();
    const etat = $('[data-eq-etat]');
    const suivi = S.publication;
    if (suivi && suivi.etape !== 'en-ligne') {
      const libelle = {echec: 'Échec de publication', long: 'Vérifier la publication'}[suivi.etape] || 'Suivre la publication';
      etat.replaceChildren(h('button.eq-suivi', {type: 'button', onclick: () => afficherSuivi(suivi)}, libelle));
      if (n) etat.append(' · ' + n + ' modif. en cours');
    }
    else if (stockageLimite && n) {
      etat.textContent = 'Stockage plein · gardez cet onglet ouvert pour conserver vos images';
    }
    else {
      etat.textContent = n ? n + ' modification' + (n > 1 ? 's' : '') + ' · brouillon gardé sur cet ordinateur'
        : suivi ? 'En ligne sur umrs1144.fr' : 'Aucune modification en attente';
    }
    etat.classList.toggle('eq-etat--modifie', n > 0 || !!suivi && suivi.etape !== 'en-ligne');
    $('[data-eq-publier]').disabled = !n;
    $('[data-eq-annuler]').hidden = !n;
    const compte = $('[data-eq-compte]');
    if (compte) compte.textContent = membresVisibles().length;
  }

  // ------------------------------------------------------------------------------------------------- Membres
  /** Membres affichés sur le site après publication, préparés comme le fait le générateur. */
  function membresVisibles() {
    const liste = [];
    for (const [id, fiche] of S.membres) if (!S.retires.has(id)) liste.push(RenduSite.membre(id, Object.assign({}, fiche, {equipe: String(R().num || '')})));
    for (const n of S.nouveaux) liste.push(Object.assign(RenduSite.membre(n.tmp, Object.assign({}, n.fiche, {equipe: String(R().num || '')})), {nouveau: true}));
    return RenduSite.trier(liste);
  }

  /** Actualités telles que la page les montrera après publication. */
  function actusVisibles() {
    const liste = [];
    for (const [id, fiche] of S.actus) if (!S.actusRetirees.has(id)) liste.push(RenduSite.actualite(id, fiche));
    for (const a of S.actusNouvelles) liste.push(RenduSite.actualite(a.tmp, Object.assign({}, a.fiche, {equipe: String(R().num || '')})));
    return RenduSite.trierActus(liste);
  }

  function actuDe(cle) {
    if (S.actus.has(cle) && actuModifiable(cle)) return S.actus.get(cle);
    const a = S.actusNouvelles.find((x) => x.tmp === cle);
    return a ? a.fiche : null;
  }

  function ficheDe(cle) {
    if (S.membres.has(cle)) return S.membres.get(cle);
    const n = S.nouveaux.find((x) => x.tmp === cle);
    return n ? n.fiche : null;
  }

  function annuaire() {
    const autres = S.annuaire.filter((m) => m.equipe !== String(R().num || ''));
    return autres.map((m) => RenduSite.membre(m.id, m)).concat(membresVisibles());
  }

  // ------------------------------------------------------------------------------------------------- Aperçu
  /** Script placé dans l'aperçu : remplace les blocs générés, bloque la navigation, signale les zones modifiées. */
  const SCRIPT_APERCU = `(function(){
    function bornes(nom){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_COMMENT),d=null,f=null,n;
      while((n=w.nextNode())){var t=n.data.trim();if(t.indexOf(nom+':debut')===0)d=n;else if(d&&t===nom+':fin'){f=n;break;}}return d&&f?[d,f]:null;}
    function remplacer(nom,html){var b=bornes(nom);if(!b)return null;var n=b[0].nextSibling;while(n&&n!==b[1]){var s=n.nextSibling;n.parentNode.removeChild(n);n=s;}
      var t=document.createElement('template');t.innerHTML=html;var premier=t.content.firstElementChild;b[1].parentNode.insertBefore(t.content,b[1]);return premier;}
    function eclairer(el){if(!el)return;el.classList.add('eq-apercu-modifie');setTimeout(function(){el.classList.remove('eq-apercu-modifie');},1400);}
    var st=document.createElement('style');st.textContent='.eq-apercu-modifie{outline:3px solid rgba(226,63,106,.55);outline-offset:6px;border-radius:6px;transition:outline-color 1s}'
      +'main{scroll-margin-block-start:calc(var(--header-h,90px) + 1rem)}@media(prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}';document.head.appendChild(st);
    window.addEventListener('message',function(e){if(e.source!==parent)return;var d=e.data||{};
      if(d.type==='blocs'){var dernier=null;for(var k in d.blocs){var el=remplacer(k,d.blocs[k]);if(el){eclairer(el);dernier=el;}}
        var c=d.cible?document.querySelector(d.cible):dernier;if(c&&d.defiler!==false)c.scrollIntoView({block:'start'});}
      if(d.type==='aller'){var c2=document.querySelector(d.cible);if(c2)c2.scrollIntoView({block:'start'});}});
    document.addEventListener('click',function(e){
      var a=e.target.closest('a'),card=e.target.closest('.person-card');
      if(!a&&card)a=card.querySelector('.person-card-name a');
      if(a&&!a.closest('.carousel-controls')){e.preventDefault();e.stopPropagation();
      if(card||a.closest('.aside-members'))parent.postMessage({type:'fiche',href:a.getAttribute('href')},'*');
      var h=a.getAttribute('href')||'';if(h.charAt(0)==='#'){var c3=document.querySelector(h);if(c3)c3.scrollIntoView({block:'start'});}}},true);
    parent.postMessage({type:'pret'},'*');})();`;

  async function pagePublique(chemin) {
    if (S.pages[chemin] !== undefined) return S.pages[chemin];
    const pages = S.pages;
    const r = await fetch(R().page + '?chemin=' + encodeURIComponent(chemin), {credentials: 'same-origin', cache: 'no-store'});
    pages[chemin] = r.ok ? await r.text() : '';
    return pages[chemin];
  }

  /** Charge une page dans le cadre : 'equipe' ou l'identifiant (ou clé provisoire) d'un membre. */
  async function ouvrirApercu(qui) {
    S.apercu = qui;
    S.cadrePret = false;
    const cadre = $('[data-eq-cadre]');
    const titre = $('[data-eq-apercu-titre]');
    let html;
    const science = qui === 'science-fr' || qui === 'science-en';
    if ((S.ouvert && (qui === S.ouvert || qui === '@fiche-en')) || science
        || (qui === 'equipe' && S.science && S.equipe.ressources_ouvertes.length)) {
      try { S.sources = JSON.parse(await pagePublique('assets/data/sources-focus.json')); } catch { S.sources = null; }
      if (S.apercu !== qui) return;
    }
    if (['focus-fr', 'focus-en', 'lecture-fr', 'lecture-en', 'planche-fr', 'planche-en', '@fiche-en'].includes(qui) || science) {
      const lecture = qui.startsWith('lecture-'), planche = qui.startsWith('planche-');
      const chemin = qui.endsWith('-fr') ? 'index.html' : 'en.html';
      titre.textContent = qui.endsWith('-fr') ? 'Aperçu du résultat en français' : 'Aperçu du résultat en anglais';
      if (planche) titre.textContent = qui.endsWith('-fr') ? 'Question et accueil (FR)' : 'Question et accueil (EN)';
      if (qui === '@fiche-en') titre.textContent = 'Rubriques (EN)';
      html = await pagePublique(chemin);
      if (science) {
        titre.textContent = qui === 'science-fr' ? 'Ressources (FR)' : 'Ressources (EN)';
        html = html.replace('</head>', '<link rel="stylesheet" href="assets/css/publications.css"></head>');
      }
      if (lecture) {
        const res = await pagePublique('assets/data/sources-focus.json');
        try { S.sources = JSON.parse(res); } catch { S.sources = null; }
        html = html.replace('</head>', '<link rel="stylesheet" href="assets/css/news.css"></head>');
      }
      if (S.apercu !== qui) return;
      html = html.replace(/<main\b[^>]*>[\s\S]*?<\/main>/, lecture || planche || science || qui === '@fiche-en'
        ? '<main><!-- resultat:debut --><!-- resultat:fin --></main>'
        : '<main class="home editorial"><!-- resultat:debut --><!-- resultat:fin --></main>');
      $('[data-eq-en-ligne]').href = R().site + chemin;
    }
    else if (qui === 'actualites') {
      titre.textContent = 'Aperçu : page Actualités';
      html = await pagePublique('actualites.html');
      $('[data-eq-en-ligne]').href = R().site + 'actualites.html';
    }
    else if (qui === 'equipe') {
      if (!R().num) {
        titre.textContent = 'Aperçu de l’annuaire public';
        html = await pagePublique('membres.html');
        $('[data-eq-en-ligne]').href = R().site + 'membres.html';
      }
      else {
        titre.textContent = 'Aperçu : page de l’équipe';
        html = await pagePublique('equipe-' + R().num + '.html');
        S.flous = new Set([...(html || '').matchAll(/url\(&#39;([^&]+?)-flou\.jpg&#39;\)/g)].map((m) => m[1] + '.jpg'));
        $('[data-eq-en-ligne]').href = R().site + 'equipe-' + R().num + '.html';
      }
    }
    else {
      const existant = S.membres.has(qui);
      const fiche = ficheDe(qui) || {};
      titre.textContent = 'Aperçu : fiche de ' + ((fiche.prenom || '') + ' ' + (fiche.nom || '')).trim();
      // Un nouveau membre n'a pas encore de page : celle d'un collègue sert de gabarit.
      const modele = existant ? qui : [...S.membres.keys()][0] || S.annuaire[0]?.id;
      html = await pagePublique('membres/' + modele + '.html');
      $('[data-eq-en-ligne]').href = existant ? R().site + 'membres/' + qui + '.html' : R().site + (R().num ? 'equipe-' + R().num + '.html' : 'membres.html');
      html = preparerFiche(html, !existant);
    }
    if (!html) {
      cadre.srcdoc = '<p style="font:16px sans-serif;padding:2rem;color:#6b535a">La page en ligne n’a pas pu être lue. L’aperçu reviendra au prochain essai.</p>';
      return;
    }
    // L’aperçu est statique. Seul SCRIPT_APERCU est autorisé par la politique de sécurité.
    html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    S.blocsVus = {};
    // Le cadre isolé ne peut pas lire le jeu d'icônes d'un autre site : il est intégré à la page.
    if (S.sprite === undefined) S.sprite = (await pagePublique('assets/img/navigation.svg')).replace(/<\?xml[^>]*>/, '');
    const planches = R().planches ? '<div data-planches-apercu>' + R().planches + '</div>' : '';
    html = icones(html).replace(/<body([^>]*)>/i, '<body$1><div hidden>' + S.sprite + planches + '</div>');
    html = html.replace(/<head([^>]*)>/i, '<head$1><base href="' + R().site + '">');
    S.htmlApercu = html;
    html = html.replace(/<\/body>/i, '<script>' + SCRIPT_APERCU + '<\/script></body>');
    cadre.srcdoc = html;
  }

  /**
   * Fiche membre : le haut et la colonne d'informations sont remplacés en entier ; dans le texte, seule la
   * présentation change (thèse, généalogie et publications restent celles du site).
   */
  function preparerFiche(html, nouveau) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const prose = doc.querySelector('.layout-aside .prose');
    let reste = '';
    if (prose && !nouveau) {
      prose.querySelector('.profile-editorial')?.remove();
      const enfants = [...prose.childNodes];
      let saute = false;
      for (const n of enfants) {
        // La présentation s'arrête au bloc suivant qui porte un intertitre h2 (thèse, généalogie, publications).
        if (n.nodeType === 1 && n.tagName === 'H2') saute = /^Présentation$/i.test(n.textContent.trim());
        else if (n.nodeType === 1 && n.querySelector('h2')) saute = false;
        if (!saute) reste += n.nodeType === 1 ? n.outerHTML : (n.nodeType === 3 ? RenduSite.esc(n.textContent) : '');
      }
    }
    else {
      reste = '';
    }
    S.resteFiche = reste;
    const debut = html.search(/<section class="page-hero member-hero/);
    const finAside = html.indexOf('</aside></div></section>', debut);
    if (debut < 0 || finAside < 0) return html;
    const fin = finAside + '</aside></div></section>'.length;
    return html.slice(0, debut) + '<!-- fiche:debut -->\n' + html.slice(debut, fin) + '\n<!-- fiche:fin -->' + html.slice(fin);
  }

  /** Icônes du site : référence au jeu intégré à l'aperçu plutôt qu'au fichier externe. */
  const icones = (html) => html.replace(/(href=")(?:\.\.\/)?assets\/img\/navigation\.svg#/g, '$1#');

  /** Blocs de la page affichée, rendus à partir du brouillon. */
  function blocs(contacts) {
    const ctx = RenduSite.contexte({source: sourceImage, flous: S.flous, contacts});
    const t = R().num ? RenduSite.equipe(Object.assign({}, S.equipe)) : null;
    const n = R().num;
    const planche = en => RenduSite.planche(t, S.questions, RenduSite.actusPubliees(actusVisibles()), R().modeleQuestion, en, sourceImage);
    const selection = () => ScienceOuverte.selection({[n]: t.ressources_ouvertes}, S.sources, S.science);
    if (S.apercu === 'science-fr' || S.apercu === 'science-en') {
      const en = S.apercu === 'science-en';
      if (!Array.isArray(S.sources)) return {resultat: '<p class="container">Catalogue indisponible.</p>'};
      return {resultat: ScienceOuverte.page(selection(), S.science, en) || '<p class="container">'
        + (en ? 'No visible resource. Check visibility and references.' : 'Aucune ressource visible. Vérifiez la visibilité et les références.') + '</p>'};
    }
    if (S.apercu === '@fiche-en') {
      const m = RenduSite.membre(S.ouvert, ficheDe(S.ouvert) || {});
      const texte = RenduSite.profil(m, sujetsFiche(m.id), true, S.sources);
      return {resultat: '<section class="block t' + (n || '0') + '"><div class="container layout-aside"><div class="prose">'
        + (texte || '<p>No profile sections to display.</p>') + '</div></div></section>'};
    }
    if (S.apercu === 'planche-fr' || S.apercu === 'planche-en') {
      const en = S.apercu === 'planche-en', vue = planche(en);
      const extrait = document.createElement('template');
      extrait.innerHTML = S.pages[en ? 'en.html' : 'index.html'];
      const bloc = extrait.content.querySelector('.question-row.t' + n);
      if (bloc) {
        bloc.querySelector(':scope > .field-home, :scope > picture')?.remove();
        bloc.insertAdjacentHTML('afterbegin', vue.carte);
        bloc.querySelector('.team-finding')?.remove();
        bloc.querySelector('h3').parentNode.insertAdjacentHTML('beforeend', vue.focus);
        const resume = en ? S.questions.resume_en : t.resume;
        bloc.querySelector('.question-summary')?.remove();
        if (resume) bloc.querySelector('h3').after(h('p.question-summary', {}, resume));
        const lien = bloc.querySelector('h3 a');
        lien.textContent = en ? S.questions.en : S.questions.fr;
        lien.removeAttribute('aria-label');
        if (!en) bloc.querySelector('.question-team').textContent = t.titre;
      }
      return {resultat: vue.question + '<div class="container">' + vue.scene + '</div>'
        + '<div class="home editorial"><div class="container questions">' + (bloc?.outerHTML || '') + '</div></div>'};
    }
    if (S.apercu === 'lecture-fr' || S.apercu === 'lecture-en') {
      const en = S.apercu === 'lecture-en';
      const f = actuDe(S.actuOuverte);
      if (!Array.isArray(S.sources)) return {resultat: '<p class="container">' +
        (en ? 'The catalogue is unavailable. Reopen this preview later.' : 'Catalogue indisponible. Rouvrez l’aperçu plus tard.') + '</p>'};
      if (!f || f.categorie !== 'Résultats' || (en && (!f.titre_en || !f.resume_en))) {
        return {resultat: '<p class="container">' + (en ? 'Choose Results. Check the translation.' : 'Choisissez Résultats.') + '</p>'};
      }
      const date = f.date_publication || f.date || '';
      const texte = RenduSite.esc(en ? f.titre_en : f.titre);
      const signature = en ? (f.equipe ? 'Team ' + f.equipe : '') : f.auteurs;
      return {resultat: '<section class="page-hero"><div class="container"><p class="eyebrow">' + (en ? 'Results' : 'Résultats')
        + '</p><h1>' + texte + '</h1><p>' + (en ? 'Published ' : 'Publié le ') + RenduSite.esc(en ? date : date.split('-').reverse().join('/'))
        + '</p>' + (signature ? '<p class="meta">' + RenduSite.esc(signature) + '</p>' : '') + '</div></section>'
        + '<article class="container block story-body focus-story">' + RenduSite.lecture(f, S.sources, R().modeleLecture, en, sourceImage) + '</article>'};
    }
    if (S.apercu === 'focus-fr' || S.apercu === 'focus-en') {
      const lang = S.apercu.slice(-2);
      const f = actuDe(S.actuOuverte);
      const options = S.accueil[lang];
      let vue = f && RenduSite.resultat(f, S.actuOuverte, options, R().modeleFocus, lang === 'en', sourceImage);
      if (vue && options.collaborations === 'off') vue = vue.replace(/<a class="read-on".*?<\/a>/, '');
      const aide = lang === 'en' ? 'Choose Results. Check the translation, journal, year, source, image and description.'
        : 'Choisissez Résultats. Vérifiez le titre, le résumé, la revue, l’année, la référence, l’image et sa description.';
      return {resultat: vue || '<p class="container">' + aide + '</p>'};
    }
    if (S.apercu === 'actualites') {
      // Garder les brèves automatiques du site tant qu’aucune actualité n’est en cours de rédaction.
      const d = differences();
      if (!S.actuOuverte && !Object.keys(d.actus).length && !d.actusNouvelles.length && !d.actusRetirees.length) {
        return Object.fromEntries(['actualites:filtres', 'actualites:liste'].map(k => [k, blocEnLigne(S.htmlApercu, k) || '']));
      }
      const news = actusVisibles();
      return {'actualites:filtres': ctx.newsFilters(news), 'actualites:liste': ctx.newsList(news)};
    }
    if (S.apercu === 'equipe') {
      if (!n) return {};
      const rows = membresVisibles();
      const page = S.pages['equipe-' + n + '.html'] || '';
      const vue = planche(false);
      const premiere = S.science && selection()[0];
      if (premiere) {
        t.science = [S.science.titre];
        t.science_path = [ScienceOuverte.pages[0] + '#' + premiere.id];
      }
      return {
        ['equipe-' + n + ':entete']: ctx.teamHero(t, rows) + vue.question,
        ['equipe-' + n + ':onglets']: ctx.teamTabs(t, page.includes('id="formation"')),
        ['equipe-' + n + ':presentation']: RenduSite.md(t.presentation || '', 'lead-p', t.illustrations, sourceImage),
        ['axes:equipe-' + n]: ctx.axesBlock(t, annuaire()),
        ['membres:equipe-' + n]: vue.scene + ctx.teamMembers(rows, n),
        ['equipe-' + n + ':encart']: ctx.teamAside(t, rows),
        ['equipe-' + n + ':vie']: RenduSite.vieEquipe(t, RenduSite.actusPubliees(actusVisibles())),
        ['equipe-' + n + ':financements']: ctx.teamFunding(t),
      };
    }
    const fiche = ficheDe(S.apercu);
    if (!fiche) return {};
    const m = RenduSite.membre(S.membres.has(S.apercu) ? S.apercu : 'nouveau', Object.assign({}, fiche, {equipe: String(n || '')}));
    const collegues = membresVisibles().filter((c) => c.id !== S.apercu);
    const body = RenduSite.profil(m, sujetsFiche(m.id), false, S.sources) + S.resteFiche;
    return {
      fiche: ctx.memberHero(m, t) + '\n<section class="block t' + n + '"><div class="container layout-aside"><div class="prose">\n' + body + '\n</div>'
        + '<aside class="aside-card aside-static">\n' + ctx.memberFacts(m, t)
        + (n && collegues.length ? '\n  <h2>Équipe ' + n + ' <span class="count">(' + collegues.length + ' autres membres)</span></h2>\n  <ul class="aside-members">'
          + collegues.map((c) => '<li><a href="membres/' + c.id + '.html">' + ctx.avatar(c, 'xs') + RenduSite.esc(c.prenom) + ' <span class="nom">' + RenduSite.esc(c.nom) + '</span></a></li>').join('') + '</ul>' : '')
        + '\n  <h2>Annuaire</h2>\n  <ul><li><a href="membres.html">Tous les membres</a></li></ul>\n</aside></div></section>',
    };
  }

  /** Envoie au cadre les blocs qui ont changé ; `cible` : zone à montrer (sélecteur dans la page). */
  let versionApercu = 0;
  async function apercu(cible, defiler = true) {
    if (!S.cadrePret) return;
    const version = ++versionApercu;
    const contacts = S.apercu === 'actualites' ? null : await RenduSite.contactsPublics(membresVisibles(), S.empreintes);
    if (!S.cadrePret || version !== versionApercu) return;
    const tous = blocs(contacts);
    const changes = {};
    for (const [k, v] of Object.entries(tous)) {
      const forme = comparable(v);
      if (S.blocsVus[k] !== forme) changes[k] = icones(v);
      S.blocsVus[k] = forme;
    }
    if (Object.keys(changes).length) $('[data-eq-cadre]').contentWindow.postMessage({type: 'blocs', blocs: changes, cible: cible || null, defiler}, '*');
    else if (cible) $('[data-eq-cadre]').contentWindow.postMessage({type: 'aller', cible}, '*');
  }

  /** Forme comparable d'un bloc : images ramenées à leur adresse (le site ajoute variantes WebP et tailles). */
  const comparable = (html) => String(html || '').replace(/<picture>[\s\S]*?<\/picture>/g, (p) => 'IMG(' + ((p.match(/<img[^>]*?\ssrc="([^"]+)"/) || [])[1] || '') + ',' + (p.match(/\salt="([^"]*)"/)?.[1] || '') + ')').trim();

  /** Contenu d'un bloc <!-- nom:debut --> … <!-- nom:fin --> de la page chargée dans l'aperçu. */
  function blocEnLigne(html, nom) {
    const debut = html.indexOf('<!-- ' + nom + ':debut');
    if (debut < 0) return null;
    const ouverture = html.indexOf('-->', debut) + 3;
    const fin = html.indexOf('<!-- ' + nom + ':fin -->', ouverture);
    return fin < 0 ? null : html.slice(ouverture, fin);
  }

  window.addEventListener('message', (e) => {
    const cadre = $('[data-eq-cadre]');
    if (!cadre || e.source !== cadre.contentWindow || !e.data) return;
    if (e.data.type === 'fiche') {
      // Le cadre isolé peut seulement demander l’ouverture d’une fiche de cette équipe.
      const lien = /^(?:\.\.\/)?membres\/([a-z0-9-]+)\.html$/.exec(e.data.href);
      if (!lien || !$('[data-onglet="membres"]') || !ficheDe(lien[1]) || S.retires.has(lien[1])) return;
      S.onglet = 'membres';
      S.actuOuverte = null;
      activerOnglet();
      ouvrirFiche(lien[1]);
      return;
    }
    if (e.data.type !== 'pret') return;
    S.cadrePret = true;
    // Référence : ce que la page chargée contient vraiment. Juste après une publication, la page en ligne peut encore
    // être l'ancienne : les blocs qui diffèrent du brouillon sont alors redessinés, l'aperçu reste juste.
    S.blocsVus = {};
    for (const k of Object.keys(blocs())) {
      const enLigne = blocEnLigne(S.htmlApercu || '', k);
      if (enLigne !== null) S.blocsVus[k] = comparable(enLigne);
    }
    const actu = S.apercu === 'actualites' && S.actuOuverte ? cibleActu(S.actuOuverte) : null;
    if (['focus-fr', 'focus-en', 'lecture-fr', 'lecture-en', 'planche-fr', 'planche-en', '@fiche-en', 'science-fr', 'science-en'].includes(S.apercu)) apercu('main');
    else apercu(actu, !!actu);
  });

  // ------------------------------------------------------------------------------------------------- Interface
  function dessiner(ouvrirPanneau = false) {
    const panneau = $('[data-eq-panneau]');
    panneau.replaceChildren(S.onglet === 'page' ? vuePage() : S.onglet === 'membres' ? (S.ouvert ? vueFiche(S.ouvert) : vueMembres())
      : S.onglet === 'actualites' ? (S.actuOuverte ? vueActu(S.actuOuverte) : vueActus()) : vueContacter());
    panneau.scrollTop = 0;
    if (ouvrirPanneau && vueEtroite.matches) {
      vueMobile(false);
      panneau.focus({preventScroll: true});
      panneau.scrollIntoView({block: 'start'});
    }
  }

  function carte(titre, aide, cible, ...contenu) {
    return h('section.eq-carte', {}, h('header', {},
      h('h2', {}, titre),
      cible ? h('button.eq-lien', {type: 'button', title: 'Voir dans l’aperçu', onclick: (e) => { if (vueEtroite.matches) vueMobile(true, e.currentTarget); apercu(cible); }}, icone('oeil', 16), 'Voir') : null),
    aide ? h('p.eq-aide', {}, aide) : null, ...contenu);
  }

  /** Champ texte lié à obj[cle]. */
  function champ(label, obj, cle, opts = {}) {
    const id = 'eq-' + Math.random().toString(36).slice(2, 9);
    const attrs = {id, value: obj[cle] ?? '', maxlength: opts.max, placeholder: opts.placeholder || '', list: opts.liste, type: opts.type || 'text', autocomplete: 'off',
      oninput: (e) => { obj[cle] = e.target.value; if (opts.apres) opts.apres(e.target.value); change(opts.cible); }};
    const saisie = opts.lignes ? h('textarea', Object.assign(attrs, {rows: opts.lignes})) : h('input', attrs);
    const outils = opts.lignes && opts.markdown ? barreMarkdown(saisie) : null;
    const figures = opts.illustrer ? UmrsIllustrations.editer(saisie, outils, obj, {
      preparer: fichier => preparerImage(fichier, 'texte'),
      source: cle => cle.startsWith('nouvelle:') ? sourceImage(cle) : R().site + cle.replace(/^\/+/, ''),
      changer: item => {
        if (!item) return change(opts.cible);
        const ordre = [...obj.illustrations].sort((a, b) => a.apres - b.apres);
        const parent = cle === 'presentation' ? '#presentation' : opts.cible + ' .axe-text';
        change(parent + ' > .text-figure:nth-of-type(' + (ordre.indexOf(item) + 1) + ')');
      },
    }) : null;
    const compte = opts.max && opts.lignes ? h('span.eq-compteur', {}, (obj[cle] || '').length + ' / ' + opts.max) : null;
    if (compte) saisie.addEventListener('input', () => { compte.textContent = saisie.value.length + ' / ' + opts.max; });
    return h('div.eq-champ' + (opts.large ? '.eq-champ--large' : ''), {}, h('label', {for: id}, label, opts.facultatif ? h('small', {}, ' facultatif') : null),
      outils, saisie, figures, h('div.eq-champ-pied', {}, opts.aide ? h('small.eq-aide', {}, opts.aide) : h('span'), compte));
  }

  /** Mise en forme sans HTML : gras, italique, lien, liste, intertitre. */
  function barreMarkdown(zone) {
    const entourer = (avant, apres, defaut) => () => {
      const {selectionStart: d, selectionEnd: f, value} = zone;
      const choisi = value.slice(d, f) || defaut;
      zone.setRangeText(avant + choisi + apres, d, f, 'end');
      zone.focus();
      zone.dispatchEvent(new Event('input'));
    };
    const lignes = (prefixe) => () => {
      const {selectionStart: d, selectionEnd: f, value} = zone;
      const debut = value.lastIndexOf('\n', d - 1) + 1;
      const morceau = value.slice(debut, f).split('\n').map((l) => (l.startsWith(prefixe) ? l : prefixe + l)).join('\n');
      zone.setRangeText(morceau, debut, f, 'end');
      zone.focus();
      zone.dispatchEvent(new Event('input'));
    };
    return h('div.eq-md', {role: 'toolbar', 'aria-label': 'Mise en forme'},
      h('button', {type: 'button', title: 'Gras', onclick: entourer('**', '**', 'texte')}, h('b', {}, 'G')),
      h('button', {type: 'button', title: 'Italique', onclick: entourer('*', '*', 'texte')}, h('i', {}, 'I')),
      h('button', {type: 'button', title: 'Lien', onclick: entourer('[', '](https://)', 'texte du lien')}, 'Lien'),
      h('button', {type: 'button', title: 'Liste à puces', onclick: lignes('- ')}, '• Liste'),
      h('button', {type: 'button', title: 'Intertitre', onclick: lignes('## ')}, 'Intertitre'),
      h('span.eq-md-aide', {}, 'Une ligne vide sépare deux paragraphes.'));
  }

  /** Liste de pastilles (mots-clés, services, responsables d'axe). */
  function pastilles(label, liste, opts = {}) {
    const zone = h('div.eq-pastilles');
    const id = 'eq-' + Math.random().toString(36).slice(2, 9);
    const saisie = h('input', {id, placeholder: opts.placeholder || 'Ajouter puis Entrée', list: opts.liste, autocomplete: 'off',
      onkeydown: (e) => {
        if ((e.key === 'Enter' || e.key === ',') && saisie.value.trim()) {
          e.preventDefault();
          const v = saisie.value.trim().replace(/,$/, '');
          if (!liste.includes(v)) liste.push(v);
          saisie.value = '';
          rendre();
          change(opts.cible);
        }
        else if (e.key === 'Backspace' && !saisie.value && liste.length) {
          liste.pop();
          rendre();
          change(opts.cible);
        }
      }});
    function rendre() {
      zone.replaceChildren(...liste.map((v, i) => h('span.eq-pastille-texte', {}, v,
        h('button', {type: 'button', 'aria-label': 'Retirer ' + v, onclick: () => { liste.splice(i, 1); rendre(); change(opts.cible); saisie.focus(); }}, '×'))), saisie);
    }
    rendre();
    return h('div.eq-champ', {}, h('label', {for: id}, label), zone, opts.aide ? h('small.eq-aide', {}, opts.aide) : null);
  }

  function boutonsOrdre(liste, i, cible, confirmation) {
    return h('div.eq-ordre', {},
      h('button.eq-mini', {type: 'button', title: 'Monter', disabled: i === 0, onclick: () => { [liste[i - 1], liste[i]] = [liste[i], liste[i - 1]]; dessinerGarde(); change(cible); }}, icone('haut', 16)),
      h('button.eq-mini', {type: 'button', title: 'Descendre', disabled: i === liste.length - 1, onclick: () => { [liste[i + 1], liste[i]] = [liste[i], liste[i + 1]]; dessinerGarde(); change(cible); }}, icone('bas', 16)),
      h('button.eq-mini.eq-mini--danger', {type: 'button', title: 'Supprimer', onclick: () => { if (confirmation && !confirm(window.UMRSLangue?.t(confirmation) || confirmation)) return; liste.splice(i, 1); dessinerGarde(); change(cible); }}, icone('croix', 16)));
  }

  /** Redessine en gardant la position de défilement. */
  function dessinerGarde() {
    const panneau = $('[data-eq-panneau]');
    const y = panneau.scrollTop;
    dessiner();
    panneau.scrollTop = y;
  }

  // ------------------------------------------------------------------------------------------------- Images
  // Seul le JPEG validé rejoint le brouillon. Une nouvelle ouverture de la même
  // fiche dans cet onglet peut encore repartir du fichier original.
  const portraitsEnCours = new WeakMap();

  async function lireImage(fichier) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(fichier.type)) throw new Error('Choisissez une image JPEG, PNG ou WebP.');
    if (fichier.size > 25 * 1024 * 1024) throw new Error('Image trop lourde (25 Mo au plus).');
    try { return await createImageBitmap(fichier, {imageOrientation: 'from-image'}); }
    catch { throw new Error('Image illisible. Essayez un autre fichier.'); }
  }

  // Le modèle est chargé sur l’intranet, uniquement à l’ouverture du recadrage.
  let modelePortrait;
  async function propositionPortrait(image) {
    try {
      modelePortrait ??= fetch(R().modelePortrait, {signal: AbortSignal.timeout(6000)})
        .then(r => r.arrayBuffer()).then(PortraitUMR.detecteur);
      const cadre = PortraitUMR.cadrage(image, h('canvas'), await modelePortrait);
      if (cadre) return {x: cadre.x + cadre.taille / 2, y: cadre.y + cadre.taille / 2,
        zoom: Math.max(image.width, image.height) / cadre.taille};
    }
    catch {
      modelePortrait = null;
    }
    return null;
  }

  /** À 100 % la photo entière est visible, même pour une photo paysage. */
  function rectanglePortrait(image, cadrage) {
    const taille = Math.max(image.width, image.height) / cadrage.zoom;
    const borner = (v, total) => taille >= total ? total / 2 : Math.max(taille / 2, Math.min(v, total - taille / 2));
    cadrage.x = borner(cadrage.x, image.width);
    cadrage.y = borner(cadrage.y, image.height);
    return {x: cadrage.x - taille / 2, y: cadrage.y - taille / 2, taille};
  }

  async function recadrerPortrait(image, precedent) {
    const centre = {x: image.width / 2, y: image.height / 2};
    const auto = await propositionPortrait(image);
    const cadrage = {...(precedent || auto || {...centre, zoom: 1})};
    const toile = h('canvas', {tabindex: 0, 'aria-label': 'Déplacer le portrait avec les flèches'});
    const cadre = h('div.eq-cadrage-cadre', {}, toile);
    const zoom = h('input', {type: 'range', min: 100, max: Math.max(400, Math.ceil((auto?.zoom || 1) * 125), Math.ceil(cadrage.zoom * 100)), step: 1});
    const valeur = h('span');
    function afficher() {
      PortraitUMR.dessiner(image, toile, rectanglePortrait(image, cadrage), 480);
      zoom.value = Math.round(cadrage.zoom * 100);
      valeur.textContent = zoom.value + ' %';
      zoom.setAttribute('aria-valuetext', valeur.textContent);
    }
    function deplacer(dx, dy) {
      const facteur = rectanglePortrait(image, cadrage).taille / toile.getBoundingClientRect().width;
      cadrage.x -= dx * facteur;
      cadrage.y -= dy * facteur;
      afficher();
    }
    let prise = null;
    toile.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      toile.setPointerCapture(e.pointerId);
      prise = e;
      cadre.classList.add('eq-glisse');
    };
    toile.onpointermove = (e) => {
      if (prise?.pointerId !== e.pointerId) return;
      deplacer(e.clientX - prise.clientX, e.clientY - prise.clientY);
      prise = e;
    };
    toile.onlostpointercapture = () => { prise = null; cadre.classList.remove('eq-glisse'); };
    toile.onkeydown = (e) => {
      const direction = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]}[e.key];
      if (!direction) return;
      e.preventDefault();
      deplacer(...direction.map((v) => v * (e.shiftKey ? 12 : 2)));
    };
    zoom.oninput = () => { cadrage.zoom = zoom.value / 100; afficher(); };
    const recentrer = h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => {
      Object.assign(cadrage, centre);
      afficher();
    }}, icone('centre', 16), 'Centrer');
    const reinitialiser = h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => {
      Object.assign(cadrage, centre, {zoom: 1});
      afficher();
    }}, icone('reset', 16), 'Photo entière');
    const automatique = auto && h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => {
      Object.assign(cadrage, auto);
      afficher();
    }}, icone('recadrer', 16), 'Auto');
    const fenetre = h('dialog.eq-dialogue.eq-cadrage', {'aria-labelledby': 'eq-cadrage-titre'},
      h('div.eq-dialogue-corps', {},
        h('h2', {id: 'eq-cadrage-titre'}, 'Recadrer le portrait'),
        h('p.eq-aide', {}, (precedent ? '' : auto ? 'Visage cadré automatiquement. ' : 'Photo entière conservée. ')
          + 'Ajustez le zoom et déplacez la photo au doigt, à la souris ou avec les flèches.'),
        h('div.eq-cadrage-scene', {}, cadre),
        h('label.eq-cadrage-zoom', {}, 'Zoom', zoom, valeur),
        h('div.eq-cadrage-outils', {}, automatique, recentrer, reinitialiser),
        h('footer', {},
          h('button.eq-bouton', {type: 'button', onclick: () => fenetre.close()}, 'Annuler'),
          h('button.eq-bouton.eq-bouton--plein', {type: 'button', onclick: () => fenetre.close('ok')}, 'Appliquer'))));
    $('[data-eq]').append(fenetre);
    afficher();
    return new Promise((resolve) => {
      fenetre.onclose = () => {
        fenetre.remove();
        resolve(fenetre.returnValue === 'ok' ? cadrage : null);
      };
      fenetre.showModal();
    });
  }

  async function portraitActuel(valeur) {
    // Repartir du fichier publié, sans appliquer de nouvelle compression à la vignette.
    const src = valeur.startsWith('nouvelle:') ? sourceImage(valeur) : valeur.replace(/^\/+/, '');
    if (!src) throw new Error('Choisissez de nouveau le fichier original.');
    const url = src.startsWith('data:') ? src : R().page + '?chemin=' + encodeURIComponent(src);
    const r = await fetch(url, {credentials: 'same-origin'});
    if (!r.ok) throw new Error('Portrait indisponible. Utilisez « Remplacer » avec le fichier original.');
    return r.blob();
  }

  /** Orientation corrigée, métadonnées (EXIF, GPS) retirées, JPEG allégé. */
  async function preparerImage(fichier, forme, membre) {
    const existant = !fichier;
    const precedent = existant && portraitsEnCours.get(membre);
    fichier = fichier || precedent?.fichier || await portraitActuel(membre.photo);
    const bitmap = await lireImage(fichier);
    try {
      const {width: w, height: hh} = bitmap;
      const toile = h('canvas');
      let cadrage;
      if (forme === 'portrait') {
        // Les JPEG déjà cadrés s’ouvrent tels quels. L’option Auto reste disponible.
        const valide = existant && w === hh && (membre.photo.startsWith('nouvelle:') || /-cadre-[0-9a-f]{10}\.jpg$/.test(membre.photo));
        cadrage = await recadrerPortrait(bitmap, precedent?.cadrage || (valide ? {x: w / 2, y: hh / 2, zoom: 1} : null));
        if (!cadrage) return null;
        PortraitUMR.dessiner(bitmap, toile, rectanglePortrait(bitmap, cadrage));
      }
      else {
        const max = {bandeau: 1920, carte: 1440, logo: 600}[forme] || 1600;
        const k = Math.min(1, max / Math.max(w, forme === 'logo' || forme === 'texte' ? hh : 0, 1));
        toile.width = Math.max(1, Math.round(w * k)); toile.height = Math.max(1, Math.round(hh * k));
        const c = toile.getContext('2d');
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, toile.width, toile.height);
        c.imageSmoothingQuality = 'high';
        c.drawImage(bitmap, 0, 0, toile.width, toile.height);
      }
      let qualite = cadrage || forme === 'texte' ? .92 : .86;
      let url = toile.toDataURL('image/jpeg', qualite);
      while (url.length > 4.5e6 && qualite > 0.5) { qualite -= 0.1; url = toile.toDataURL('image/jpeg', qualite); }
      const cle = nouvelleCle();
      S.images[cle] = url;
      if (cadrage) portraitsEnCours.set(membre, {fichier, cadrage});
      return cle;
    }
    finally { bitmap.close(); }
  }

  /** Zone d'image : vignette, bouton Remplacer (et Retirer si permis), dépôt par glisser-déposer. */
  function zoneImage(label, obj, cle, forme, opts = {}) {
    const entree = h('input', {type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true});
    const vignette = h('div.eq-vignette.eq-vignette--' + forme);
    const erreur = h('p.eq-erreur-ligne', {role: 'alert'});
    const choisirImage = h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => entree.click()});
    const recadrer = h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => choisir(null)}, icone('recadrer', 16), 'Recadrer');
    const retirer = h('button.eq-bouton.eq-bouton--petit.eq-bouton--discret', {type: 'button', onclick: () => {
      if (opts.retrait) return opts.retrait();
      obj[cle] = '';
      portraitsEnCours.delete(obj);
      rendre();
      choisirImage.focus();
      change(opts.cible);
    }}, 'Retirer');
    function rendre() {
      choisirImage.textContent = obj[cle] ? 'Remplacer' : 'Choisir une image';
      recadrer.hidden = forme !== 'portrait' || !obj[cle];
      retirer.hidden = !opts.retirable || !obj[cle];
      const src = sourceImage(obj[cle] || '');
      vignette.replaceChildren(src ? h('img', {src: src.startsWith('data:') ? src : R().site + src, alt: ''}) : h('span', {}, icone('image', 28), opts.vide || 'Aucune image'));
    }
    async function choisir(fichier) {
      if (choisirImage.disabled) return;
      const origine = document.activeElement;
      choisirImage.disabled = recadrer.disabled = retirer.disabled = true;
      entree.value = '';
      erreur.textContent = '';
      vignette.classList.add('eq-occupe');
      try {
        const image = await preparerImage(fichier, forme, obj);
        if (!image || !vignette.isConnected) return;
        obj[cle] = image;
        rendre();
        change(opts.cible);
        if (opts.apres) opts.apres();
      }
      catch (e) { erreur.textContent = e.message; }
      finally {
        vignette.classList.remove('eq-occupe');
        choisirImage.disabled = recadrer.disabled = retirer.disabled = false;
        if (origine === recadrer || origine === choisirImage) origine.focus({preventScroll: true});
      }
    }
    entree.addEventListener('change', () => entree.files[0] && choisir(entree.files[0]));
    vignette.addEventListener('dragover', (e) => { e.preventDefault(); vignette.classList.add('eq-survol'); });
    vignette.addEventListener('dragleave', () => vignette.classList.remove('eq-survol'));
    vignette.addEventListener('drop', (e) => { e.preventDefault(); vignette.classList.remove('eq-survol'); if (e.dataTransfer.files[0]) choisir(e.dataTransfer.files[0]); });
    rendre();
    return h('div.eq-champ.eq-image', {}, h('span.eq-etiquette', {}, label), vignette,
      h('div.eq-image-actions', {},
        choisirImage, recadrer, retirer,
        opts.aide ? h('small.eq-aide', {}, opts.aide) : null),
      erreur, entree);
  }

  // ------------------------------------------------------------------------------------------------- Onglet Page
  function reglagesQuestion(e) {
    const cible = '#question';
    const afficher = [['oui', 'Afficher'], ['off', 'Masquer']];
    const resultats = [['auto', 'Dernier résultat de cette équipe'], ['off', 'Masquer']];
    for (const a of RenduSite.actusPubliees(actusVisibles())) {
      if (S.origActus.has(a.id) && RenduSite.resultatEquipe(a, R().num)) resultats.push([a.id, a.titre]);
    }
    if (e.focus_question && !resultats.some(([id]) => id === e.focus_question)) {
      resultats.push([e.focus_question, 'Résultat indisponible']);
    }
    function media(cle, titre) {
      const o = e[cle], scene = cle === 'scene_equipe';
      const ancre = scene ? '.field-scene' : cible;
      const boite = h('details.eq-plie', {'data-media': cle}, h('summary', {}, titre));
      const images = S.origEquipe.fiche;
      const choixImages = [['auto', scene ? 'Aucune image' : 'Image de la carte « Nos équipes »']];
      for (const d of [...(images.diaporama || []), {image: images.illustration}].filter(d => d.image)) {
        if (!choixImages.some(([src]) => src === d.image)) choixImages.push([d.image, d.legende || d.image.split('/').pop()]);
      }
      if (o.image && !choixImages.some(([src]) => src === o.image)) choixImages.push([o.image, 'Image importée']);
      function changerImage(image) {
        for (const k of CHAMPS_MEDIA) o[k] = '';
        Object.assign(o, {image, type: image ? scene ? 'equipe' : 'contexte' : '', cadre: 'entier', affichage: 'oui'});
        remplir();
        boite.querySelector('select').focus({preventScroll: true});
        change(ancre);
      }
      function remplir() {
        const liste = choixImages.filter(([src]) => !src.startsWith('nouvelle:') || src === o.image);
        if (o.image && !liste.some(([src]) => src === o.image)) liste.push([o.image, 'Image importée']);
        const nature = [['contexte', 'Image de contexte'], ['donnees', 'Données de l’étude'], ['schema', 'Schéma'], ['equipe', 'Vie de l’équipe']];
        const cadre = [['entier', 'Image entière'], ['centre', 'Centre'], ['haut', 'Haut'], ['bas', 'Bas'], ['gauche', 'Gauche'], ['droite', 'Droite']];
        const cadrage = choix('Cadrage', o, 'cadre', cadre, ancre);
        cadrage.hidden = o.type !== 'contexte';
        const saisie = (label, nom, max, facultatif = false) => champ(label, o, nom, {max, facultatif, cible: ancre});
        const importer = zoneImage(titre, o, 'image', 'carte', {retirable: true, cible: ancre,
          vide: scene ? 'Aucune image' : 'Image de la carte « Nos équipes »',
          retrait: () => changerImage(''), apres: () => changerImage(o.image)});
        boite.replaceChildren(h('summary', {}, titre),
          choix('Visibilité', o, 'affichage', afficher, ancre),
          choix('Image utilisée', {src: o.image || 'auto'}, 'src', liste, ancre, valeur => changerImage(valeur === 'auto' ? '' : valeur)),
          h('p.eq-aide', {}, 'Utilisez une copie autorisée sans donnée personnelle. Un changement d’image efface ses légendes et crédits dans le brouillon.'),
          importer,
          o.image ? h('div', {},
            choix('Type d’image', o, 'type', nature, ancre, valeur => { cadrage.hidden = valeur !== 'contexte'; }), cadrage,
            h('p.eq-aide', {}, 'Seules les images de contexte peuvent être recadrées. Vérifiez les deux langues avant de publier.'),
            saisie('Description accessible (FR)', 'alt', 220), saisie('Description accessible (EN)', 'alt_en', 220),
            saisie('Légende (FR)', 'legende', 450), saisie('Légende (EN)', 'legende_en', 450),
            saisie('Crédit public', 'credit', 220), saisie('Source ou DOI en HTTPS', 'source', 500, true),
            saisie('Licence publique', 'licence', 120, true)) : null);
      }
      remplir();
      return boite;
    }
    const voir = (nom, vue) => h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: ev => {
      if (vueEtroite.matches) vueMobile(true, ev.currentTarget);
      ouvrirApercu(vue);
    }}, nom);
    const noms = {axes: 'Axes de recherche', membres: 'Membres', publications: 'Publications', plateaux: 'Plateaux', contact: 'Contact', annuaire: 'Annuaire'};
    const liste = h('div');
    function editerLiens() {
      liste.replaceChildren(...e.parcours_question.map((lien, i, liens) => {
        const deplacer = (sens, nom) => h('button.eq-mini', {type: 'button', title: nom, disabled: !liens[i + sens], onclick: () => {
          liens.splice(i + sens, 0, liens.splice(i, 1)[0]);
          editerLiens();
          liste.children[i + sens].querySelector('select').focus();
          change(cible);
        }}, icone(sens < 0 ? 'haut' : 'bas', 16));
        return h('fieldset', {}, h('legend', {}, noms[lien.cible]),
          h('div.eq-ligne', {}, choix('Visibilité', lien, 'affichage', afficher, cible),
            deplacer(-1, 'Monter'), deplacer(1, 'Descendre')),
          champ('Libellé (FR)', lien, 'fr', {max: 90, cible, facultatif: true}),
          champ('Libellé (EN)', lien, 'en', {max: 90, cible, facultatif: true}));
      }));
    }
    editerLiens();
    return carte('Question et images de l’équipe', 'La direction modifie les questions dans les pages d’accueil de l’unité.', cible,
      h('p', {lang: 'fr'}, S.questions.fr), h('p', {lang: 'en'}, S.questions.en),
      choix('Question sur la page de l’équipe', e, 'affichage_question', afficher, cible),
      h('details.eq-plie', {}, h('summary', {}, 'Résumés et liens de la question'),
        h('p.eq-aide', {}, 'Un champ vide reprend le texte de la carte ou le libellé habituel.'),
        champ('Résumé (FR)', e, 'texte_question_fr', {lignes: 3, max: 700, cible, facultatif: true, placeholder: e.resume}),
        champ('Résumé (EN)', e, 'texte_question_en', {lignes: 3, max: 700, cible, facultatif: true, placeholder: S.questions.resume_en}),
        choix('Liens vers les ressources', e, 'liens_question', afficher, cible), liste),
      choix('Résultat associé', e, 'focus_question', resultats, cible),
      media('visuel_question', 'Image de la question'), media('scene_equipe', 'Scène auprès des membres'),
      h('div.eq-ligne', {}, voir('Question et accueil (FR)', 'planche-fr'), voir('Question et accueil (EN)', 'planche-en'),
        voir('Page de l’équipe', 'equipe')));
  }

  function vuePage() {
    const e = S.equipe;
    e.axes = e.axes || [];
    e.diaporama = e.diaporama || [];
    e.mots_cles = e.mots_cles || [];
    e.services = e.services || [];
    const noms = h('datalist', {id: 'eq-noms'}, membresVisibles().map((m) => h('option', {value: (m.prenom ? m.prenom[0] + '. ' : '') + m.nom.charAt(0) + m.nom.slice(1).toLowerCase()})));

    const axes = e.axes.map((a, i) => {
      if (typeof a === 'string') e.axes[i] = a = {titre: a, texte: ''};
      a.responsables = a.responsables || [];
      const details = h('details.eq-axe', {open: e.axes.length <= 2 || AXES_OUVERTS.has(a) || undefined, ontoggle: (ev) => { ev.target.open ? AXES_OUVERTS.add(a) : AXES_OUVERTS.delete(a); }},
        h('summary', {}, h('span.eq-axe-num', {}, (a.libelle || '').trim() || 'Axe ' + (i + 1)), h('span.eq-axe-titre', {}, a.titre || 'Nouvel axe'), boutonsOrdre(e.axes, i, '#axes')),
        h('div.eq-grille', {},
          champ('Titre de l’axe', a, 'titre', {max: 220, cible: '#axes', large: true}),
          champ('Numéro affiché', a, 'libelle', {max: 30, cible: '#axes', facultatif: true, placeholder: 'Axe ' + (i + 1), aide: 'Par exemple « Axe 1 ». Vide : numérotation automatique.'})),
        champ('Question de recherche', a, 'question', {max: 260, cible: '#axes', facultatif: true}),
        pastilles('Responsables scientifiques', a.responsables, {cible: '#axes', liste: 'eq-noms', placeholder: 'C. Paquet, puis Entrée', aide: 'Le nom devient un lien vers la fiche quand il désigne un seul membre de l’unité.'}),
        champ('Description', a, 'texte', {lignes: 6, max: 8000, cible: '#axe-' + (i + 1), markdown: true, illustrer: true, facultatif: true}));
      return details;
    });

    const diapos = e.diaporama.map((d, i) => h('div.eq-diapo', {},
      h('div.eq-diapo-image', {}, h('img', {src: (sourceImage(d.image) || '').startsWith('data:') ? sourceImage(d.image) : R().site + d.image, alt: ''}), boutonsOrdre(e.diaporama, i, '.team-hero')),
      h('div.eq-diapo-champs', {},
        champ('Légende', d, 'legende', {max: 220, cible: '.team-hero', facultatif: true}),
        h('div.eq-ligne', {},
          choix('Cadrage', d, 'ajustement', [['', 'Remplir le bandeau'], ['contenir', 'Image entière']], '.team-hero'),
          choix('Point fort', d, 'point_focal', [['', 'Centre'], ['haut', 'Haut'], ['bas', 'Bas']], '.team-hero')),
        h('label.eq-case', {}, h('input', {type: 'checkbox', checked: d.conceptuelle, onchange: (ev) => { d.conceptuelle = ev.target.checked || undefined; change('.team-hero'); }}),
          'Illustration conceptuelle (pas une photo de l’équipe)'))));

    const ajoutDiapo = h('input', {type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, hidden: true});
    const erreurDiapo = h('p.eq-erreur-ligne', {role: 'alert'});
    async function ajouterDiapos(fichiers) {
      for (const f of fichiers) {
        try { e.diaporama.push({image: await preparerImage(f, 'bandeau'), legende: ''}); }
        catch (err) { erreurDiapo.textContent = err.message; }
      }
      dessinerGarde();
      change('.team-hero');
    }
    ajoutDiapo.addEventListener('change', () => ajouterDiapos([...ajoutDiapo.files]));
    const depot = h('button.eq-depot', {type: 'button', onclick: () => ajoutDiapo.click()}, icone('plus', 22), h('span', {}, h('strong', {}, 'Ajouter des images au bandeau'), h('small', {}, 'Glissez-les ici ou cliquez. Format paysage conseillé (au moins 1600 px de large).')));
    depot.addEventListener('dragover', (ev) => { ev.preventDefault(); depot.classList.add('eq-survol'); });
    depot.addEventListener('dragleave', () => depot.classList.remove('eq-survol'));
    depot.addEventListener('drop', (ev) => { ev.preventDefault(); depot.classList.remove('eq-survol'); ajouterDiapos([...ev.dataTransfer.files]); });

    return h('div.eq-pile', {},
      noms,
      carte('Titre et présentation', null, '.team-hero',
        champ('Nom de l’équipe', e, 'titre', {max: 220, cible: '.team-hero', large: true}),
        champ('Présentation', e, 'presentation', {lignes: 7, max: 10000, cible: '#presentation', markdown: true, illustrer: true, aide: 'Le premier paragraphe est mis en valeur en haut de la page.'}),
        champ('Résumé pour la carte de l’équipe', e, 'resume', {lignes: 3, max: 700, facultatif: true, aide: 'Affiché sur la page « Nos équipes ».'})),
      reglagesQuestion(e),
      calendrierEquipe(e.calendrier),
      financementsEquipe(e.financements),
      carte('Axes de recherche', 'Ouvrez un axe pour le modifier ; les flèches changent l’ordre.', '#axes', ...axes,
        h('button.eq-bouton.eq-bouton--ajout', {type: 'button', onclick: () => { const axe = {titre: '', texte: '', responsables: []}; e.axes.push(axe); AXES_OUVERTS.add(axe); dessinerGarde(); change('#axes'); }}, icone('plus', 16), 'Ajouter un axe')),
      carte('Bandeau d’images', R().num === 5 && e.diaporama.length === 1 ? 'Cette image illustre la présentation de Transand.' : 'Les images défilent en haut de la page de l’équipe.', '.team-hero', ...diapos, depot, erreurDiapo, ajoutDiapo),
      carte('Illustrations de l’équipe', null, null, h('div.eq-ligne.eq-ligne--images', {},
        zoneImage('Image de la carte « Nos équipes »', e, 'illustration', 'carte', {aide: 'Paysage, 1200 px de large au moins.'}),
        zoneImage('Logo', e, 'logo', 'logo', {retirable: true, cible: '.team-hero', vide: 'Pas de logo', aide: 'Affiché à côté du nom de l’équipe.'}))),
      ressourcesEquipe(e.ressources_ouvertes),
      carte('Mots-clés et services', null, '.aside-card',
        pastilles('Mots-clés', e.mots_cles, {cible: '.aside-card'}),
        pastilles('Services associés', e.services, {cible: '.aside-card', placeholder: 'Service hospitalier, plateforme…'})),
      h('p.eq-note', {}, 'Les publications phares et la codirection se modifient dans « Unité ». Le flux PubMed est automatique.'));
  }

  function ressourcesEquipe(liste) {
    const cible = '.open-works';
    const voir = (nom, vue) => h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: ev => {
      if (vueEtroite.matches) vueMobile(true, ev.currentTarget);
      ouvrirApercu(vue);
    }}, nom);
    const lignes = liste.map((r, i) => {
      const article = r.nature === 'article';
      const options = Object.entries(ScienceOuverte.categories).map(([v, noms]) => [v, noms[0]]);
      const titre = (S.sources || []).find(p => article && p.pmid === r.pmid)?.titre;
      const retrait = 'Retirer cette ressource de la sélection ? La publication source sera conservée.';
      const saisie = (libelle, k, max, facultatif = false) => champ(libelle, r, k, {max, cible, facultatif});
      return h('fieldset.eq-entree', {}, h('legend', {}, (window.UMRSLangue?.anglais() ? 'Resource ' : 'Ressource ') + (i + 1)),
        boutonsOrdre(liste, i, cible, retrait),
        choix('Catégorie de ressource', r, 'nature', options, cible, dessinerGarde),
        choix('Visibilité', r, 'affichage', [['off', 'Masquer'], ['oui', 'Publier']], cible),
        article ? h('p.eq-aide', {}, titre || 'Le titre et le lien de lecture proviennent du catalogue.') : h('div', {},
          saisie('Titre (FR)', 'titre', 250), saisie('Titre (EN)', 'titre_en', 250),
          saisie('Lien pérenne HTTPS', 'url', 500), saisie('Version ou date', 'version', 64)),
        saisie('PMID de l’article associé', 'pmid', 9, !article),
        ...['description', 'description_en'].map(k => champ(k === 'description' ? 'Description (FR)' : 'Description (EN)',
          r, k, {lignes: 3, max: 450, facultatif: article, cible})),
        saisie('Licence et version', 'licence', 90, true), saisie('Lien HTTPS vers la licence', 'conditions', 500, true));
    });
    return carte('Science ouverte', 'Vérifiez l’attribution à l’équipe et l’accès public. Pour un article, indiquez son PMID. Laissez les deux champs de licence vides si les droits ne sont pas établis.', null,
      h('p.eq-aide', {}, 'Aperçu de cette équipe avec les catégories activées dans Unité. La première ressource visible ouvre sa sélection.'),
      h('div.eq-ligne', {}, voir('Ressources (FR)', 'science-fr'), voir('Ressources (EN)', 'science-en')),
      ...lignes, h('button.eq-bouton.eq-bouton--ajout', {type: 'button', onclick: () => {
        liste.push({nature: 'article', affichage: 'off'});
        dessinerGarde();
        change(cible);
      }}, icone('plus', 16), 'Ajouter une ressource'));
  }

  function financementsEquipe(entrees) {
    const cible = '#financements';
    const lignes = entrees.map((item, i) => h('fieldset.eq-entree', {},
      h('legend', {}, 'Financement ' + (i + 1)),
      boutonsOrdre(entrees, i, cible),
      champ('Organisme financeur', item, 'organisme', {max: 180, cible}),
      champ('Projet et soutien apporté', item, 'texte', {lignes: 3, max: 1200, cible}),
      champ('Description anglaise', item, 'texte_en', {lignes: 3, max: 1200, cible, facultatif: true,
        aide: 'Sans traduction, la page anglaise renvoie vers le descriptif français.'}),
      zoneImage('Logo de l’organisme', item, 'logo', 'logo', {retirable: true, cible, vide: 'Sans logo',
        aide: 'Facultatif. Utilisez le logo officiel fourni par le financeur.'})));
    const ajouter = h('button.eq-bouton.eq-bouton--ajout', {type: 'button', onclick: () => {
      entrees.push({organisme: '', texte: '', texte_en: '', logo: ''});
      dessinerGarde();
      document.querySelectorAll('[data-rubrique="financements"] fieldset')[entrees.length - 1].querySelector('input').focus();
      change(cible);
    }}, icone('plus', 16), 'Ajouter un financement');
    const section = carte('Financements de l’équipe',
      'Indiquez les projets soutenus et leurs financeurs. Sans financement renseigné, cette rubrique reste masquée sur le site.', cible, ...lignes, ajouter);
    section.dataset.rubrique = 'financements';
    return section;
  }

  function calendrierEquipe(entrees) {
    const cible = '#vie-equipe';
    const blocs = entrees.map((item, i) => h('fieldset.eq-entree', {},
      h('legend', {}, 'Événement ' + (i + 1)),
      champ('Titre', item, 'titre', {max: 180, cible}),
      champ('Date de l’événement', item, 'date', {type: 'date', cible}),
      champ('Heure de Paris', item, 'heure', {type: 'time', facultatif: true, cible}),
      champ('Lieu', item, 'lieu', {max: 180, facultatif: true, cible}),
      champ('Description', item, 'texte', {lignes: 3, max: 1200, facultatif: true, cible}),
      h('button.eq-bouton', {type: 'button', onclick: () => { entrees.splice(i, 1); dessinerGarde(); change(cible); }}, 'Retirer cet événement')));
    const ajouter = h('button.eq-bouton.eq-bouton--ajout', {type: 'button', disabled: entrees.length >= 100, onclick: () => {
      entrees.push({titre: '', date: '', texte: ''});
      dessinerGarde();
      const champs = document.querySelectorAll('[data-rubrique="calendrier"] fieldset');
      champs[champs.length - 1].querySelector('input').focus();
      change(cible);
    }}, icone('plus', 16), 'Ajouter un événement');
    const section = carte('Calendrier de l’équipe',
      'Ajoutez une date publique. Les actualités de l’équipe marquées comme événements figurent aussi au calendrier.', cible, ...blocs, ajouter);
    section.dataset.rubrique = 'calendrier';
    return section;
  }

  function choix(label, obj, cle, options, cible, apres) {
    const id = 'eq-' + Math.random().toString(36).slice(2, 9);
    return h('div.eq-champ', {}, h('label', {for: id}, label),
      h('select', {id, onchange: (ev) => {
        if (ev.target.value) obj[cle] = ev.target.value;
        else delete obj[cle];
        if (apres) apres(ev.target.value);
        change(cible);
      }},
        options.map(([v, t]) => h('option', {value: v, selected: (obj[cle] || '') === v || undefined}, t))));
  }

  // ------------------------------------------------------------------------------------------------- Onglet Membres
  /** Simulation locale puis recadrage avec le même outil que dans les fiches. */
  function lotPortraits() {
    const liste = h('div'), bilan = h('div', {role: 'status'});
    const fichiers = h('input', {type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp',
      'aria-label': 'Portraits à associer'});
    const membres = membresVisibles().filter(m => S.membres.has(m.id));
    const actuels = () => new Map(membres.filter(m => !S.retires.has(m.id)).map(m => {
      const origine = S.origMembres.get(m.id);
      return [m.id, {...origine, modifie: !pareil(origine.fiche.photo, S.membres.get(m.id).photo)}];
    }));
    let lignes = [];
    const preparer = h('button.eq-bouton', {type: 'button', hidden: true, onclick: async () => {
      if (!simuler()) return;
      const attente = [];
      const lot = lignes;
      const actif = document.activeElement;
      const panneau = $('[data-eq-panneau]');
      try {
        preparer.disabled = true;
        for (const l of lot) {
          const temporaire = {};
          const photo = await preparerImage(l.fichier, 'portrait', temporaire);
          if (!photo) return;
          attente.push({id: l.id, photo, cadre: portraitsEnCours.get(temporaire)});
        }
        if (!panneau.contains(preparer) || lot !== lignes || !simuler()) return;
        const images = new Set(JSON.stringify(differences()).match(/nouvelle:[a-z0-9]+/g) || []);
        if (images.size + attente.length > 20) throw new Error('Publiez les images en plusieurs fois.');
        for (const ligne of attente) {
          const m = ficheDe(ligne.id);
          m.photo = ligne.photo;
          portraitsEnCours.set(m, ligne.cadre);
        }
        attente.length = 0;
        dessinerGarde();
        change('#membres');
        notifier('Lot ajouté au brouillon. Relisez les fiches avant publication.');
      }
      catch (e) { bilan.textContent = e.message; }
      finally {
        for (const image of attente) delete S.images[image.photo];
        preparer.disabled = false;
        if (actif?.isConnected) actif.focus();
      }
    }}, 'Cadrer les portraits et ajouter au brouillon');
    function simuler() {
      const erreurs = RenduSite.simulerPortraits(lignes, actuels());
      preparer.hidden = !!erreurs.length;
      bilan.replaceChildren(...(erreurs.length
        ? erreurs.map(([nom, cause]) => h('p', {}, nom, ' ', cause))
        : lignes.map(l => h('p', {}, l.fichier.name, ' → ', nomPublie(l.id), ' · ', l.id,
          l.action === 'ajout' ? ' · ajout' : ' · remplacement'))));
      return !erreurs.length;
    }
    const verifier = h('button.eq-bouton', {type: 'button', onclick: simuler, hidden: true}, 'Simuler');
    function invalider() {
      bilan.replaceChildren();
      preparer.hidden = true;
    }
    fichiers.addEventListener('change', () => {
      invalider();
      lignes = [...fichiers.files].map(fichier => ({fichier}));
      liste.replaceChildren();
      verifier.hidden = !lignes.length || lignes.length > 20;
      if (verifier.hidden) { if (lignes.length) simuler(); return; }
      for (const ligne of lignes) {
        const action = h('select', {'aria-label': 'Action · ' + ligne.fichier.name, onchange: () => {
          ligne.action = action.value;
          invalider();
        }}, h('option', {value: ''}, 'Choisir'), h('option', {value: 'ajout'}, 'Ajouter'),
        h('option', {value: 'remplacement'}, 'Remplacer'));
        const personne = h('select', {'aria-label': 'Fiche · ' + ligne.fichier.name, onchange: () => {
          ligne.id = personne.value;
          ligne.version = S.origMembres.get(ligne.id)?.sha;
          action.value = ligne.action = '';
          invalider();
        }}, h('option', {value: ''}, 'Choisir une fiche'),
        ...membres.map(m => h('option', {value: m.id}, m.nom_complet, ' · ', m.id, m.photo ? ' · portrait' : '')));
        const image = h('img', {alt: '', width: 76, height: 76});
        if (['image/jpeg', 'image/png', 'image/webp'].includes(ligne.fichier.type)) {
          const url = URL.createObjectURL(ligne.fichier);
          image.onload = image.onerror = () => URL.revokeObjectURL(url);
          image.src = url;
          image.style.objectFit = 'contain';
        }
        liste.append(h('fieldset.eq-champ', {}, h('legend', {}, ligne.fichier.name), image, personne, action));
      }
    });
    return h('details.eq-plie.eq-lot', {}, h('summary', {}, 'Importer plusieurs portraits'),
      h('p.eq-aide', {}, 'Vérifiez les accords de diffusion. Associez chaque fichier à une fiche. La simulation ne modifie rien. Annuler un cadrage annule tout le lot.'),
      fichiers, liste, verifier, bilan, preparer);
  }

  function vueMembres() {
    const rows = membresVisibles();
    const recherche = h('input.eq-recherche', {type: 'search', placeholder: 'Rechercher un membre', 'aria-label': 'Rechercher un membre',
      oninput: () => {
        const q = RenduSite.norm(recherche.value);
        liste.querySelectorAll('[data-cherche]').forEach((c) => { c.hidden = q && !c.dataset.cherche.includes(q); });
      }});
    const liste = h('div.eq-groupes');
    for (const [key, , many] of RenduSite.TEAM_ROLES) {
      const groupe = rows.filter((m) => RenduSite.teamRole(m) === key);
      if (!groupe.length) continue;
      liste.append(h('section', {}, h('h3.eq-groupe-titre', {}, many, h('span', {}, ' ' + groupe.length)),
        h('div.eq-cartes', {}, groupe.map(carteMembre))));
    }
    const partis = [...S.retires].map((id) => h('li', {},
      h('s', {}, nomPublie(id)),
      h('button.eq-lien', {type: 'button', 'aria-label': 'Annuler le retrait de ' + nomPublie(id), onclick: () => {
        S.retires.delete(id);
        dessinerGarde();
        change('#membres');
      }}, 'Annuler le retrait')));
    return h('div.eq-pile', {},
      h('div.eq-membres-haut', {}, recherche,
        h('button.eq-bouton.eq-bouton--plein', {type: 'button', onclick: ajouterMembre}, icone('plus', 16), 'Ajouter un membre')),
      membresVisibles().some(m => S.membres.has(m.id)) ? lotPortraits() : null,
      partis.length ? carte('Retraits en attente', 'Ces fiches restent en ligne jusqu’à la publication.', null, h('ul.eq-partis', {}, partis)) : null,
      rows.length ? h('p.eq-consigne', {}, icone('crayon', 16), 'Cliquez sur une fiche pour la corriger ou la supprimer.') : null,
      liste);
  }

  function carteMembre(m) {
    const orig = S.origMembres.get(m.id);
    const modifie = orig && CHAMPS_MEMBRE.some((k) => !pareil(S.membres.get(m.id)[k], orig.fiche[k]));
    const src = sourceImage(m.photo, true);
    const visuel = src ? h('img', {src: src.startsWith('data:') ? src : R().site + src, alt: '', loading: 'lazy'}) : h('span', {}, RenduSite.initials(m));
    return h('button.eq-membre', {type: 'button', 'data-cherche': RenduSite.norm(m.prenom + ' ' + m.nom + ' ' + m.grade + ' ' + m.fonction), onclick: () => ouvrirFiche(m.id)},
      h('span.eq-membre-photo.t' + R().num, {}, visuel),
      h('span.eq-membre-texte', {}, h('strong', {}, m.prenom + ' ', h('span.eq-nom', {}, m.nom)), h('small', {}, [m.grade, m.fonction].filter(Boolean).join(' · ') || RenduSite.CATEGORIES[m.categorie] || '')),
      m.nouveau ? h('em.eq-badge.eq-badge--nouveau', {}, 'Nouveau') : modifie ? h('em.eq-badge', {}, 'Modifié') : null,
      !m.presentation ? h('em.eq-badge.eq-badge--vide', {title: 'Pas encore de biographie'}, 'Sans bio') : null);
  }

  function ajouterMembre() {
    const tmp = 'nouveau-' + Math.random().toString(36).slice(2, 8);
    S.nouveaux.push({tmp, fiche: {prenom: '', nom: '', grade: '', categorie: 'permanent', fonction: '', site: '', email: '', orcid: '', presentation: '', photo: ''}});
    ouvrirFiche(tmp);
    change();
  }

  function ouvrirFiche(cle) {
    S.ouvert = cle;
    dessiner(true);
    $('.eq-fiche-haut h2').focus({preventScroll: true});
    ouvrirApercu(cle);
  }

  function fermerFiche() {
    S.ouvert = null;
    dessiner(true);
    ouvrirApercu('equipe').then(() => {});
  }

  function sujetsFiche(id) {
    return RenduSite.focusLies(id, RenduSite.actusPubliees(actusVisibles()), S.sources || []);
  }

  function editerProfil(f, id) {
    const titres = RenduSite.titresFiche(RenduSite.membre(id, f));
    const liste = h('div.eq-rubriques');
    const voir = (nom, vue) => h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: ev => {
      if (vueEtroite.matches) vueMobile(true, ev.currentTarget);
      ouvrirApercu(vue);
    }}, nom);
    const cible = '.profile-editorial';
    const afficher = [['oui', 'Afficher'], ['off', 'Masquer']];
    function selection(r) {
      const choixFocus = h('div', {}, h('p.eq-aide', {}, 'Sans sélection, tous les résultats signés sont inclus. Masquez la rubrique pour ne rien afficher.'));
      pagePublique('assets/data/sources-focus.json').then(res => {
        try { S.sources = JSON.parse(res); } catch { S.sources = null; }
        if (!Array.isArray(S.sources)) return choixFocus.append(h('p', {}, 'Catalogue indisponible.'));
        const titres = new Map(sujetsFiche(id).map(n => [n.id, n.titre]));
        for (const cle of (r.selection || [])) if (!titres.has(cle)) titres.set(cle, cle + ' · indisponible');
        for (const [cle, nom] of titres) {
          const caseFocus = h('input', {type: 'checkbox', checked: r.selection?.includes(cle), onchange: () => {
            const ids = new Set(r.selection || []);
            if (caseFocus.checked) ids.add(cle); else ids.delete(cle);
            r.selection = [...ids];
            change(cible);
          }});
          choixFocus.append(h('p', {}, h('label', {}, caseFocus, ' ', nom)));
        }
        if (!titres.size) choixFocus.append(h('p', {}, 'Aucun Focus associé à cette fiche.'));
      });
      return choixFocus;
    }
    function afficherListe() {
      liste.replaceChildren(...f.parcours_fiche.map((r, i, ordre) => {
        const cle = r.cible, lib = titres[cle];
        const deplacer = (sens, nom) => h('button.eq-mini', {type: 'button', title: nom, 'aria-label': nom + ' · ' + lib[0],
          disabled: !ordre[i + sens], onclick: () => {
            ordre.splice(i + sens, 0, ordre.splice(i, 1)[0]);
            afficherListe();
            const actif = liste.children[i + sens];
            actif.open = true;
            actif.querySelector('summary').focus();
            change(cible);
          }}, icone(sens < 0 ? 'haut' : 'bas', 16));
        return h('details.eq-plie', {open: cle === 'presentation'}, h('summary', {}, lib[0]),
          h('div.eq-ligne', {}, deplacer(-1, 'Monter'), deplacer(1, 'Descendre')),
          ...['fr', 'en'].map((lang, j) => h('fieldset', {}, h('legend', {}, j ? 'English' : 'Français'),
            choix(j ? 'Visibilité (EN)' : 'Visibilité (FR)', r, 'visible_' + lang, afficher, cible),
            champ(j ? 'Titre (EN)' : 'Titre (FR)', r, lang, {placeholder: lib[j], max: 100, cible, facultatif: true}),
            cle === 'focus' ? null : cle === 'presentation'
              ? champ(j ? 'Biography' : 'Présentation', f, j ? 'presentation_en' : 'presentation', {lignes: 7, max: 8000, markdown: true, cible})
              : champ(lib[j], r, 'texte_' + lang, {lignes: cle === 'question' ? 0 : 4, max: cle === 'question' ? 450 : 4000,
                markdown: true, cible, facultatif: true}))),
          cle === 'focus' ? selection(r) : null);
      }));
    }
    afficherListe();
    return carte('Rubriques de la fiche', 'Les rubriques vides restent invisibles. Demandez à la personne de rédiger sa question ou sa mission. Utilisez des liens https publics.', cible,
      h('div.eq-ligne', {}, voir('Fiche (FR)', id), voir('Rubriques (EN)', '@fiche-en')), liste);
  }

  function vueFiche(cle) {
    const f = ficheDe(cle);
    if (!f) { S.ouvert = null; return vueMembres(); }
    f.parcours_fiche = RenduSite.rubriques(RenduSite.membre(cle, f));
    const nouveau = !S.membres.has(cle);
    const R0 = R();
    const sites = [...new Set([...S.membres.values()].map((x) => x.site).filter(Boolean))];
    const titre = h('h2', {tabindex: '-1'}, ((f.prenom || '') + ' ' + (f.nom || '')).trim() || 'Nouveau membre');
    const majTitre = () => { titre.textContent = ((f.prenom || '') + ' ' + (f.nom || '')).trim() || 'Nouveau membre'; };
    return h('div.eq-pile', {},
      h('div.eq-fiche-haut', {},
        h('div.eq-fiche-actions', {},
          h('button.eq-bouton.eq-bouton--discret', {type: 'button', onclick: fermerFiche}, icone('retour', 16), 'Membres'),
          !nouveau ? h('button.eq-bouton.eq-bouton--danger', {type: 'button', 'aria-haspopup': 'dialog', onclick: () => confirmerDepart(cle)},
            icone('depart', 16), 'Supprimer la fiche') : null),
        titre),
      carte('Photo', null, '.member-photo',
        h('div.eq-ligne.eq-ligne--photo', {},
          zoneImage('Portrait', f, 'photo', 'portrait', {retirable: true,
            retrait: () => dialogue('Retirer le portrait ?', [h('p', {}, 'Après publication, les initiales reprendront sa place. L’historique du dépôt et les caches peuvent conserver une copie.')],
              [['Annuler', null], ['Retirer à la publication', () => { f.photo = ''; portraitsEnCours.delete(f); dessinerGarde(); change('.member-photo'); }, 'danger']]), cible: '.member-photo', vide: 'Pas de photo', aide: 'Le même cadrage carré est utilisé sur tout le site. Pour l’élargir, choisissez le fichier original.'}),
          h('p.eq-aide', {}, 'Vérifiez que la personne accepte la publication de sa photo sur le site public de l’unité.'))),
      carte('Identité et statut', null, '.member-hero',
        h('div.eq-grille', {},
          champ('Prénom', f, 'prenom', {max: 60, cible: '.member-hero', apres: majTitre}),
          champ('Nom', f, 'nom', {max: 80, cible: '.member-hero', apres: majTitre, aide: 'En majuscules, comme dans l’annuaire (ex. DECLEVES).'}),
          champ('Grade', f, 'grade', {max: 40, liste: 'eq-grades', cible: '.member-hero', placeholder: 'MCF, DR, PU-PH…'}),
          choix('Catégorie', f, 'categorie', [['', 'Non précisée']].concat(Object.entries(R0.categories).filter(([k]) => k !== 'doctorat-annonce' || f.categorie === k)), '.member-hero'),
          R0.num ? choix('Groupe sur la page de l’équipe', f, 'role_equipe', [['', 'Automatique (catégorie et grade)']].concat(Object.entries(R0.roles).map(([k, v]) => [k, v[0]])), '#membres') : null,
          champ('Fonction', f, 'fonction', {max: 200, cible: '.member-hero', facultatif: true, placeholder: R0.num ? 'Co-direction de l’équipe ' + R0.num + ', Thèse : …' : 'Fonction dans l’unité', aide: 'Pour un doctorant : « Thèse : sujet ».'})),
        h('datalist', {id: 'eq-grades'}, R0.grades.map((g) => h('option', {value: g}))),
        h('datalist', {id: 'eq-sites'}, sites.map((s) => h('option', {value: s})))),
      carte('Coordonnées', 'L’adresse sert au bouton « Contacter » du site. Elle est masquée aux robots sur les pages, mais enregistrée dans le dépôt public du site : ne saisissez qu’une adresse professionnelle.', '.btn-row',
        h('div.eq-grille', {},
          champ('Adresse électronique', f, 'email', {max: 120, type: 'email', cible: '.member-hero', facultatif: true}),
          champ('ORCID', f, 'orcid', {max: 19, cible: '.member-hero', facultatif: true, placeholder: '0000-0000-0000-0000', aide: 'Les publications de la fiche viennent d’ORCID.'}),
          champ('Lieu de travail', f, 'site', {max: 200, liste: 'eq-sites', cible: '.facts', large: true}))),
      editerProfil(f, cle),
      nouveau ? h('div.eq-zone-danger', {},
        h('button.eq-bouton.eq-bouton--danger', {type: 'button', onclick: () => { S.nouveaux = S.nouveaux.filter((n) => n.tmp !== cle); fermerFiche(); change(); }}, icone('croix', 16), 'Abandonner ce nouveau membre')) : null);
  }

  // Toujours confirmer l’identité publiée, même si le nom a été modifié dans le brouillon.
  function nomPublie(id) {
    const f = S.origMembres.get(id).fiche;
    return [f.prenom, f.nom].filter(Boolean).join(' ') || id;
  }

  function confirmerDepart(id) {
    dialogue('Supprimer la fiche de ' + nomPublie(id) + ' ?',
      [h('p', {}, 'Lorsque vous publierez, cette personne disparaîtra de l’annuaire public. Sa page personnelle sera supprimée. Son compte intranet sera conservé.'),
        h('p.eq-aide', {}, 'Pour un changement d’équipe, annulez et contactez l’administrateur.')],
      [['Annuler', null], ['Retirer à la publication', () => {
        S.retires.add(id);
        fermerFiche();
        change('#membres');
        $('.eq-partis li:last-child button').focus({preventScroll: true});
      }, 'danger']]);
  }

  // ------------------------------------------------------------------------------------------------- Onglet Actualités
  const cibleActu = (id) => '#' + CSS.escape(id);
  const dateCourte = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', {day: 'numeric', month: 'short', year: 'numeric'}) : 'Sans date');

  function vueActus() {
    const n = R().num;
    const miennes = actusVisibles().filter((a) => a.equipe === String(n || '') && (actuModifiable(a.id) || S.actusNouvelles.some((x) => x.tmp === a.id)));
    const cartes = miennes.map((a) => {
      const nouvelle = !S.actus.has(a.id);
      const modifiee = !nouvelle && CHAMPS_ACTU.some((k) => !pareil(S.actus.get(a.id)[k], S.origActus.get(a.id).fiche[k]));
      const src = sourceImage(a.image || '');
      return h('button.eq-actu', {type: 'button', onclick: () => ouvrirActu(a.id)},
        h('span.eq-actu-image', {}, src ? h('img', {src: src.startsWith('data:') ? src : R().site + src, alt: '', loading: 'lazy'}) : h('span', {}, a.categorie)),
        h('span.eq-actu-texte', {}, h('small', {}, [dateCourte(a.date), a.categorie, a.evenement ? (FREQUENCES[a.recurrence?.frequence] || 'Événement') : ''].filter(Boolean).join(' · ')), h('strong', {}, a.titre || 'Sans titre')),
        nouvelle ? h('em.eq-badge.eq-badge--nouveau', {}, 'Nouvelle') : modifiee ? h('em.eq-badge', {}, 'Modifiée') : null);
    });
    const retirees = [...S.actusRetirees].map((id) => h('li', {}, S.actus.get(id).titre,
      h('button.eq-lien', {type: 'button', onclick: () => { S.actusRetirees.delete(id); dessinerGarde(); change(cibleActu(id)); }}, 'Annuler le retrait')));
    return h('div.eq-pile', {},
      h('div.eq-membres-haut', {}, h('p.eq-aide', {}, !n ? 'Ces actualités paraissent sur le site public de l’unité.' : 'Les actualités défilent sur la page de votre équipe et paraissent dans les actualités du site. L’accueil reprend les trois plus récentes de l’unité.'),
        h('button.eq-bouton.eq-bouton--plein', {type: 'button', onclick: ajouterActu}, icone('plus', 16), 'Rédiger une actualité')),
      cartes.length ? h('div.eq-actus', {}, cartes)
        : h('p.eq-vide', {}, n ? 'Rédigez la première actualité de votre équipe.' : 'Rédigez la première actualité de l’unité.'),
      retirees.length ? carte('Retraits à publier', 'Ces actualités disparaîtront du site.', null, h('ul.eq-partis', {}, retirees)) : null,
      n ? h('p.eq-note', {}, 'Les actualités générales se modifient depuis « Unité ».') : null);
  }

  function ajouterActu() {
    const tmp = 'nouvelle-actualite-' + Math.random().toString(36).slice(2, 8);
    S.actusNouvelles.push({tmp, fiche: normaliserActu({date: new Date().toISOString().slice(0, 10), categorie: R().categoriesActu[0], equipe: String(R().num || '')})});
    ouvrirActu(tmp);
    change(cibleActu(tmp));
  }

  function ouvrirActu(cle) {
    S.actuOuverte = cle;
    dessiner(true);
    if (S.apercu !== 'actualites') ouvrirApercu('actualites');
    else apercu(cibleActu(cle));
  }

  function fermerActu() {
    S.actuOuverte = null;
    if (S.apercu !== 'actualites') ouvrirApercu('actualites');
    dessiner(true);
  }

  /** Les champs de répétition restent attachés à une seule actualité, même après reprise du brouillon. */
  function optionsEvenement(f, cible) {
    const options = h('div');
    function afficherOptions() {
      options.replaceChildren();
      if (!f.evenement) return;
      const fin = h('div');
      function afficherFin() {
        fin.replaceChildren();
        if (!f.recurrence?.frequence) return;
        const limite = champ('Répéter jusqu’au', f.recurrence, 'fin', {type: 'date', cible, facultatif: true,
          aide: 'Cette date est incluse. Laissez le champ vide pour poursuivre sans date de fin.',
          apres: (v) => { if (!v) delete f.recurrence.fin; }});
        fin.append(limite);
        if (f.recurrence.frequence === 'mensuelle') {
          fin.append(h('p.eq-aide', {}, 'La séance revient au même numéro de jour. Les mois sans ce jour sont sautés.'));
        }
      }
      const frequence = choix('Répétition', {...f.recurrence}, 'frequence', [['', 'Une seule fois'], ...Object.entries(FREQUENCES)], cible, (valeur) => {
        f.recurrence = valeur ? {...f.recurrence, frequence: valeur} : null;
        afficherFin();
      });
      afficherFin();
      options.append(h('div.eq-grille', {},
        champ('Heure de Paris', f, 'heure', {type: 'time', cible, facultatif: true}),
        champ('Lieu', f, 'lieu', {max: 180, cible, facultatif: true}),
        frequence, fin));
    }
    afficherOptions();
    return h('div', {},
      h('label.eq-case', {}, h('input', {type: 'checkbox', checked: f.evenement, onchange: (ev) => {
        f.evenement = ev.target.checked;
        if (!f.evenement) { f.recurrence = null; f.heure = ''; f.lieu = ''; }
        afficherOptions();
        change(cible);
      }}), 'Ajouter cet événement au calendrier'),
      options);
  }

  function optionsFocus(f, cible) {
    const nature = [['contexte', 'Image de contexte'], ['donnees', 'Données de l’étude']];
    const detail = (titre, champFr, max) => ['fr', 'en'].map(lang =>
      champ(titre + ' (' + lang.toUpperCase() + ')', f, champFr + (lang === 'fr' ? '' : '_en'), {max, cible, facultatif: true}));
    return h('details.eq-carte.eq-plie', {open: f.categorie === 'Résultats' || undefined},
      h('summary', {}, h('h2', {}, 'Résultat et source')),
      h('p.eq-aide', {}, 'Choisissez Résultats. Utilisez deux phrases validées, une référence vérifiée et une image autorisée. La direction choisit la mise en avant.'),
      champ('Revue scientifique', f, 'revue_article', {max: 200, cible, facultatif: true}),
      champ('Lien PubMed ou DOI', f, 'lien_article', {max: 500, cible, facultatif: true}),
      choix('Type de travail', f, 'type_travail', [['auto', 'Selon la notice'], ['article', 'Article de recherche'],
        ['revue', 'Revue de la littérature'], ['synthese', 'Synthèse'], ['meta', 'Revue systématique et méta-analyse'], ['autre', 'Ne pas préciser']], cible),
      champ('Première publication en ligne', f, 'date_en_ligne', {type: 'date', cible, facultatif: true,
        aide: 'Laissez vide pour utiliser la notice. Vérifiez la date en ligne si le numéro paraît plus tard.'}),
      choix('Compléments bibliographiques', f, 'complements', [['auto', 'Selon la notice'], ['off', 'Source saisie uniquement']], cible),
      choix('Liens vers les signataires', f, 'relations', [['auto', 'Profils et équipes du catalogue'], ['auteurs', 'Profils seuls'],
        ['equipes', 'Équipes seules'], ['off', 'Masquer']], cible),
      choix('Collaboration dans l’annuaire', f, 'reseau', [['auto', 'Si la signature et les liens sont confirmés'], ['off', 'Masquer']], cible),
      ...detail('Lien vers la collaboration', 'libelle_reseau', 90),
      h('p.eq-aide', {}, 'Dans le texte, précisez le contexte, la méthode, la population ou le modèle et le résultat. Utilisez des liens vérifiés pour les ressources.'),
      ...detail('Limites', 'limites', 600), ...detail('Question suivante', 'suite', 400),
      choix('Image du Focus', f, 'nature_image', nature, cible),
      champ('Crédit du Focus si les images diffèrent', f, 'credit_article', {max: 200, cible, facultatif: true}),
      choix('Nature de l’image distincte', f, 'nature_accueil', nature, cible),
      zoneImage('Image distincte de l’accueil', f, 'image_accueil', 'carte', {retirable: true, cible,
        vide: 'Par défaut, la photo de l’actualité.', aide: 'Conservez les échelles et les annotations.'}),
      champ('Description de l’image distincte', f, 'alt_accueil', {max: 200, cible, facultatif: true}),
      champ('Separate homepage image description', f, 'alt_accueil_en', {max: 200, cible, facultatif: true}),
      champ('Légende de contexte', f, 'legende', {max: 400, cible, facultatif: true}),
      champ('Crédit de l’image', f, 'credit_image', {max: 200, cible, facultatif: true}),
      champ('Image description', f, 'alt_en', {max: 200, cible, facultatif: true}),
      champ('Context caption', f, 'legende_en', {max: 400, cible, facultatif: true}),
      h('div.eq-ligne', {}, ...[['fr', 'Aperçu du résultat en français'], ['en', 'Aperçu du résultat en anglais']].map(([langue, nom]) =>
        h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => ouvrirApercu('focus-' + langue)}, nom)),
      ...[['fr', 'Lire le Focus en français'], ['en', 'Lire le Focus en anglais']].map(([langue, nom]) =>
        h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => ouvrirApercu('lecture-' + langue)}, nom)),
      h('button.eq-bouton.eq-bouton--petit', {type: 'button', onclick: () => ouvrirApercu('actualites')}, 'Aperçu des actualités')));
  }

  function vueActu(cle) {
    const f = actuDe(cle);
    if (!f) { S.actuOuverte = null; return vueActus(); }
    const nouvelle = !S.actus.has(cle);
    const cible = cibleActu(cle);
    const orig = nouvelle ? null : S.origActus.get(cle).fiche;
    const titre = h('h2', {}, f.titre || 'Nouvelle actualité');
    const rubriques = R().categoriesActu.includes(f.categorie) || !f.categorie ? R().categoriesActu : [f.categorie].concat(R().categoriesActu);
    // Texte déjà mis en forme par l'administrateur (références) : gardé tel quel, sans pouvoir en ajouter.
    const avecHtml = orig && /<[A-Za-z\/]/.test(orig.corps || '');
    return h('div.eq-pile', {},
      h('div.eq-fiche-haut', {},
        h('button.eq-bouton.eq-bouton--discret', {type: 'button', onclick: fermerActu}, icone('retour', 16), 'Toutes les actualités'),
        titre),
      carte('L’essentiel', null, cible,
        champ('Titre', f, 'titre', {max: 200, cible, large: true, apres: (v) => { titre.textContent = v || 'Nouvelle actualité'; }}),
        h('div.eq-grille', {},
          champ('Date', f, 'date', {type: 'date', cible, aide: 'Pour une série, choisissez la date de la première séance.'}),
          choix('Rubrique', f, 'categorie', rubriques.map((c) => [c, c]), cible)),
        champ('Année de l’article', f, 'annee_article', {max: 4, cible, facultatif: true, placeholder: '2025',
          aide: 'Pour les Focus dans Résultats, indiquez l’année de publication scientifique. La date ci-dessus sert au classement et au calendrier.'}),
        choix('État de publication', f, 'statut', [['publié', 'Publié'], ['brouillon', 'Retiré du site, fiche conservée']], cible),
        optionsEvenement(f, cible),
        champ('Auteurs ou contact', f, 'auteurs', {max: 300, cible, facultatif: true, placeholder: R().num ? 'Équipe ' + R().num + ', Prénom Nom…' : 'UMR-S 1144…'})),
      carte('Image', null, cible,
        h('div.eq-ligne.eq-ligne--images', {},
          zoneImage('Image de l’actualité', f, 'image', 'carte', {retirable: true, cible, vide: 'Sans image, le site affiche le pictogramme de la rubrique.',
            aide: 'Paysage conseillé. Vérifiez que vous avez le droit de la publier.'}),
          champ('Description de l’image', f, 'alt', {max: 200, cible, facultatif: true, aide: 'Lue aux personnes malvoyantes. Vide : le titre.'}))),
      optionsFocus(f, cible),
      carte('Texte', null, cible,
        champ('Résumé', f, 'resume', {lignes: 2, max: 400, facultatif: true, aide: 'Affiché sur les cartes de l’accueil. Vide : le début du texte.'}),
        champ('Texte de l’actualité', f, 'corps', {lignes: 12, max: 15000, markdown: true, cible}),
        avecHtml ? h('p.eq-note', {}, 'Ce texte contient une mise en forme ajoutée par l’administrateur (références, liens). Vous pouvez la garder ou la supprimer, pas en ajouter.') : null),
      h('details.eq-carte.eq-plie', {open: !!(f.titre_en || f.resume_en) || undefined},
        h('summary', {}, h('h2', {}, 'Version anglaise'), h('small', {}, ' facultatif')),
        h('p.eq-aide', {}, 'Pour l’accueil de la version anglaise du site. Les deux champs vont ensemble.'),
        champ('Title', f, 'titre_en', {max: 200}),
        champ('Summary', f, 'resume_en', {lignes: 2, max: 400}),
        champ('Article in English', f, 'corps_en', {lignes: 8, max: 15000, markdown: true, cible, facultatif: true})),
      h('div.eq-zone-danger', {},
        nouvelle
          ? h('button.eq-bouton.eq-bouton--danger', {type: 'button', onclick: () => { S.actusNouvelles = S.actusNouvelles.filter((a) => a.tmp !== cle); fermerActu(); change(); }}, icone('croix', 16), 'Abandonner ce brouillon')
          : h('button.eq-bouton.eq-bouton--danger', {type: 'button', onclick: () => confirmerRetraitActu(cle)}, icone('croix', 16), 'Retirer cette actualité du site')));
  }

  function confirmerRetraitActu(id) {
    const message = S.origActus.get(id).fiche.recurrence || S.actus.get(id).recurrence
      ? 'L’actualité et toutes ses séances disparaîtront du site à la publication. Vous pourrez annuler jusque-là.'
      : 'L’actualité disparaîtra du site à la publication. Vous pourrez annuler jusque-là.';
    dialogue('Retirer « ' + (S.actus.get(id).titre || '') + ' » ?',
      [h('p', {}, message)],
      [['Annuler', null], ['Retirer à la publication', () => { S.actusRetirees.add(id); S.actuOuverte = null; dessiner(); change(); }, 'danger']]);
  }

  // ------------------------------------------------------------------------------------------------- Onglet Contacter
  function vueContacter() {
    const rows = membresVisibles().filter((m) => !m.nouveau);
    const choisis = new Set(rows.filter((m) => m.email).map((m) => m.id));
    const groupes = RenduSite.TEAM_ROLES.filter(([k]) => rows.some((m) => RenduSite.teamRole(m) === k));
    const nb = h('strong');
    const liste = h('ul.eq-contacts');
    function maj() {
      nb.textContent = choisis.size + ' destinataire' + (choisis.size > 1 ? 's' : '');
      liste.querySelectorAll('input[type=checkbox]').forEach((c) => { c.checked = choisis.has(c.value); });
    }
    for (const m of rows) {
      liste.append(h('li', {class: m.email ? '' : 'eq-sans-adresse'},
        h('label', {}, h('input', {type: 'checkbox', value: m.id, disabled: !m.email, onchange: (e) => { e.target.checked ? choisis.add(m.id) : choisis.delete(m.id); maj(); }}),
          h('span', {}, h('strong', {}, m.prenom + ' ' + m.nom), h('small', {}, m.email || 'Pas d’adresse dans l’annuaire'))),
        m.email ? h('a.eq-mini', {href: 'mailto:' + m.email, title: 'Écrire à ' + m.prenom}, icone('courrier', 16)) : null));
    }
    const adresses = () => rows.filter((m) => choisis.has(m.id)).map((m) => m.email);
    const filtres = h('div.eq-filtres', {},
      h('button.eq-filtre', {type: 'button', onclick: () => { rows.forEach((m) => m.email && choisis.add(m.id)); maj(); }}, 'Toute l’équipe'),
      groupes.map(([k, , many]) => h('button.eq-filtre', {type: 'button', onclick: () => { choisis.clear(); rows.forEach((m) => m.email && RenduSite.teamRole(m) === k && choisis.add(m.id)); maj(); }}, many)),
      h('button.eq-filtre', {type: 'button', onclick: () => { choisis.clear(); maj(); }}, 'Aucun'));
    const retour = h('span.eq-aide', {role: 'status'});
    maj();
    return h('div.eq-pile', {},
      carte('Écrire aux membres', 'Votre messagerie s’ouvre avec les adresses en copie cachée : personne ne voit la liste des destinataires.', null,
        filtres,
        h('div.eq-envoi', {}, nb,
          h('button.eq-bouton.eq-bouton--plein', {type: 'button', onclick: () => { const a = adresses(); if (a.length) location.href = 'mailto:?bcc=' + a.map(encodeURIComponent).join(','); }}, icone('courrier', 16), 'Écrire'),
          h('button.eq-bouton', {type: 'button', onclick: async () => { await navigator.clipboard.writeText(adresses().join('; ')); retour.textContent = 'Adresses copiées.'; }}, icone('copier', 16), 'Copier les adresses'),
          retour),
        liste),
      h('p.eq-note', {}, 'Les adresses viennent des fiches de l’annuaire. Pour en corriger une, ouvrez la fiche du membre.'));
  }

  // ------------------------------------------------------------------------------------------------- Publier
  function resumeModifs() {
    const d = differences();
    const lignes = [];
    const noms = {titre: 'nom de l’équipe', resume: 'résumé', presentation: 'présentation', illustrations: 'images dans la présentation', axes: 'axes de recherche', mots_cles: 'mots-clés',
      calendrier: 'calendrier', financements: 'financements', services: 'services associés', diaporama: 'bandeau d’images', illustration: 'image de la carte', logo: 'logo',
      visuel_question: 'image de la question', scene_equipe: 'scène auprès des membres', affichage_question: 'affichage de la question',
      parcours_question: 'ordre et libellés des liens', texte_question_fr: 'résumé (FR)', texte_question_en: 'résumé (EN)',
      ressources_ouvertes: 'science ouverte', liens_question: 'liens vers les ressources', focus_question: 'résultat associé'};
    const nomsM = {prenom: 'prénom', nom: 'nom', grade: 'grade', categorie: 'catégorie', role_equipe: 'groupe', fonction: 'fonction', site: 'lieu',
      email: 'adresse', orcid: 'ORCID', presentation: 'biographie (FR)', presentation_en: 'biographie (EN)', parcours_fiche: 'rubriques de la fiche', photo: 'photo'};
    if (Object.keys(d.equipe).length) lignes.push('Page de l’équipe : ' + Object.keys(d.equipe).map((k) => noms[k]).join(', '));
    if (d.equipe.ressources_ouvertes) {
      const liste = d.equipe.ressources_ouvertes;
      for (const r of S.origEquipe.fiche.ressources_ouvertes) {
        if (!liste.some(x => x.id === r.id)) lignes.push('Retrait · ' + (r.titre || r.pmid));
      }
      liste.forEach((r, i) => lignes.push([i + 1, r.affichage === 'oui' ? 'Publier' : 'Masquer',
        r.titre || r.pmid, r.url, r.licence, r.conditions].filter(Boolean).join(' · ')));
    }
    for (const [id, c] of Object.entries(d.membres)) {
      const f = S.membres.get(id);
      lignes.push((f.prenom || '') + ' ' + (f.nom || '') + ' : ' + Object.keys(c).map(k => k === 'photo' ? (f.photo ? 'portrait' : 'retrait du portrait') : nomsM[k]).join(', '));
    }
    for (const n of d.nouveaux) lignes.push('Nouveau membre : ' + ((n.fiche.prenom || '') + ' ' + (n.fiche.nom || '')).trim());
    for (const id of d.retires) lignes.push('Suppression de la fiche de ' + nomPublie(id));
    for (const [id, fiche] of Object.entries(d.actus)) {
      const suite = [];
      if (fiche.statut) suite.push(fiche.statut === 'brouillon' ? 'Retiré du site, fiche conservée' : 'Publié');
      if (fiche.image_accueil !== undefined) suite.push(fiche.image_accueil ? 'Image distincte de l’accueil' : 'Retrait de l’image distincte');
      if (fiche.relations !== undefined || fiche.complements !== undefined || fiche.reseau !== undefined) suite.push('Liens vers les signataires et la source');
      if (fiche.date_en_ligne) suite.push(fiche.date_en_ligne);
      if (fiche.lien_article !== undefined) suite.push(fiche.lien_article || 'Retrait de la référence');
      lignes.push(['Actualité « ' + S.actus.get(id).titre + ' »', ...suite].join(' · '));
    }
    for (const a of d.actusNouvelles) lignes.push('Nouvelle actualité : ' + (a.fiche.titre || 'sans titre'));
    for (const id of d.actusRetirees) lignes.push('Actualité retirée : ' + S.actus.get(id).titre);
    return lignes;
  }

  function demanderPublication() {
    if (!R().publication) {
      dialogue('Publication pas encore activée', [h('p', {}, 'L’administrateur de l’intranet doit enregistrer l’accès au site (jeton GitHub). Votre brouillon est conservé sur cet ordinateur.')], [['Compris', null]]);
      return;
    }
    for (const [i, bloc] of [S.equipe, ...S.equipe.axes].entries()) {
      if (bloc.illustrations?.some(item => !item.alt.trim())) {
        const nom = i ? 'Axe ' + i : 'Présentation';
        dialogue('Décrivez l’image', [h('p', {}, nom + ' · Ajoutez une description pour les lecteurs qui ne voient pas l’image.')],
          [['Revenir à l’image', () => {
            S.onglet = 'page'; activerOnglet(); dessiner(); ouvrirApercu('equipe');
            const zone = i ? document.querySelectorAll('.eq-axe')[i - 1] : $('[data-eq-panneau]');
            if (i) zone.open = true;
            [...zone.querySelectorAll('.eq-figure input[required]')].find(input => !input.value.trim())?.focus();
          }]]);
        return;
      }
    }
    const sansNom = S.nouveaux.find((n) => !(n.fiche.nom || '').trim());
    if (sansNom) {
      dialogue('Un nouveau membre n’a pas de nom', [h('p', {}, 'Complétez ou abandonnez la fiche avant de publier.')], [['Ouvrir la fiche', () => { S.onglet = 'membres'; activerOnglet(); ouvrirFiche(sansNom.tmp); }]]);
      return;
    }
    const actus = [...S.actusNouvelles.map((a) => [a.tmp, a.fiche]), ...Object.keys(differences().actus).map((id) => [id, S.actus.get(id)])];
    for (const [id, f] of actus) {
      let erreur;
      if (!(f.titre || '').trim() || !f.date || !((f.corps || '').trim() || (f.resume || '').trim())) {
        erreur = 'Il faut un titre, une date et quelques lignes de texte.';
      }
      else if (f.evenement && f.recurrence?.fin && f.recurrence.fin < f.date) {
        erreur = 'La fin de la répétition doit tomber le jour de la première séance ou après.';
      }
      if (erreur) {
        dialogue('Actualité à vérifier', [h('p', {}, erreur)],
          [['Ouvrir l’actualité', () => { S.onglet = 'actualites'; activerOnglet(); ouvrirActu(id); }]]);
        return;
      }
    }
    dialogue('Publier sur umrs1144.fr', [
      h('p', {}, 'Comptez environ une minute pour la mise en ligne. Vérifiez vos modifications avant de publier.'),
      h('ul.eq-resume', {}, resumeModifs().map((l) => h('li', {}, l))),
      h('p.eq-aide', {}, 'L’administration peut retrouver cette publication dans l’historique de l’intranet.')],
    [['Continuer à modifier', null], ['Publier', publier, 'plein']]);
  }

  async function publier() {
    const d = differences();
    const ret = (f) => Object.fromEntries(CHAMPS_MEMBRE.filter((k) => k in f).map((k) => [k, f[k] ?? '']));
    const corps = {
      commit: S.commit,
      equipe: Object.keys(d.equipe).length ? {sha: S.origEquipe.sha, fiche: d.equipe} : null,
      membres: Object.keys(d.membres).map((id) => ({id, sha: S.origMembres.get(id).sha, fiche: d.membres[id]}))
        .concat(S.nouveaux.map((n) => ({id: '', sha: '', fiche: ret(n.fiche)}))),
      retirer: d.retires.map((id) => ({id, sha: S.origMembres.get(id).sha})),
      actualites: Object.keys(d.actus).map((id) => ({id, sha: S.origActus.get(id).sha, fiche: d.actus[id]}))
        .concat(S.actusNouvelles.map((a) => ({id: '', sha: '', fiche: Object.fromEntries(CHAMPS_ACTU.map((k) => [k, a.fiche[k]]))}))),
      retirer_actualites: d.actusRetirees.map((id) => ({id, sha: S.origActus.get(id).sha})),
      images: {},
    };
    for (const {fiche} of corps.membres) {
      if (!fiche.parcours_fiche) continue;
      fiche.parcours_fiche = fiche.parcours_fiche.map(r => Object.fromEntries(Object.entries(r).filter(([cle]) =>
        ['cible', 'fr', 'en', 'texte_fr', 'texte_en', 'visible_fr', 'visible_en', 'selection'].includes(cle))));
    }
    if (d.equipe.ressources_ouvertes) {
      d.equipe.ressources_ouvertes = d.equipe.ressources_ouvertes.map(r =>
        Object.fromEntries(Object.entries(r).filter(([k]) => ScienceOuverte.champs.includes(k))));
    }
    if (d.equipe.parcours_question) {
      d.equipe.parcours_question = d.equipe.parcours_question.map(({cible, fr, en, affichage}) => ({cible, fr, en, affichage}));
    }
    for (const k of MEDIAS) {
      const valeurs = corps.equipe?.fiche[k];
      if (valeurs) corps.equipe.fiche[k] = Object.fromEntries(Object.entries(valeurs)
        .filter(([cle, valeur]) => CHAMPS_MEDIA.includes(cle) && valeur !== S.origEquipe.fiche[k][cle]));
    }
    for (const cle of new Set(JSON.stringify(corps).match(/nouvelle:[a-z0-9]+/g) || [])) {
      if (!S.images[cle]) {
        dialogue('Image à rajouter', [h('p', {}, 'Une image ajoutée lors d’une session précédente n’a pas pu être gardée dans le brouillon. Choisissez-la de nouveau.')], [['Compris', null]]);
        return;
      }
      corps.images[cle] = S.images[cle].split(',')[1];
    }
    const suivi = {etape: 'envoi', debut: Date.now(), page: S.onglet === 'actualites' ? 'actualites.html' : R().num ? 'equipe-' + R().num + '.html' : 'membres.html'};
    S.publication = suivi;
    // Pendant l’envoi, un nouveau brouillon serait écrasé par le rechargement du contenu.
    $('[data-eq-panneau]').inert = true;
    $('.eq-actions').inert = true;
    afficherSuivi(suivi);
    try {
      const r = await fetch(R().publier, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': R().jeton}, body: JSON.stringify(corps)});
      let j = {};
      try { j = await r.json(); } catch (e) { /* réponse non JSON */ }
      if (!r.ok || !j.ok) {
        const erreur = new Error(j.erreur || (r.status === 413 ? 'Envoi trop volumineux : ajoutez les images en plusieurs fois.' : 'La publication n’a pas abouti.'));
        erreur.conflit = !!j.conflit;
        throw erreur;
      }
      suivi.commit = j.commit;
      // Garder uniquement la référence du suivi dans cet onglet, jamais les images ni la demande POST.
      try {
        sessionStorage.setItem(cleSuivi(), JSON.stringify({commit: j.commit, debut: suivi.debut, actualites: suivi.page === 'actualites.html'}));
      } catch (e) { /* stockage indisponible */ }
      // Le brouillon est publié : il ne doit jamais revenir (fermeture de l'onglet, rechargement), sinon un nouveau
      // membre serait créé une seconde fois. L'éditeur repart tout de suite du nouveau contenu de main.
      S.bloque = true;
      try { localStorage.removeItem(cleBrouillon()); } catch (e) { /* stockage indisponible */ }
      avancer(suivi, 'attente');
      suivre(suivi);
      S.pages = {};
      await charger();
      S.bloque = false;
    }
    catch (e) {
      S.publication = null;
      dialogue(e.conflit ? 'Quelqu’un a modifié le site entre-temps' : 'Publication impossible', [h('p', {}, e.message)],
        e.conflit ? [['Recharger et réappliquer mon brouillon', () => { sauver(); S.pages = {}; charger(); }, 'plein']] : [['Fermer', null]]);
    }
    finally {
      $('[data-eq-panneau]').inert = false;
      $('.eq-actions').inert = false;
    }
  }

  const cleSuivi = () => 'umrs-publication-equipe-' + R().uid + '-' + R().num;
  function reprendreSuivi() {
    if (!S.commit || S.publication) return;
    let ref;
    try { ref = JSON.parse(sessionStorage.getItem(cleSuivi())); } catch (e) { return; }
    if (!ref || !/^[a-f0-9]{40}$/.test(ref.commit) || !Number.isFinite(ref.debut)) return;
    const page = ref.actualites ? 'actualites.html' : R().num ? 'equipe-' + R().num + '.html' : 'membres.html';
    S.publication = {commit: ref.commit, debut: ref.debut, etape: 'attente', page};
    compteur();
    suivre(S.publication);
  }

  // Durées indicatives des publications récentes. Seul le serveur valide les étapes.
  const DUREE_SITE = 60;
  const DUREE_TRANSFERT = 20;
  const termine = (s) => ['en-ligne', 'echec', 'long'].includes(s.etape);
  const duree = (secondes) => secondes < 60 ? secondes + ' s'
    : Math.floor(secondes / 60) + ' min' + (secondes % 60 ? ' ' + String(secondes % 60).padStart(2, '0') + ' s' : '');

  function actualiserTemps(s) {
    const temps = $('[data-eq-temps]');
    if (!temps || !temps.closest('dialog').open) { clearInterval(horloge); return; }
    const maintenant = Date.now();
    const ecoule = Math.floor((maintenant - s.debut) / 1000);
    const restant = s.transfert ? DUREE_TRANSFERT - Math.floor((maintenant - s.transfert) / 1000)
      : DUREE_SITE - ecoule;
    const estimation = s.indisponible ? 'Suivi indisponible · nouvel essai automatique'
      : restant <= 0 ? 'Délai habituel dépassé · suivi en cours'
      : 'Encore environ ' + duree(Math.ceil(restant / 5) * 5);
    const texte = $('.eq-estimation', temps);
    if (texte.textContent !== estimation) texte.textContent = estimation;
    $('time', temps).textContent = duree(ecoule);
  }

  function avancer(s, etape) {
    if (s !== S.publication || s.etape === etape) return;
    if (etape === 'long') s.derniereEtape = s.etape;
    s.etape = etape;
    if (etape === 'transfert') s.transfert = Date.now();
    if (termine(s)) { clearInterval(horloge); s.fin = Date.now(); }
    compteur();
    // Une fenêtre fermée reste fermée. Ne jamais remplacer un autre dialogue de l’éditeur.
    if ($('[data-eq-dialogue]').open && $('[data-eq-temps]')) afficherSuivi(s);
    else if (termine(s)) notifier({'en-ligne': 'Modifications publiées sur umrs1144.fr.', echec: 'La publication a échoué.', long: 'Mise en ligne à vérifier.'}[etape]);
  }

  async function suivre(s) {
    if (s !== S.publication) return;
    try {
      const r = await fetch(R().etat + '?commit=' + s.commit, {credentials: 'same-origin', cache: 'no-store'});
      const j = await r.json();
      if (s !== S.publication) return;
      s.indisponible = !r.ok || !['attente', 'construction', 'transfert', 'en-ligne', 'echec'].includes(j.etat);
      if (!s.indisponible) {
        s.phase = j.phase;
        avancer(s, j.etat);
      }
    }
    catch (e) { s.indisponible = true; }
    if (s !== S.publication) return;
    if (s.etape === 'en-ligne') {
      try { sessionStorage.removeItem(cleSuivi()); } catch (e) { /* stockage indisponible */ }
      S.pages = {};
      if (!nombreModifs()) ouvrirApercu(S.onglet === 'actualites' ? 'actualites' : S.ouvert || 'equipe');
    }
    else if (!termine(s)) {
      if (Date.now() - (s.reprise || s.debut) > 12 * 60 * 1000) avancer(s, 'long');
      else setTimeout(() => suivre(s), s.etape === 'transfert' ? 3000 : 6000);
    }
  }

  let horloge;
  function afficherSuivi(s) {
    clearInterval(horloge);
    const ordre = ['envoi', 'construction', 'transfert', 'en-ligne'];
    const textes = ['Enregistrement des modifications', s.etape === 'attente' ? 'En attente de démarrage' : 'Vérification et construction du site',
      'Mise en ligne sur umrs1144.fr', 'En ligne'];
    const i = s.etape === 'attente' ? 1 : ordre.indexOf(s.etape);
    const corps = [];
    let titre = 'Publication en cours';
    const boutons = [['Fermer', null]];
    if (!termine(s)) {
      corps.push(h('div.eq-temps', {'data-eq-temps': true},
        h('strong.eq-estimation'), h('span', {}, 'Temps écoulé · ', h('time', {role: 'timer'}))));
    }
    if (i >= 0) {
      corps.push(h('ol.eq-etapes', {}, textes.map((texte, j) => h('li', {
        class: j < i || s.etape === 'en-ligne' ? 'fait' : j === i ? 'en-cours' : '',
        'aria-current': j === i ? 'step' : null,
      }, texte))));
    }
    if (s.etape === 'en-ligne') {
      titre = 'Publication terminée';
      corps.push(h('p', {}, 'Mise en ligne en ' + duree(Math.round((s.fin - s.debut) / 1000)) + '.'));
      boutons.push(['Voir la page', () => window.open(R().site + s.page, '_blank', 'noopener'), 'plein']);
    }
    else if (s.etape === 'echec') {
      titre = s.phase === 'transfert' ? 'Échec du transfert vers OVHcloud' : 'Échec de la construction du site';
      corps.push(h('p', {}, 'Vos modifications sont enregistrées. Prévenez l’administration du site. Vous pouvez vérifier à nouveau sans renvoyer vos modifications.'));
    }
    else if (s.etape === 'long') {
      titre = 'Mise en ligne à vérifier';
      corps.push(h('p', {}, s.derniereEtape === 'transfert' && !s.indisponible
        ? 'Le site a été généré. La mise en ligne sur umrs1144.fr reste à confirmer. Inutile de soumettre vos modifications à nouveau.'
        : 'Vos modifications sont enregistrées. Après 12 minutes, le suivi automatique s’est arrêté sans confirmation de mise en ligne.'));
    }
    else {
      corps.push(h('p.eq-aide', {}, s.etape === 'envoi'
        ? 'Gardez cette page ouverte pendant l’enregistrement.'
        : 'Vous pouvez fermer cette fenêtre et retrouver le suivi dans la barre du haut.'));
    }
    if (s.etape === 'long' || s.etape === 'echec') {
      boutons.push(['Vérifier à nouveau', () => {
        if (s !== S.publication) return;
        s.reprise = Date.now();
        avancer(s, s.etape === 'long' ? s.derniereEtape : 'attente');
        afficherSuivi(s);
        suivre(s);
      }, 'plein']);
    }
    dialogue(titre, corps, boutons);
    if (!termine(s)) {
      actualiserTemps(s);
      horloge = setInterval(() => actualiserTemps(s), 1000);
    }
  }

  // ------------------------------------------------------------------------------------------------- Fenêtres
  function dialogue(titre, contenu, boutons) {
    const d = $('[data-eq-dialogue]');
    const corps = $('[data-eq-dialogue-corps]');
    corps.replaceChildren(h('h2', {id: 'eq-dialogue-titre'}, titre), ...contenu,
      h('footer', {}, boutons.map(([texte, action, genre]) => h('button.eq-bouton' + (genre ? '.eq-bouton--' + genre : ''), {type: 'button', onclick: () => { d.close(); if (action) action(); }}, texte))));
    if (!d.open) d.showModal();
    else $('footer button', corps)?.focus({preventScroll: true});
  }

  let avisMinuteur = null;
  function notifier(texte) {
    let avis = $('.eq-avis');
    if (!avis) { avis = h('div.eq-avis', {role: 'status'}); document.body.append(avis); }
    avis.textContent = texte;
    avis.classList.add('visible');
    clearTimeout(avisMinuteur);
    avisMinuteur = setTimeout(() => avis.classList.remove('visible'), 4000);
  }

  function activerOnglet() {
    document.querySelectorAll('[data-onglet]').forEach((b) => {
      const actif = b.dataset.onglet === S.onglet;
      b.classList.toggle('actif', actif);
      b.setAttribute('aria-selected', actif ? 'true' : 'false');
    });
  }

  const vueEtroite = window.matchMedia('(max-width: 1000px)');
  let retourApercu = null;

  function vueMobile(apercuOuvert, origine) {
    const bouton = $('[data-eq-vue]');
    $('[data-eq]').classList.toggle('eq--lecture', apercuOuvert);
    bouton.setAttribute('aria-expanded', String(apercuOuvert));
    bouton.textContent = apercuOuvert ? 'Revenir à l’édition' : 'Aperçu';
    if (apercuOuvert && origine) {
      retourApercu = origine;
      bouton.focus();
    }
    else if (!apercuOuvert && retourApercu) {
      if (retourApercu.isConnected) retourApercu.focus();
      retourApercu = null;
    }
  }

  function navigationMobile(racine) {
    const espace = racine.closest('.espace');
    const rail = espace?.querySelector('.rail');
    if (!rail) return;
    espace.classList.add('espace--editeur');
    rail.id = 'eq-navigation';
    const bouton = h('button.eq-menu', {type: 'button', 'aria-controls': rail.id, 'aria-expanded': 'false'}, 'Menu intranet');
    const ouvrir = (actif) => {
      bouton.setAttribute('aria-expanded', String(actif));
      rail.classList.toggle('rail--ouvert', actif);
    };
    bouton.addEventListener('click', () => ouvrir(bouton.getAttribute('aria-expanded') === 'false'));
    rail.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && rail.classList.contains('rail--ouvert')) {
        ouvrir(false);
        bouton.focus();
      }
    });
    rail.before(bouton);
  }

  // ------------------------------------------------------------------------------------------------- Démarrage
  function demarrer() {
    const racine = $('[data-eq]');
    if (!racine || racine.dataset.pret) return;
    racine.dataset.pret = '1';
    if (!R().num) {
      S.onglet = location.hash === '#hors-equipe' ? 'membres' : 'actualites';
      activerOnglet();
    }
    navigationMobile(racine);
    const bascule = $('[data-eq-vue]');
    bascule.addEventListener('click', () => vueMobile(bascule.getAttribute('aria-expanded') === 'false'));
    vueEtroite.addEventListener('change', () => vueMobile(false));
    document.querySelectorAll('[data-onglet]').forEach((b) => b.addEventListener('click', () => {
      retourApercu = null;
      vueMobile(false);
      S.onglet = b.dataset.onglet;
      const fiche = S.ouvert;
      S.ouvert = null;
      S.actuOuverte = null;
      activerOnglet();
      dessiner();
      const voulue = S.onglet === 'actualites' ? 'actualites' : 'equipe';
      if (fiche || S.apercu !== voulue) ouvrirApercu(voulue);
      else apercu(S.onglet === 'membres' ? '#membres' : null);
    }));
    document.querySelectorAll('[data-largeur]').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('[data-largeur]').forEach((x) => { x.classList.toggle('actif', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      $('[data-eq-zone]').classList.toggle('eq-mobile', b.dataset.largeur === 'mobile');
    }));
    $('[data-eq-publier]').addEventListener('click', demanderPublication);
    $('[data-eq-annuler]').addEventListener('click', () => dialogue('Tout annuler ?', [h('p', {}, 'Le brouillon sera effacé et l’éditeur reviendra à ce qui est en ligne.')],
      [['Garder mes modifications', null], ['Tout annuler', () => { localStorage.removeItem(cleBrouillon()); S.ouvert = null; S.actuOuverte = null; charger(); }, 'danger']]));
    window.addEventListener('beforeunload', () => sauver());
    charger().then(reprendreSuivi);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
