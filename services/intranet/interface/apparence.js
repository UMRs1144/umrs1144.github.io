/* Appliquer la préférence avant que le navigateur ne dessine la page. */
(() => {
  'use strict';
  const cle = 'umrs1144-apparence';
  const systeme = window.matchMedia('(prefers-color-scheme: dark)');
  let choix, bouton;

  function lire() {
    try { choix = localStorage.getItem(cle); } catch { /* Stockage privé indisponible. */ }
  }

  function afficher() {
    const sombre = choix === 'sombre' || (choix !== 'clair' && systeme.matches);
    document.documentElement.dataset.apparence = sombre ? 'sombre' : 'clair';
    if (bouton) bouton.setAttribute('aria-pressed', String(sombre));
  }

  lire();
  afficher();
  systeme.addEventListener('change', afficher);
  window.addEventListener('storage', evenement => {
    if (evenement.key === cle || evenement.key === null) { lire(); afficher(); }
  });

  function installer() {
    const accueil = document.querySelector('.rail-accueil');
    const navigation = document.querySelector('.espace-nav');
    if (!accueil && !navigation) return;
    bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'apparence-bouton' + (accueil ? ' rail-bouton' : '');
    bouton.title = 'Mode sombre';
    bouton.setAttribute('aria-label', 'Mode sombre');
    bouton.textContent = accueil ? '◐' : '◐  Mode sombre';
    bouton.addEventListener('click', () => {
      choix = document.documentElement.dataset.apparence === 'sombre' ? 'clair' : 'sombre';
      try { localStorage.setItem(cle, choix); } catch { /* Choix valable pour cette page. */ }
      afficher();
    });
    if (accueil) accueil.after(bouton);
    else navigation.append(bouton);
    afficher();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer, {once: true});
  else installer();
})();
