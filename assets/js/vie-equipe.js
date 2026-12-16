/* Le site et Drupal partagent le même rendu. Seules les sources éditoriales changent. */
(() => {
  'use strict';
  const formatJour = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'});
  const formatHeure = new Intl.DateTimeFormat('fr-FR', {timeZone:'Europe/Paris', hour:'2-digit', minute:'2-digit'});

  const recurrence = typeof module !== 'undefined' && module.exports ? require('./recurrence.js') : window.UMRSRecurrence;

  function lireArticle(article, type, english) {
    const time = article.querySelector('time');
    const jour = time.dataset.focusDate || time.dateTime;
    const anneeArticle = time.dataset.focusDate ? time.dateTime : '';
    const titre = article.querySelector('h3').textContent;
    const details = article.querySelector('small');
    if (article.hasAttribute('data-une')) type = english ? 'Unit life' : 'Vie de l’unité';
    const lien = article.matches('a') ? article : article.querySelector('a');
    return {
      id: lien?.href || [jour, details?.dataset.heure, titre].join('|'),
      jour, titre, type, anneeArticle, une: article.hasAttribute('data-une'),
      texte: article.querySelector('p')?.textContent || '',
      lieu: details?.dataset.lieu || article.dataset.lieu || '', heureLocale: details?.dataset.heure || article.dataset.heure || '',
      recurrence: article.dataset.frequence ? {frequence: article.dataset.frequence, fin: article.dataset.fin} : null,
      url: lien?.href, lien: type === 'Publication' ? (english ? 'View publication' : 'Voir la publication') : (english ? 'Read more' : 'Lire l’actualité'),
    };
  }

  function evenementPublic([date, titre, texte, lieu, traduction], english) {
    const horaire = Date.parse(date);
    const these = titre.startsWith('Soutenance de ');
    return {id: date + '|' + titre, jour: date.slice(0, 10), horaire,
      titre: english && traduction ? traduction[0] : titre, texte: english && traduction ? traduction[1] : texte,
      lieu: english && traduction?.[2] ? traduction[2] : lieu,
      candidat: these ? titre.slice('Soutenance de '.length) : '',
      type: these ? 'Soutenance' : 'Agenda', url: new URL(english ? 'seminars.html#session-' + date.slice(0, 16).replace(':', '') :
        (these ? 'theses.html' : 'actualites.html'), document.baseURI).href,
      lien: english ? 'View programme' : (these ? 'Voir les thèses' : 'Voir les actualités')};
  }

  function felicitationsRecentes(theses, evenements, jour, maintenant, english) {
    // Sept jours civils à Paris, y compris au changement de mois ou d’heure.
    const limite = new Date(Date.parse(jour + 'T00:00:00Z') - 7 * 86400000).toISOString().slice(0, 10);
    const cle = (date, nom) => date + '|' + nom.trim().normalize('NFC').toLocaleLowerCase('fr');
    const horaires = new Map(evenements.filter(e => e.type === 'Soutenance')
      .map(e => [cle(e.jour, e.candidat || e.titre.slice('Soutenance de '.length)), e]));
    const resultat = [];
    for (const these of theses) {
      const date = these.soutenance;
      if (these.statut !== 'soutenue' || !date || date < limite || date > jour) continue;
      const nom = these.prenom + ' ' + these.nom;
      const seance = horaires.get(cle(date, nom));
      if (date === jour && (!seance?.horaire || maintenant < seance.horaire)) continue;
      resultat.push({id: seance?.id || 'these|' + these.id, jour: date, type: 'Félicitations',
        titre: english ? 'Congratulations to ' + nom + ' on their PhD defence!' : 'Félicitations à ' + nom + ' pour sa soutenance !',
        texte: english ? (seance?.texte || '') : these.titre,
        url: english ? 'https://umrs1144.fr/seminars.html#programme' : 'https://umrs1144.fr/theses.html', lien: english ? 'View programme' : 'Voir les thèses'});
    }
    return resultat.sort((a, b) => b.jour.localeCompare(a.jour));
  }

  function preparer(actualites, evenements, publications, maintenant, mois, theses = [], english = false, limit) {
    const jour = formatJour.format(maintenant);
    const heure = formatHeure.format(maintenant);
    const unique = items => [...new Map(items.map(a => [a.id, a])).values()];
    // Une même fiche peut être présente dans les sources Actualités et Agenda.
    const series = unique([...actualites, ...evenements].filter(a => a.recurrence));
    const seances = series.flatMap(serie => recurrence.duMois(serie, mois || jour.slice(0, 7)));
    // Une fête annoncée par date civile reste en tête jusqu’à minuit à Paris.
    const une = actualites.filter(a => a.une && !a.recurrence && a.jour >= jour);
    const nouvelles = actualites.filter(a => !a.recurrence && a.jour <= jour && !a.une);
    const moisCourant = jour.slice(0, 7);
    const duMois = item => item.jour.startsWith(moisCourant);
    const recentes = [...felicitationsRecentes(theses, evenements, jour, maintenant, english), ...nouvelles.filter(duMois)];
    const ponctuels = evenements.filter(a => !a.recurrence);
    const prochains = ponctuels.filter(a => a.horaire ? a.horaire > maintenant :
      (a.jour > jour || (a.jour === jour && (!a.heureLocale || a.heureLocale >= heure))));
    prochains.push(...series.map(serie => recurrence.prochaine(serie, maintenant)).filter(Boolean));
    const parDate = (a, b) => a.jour.localeCompare(b.jour) || (a.heureLocale || (a.horaire ? formatHeure.format(a.horaire) : ''))
      .localeCompare(b.heureLocale || (b.horaire ? formatHeure.format(b.horaire) : ''));
    prochains.sort(parDate);
    const fil = [...une];
    for (let i = 0; i < Math.max(prochains.length, recentes.length); i++) {
      if (prochains[i]) fil.push(prochains[i]);
      if (recentes[i]) fil.push(recentes[i]);
    }
    // Les cartes fixes de l’accueil restent consultables par date, sans repasser dans le défilement.
    const sujets = unique(fil).filter(a => !a.carteAccueil);
    const complement = sujets.length < 2 ? publications.filter(a => a.jour <= jour) : [];
    const calendrier = unique([...actualites.filter(a => a.une), ...ponctuels, ...seances, ...nouvelles, ...recentes, ...complement]).sort(parDate);
    // Rafraîchit les dates locales même si le visiteur laisse la page ouverte.
    const revision = Math.min(maintenant - maintenant % 60000 + 60000, ...prochains.filter(a => a.horaire).map(a => a.horaire));
    return {jour, revision, fil: unique([...sujets, ...complement.filter(duMois)]).slice(0, limit), calendrier, prochain: prochains[0]};
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {preparer};
    return;
  }

  class FilPublic extends HTMLElement {
    connectedCallback() {
      // Les fragments de l’aperçu sont insérés avec leurs enfants déjà présents.
      this.chargement = new AbortController();
      this.afficher(this.chargement.signal);
    }
    async afficher(signal) {
      const agenda = this.hasAttribute('data-agenda');
      const unite = agenda || this.hasAttribute('data-unite');
      const english = this.ownerDocument.documentElement.lang === 'en';
      const modele = document.querySelector('#modele-fil-actualites');
      if (!modele || !window.UMRSFilActualites) return;
      const articles = (racine, selecteur, type) =>
        [...racine.querySelectorAll(selecteur)].map(article => lireArticle(article, type, english));
      const source = this.querySelector('[data-actualites]');
      const actualites = agenda ? [] : articles(source?.content || source || this, 'article', 'Actualité');
      if (this.dataset.limit) {
        const liens = new Set([...document.querySelectorAll('.news-grid .news-card')].map(a => a.href));
        actualites.forEach(a => { a.carteAccueil = liens.has(a.url); });
      }
      let evenements = articles(this, '[data-evenements] article', 'Agenda');
      const confirmations = agenda ? [] : fetch(new URL('assets/data/theses.json', document.baseURI), {signal})
        .then(reponse => reponse.ok ? reponse.json() : {theses: []})
        .then(registre => registre.theses.filter(t => unite || String(t.equipe) === this.dataset.equipe))
        .catch(() => []);
      if (unite) {
        try {
          const {events} = await import('./agenda-data.js?v=3');
          evenements = events.map(event => evenementPublic(event, english)).sort((a, b) => a.horaire - b.horaire);
        } catch { /* Le fil des nouvelles reste accessible si l’agenda est indisponible. */ }
      }
      const theses = await confirmations;
      if (signal.aborted) return;
      const supplement = document.querySelector('#fil-publications');
      const publications = !unite && supplement ? articles(supplement.content, 'article', 'Publication') : [];
      const panneau = modele.content.firstElementChild.cloneNode(true);
      if (!unite || this.dataset.limit) {
        const prochain = document.createElement('button');
        prochain.type = 'button';
        prochain.dataset.actu = 'prochain';
        prochain.className = 'actu-toutes';
        prochain.textContent = english ? 'Next event' : 'Prochain événement';
        prochain.hidden = true;
        panneau.querySelector('.actu-calendrier').append(prochain);
      }
      const nom = unite ? 'de l’unité' : 'de l’équipe';
      panneau.querySelector('.actu-entete h2').lastChild.textContent = english ? 'Unit news' : 'Actualités ' + nom;
      panneau.querySelector('.actu-calendrier').setAttribute('aria-label', english ? 'Unit calendar' : 'Calendrier ' + nom);
      panneau.dataset.vide = english ? 'No recent updates' : 'Aucune actualité publiée pour le moment';
      if (agenda) {
        panneau.dataset.suivreMois = '';
        panneau.dataset.vide = english ? 'No upcoming events' : 'Aucun événement à venir pour le moment';
        panneau.querySelector('.actu-entete h2').lastChild.textContent = english ? 'Scientific calendar' : 'Agenda scientifique';
        panneau.querySelector('[data-actu="toutes"]').textContent = english ? 'Upcoming events' : 'Événements à venir';
        panneau.querySelector('.actu-commandes').setAttribute('aria-label', english ? 'Event carousel' : 'Défilement des événements');
        panneau.querySelector('[data-actu="precedent"]').setAttribute('aria-label', english ? 'Previous event' : 'Événement précédent');
        panneau.querySelector('[data-actu="suivant"]').setAttribute('aria-label', english ? 'Next event' : 'Événement suivant');
      }
      this.prepend(panneau);
      const limite = Number(this.dataset.limit) || undefined;
      this.arreter = window.UMRSFilActualites.installer(panneau, (instant, mois) =>
        preparer(actualites, evenements, publications, instant, mois, theses, english, limite), english);
      this.classList.add('fil-pret');
    }
    disconnectedCallback() {
      this.chargement.abort();
      this.arreter?.();
      this.querySelector('.actu-unite')?.remove();
      this.classList.remove('fil-pret');
    }
  }
  customElements.define('umrs-fil-public', FilPublic);
  customElements.define('umrs-vie-equipe', class extends FilPublic {});
})();
