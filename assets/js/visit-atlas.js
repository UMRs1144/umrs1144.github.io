(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Parcourir les vues une fois. Reprendre après le défilement, mais laisser
  // la main au visiteur dès qu’il utilise les commandes ou explore un lien.
  function tour(container, viewport, delays, show) {
    if (!window.IntersectionObserver || !delays.length) return;
    let step = 0;
    let visible = false;
    let timer;
    function schedule() {
      clearTimeout(timer);
      if (!visible || document.hidden || reduced.matches || step >= delays.length) return;
      timer = setTimeout(() => {
        show(++step);
        schedule();
      }, delays[step]);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .25;
      schedule();
    }, { threshold: .25 });
    function stop() {
      clearTimeout(timer);
      observer.disconnect();
      visible = false;
      reduced.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
    }
    container.addEventListener("focusin", stop, { once: true });
    container.addEventListener("click", event => {
      if (event.target.closest("a, input, label, select, [data-zone]")) stop();
    });
    container.addEventListener("change", stop, { once: true });
    reduced.addEventListener("change", schedule);
    document.addEventListener("visibilitychange", schedule);
    observer.observe(viewport);
  }

  const atlas = document.querySelector(".visit-atlas");
  if (atlas) {
    const views = atlas.querySelectorAll('input[name="plan"]');
    tour(atlas, atlas.querySelector(".atlas-sheet"), [3600, 4800], i => { views[i].checked = true; });
  }

  const map = document.querySelector(".sites-map");
  if (!map) return;
  const explorer = map.querySelector(".map-explorer");
  const notes = [...map.querySelectorAll(".map-note")];
  if (!explorer || !notes.length) return;
  const select = explorer.querySelector("select");
  function show(index) {
    select.selectedIndex = index;
    notes.forEach((note, i) => { note.hidden = i !== index; });
    map.querySelectorAll("[data-zone]").forEach(zone => {
      zone.classList.toggle("selected", zone.dataset.zone === notes[index].dataset.district);
    });
  }
  show(0);
  explorer.hidden = false;
  select.addEventListener("change", () => show(select.selectedIndex));
  map.querySelector("svg").addEventListener("click", event => {
    const next = notes.findIndex(note => note.dataset.district === event.target.dataset.zone);
    if (next !== -1) show(next);
  });
  tour(map, map, Array(notes.length - 1).fill(5500), show);
})();
