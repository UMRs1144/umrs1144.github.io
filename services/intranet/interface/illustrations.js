/** Placement des images dans les textes de Mon équipe et les nouvelles sections d’Unité. */
(() => {
  'use strict';
  function noeud(tag, classe, libelle) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (libelle) n.textContent = libelle;
    return n;
  }

  function bouton(nom, action) {
    const b = noeud('button', 'eq-bouton eq-bouton--petit', nom);
    b.type = 'button';
    b.onclick = action;
    return b;
  }

  function paragraphes(texte) {
    return texte.trim().split(/\n\s*\n/).filter(Boolean);
  }

  function editer(zone, barre, fiche, {preparer, source, changer}) {
    const liste = noeud('div', 'eq-illustrations');
    const erreur = noeud('p', 'eq-erreur-ligne');
    erreur.setAttribute('role', 'alert');
    const entree = noeud('input');
    entree.type = 'file';
    entree.hidden = true;
    entree.accept = 'image/jpeg,image/png,image/webp';
    let remplacer = null;
    const ajouter = bouton('Image', () => choisir(null));
    ajouter.title = 'Insérer une image après le paragraphe du curseur';
    ajouter.setAttribute('aria-label', 'Insérer une image dans le texte');
    ajouter.classList.add('eq-inserer-image');
    barre.insertBefore(ajouter, barre.querySelector('.eq-md-aide'));
    barre.append(entree);
    liste.append(erreur);
    const images = () => fiche.illustrations || [];

    function choisir(item) {
      remplacer = item;
      entree.value = '';
      entree.click();
    }

    entree.onchange = async () => {
      const fichier = entree.files[0];
      if (!fichier) return;
      erreur.textContent = '';
      const existante = remplacer;
      const apres = paragraphes(zone.value.slice(0, zone.selectionStart)).length;
      liste.inert = ajouter.disabled = true;
      try {
        const image = await preparer(fichier);
        if (!image || !zone.isConnected || zone.closest('[inert]')) return;
        const item = existante || {apres, alt: '', legende: ''};
        item.image = image;
        if (!existante) (fiche.illustrations ??= []).push(item);
        rendre();
        changer(item);
      }
      catch (e) { erreur.textContent = e.message; }
      finally {
        liste.inert = false;
        ajouter.disabled = images().length >= 12;
        liste.querySelector('input:invalid')?.focus();
      }
    };

    function positions() {
      const blocs = paragraphes(zone.value);
      liste.querySelectorAll('select').forEach((menu, i) => {
        const item = images()[i];
        const choix = blocs.map((p, index) => {
          const texte = p.replace(/\s+/g, ' ');
          return new Option('Après ' + (index + 1) + ' · ' + texte.slice(0, 48) + (texte.length > 48 ? '…' : ''), index + 1);
        });
        menu.replaceChildren(new Option('Avant le texte', 0), ...choix);
        menu.value = Math.min(item.apres, blocs.length);
      });
    }

    function rendre() {
      liste.replaceChildren(erreur);
      ajouter.disabled = images().length >= 12;
      for (const [index, item] of images().entries()) {
        const bloc = noeud('fieldset', 'eq-figure');
        const image = noeud('img');
        const src = source(item.image);
        image.alt = src ? '' : 'Image à sélectionner de nouveau';
        if (src) image.src = src;
        const actions = noeud('div', 'eq-figure-actions');
        actions.append(image, bouton('Remplacer', () => choisir(item)), bouton('Retirer', () => {
          fiche.illustrations.splice(index, 1);
          rendre();
          changer();
          ajouter.focus();
        }));
        bloc.append(noeud('legend', '', 'Image ' + (index + 1)), actions);
        for (const [cle, titre] of [['apres', 'Emplacement'], ['alt', 'Description de l’image (obligatoire)'], ['legende', 'Légende et crédit (facultatif)']]) {
          const label = noeud('label', 'eq-champ', titre);
          const champ = noeud(cle === 'apres' ? 'select' : 'input');
          if (cle !== 'apres') {
            champ.maxLength = cle === 'alt' ? 300 : 400;
            champ.required = cle === 'alt';
            champ.value = item[cle] || '';
          }
          champ.oninput = () => {
            item[cle] = cle === 'apres' ? Number(champ.value) : champ.value;
            changer(item);
          };
          label.append(champ);
          bloc.append(label);
        }
        liste.append(bloc);
      }
      positions();
    }
    zone.addEventListener('input', () => {
      const longueur = paragraphes(zone.value).length;
      for (const item of images()) item.apres = Math.min(item.apres, longueur);
      positions();
    });
    rendre();
    return liste;
  }

  window.UmrsIllustrations = {editer, paragraphes};
})();
