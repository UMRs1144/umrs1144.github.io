(function (Drupal, once) {
  Drupal.behaviors.umrsFiltreDestinataires = {
    attach(context) {
      for (const liste of once('umrs-destinataires', '.partage-destinataires .form-checkboxes', context)) {
        const filtre = document.createElement('input');
        filtre.type = 'search';
        filtre.className = 'partage-filtre';
        filtre.placeholder = 'Filtrer les membres par nom';
        filtre.setAttribute('aria-label', filtre.placeholder);
        liste.before(filtre);
        const lignes = liste.querySelectorAll('.form-item');
        const normaliser = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
        filtre.addEventListener('input', () => {
          const recherche = normaliser(filtre.value.trim());
          for (const ligne of lignes) {
            ligne.hidden = !normaliser(ligne.textContent).includes(recherche);
          }
        });
      }
    }
  };
})(Drupal, once);
