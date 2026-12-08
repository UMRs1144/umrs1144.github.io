/* Le contenu éditorial est déjà dans la page. Le calendrier et la lecture automatique
   sont également initialisés quand l’aperçu de l’intranet remplace ce composant. */
class VieEquipe extends HTMLElement {
  connectedCallback() {
    if (this.demarre) return;
    this.demarre = true;
    const bouton = (texte, nom, action) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = texte;
      b.setAttribute('aria-label', nom);
      b.addEventListener('click', action);
      return b;
    };
    const zone = (nom, parent) => {
      const el = document.createElement('div');
      el.className = nom;
      parent.append(el);
      return el;
    };
    const format = (date, options) => date.toLocaleDateString('fr-FR', options);
    const jourISO = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    const aujourd = new Date();
    let mois = new Date(aujourd.getFullYear(), aujourd.getMonth(), 1);
    let jour = '';
    const agenda = this.querySelector('.ve-agenda');
    const evenements = this.querySelector('[data-evenements]');
    const dates = [...evenements.querySelectorAll('article')].map(article => ({article, date: article.querySelector('time').dateTime}));
    for (const t of this.querySelectorAll('time')) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(t.dateTime)) t.textContent = format(new Date(t.dateTime + 'T12:00'), {day:'numeric', month:'long', year:'numeric'});
    }
    const calendrier = zone('ve-calendrier', agenda);
    agenda.insertBefore(calendrier, evenements);
    const barre = zone('ve-mois', calendrier);
    const titre = document.createElement('strong');
    titre.setAttribute('aria-live', 'polite');
    const tourner = pas => { mois.setMonth(mois.getMonth() + pas); jour = ''; rendre(); };
    barre.append(bouton('‹', 'Mois précédent', () => tourner(-1)), titre, bouton('›', 'Mois suivant', () => tourner(1)));
    const grille = zone('ve-grille', calendrier);
    const vide = document.createElement('p');
    vide.textContent = 'Aucun événement annoncé ce mois-ci.';
    evenements.append(vide);
    const prochain = dates.find(e => e.date >= jourISO(aujourd));
    const aller = bouton('Prochain événement', 'Afficher le prochain événement', () => {
      mois = new Date(prochain.date.slice(0, 7) + '-01T12:00');
      jour = prochain.date;
      rendre();
      grille.querySelector('[aria-pressed="true"]')?.focus();
    });
    calendrier.append(aller);
    function rendre() {
      const prefixe = jourISO(mois).slice(0, 7);
      titre.textContent = format(mois, {month:'long', year:'numeric'});
      aller.hidden = !prochain || prochain.date.startsWith(prefixe);
      grille.replaceChildren();
      for (const nom of ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']) {
        const el = document.createElement('small');
        el.textContent = nom;
        grille.append(el);
      }
      const total = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
      for (let n = 1; n <= total; n++) {
        const date = prefixe + '-' + String(n).padStart(2, '0');
        const presents = dates.filter(e => e.date === date);
        let el;
        if (presents.length) {
          el = bouton(n, format(new Date(date + 'T12:00'), {day:'numeric',month:'long'}) + ' · ' + presents.map(e => e.article.querySelector('h3').textContent).join(', '), () => {
            jour = jour === date ? '' : date;
            rendre();
            grille.querySelector('[data-date="' + date + '"]').focus();
          });
          el.dataset.date = date;
          el.setAttribute('aria-pressed', String(jour === date));
        } else {
          el = document.createElement('span');
          el.textContent = n;
        }
        if (n === 1) el.style.gridColumnStart = String((mois.getDay() + 6) % 7 + 1);
        if (date === jourISO(aujourd)) el.setAttribute('aria-current', 'date');
        grille.append(el);
      }
      for (const e of dates) e.article.hidden = jour ? e.date !== jour : !e.date.startsWith(prefixe);
      vide.hidden = dates.some(e => !e.article.hidden);
    }
    rendre();

    const fil = this.querySelector('[data-actualites]');
    const actus = [...fil.querySelectorAll('article')];
    if (actus.length < 2) return;
    let index = 0;
    const mouvement = matchMedia('(prefers-reduced-motion: reduce)');
    let pause = mouvement.matches;
    const controles = zone('ve-commandes', this.querySelector('.ve-actus'));
    const compteur = document.createElement('span');
    const lecture = bouton('', '', () => { pause = !pause; afficher(0); });
    const avancer = pas => { pause = true; afficher(pas); };
    controles.append(compteur, bouton('←', 'Actualité précédente', () => avancer(-1)), lecture, bouton('→', 'Actualité suivante', () => avancer(1)));
    function afficher(pas) {
      index = (index + pas + actus.length) % actus.length;
      actus.forEach((article, i) => { article.hidden = i !== index; });
      compteur.textContent = (index + 1) + ' / ' + actus.length;
      lecture.textContent = pause ? 'Reprendre' : 'Pause';
      lecture.setAttribute('aria-label', pause ? 'Reprendre le défilement' : 'Mettre le défilement en pause');
      fil.setAttribute('aria-live', pause ? 'polite' : 'off');
    }
    afficher(0);
    this.changerMouvement = () => { pause = mouvement.matches; afficher(0); };
    mouvement.addEventListener('change', this.changerMouvement);
    this.minuteur = setInterval(() => {
      if (!pause && !document.hidden && !fil.parentElement.matches(':hover, :focus-within')) afficher(1);
    }, 9000);
  }

  disconnectedCallback() {
    clearInterval(this.minuteur);
    if (this.changerMouvement) matchMedia('(prefers-reduced-motion: reduce)').removeEventListener('change', this.changerMouvement);
  }
}
customElements.define('umrs-vie-equipe', VieEquipe);
