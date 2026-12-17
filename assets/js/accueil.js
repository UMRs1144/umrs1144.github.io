// Le formulaire reste une recherche classique si le téléchargement de l’index échoue.
(() => {
  const english = document.documentElement.lang === 'en';
  if (english && ['#contact', '#deliveries', '#plan-paris'].includes(location.hash)) {
    location.replace('contact-en.html' + location.hash);
    return;
  }
  const papers = english ? 'publications-en.html' : 'publications.html';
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
    for (const person of matches) link(person.t, english ? person.en : person.u);
    link(english ? 'Search publications' : 'Chercher dans les publications', papers + '?q=' + query);
    link(english ? 'Search the directory' : 'Filtrer l’annuaire', (english ? 'people.html?q=' : 'membres.html?q=') + query + '#explorateur');
    results.hidden = false;
    const rect = box.getBoundingClientRect();
    const viewport = window.visualViewport;
    const below = (viewport ? viewport.height + viewport.offsetTop : innerHeight) - rect.bottom;
    results.classList.toggle('above', below < results.offsetHeight && rect.top - 80 > below);
    const suggested = english ? 'Suggested people. ' : 'Fiches proposées : ';
    status.textContent = matches.length ? suggested + matches.map(x => x.t).join(', ') : '';
  }
  // Le lien (ou l’identifiant) collé peut être envoyé directement au catalogue.
  input.form.addEventListener('submit', event => {
    const value = input.value.trim();
    if (/^(?:(?:https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/|pmid\s*:\s*)?\d{6,9}(?:\/|$)|(?:https?:\/\/(?:dx\.)?doi\.org\/|doi\s*:\s*)?10\.\d{4,9}\/)/i.test(value)) {
      event.preventDefault();
      location.assign(papers + '?q=' + encodeURIComponent(value));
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

// Visite de la Faculté. La première photo et son crédit restent accessibles sans script.
(() => {
  const campus = document.querySelector('.campus');
  if (!campus) return;
  const english = document.documentElement.lang === 'en';
  const slides = [...campus.querySelectorAll('figure')];
  const nav = campus.querySelector('.campus-nav');
  const play = nav.querySelector('.campus-play');
  const count = nav.querySelector('.campus-count');
  const status = nav.querySelector('[role=status]');
  const ring = play.querySelector('.campus-time');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const duration = 4000;
  const number = value => String(value).padStart(2, '0');
  let index = 0, visible = false, paused = reduced.matches;
  let timer, progress;

  function schedule() {
    clearTimeout(timer);
    progress?.cancel();
    play.classList.toggle('paused', paused);
    const startLabel = english ? 'Play slideshow' : 'Lancer le diaporama';
    const pauseLabel = english ? 'Pause slideshow' : 'Suspendre le diaporama';
    play.setAttribute('aria-label', paused ? startLabel : pauseLabel);
    if (!visible || paused || document.hidden) return;
    if (!reduced.matches && ring.animate) {
      progress = ring.animate({ strokeDashoffset: [100, 0] }, duration);
    }
    timer = setTimeout(() => show(index + 1), duration);
  }

  function show(n, manual = false) {
    if (manual) paused = true;
    index = (n + slides.length) % slides.length;
    slides.forEach((slide, i) => slide.toggleAttribute('inert', i !== index));
    count.textContent = number(index + 1) + ' / ' + number(slides.length);
    if (manual) {
      const title = slides[index].querySelector('figcaption span').textContent;
      status.textContent = title + ', photo ' + (index + 1) + (english ? ' of ' : ' sur ') + slides.length;
    }
    schedule();
  }

  play.addEventListener('click', () => {
    paused = !paused;
    schedule();
  });
  nav.querySelector('.campus-prev').addEventListener('click', () => show(index - 1, true));
  nav.querySelector('.campus-next').addEventListener('click', () => show(index + 1, true));
  nav.addEventListener('keydown', event => {
    const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: slides.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    show(targets[event.key], true);
  });
  // Un crédit ne doit pas disparaître pendant qu’on s’apprête à l’ouvrir.
  campus.addEventListener('focusin', event => {
    if (event.target !== play || play.matches(':focus-visible')) {
      paused = true;
      schedule();
    }
  });
  campus.addEventListener('pointerover', event => {
    if (event.pointerType === 'mouse' && event.target.closest('figcaption a')) {
      paused = true;
      schedule();
    }
  });
  let start;
  campus.addEventListener('pointerdown', event => {
    if (event.target.matches('img') && event.isPrimary && event.pointerType !== 'mouse') {
      start = event;
    }
  });
  campus.addEventListener('pointercancel', () => { start = null; });
  campus.addEventListener('pointerup', event => {
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.clientX;
    const dy = event.clientY - start.clientY;
    start = null;
    if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.5)) show(index + (dx < 0 ? 1 : -1), true);
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) paused = true;
    schedule();
  });
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .25;
    schedule();
  }, { threshold: .25 }).observe(campus);

  show(0);
  nav.hidden = false;
})();

// Chaque chiffre démarre à sa première apparition, y compris sur deux rangées sur mobile.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !('IntersectionObserver' in window)) return;

  const duration = 1350;
  const observer = new IntersectionObserver(entries => {
    for (const { target: number, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(number);
      const finalText = number.textContent;
      const total = Number(finalText);
      if (reduced.matches || !Number.isSafeInteger(total) || total <= 0) continue;

      // Garder le nombre définitif dans le nom accessible du lien pendant le décompte.
      const link = number.closest('a');
      link.setAttribute('aria-label', finalText + ' ' + link.querySelector('span').textContent);
      number.setAttribute('aria-hidden', 'true');
      number.textContent = '0';
      const start = performance.now();
      function tick(now) {
        const progress = Math.max(0, (now - start) / duration);
        if (progress >= 1 || reduced.matches) {
          number.textContent = finalText;
          number.removeAttribute('aria-hidden');
          link.removeAttribute('aria-label');
          return;
        }
        const value = Math.round(total * (1 - (1 - progress) ** 2));
        if (number.textContent !== String(value)) number.textContent = String(value);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
  });
  document.querySelectorAll('.unit-figures strong').forEach(number => observer.observe(number));
})();

// Dates absolues du même agenda que le programme des séminaires.
// Le premier rendez-vous est déjà lisible en HTML, même sans script.
(() => {
  const row = document.querySelector('.next-event');
  if (!row) return;
  const time = row.querySelector('time');
  const title = time.nextElementSibling;
  const later = JSON.parse(row.dataset.upcoming);
  let timer;
  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    while (Date.parse(time.dateTime) <= now) {
      if (!later.length) {
        row.hidden = true;
        return;
      }
      const [stamp, label, name] = later.shift();
      time.dateTime = stamp;
      time.textContent = label;
      title.textContent = name;
    }
    timer = setTimeout(refresh, Math.min(86400000, Date.parse(time.dateTime) - now));
  }
  refresh();
  window.addEventListener('pageshow', refresh);
})();
