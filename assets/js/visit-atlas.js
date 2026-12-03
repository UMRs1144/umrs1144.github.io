// Passage unique du plan de Paris au quartier lorsque la carte entre en vue.
(() => {
  const atlas = document.querySelector(".visit-atlas");
  if (!atlas || !window.IntersectionObserver) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  let timer;
  const observer = new IntersectionObserver(([entry]) => {
    clearTimeout(timer);
    if (entry.intersectionRatio >= .6) {
      timer = setTimeout(() => {
        if (reduced.matches) return stop();
        atlas.querySelector("#plan-quartier").checked = true;
        timer = setTimeout(() => {
          if (!reduced.matches) atlas.querySelector("#plan-jardin").checked = true;
          stop();
        }, 4800);
      }, 3600);
    }
  }, { threshold: .6 });
  function stop() {
    clearTimeout(timer);
    observer.disconnect();
  }
  atlas.addEventListener("focusin", stop, { once: true });
  atlas.addEventListener("pointerdown", stop, { once: true });
  observer.observe(atlas.querySelector(".atlas-sheet"));
})();

// Légendes des établissements parisiens. La liste complète reste disponible sans script.
(() => {
  const map = document.querySelector(".sites-map");
  if (!map) return;
  const explorer = map.querySelector(".map-explorer");
  const notes = [...map.querySelectorAll(".map-note")];
  if (!explorer || !notes.length) return;
  const select = explorer.querySelector("select");
  const play = explorer.querySelector(".map-play");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0;
  let index = 0;
  let automatic = !reduced.matches;

  function show(next) {
    index = next;
    select.value = String(index);
    notes.forEach((note, i) => { note.hidden = i !== index; });
    map.querySelectorAll("[data-zone]").forEach(zone => {
      zone.classList.toggle("selected", zone.dataset.zone === notes[index].dataset.district);
    });
  }
  function stop() {
    automatic = false;
    clearInterval(timer);
    timer = 0;
    play.textContent = "Lecture";
    play.setAttribute("aria-label", "Lire les légendes des établissements");
  }
  function start() {
    stop();
    play.textContent = "Pause";
    play.setAttribute("aria-label", "Mettre les légendes en pause");
    timer = setInterval(() => {
      if (index === notes.length - 1) stop();
      else show(index + 1);
    }, 5500);
  }
  show(0);
  explorer.hidden = false;
  select.addEventListener("change", () => { stop(); show(select.selectedIndex); });
  explorer.addEventListener("focusin", event => { if (event.target !== play) stop(); });
  map.querySelector("svg").addEventListener("click", event => {
    const district = event.target.dataset.zone;
    const next = notes.findIndex(note => note.dataset.district === district);
    if (next !== -1) { stop(); show(next); }
  });
  play.addEventListener("click", () => {
    if (timer) stop();
    else { if (index === notes.length - 1) show(0); start(); }
  });
  reduced.addEventListener("change", () => { if (reduced.matches) stop(); });
  if (window.IntersectionObserver) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (automatic) start();
      } else if (timer) stop();
    }, { threshold: .35 }).observe(explorer);
  }
})();
