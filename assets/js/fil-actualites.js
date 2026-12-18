/* Calendrier, édition et ruban communs au site public et à Drupal. */
window.UMRSFilActualites = (() => {
  'use strict';
  const ZONE = 'Europe/Paris';
  const ROTATION = 9000;
  const paris = new Intl.DateTimeFormat('sv-SE', {timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit'});
  const heure = new Intl.DateTimeFormat('fr-FR', {timeZone: ZONE, hour: '2-digit', minute: '2-digit'});
  const site = 'https://umrs1144.fr/';

  function titreAffiche(item) {
    return item.type === 'Félicitations' ? item.titre + ' 🎉' : item.titre;
  }

  /** Installe le calendrier et le ruban sur une page publique ou sur l’intranet. */
  function installer(racine, preparerEdition, english = false) {
    const locale = english ? 'en-GB' : 'fr-FR';
    const dateLongue = new Intl.DateTimeFormat(locale, {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
    const moisLong = new Intl.DateTimeFormat(locale, {timeZone: 'UTC', month: 'long', year: 'numeric'});
    const cadences = english ? {hebdomadaire: 'Weekly', quinzaine: 'Fortnightly', mensuelle: 'Monthly'} : {hebdomadaire: 'Chaque semaine', quinzaine: 'Toutes les deux semaines', mensuelle: 'Chaque mois'};
    const categories = {Agenda: 'Event', 'Actualité': 'News', Soutenance: 'PhD defence', 'Félicitations': 'Congratulations'};
    const champ = nom => racine.querySelector('[data-actu="' + nom + '"]');
    const edition = champ('edition');
    const modele = edition.cloneNode(true);
    const mesures = champ('mesures');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let etat = preparerEdition(Date.now());
    let filtre = '', id = null, mois = etat.jour.slice(0, 7);
    let moisCalcule = mois;
    let pause = media.matches, survol = false, lienActif = false;
    let minuterie, sortie, versionCalendrier = '', versionRuban = '', versionMesures = '', editionAffichee = '';
    let prochainTitre = Date.now() + ROTATION;
    let termine = false;
    const ecoutes = new AbortController();
    const options = {signal: ecoutes.signal};
    const gele = () => pause || survol || lienActif || media.matches;
    const liste = () => filtre ? etat.calendrier.filter(item => item.jour.startsWith(filtre)) : etat.fil;

    /** Le titre affiché et les sujets de mesure utilisent strictement le même rendu. */
    function remplirArticle(article, item) {
      const element = nom => article.querySelector('[data-actu="' + nom + '"]');
      const type = item?.type || 'Agenda';
      element('type').textContent = [english ? (categories[type] || type) : type, cadences[item?.recurrence?.frequence]].filter(Boolean).join(' · ');
      element('titre').textContent = item ? titreAffiche(item) : (filtre ? (english ? 'No updates this month' : 'Aucune actualité ce mois-ci') : (racine.dataset.vide || 'Aucune annonce récente'));
      for (const [nom, contenu] of [['detail', item?.texte], ['lieu', item?.lieu]]) {
        const paragraphe = element(nom);
        paragraphe.textContent = contenu || '';
        paragraphe.hidden = !contenu;
      }
      const date = element('date');
      date.hidden = !item;
      if (item?.anneeArticle) {
        date.dateTime = item.anneeArticle;
        date.textContent = (english ? 'Published in ' : 'Article de ') + item.anneeArticle;
      } else if (item) {
        date.dateTime = item.horaire ? new Date(item.horaire).toISOString() : item.jour;
        date.textContent = dateLongue.format(Date.parse(item.jour + 'T12:00:00Z')) + ((item.heureLocale || item.horaire) ? ' · ' + (item.heureLocale || heure.format(item.horaire)).replace(':', english ? ':' : ' h ') + (english ? ' (Paris)' : '') : '');
      }
      const source = element('source');
      const destination = new URL(item?.url || site + 'actualites.html', site);
      source.href = ['https:', 'http:'].includes(destination.protocol) ? destination.href : site + 'actualites.html';
      source.textContent = item?.lien || (english ? 'View news' : 'Voir les actualités');
      const memePage = !destination.hash && destination.origin === location.origin && destination.pathname === location.pathname;
      source.hidden = (item ? !item.url : Boolean(racine.dataset.vide)) || memePage;
    }

    /** Les éditions superposées donnent à la grille sa hauteur intrinsèque, même après redimensionnement. */
    function dimensionner() {
      const signature = JSON.stringify(etat.fil.map(item => [item.id, item.type]));
      if (versionMesures === signature) return;
      versionMesures = signature;
      const fragment = document.createDocumentFragment();
      for (const item of etat.fil) {
        const copie = modele.cloneNode(true);
        remplirArticle(copie, item);
        for (const element of [copie, ...copie.querySelectorAll('[data-actu], [id]')]) {
          element.removeAttribute('data-actu');
          element.removeAttribute('id');
        }
        fragment.append(copie);
      }
      mesures.replaceChildren(fragment);
    }

    function afficherCalendrier(jourSelectionne) {
      const marques = new Map();
      for (const item of etat.calendrier) {
        if (item.jour.startsWith(mois)) marques.set(item.jour, (marques.get(item.jour) || 0) + 1);
      }
      const grille = champ('jours');
      const signature = JSON.stringify([mois, etat.jour, [...marques]]);
      if (signature === versionCalendrier) {
        const ancienne = grille.querySelector('.selected');
        const nouvelle = jourSelectionne && grille.querySelector('[data-jour="' + jourSelectionne + '"]');
        if (ancienne && ancienne !== nouvelle) {
          ancienne.classList.remove('selected');
          ancienne.setAttribute('aria-pressed', 'false');
        }
        if (nouvelle) {
          nouvelle.classList.add('selected');
          nouvelle.setAttribute('aria-pressed', String(filtre === jourSelectionne));
        }
        return;
      }
      versionCalendrier = signature;
      const ancienFocus = grille.contains(document.activeElement) && document.activeElement.dataset.jour;
      const premier = new Date(mois + '-01T12:00:00Z');
      const total = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0)).getUTCDate();
      champ('mois').textContent = moisLong.format(premier);
      const fragment = document.createDocumentFragment();
      for (let n = 1; n <= total; n++) {
        const date = mois + '-' + String(n).padStart(2, '0');
        const nombre = marques.get(date) || 0;
        const cellule = document.createElement(nombre ? 'button' : 'span');
        cellule.textContent = n;
        if (n === 1) cellule.style.gridColumnStart = (premier.getUTCDay() + 6) % 7 + 1;
        cellule.classList.toggle('selected', date === jourSelectionne);
        cellule.classList.toggle('today', date === etat.jour);
        if (date === etat.jour) cellule.setAttribute('aria-current', 'date');
        if (nombre) {
          cellule.type = 'button';
          cellule.dataset.jour = date;
          cellule.classList.add('marked');
          cellule.setAttribute('aria-label', dateLongue.format(Date.parse(date + 'T12:00:00Z')) + ', ' + nombre + (english ? (nombre > 1 ? ' updates' : ' update') : (nombre > 1 ? ' actualités' : ' actualité')));
          cellule.setAttribute('aria-pressed', String(filtre === date));
        }
        fragment.append(cellule);
      }
      grille.replaceChildren(fragment);
      if (ancienFocus) grille.querySelector('[data-jour="' + ancienFocus + '"]')?.focus({preventScroll: true});
    }

    function afficherRuban(items, courant) {
      const titres = [...new Set(items.map(titreAffiche))];
      const ruban = champ('ruban');
      // L’intranet n’a pas de ruban : une seule chose bouge à la fois, l’édition.
      if (!ruban) return;
      ruban.hidden = titres.length < 2;
      if (ruban.hidden) return;
      const piste = champ('piste');
      const largeur = piste.parentElement.clientWidth;
      const suivants = courant ? titres.filter(titre => titre !== titreAffiche(courant)) : titres;
      const signature = JSON.stringify([suivants, largeur]);
      if (signature === versionRuban) return;
      versionRuban = signature;
      const segment = document.createElement('div');
      segment.className = 'actu-segment';
      for (const titre of suivants) {
        const texte = document.createElement('span');
        texte.textContent = titre;
        segment.append(texte);
      }
      piste.replaceChildren(segment);
      // Même avec peu d’actualités, le raccord du ruban reste entièrement rempli.
      const largeurSerie = segment.getBoundingClientRect().width;
      if (largeurSerie > 0) {
        const originaux = [...segment.children];
        for (let i = 1; i < Math.ceil(largeur / largeurSerie); i++) {
          segment.append(...originaux.map(element => element.cloneNode(true)));
        }
        piste.style.setProperty('--duree-ruban', Math.max(12, segment.getBoundingClientRect().width / 42) + 's');
      }
      piste.append(segment.cloneNode(true));
    }

    function afficher(animer = false) {
      mois = filtre ? filtre.slice(0, 7) : etat.jour.slice(0, 7);
      if (moisCalcule !== mois) {
        etat = preparerEdition(Date.now(), mois);
        moisCalcule = mois;
      }
      dimensionner();
      const items = liste();
      let index = items.findIndex(item => item.id === id);
      if (index < 0) index = 0;
      const item = items[index];
      id = item?.id || null;
      // L’agenda scientifique suit le mois de la séance, sauf en navigation manuelle.
      if (!filtre && item && racine.hasAttribute('data-suivre-mois')) mois = item.jour.slice(0, 7);
      afficherCalendrier(item?.jour);
      const cle = item ? item.id + '|' + item.type : 'vide|' + filtre;
      if (editionAffichee !== cle) {
        editionAffichee = cle;
        remplirArticle(edition, item);
        if (animer && !media.matches && edition.animate) {
          edition.getAnimations().forEach(animation => animation.cancel());
          edition.animate([{opacity: .2, transform: 'translateX(18px)'}, {opacity: 1, transform: 'translateX(0)'}], {duration: 380, easing: 'ease-out'});
        }
      }
      champ('precedent').disabled = items.length < 2;
      champ('suivant').disabled = items.length < 2;
      champ('pause').disabled = media.matches || (items.length < 2 && !filtre);
      champ('pause').hidden = media.matches;
      const libelle = pause ? (english ? 'Resume' : 'Reprendre') : 'Pause';
      (champ('pause-texte') || champ('pause')).textContent = libelle;
      champ('pause').setAttribute('aria-label', english ? (pause ? 'Resume rotation' : 'Pause rotation') : (pause ? 'Reprendre le défilement' : 'Mettre le défilement en pause'));
      champ('position').textContent = items.length ? (index + 1) + ' / ' + items.length : '';
      champ('toutes').hidden = !filtre;
      const prochain = champ('prochain');
      if (prochain) prochain.hidden = !etat.prochain || etat.prochain.jour.startsWith(mois);
      racine.dataset.pause = String(gele());
      afficherRuban(items, item);
    }

    function avancer(pas) {
      const items = liste();
      if (items.length > 1) {
        const index = items.findIndex(item => item.id === id);
        id = items[(index + pas + items.length) % items.length].id;
        afficher(true);
      }
    }

    /** Une seule minuterie attend le prochain changement utile (sujet, séance ou minuit). */
    function programmer() {
      clearTimeout(minuterie);
      sortie?.cancel();
      if (document.hidden || termine) return;
      const defile = !gele() && liste().length > 1;
      const echeance = defile ? Math.min(prochainTitre, etat.revision) : etat.revision;
      // Le titre finit de sortir au moment où son successeur entre. Une pause annule la sortie.
      if (defile && echeance === prochainTitre && edition.animate) {
        sortie = edition.animate(
          [{opacity: 1, transform: 'translateX(0)'}, {opacity: 0, transform: 'translateX(-14px)'}],
          {delay: Math.max(0, echeance - Date.now() - 180), duration: 180, easing: 'ease-in', fill: 'forwards'}
        );
      }
      minuterie = window.setTimeout(reveiller, Math.max(20, echeance - Date.now()));
    }

    function reveiller() {
      const maintenant = Date.now();
      if (maintenant >= etat.revision || paris.format(maintenant) !== etat.jour) {
        etat = preparerEdition(maintenant, filtre ? mois : undefined);
        moisCalcule = filtre ? mois : etat.jour.slice(0, 7);
        afficher();
      }
      // Une mise à jour de l’heure ne doit pas repousser la rotation en cours.
      if (maintenant >= prochainTitre) {
        if (!gele()) avancer(1);
        prochainTitre = maintenant + ROTATION;
      }
      programmer();
    }

    function commande(nom, action) {
      champ(nom).addEventListener('click', () => {
        action();
        prochainTitre = Date.now() + ROTATION;
        afficher(true);
        programmer();
      }, options);
    }

    for (const [nom, pas] of [['precedent', -1], ['suivant', 1]]) {
      commande(nom, () => { pause = true; avancer(pas); });
    }
    for (const [nom, pas] of [['mois-avant', -1], ['mois-apres', 1]]) {
      commande(nom, () => {
        pause = true;
        const date = new Date(mois + '-01T12:00:00Z');
        date.setUTCMonth(date.getUTCMonth() + pas);
        filtre = mois = date.toISOString().slice(0, 7);
        id = null;
      });
    }
    commande('pause', () => { pause = !pause; if (!pause) filtre = ''; });
    if (champ('prochain')) commande('prochain', () => {
      if (!etat.prochain) return;
      filtre = etat.prochain.jour;
      mois = filtre.slice(0, 7);
      id = etat.prochain.id;
      pause = true;
    });
    commande('toutes', () => { filtre = ''; id = null; pause = true; });
    champ('jours').addEventListener('click', event => {
      const jour = event.target.closest('button[data-jour]')?.dataset.jour;
      if (!jour) return;
      filtre = jour; id = null; pause = true;
      afficher(true); programmer();
    }, options);

    function reprendreHorloge() {
      racine.dataset.pause = String(gele());
      prochainTitre = Date.now() + ROTATION;
      programmer();
    }
    racine.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { survol = true; reprendreHorloge(); } }, options);
    racine.addEventListener('pointerleave', () => { survol = false; reprendreHorloge(); }, options);
    champ('source').addEventListener('focus', () => { lienActif = true; reprendreHorloge(); }, options);
    champ('source').addEventListener('blur', () => { lienActif = false; reprendreHorloge(); }, options);
    media.addEventListener('change', () => { pause = media.matches; afficher(); reprendreHorloge(); }, options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) programmer(); else reveiller(); }, options);
    window.addEventListener('pageshow', e => { if (e.persisted) reveiller(); }, options);
    afficher();
    racine.hidden = false;
    const taille = new ResizeObserver(() => {
      if (!termine) afficherRuban(liste(), liste().find(item => item.id === id));
    });
    if (champ('piste')) taille.observe(champ('piste').parentElement);
    programmer();
    return () => { termine = true; taille.disconnect(); programmer(); ecoutes.abort(); };
  }

  return {installer};
})();
