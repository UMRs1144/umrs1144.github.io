/* Fil d'actualité de l'intranet. Les dates éditoriales sont celles de Paris,
   quel que soit le fuseau de l'appareil du membre. */
(() => {
  'use strict';

  const ZONE = 'Europe/Paris';
  const JOUR = 86400000;
  const JOURS_FELICITATIONS = 7;
  const paris = new Intl.DateTimeFormat('sv-SE', {timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit'});
  const heure = new Intl.DateTimeFormat('fr-FR', {timeZone: ZONE, hour: '2-digit', minute: '2-digit'});
  const site = 'https://umrs1144.fr/';
  const recurrence = typeof module !== 'undefined' && module.exports
    ? require('../../../assets/js/recurrence.js') : window.UMRSRecurrence;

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
  function preparer(donnees, maintenant, mois) {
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
        url: evenement.url, lien: evenement.lien,
      };
      calendrier.push(item);
      if (item.jour >= jour) vieUnite.push(item);
    }
    vieUnite.sort((a, b) => a.jour.localeCompare(b.jour));

    const moisCourant = jour.slice(0, 7);
    for (const publication of donnees.actualites) {
      // La version destinée aux membres contient déjà les informations pratiques.
      if ((donnees.vieUnite || []).some(v => v.date === publication.date && v.titre === publication.titre)) continue;
      const distinction = publication.type === 'prix';
      const item = {
        id: publication.url + '|' + publication.titre, jour: publication.date, horaire: null,
        type: distinction ? 'Distinction' : 'Actualité',
        titre: publication.titre, texte: publication.texte, lieu: publication.lieu || '', heureLocale: publication.heure || '',
        url: publication.url, lien: 'Lire l’actualité',
      };
      if (publication.recurrence) {
        const serie = {...item, type: 'Agenda', recurrence: publication.recurrence};
        calendrier.push(...recurrence.duMois(serie, mois || jour.slice(0, 7)));
        const seance = recurrence.prochaine(serie, maintenant);
        if (seance) {
          rendezVous.push(seance);
          if (seance.horaire) revision = Math.min(revision, seance.horaire);
        }
        continue;
      }
      if (publication.date > jour) continue;
      calendrier.push(item);
      if (publication.date.startsWith(moisCourant)) (distinction ? prix : articles).push(item);
    }

    const parRecence = (a, b) => b.jour.localeCompare(a.jour);
    annonces.sort((a, b) => a.horaire - b.horaire);
    const parJourEtHeure = (a, b) => a.jour.localeCompare(b.jour) || (a.horaire || 0) - (b.horaire || 0);
    rendezVous.sort(parJourEtHeure);
    felicitations.sort(parRecence);
    const distinctions = prix.sort(parRecence).slice(0, 3);
    const fil = alterner([vieUnite, annonces, felicitations, distinctions, rendezVous, articles.sort(parRecence).slice(0, 3)]);
    calendrier.sort(parJourEtHeure);
    return {jour, revision, fil, calendrier};
  }

  // Le test Node utilise exactement la sélection appelée par Drupal.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {preparer, decalerJour, prochainMinuit};
    return;
  }

  // En anglais, seuls les libellés produits par l'intranet changent. Les titres et les textes publiés restent tels quels.
  const RUBRIQUES = {'Vie de l’unité': 'Unit life', 'Distinction': 'Award'};
  const LIENS = {'Lire l’actualité': 'Read more', 'Voir les actualités': 'View news', 'Voir les thèses': 'View theses', 'Voir le programme': 'View programme'};
  function anglaiser(item) {
    const titre = item.titre.match(/^Félicitations à (.+) pour sa soutenance !$/) || item.titre.match(/^Soutenance de (.+)$/);
    return {...item, type: RUBRIQUES[item.type] || item.type, lien: LIENS[item.lien] || item.lien,
      titre: !titre || !item.id.startsWith('these|') ? item.titre
        : (item.type === 'Félicitations' ? 'Congratulations to ' + titre[1] + ' on the PhD defence!' : 'PhD defence: ' + titre[1])};
  }
  const anglais = () => Boolean(window.UMRSLangue && window.UMRSLangue.anglais());
  const JOURS_SEMAINE = [5, 6, 7, 8, 9, 10, 11].map(jour => new Date(Date.UTC(2024, 1, jour, 12)));
  function semaine(racine) {
    const format = new Intl.DateTimeFormat(anglais() ? 'en-GB' : 'fr-FR', {weekday: 'narrow', timeZone: 'UTC'});
    racine.querySelectorAll('.actu-semaine span').forEach((case_, rang) => { case_.textContent = format.format(JOURS_SEMAINE[rang]).toUpperCase(); });
  }

  /** Le prochain rendez-vous, aujourd’hui compris, cherché sur trois mois du calendrier. */
  function prochain(contenu, maintenant) {
    const jour = paris.format(maintenant);
    for (let decalage = 0; decalage < 3; decalage++) {
      const debut = new Date(Date.UTC(Number(jour.slice(0, 4)), Number(jour.slice(5, 7)) - 1 + decalage, 1));
      const mois = debut.toISOString().slice(0, 7);
      const item = preparer(contenu, maintenant, mois).calendrier
        .find(e => e.jour >= jour && !/^(Félicitations|Distinction)$/.test(e.type) && (e.horaire === null || !e.horaire || e.horaire >= maintenant));
      if (item) return item;
    }
    return null;
  }
  function afficherProchain(contenu) {
    const bloc = document.querySelector('[data-actu-prochain]');
    if (!bloc) return;
    const en = anglais();
    const brut = prochain(contenu, Date.now());
    const item = brut && en ? anglaiser(brut) : brut;
    bloc.hidden = !item;
    if (!item) return;
    const date = new Date(item.horaire || item.jour + 'T12:00:00');
    const format = new Intl.DateTimeFormat(en ? 'en-GB' : 'fr-FR', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris',
      ...(item.horaire ? {hour: '2-digit', minute: '2-digit'} : {})});
    const champ = nom => bloc.querySelector('[data-prochain="' + nom + '"]');
    champ('date').textContent = format.format(date);
    champ('date').dateTime = item.jour;
    champ('titre').textContent = item.titre;
    champ('lieu').textContent = item.lieu || '';
    champ('lieu').hidden = !item.lieu;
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
              const contenu = {...donnees, vieUnite: settings.umrsVieUnite};
              const lancer = () => {
                const en = anglais();
                semaine(racine);
                afficherProchain(contenu);
                return window.UMRSFilActualites.installer(racine, (maintenant, mois) => {
                  const etat = preparer(contenu, maintenant, mois);
                  return en ? {...etat, fil: etat.fil.map(anglaiser), calendrier: etat.calendrier.map(anglaiser)} : etat;
                }, en);
              };
              let arreter = lancer();
              const changer = () => { arreter(); arreter = lancer(); };
              document.addEventListener('umrs:langue', changer);
              instances.set(racine, () => { arreter(); document.removeEventListener('umrs:langue', changer); });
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
