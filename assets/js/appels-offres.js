// The official deadline stays visible alongside the relative time.
(() => {
  const rows = document.querySelectorAll('[data-appel]');
  const empty = document.querySelector('[data-appels-vide]');

  function refresh() {
    const now = Date.now();
    let open = 0;
    for (const row of rows) {
      const deadline = Date.parse(row.querySelector('time').dateTime);
      const minutes = Math.ceil((deadline - now) / 60000);
      row.hidden = minutes <= 0;
      if (row.hidden) continue;
      open++;
      const days = Math.floor(minutes / 1440);
      const hours = Math.floor(minutes % 1440 / 60);
      const remaining = days ? days + (days === 1 ? ' jour' : ' jours') + ' ' + hours + ' h'
        : hours ? hours + ' h ' + minutes % 60 + ' min' : minutes + ' min';
      const label = row.querySelector('[data-decompte]');
      label.textContent = 'Encore ' + remaining;
      label.hidden = false;
    }
    empty.hidden = open > 0;
    if (open) window.setTimeout(refresh, 60000 - Date.now() % 60000);
  }
  refresh();
})();
