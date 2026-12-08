/* Séances récurrentes d’une équipe, calculées sur les dates civiles de Paris. */
(() => {
  'use strict';

  const JOUR = 86400000;
  const paris = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const minuitUTC = jour => Date.parse(jour + 'T00:00:00Z');
  const dateISO = instant => new Date(instant).toISOString().slice(0, 10);
  const demain = jour => jour === '9999-12-31' ? null : dateISO(minuitUTC(jour) + JOUR);
  const dateHeureParis = instant => paris.format(instant).padStart(19, '0');

  /** Calcule la première date de la série à partir d’une borne, sans parcourir son historique. */
  function premiereDate(serie, depuis) {
    if (!depuis) return null;
    const debut = serie.jour;
    const {frequence, fin} = serie.recurrence;
    const borne = debut > depuis ? debut : depuis;
    if (fin && borne > fin) return null;
    let resultat;
    if (frequence === 'hebdomadaire' || frequence === 'quinzaine') {
      const intervalle = (frequence === 'hebdomadaire' ? 7 : 14) * JOUR;
      const origine = minuitUTC(debut);
      const rang = Math.ceil((minuitUTC(borne) - origine) / intervalle);
      const instant = origine + rang * intervalle;
      if (!Number.isFinite(instant) || new Date(instant).getUTCFullYear() > 9999) return null;
      resultat = dateISO(instant);
    } else if (frequence === 'mensuelle') {
      // Chaque mois garde le numéro de jour initial. Le 31 ne devient jamais le 28.
      const mois = new Date(minuitUTC(borne.slice(0, 7) + '-01'));
      const numero = Number(debut.slice(8));
      do {
        const candidat = new Date(mois);
        candidat.setUTCDate(numero);
        if (candidat.getUTCDate() === numero && dateISO(candidat) >= borne) {
          resultat = dateISO(candidat);
          break;
        }
        mois.setUTCMonth(mois.getUTCMonth() + 1);
      } while (mois.getUTCFullYear() <= 9999);
    }
    return resultat && (!fin || resultat <= fin) ? resultat : null;
  }

  /** Résout l’heure locale selon les décalages en vigueur de part et d’autre de ce jour.
      Une heure inexistante est omise, et une heure répétée correspond au premier passage. */
  function instantParis(jour, heure) {
    const cible = Date.parse(jour + 'T' + heure + ':00Z');
    const horloge = instant => Date.parse(dateHeureParis(instant).replace(' ', 'T') + 'Z');
    for (const voisin of [cible - JOUR, cible + JOUR]) {
      const instant = cible - (horloge(voisin) - voisin);
      if (horloge(instant) === cible) return instant;
    }
    return null;
  }

  /** Produit une séance identifiable tout en conservant le lien vers la fiche de la série. */
  function occurrence(serie, jour) {
    const horaire = serie.heureLocale ? instantParis(jour, serie.heureLocale) : null;
    if (serie.heureLocale && horaire === null) return null;
    return {...serie, id: serie.id + '|' + jour, jour, horaire};
  }

  /** Une seule manchette par série. Une séance sans horaire reste à venir tout le jour. */
  function prochaine(serie, maintenant) {
    const local = dateHeureParis(maintenant);
    if (local.length > 19) return null; // Le calendrier éditorial s’arrête à l’année 9999.
    const aujourdHui = local.slice(0, 10);
    for (let jour = premiereDate(serie, aujourdHui); jour; jour = premiereDate(serie, demain(jour))) {
      const seance = occurrence(serie, jour);
      if (seance && (seance.horaire === null || seance.horaire > maintenant)) return seance;
    }
    return null;
  }

  /** Génère uniquement les séances du mois que la personne consulte. */
  function duMois(serie, mois) {
    const liste = [];
    for (let jour = premiereDate(serie, mois + '-01'); jour?.startsWith(mois); jour = premiereDate(serie, demain(jour))) {
      const seance = occurrence(serie, jour);
      if (seance) liste.push(seance);
    }
    return liste;
  }

  const api = {prochaine, duMois};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.UMRSRecurrence = api;
})();
