(function (Drupal, once) {
  Drupal.behaviors.umrsDiscussion = {
    attach(context) {
      for (const salon of once('umrs-discussion', '[data-flux]', context)) {
        const fil = salon.querySelector('.salon-fil');
        const etat = salon.querySelector('.salon-etat');
        fil.scrollTop = fil.scrollHeight;

        async function actualiser() {
          if (!salon.isConnected) return;
          try {
            if (!document.hidden) {
              const response = await fetch(salon.dataset.flux, {cache: 'no-store'});
              if (!response.ok) throw new Error();
              const messages = await response.json();
              const existants = new Set(Array.from(fil.querySelectorAll('article'), a => Number(a.dataset.id)));
              const enBas = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 48;
              for (const m of messages) {
                if (existants.has(m.id)) continue;
                fil.querySelector('.salon-vide')?.remove();
                const article = document.createElement('article');
                article.dataset.id = m.id;
                for (const [tag, value] of [['strong', m.nom], ['small', m.date], ['p', m.texte]]) {
                  const element = document.createElement(tag);
                  element.textContent = value;
                  article.append(element);
                }
                fil.append(article);
              }
              while (fil.childElementCount > 60) fil.firstElementChild.remove();
              if (enBas) fil.scrollTop = fil.scrollHeight;
              etat.textContent = '';
            }
          } catch {
            etat.textContent = 'Actualisation interrompue. Nouvelle tentative automatique.';
          }
          window.setTimeout(actualiser, 5000);
        }
        window.setTimeout(actualiser, 5000);
      }
    }
  };
})(Drupal, once);
