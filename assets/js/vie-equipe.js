/* Le site et Drupal partagent le même rendu. Seules les sources éditoriales changent. */
(() => {
  'use strict';
  const formatJour = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'});
  const formatHeure = new Intl.DateTimeFormat('fr-FR', {timeZone:'Europe/Paris', hour:'2-digit', minute:'2-digit'});

  const recurrence = typeof module !== 'undefined' && module.exports ? require('./recurrence.js') : window.UMRSRecurrence;

  function lireArticle(article, type) {
    const jour = article.querySelector('time').dateTime;
    const titre = article.querySelector('h3').textContent;
    const details = article.querySelector('small');
    const lien = article.matches('a') ? article : article.querySelector('a');
    return {
      id: lien?.href || [jour, details?.dataset.heure, titre].join('|'),
      jour, titre, type,
      texte: article.querySelector('p')?.textContent || '',
      lieu: details?.dataset.lieu || article.dataset.lieu || '', heureLocale: details?.dataset.heure || article.dataset.heure || '',
      recurrence: article.dataset.frequence ? {frequence: article.dataset.frequence, fin: article.dataset.fin} : null,
      url: lien?.href, lien: type === 'Publication' ? 'Lire sur PubMed' : 'Lire l’actualité',
    };
  }

  function evenementPublic([date, titre, texte, lieu]) {
    const horaire = Date.parse(date);
    const these = titre.startsWith('Soutenance de ');
    return {id: date + '|' + titre, jour: date.slice(0, 10), horaire, titre, texte, lieu,
      type: these ? 'Soutenance' : 'Agenda', url: new URL(these ? 'theses.html' : 'actualites.html', document.baseURI).href,
      lien: these ? 'Voir les thèses' : 'Voir les actualités'};
  }

  function preparer(actualites, evenements, publications, maintenant, mois) {
    const jour = formatJour.format(maintenant);
    const heure = formatHeure.format(maintenant);
    const unique = items => [...new Map(items.map(a => [a.id, a])).values()];
    // Une même fiche peut être présente dans les sources Actualités et Agenda.
    const series = unique([...actualites, ...evenements].filter(a => a.recurrence));
    const seances = series.flatMap(serie => recurrence.duMois(serie, mois || jour.slice(0, 7)));
    const nouvelles = actualites.filter(a => !a.recurrence && a.jour <= jour);
    const ponctuels = evenements.filter(a => !a.recurrence);
    const prochains = ponctuels.filter(a => a.horaire ? a.horaire > maintenant :
      (a.jour > jour || (a.jour === jour && (!a.heureLocale || a.heureLocale >= heure))));
    prochains.push(...series.map(serie => recurrence.prochaine(serie, maintenant)).filter(Boolean));
    const parDate = (a, b) => a.jour.localeCompare(b.jour) || (a.heureLocale || (a.horaire ? formatHeure.format(a.horaire) : ''))
      .localeCompare(b.heureLocale || (b.horaire ? formatHeure.format(b.horaire) : ''));
    prochains.sort(parDate);
    const fil = [];
    for (let i = 0; i < Math.max(prochains.length, nouvelles.length); i++) {
      if (prochains[i]) fil.push(prochains[i]);
      if (nouvelles[i]) fil.push(nouvelles[i]);
    }
    const sujets = unique(fil);
    const complement = sujets.length < 2 ? publications.filter(a => a.jour <= jour) : [];
    const calendrier = unique([...ponctuels, ...seances, ...nouvelles, ...complement]).sort(parDate);
    // Rafraîchit les dates locales même si le visiteur laisse la page ouverte.
    const revision = Math.min(maintenant - maintenant % 60000 + 60000, ...prochains.filter(a => a.horaire).map(a => a.horaire));
    return {jour, revision, fil: unique([...sujets, ...complement]), calendrier, prochain: prochains[0]};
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
      const unite = this.hasAttribute('data-unite');
      const modele = document.querySelector('#modele-fil-actualites');
      if (!modele || !window.UMRSFilActualites) return;
      const articles = (racine, selecteur, type) =>
        [...racine.querySelectorAll(selecteur)].map(article => lireArticle(article, type));
      const actualites = articles(this, unite ? '.news-card' : '[data-actualites] article', 'Actualité');
      let evenements = articles(this, '[data-evenements] article', 'Agenda');
      if (unite) {
        try {
          const {events} = await import('./agenda-data.js?v=2');
          evenements = events.map(evenementPublic).sort((a, b) => a.horaire - b.horaire);
        } catch { /* Le fil des nouvelles reste accessible si l’agenda est indisponible. */ }
      }
      if (signal.aborted) return;
      const supplement = document.querySelector('#fil-publications');
      const publications = !unite && supplement ? articles(supplement.content, 'article', 'Publication') : [];
      const panneau = modele.content.firstElementChild.cloneNode(true);
      if (!unite) {
        const prochain = document.createElement('button');
        prochain.type = 'button';
        prochain.dataset.actu = 'prochain';
        prochain.className = 'actu-toutes';
        prochain.textContent = 'Prochain événement';
        prochain.hidden = true;
        panneau.querySelector('.actu-calendrier').append(prochain);
      }
      const nom = unite ? 'de l’unité' : 'de l’équipe';
      panneau.querySelector('.actu-entete h2').lastChild.textContent = 'Actualités ' + nom;
      panneau.querySelector('.actu-calendrier').setAttribute('aria-label', 'Calendrier ' + nom);
      panneau.dataset.vide = 'Aucune actualité publiée pour le moment';
      this.prepend(panneau);
      this.arreter = window.UMRSFilActualites.installer(panneau, (instant, mois) => preparer(actualites, evenements, publications, instant, mois));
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
