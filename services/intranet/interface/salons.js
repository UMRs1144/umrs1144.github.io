/**
 * @file
 * Salons de l'intranet : fil de messages, envoi, pièces jointes, réactions, fenêtres de création et d'invitation.
 *
 * Tout le texte venant des membres est inséré avec textContent (jamais innerHTML). Les liens http(s) sont
 * reconstruits élément par élément. Les actions partent en POST avec le jeton anti-falsification de la session.
 */
(function (Drupal, drupalSettings, once) {
  'use strict';

  const reglages = () => drupalSettings.umrsSalons || {};
  const FORMAT_JOUR = new Intl.DateTimeFormat('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'});
  const FORMAT_HEURE = new Intl.DateTimeFormat('fr-FR', {hour: '2-digit', minute: '2-digit'});
  const FORMAT_COMPLET = new Intl.DateTimeFormat('fr-FR', {dateStyle: 'full', timeStyle: 'short'});

  /** Envoie une action au serveur ; renvoie sa réponse JSON ou lève une erreur lisible. */
  /** Message d'erreur si un fichier dépasse la taille permise, sinon chaîne vide. */
  function tropGros(fichier) {
    const r = reglages();
    return fichier && r.tailleMax && fichier.size > r.tailleMax ? 'Fichier trop volumineux : ' + r.tailleTexte + ' au plus.' : '';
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

  /** Ajoute un texte en transformant les adresses http(s) en liens. */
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
      else if (m) parent.append(document.createTextNode(m));
    });
  }

  function jourLisible(date) {
    const auj = new Date();
    const hier = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 1);
    if (date.toDateString() === auj.toDateString()) return 'Aujourd’hui';
    if (date.toDateString() === hier.toDateString()) return 'Hier';
    const texte = FORMAT_JOUR.format(date);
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
      const h = el('time', 'salons-heure-marge', FORMAT_HEURE.format(date));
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
      const heure = el('time', null, jourLisible(date) === 'Aujourd’hui' ? FORMAT_HEURE.format(date) : jourLisible(date) + ' à ' + FORMAT_HEURE.format(date));
      heure.dateTime = date.toISOString();
      heure.title = FORMAT_COMPLET.format(date);
      entete.append(nom, heure);
      corps.append(entete);
    }
    if (m.titre) corps.append(el('h3', null, m.titre));
    if (m.texte) {
      const p = el('p');
      ecrireTexte(p, m.texte);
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
        (r.reactions || []).forEach((e, rang) => {
          const b = el('button', null, e);
          b.type = 'button';
          b.setAttribute('aria-label', 'Réagir ' + e);
          b.addEventListener('click', () => reagir(m.id, rang, etat));
          palette.append(b);
        });
        outils.append(palette);
      }
      if (m.supprimable) {
        const b = el('button', 'salons-supprimer');
        b.type = 'button';
        b.setAttribute('aria-label', 'Supprimer le message');
        b.title = 'Supprimer';
        b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
        b.addEventListener('click', async () => {
          if (!window.confirm(m.titre ? 'Supprimer ce sujet et toutes ses réponses ?' : 'Supprimer ce message ?')) return;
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
      if (reglages().canal === 'annonces') {
        vide.append(el('span', null, '📣'), el('h3', null, 'Pas encore d’annonce'),
          el('p', null, 'Les informations importantes pour toute l’unité apparaîtront ici.'));
      }
      else {
        vide.append(el('span', null, '👋'), el('h3', null, 'Lancez la conversation'),
          el('p', null, 'Un bonjour, une question, un article : le premier message donne le ton.'));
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
      if (!b) { bulle.classList.remove('visible'); return; }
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
    titreActivite(Object.values(nonlus).some(Boolean));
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

  async function actualiser(etat, force) {
    if (document.hidden && !force) return;
    const r = reglages();
    const requete = ++etat.sequence;
    const url = new URL(r.flux, window.location.origin);
    url.searchParams.set('salon', r.salon);
    url.searchParams.set('sujet', r.sujet || 0);
    if (r.canal) url.searchParams.set('canal', r.canal);
    url.searchParams.set('sig', force ? '' : etat.sig);
    try {
      const reponse = await fetch(url, {cache: 'no-store', credentials: 'same-origin'});
      if (!reponse.ok) throw new Error();
      const donnees = await reponse.json();
      if (requete !== etat.sequence) return;
      if (donnees.messages) {
        etat.sig = donnees.sig;
        dessiner(etat, donnees.messages);
      }
      pastilles(donnees.nonlus || {});
      etat.etat.textContent = '';
    }
    catch (e) {
      if (requete !== etat.sequence) return;
      etat.etat.textContent = 'Connexion interrompue : nouvelle tentative automatique.';
    }
  }

  async function reagir(id, rang, etat) {
    try {
      await agir('reagir', {message: id, rang: rang});
      actualiser(etat, true);
    }
    catch (e) { signaler(etat, e.message); }
  }

  /** Zone de saisie : Entrée envoie, Maj+Entrée va à la ligne, la zone grandit avec le texte. */
  function brancherComposer(form, etat) {
    const zone = form.querySelector('textarea');
    const fichier = form.querySelector('input[type=file]');
    const piece = form.querySelector('[data-piece]');
    const grandir = () => { zone.style.height = 'auto'; zone.style.height = Math.min(zone.scrollHeight, 220) + 'px'; };
    zone.addEventListener('input', grandir);
    zone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit();
      }
    });
    fichier.addEventListener('change', () => {
      if (fichier.files.length && tropGros(fichier.files[0])) {
        signaler(etat, tropGros(fichier.files[0]));
        fichier.value = '';
      }
      piece.hidden = !fichier.files.length;
      piece.querySelector('[data-piece-nom]').textContent = fichier.files.length ? '📎 ' + fichier.files[0].name : '';
      zone.focus();
    });
    piece.querySelector('[data-piece-retirer]').addEventListener('click', () => {
      fichier.value = '';
      piece.hidden = true;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!zone.value.trim() && !fichier.files.length) return;
      const bouton = form.querySelector('[type=submit]');
      bouton.disabled = true;
      form.classList.add('envoi');
      try {
        await agir('envoyer', new FormData(form));
        zone.value = '';
        fichier.value = '';
        piece.hidden = true;
        grandir();
        etat.premier = true;
        await actualiser(etat, true);
      }
      catch (err) { signaler(etat, err.message); }
      finally {
        bouton.disabled = false;
        form.classList.remove('envoi');
        zone.focus();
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
        // Le fil reste collé en bas tant que la personne n'est pas remontée lire l'historique.
        fil.addEventListener('scroll', () => { etat.colle = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80; }, {passive: true});
        // Écrans tactiles (pas de survol) : toucher un message affiche ses outils (réagir, supprimer).
        fil.addEventListener('click', (e) => {
          if (e.target.closest('a, button')) return;
          const article = e.target.closest('.salons-message');
          for (const autre of fil.querySelectorAll('.outils-ouverts')) if (autre !== article) autre.classList.remove('outils-ouverts');
          if (article) article.classList.toggle('outils-ouverts');
        });
        if (form) brancherComposer(form, etat);
        filAffiche = etat;
        suivreActivite();
        if (form && window.matchMedia('(min-width: 900px)').matches) form.querySelector('textarea').focus();
      }

      // Boutons qui ouvrent une fenêtre (créer, inviter, nouveau sujet, réglages).
      for (const bouton of once('umrs-ouvrir', '[data-ouvrir]', context)) {
        bouton.addEventListener('click', () => {
          const d = document.getElementById('umrs-dialogue-' + bouton.dataset.ouvrir);
          if (d) {
            d.showModal();
            d.querySelector('input:not([type=hidden]), textarea')?.focus();
          }
        });
      }
      for (const bouton of once('umrs-fermer', '[data-fermer]', context)) {
        bouton.addEventListener('click', () => bouton.closest('dialog').close());
      }
      for (const d of once('umrs-dialogue', 'dialog.salons-dialogue', context)) {
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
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
          if (bouton.dataset.confirmer && !window.confirm(bouton.dataset.confirmer)) return;
          bouton.disabled = true;
          try {
            const rep = await agir(bouton.dataset.umrsAction, {salon: bouton.dataset.salon});
            if (rep.url) window.location.href = rep.url;
            else window.location.reload();
          }
          catch (err) {
            window.alert(err.message);
            bouton.disabled = false;
          }
        });
      }

      // Vue « fichiers » : partager un fichier sans message.
      for (const champ of once('umrs-envoi-direct', '[data-envoi-direct]', context)) {
        champ.addEventListener('change', async () => {
          if (!champ.files.length) return;
          const donnees = new FormData();
          donnees.append('salon', champ.dataset.salon);
          donnees.append('fichier', champ.files[0]);
          try {
            await agir('envoyer', donnees);
            window.location.reload();
          }
          catch (err) {
            const erreur = document.querySelector('.salons-defile [data-erreur]');
            if (erreur) erreur.textContent = err.message;
          }
        });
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
