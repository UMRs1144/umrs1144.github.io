// Les ancres et les images restent lisibles sans script. Aucune interception du défilement.
(() => {
  const dialog = document.querySelector('.micrograph');
  const zoom = document.querySelector('.magnify');
  if (dialog.showModal) {
    zoom.setAttribute('aria-haspopup', 'dialog');
    zoom.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }

  const nav = document.querySelector('.chapters');
  const links = Array.from(nav.querySelectorAll('a'));
  const sections = links.map(a => document.querySelector(a.hash));
  const story = document.querySelector('.story-steps');
  const steps = Array.from(story.querySelectorAll('article'));
  const images = steps.map(article => article.querySelector('figure'));
  const wide = matchMedia('screen and (min-width: 851px) and (min-height: 650px) and (prefers-reduced-motion: no-preference)');
  let section = -1, step = -1, pending = false;

  // Chaque image reste dans son article en lecture linéaire et à l’impression.
  function layout() {
    story.style.setProperty('--studies', steps.length);
    story.classList.toggle('is-interactive', wide.matches);
    images.forEach((image, i) => {
      if (wide.matches) steps[i].before(image);
      else steps[i].prepend(image);
    });
    update();
  }
  function current(nodes, line) {
    return nodes.reduce((i, node, n) => node.getBoundingClientRect().top <= line ? n : i, 0);
  }
  function update() {
    pending = false;
    const top = Math.max(0, nav.getBoundingClientRect().bottom);
    const height = innerHeight - top;
    const start = sections[0].getBoundingClientRect().top;
    const end = sections.at(-1).getBoundingClientRect().bottom - innerHeight;
    const n = end <= 1 ? sections.length - 1 : current(sections, top + .22 * height);
    const j = current(steps, top + .5 * height);
    if (section !== n) {
      section = n;
      links.forEach((a, k) => {
        if (k === n) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
    if (step !== j) {
      step = j;
      images.forEach((img, k) => img.classList.toggle('is-current', k === j));
    }
    const progress = (top - start) / Math.max(1, top - start + end);
    nav.style.setProperty('--reading', Math.max(0, Math.min(1, progress)));
  }
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(update);
    }
  }
  layout();
  wide.addEventListener('change', layout);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('load', schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.querySelector('.unit'));
})();
