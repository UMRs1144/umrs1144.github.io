/**
 * @file
 * Salons de l'intranet : fil de messages, envoi, pièces jointes (choisies, glissées ou collées), émojis et réactions,
 * fenêtres de création et d'invitation.
 *
 * Tout le texte venant des membres est inséré avec textContent (jamais innerHTML). Les liens http(s) sont
 * reconstruits élément par élément. Les actions partent en POST avec le jeton anti-falsification de la session.
 */
(function (Drupal, drupalSettings, once) {
  'use strict';

  const reglages = () => drupalSettings.umrsSalons || {};
  /** Langue de l'interface (langue.js) : dates, confirmations et libellés suivent le choix du membre. */
  const langue = () => window.UMRSLangue || {anglais: () => false, locale: () => 'fr-FR', t: (texte) => texte};
  const T = (texte) => langue().t(texte);
  const OPTIONS_DATES = {
    jour: {weekday: 'long', day: 'numeric', month: 'long'},
    heure: {hour: '2-digit', minute: '2-digit'},
    complet: {dateStyle: 'full', timeStyle: 'short'},
  };
  const formats = new Map();
  function formater(type, date) {
    const cle = type + '|' + langue().locale();
    if (!formats.has(cle)) formats.set(cle, new Intl.DateTimeFormat(langue().locale(), OPTIONS_DATES[type]));
    return formats.get(cle).format(date);
  }

  /** Message fait d'un à six émojis seulement : affiché en grand. */
  const EMOJI_SEUL = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*){1,6}$/u;

  /** Nombre maximal de fichiers en attente dans la zone de saisie. */
  const PIECES_MAX = 10;

  /** Envoie une action au serveur ; renvoie sa réponse JSON ou lève une erreur lisible. */
  /** Message d'erreur si un fichier dépasse la taille permise, sinon chaîne vide. */
  function tropGros(fichier) {
    const r = reglages();
    return fichier && r.tailleMax && fichier.size > r.tailleMax ? 'Fichier trop volumineux : ' + r.tailleTexte + ' au plus.' : '';
  }

  const extension = (nom) => (String(nom).match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();

  function tailleLisible(octets) {
    if (octets < 1024) return octets + ' o';
    if (octets < 1048576) return Math.round(octets / 1024) + ' Ko';
    return (octets / 1048576).toFixed(1).replace('.', ',') + ' Mo';
  }

  /** Raison de refuser un fichier avant l'envoi (format, taille), ou chaîne vide. Le serveur contrôle de nouveau. */
  function refus(fichier) {
    const r = reglages();
    if (r.extensions && !r.extensions.includes(extension(fichier.name))) return fichier.name + ' : format non accepté.';
    const trop = tropGros(fichier);
    return trop ? fichier.name + ' : ' + trop.charAt(0).toLowerCase() + trop.slice(1) : '';
  }

  /** Image collée depuis le presse-papiers (« image.png ») : nom daté, plus parlant dans les fichiers du salon. */
  function renommerCapture(fichier) {
    if (!/^image\.(png|jpe?g|gif|webp)$/i.test(fichier.name)) return fichier;
    const d = new Date();
    const z = (n) => String(n).padStart(2, '0');
    const nom = 'capture-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    return new File([fichier], nom + '.' + extension(fichier.name), {type: fichier.type});
  }

  const avecFichiers = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');

  /** Dépôt de fichiers par glisser-déposer sur une scène : voile d'accueil, puis remise des fichiers. */
  function brancherDepot(scene, recevoir) {
    const voile = scene.querySelector('[data-depot]');
    if (!voile) return;
    let profondeur = 0;
    scene.addEventListener('dragenter', (e) => {
      if (!avecFichiers(e)) return;
      e.preventDefault();
      profondeur++;
      voile.hidden = false;
    });
    scene.addEventListener('dragover', (e) => {
      if (!avecFichiers(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    scene.addEventListener('dragleave', (e) => {
      if (!avecFichiers(e)) return;
      profondeur = Math.max(0, profondeur - 1);
      if (!profondeur) voile.hidden = true;
    });
    scene.addEventListener('drop', (e) => {
      if (!avecFichiers(e)) return;
      e.preventDefault();
      profondeur = 0;
      voile.hidden = true;
      recevoir(Array.from(e.dataTransfer.files));
    });
  }

  // ------------------------------------------------------------------------------------------- Sélecteur d'émojis
  // Un seul sélecteur, hors du fil (que chaque actualisation redessine) : il retient la zone de texte ou le message.
  const selecteur = {boite: null, mode: '', cible: null, message: 0, etat: null, ancre: null};

  function recents() {
    try { return JSON.parse(window.localStorage.getItem('umrs-emojis') || '[]').filter(Number.isInteger); }
    catch (e) { return []; }
  }

  function retenir(rang) {
    const liste = [rang].concat(recents().filter((n) => n !== rang)).slice(0, 18);
    try { window.localStorage.setItem('umrs-emojis', JSON.stringify(liste)); }
    catch (e) { /* navigation privée : pas de mémoire des récents */ }
  }

  function remplirSelecteur() {
    const r = reglages();
    const tous = r.reactions || [];
    const groupes = (r.groupes || []).map((g) => ({nom: g.nom, rangs: Array.from({length: g.n}, (_, i) => g.debut + i)}));
    const deja = recents().filter((n) => n >= 0 && n < tous.length);
    if (deja.length) groupes.unshift({nom: 'Récents', rangs: deja, picto: '🕘'});
    const onglets = el('div', 'salons-emojis-onglets');
    const grille = el('div', 'salons-emojis-grille');
    for (const g of groupes) {
      const section = el('section');
      section.append(el('h4', null, g.nom));
      const ligne = el('div', 'salons-emojis-liste');
      for (const rang of g.rangs) {
        const b = el('button', null, tous[rang]);
        b.type = 'button';
        b.dataset.rang = rang;
        b.setAttribute('aria-label', tous[rang]);
        ligne.append(b);
      }
      section.append(ligne);
      grille.append(section);
      const onglet = el('button', null, g.picto || tous[g.rangs[0]]);
      onglet.type = 'button';
      onglet.title = g.nom;
      onglet.setAttribute('aria-label', g.nom);
      onglet.addEventListener('click', () => { grille.scrollTop = section.offsetTop; });
      onglets.append(onglet);
    }
    selecteur.boite.replaceChildren(onglets, grille);
  }

  function fermerSelecteur() {
    if (!selecteur.boite || selecteur.boite.hidden) return;
    selecteur.boite.hidden = true;
    if (selecteur.ancre) selecteur.ancre.setAttribute('aria-expanded', 'false');
    selecteur.ancre = null;
  }

  /** Ouvre le sélecteur près d'un bouton : mode « inserer » (cible : zone de texte) ou « reagir » (message). */
  function ouvrirSelecteur(ancre, options) {
    if (!selecteur.boite) {
      const boite = el('div', 'salons-emojis');
      boite.setAttribute('role', 'dialog');
      boite.setAttribute('aria-label', 'Choisir un émoji');
      boite.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-rang]');
        if (b) choisirEmoji(Number(b.dataset.rang), e.shiftKey);
      });
      boite.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        const ancreActuelle = selecteur.ancre;
        fermerSelecteur();
        if (ancreActuelle && document.contains(ancreActuelle)) ancreActuelle.focus();
      });
      // Un clic ailleurs referme le sélecteur (le bouton qui l'a ouvert le referme aussi, par bascule).
      document.addEventListener('pointerdown', (e) => {
        if (!selecteur.boite.hidden && !selecteur.boite.contains(e.target) && !(selecteur.ancre && selecteur.ancre.contains(e.target))) fermerSelecteur();
      }, true);
      window.addEventListener('resize', fermerSelecteur);
      selecteur.boite = boite;
    }
    Object.assign(selecteur, {mode: '', cible: null, message: 0, etat: null}, options, {ancre});
    remplirSelecteur();
    const boite = selecteur.boite;
    // Dans une fenêtre modale, le reste de la page est inerte : le sélecteur s'y insère, sous le bouton.
    const fenetre = ancre.closest('dialog');
    boite.classList.toggle('salons-emojis--integre', Boolean(fenetre));
    if (fenetre) ancre.parentElement.after(boite);
    else if (boite.parentElement !== document.body) document.body.append(boite);
    boite.style.width = boite.style.top = boite.style.left = '';
    boite.hidden = false;
    ancre.setAttribute('aria-expanded', 'true');
    if (!fenetre) {
      const r = ancre.getBoundingClientRect();
      const largeur = Math.min(352, window.innerWidth - 16);
      boite.style.width = largeur + 'px';
      const hauteur = boite.offsetHeight;
      let haut = r.top - hauteur - 8;
      if (haut < 8) haut = Math.min(r.bottom + 8, window.innerHeight - hauteur - 8);
      boite.style.top = Math.max(8, haut) + 'px';
      boite.style.left = Math.min(Math.max(8, r.right - largeur), window.innerWidth - largeur - 8) + 'px';
    }
    boite.querySelector('button[data-rang]')?.focus({preventScroll: true});
  }

  /** Émoji choisi : inséré au curseur, ou réaction ajoutée. Maj + clic garde le sélecteur ouvert pour en insérer plusieurs. */
  function choisirEmoji(rang, garder) {
    const r = reglages();
    retenir(rang);
    if (selecteur.mode === 'inserer' && selecteur.cible) {
      const zone = selecteur.cible;
      const debut = zone.selectionStart ?? zone.value.length;
      const fin = zone.selectionEnd ?? debut;
      zone.setRangeText(r.reactions[rang], debut, fin, 'end');
      zone.dispatchEvent(new Event('input', {bubbles: true}));
      if (!garder) {
        fermerSelecteur();
        zone.focus();
      }
    }
    else if (selecteur.mode === 'reagir') {
      const {message, etat} = selecteur;
      fermerSelecteur();
      reagir(message, rang, etat);
    }
  }

  async function agir(action, donnees) {
    const r = reglages();
    if (donnees instanceof FormData) {
      for (const valeur of donnees.values()) {
        if (valeur instanceof File && valeur.size && tropGros(valeur)) throw new Error(tropGros(valeur));
      }
    }
    let corps = donnees;
    if (!(donnees instanceof FormData)) {
      corps = new FormData();
      for (const [cle, valeur] of Object.entries(donnees || {})) corps.append(cle, valeur);
    }
    const reponse = await fetch(r.action.replace(/[^/]+$/, action), {
      method: 'POST', body: corps, credentials: 'same-origin', headers: {'X-CSRF-Token': r.jeton},
    });
    let json = {};
    try { json = await reponse.json(); } catch (e) { /* réponse vide ou HTML */ }
    if (!reponse.ok || !json.ok) {
      throw new Error(json.erreur || (reponse.status === 413 ? 'Fichier trop volumineux.' : 'L’action n’a pas abouti. Réessayez.'));
    }
    return json;
  }

  function el(tag, classe, texte) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texte !== undefined && texte !== null) e.textContent = texte;
    return e;
  }

  /**
   * Mentions des membres du salon (les noms les plus longs d'abord), selon la même règle que le serveur
   * (Salons::notifierMentions) : « @Prénom Nom » précédé d'un blanc et suivi d'un blanc ou d'une ponctuation.
   */
  let motifMentions = null;
  let nomsMentions = '';
  function mentions() {
    const r = reglages();
    const noms = [...new Set(r.noms || [])].filter(Boolean).sort((a, b) => b.length - a.length);
    if (noms.join('\n') !== nomsMentions) {
      nomsMentions = noms.join('\n');
      const echapper = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      motifMentions = noms.length
        ? new RegExp('(?<![\\p{L}\\p{N}._-])@(' + noms.map(echapper).join('|') + ')(?=$|[\\s,;:!?.)])', 'giu') : null;
    }
    return motifMentions;
  }

  /** Texte brut avec les mentions en pastilles : une pastille plus marquée quand la personne qui lit est citée. */
  function ecrireMentions(parent, texte) {
    const motif = mentions();
    const moi = String(reglages().monNom || '').toLocaleLowerCase();
    let debut = 0;
    for (const m of motif ? texte.matchAll(motif) : []) {
      if (m.index > debut) parent.append(document.createTextNode(texte.slice(debut, m.index)));
      const cite = m[1].toLocaleLowerCase() === moi;
      parent.append(el('span', 'salons-mention' + (cite ? ' salons-mention--moi' : ''), m[0]));
      debut = m.index + m[0].length;
    }
    if (debut < texte.length) parent.append(document.createTextNode(texte.slice(debut)));
  }

  /** Ajoute un texte en transformant les adresses http(s) en liens et les mentions en pastilles. */
  function ecrireTexte(parent, texte) {
    const morceaux = String(texte).split(/(https?:\/\/[^\s<>"']+)/g);
    morceaux.forEach((m, i) => {
      if (i % 2 === 1) {
        const propre = m.replace(/[.,;:!?)\]]+$/, '');
        const a = el('a', null, propre);
        a.href = propre;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        parent.append(a, document.createTextNode(m.slice(propre.length)));
      }
      else if (m) ecrireMentions(parent, m);
    });
  }

  const aujourdhui = (date) => date.toDateString() === new Date().toDateString();

  function jourLisible(date) {
    const auj = new Date();
    const hier = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 1);
    if (aujourdhui(date)) return T('Aujourd’hui');
    if (date.toDateString() === hier.toDateString()) return T('Hier');
    const texte = formater('jour', date);
    return texte.charAt(0).toUpperCase() + texte.slice(1) + (date.getFullYear() !== auj.getFullYear() ? ' ' + date.getFullYear() : '');
  }

  function avatar(m) {
    const a = el('span', 'salons-avatar', m.initiales);
    a.style.setProperty('--teinte', m.couleur);
    a.setAttribute('aria-hidden', 'true');
    return a;
  }

  /** Dessine un message (avec ou sans en-tête selon qu'il prolonge le précédent). */
  function dessinerMessage(m, suite, etat) {
    const r = reglages();
    const date = new Date(m.ts * 1000);
    const article = el('article', 'salons-message' + (suite ? ' suite' : '') + (m.titre ? ' salons-message--sujet' : ''));
    article.dataset.id = m.id;
    if (suite) {
      const h = el('time', 'salons-heure-marge', formater('heure', date));
      h.dateTime = date.toISOString();
      article.append(h);
    }
    else {
      article.append(avatar(m));
    }
    const corps = el('div', 'salons-corps');
    if (!suite) {
      const entete = el('header');
      const nom = el('strong', null, m.nom);
      nom.style.setProperty('--teinte', m.couleur);
      const heure = el('time', null, aujourdhui(date) ? formater('heure', date)
        : jourLisible(date) + (langue().anglais() ? ' at ' : ' à ') + formater('heure', date));
      heure.dateTime = date.toISOString();
      heure.title = formater('complet', date);
      entete.append(nom, heure);
      corps.append(entete);
    }
    if (m.titre) corps.append(el('h3', null, m.titre));
    if (m.texte) {
      const p = el('p');
      ecrireTexte(p, m.texte);
      if (EMOJI_SEUL.test(String(m.texte).trim())) p.classList.add('salons-jumbo');
      corps.append(p);
    }
    if (m.fichier) {
      const f = m.fichier;
      const lien = el('a', f.image ? 'salons-image' : 'salons-fichier');
      lien.href = f.url;
      lien.target = '_blank';
      lien.rel = 'noopener';
      lien.setAttribute('download', f.nom);
      if (f.image) {
        const img = el('img');
        img.src = f.url;
        img.alt = f.nom;
        img.loading = 'lazy';
        img.addEventListener('load', () => { if (etat.colle) etat.fil.scrollTop = etat.fil.scrollHeight; });
        lien.append(img);
      }
      else {
        lien.append(el('span', 'salons-ext', (f.ext || '?').toUpperCase()));
        const infos = el('span');
        infos.append(el('strong', null, f.nom), el('small', null, f.taille));
        lien.append(infos);
      }
      corps.append(lien);
    }
    if (m.reactions.length) {
      const ligne = el('div', 'salons-reactions');
      for (const re of m.reactions) {
        const b = el('button', 'salons-reaction' + (re.moi ? ' moi' : ''));
        b.type = 'button';
        b.title = re.qui;
        b.setAttribute('aria-pressed', re.moi ? 'true' : 'false');
        b.setAttribute('aria-label', re.e + ' ' + re.n + ' : ' + re.qui);
        b.append(el('span', null, re.e), el('b', null, re.n));
        b.disabled = !r.peutEcrire;
        b.addEventListener('click', () => reagir(m.id, re.rang, etat));
        ligne.append(b);
      }
      corps.append(ligne);
    }
    article.append(corps);

    // Barre d'actions au survol : réagir, supprimer.
    if (r.peutEcrire || m.supprimable) {
      const outils = el('div', 'salons-outils');
      if (r.peutEcrire) {
        const palette = el('div', 'salons-palette');
        // Les six réactions rapides, puis « + » pour toutes les autres.
        (r.reactions || []).slice(0, 6).forEach((e, rang) => {
          const b = el('button', null, e);
          b.type = 'button';
          b.setAttribute('aria-label', 'Réagir ' + e);
          b.addEventListener('click', () => reagir(m.id, rang, etat));
          palette.append(b);
        });
        const plus = el('button', 'salons-palette-plus');
        plus.type = 'button';
        plus.title = 'Plus de réactions';
        plus.setAttribute('aria-label', 'Plus de réactions');
        plus.setAttribute('aria-haspopup', 'dialog');
        plus.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.4 13A8.5 8.5 0 1 1 13 3.6M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01M19 2.5v6M16 5.5h6"/></svg>';
        plus.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ouvrirSelecteur(plus, {mode: 'reagir', message: m.id, etat});
        });
        palette.append(plus);
        outils.append(palette);
      }
      if (m.supprimable) {
        const b = el('button', 'salons-supprimer');
        b.type = 'button';
        b.setAttribute('aria-label', 'Supprimer le message');
        b.title = 'Supprimer';
        b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
        b.addEventListener('click', async () => {
          if (!window.confirm(T(m.titre ? 'Supprimer ce sujet et toutes ses réponses ?' : 'Supprimer ce message ?'))) return;
          try {
            const rep = await agir('supprimer', {message: m.id});
            if (rep.url) window.location.href = rep.url;
            else actualiser(etat, true);
          }
          catch (e) { signaler(etat, e.message); }
        });
        outils.append(b);
      }
      article.append(outils);
    }
    return article;
  }

  /** Redessine tout le fil (les messages changent peu : simple et toujours juste). */
  function dessiner(etat, messages) {
    const fil = etat.fil;
    const enBas = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80;
    const position = fil.scrollTop;
    const fragment = document.createDocumentFragment();
    if (!messages.length) {
      const vide = el('div', 'salons-accueil-vide');
      if (etat.q) {
        vide.textContent = 'Aucun message trouvé.';
      }
      else if (reglages().canal === 'annonces') {
        vide.append(el('span', null, '📣'), el('h3', null, 'Pas encore d’annonce'),
          el('p', null, 'Les informations importantes pour toute l’unité apparaîtront ici.'));
      }
      else {
        vide.className = 'salons-premier-message';
        vide.textContent = reglages().peutEcrire ? 'Écrivez le premier message.' : 'Aucun message pour le moment.';
      }
      fragment.append(vide);
    }
    let precedent = null;
    for (const m of messages) {
      const date = new Date(m.ts * 1000);
      const jour = date.toDateString();
      if (!precedent || jour !== new Date(precedent.ts * 1000).toDateString()) {
        const sep = el('div', 'salons-jour');
        sep.append(el('span', null, jourLisible(date)));
        fragment.append(sep);
      }
      const suite = precedent && precedent.uid === m.uid && !m.titre && !precedent.titre
        && m.ts - precedent.ts < 420 && jour === new Date(precedent.ts * 1000).toDateString();
      const article = dessinerMessage(m, suite, etat);
      // Les messages arrivés depuis le dernier dessin glissent en place.
      if (etat.dernierId && m.id > etat.dernierId) article.classList.add('nouveau');
      fragment.append(article);
      precedent = m;
    }
    fil.replaceChildren(fragment);
    etat.dernierId = messages.length ? messages[messages.length - 1].id : 0;
    etat.colle = enBas || etat.premier;
    fil.scrollTop = etat.colle ? fil.scrollHeight : position;
    etat.premier = false;
  }

  /** Bulles d'aide du rail (positionnées hors du rail, qui défile). */
  function bulles(rail) {
    const bulle = el('div', 'rail-bulle');
    bulle.setAttribute('aria-hidden', 'true');
    document.body.append(bulle);
    const montrer = (e) => {
      const b = e.target.closest('.rail-bouton');
      if (!b || b.querySelector('.rail-libelle')?.offsetWidth) { bulle.classList.remove('visible'); return; }
      const r = b.getBoundingClientRect();
      bulle.textContent = b.getAttribute('aria-label');
      bulle.style.left = (r.right + 14) + 'px';
      bulle.style.top = (r.top + r.height / 2) + 'px';
      bulle.classList.add('visible');
    };
    const cacher = () => bulle.classList.remove('visible');
    rail.addEventListener('pointerover', montrer);
    rail.addEventListener('focusin', montrer);
    rail.addEventListener('pointerleave', cacher);
    rail.addEventListener('focusout', cacher);
    rail.addEventListener('scroll', cacher, true);
  }

  function signaler(etat, texte) {
    if (!etat.erreur) return;
    etat.erreur.textContent = texte || '';
    if (texte) window.setTimeout(() => { if (etat.erreur.textContent === texte) etat.erreur.textContent = ''; }, 6000);
  }

  /** Signale un changement dans l’onglet et préserve le titre de la page. */
  function titreActivite(active) {
    const base = document.title.replace(/^● /u, '');
    const titre = active ? '● ' + base : base;
    if (document.title !== titre) document.title = titre;
  }

  /** Synchronise les deux représentations d’un salon, y compris les libellés accessibles. */
  function pastilles(nonlus) {
    for (const lien of document.querySelectorAll('[data-rail], [data-salon-accueil]')) {
      const rail = lien.hasAttribute('data-rail');
      const id = rail ? lien.dataset.rail : lien.dataset.salonAccueil;
      const actif = Boolean(nonlus[id]);
      const classe = rail ? 'rail-pastille' : 'espace-nonlus';
      const point = lien.querySelector('.' + classe);
      if (actif && !point) {
        const nouveau = el('span', classe);
        if (rail) nouveau.setAttribute('aria-hidden', 'true');
        else nouveau.append(el('span', 'visually-hidden', 'Activité non lue'));
        lien.append(nouveau);
      }
      else if (!actif && point) point.remove();
      if (rail && lien.dataset.nomSalon) {
        const nom = lien.dataset.nomSalon + (actif ? ', activité non lue' : '');
        if (lien.getAttribute('aria-label') !== nom) lien.setAttribute('aria-label', nom);
      }
    }
    // Feuille des salons sur téléphone : un compteur par salon et leur total sur l’entrée « Salons ».
    let total = 0;
    for (const lien of document.querySelectorAll('[data-feuille]')) {
      const n = Number(nonlus[lien.dataset.feuille]) || 0;
      total += n;
      compter(lien.querySelector('.feuille-compte'), lien.querySelector('[data-nonlus-texte]'), n);
    }
    compter(document.querySelector('[data-total-nonlus]'), document.querySelector('[data-total-texte]'), total);
    titreActivite(Object.values(nonlus).some(Boolean));
  }

  function compter(pastille, texte, n) {
    if (!pastille) return;
    const court = n > 99 ? '99+' : String(n);
    pastille.hidden = !n;
    if (pastille.textContent !== court) pastille.textContent = court;
    const phrase = n ? T(n === 1 ? '1 message non lu' : court + ' messages non lus') : '';
    if (texte && texte.textContent !== phrase) texte.textContent = phrase;
  }

  // Drupal peut ajouter le rail et le fil à deux moments différents (rendu différé).
  let filAffiche = null;
  let suiviInstalle = false;

  /** Une seule interrogation à la fois, suspendue en arrière-plan et relancée au retour. */
  function suivreActivite() {
    if (suiviInstalle) return;
    suiviInstalle = true;
    let minuteur;
    let enCours = false;
    function programmer() {
      window.clearTimeout(minuteur);
      if (!document.hidden) minuteur = window.setTimeout(interroger, filAffiche?.fil.isConnected ? 4000 : 6000);
    }
    async function interroger() {
      window.clearTimeout(minuteur);
      if (document.hidden || enCours) return;
      enCours = true;
      try {
        if (filAffiche?.fil.isConnected) {
          await actualiser(filAffiche, false);
        }
        else if (reglages().activite) {
          const reponse = await fetch(reglages().activite, {cache: 'no-store', credentials: 'same-origin'});
          if (reponse.ok) {
            const donnees = await reponse.json();
            if (donnees.nonlus && !filAffiche?.fil.isConnected) pastilles(donnees.nonlus);
          }
        }
      }
      catch (e) { /* Une interruption conserve le dernier état connu jusqu’à la prochaine réponse. */ }
      finally {
        enCours = false;
        programmer();
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) window.clearTimeout(minuteur);
      else interroger();
    });
    window.addEventListener('pageshow', (event) => { if (event.persisted) interroger(); });
    programmer();
  }

  async function actualiser(etat, force, avant = 0) {
    if (!force && (etat.historique || etat.q)) return;
    if (document.hidden && !force) return;
    const r = reglages();
    const requete = ++etat.sequence;
    const url = new URL(r.flux, window.location.origin);
    url.searchParams.set('salon', r.salon);
    url.searchParams.set('sujet', r.sujet || 0);
    if (r.canal) url.searchParams.set('canal', r.canal);
    if (etat.q) url.searchParams.set('q', etat.q);
    if (avant) url.searchParams.set('avant', avant);
    url.searchParams.set('sig', force ? '' : etat.sig);
    try {
      const reponse = await fetch(url, {cache: 'no-store', credentials: 'same-origin'});
      if (!reponse.ok) throw new Error();
      const donnees = await reponse.json();
      if (requete !== etat.sequence) return;
      if (donnees.messages) {
        etat.sig = donnees.sig;
        const hauteur = etat.fil.scrollHeight;
        const haut = etat.fil.scrollTop;
        etat.messages = avant ? donnees.messages.concat(etat.messages) : donnees.messages;
        etat.avant.hidden = donnees.messages.length < 80;
        etat.recent.hidden = !(etat.q || avant);
        dessiner(etat, etat.messages);
        if (avant) etat.fil.scrollTop = haut + etat.fil.scrollHeight - hauteur;
      }
      pastilles(donnees.nonlus || {});
      etat.etat.textContent = '';
    }
    catch (e) {
      if (requete !== etat.sequence) return;
      etat.etat.textContent = 'Connexion interrompue : nouvelle tentative automatique.';
    }
  }

  function explorerFil(etat, r) {
    const champ = document.querySelector('[data-chercher]');
    etat.avant = document.querySelector('[data-avant]');
    etat.recent = document.querySelector('[data-recent]');
    etat.messages = r.messages || [];
    etat.avant.hidden = etat.messages.length < 80;
    const ouvrir = () => {
      etat.historique = false;
      etat.q = champ?.value.trim() || '';
      etat.premier = true;
      actualiser(etat, true);
    };
    etat.retour = () => {
      if (champ) champ.value = '';
      etat.q = '';
      etat.historique = false;
    };
    etat.avant.addEventListener('click', async () => {
      etat.historique = true;
      etat.avant.disabled = true;
      etat.recent.hidden = false;
      try { await actualiser(etat, true, etat.messages[0]?.id || 0); }
      finally { etat.avant.disabled = false; }
    });
    let delai;
    etat.recent.addEventListener('click', () => { clearTimeout(delai); etat.retour(); ouvrir(); });
    if (!champ) return;
    champ.addEventListener('input', () => {
      clearTimeout(delai);
      delai = setTimeout(ouvrir, 350);
    });
    // La recherche reste repliée derrière une loupe dans l’en-tête ; elle s’ouvre au clic et se referme avec Échap.
    const bascule = document.querySelector('[data-ouvrir-recherche]');
    const zone = champ.closest('.salons-chercher');
    const afficher = oui => {
      if (zone) zone.hidden = !oui;
      bascule?.setAttribute('aria-expanded', String(oui));
    };
    const fermer = () => {
      const active = champ.value.trim() !== '' || etat.q;
      afficher(false);
      if (active) { clearTimeout(delai); etat.retour(); etat.recent.hidden = true; ouvrir(); }
      bascule?.focus();
    };
    bascule?.addEventListener('click', () => {
      if (zone?.hidden) { afficher(true); champ.focus(); }
      else fermer();
    });
    etat.recent.addEventListener('click', () => afficher(false));
    champ.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); fermer(); }
    });
    champ.value = new URLSearchParams(location.search).get('recherche') || '';
    if (champ.value) { afficher(true); ouvrir(); }
  }

  function proposerMentions(form, zone) {
    const liste = form.querySelector('[data-mentions]');
    const bouton = form.querySelector('[data-mention]');
    if (!liste || !bouton) return;
    bouton.addEventListener('click', () => {
      const prefixe = zone.value.slice(0, zone.selectionStart);
      zone.setRangeText(prefixe && !/\s$/.test(prefixe) ? ' @' : '@', zone.selectionStart, zone.selectionEnd, 'end');
      zone.focus();
      zone.dispatchEvent(new Event('input'));
    });
    zone.addEventListener('input', () => {
      const saisie = zone.value.slice(0, zone.selectionStart).match(/(?:^|\s)@([^@\n]{0,60})$/);
      liste.replaceChildren();
      if (saisie) {
        const fin = zone.selectionStart;
        const noms = (reglages().mentions || []).filter(n => n.toLowerCase().includes(saisie[1].toLowerCase()));
        for (const nom of noms.slice(0, 7)) {
          const choix = el('button', 'salons-bouton', '@' + nom);
          choix.type = 'button';
          choix.addEventListener('click', () => {
            zone.setRangeText('@' + nom + ' ', fin - saisie[1].length - 1, fin, 'end');
            liste.hidden = true;
            zone.focus();
          });
          liste.append(choix);
        }
      }
      liste.hidden = !liste.childElementCount;
    });
    zone.addEventListener('keydown', e => { if (e.key === 'Escape') liste.hidden = true; });
  }

  async function reagir(id, rang, etat) {
    try {
      await agir('reagir', {message: id, rang: rang});
      actualiser(etat, true);
    }
    catch (e) { signaler(etat, e.message); }
  }

  /**
   * Zone de saisie : Entrée envoie, Maj+Entrée va à la ligne, la zone grandit avec le texte.
   * Fichiers choisis (trombone), glissés sur la scène ou collés : un envoi par fichier, le texte part avec le premier.
   * En cas d'échec, les fichiers pas encore envoyés restent dans la liste.
   */
  function brancherComposer(form, etat) {
    const zone = form.querySelector('textarea');
    proposerMentions(form, zone);
    const choix = form.querySelector('[data-joindre]');
    const liste = form.querySelector('[data-pieces]');
    const progres = form.querySelector('[data-envoi]');
    etat.pieces = [];
    const grandir = () => { zone.style.height = 'auto'; zone.style.height = Math.min(zone.scrollHeight, 220) + 'px'; };
    const montrer = () => {
      liste.replaceChildren(...etat.pieces.map((f, i) => {
        const li = el('li', 'salons-piece');
        if (/^image\//.test(f.type)) {
          const img = el('img');
          img.alt = '';
          img.src = URL.createObjectURL(f);
          img.addEventListener('load', () => URL.revokeObjectURL(img.src), {once: true});
          li.append(img);
        }
        else {
          li.append(el('span', 'salons-ext', extension(f.name).toUpperCase() || '?'));
        }
        const texte = el('span', 'salons-piece-texte');
        texte.append(el('strong', null, f.name), el('small', null, tailleLisible(f.size)));
        const retirer = el('button', 'salons-piece-retirer', '×');
        retirer.type = 'button';
        retirer.setAttribute('aria-label', 'Retirer ' + f.name);
        retirer.addEventListener('click', () => {
          etat.pieces.splice(i, 1);
          montrer();
          zone.focus();
        });
        li.append(texte, retirer);
        return li;
      }));
      liste.hidden = !etat.pieces.length;
    };
    etat.ajouter = (fichiers) => {
      const refuses = [];
      for (const f of fichiers) {
        const souci = refus(f);
        if (souci) refuses.push(souci);
        else if (etat.pieces.length >= PIECES_MAX) refuses.push(f.name + ' : ' + PIECES_MAX + ' fichiers au plus par envoi.');
        else etat.pieces.push(f);
      }
      if (refuses.length) signaler(etat, refuses.join(' '));
      montrer();
    };
    // Zone étroite (téléphone) : texte d'aide court, sinon coupé au milieu d'un mot.
    const aideLongue = zone.placeholder;
    const ajusterAide = () => { zone.placeholder = (zone.clientWidth && zone.clientWidth < 300 && zone.dataset.court) || aideLongue; };
    ajusterAide();
    window.addEventListener('resize', ajusterAide);
    zone.addEventListener('input', grandir);
    zone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit();
      }
    });
    // Coller une capture ou un fichier le joint ; coller du texte reste un collage normal.
    zone.addEventListener('paste', (e) => {
      const fichiers = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (!fichiers.length) return;
      e.preventDefault();
      etat.ajouter(fichiers.map(renommerCapture));
    });
    choix.addEventListener('change', () => {
      etat.ajouter(Array.from(choix.files));
      choix.value = '';
      zone.focus();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.classList.contains('envoi') || (!zone.value.trim() && !etat.pieces.length)) return;
      const bouton = form.querySelector('[type=submit]');
      bouton.disabled = true;
      form.classList.add('envoi');
      const total = Math.max(1, etat.pieces.length);
      let n = 0;
      let courant = null;
      try {
        do {
          courant = etat.pieces[0] || null;
          const donnees = new FormData(form);
          if (n > 0) donnees.set('texte', '');
          if (courant) donnees.append('fichier', courant);
          if (total > 1) progres.textContent = 'Envoi ' + (n + 1) + ' sur ' + total + '…';
          await agir('envoyer', donnees);
          n++;
          if (n === 1) {
            zone.value = '';
            form.querySelector('[data-mentions]').hidden = true;
            etat.retour();
            grandir();
          }
          if (courant) {
            etat.pieces.shift();
            montrer();
          }
        } while (etat.pieces.length);
        etat.premier = true;
      }
      catch (err) {
        signaler(etat, (courant ? courant.name + ' : ' : '') + err.message);
      }
      finally {
        progres.textContent = '';
        bouton.disabled = false;
        form.classList.remove('envoi');
        zone.focus();
        await actualiser(etat, true);
      }
    });
  }

  Drupal.behaviors.umrsSalons = {
    attach(context) {
      // Fil de messages et zone de saisie.
      for (const fil of once('umrs-fil', '[data-fil]', context)) {
        const r = reglages();
        const statut = el('span', 'salons-etat');
        statut.setAttribute('role', 'status');
        fil.after(statut);
        const form = document.querySelector('[data-composer]');
        const etat = {fil, sequence: 0, sig: r.sig, premier: true, colle: true, etat: statut, erreur: form ? form.querySelector('[data-erreur]') : null};
        dessiner(etat, r.messages || []);
        explorerFil(etat, r);
        // Changement de langue : les dates et les séparateurs du fil sont redessinés.
        document.addEventListener('umrs:langue', () => dessiner(etat, etat.messages || []));
        // Le fil reste collé en bas tant que la personne n'est pas remontée lire l'historique.
        fil.addEventListener('scroll', () => { etat.colle = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80; }, {passive: true});
        // Écrans tactiles (pas de survol) : toucher un message affiche ses outils (réagir, supprimer).
        fil.addEventListener('click', (e) => {
          if (e.target.closest('a, button')) return;
          const article = e.target.closest('.salons-message');
          for (const autre of fil.querySelectorAll('.outils-ouverts')) if (autre !== article) autre.classList.remove('outils-ouverts');
          if (article) article.classList.toggle('outils-ouverts');
        });
        if (form) {
          brancherComposer(form, etat);
          // Fichiers glissés sur la discussion : joints au message en cours.
          brancherDepot(fil.closest('.salons-scene'), (fichiers) => {
            etat.ajouter(fichiers.map(renommerCapture));
            form.querySelector('textarea').focus();
          });
        }
        filAffiche = etat;
        suivreActivite();
        if (form && window.matchMedia('(min-width: 900px)').matches) form.querySelector('textarea').focus();
      }

      // Boutons qui ouvrent une fenêtre (créer, inviter, nouveau sujet, réglages).
      for (const bouton of once('umrs-ouvrir', '[data-ouvrir]', context)) {
        bouton.addEventListener('click', () => {
          const d = document.getElementById('umrs-dialogue-' + bouton.dataset.ouvrir);
          if (d) {
            // Depuis une feuille du téléphone (créer un salon, nouvelle conversation), la feuille laisse la place.
            bouton.closest('dialog.feuille')?.close();
            d.showModal();
            d.querySelector('input:not([type=hidden]), textarea')?.focus();
          }
        });
      }
      for (const bouton of once('umrs-fermer', '[data-fermer]', context)) {
        bouton.addEventListener('click', () => bouton.closest('dialog').close());
      }
      // Une feuille se ferme aussi d’un geste hors de son contenu.
      for (const feuille of once('umrs-feuille', 'dialog.feuille', context)) {
        feuille.addEventListener('click', (event) => { if (event.target === feuille) feuille.close(); });
      }
      // Teintes des salons posées par le CSSOM : aucun attribut style dans les feuilles.
      for (const element of once('umrs-teinte', '[data-teinte]', context)) {
        if (/^#[0-9a-f]{3,8}$/i.test(element.dataset.teinte)) element.style.setProperty('--teinte', element.dataset.teinte);
      }
      for (const d of once('umrs-dialogue', 'dialog.salons-dialogue', context)) {
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
        d.addEventListener('close', fermerSelecteur);
      }

      // Boutons « émojis » : insèrent un émoji dans la zone de texte de leur formulaire.
      for (const bouton of once('umrs-emojis', '[data-emojis]', context)) {
        bouton.setAttribute('aria-expanded', 'false');
        bouton.setAttribute('aria-haspopup', 'dialog');
        bouton.addEventListener('click', (e) => {
          e.preventDefault();
          if (selecteur.boite && !selecteur.boite.hidden && selecteur.ancre === bouton) {
            fermerSelecteur();
            return;
          }
          ouvrirSelecteur(bouton, {mode: 'inserer', cible: bouton.closest('form').querySelector('textarea')});
        });
      }

      // Sur un salon, un fichier lâché à côté de la zone de dépôt ne doit pas remplacer la page (brouillon perdu).
      for (const page of once('umrs-depot-page', '.salons', context)) {
        for (const type of ['dragover', 'drop']) {
          window.addEventListener(type, (e) => { if (avecFichiers(e) && document.contains(page)) e.preventDefault(); });
        }
      }

      // Formulaires des fenêtres : envoi de l'action, puis ouverture de la page indiquée.
      for (const form of once('umrs-form', '[data-umrs-form]', context)) {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const erreur = form.querySelector('[data-erreur]');
          const bouton = form.querySelector('[type=submit]');
          bouton.disabled = true;
          erreur.textContent = '';
          try {
            const rep = await agir(form.dataset.umrsForm, new FormData(form));
            if (rep.url) window.location.href = rep.url;
            else window.location.reload();
          }
          catch (err) {
            erreur.textContent = err.message;
            bouton.disabled = false;
          }
        });
      }

      // Nouvelle conversation : liste des membres chargée à la première ouverture, nom de groupe dès deux personnes.
      for (const form of once('umrs-conversation', 'form[data-conversation]', context)) {
        const liste = form.querySelector('[data-personnes]');
        const champNom = form.querySelector('[data-nom-groupe]');
        let chargee = false;
        const charger = async () => {
          if (chargee) return;
          chargee = true;
          try {
            const rep = await agir('personnes', {liste: 1});
            liste.replaceChildren(...rep.personnes.map((p) => {
              const label = el('label');
              label.dataset.nom = p.nom.toLowerCase();
              const caseACocher = el('input');
              caseACocher.type = 'checkbox';
              caseACocher.name = 'uids[]';
              caseACocher.value = p.uid;
              const avatar = el('span', 'salons-avatar', p.initiales);
              avatar.setAttribute('aria-hidden', 'true');
              avatar.style.setProperty('--teinte', p.couleur);
              label.append(caseACocher, avatar, document.createTextNode(p.nom));
              return label;
            }));
            if (!rep.personnes.length) liste.replaceChildren(el('p', null, 'Aucun autre membre pour le moment.'));
          }
          catch (err) {
            chargee = false;
            liste.replaceChildren(el('p', 'salons-erreur', err.message));
          }
        };
        for (const bouton of document.querySelectorAll('[data-ouvrir="conversation"]')) bouton.addEventListener('click', charger);
        form.addEventListener('change', () => {
          const n = form.querySelectorAll('input[name="uids[]"]:checked').length;
          champNom.hidden = n < 2;
          form.querySelector('[data-ouvrir-conversation]').textContent = n < 2 ? 'Ouvrir la conversation' : 'Créer le groupe (' + (n + 1) + ' personnes)';
        });
      }

      // « Écrire en privé » à côté d'un membre : ouvre (ou retrouve) la conversation à deux.
      for (const bouton of once('umrs-ecrire-a', '[data-ecrire-a]', context)) {
        bouton.addEventListener('click', async () => {
          bouton.disabled = true;
          try {
            const donnees = new FormData();
            donnees.append('uids[]', bouton.dataset.ecrireA);
            const rep = await agir('conversation', donnees);
            window.location.href = rep.url;
          }
          catch (err) {
            bouton.disabled = false;
            window.alert(err.message);
          }
        });
      }

      // Filtre de la liste des personnes à inviter.
      for (const champ of once('umrs-filtre', '[data-filtre]', context)) {
        champ.addEventListener('input', () => {
          const q = champ.value.trim().toLowerCase();
          for (const l of champ.closest('form').querySelectorAll('[data-nom]')) l.hidden = q && !l.dataset.nom.includes(q);
        });
      }

      // Rejoindre, quitter, supprimer un salon.
      for (const bouton of once('umrs-action', '[data-umrs-action]', context)) {
        bouton.addEventListener('click', async () => {
          if (bouton.dataset.confirmer && !window.confirm(T(bouton.dataset.confirmer))) return;
          bouton.disabled = true;
          try {
            const rep = await agir(bouton.dataset.umrsAction, {salon: bouton.dataset.salon, canal: bouton.dataset.canal || 0});
            if (rep.url) window.location.href = rep.url;
            else window.location.reload();
          }
          catch (err) {
            window.alert(err.message);
            bouton.disabled = false;
          }
        });
      }

      // Vue « fichiers » : partager un ou plusieurs fichiers sans message (bouton ou glisser-déposer).
      for (const champ of once('umrs-envoi-direct', '[data-envoi-direct]', context)) {
        const scene = champ.closest('.salons-scene');
        const erreur = scene.querySelector('.salons-defile [data-erreur]');
        const partager = async (fichiers) => {
          const soucis = [];
          let envoyes = 0;
          erreur.textContent = fichiers.length > 1 ? 'Envoi de ' + fichiers.length + ' fichiers…' : '';
          for (const f of fichiers) {
            const souci = refus(f);
            if (souci) {
              soucis.push(souci);
              continue;
            }
            const donnees = new FormData();
            donnees.append('salon', champ.dataset.salon);
            donnees.append('fichier', f);
            try {
              await agir('envoyer', donnees);
              envoyes++;
            }
            catch (err) {
              soucis.push(f.name + ' : ' + err.message);
            }
          }
          if (!soucis.length) {
            window.location.reload();
            return;
          }
          erreur.textContent = soucis.join(' ') + (envoyes ? ' Les autres fichiers sont partagés : rechargez la page pour les voir.' : '');
        };
        champ.addEventListener('change', () => {
          const fichiers = Array.from(champ.files);
          champ.value = '';
          if (fichiers.length) partager(fichiers);
        });
        brancherDepot(scene, (fichiers) => partager(fichiers.map(renommerCapture)));
      }

      for (const rail of once('umrs-rail', '.rail', context)) {
        titreActivite(Boolean(rail.querySelector('.rail-pastille')));
        suivreActivite();
        if (window.matchMedia('(hover: hover)').matches) bulles(rail);
      }

      // Déplacer le focus avec le tiroir : les canaux précèdent le bouton dans le DOM.
      for (const salons of once('umrs-tiroir', '.salons', context)) {
        const ouvrir = salons.querySelector('.salons-menu');
        const fermer = salons.querySelector('.salons-fermer-canaux');
        const afficher = (visible) => {
          salons.classList.toggle('canaux-ouverts', visible);
          ouvrir.setAttribute('aria-expanded', String(visible));
        };
        ouvrir.addEventListener('click', (event) => {
          event.stopPropagation();
          afficher(true);
          fermer.focus();
        });
        const revenir = () => {
          afficher(false);
          ouvrir.focus();
        };
        fermer.addEventListener('click', revenir);
        salons.addEventListener('keydown', (event) => {
          if (event.key === 'Escape' && salons.classList.contains('canaux-ouverts') && !salons.querySelector('dialog[open]')) {
            revenir();
          }
        });
        salons.querySelector('.salons-scene').addEventListener('click', () => afficher(false));
      }

      // Un salon privé vient d'être créé : proposer aussitôt d'inviter.
      if (context === document && new URLSearchParams(window.location.search).get('inviter')) {
        const adresse = new URL(window.location.href);
        adresse.searchParams.delete('inviter');
        window.history.replaceState(null, '', adresse);
        document.getElementById('umrs-dialogue-inviter')?.showModal();
      }
    },
  };
})(Drupal, drupalSettings, once);
