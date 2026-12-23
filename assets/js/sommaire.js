// Les onglets restent des ancres ordinaires. Sur petit écran, ils ouvrent un sommaire.
(() => {
  const main = document.querySelector('main');
  if (!main || !window.HTMLDialogElement?.prototype.showModal) return;
  const en = document.documentElement.lang === 'en';
  const label = en ? 'Contents' : 'Sommaire';
  const header = document.querySelector('.site-header');
  const chapters = main.querySelector('.chapters');
  const mobile = matchMedia('(max-width: 1000px)');
  let nav = chapters || main.querySelector('.section-tabs');

  function element(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text) node.textContent = text;
    return node;
  }

  // Les fiches n'ont pas toutes une biographie, une thèse et des publications.
  // Conserver l'ordre du document et réutiliser les identifiants des liens partagés.
  function buildTabs() {
    const hero = main.querySelector('.page-hero, .join-opening, .team-intro');
    if (!hero) return;
    let sections, mobileOnly = false;
    if (hero.matches('.member-hero')) {
      mobileOnly = true;
      sections = {'.member-hero': en ? 'Profile' : 'Profil', '.prose > h2': '',
        '.orcid-works': 'Publications', '.aside-static': en ? 'Affiliation' : 'Informations',
        '.aside-static h3:has(+ .aside-members)': 'Équipe'};
    } else if (hero.matches('.team-intro')) {
      sections = {'.team-intro': 'Overview', '#axes': 'Research themes', '#membres': 'Team members',
        '#publications-phares': 'Featured publications', '#actualites': 'Team news', '#financements': 'Funding',
        '#recrutement': 'Join the team', '.section-head h2': ''};
    } else if (hero.matches('.formation-hero')) {
      sections = {'#pharmacie': en ? 'Pharmacy' : 'Pharmacie', '#recherche-precoce': en ? 'Early research' : 'Initiation à la recherche',
        '#licences': en ? 'Bachelor’s degrees' : 'Licences', '#masters': en ? 'Master’s degrees' : 'Masters',
        '#ecoles-doctorales': en ? 'Doctoral schools' : 'Écoles doctorales', '#candidature': en ? 'Apply' : 'Candidature',
        '#faculte-titre': en ? 'Faculty of Pharmacy' : 'La faculté'};
    } else if (main.querySelector('#offres') && main.querySelector('#candidature')) {
      sections = {'#titre-vie': 'Pourquoi nous rejoindre ?', '#offres': en ? 'Job openings' : 'Offres d’emploi',
        '#stages': en ? 'Internships' : 'Stages', '#parcours': en ? 'Who to contact' : 'À qui écrire ?',
        '#international': en ? 'International applicants' : 'International',
        '#candidature': en ? 'Apply' : 'Candidature spontanée', '#titre-formation': 'Se former'};
    } else if (main.querySelector('.mbx-block')) {
      sections = {'#constellation': 'Constellation', '#mbx-evidence-title': 'Collaborations',
        '#explorateur': en ? 'Directory' : 'Annuaire', '#mbx-join-titre': 'Nous rejoindre'};
    } else if (main.querySelector('.thx-block')) {
      sections = {'#thx-def-titre': 'Soutenances', '#vues-des-theses': 'Frise et arbre doctoral',
        '#explorateur': 'Toutes les thèses', '#thx-join-titre': 'Préparer une thèse', '#listes-ancien-site': 'Archives'};
    } else if (main.querySelector('.guide-index')) {
      mobileOnly = true;
      sections = Object.fromEntries([...main.querySelectorAll('.guide-index a[href^="#"]')].map(a => [a.hash, a.textContent.trim()]));
    } else return;
    const selectors = Object.keys(sections);
    const list = element('ul');
    main.querySelectorAll(selectors.join(',')).forEach(target => {
      const title = sections[selectors.find(s => target.matches(s))] || target.textContent.trim();
      if (!target.id) {
        const slug = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const base = slug || 'rubrique';
        let id = base, n = 1;
        while (document.getElementById(id)) id = base + '-' + (++n);
        target.id = id;
      }
      const link = element('a', '', title);
      link.setAttribute('href', '#' + target.id);
      const item = element('li');
      item.append(link);
      list.append(item);
    });
    if (list.childElementCount < 2) return;
    const bar = element('nav', mobileOnly ? 'section-tabs toc-mobile' : 'section-tabs');
    bar.setAttribute('aria-label', label);
    const wrap = element('div', 'container');
    wrap.append(list);
    bar.append(wrap);
    hero.after(bar);
    return bar;
  }

  if (!nav) nav = buildTabs();
  if (!nav) return;
  const wrap = nav.querySelector('.container');
  const opener = element('button', 'toc-open');
  opener.type = 'button';
  opener.setAttribute('aria-haspopup', 'dialog');
  opener.setAttribute('aria-expanded', 'false');
  opener.setAttribute('aria-controls', 'page-contents');
  opener.innerHTML = '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/></svg>';
  const position = element('span', 'toc-position');
  opener.append(label, position);
  wrap.append(opener);

  const dialog = element('dialog', 'toc-sheet');
  dialog.id = 'page-contents';
  dialog.setAttribute('aria-labelledby', 'toc-heading');
  const head = element('div', 'toc-head');
  const title = element('h2', '', label);
  title.id = 'toc-heading';
  const close = element('button', '', '×');
  close.type = 'button';
  close.setAttribute('aria-label', en ? 'Close contents' : 'Fermer le sommaire');
  close.autofocus = true;
  const context = element('div');
  const team = main.querySelector('.team-hero .team-eyebrow, .team-intro .eyebrow');
  if (team) {
    const name = main.querySelector('.team-plate h1');
    const text = name ? team.textContent.split(' · ')[0] + ' · ' + name.textContent : team.textContent;
    context.append(element('p', 'eyebrow', text));
  }
  context.append(title);
  head.append(context, close);
  const items = element('ol');
  const links = [...wrap.querySelectorAll('a[href^="#"]')].map(link => {
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return null;
    if (!chapters) target.classList.add('toc-target');
    if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
    const anchor = element('a', '', link.textContent.trim());
    anchor.href = link.hash;
    const item = element('li');
    item.append(anchor);
    items.append(item);
    return {link, target, anchor, item};
  }).filter(Boolean);
  dialog.append(head, items);
  document.body.append(dialog);

  // L'unité pilote déjà ses propres chapitres avec le récit de microscopie.
  let current, pending = false;
  function update() {
    pending = false;
    const visible = links.filter(({item}) => !item.hidden);
    const limit = (header?.offsetHeight || 0) + nav.offsetHeight + 28;
    const active = (chapters ? visible.find(({link}) => link.hasAttribute('aria-current')) :
      visible.filter(({target}) => target.getBoundingClientRect().top <= limit).pop()) || visible[0];
    if (!active || current === active) return;
    current = active;
    position.textContent = active.anchor.textContent;
    links.forEach(({link, anchor}) => {
      if (anchor === active.anchor) {
        anchor.setAttribute('aria-current', 'location');
        if (!chapters) link.setAttribute('aria-current', 'true');
      } else {
        anchor.removeAttribute('aria-current');
        if (!chapters) link.removeAttribute('aria-current');
      }
    });
  }
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(update);
    }
  }
  function layout() {
    let count = 0;
    links.forEach(({link, target, item}) => {
      const hidden = !target.getClientRects().length || (target.id === 'mbx-evidence-title' && !mobile.matches);
      item.hidden = hidden;
      if (!chapters) link.parentNode.hidden = hidden;
      if (!hidden) count++;
    });
    nav.hidden = count < 2;
    const row = wrap.querySelector('ul') || wrap;
    nav.classList.remove('toc-folded');
    const fold = mobile.matches || row.scrollWidth > row.clientWidth + 1;
    nav.classList.toggle('toc-folded', fold);
    if (dialog.open && (!fold || !nav.offsetHeight)) dialog.close();
    schedule();
  }
  if (chapters) {
    new MutationObserver(schedule).observe(wrap, {attributes: true, attributeFilter: ['aria-current'], subtree: true});
  } else {
    addEventListener('scroll', schedule, {passive: true});
  }
  // Certaines rubriques (constellation, soutenances) dépendent des données chargées.
  const changes = new MutationObserver(layout);
  links.forEach(({target}) => {
    for (let parent = target; parent && parent !== main; parent = parent.parentElement) {
      changes.observe(parent, {attributes: true, attributeFilter: ['hidden']});
    }
  });
  layout();
  document.fonts.ready.then(layout);
  let width = innerWidth;
  addEventListener('resize', () => {
    // Le volet et le défilement restent stables quand la barre du navigateur s'efface.
    if (innerWidth !== width) { width = innerWidth; layout(); }
    else schedule();
  });
  addEventListener('load', schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(main);

  opener.addEventListener('click', () => {
    dialog.showModal();
    opener.setAttribute('aria-expanded', 'true');
    dialog.scrollTop = 0;
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener.setAttribute('aria-expanded', 'false'));
  dialog.addEventListener('click', event => {
    // Fermer avant le saut natif : historique, partage du lien et focus préservés.
    if (event.target.closest('a')) dialog.close();
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) dialog.close();
  });
  let startY;
  head.addEventListener('touchstart', event => { startY = event.touches[0].clientY; }, {passive: true});
  head.addEventListener('touchend', event => {
    if (event.changedTouches[0].clientY > startY + 60) dialog.close();
  });
})();
