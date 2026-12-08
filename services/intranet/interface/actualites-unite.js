/* Fil d'actualité de l'intranet. Les dates éditoriales sont celles de Paris,
   quel que soit le fuseau de l'appareil du membre. */
(() => {
  'use strict';

  const ZONE = 'Europe/Paris';
  const JOUR = 86400000;
  const ROTATION = 9000;
  const JOURS_FELICITATIONS = 7;
  const JOURS_PUBLICATION = 90;
  const paris = new Intl.DateTimeFormat('sv-SE', {timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit'});
  const heure = new Intl.DateTimeFormat('fr-FR', {timeZone: ZONE, hour: '2-digit', minute: '2-digit'});
  const dateLongue = new Intl.DateTimeFormat('fr-FR', {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const moisLong = new Intl.DateTimeFormat('fr-FR', {timeZone: 'UTC', month: 'long', year: 'numeric'});
  const site = 'https://umrs1144.fr/';

  /** Les calculs sur les dates civiles restent corrects pour des journées de 23 ou 25 heures. */
  function decalerJour(jour, nombre) {
    return new Date(Date.parse(jour + 'T00:00:00Z') + nombre * JOUR).toISOString().slice(0, 10);
  }

  function prochainMinuit(jour) {
    // À 00 h UTC, Paris est déjà le lendemain à 01 h ou 02 h locales.
    const utc = Date.parse(decalerJour(jour, 1) + 'T00:00:00Z');
    return utc - Number(heure.format(utc).slice(0, 2)) * 3600000;
  }

  /** Lie une confirmation à son horaire sans confondre des homonymes à des dates différentes. */
  function cleSoutenance(jour, nom) {
    return jour + '|' + (nom || '').normalize('NFC').trim().toLocaleLowerCase('fr');
  }

  /** Entrelace les rubriques pour qu'une longue série de séminaires ne masque pas les prix. */
  function alterner(rubriques) {
    const resultat = [];
    const taille = Math.max(0, ...rubriques.map(liste => liste.length));
    for (let rang = 0; rang < taille; rang++) {
      for (const liste of rubriques) if (rang < liste.length) resultat.push(liste[rang]);
    }
    return resultat;
  }

  /** Une ligne d'agenda annonce une soutenance. Seul le registre des soutenances
      effectivement confirmées permet ensuite d'afficher des félicitations. */
  function preparer(donnees, maintenant) {
    const jour = paris.format(maintenant);
    let revision = prochainMinuit(jour);
    const calendrier = [];
    const annonces = [], felicitations = [], rendezVous = [], prix = [], articles = [];
    const vieUnite = [];
    const horaires = new Map();
    const remplaces = new Set();

    for (const evenement of donnees.evenements) {
      if (evenement.type === 'soutenance') {
        horaires.set(cleSoutenance(paris.format(Date.parse(evenement.date)), evenement.nom), evenement);
      }
    }
    for (const these of donnees.soutenances) {
      if (these.date > jour) continue;
      const cle = cleSoutenance(these.date, these.nom);
      const seance = horaires.get(cle);
      const debut = seance ? Date.parse(seance.date) : null;
      // Sans horaire connu, ne jamais féliciter avant la fin de la journée de soutenance.
      if (debut !== null ? maintenant < debut : these.date === jour) continue;
      const recente = jour <= decalerJour(these.date, JOURS_FELICITATIONS);
      const item = {
        id: 'these|' + cle, jour: these.date, horaire: null,
        type: recente ? 'Félicitations' : 'Soutenance',
        titre: recente ? 'Félicitations à ' + these.nom + ' pour sa soutenance !' : 'Soutenance de ' + these.nom,
        texte: these.titre, lieu: '', url: site + 'theses.html', lien: 'Voir les thèses',
      };
      calendrier.push(item);
      if (recente) felicitations.push(item);
      remplaces.add(cle);
    }

    for (const evenement of donnees.evenements) {
      const debut = Date.parse(evenement.date);
      const jourEvenement = paris.format(debut);
      if (evenement.type === 'soutenance' && remplaces.has(cleSoutenance(jourEvenement, evenement.nom))) continue;
      const soutenance = evenement.type === 'soutenance';
      const item = {
        id: evenement.date + '|' + evenement.titre, jour: jourEvenement, horaire: debut,
        type: soutenance ? 'Soutenance' : 'Agenda',
        titre: evenement.titre, texte: evenement.texte, lieu: evenement.lieu,
        url: site + (soutenance ? 'theses.html' : 'actualites.html'),
        lien: soutenance ? 'Voir les thèses' : 'Voir les actualités',
      };
      calendrier.push(item);
      if (debut > maintenant) {
        (soutenance ? annonces : rendezVous).push(item);
        revision = Math.min(revision, debut);
      }
    }

    // Ces rendez-vous internes ont une date civile et restent à la une tout le jour indiqué.
    for (const evenement of donnees.vieUnite || []) {
      const item = {
        id: 'unite|' + evenement.date + '|' + evenement.titre,
        jour: evenement.date, horaire: null, type: 'Vie de l’unité',
        titre: evenement.titre, texte: evenement.texte,
      };
      calendrier.push(item);
      if (item.jour >= jour) vieUnite.push(item);
    }
    vieUnite.sort((a, b) => a.jour.localeCompare(b.jour));

    const depuis = decalerJour(jour, -JOURS_PUBLICATION);
    for (const publication of donnees.actualites) {
      if (publication.date > jour) continue;
      const distinction = publication.type === 'prix';
      const item = {
        id: publication.url + '|' + publication.titre, jour: publication.date, horaire: null,
        type: distinction ? 'Distinction' : 'Actualité',
        titre: publication.titre, texte: publication.texte, lieu: '',
        url: publication.url, lien: 'Lire l’actualité',
      };
      calendrier.push(item);
      if (distinction) prix.push(item);
      else if (publication.date >= depuis) articles.push(item);
    }

    const parRecence = (a, b) => b.jour.localeCompare(a.jour);
    annonces.sort((a, b) => a.horaire - b.horaire);
    rendezVous.sort((a, b) => a.horaire - b.horaire);
    felicitations.sort(parRecence);
    // La dernière distinction reste consultable, sa date complète accompagne le titre.
    const distinctions = prix.sort(parRecence).filter((item, index) => !index || item.jour >= depuis).slice(0, 3);
    const fil = alterner([vieUnite, annonces, felicitations, distinctions, rendezVous, articles.sort(parRecence).slice(0, 3)]);
    calendrier.sort((a, b) => a.jour.localeCompare(b.jour) || (a.horaire || 0) - (b.horaire || 0));
    return {jour, revision, fil, calendrier};
  }

  // Le test Node utilise exactement la sélection appelée par Drupal.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {preparer, decalerJour, prochainMinuit};
    return;
  }

  /** Installe une édition sur un bloc Drupal ; chaque contrôle est un bouton natif. */
  function installer(racine, donnees) {
    const champ = nom => racine.querySelector('[data-actu="' + nom + '"]');
    const edition = champ('edition');
    const modele = edition.cloneNode(true);
    const mesures = champ('mesures');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let etat = preparer(donnees, Date.now());
    let filtre = '', id = null, mois = etat.jour.slice(0, 7);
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
      element('type').textContent = item?.type || 'Agenda';
      element('titre').textContent = item?.titre || (filtre ? 'Aucune actualité ce mois-ci' : 'Aucune annonce récente');
      for (const [nom, contenu] of [['detail', item?.texte], ['lieu', item?.lieu]]) {
        const paragraphe = element(nom);
        paragraphe.textContent = contenu || '';
        paragraphe.hidden = !contenu;
      }
      const date = element('date');
      date.hidden = !item;
      if (item) {
        date.dateTime = item.horaire ? new Date(item.horaire).toISOString() : item.jour;
        date.textContent = dateLongue.format(Date.parse(item.jour + 'T12:00:00Z')) + (item.horaire ? ' · ' + heure.format(item.horaire).replace(':', ' h ') : '');
      }
      const source = element('source');
      const destination = new URL(item?.url || site + 'actualites.html', site);
      source.href = ['https:', 'http:'].includes(destination.protocol) ? destination.href : site + 'actualites.html';
      source.textContent = item?.lien || 'Voir les actualités';
      source.hidden = Boolean(item && !item.url);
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
          cellule.setAttribute('aria-label', dateLongue.format(Date.parse(date + 'T12:00:00Z')) + ', ' + nombre + (nombre > 1 ? ' actualités' : ' actualité'));
          cellule.setAttribute('aria-pressed', String(filtre === date));
        }
        fragment.append(cellule);
      }
      grille.replaceChildren(fragment);
      if (ancienFocus) grille.querySelector('[data-jour="' + ancienFocus + '"]')?.focus({preventScroll: true});
    }

    function afficherRuban(items, courant) {
      const titres = [...new Set(items.map(item => item.titre))];
      const signature = JSON.stringify(titres);
      const piste = champ('piste');
      if (signature !== versionRuban) {
        versionRuban = signature;
        const segment = document.createElement('div');
        segment.className = 'actu-segment';
        for (const titre of titres) {
          const texte = document.createElement('span');
          texte.textContent = titre;
          segment.append(texte);
        }
        piste.replaceChildren(segment, segment.cloneNode(true));
      }
      for (const texte of piste.querySelectorAll('.actu-segment > span')) {
        texte.hidden = texte.textContent === courant?.titre;
      }
      champ('ruban').hidden = titres.length < 2;
    }

    function afficher(animer = false) {
      dimensionner();
      const items = liste();
      let index = items.findIndex(item => item.id === id);
      if (index < 0) index = 0;
      const item = items[index];
      id = item?.id || null;
      if (!filtre) mois = etat.jour.slice(0, 7);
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
      const libelle = pause ? 'Reprendre' : 'Pause';
      (champ('pause-texte') || champ('pause')).textContent = libelle;
      champ('pause').setAttribute('aria-label', pause ? 'Reprendre le défilement' : 'Mettre le défilement en pause');
      champ('position').textContent = items.length ? (index + 1) + ' / ' + items.length : '';
      champ('toutes').hidden = !filtre;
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
        etat = preparer(donnees, maintenant);
        afficher();
      }
      if (!gele() && maintenant >= prochainTitre) avancer(1);
      prochainTitre = maintenant + ROTATION;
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
    programmer();
    return () => { termine = true; programmer(); ecoutes.abort(); };
  }

  const instances = new WeakMap();
  Drupal.behaviors.actualitesUnite = {
    attach(context, settings) {
      for (const racine of once('actualites-unite', '[data-actualites-unite]', context)) {
        const chargement = new AbortController();
        instances.set(racine, () => chargement.abort());
        fetch(racine.dataset.actualitesUnite, {signal: chargement.signal, credentials: 'same-origin'})
          .then(reponse => {
            if (!reponse.ok) throw new Error('Flux indisponible');
            return reponse.json();
          })
          .then(donnees => {
            if (racine.isConnected && !chargement.signal.aborted) {
              instances.set(racine, installer(racine, {...donnees, vieUnite: settings.umrsVieUnite}));
            }
          })
          .catch(() => { /* L'accès au site public fourni par le gabarit reste disponible. */ });
      }
    },
    detach(context, settings, trigger) {
      if (trigger !== 'unload') return;
      for (const racine of once.remove('actualites-unite', '[data-actualites-unite]', context)) {
        instances.get(racine)?.();
        instances.delete(racine);
      }
    },
  };
})();
