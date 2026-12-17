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
  systeme.addEventListener?.('change', afficher);
  afficher();
  window.addEventListener('storage', evenement => {
    if (evenement.key === cle || evenement.key === null) { lire(); afficher(); }
  });

  function installer() {
    const cadre = document.querySelector('.espace-scene') || document.querySelector('.espace');
    if (!cadre) return;
    bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'apparence-bouton';
    bouton.title = 'Mode sombre';
    bouton.setAttribute('aria-label', 'Mode sombre');
    bouton.addEventListener('click', () => {
      choix = document.documentElement.dataset.apparence === 'sombre' ? 'clair' : 'sombre';
      try { localStorage.setItem(cle, choix); } catch { /* Choix valable pour cette page. */ }
      afficher();
    });
    cadre.prepend(bouton);
    afficher();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer, {once: true});
  else installer();
})();
