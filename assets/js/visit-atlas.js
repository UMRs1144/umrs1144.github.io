// Passage unique du plan de Paris au quartier lorsque la carte entre en vue.
(() => {
  const atlas = document.querySelector(".visit-atlas");
  if (!atlas || !window.IntersectionObserver) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const network = document.querySelector(".sites-map");
  if (network) {
    const reveal = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        network.classList.add("in-view");
        reveal.disconnect();
      }
    }, { threshold: .35 });
    reveal.observe(network);
  }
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
