// Le formulaire reste une recherche classique si le téléchargement de l’index échoue.
(() => {
  const box = document.querySelector('.lookup');
  const input = box.querySelector('input');
  const results = box.querySelector('.lookup-matches');
  const status = box.querySelector('[role=status]');
  let people, loading;
  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[-’']/g, ' ');
  function close() {
    results.hidden = true;
    status.textContent = '';
  }
  function link(label, url) {
    const a = document.createElement('a');
    a.textContent = label;
    a.href = url;
    results.append(a);
  }
  function suggest() {
    const q = input.value.trim();
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (q.length < 2 || !words.length) return close();
    if (!loading) {
      loading = fetch('assets/data/recherche.json', { cache: 'no-cache' })
        .then(response => response.json())
        .then(index => {
          people = index.filter(x => /^membres\/[a-z0-9-]+\.html$/.test(x.u));
          if (input === document.activeElement && !results.hidden) suggest();
        }).catch(() => { people = []; });
    }
    const matches = (people || []).filter(x => words.every(w => fold(x.t).includes(w))).slice(0, 3);
    const query = encodeURIComponent(q);
    results.replaceChildren();
    for (const person of matches) link(person.t, person.u);
    link('Chercher dans les publications', 'publications.html?q=' + query);
    link('Filtrer l’annuaire', 'membres.html?q=' + query + '#explorateur');
    results.hidden = false;
    const rect = box.getBoundingClientRect();
    const viewport = window.visualViewport;
    const below = (viewport ? viewport.height + viewport.offsetTop : innerHeight) - rect.bottom;
    results.classList.toggle('above', below < results.offsetHeight && rect.top - 80 > below);
    status.textContent = matches.length ? 'Fiches proposées : ' + matches.map(x => x.t).join(', ') : '';
  }
  // Le lien (ou l’identifiant) collé peut être envoyé directement au catalogue.
  input.form.addEventListener('submit', event => {
    const value = input.value.trim();
    if (/^(?:(?:https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/|pmid\s*:\s*)?\d{6,9}(?:\/|$)|(?:https?:\/\/(?:dx\.)?doi\.org\/|doi\s*:\s*)?10\.\d{4,9}\/)/i.test(value)) {
      event.preventDefault();
      location.assign('publications.html?q=' + encodeURIComponent(value));
    }
  });
  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  box.addEventListener('focusout', event => { if (!box.contains(event.relatedTarget)) close(); });
  box.addEventListener('keydown', event => {
    if (results.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      input.focus();
      close();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const items = [input, ...results.children];
      const i = Math.max(0, items.indexOf(document.activeElement));
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      items[(i + delta + items.length) % items.length].focus();
    }
  });
})();
