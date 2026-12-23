/* Édition du site public. Le navigateur manipule des champs, jamais le code à publier. */
(() => {
  'use strict';
  const racine = document.querySelector('[data-unite]');
  if (!racine) return;
  const config = drupalSettings.umrsUnite;
  const trouver = selecteur => racine.querySelector(selecteur);
  const page = trouver('[data-page]');
  const edition = trouver('[data-edition]');
  const cadre = trouver('iframe');
  const etat = trouver('[data-etat]');
  const publier = trouver('[data-publier]');
  const annuler = trouver('[data-annuler]');
  const avis = trouver('[data-avis]');
  const suivi = trouver('[data-suivi]');
  const dialogue = trouver('dialog');
  const zone = trouver('.eq-panneau');
  let original, brouillon, envoi = false, conflit = false, numero = 0;
  let reperes = new Map();
  let controles = new Map();
  let temporaire = [];
  let dernier, dernierCommit;
  const espaces = new WeakMap();
  const cle = () => 'umrs-unite-' + config.uid + '-' + page.value;
  const cleSuivi = 'umrs-publication-unite-' + config.uid;

  function element(tag, classe, libelle) {
    const noeud = document.createElement(tag);
    if (classe) noeud.className = classe;
    if (libelle !== undefined) noeud.textContent = libelle;
    return noeud;
  }

  function bouton(libelle, action, classe = 'eq-bouton eq-bouton--petit') {
    const b = element('button', classe, libelle);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  function erreur(texte) {
    avis.hidden = !texte;
    avis.textContent = texte;
    if (texte) avis.scrollIntoView({block: 'nearest'});
  }

  function confirmer(titre, details, action, suite) {
    trouver('#unite-confirmation').textContent = titre;
    trouver('[data-resume]').replaceChildren(...details);
    trouver('[data-confirmer]').textContent = action;
    dialogue.returnValue = '';
    dialogue.onclose = () => { if (dialogue.returnValue === 'confirmer') suite(); };
    dialogue.showModal();
  }

  function message() {
    const rubriques = {};
    for (const [cle, lignes] of Object.entries(brouillon.rubriques)) {
      if (JSON.stringify(lignes) !== JSON.stringify(original.rubriques[cle].lignes)) rubriques[cle] = lignes;
    }
    return {...brouillon, rubriques};
  }

  function decrire(d) {
    return [
      ...Object.keys(d.champs).map(id => original.champs[id].groupe + ' · ' + original.champs[id].libelle),
      ...d.ajouts.map(ajout => 'Ajout · ' + (ajout.titre || ajout.alt || 'Sans titre')),
      ...d.retraits.map(id => 'Retrait · ' + reperes.get(id)?.textContent.trim().slice(0, 70)),
      ...Object.keys(d.rubriques).flatMap(id => {
        const r = original.rubriques[id];
        if (id === 'sujets') {
          const avant = r.lignes;
          const apres = d.rubriques[id];
          return [r.titre + ' · ' + apres.length,
            ...avant.filter(a => !apres.some(n => n.origine === a.origine)).map(a => 'Retrait · ' + a.titre),
            ...apres.flatMap((n, i) => {
              const ancien = avant[n.origine];
              if (n.origine === i && JSON.stringify(n) === JSON.stringify(ancien)) return [];
              const valeurs = Object.entries(r.champs).filter(([k]) => n[k] !== ancien?.[k])
                .map(([k, label]) => label + ' · ' + (r.options[k]?.[n[k]] || n[k] || '∅'));
              return [[i + 1, n.titre, ...valeurs].join(' · ')];
            })];
        }
        if (!['accueil', 'effectif', 'reseau', 'recherche', 'science'].includes(id)) return [r.titre];
        return Object.entries(d.rubriques[id][0]).filter(([k, v]) => v !== r.lignes[0][k])
          .map(([k, v]) => r.champs[k] + ' · ' + (r.options[k]?.[v] || v));
      }),
    ];
  }

  function actualiser() {
    const d = message();
    const modifie = !!decrire(d).length;
    edition.inert = conflit;
    publier.disabled = envoi || conflit || !config.publication || !modifie;
    annuler.hidden = !modifie && !conflit;
    etat.classList.toggle('eq-etat--modifie', modifie || conflit);
    etat.textContent = conflit ? 'Version à vérifier' : modifie ? 'Brouillon dans cet onglet' : 'À jour';
    if (conflit) return;
    try {
      if (modifie) sessionStorage.setItem(cle(), JSON.stringify(d));
      else sessionStorage.removeItem(cle());
    }
    catch {
      etat.textContent = 'Brouillon en mémoire uniquement';
    }
  }

  function vue(apercu) {
    racine.classList.toggle('eq--lecture', apercu);
    trouver('[data-vue]').setAttribute('aria-expanded', String(apercu));
    trouver('[data-vue]').textContent = apercu ? 'Modifier' : 'Aperçu';
  }

  function montrer(noeud) {
    if (!noeud) return;
    const cible = noeud.nodeType === Node.ELEMENT_NODE ? noeud : noeud.parentElement;
    if (!cible) return;
    for (let parent = cible; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
    dernier?.removeAttribute('data-selection');
    cible.setAttribute('data-selection', '');
    dernier = cible;
    cible.scrollIntoView({block: 'center', inline: 'nearest'});
  }

  function ouvrir(champ) {
    if (!champ) return;
    if (champ.ouvrir) return champ.ouvrir();
    vue(false);
    const filtre = trouver('.eq-recherche');
    if (filtre?.value) {
      filtre.value = '';
      filtre.dispatchEvent(new Event('input'));
    }
    for (let parent = champ; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
    champ.focus({preventScroll: true});
    champ.scrollIntoView({block: 'center'});
  }

  // Les marqueurs sont créés par PagePublique et absents de la publication.
  function preparerApercu() {
    const doc = cadre.contentDocument;
    reperes = new Map();
    const textes = new WeakMap();
    const lecteur = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
    while (lecteur.nextNode()) {
      const repere = lecteur.currentNode;
      if (!repere.data.startsWith('unite:')) continue;
      for (const id of repere.data.slice(6).split(',')) {
        let cible = original.ajouts[id] ? repere : repere.nextSibling;
        if (!cible && id.startsWith('texte') && repere.parentElement?.matches('figcaption')) {
          cible = doc.createTextNode('');
          repere.after(cible);
        }
        if (cible) {
          reperes.set(id, cible);
          if (id.startsWith('texte')) textes.set(cible, id);
        }
      }
    }
    doc.addEventListener('click', evenement => {
      evenement.preventDefault();
      if (conflit || envoi) return;
      const menu = evenement.target.closest('.co-choice');
      if (menu) {
        const lien = evenement.target.closest('a');
        if (lien) {
          const article = doc.getElementById(lien.hash.slice(1));
          if (article?.matches('.co-story')) {
            doc.querySelector('.co-preview')?.classList.remove('co-preview');
            article.classList.add('co-preview');
            montrer(article);
          }
        }
        else menu.open = !menu.open;
        return;
      }
      // Un paragraphe peut contenir plusieurs fragments séparés par un lien.
      const {clientX: x, clientY: y} = evenement;
      const texte = doc.caretPositionFromPoint?.(x, y)?.offsetNode ?? doc.caretRangeFromPoint?.(x, y)?.startContainer;
      const cible = evenement.target.closest('[data-champ]');
      if (cible) ouvrir(controles.get(textes.get(texte) || cible.dataset.champ));
    }, true);
    doc.querySelectorAll('input, textarea, select, button').forEach(n => { n.disabled = true; });
    for (const [id, valeur] of Object.entries(brouillon.champs)) modifierApercu(id, valeur);
    for (const id of brouillon.retraits) masquer(id, true);
    dessiner();
    apercuAjouts();
    for (const cle of Object.keys(brouillon.rubriques)) apercuRubrique(cle);
    if (page.value.startsWith('partials/footer')) doc.querySelector('footer')?.scrollIntoView();
    actualiser();
  }

  function modifierApercu(id, valeur) {
    const noeud = reperes.get(id);
    if (!noeud) return;
    const type = original.champs[id].type;
    if (type === 'texte') {
      if (!espaces.has(noeud)) espaces.set(noeud, [noeud.textContent.match(/^\s*/)[0], noeud.textContent.match(/\s*$/)[0]]);
      const [debut, fin] = espaces.get(noeud);
      noeud.textContent = debut + valeur.trim() + fin;
    }
    if (type === 'alt') noeud.alt = valeur;
    if (type === 'image') {
      noeud.closest('picture')?.querySelectorAll('source').forEach(source => source.remove());
      for (const attribut of ['srcset', 'sizes', 'width', 'height']) noeud.removeAttribute(attribut);
      noeud.src = valeur;
    }
  }

  function masquer(id, retirer) {
    const cible = reperes.get(id);
    if (!cible) return;
    cible.toggleAttribute('data-retire', retirer);
    if (cible.matches('section[id]')) {
      for (const lien of cadre.contentDocument.querySelectorAll('main li > a')) {
        if (lien.getAttribute('href') === '#' + cible.id) lien.closest('li')?.toggleAttribute('data-retire', retirer);
      }
    }
  }

  function figure(item) {
    const bloc = element('figure', 'text-figure');
    if (item.image) {
      const image = elementImage(item.image);
      image.alt = item.alt || '';
      bloc.append(image);
    }
    bloc.append(element('figcaption', '', item.legende || ''));
    return bloc;
  }

  function apercuAjouts() {
    temporaire.forEach(noeud => noeud.remove());
    temporaire = [];
    for (const ajout of brouillon.ajouts) {
      const repere = reperes.get(ajout.position);
      if (!repere) continue;
      const type = original.ajouts[ajout.position].type;
      const bloc = type === 'illustration' ? figure(ajout) : element(type === 'section' ? 'section' : type === 'logo' ? 'a' : 'li');
      const contenu = element(type === 'section' ? 'div' : 'a');
      if (type === 'section') {
        bloc.className = 'block';
        contenu.className = 'container';
        contenu.append(element('h2', '', ajout.titre));
        if (ajout.image) contenu.append(elementImage(ajout.image));
        const paragraphes = UmrsIllustrations.paragraphes(ajout.texte || '');
        const illustrer = i => {
          for (const item of ajout.illustrations || []) {
            if (Math.min(item.apres, paragraphes.length) === i) contenu.append(figure(item));
          }
        };
        illustrer(0);
        paragraphes.forEach((paragraphe, i) => {
          const texte = element('p', '', paragraphe);
          texte.style.whiteSpace = 'pre-line';
          contenu.append(texte);
          illustrer(i + 1);
        });
        if (ajout.url) contenu.append(element('a', '', ajout.libelle || ajout.titre));
        bloc.append(contenu);
      }
      else if (type === 'logo' || type === 'partenaire') {
        const lien = type === 'logo' ? bloc : contenu;
        if (type === 'partenaire') bloc.append(lien);
        if (ajout.image) {
          const image = elementImage(ajout.image);
          image.style.maxHeight = '48px';
          image.style.maxWidth = '160px';
          image.alt = ajout.titre || '';
          lien.append(image);
        }
        else lien.textContent = ajout.titre || 'Logo';
      }
      else if (type !== 'illustration') {
        if (type === 'ecole') contenu.append(element('span', 'ed-num', ajout.numero));
        contenu.append(ajout.titre || '');
        if (type === 'ecole') contenu.append(element('small', 'link-note', ajout.texte));
        bloc.append(contenu);
      }
      bloc.dataset.champ = 'ajout' + temporaire.length;
      repere.before(bloc);
      temporaire.push(bloc);
    }
  }

  function elementImage(src) {
    const image = element('img');
    image.src = src;
    image.alt = '';
    return image;
  }

  // Les fragments du générateur ne contiennent que des fiches publiées.
  // Les valeurs du formulaire sont toujours affectées comme texte ou adresse locale.
  const reglageCiel = nom => /^(ciel|mouvement|[a-z]+_ciel|etoile[1-5]|sujet[1-5])$/.test(nom);

  function apercuCiel(doc, ligne) {
    const zone = doc.querySelector('[data-home="ciel"]');
    if (!zone) return;
    const ciel = doc.createElement('div'), barre = doc.createElement('div');
    ciel.className = 'ciel-voyage ciel-fixe';
    zone.closest('.hero').classList.add('depart-voyage');
    const ordre = edition.querySelector('[data-ordre-ciel]');
    ordre.replaceChildren();
    barre.className = 'sky-links';
    barre.setAttribute('role', 'toolbar');
    barre.setAttribute('aria-label', ligne.titre_ciel);
    doc.querySelectorAll('[data-question-topic]').forEach(rep => { rep.textContent = ''; });
    for (let i = 1; i <= 5 && ligne.ciel === 'oui'; i++) {
      const n = ligne['etoile' + i];
      if (!/^[1-5]$/.test(n)) continue;
      const lien = doc.createElement('a'), texte = doc.createElement('span');
      lien.className = 'star-' + i;
      lien.href = '#question-' + n;
      lien.dataset.champ = 'etoile' + i;
      texte.textContent = n + ' · ' + ligne['sujet' + n];
      const rep = doc.querySelector('[data-question-topic="' + n + '"]');
      if (rep) rep.textContent = ' · ' + ligne['sujet' + n];
      lien.append(texte);
      barre.append(lien);
      const item = element('li');
      item.value = i;
      item.append(element('span', '', texte.textContent));
      ordre.append(item);
    }
    ordre.hidden = !barre.childElementCount;
    if (barre.childElementCount) {
      ciel.classList.add('sky-map');
      ciel.append(barre);
    }
    const bouton = doc.createElement('button');
    bouton.className = 'sky-motion';
    bouton.dataset.paused = String(ligne.mouvement === 'off');
    bouton.title = ligne.mouvement === 'off' ? ligne.reprise_ciel : ligne.pause_ciel;
    bouton.setAttribute('aria-label', bouton.title);
    bouton.dataset.champ = 'mouvement';
    zone.replaceChildren(ciel, bouton);
  }

  function apercuChiffres(doc, ligne) {
    const bloc = doc.querySelector('.unit-figures');
    if (!bloc) return;
    const items = Array.from(bloc.querySelectorAll('[data-indicator]'));
    if (!items.length) return;
    const ordre = [1, 2, 3, 4].map(i => ligne['chiffre' + i]);
    const rang = el => ordre.includes(el.dataset.indicator) ? ordre.indexOf(el.dataset.indicator) : 4;
    for (const item of items.sort((a, b) => rang(a) - rang(b))) {
      item.hidden = rang(item) === 4;
      item.querySelector('span').textContent = ligne['chiffres_' + item.dataset.indicator];
      item.parentNode.append(item);
    }
    bloc.hidden = items.every(item => item.hidden);
    const emphase = doc.createElement('em');
    const titre = ligne.chiffres_titre || '';
    const fin = titre.lastIndexOf(' ') + 1;
    emphase.textContent = titre.slice(fin);
    bloc.querySelector('h2').replaceChildren(titre.slice(0, fin), emphase);
    const note = bloc.querySelector('.figure-note');
    note.textContent = ligne.chiffres_note;
    note.hidden = ligne.chiffres_precision !== 'oui';
  }

  function apercuEffectif(doc, ligne) {
    const bloc = doc.querySelector('.staff-scope');
    if (!bloc) return;
    const nav = bloc.querySelector('nav');
    nav.hidden = ligne.liens !== 'oui';
    nav.setAttribute('aria-label', ligne.titre);
    const details = bloc.querySelector('details');
    details.hidden = ligne.explication !== 'oui';
    const autres = ['these-soutenue', 'doctorat-annonce'];
    const ordre = ligne.ordre === 'actuel' ? ['actuel', ...autres] : [...autres, 'actuel'];
    for (const key of [...ordre, 'doctorant']) {
      const lien = nav.querySelector('[data-group="' + key + '"]');
      if (lien) nav.append(lien);
    }
    for (const el of doc.querySelectorAll('[data-scope]')) {
      if (Object.hasOwn(ligne, el.dataset.scope)) el.textContent = ligne[el.dataset.scope];
    }
    doc.querySelectorAll('.member-tools [data-filtre]').forEach(el => {
      if (Object.hasOwn(ligne, el.dataset.filtre)) el.textContent = ligne[el.dataset.filtre];
    });
  }

  function apercuAccueil(doc, ligne) {
    apercuCiel(doc, ligne);
    apercuChiffres(doc, ligne);
    const {choix, grille, collaboration} = original.selection;
    const places = ['principal', 'carte1', 'carte2', 'carte3'].map(nom => ligne[nom]);
    const libres = Object.keys(choix).filter(id => !places.includes(id));
    const [une, ...suite] = places.map(id => id === 'off' ? null : choix[id] || choix[libres.shift()]);
    const afficher = ligne.collaborations !== 'off';
    function inserer(cle, html) {
      const emplacement = doc.querySelector('[data-home="' + cle + '"]');
      if (!emplacement) return null;
      const modele = doc.createElement('template');
      modele.innerHTML = html;
      emplacement.replaceChildren(modele.content);
      emplacement.dataset.champ = 'accueil0';
      return emplacement;
    }
    const alternative = places[0] !== 'off' && !Object.keys(choix).length ? original.selection.alternative : '';
    const principal = inserer('principal', une?.principal || alternative || '');
    const reseau = inserer('collaboration', afficher ? collaboration : '');
    if (afficher && reseau) reseau.querySelector('[data-authors]').innerHTML = une?.auteurs || '';
    const lien = principal?.querySelector('a.read-on');
    if (!afficher) lien?.remove();
    else if (lien && ligne.cible_reseau === 'article' && /^(membres|people)\.html#co-pub-(pmid-[1-9][0-9]{0,8}|[a-f0-9]{20})$/.test(une?.reseau)) {
      lien.setAttribute('href', une.reseau);
    }
    else if (lien && !une?.auteurs) lien.dataset.link = 'destination';
    const cartes = suite.map(item => item?.carte || '').join('');
    inserer('selection', cartes ? grille.replace('{cards}', () => cartes) : '');
    doc.querySelectorAll('[data-home] [data-label]').forEach(n => {
      if (Object.hasOwn(ligne, n.dataset.label)) n.textContent = ligne[n.dataset.label];
    });
    doc.querySelectorAll('[data-home] [data-link]').forEach(n => {
      const url = ligne[n.dataset.link];
      if (/^[a-z0-9-]+\.html(?:[?#][a-zA-Z0-9=&%#_-]+)?$/.test(url)) n.setAttribute('href', url);
      else n.removeAttribute('href');
    });
    const fleche = lien?.querySelector('[aria-hidden]');
    if (fleche && lien.getAttribute('href') !== '#collaborations') fleche.textContent = '→';
  }

  function apercuReseau(doc, ligne) {
    const lecteur = doc.querySelector('.co-reader');
    if (!lecteur) return;
    lecteur.dataset.champ = 'reseau0';
    lecteur.dataset.mode = ligne.selection;
    lecteur.dataset.chart = ligne.interaction;
    const choix = lecteur.querySelector('.co-choice');
    if (choix) {
      choix.hidden = ligne.choix === 'off';
      const liste = choix.querySelector('ol');
      if (lecteur.dataset.order !== ligne.ordre) liste.append(...Array.from(liste.children).reverse());
      lecteur.dataset.order = ligne.ordre;
    }
    if (!lecteur.querySelector('.co-preview')) lecteur.querySelector('.co-story')?.classList.add('co-preview');
    lecteur.querySelectorAll('[data-contact]').forEach(place => {
      let lien = place.querySelector('.co-mail');
      if (!lien) {
        const mail = doc.getElementById('m-' + place.dataset.contact)?.querySelector('a[href^="mailto:"]');
        if (!mail) return;
        lien = doc.createElement('a');
        lien.className = 'co-mail';
        lien.href = mail.href;
        place.append(lien);
      }
      lien.hidden = ligne.contacts === 'off';
      lien.textContent = ligne.contact;
      lien.setAttribute('aria-label', ligne.contact + ' · ' + place.parentNode.querySelector('a').textContent);
    });
    let extrait = lecteur.querySelector('.co-list');
    if (!extrait) {
      extrait = doc.createElement('section');
      extrait.className = 'co-list';
      for (const [balise, cle] of [['h2', 'liste'], ['p', 'introduction'], ['h3', 'theses']]) {
        const noeud = doc.createElement(balise);
        noeud.dataset.network = cle;
        extrait.append(noeud);
      }
      lecteur.append(extrait);
    }
    lecteur.querySelectorAll('[data-network]').forEach(n => {
      if (Object.hasOwn(ligne, n.dataset.network)) n.textContent = ligne[n.dataset.network];
    });
  }

  function apercuRecherche(doc) {
    const {sujets, recherche} = brouillon.rubriques;
    const regles = recherche[0];
    const en = page.value === 'search.html';
    const texte = (cle, ligne = regles) => ligne[cle + (en ? '_en' : '')];
    const menu = doc.querySelector('.search-paths');
    if (!menu) return;
    // Dans le cadre sans scripts, ne pas intercaler l’index de secours sous le formulaire.
    const index = doc.getElementById('site-index');
    if (index) index.hidden = true;
    menu.dataset.champ = 'recherche0';
    menu.open = true;
    const titre = element('summary');
    titre.append(element('h2', '', texte('titre')));
    titre.firstChild.id = 'topics-title';
    menu.replaceChildren(titre);
    for (const [type, fr, anglais] of [['theme', 'Thèmes', 'Topics'], ['pathologie', 'Pathologies', 'Conditions'], ['methode', 'Méthodes', 'Methods']]) {
      const liste = element('ul');
      sujets.forEach((sujet, i) => {
        if (sujet.nature !== type || sujet.affichage !== 'oui') return;
        const li = element('li');
        li.dataset.champ = 'sujets' + i;
        const sujetLien = element('a', 'topic-link', texte('titre', sujet));
        sujetLien.href = '?q=' + encodeURIComponent(sujetLien.textContent);
        const equipe = element('a', '', (en ? 'Team ' : 'Équipe ') + sujet.equipe);
        equipe.href = (en ? 'team-' : 'equipe-') + sujet.equipe + '.html';
        li.append(sujetLien, equipe);
        liste.append(li);
      });
      if (liste.children.length) menu.append(element('h3', '', en ? anglais : fr), liste);
    }
    menu.hidden = menu.children.length === 1 || regles.affichage !== 'oui';
    const form = doc.querySelector('.search-form');
    form.removeAttribute('data-static-search');
    const filtre = doc.getElementById('search-scope');
    const actif = regles.filtres === 'oui';
    for (const [id, fr, anglais] of [['equipes', 'Équipes', 'Teams'], ['projets', 'Axes et projets', 'Research themes and projects'],
      ['resultats', 'Résultats', 'Research stories'], ['publications', 'Publications', 'Publications'],
      ['ressources', 'Ressources', 'Resources'], ['actualites', 'Actualités', 'News']]) {
      const option = Array.from(filtre.options).find(o => o.value === id);
      if (actif && !option) filtre.add(new Option(en ? anglais : fr, id));
      if (!actif) option?.remove();
    }
    let equipes = doc.getElementById('search-team');
    if (!equipes) {
      equipes = element('select');
      equipes.id = 'search-team';
      equipes.disabled = true;
      equipes.add(new Option('', ''));
      for (let i = 1; i <= 5; i++) equipes.add(new Option((en ? 'Team ' : 'Équipe ') + i, String(i)));
      filtre.after(equipes);
    }
    equipes.hidden = !actif;
    equipes.options[0].textContent = texte('equipe');
    equipes.setAttribute('aria-label', texte('equipe'));
    form.querySelector('.search-clear').textContent = texte('effacer');
    const note = doc.getElementById('search-count');
    note.textContent = [regles.taille + (en ? ' results per page' : ' résultats par page'),
      regles.articles === 'oui' ? 'Publications' : '', texte('vide')].filter(Boolean).join(' · ');
    let annexe = doc.querySelector('.index-preview');
    if (!annexe) {
      annexe = element('div', 'index-preview');
      annexe.dataset.champ = 'recherche0';
      note.after(annexe);
    }
    annexe.hidden = regles.articles !== 'oui';
    annexe.replaceChildren(element('h2', '', texte('titre_index')),
      element('p', '', regles.ordre_index === 'za' ? 'Z → A' : 'A → Z'));
  }

  function apercuRubrique(cle) {
    const doc = cadre.contentDocument;
    const lignes = brouillon.rubriques[cle];
    if (cle === 'science') {
      const en = page.value === 'publications-en.html';
      const regles = lignes[0];
      const liste = ScienceOuverte.selection(original.ressources, original.notices, regles);
      const html = ScienceOuverte.page(liste, regles, en);
      let annexe = doc.querySelector('.science-preview');
      if (!annexe) {
        annexe = element('div', 'science-preview');
        annexe.dataset.champ = 'science0';
        doc.querySelector('main').append(annexe);
      }
      const liens = doc.querySelector('.pub-views');
      if (liens) {
        liens.querySelector('a[href*="science"]')?.remove();
        if (html) {
          const lien = element('a', '', (en ? regles.titre_en : regles.titre) + ' →');
          lien.href = ScienceOuverte.pages[Number(en)];
          lien.dataset.champ = 'science0';
          liens.querySelector('fieldset')?.after(lien);
        }
      }
      if (html) annexe.innerHTML = html;
      else annexe.replaceChildren(element('p', 'container', original.notices ?
        'Aucune ressource visible. Vérifiez la visibilité et les références.' : 'Catalogue indisponible.'));
      return;
    }
    if (cle === 'recherche' || cle === 'sujets') return apercuRecherche(doc);
    if (cle === 'effectif') return apercuEffectif(doc, lignes[0]);
    if (cle === 'reseau') return apercuReseau(doc, lignes[0]);
    if (cle === 'accueil') return apercuAccueil(doc, lignes[0]);
    if (cle === 'questions') {
      doc.querySelectorAll('.question-row h3 a').forEach((lien, i) => {
        lien.textContent = lignes[0]['q' + (i + 1)];
        lien.setAttribute('aria-label', (lien.getAttribute('aria-label') || '').split(' — ')[0] + ' — ' + lien.textContent);
        lien.dataset.champ = 'q' + (i + 1);
      });
      return;
    }
    if (cle === 'missions' || cle === 'direction') {
      const liste = doc.querySelectorAll('.profile-list')[cle === 'missions' ? 1 : 0];
      if (!liste) return;
      liste.replaceChildren();
      lignes.forEach((ligne, i) => {
        const personne = original.membres[ligne.membre];
        const lien = element('a', 'profile-link');
        const portrait = element('span', 'portrait-frame');
        if (personne?.photo) portrait.append(elementImage(config.site + personne.photo.replace(/^\/+/, '') + '.portrait-mini.webp'));
        if (personne?.photo) lien.append(portrait);
        const info = element('span', 'profile-copy');
        info.append(element('span', 'profile-name', ligne.nom || 'Nouvelle personne'),
          element('span', 'profile-detail', ligne.role === 'Gestion' && ligne.qualification === 'Gestionnaire' ? ligne.qualification : [ligne.role, ligne.qualification].filter(Boolean).join(' · ')));
        lien.append(info);
        lien.dataset.champ = cle + i;
        liste.append(lien);
      });
      return;
    }
    const conteneurs = {
      appels: '[data-appels-vide]', codirection: '.team-title .leads, .team-plate .leads', publications_phares: '.featured-band',
      introduction: '.intranet-intro', liens: '.intranet-grid', depot: '.intranet-main',
    };
    const cible = doc.querySelector(conteneurs[cle]);
    if (!cible) return;
    let extrait = doc.getElementById('brouillon-' + cle);
    if (!extrait) {
      extrait = element('div', 'container');
      extrait.id = 'brouillon-' + cle;
      cible.after(extrait);
    }
    const modifie = JSON.stringify(lignes) !== JSON.stringify(original.rubriques[cle].lignes);
    extrait.replaceChildren();
    if (cle === 'appels') doc.querySelectorAll('[data-appel]').forEach(n => n.toggleAttribute('data-retire', modifie));
    else if (cle === 'liens') cible.querySelectorAll('li:not(.intranet-main)').forEach(n => n.toggleAttribute('data-retire', modifie));
    else cible.toggleAttribute('data-retire', modifie);
    if (!modifie) return;
    lignes.forEach((ligne, i) => {
      const item = element('article');
      item.dataset.champ = cle + i;
      item.append(element('strong', '', ligne.titre || ligne.nom || ''), element('p', '',
        [ligne.presentation, ligne.texte, ligne.financeur, ligne.resume, ligne.description, ligne.auteurs, ligne.echeance].filter(Boolean).join(' · ')));
      extrait.append(item);
    });
  }

  async function preparerImage(fichier) {
    if (!/^image\/(?:jpeg|png|webp)$/.test(fichier.type) || fichier.size > 25 * 1024 * 1024) {
      throw new Error('Choisissez une image PNG, WebP ou JPEG de moins de 25 Mo.');
    }
    const bitmap = await createImageBitmap(fichier).catch(() => { throw new Error('Cette image est illisible.'); });
    const ratio = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const toile = element('canvas');
    toile.width = Math.max(1, Math.round(bitmap.width * ratio));
    toile.height = Math.max(1, Math.round(bitmap.height * ratio));
    toile.getContext('2d').drawImage(bitmap, 0, 0, toile.width, toile.height);
    bitmap.close();
    const source = toile.toDataURL(fichier.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .9);
    if (source.length > 4 * 1024 * 1024 * 4 / 3) throw new Error('Image trop lourde après redimensionnement (4 Mo maximum).');
    return source;
  }

  function champ(label, valeur, type, changer, choix = {}) {
    const boite = element('div', 'eq-champ');
    const titre = element('label', '', label);
    const long = type === 'long' || (type === 'texte' && valeur.length > 72);
    const saisie = element(type === 'select' ? 'select' : long ? 'textarea' : 'input');
    saisie.id = 'unite-champ-' + ++numero;
    titre.htmlFor = saisie.id;
    boite.append(titre, saisie);
    if (type === 'image') {
      const image = element('img');
      image.alt = '';
      image.hidden = !valeur;
      if (valeur) image.src = valeur.startsWith('data:') ? valeur : config.site + valeur;
      boite.prepend(image);
      saisie.type = 'file';
      saisie.accept = 'image/jpeg,image/png,image/webp';
      saisie.onchange = async () => {
        const fichier = saisie.files[0];
        if (!fichier) return;
        try {
          const source = await preparerImage(fichier);
          if (!saisie.isConnected || envoi) return;
          image.src = source;
          image.hidden = false;
          changer(source);
        }
        catch (e) { erreur(e.message); }
        finally { saisie.value = ''; }
      };
    }
    else {
      if (type === 'select') {
        for (const [id, nom] of Object.entries(choix)) saisie.add(new Option(nom, id));
      }
      if (type === 'echeance') saisie.type = 'datetime-local';
      if (saisie.tagName === 'TEXTAREA') saisie.rows = Math.max(3, Math.min(10, Math.ceil(valeur.length / 52)));
      saisie.value = type === 'echeance' ? valeur.slice(0, 16) : valeur;
      saisie.addEventListener('input', () => changer(saisie.value));
    }
    return {boite, saisie};
  }

  function carte(titre, ouverte = false) {
    const details = element('details', 'eq-carte eq-plie');
    details.open = ouverte;
    details.append(element('summary', '', titre));
    return details;
  }

  function rubrique(cle, modele) {
    const liste = brouillon.rubriques[cle];
    const section = carte(modele.titre + (modele.bouton ? ' · ' + liste.length : ''));
    if (modele.aide) section.append(element('p', 'eq-aide', modele.aide));
    const choix = {'': 'Choisir dans l’annuaire public'};
    for (const [id, membre] of Object.entries(original.membres || {})) choix[id] = membre.nom;
    function redessiner(index) {
      const nouvelle = rubrique(cle, modele);
      nouvelle.open = true;
      section.replaceWith(nouvelle);
      apercuRubrique(cle);
      actualiser();
      if (index >= 0) ouvrir(controles.get(cle + index));
    }
    if (modele.bouton) section.append(bouton('+ ' + modele.bouton, () => {
      liste.push(cle === 'sujets' ? {titre: '', titre_en: '', synonymes: '', synonymes_en: '',
        nature: 'theme', equipe: '', affichage: 'oui'} : {});
      redessiner(liste.length - 1);
    }, 'eq-bouton eq-bouton--ajout'));
    liste.forEach((ligne, i) => {
      const bloc = carte(ligne.nom || ligne.titre || 'Nouvel élément', ligne.origine === undefined);
      bloc.classList.add('eq-entree');
      const contenu = modele.bouton ? bloc : section;
      const champs = {};
      let ciel, chiffres;
      if (cle === 'accueil') {
        chiffres = carte('Chiffres clés');
        chiffres.append(element('p', 'eq-aide', 'Chaque chiffre ouvre ses données. Les dates, les valeurs et les destinations sont calculées. Masquer un indicateur conserve sa source.'));
        ciel = carte('Étoiles et mouvement');
        const ordre = element('ol');
        ordre.dataset.ordreCiel = '';
        ordre.setAttribute('aria-label', 'Ordre des étoiles');
        ciel.append(element('p', 'eq-aide', 'Le sujet de chaque étoile apparaît aussi au-dessus de la question, même sur téléphone. Masquer une étoile retire son sujet des deux emplacements. Choisissez le visuel et le résultat dans Mon équipe.'), ordre);
        contenu.append(ciel, chiffres);
      }
      for (const [nom, libelle] of Object.entries(modele.champs)) {
        const type = modele.options?.[nom] || nom === 'membre' ? 'select' : ['description', 'resume', 'presentation', 'texte'].includes(nom) ? 'long' : nom;
        const {boite, saisie} = champ(libelle, String(ligne[nom] ?? ''), type, valeur => {
          ligne[nom] = valeur;
          if (nom === 'membre' && original.membres[valeur]) {
            const personne = original.membres[valeur];
            champs.nom.value = ligne.nom = personne.nom;
            champs.qualification.value = ligne.qualification = personne.grade;
          }
          if (modele.bouton) bloc.firstChild.textContent = ligne.nom || ligne.titre || 'Nouvel élément';
          apercuRubrique(cle);
          actualiser();
          if (['accueil', 'effectif', 'reseau', 'recherche', 'sujets', 'science'].includes(cle)) saisie.onfocus();
          else montrer(cadre.contentDocument.querySelector('[data-champ="' + cle + i + '"]'));
        }, modele.options?.[nom] || choix);
        if (cle === 'accueil') {
          if (reglageCiel(nom)) controles.set(nom, saisie);
          if (nom.startsWith('sujet')) saisie.maxLength = 14;
          if (nom.startsWith('chiffres_') && type !== 'select') saisie.maxLength = nom === 'chiffres_note' ? 240 : 96;
          saisie.onfocus = () => {
            if (nom.startsWith('chiffre')) return montrer(cadre.contentDocument.querySelector('.unit-figures'));
            if (nom.startsWith('sujet')) return montrer(cadre.contentDocument.getElementById('question-' + nom.slice(-1)));
            if (reglageCiel(nom)) return montrer(cadre.contentDocument.querySelector('.hero'));
            const cible = ['collaborations', 'titre', 'auteurs', 'destination', 'explorer'].includes(nom) ? 'collaboration'
              : ['carte1', 'carte2', 'carte3', 'selection', 'archives', 'catalogue'].includes(nom) ? 'selection' : 'principal';
            montrer(cadre.contentDocument.querySelector('[data-home="' + cible + '"]'));
          };
        }
        if (cle === 'effectif') {
          if (type !== 'select') saisie.maxLength = nom === 'intro' ? 220 : 96;
          saisie.onfocus = () => {
            const bloc = cadre.contentDocument.querySelector('.staff-scope');
            if (bloc && ['intro', 'titre'].includes(nom)) bloc.querySelector('details').open = true;
            montrer(bloc);
          };
        }
        if (cle === 'science') {
          if (type !== 'select') saisie.maxLength = nom.startsWith('intro') ? 220 : 96;
          saisie.onfocus = () => {
            const annexe = cadre.contentDocument.querySelector('.science-preview');
            montrer(annexe?.querySelector(/^(titre|intro|affichage)/.test(nom) ? '.page-hero' : '.open-entry') || annexe);
          };
        }
        if (cle === 'recherche' || cle === 'sujets') {
          if (type !== 'select') saisie.maxLength = /^(synonymes|vide)/.test(nom) ? 220 : 96;
          saisie.onfocus = () => {
            const cible = cle === 'sujets' ? '[data-champ="sujets' + i + '"]'
              : nom.includes('_index') ? '.index-preview'
                : /^(taille|articles|vide)/.test(nom) ? '#search-count' : /^(titre|affichage)/.test(nom) ? '.search-paths' : '.search-form';
            montrer(cadre.contentDocument.querySelector(cible));
          };
        }
        if (cle === 'reseau') {
          const liste = ['precision', 'introduction'].includes(nom);
          if (type !== 'select') saisie.maxLength = liste ? 250 : 96;
          saisie.onfocus = () => {
            const cible = ['liste', 'introduction', 'theses'].includes(nom) ? '.co-list'
              : ['ordre', 'choix', 'titre'].includes(nom) ? '.co-nav' : '.co-preview';
            montrer(cadre.contentDocument.querySelector(cible) || cadre.contentDocument.querySelector('.co-nav'));
          };
        }
        if (cle === 'questions') {
          controles.set(nom, saisie);
          saisie.onfocus = () => montrer(cadre.contentDocument.querySelector('[data-champ="' + nom + '"]'));
        }
        champs[nom] = saisie;
        if (ciel && reglageCiel(nom)) ciel.append(boite);
        else if (chiffres && nom.startsWith('chiffre')) chiffres.append(boite);
        else contenu.append(boite);
      }
      controles.set(cle + i, champs.principal || Object.values(champs)[0]);
      if (!modele.bouton) return;
      const actions = element('div', 'unite-actions');
      for (const [sens, texte] of [[-1, 'Monter'], [1, 'Descendre']]) {
        if (!liste[i + sens]) continue;
        actions.append(bouton(texte, () => {
          [liste[i], liste[i + sens]] = [liste[i + sens], liste[i]];
          redessiner(i + sens);
        }));
      }
      actions.append(bouton('Retirer', () => {
        const retirer = () => { liste.splice(i, 1); redessiner(-1); };
        if (cle === 'sujets') {
          confirmer('Retirer ce sujet dans les deux langues ?', [element('p', '', ligne.titre + ' · ' + ligne.titre_en)], 'Retirer', retirer);
        }
        else retirer();
      }, 'eq-bouton eq-bouton--danger eq-bouton--petit'));
      bloc.append(actions);
      section.append(bloc);
    });
    return section;
  }

  function ajouter(position) {
    const index = brouillon.ajouts.length;
    brouillon.ajouts.push({position, titre: ''});
    dessiner();
    apercuAjouts();
    actualiser();
    ouvrir(controles.get('ajout' + index));
  }

  function ajout(positions, type, titre) {
    const position = positions.find(([, p]) => p.titre === 'Fin de page') || positions[0];
    const boutonAjout = bouton('+ ' + titre, () => ajouter(position[0]), 'eq-bouton eq-bouton--ajout');
    edition.append(boutonAjout);
    brouillon.ajouts.forEach((entree, index) => {
      if (original.ajouts[entree.position].type !== type) return;
      const bloc = element('fieldset', 'eq-carte eq-entree');
      bloc.append(element('legend', '', titre));
      if (type === 'illustration') bloc.append(element('p', 'eq-aide', 'Choisissez une image à publier et vérifiez son emplacement dans l’aperçu.'));
      const champs = type === 'illustration'
        ? {image: 'Image', alt: 'Description de l’image (obligatoire)', legende: 'Légende et crédit (facultatif)'}
        : {titre: 'Titre'};
      if (!['section', 'illustration'].includes(type)) champs.url = 'Lien';
      if (type === 'section') {
        Object.assign(champs, {texte: 'Texte', url: 'Lien facultatif', libelle: 'Libellé du lien'});
        if (entree.image) Object.assign(champs, {image: 'Image en tête', alt: 'Description de l’image'});
      }
      if (type === 'ecole') Object.assign(champs, {numero: 'Numéro (ex. ED 123)', texte: 'Description'});
      if (type === 'logo' || type === 'partenaire') Object.assign(champs, {titre: 'Nom de l’établissement', image: 'Logo'});
      if (positions.length > 1) champs.position = 'Emplacement';
      const choix = Object.fromEntries(positions.map(([id, p]) => [id, p.titre]));
      for (const [nom, label] of Object.entries(champs)) {
        const typeChamp = nom === 'position' ? 'select' : nom === 'texte' ? 'long' : nom;
        const {boite, saisie} = champ(label, entree[nom] || '', typeChamp, valeur => {
          entree[nom] = valeur;
          apercuAjouts();
          actualiser();
          montrer(temporaire[index]);
        }, choix);
        if (nom === 'titre' || (type === 'illustration' && nom === 'image')) controles.set('ajout' + index, saisie);
        if (nom === 'alt' || nom === 'legende') {
          saisie.maxLength = nom === 'alt' ? 300 : 400;
          saisie.required = type === 'illustration' && nom === 'alt';
        }
        if (type === 'section' && nom === 'texte') {
          const barre = element('div', 'eq-md');
          const figures = UmrsIllustrations.editer(saisie, barre, entree, {
            preparer: preparerImage, source: valeur => valeur,
            changer: () => { apercuAjouts(); actualiser(); montrer(temporaire[index]); },
          });
          boite.insertBefore(barre, saisie);
          boite.append(figures);
        }
        bloc.append(boite);
      }
      bloc.append(bouton('Retirer cet ajout', () => {
        brouillon.ajouts.splice(index, 1);
        dessiner();
        apercuAjouts();
        actualiser();
      }, 'eq-lien'));
      edition.append(bloc);
    });
  }

  function ajouterRaccourcis() {
    const numero = page.value.match(/^equipe-([1-5])\.html$/)?.[1];
    if (!numero && !['participer-a-une-etude.html', 'membres.html', 'equipes.html', 'actualites.html', 'seminaires.html', 'rejoindre.html'].includes(page.value)) return;
    const liens = element('div', 'unite-actions');
    const lien = (titre, url) => {
      const a = element('a', '', titre);
      a.href = url;
      liens.append(a);
    };
    if (numero) lien('Présentation, images, axes, membres et actualités', config.equipes + '/' + numero);
    else if (page.value === 'participer-a-une-etude.html') {
      for (let n = 1; n <= 5; n++) lien('Études · Équipe ' + n, config.equipes + '/' + n + '/etudes');
    }
    else if (['membres.html', 'equipes.html'].includes(page.value)) {
      lien('Membres des équipes', config.equipes);
      lien('Membres hors équipe', config.actualites + '#hors-equipe');
    }
    else lien('Rédiger une actualité ou un événement', config.actualites);
    edition.append(liens);
  }

  function dessiner() {
    controles = new Map();
    edition.replaceChildren();
    ajouterRaccourcis();
    if (original.attenteAccueil) edition.append(element('p', 'eq-note', 'La sélection est en cours de publication. Rouvrez la page dans quelques instants.'));
    for (const [cle, modele] of Object.entries(original.rubriques || {})) edition.append(rubrique(cle, modele));
    const types = {ecole: 'Ajouter une école doctorale', logo: 'Ajouter une tutelle', partenaire: 'Ajouter un logo à une rubrique', illustration: 'Insérer une image dans le texte', section: 'Ajouter une section', lien: 'Ajouter un lien à une liste'};
    for (const [type, titre] of Object.entries(types)) {
      const positions = Object.entries(original.ajouts).filter(([, p]) => p.type === type);
      if (positions.length) ajout(positions, type, titre);
    }
    const recherche = element('input', 'eq-recherche');
    recherche.type = 'search';
    recherche.placeholder = 'Rechercher dans les textes et les liens';
    recherche.setAttribute('aria-label', recherche.placeholder);
    edition.append(recherche);
    let groupe, section;
    const groupes = [];
    const elements = new Map();
    const emplacements = new Map(Object.entries(original.ajouts)
      .filter(([, p]) => p.paragraphe).map(([id, p]) => [p.paragraphe, id]));
    for (const [id, cible] of reperes) {
      if (id.startsWith('retrait')) elements.set(cible, id);
    }
    for (const [id, fiche] of Object.entries(original.champs)) {
      if (groupe !== fiche.groupe || section.champs.length >= 32) {
        groupe = fiche.groupe;
        section = {bloc: carte(groupe), champs: []};
        groupes.push(section);
        edition.append(section.bloc);
      }
      section.champs.push([id, fiche]);
    }

    // Charger les champs à l'ouverture, y compris dans les longues archives.
    function remplir(g) {
      if (g.rempli) return;
      g.rempli = true;
      const retraits = new Set();
      for (const [id, fiche] of g.champs) {
        const cible = reperes.get(id);
        const {boite, saisie} = champ(fiche.libelle, brouillon.champs[id] ?? fiche.valeur, fiche.type, valeur => {
          if (valeur === fiche.valeur) delete brouillon.champs[id];
          else brouillon.champs[id] = valeur;
          boite.classList.toggle('modifie', id in brouillon.champs);
          modifierApercu(id, valeur);
          actualiser();
        });
        boite.classList.toggle('modifie', id in brouillon.champs);
        if (fiche.obligatoire) {
          saisie.required = true;
          saisie.maxLength = 300;
        }
        if (fiche.legende) saisie.maxLength = 400;
        saisie.addEventListener('focus', () => montrer(cible));
        controles.set(id, saisie);
        g.bloc.append(boite);
        const parent = cible?.nodeType === Node.TEXT_NODE ? cible.parentElement : cible;
        for (let noeud = parent; noeud; noeud = noeud.parentElement) {
          const retrait = elements.get(noeud);
          if (!retrait || retraits.has(retrait)) continue;
          retraits.add(retrait);
          const actif = brouillon.retraits.includes(retrait);
          if (!actif && emplacements.has(retrait)) {
            boite.append(bouton('Image après ce paragraphe', () => ajouter(emplacements.get(retrait)),
              'eq-bouton eq-bouton--petit eq-inserer-image'));
          }
          const libelle = {FIGURE: 'cette image', SECTION: 'la section', ARTICLE: 'l’article', LI: 'cet élément', P: 'le paragraphe', A: 'ce logo'}[noeud.tagName];
          const enlever = bouton(actif ? 'Annuler le retrait' : 'Retirer ' + libelle, () => {
            if (actif) brouillon.retraits = brouillon.retraits.filter(cle => cle !== retrait);
            else brouillon.retraits.push(retrait);
            masquer(retrait, !actif);
            const ouverts = groupes.map(g => g.bloc.open);
            dessiner();
            trouverTous('.unite-groupe').forEach((details, i) => { details.open = ouverts[i]; });
            actualiser();
          }, 'eq-lien');
          enlever.addEventListener('mouseenter', () => montrer(noeud));
          boite.append(enlever);
        }
      }
    }
    for (const g of groupes) {
      g.bloc.classList.add('unite-groupe');
      g.bloc.ontoggle = () => { if (g.bloc.open) remplir(g); };
      for (const [id] of g.champs) {
        const cible = reperes.get(id);
        const parent = cible?.nodeType === Node.TEXT_NODE ? cible.parentElement : cible;
        if (parent?.dataset && (!parent.dataset.champ || id.startsWith('texte'))) parent.dataset.champ = id;
        controles.set(id, {ouvrir: () => { remplir(g); ouvrir(controles.get(id)); }});
      }
    }
    recherche.oninput = () => {
      const terme = recherche.value.toLocaleLowerCase().trim();
      for (const g of groupes) {
        const correspond = g.champs.filter(([id, f]) => (brouillon.champs[id] ?? f.valeur).toLocaleLowerCase().includes(terme));
        g.bloc.hidden = !correspond.length && !g.bloc.firstChild.textContent.toLocaleLowerCase().includes(terme);
        if (terme && !g.bloc.hidden) {
          remplir(g);
          g.bloc.open = true;
        }
        if (g.rempli) {
          const visibles = new Set(correspond.map(([id]) => id));
          for (const [id] of g.champs) controles.get(id).closest('.eq-champ').hidden = !!(terme && visibles.size && !visibles.has(id));
        }
      }
    };
  }

  const trouverTous = selecteur => racine.querySelectorAll(selecteur);
  async function requete(url, options = {}) {
    const reponse = await fetch(url, {cache: 'no-store', ...options});
    const resultat = await reponse.json().catch(() => ({}));
    if (!reponse.ok || !Object.keys(resultat).length) {
      if (reponse.status === 409) conflit = true;
      throw new Error(resultat.erreur || (reponse.status === 403 ? 'Session expirée ou accès retiré. Reconnectez-vous.' : 'Le site est indisponible. Réessayez.'));
    }
    return resultat;
  }

  async function charger() {
    erreur('');
    vue(false);
    page.disabled = true;
    publier.disabled = true;
    annuler.hidden = true;
    conflit = false;
    etat.textContent = 'Chargement…';
    edition.inert = false;
    edition.replaceChildren();
    cadre.onload = null;
    cadre.removeAttribute('srcdoc');
    reperes = new Map();
    temporaire = [];
    dernier = null;
    zone.scrollTop = 0;
    try {
      original = await requete(config.donnees + '?page=' + encodeURIComponent(page.value));
      trouver('[data-site]').href = config.site + original.page;
      const rubriques = {};
      for (const [cle, r] of Object.entries(original.rubriques || {})) rubriques[cle] = structuredClone(r.lignes);
      brouillon = {page: page.value, version: original.version, revision: original.revision, revisionAccueil: original.revisionAccueil, champs: {}, ajouts: [], retraits: [], rubriques};
      let sauvegarde;
      try { sauvegarde = JSON.parse(sessionStorage.getItem(cle())); } catch { /* Stockage désactivé. */ }
      if (sauvegarde) {
        if (original.version === sauvegarde.version && original.revision === sauvegarde.revision && (!sauvegarde.rubriques.accueil || JSON.stringify(original.revisionAccueil) === JSON.stringify(sauvegarde.revisionAccueil))) {
          Object.assign(brouillon, sauvegarde, {rubriques: {...rubriques, ...sauvegarde.rubriques}});
        }
        else {
          conflit = true;
          erreur('Cette page a changé. Copiez le contenu à conserver avant de choisir « Tout annuler » pour repartir de la version actuelle.');
          const textes = element('textarea', 'eq-recherche');
          textes.readOnly = true;
          textes.rows = 7;
          textes.setAttribute('aria-label', 'Textes du brouillon précédent');
          const ligne = champs => Object.entries(champs)
            .filter(([nom, v]) => !['origine', 'position'].includes(nom) && v !== '')
            .map(([, v]) => String(v).startsWith('data:image') ? '[Image à sélectionner de nouveau]' : v).join('\n');
          textes.value = [ligne(sauvegarde.champs), ...sauvegarde.ajouts.map(ligne),
            ...Object.values(sauvegarde.rubriques).flat().map(ligne)].filter(Boolean).join('\n\n');
          avis.append(textes);
        }
      }
      const entete = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: https://umrs1144.fr; style-src \'unsafe-inline\' https://umrs1144.fr; font-src https://umrs1144.fr; form-action \'none\'"><base href="' + config.site + '">' +
        '<style>[data-champ]{cursor:pointer}[data-champ]:hover,[data-selection]{outline:2px solid #b33759;outline-offset:3px}[data-retire]{display:none!important}.actu-unite[hidden],.defense-agenda[hidden]{display:block}</style>';
      cadre.onload = preparerApercu;
      // Les références SVG externes sont bloquées dans le cadre isolé.
      let html = original.html;
      if (config.navigation) {
        html = html.replace(/href="assets\/img\/navigation\.svg#/g, 'href="#')
          .replace(/<body\b[^>]*>/i, ouverture => ouverture + '<div hidden>' + config.navigation + '</div>');
      }
      cadre.srcdoc = html.replace(/<head\b[^>]*>/i, ouverture => ouverture + entete).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    }
    catch (e) {
      erreur(e.message);
      etat.textContent = 'Lecture impossible';
      edition.append(bouton('Réessayer', charger));
    }
    finally { page.disabled = false; }
  }

  async function suivre(commit) {
    dernierCommit = commit;
    suivi.hidden = false;
    suivi.textContent = 'Modifications enregistrées. Construction du site en cours…';
    try {
      const resultat = await requete(config.etat + '?commit=' + commit);
      if (dernierCommit !== commit) return;
      if (resultat.etat === 'en-ligne' || resultat.etat === 'echec') {
        suivi.textContent = resultat.etat === 'en-ligne' ? 'Publication confirmée sur umrs1144.fr.' : 'La construction a échoué. Contactez l’administration du site.';
        try { sessionStorage.removeItem(cleSuivi); } catch { /* Stockage désactivé. */ }
        return;
      }
      if (resultat.etat === 'transfert') suivi.textContent = 'Transfert en cours vers umrs1144.fr…';
    }
    catch { suivi.textContent = 'Suivi interrompu. Nouvelle tentative automatique.'; }
    window.setTimeout(() => { if (dernierCommit === commit) suivre(commit); }, 12000);
  }

  async function enregistrer() {
    if (envoi || publier.disabled) return;
    envoi = true;
    erreur('');
    zone.inert = true;
    trouver('.eq-actions').inert = true;
    etat.textContent = 'Enregistrement…';
    try {
      const resultat = await requete(config.publier, {
        method: 'POST', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': config.jeton},
        body: JSON.stringify(message()),
      });
      try {
        sessionStorage.removeItem(cle());
        sessionStorage.setItem(cleSuivi, resultat.commit);
      } catch { /* Le suivi reste ouvert sur cette page. */ }
      suivre(resultat.commit);
      await charger();
    }
    catch (e) {
      erreur(e.message);
      actualiser();
    }
    finally {
      envoi = false;
      zone.inert = false;
      trouver('.eq-actions').inert = false;
    }
  }

  publier.onclick = () => {
    for (const [index, entree] of brouillon.ajouts.entries()) {
      if (original.ajouts[entree.position].type === 'illustration' && !entree.image) {
        erreur('Sélectionnez une image ou retirez cet ajout.');
        ouvrir(controles.get('ajout' + index));
        return;
      }
    }
    const incomplet = [...edition.querySelectorAll('[required]')].find(champ => !champ.value.trim());
    if (incomplet) {
      erreur('Renseignez la description de chaque image.');
      ouvrir(incomplet);
      return;
    }
    erreur('');
    const liste = element('ul', 'eq-resume');
    for (const texte of decrire(message())) liste.append(element('li', '', texte));
    confirmer('Publier sur umrs1144.fr ?', [element('p', '', page.selectedOptions[0].textContent), liste,
      element('p', 'eq-aide', 'Les textes et images sélectionnés seront publics. Vérifiez le contenu avant de confirmer.')], 'Publier', enregistrer);
  };
  annuler.onclick = () => confirmer('Effacer ce brouillon ?', [element('p', '', page.selectedOptions[0].textContent)], 'Tout annuler', () => {
    try { sessionStorage.removeItem(cle()); } catch { /* Aucune sauvegarde disponible. */ }
    charger();
  });
  page.onchange = charger;
  trouver('[data-vue]').onclick = () => vue(!racine.classList.contains('eq--lecture'));
  trouverTous('[data-largeur]').forEach(b => {
    b.onclick = () => {
      trouverTous('[data-largeur]').forEach(autre => {
        autre.classList.toggle('actif', b === autre);
        autre.setAttribute('aria-pressed', String(b === autre));
      });
      trouver('.eq-cadre-zone').classList.toggle('eq-mobile', b.dataset.largeur === 'mobile');
    };
  });
  const espace = racine.closest('.espace');
  const rail = espace.querySelector('.rail');
  espace.classList.add('espace--editeur');
  if (rail) {
    const menu = bouton('Menu intranet', () => menu.setAttribute('aria-expanded', String(rail.classList.toggle('rail--ouvert'))), 'eq-menu');
    menu.setAttribute('aria-expanded', 'false');
    rail.before(menu);
  }
  try {
    const commit = sessionStorage.getItem(cleSuivi);
    if (commit) suivre(commit);
  } catch { /* Stockage désactivé. */ }
  charger();
})();
