// Site search. The same catalogue, filters and ranking are used by services/recherche.php.
(function () {
  'use strict';
  function fold(value) {
    return value.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function search(index, guide, english, query, scope, team) {
    const lang = english ? 'en' : 'fr', tr = (fr, en) => english ? en : fr;
    const phrase = fold(query.replace(/(?:[a-z]\.){2,}[a-z]?/gi, text => text.replace(/\./g, '')));
    const words = [...new Set(phrase.split(' ').filter(x => x.length > 1))];
    const topic = guide.sujets.find(s => s.termes.includes(phrase));
    const key = topic?.id, hits = [];
    if (!words.length && !scope && !team) return [];
    for (const e of index) {
      if ((e.lang && e.lang !== lang) || (team && !e.eq.includes(team))) continue;
      if (scope === 'pages' ? e.k === 'membres' : scope && scope !== e.k) continue;
      const person = e.k === 'membres' && english;
      const text = person ? e.role : e.x;
      const title = fold(e.t), head = fold(person ? 'People' : e.h.join(' ')), body = fold(text);
      const direct = topic && e.direct?.includes(key);
      const match = topic && (person ? e.s_en : e.s).includes(key);
      const source = topic && e.preuves?.[key];
      const literal = words.every(w => title.includes(w) || head.includes(w) || body.includes(w));
      if (!literal && !direct && !match && !source) continue;
      let score = direct ? 110 : match ? 30 : 0;
      if (phrase) {
        if (title === phrase) score += 100;
        if (title.includes(phrase)) score += 30;
        if (e.k === 'resultats') score += 34;
        if (e.k === 'equipes') score += 22;
        if (e.k === 'projets') score += 14;
        if (source) score += 12;
        if (e.k === 'publications' && e.en) score += 10;
        if (literal) for (const w of words) {
          score += (title.includes(w) ? 8 : 0) + (head.includes(w) ? 4 : 0) + Math.min(5, body.split(w).length - 1);
        }
      }
      const question = e.resume && phrase && fold(e.resume).startsWith(phrase);
      const reason = question ? tr('Question de recherche', 'Research question')
        : direct ? tr('Équipe associée', 'Linked team')
        : !literal && source ? tr('Signature vérifiée', 'Verified byline')
        : !literal && match ? tr('Terme associé', 'Related term')
        : !words.length ? tr('Filtre', 'Filter')
        : words.every(w => title.includes(w)) ? tr('Titre ou nom', 'Title or name')
        : words.every(w => head.includes(w)) ? tr('Rubrique ou identifiant', 'Heading or identifier')
        : tr('Dans le texte', 'In the text');
      hits.push({score, e, text: e.resume || text, url: english && e.en ? e.en : e.u, reason, source, words,
        term: topic ? topic[english ? 'titre_en' : 'titre'] : ''});
    }
    return hits.sort((a, b) => b.score - a.score);
  }
  if (typeof module !== 'undefined') { module.exports = {fold, search}; return; }
  const dom = id => document.getElementById(id);
  const english = document.documentElement.lang === 'en', tr = (fr, en) => english ? en : fr;
  const params = new URLSearchParams(location.search);
  const q = (params.get('q') || '').trim();
  const valid = new TextEncoder().encode(q).length <= 400;
  const scope = dom('search-scope'), team = dom('search-team');
  for (const select of [scope, team]) {
    if (select && Array.from(select.options).some(o => o.value === params.get(select.name))) select.value = params.get(select.name);
  }
  const input = dom('q'), info = dom('search-count'), results = dom('search-results');
  input.value = valid ? q : '';
  const clear = document.querySelector('.search-clear');
  clear.hidden = !scope.value && !team?.value;
  if (valid && q) {
    clear.search = new URLSearchParams({q});
    dom('paper-search').search = clear.search;
  }
  const topics = document.querySelector('.search-paths');
  if (topics && matchMedia('(min-width: 981px)').matches) topics.open = true;
  for (const link of document.querySelectorAll('.topic-link')) link.href = '?q=' + link.dataset.term;
  if (!valid) { info.textContent = tr('Raccourcissez la recherche.', 'Use a shorter query.'); return; }
  if (!q && !scope.value && !team?.value) {
    if (!location.hash) input.focus({preventScroll: true});
    return;
  }
  const fail = () => {
    info.textContent = tr('Recherche indisponible. ', 'Search unavailable. ');
    const a = document.createElement('a');
    a.textContent = tr('Consulter l’index du site', 'Browse the site index');
    a.href = tr('recherche.html', 'search.html') + '?mode=html#site-index';
    a.addEventListener('click', event => {
      const html = Array.from(document.querySelectorAll('noscript')).find(n => n.textContent.includes('id="site-index"'));
      if (html) {
        event.preventDefault();
        const doc = new DOMParser().parseFromString(html.textContent, 'text/html');
        const section = doc.getElementById('site-index');
        if (section) { results.replaceChildren(); results.after(section); section.scrollIntoView(); a.remove(); }
      }
    });
    info.append(a);
  };
  if (!window.fetch) return fail();
  const node = (type, cls, text) => {
    const el = document.createElement(type);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  };
  function excerpt(text, words) {
    const p = node('p');
    const parts = text.split(/([\p{L}\p{N}]+)/u);
    const matches = t => words.some(w => (w.length >= 3 || words.length === 1) && fold(t).includes(w));
    const start = Math.max(0, parts.findIndex(matches) - 24);
    let length = 0;
    if (start) p.append('… ');
    for (const t of parts.slice(start)) {
      if (length > 210) { p.append('…'); break; }
      p.append(matches(t) ? node('mark', '', t) : t);
      length += t.length;
    }
    return p;
  }
  async function download(path) {
    const response = await fetch('assets/data/' + path, {cache: 'no-cache'});
    if (!response.ok) throw Error(response.status);
    return response;
  }
  async function loadIndex() {
    if (typeof DecompressionStream === 'function') {
      try {
        const response = await download(english ? 'recherche-en.gz' : 'recherche-fr.gz');
        const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
        const data = await new Response(stream).json();
        if (Array.isArray(data) && data.length) return data;
      } catch {
        // Older mirrors or browsers can always use the full uncompressed index.
      }
    }
    return (await download('recherche.json')).json();
  }
  Promise.all([loadIndex(), download('pistes.json').then(r => r.json())]).then(([index, guide]) => {
    const hits = search(index, guide, english, q, scope.value, team?.value || '');
    const size = Number(guide.taille), count = hits.length, pages = Math.ceil(count / size);
    const page = Math.max(1, Math.min(Number(params.get('page')) || 1, pages));
    const start = (Math.floor(page) - 1) * size;
    results.start = start + 1;
    const label = tr(count > 1 ? ' résultats' : ' résultat', count === 1 ? ' result' : ' results');
    info.textContent = count + label + (q ? tr(' pour « ' + q + ' »', ' for “' + q + '”') : '') + '.';
    if (!count) info.append(' ' + guide[english ? 'vide_en' : 'vide']);
    for (const hit of hits.slice(start, start + size)) {
      const entry = hit.e, item = node('li');
      const title = node('a', '', entry.k === 'equipes' && entry.h[0] ? entry.h[0] : entry.t);
      title.href = hit.url;
      const names = entry.eq.map(num => tr('Équipe ', 'Team ') + num);
      if (entry.k !== 'equipes') names.unshift(guide.types[entry.k][Number(english)]);
      const detail = node('div', 'search-proof');
      detail.append(node('span', 'search-kind', names.join(' · ')));
      detail.append(node('span', '', hit.reason + (hit.term ? ' · ' + hit.term : '')));
      if (hit.source) {
        const evidence = node('a', '', tr('Voir la notice ', 'View record ') + hit.source[2]);
        evidence.href = hit.source[Number(english)];
        detail.append(evidence);
      }
      item.append(title, detail);
      if (hit.text) item.append(excerpt(hit.text, hit.words));
      results.append(item);
    }
    if (pages > 1) {
      const pager = node('nav', 'search-pager');
      pager.setAttribute('aria-label', tr('Pages de résultats', 'Search result pages'));
      for (const [pos, text] of [[start / size, tr('Précédents', 'Previous')], [start / size + 2, tr('Suivants', 'Next')]]) {
        if (pos === start / size + 2) pager.append(node('span', '', start / size + 1 + ' / ' + pages));
        if (pos < 1 || pos > pages) continue;
        const link = node('a', '', text);
        const opts = new URLSearchParams({q, dans: scope.value, equipe: team?.value || '', page: pos});
        link.href = '?' + opts + '#search-count';
        pager.append(link);
      }
      dom('search-next').append(pager);
    }
    if (location.hash === '#search-count') info.scrollIntoView({behavior: 'instant'});
  }).catch(fail);
})();
