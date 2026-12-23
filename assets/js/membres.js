/*
 * membres.js - membres.html: key figures, "la constellation de l'unité" (network of the members) and the explorer of
 * the directory (same layout and classes as publications.html and theses.html: search band, list, filter ribbon).
 *
 * Data: assets/data/membres.json, written by scripts/build_site.py from the directory (content/membres), the PubMed
 * list of the unit (assets/data/publications.json: shared articles between members) and the theses registry
 * (assets/data/theses.json: supervisions). It holds no e-mail address.
 * Every text from the data is inserted with textContent, never as HTML. Without script, or if the data cannot be
 * loaded, the directory written by build_site.py (".mbx-fallback") stays on the page; once the explorer is drawn, that
 * fallback is removed from the page, so that the cards can reuse its anchors (membres.html#m-<id>).
 */

// ---------------------------------------------------------------------------
// PARAMETERS
// ---------------------------------------------------------------------------
const CONFIG = {
  searchDelay: 180,                 // ms of calm typing before the list is filtered
  siteFoldBelow: 2,                 // work sites with fewer members than this are folded under "autres lieux"
  pickedMs: 4000,                   // how long a card reached by its address (#m-<id>) stays highlighted
  teams: [1, 2, 3, 4, 5],
  // ---- the constellation: everything is in the units of the SVG viewBox, so the picture is the same on every screen
  seed: 1144,
  regions: { 1: [264, 120], 2: [252, 390], 3: [522, 120], 4: [646, 318], 5: [111, 240] },
  mobileRegions: { 1: [276, 110], 2: [97, 510], 3: [343, 268], 4: [301, 590], 5: [98, 222] },
  // One waypoint per route, clear of the team names and the unit emblem.
  routes: {
    "1-2": [280, 262], "1-3": [394, 69], "1-4": [467, 191], "1-5": [161, 133],
    "2-3": [471, 304], "2-4": [463, 438], "2-5": [159, 347],
    "3-4": [624, 182], "3-5": [331, 215], "4-5": [462, 360],
  },
  mobileRoutes: {
    "1-2": [153, 324], "1-3": [376, 154], "1-4": [276, 454], "1-5": [167, 107],
    "2-3": [216, 458], "2-4": [190, 621], "2-5": [60, 364],
    "3-4": [391, 426], "3-5": [234, 237], "4-5": [158, 420],
  },
  spread: 12.5,
  regionPad: 14,
  nodeR: 4.7,
  hitR: 10,
  minGap: 19,
  iterations: 320,                  // steps of the layout simulation (run once, synchronously)
  linkLength: 46,
  dust: 140,                        // decorative specks of the night sky
};

const root = document.getElementById("explorateur");
const english = document.documentElement.lang === "en";
const tr = (fr, en) => english ? en : fr;
const reader = document.querySelector(".co-reader");
const interactive = reader?.dataset.chart !== "off";

function selectedPaper() {
  const key = location.hash.slice(1);
  if (!/^co-pub-(?:pmid-[1-9][0-9]{0,8}|[a-f0-9]{20})$/.test(key)) return null;
  const item = document.getElementById(key);
  return reader?.contains(item) && item.classList.contains("co-story") ? item : null;
}

function sharedAddress() {
  const language = document.querySelector(".utility-links .lang");
  if (location.hash.startsWith("#co-") && !selectedPaper()) {
    history.replaceState(null, "", location.pathname + location.search + "#constellation");
    document.getElementById("constellation")?.scrollIntoView();
  }
  if (language) language.hash = selectedPaper() || location.hash === "#constellation" || location.hash.startsWith("#vue-") ? location.hash : "";
}

if (root && window.fetch) {
  sharedAddress();
  addEventListener("hashchange", sharedAddress);
  if (english && !interactive) document.querySelector(".mbx-overview").classList.add("is-unavailable");
  else if (english && !selectedPaper() && location.hash !== "#constellation" && window.IntersectionObserver) {
    // The existing English list works without the graph or its dataset.
    const lazy = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { lazy.disconnect(); start(); }
    }, { rootMargin: "480px" });
    lazy.observe(document.getElementById("constellation"));
  } else start();
}

// ---------------------------------------------------------------------------
// SMALL HELPERS
// ---------------------------------------------------------------------------
const SVGNS = "http://www.w3.org/2000/svg";
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) { e.className = cls; }
  if (text !== undefined && text !== null) { e.textContent = text; }
  return e;
}
function svg(tag, attrs, cls) {
  const e = document.createElementNS(SVGNS, tag);
  if (cls) { e.setAttribute("class", cls); }
  Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, String(v)));
  return e;
}
function button(cls, text) { const b = el("button", cls, text); b.type = "button"; return b; }
/** Lower case, accents removed: "Déclèves" -> "decleves". */
function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
function plural(n, one, many) { return n + " " + (n > 1 || (english && !n) ? many : one); }
/** "Hôpital Bichat – Claude-Bernard (Paris 18e)" -> "hopital-bichat-claude-bernard-paris-18e" (for the address). */
function slug(s) { return fold(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function reduced() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
function frDate(iso) { return iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : ""; }
/** Small seeded pseudo-random generator (mulberry32): same sequence for the same seed. */
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Scroll without the smooth animation of the site (html { scroll-behavior: smooth }) when asked, or if reduced motion. */
function scrollToEl(e, block, instant) {
  e.scrollIntoView({ behavior: instant || reduced() ? "instant" : "smooth", block: block || "start" });
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function start() {
  let data;
  try {
    const r = await fetch(root.dataset.src, { cache: "no-cache" });
    if (!r.ok) { throw new Error(r.status); }
    data = await r.json();
    if (!data.membres || !data.membres.length) { throw new Error("vide"); }
  } catch (e) {
    // the directory written by build_site.py stays on the page, with its own filters (main.js)
    document.querySelector(".mbx-overview").classList.add("is-unavailable");
    if (!english) root.querySelector(".pubx-status").textContent = "La liste interactive n'a pas pu être chargée ; voici l'annuaire complet.";
    return;
  }
  const ctx = prepare(data);
  if (english) {
    let picked = "";
    const sky = Constellation(ctx, id => {
      picked = picked === id ? "" : id;
      sky.update(() => true, picked);
    });
    document.querySelector(".mbx-overview").hidden = false;
    sky.draw();
    sky.update(() => true, "");
    addEventListener("hashchange", () => {
      if (picked) { picked = ""; sky.update(() => true, picked); }
    });
    return;
  }
  const explorer = Explorer(ctx);
  if (interactive) {
    const sky = Constellation(ctx, (id) => explorer.network(id));
    explorer.onChange((match, picked) => sky.update(match, picked));
    document.querySelector(".mbx-overview").hidden = false;
    sky.draw();
  }
  explorer.start();
  document.querySelector('.directory-shortcuts a[href="#explorateur"]').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    root.querySelector('#pubx-q').focus({ preventScroll: true });
    scrollToEl(root, 'start');
  });
}

function memberAffiliation(m) {
  return m.equipe ? tr("Équipe ", "Team ") + m.equipe : "UMR-S 1144";
}

/**
 * Fields used by the filters, the list and the constellation, plus the graph:
 *   nb  member id -> Set of the ids it is linked to (co-authors, thesis supervision),
 *   co  co-author lines [a, b, shared articles], sup  supervision lines [director, doctoral student].
 * The same neighbours serve the tooltip, the highlight, the click, the "Réseau d'un membre" list and the tests.
 */
function prepare(data) {
  const roles = data.roles.map(([key, one, many]) => ({ key, one, many }));
  const roleOrder = new Map(roles.map((r, i) => [r.key, i]));
  const members = data.membres;
  const byId = new Map(members.map((m) => [m.id, m]));
  const siteNames = new Map();                    // slug -> name
  members.forEach((m) => {
    m.nomComplet = (m.prenom + " " + m.nom).trim();
    m.nomListe = (m.nom + " " + m.prenom).trim();
    m.siteKeys = m.sites.map((s) => { siteNames.set(slug(s), s); return slug(s); });
    m.rank = roleOrder.has(m.role) ? roleOrder.get(m.role) : roles.length;
    m.direction = m.direction || [];
    m.supervised = m.encadrement ? m.encadrement.en_cours + m.encadrement.soutenues : 0;
    m._sort = fold(m.nom + " " + m.prenom);
    m._letter = (fold(m.nom).replace(/[^a-z]/g, "")[0] || "#").toUpperCase();
    m._text = fold([m.prenom, m.nom, m.grade, (m.grade || "").replace(/-/g, ""), m.grade_label, m.role_label, m.fonction, m.these, m.site,
      m.direction.map((d) => d[0]).join(" "), (data.equipes || {})[m.equipe], m.equipe ? "equipe " + m.equipe : "UMR-S 1144"].join(" \u0001 "));
  });
  const nb = new Map(members.map((m) => [m.id, new Set()]));
  const co = [], sup = [], seen = new Set();
  members.forEach((m) => Object.entries(m.coauteurs || {}).forEach(([other, n]) => {
    if (n >= 1 && byId.has(other) && m.id < other) {
      co.push([m.id, other, n]);
      nb.get(m.id).add(other);
      nb.get(other).add(m.id);
    }
  }));
  members.forEach((m) => m.direction.forEach(([, id]) => {
    if (id && byId.has(id) && id !== m.id && !seen.has(id + ">" + m.id)) {
      seen.add(id + ">" + m.id);
      sup.push([id, m.id]);
      nb.get(id).add(m.id);
      nb.get(m.id).add(id);
    }
  }));
  members.forEach((m) => { m.links = nb.get(m.id).size; });
  return { data, members, byId, roles, siteNames, nb, co, sup, ...sharedPapers(data, byId), teamNames: data.equipes || {} };
}

/** Index each paper once per team pair, including papers signed by three or more teams. */
function sharedPapers(data, byId) {
  const papers = [], pairs = new Map();
  for (const ref of data.references || []) {
    const ids = [...new Set(ref.signataires || ref.membres)].filter(id => byId.has(id));
    if (ids.length < 2) continue;
    const teams = [...new Set(ids.map(id => byId.get(id).equipe).filter(Boolean))].sort((a, b) => a - b);
    const paper = { ...ref, ids };
    papers.push(paper);
    teams.forEach((a, i) => teams.slice(i + 1).forEach(b => {
      const key = a + "-" + b;
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push(paper);
    }));
  }
  return { papers, pairs };
}

function pairName(key) {
  return tr("Équipes ", "Teams ") + key.replace("-", tr(" et ", " and "));
}

function PublicationPanel(ctx, figure, changeScope) {
  const panel = figure.querySelector(".mbx-evidence");
  const select = panel.querySelector("#mbx-scope");
  const year = panel.querySelector(".mbx-year");
  const paper = panel.querySelector(".mbx-paper");
  const chart = el("div", "mbx-history");
  chart.setAttribute("aria-hidden", "true");
  paper.before(chart);
  const paging = panel.querySelector(".mbx-paging");
  const previous = panel.querySelector(".mbx-prev"), next = panel.querySelector(".mbx-next");
  const { papers, pairs } = ctx;
  let member, teamScope = pairs.has("1-5") ? "1-5" : "", selection = [], articles = [], index = 0;

  // A continuous time axis, including years without papers. The adjacent select
  // offers the same counts, keyboard navigation and a larger touch target.
  function timeline(years) {
    chart.replaceChildren();
    chart.hidden = years.length < 2;
    if (chart.hidden) return;
    const counts = new Map(years.map(y => [y, 0]));
    for (const ref of selection) {
      const y = ref.date.slice(0, 4);
      if (counts.has(y)) counts.set(y, counts.get(y) + 1);
    }
    const max = Math.max(...counts.values());
    const start = Number(years.at(-1)), end = Number(years[0]);
    const bars = el("div", "mbx-bars");
    for (let i = start; i <= end; i++) {
      const count = counts.get(String(i)) || 0;
      const column = el("span", "mbx-column");
      if (count) {
        const bar = el("span");
        bar.style.height = (100 * count / max) + "%";
        column.append(bar);
        column.dataset.year = i;
        column.title = i + " · " + plural(count, "publication", "publications");
        column.addEventListener("click", () => {
          year.value = year.value === String(i) ? "" : String(i);
          applyYear();
        });
      }
      bars.append(column);
    }
    for (const y of years) {
      year.add(new Option(y + " (" + counts.get(y) + ")", y));
    }
    chart.append(bars, el("span", "", start), el("span", "", end));
  }

  function showPaper() {
    paper.replaceChildren();
    paging.hidden = articles.length < 2;
    const ref = articles[index];
    chart.querySelectorAll("[data-year]").forEach(c => {
      c.classList.toggle("is-current", c.dataset.year === ref?.date.slice(0, 4));
    });
    const focus = select.value === "focus" ? selectedPaper() : null;
    const ids = focus ? focus.dataset.people.split(" ") : (ref?.ids || []);
    changeScope(member || focus ? "" : teamScope, new Set(ids), member ? select.value : "");
    if (!ref) {
      paper.appendChild(el("p", "", focus
        ? tr("Aucun lien de cosignature interne établi pour cet article.", "No internal co-authorship established for this paper.")
        : tr("Aucune publication commune recensée pour cette sélection.", "No shared publications for this selection.")));
      return;
    }
    const meta = [ref.date.slice(0, 4), ref.revue_abr].filter(Boolean).join(" · ");
    paper.appendChild(el("p", "mbx-paper-meta", meta));
    paper.appendChild(el("h4", "mbx-paper-title", ref.titre));
    paper.appendChild(el("p", "mbx-affiliation", ref.unite
      ? tr("UMR-S 1144 citée en affiliation", "UMR-S 1144 listed in the affiliations")
      : tr("Affiliation à l’UMR-S 1144 non établie", "UMR-S 1144 affiliation unconfirmed")));
    const authors = el("details", "mbx-byline");
    const summary = el("summary");
    const faces = el("span", "mbx-faces");
    faces.setAttribute("aria-hidden", "true");
    for (const id of ref.ids.slice(0, 3)) {
      const m = ctx.byId.get(id);
      const badge = el("span", "t" + m.equipe, m.initiales);
      if (m.vignette) {
        const img = el("img");
        img.alt = "";
        img.loading = "lazy";
        img.onerror = () => img.remove();
        img.src = m.vignette;
        badge.append(img);
      }
      faces.append(badge);
    }
    summary.append(faces, plural(ref.ids.length, tr("signataire", "author"), tr("signataires", "authors")) + tr(" de l’annuaire", " in the directory"));
    authors.appendChild(summary);
    const names = el("ul", "mbx-credits");
    for (const id of ref.ids) {
      const m = ctx.byId.get(id);
      const item = el("li", "t" + m.equipe);
      const link = el("a", "", m.nomComplet);
      link.href = tr("membres/", "people/") + id + ".html";
      item.append(link, " · " + memberAffiliation(m));
      names.append(item);
    }
    authors.append(names);
    paper.appendChild(authors);
    const source = el("a", "mbx-paper-source", ref.pmid ? tr("Lire la notice PubMed", "View PubMed record") : tr("Voir la publication", "View publication"));
    source.href = ref.lien || "https://pubmed.ncbi.nlm.nih.gov/" + ref.pmid + "/";
    if (ref.pmid) { source.setAttribute("aria-label", source.textContent + " " + ref.pmid); }
    paper.appendChild(source);
    previous.disabled = index === 0;
    next.disabled = index === articles.length - 1;
    panel.querySelector(".mbx-page").textContent = (index + 1) + " / " + articles.length;
  }

  function applyYear() {
    articles = year.value ? selection.filter(ref => ref.date.slice(0, 4) === year.value) : selection;
    panel.querySelector(".mbx-paper-count").textContent = select.value === "focus"
      ? tr("Article sélectionné", "Selected paper") : plural(articles.length, "publication", "publications");
    index = 0;
    showPaper();
  }

  function applyScope() {
    const value = select.value;
    const story = selectedPaper();
    if (story && value === "focus") {
      selection = papers.filter(ref => "co-" + ref.ancre === story.id);
    } else if (member) {
      selection = papers.filter(ref => ref.ids.includes(member) && (!value || ref.ids.includes(value)));
    } else {
      teamScope = value;
      selection = pairs.get(value) || papers;
    }
    const years = [...new Set(selection.map(ref => ref.date.slice(0, 4)))].filter(y => /^[12]\d{3}$/.test(y)).sort().reverse();
    year.replaceChildren(new Option(tr("Toutes les années", "All years"), ""));
    timeline(years);
    year.hidden = years.length < 2;
    applyYear();
  }

  function setMember(id) {
    if (member === id) { return; }
    member = id;
    select.replaceChildren();
    panel.querySelector("label").textContent = id ? tr("Coauteur de ", "Co-author of ") + ctx.byId.get(id).nomComplet : tr("Collaboration entre équipes", "Collaboration between teams");
    select.add(new Option(id ? tr("Tous les coauteurs", "All co-authors") : tr("Toutes les équipes", "All teams"), ""));
    if (id) {
      Object.keys(ctx.byId.get(id).coauteurs || {}).map((key) => ctx.byId.get(key)).filter(Boolean)
        .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
        .forEach((m) => select.add(new Option(m.nomComplet, m.id)));
    } else {
      Array.from(pairs.keys()).sort().forEach(key => select.add(new Option(pairName(key), key)));
      select.value = teamScope;
      if (selectedPaper() && reader.dataset.mode === "auto") {
        select.add(new Option(tr("Article sélectionné", "Selected paper"), "focus"));
        select.value = "focus";
      }
    }
    applyScope();
  }
  addEventListener("hashchange", () => {
    if (!member) { member = undefined; setMember(""); }
  });
  select.addEventListener("change", applyScope);
  year.addEventListener("change", applyYear);
  previous.addEventListener("click", () => { index--; showPaper(); });
  next.addEventListener("click", () => { index++; showPaper(); });
  return { setMember, selectPair(key) {
    select.value = key;
    applyScope();
  } };
}

function Constellation(ctx, onPick) {
  const figure = document.querySelector(".mbx-const");
  const box = figure.querySelector(".mbx-const-svg");
  const narrow = matchMedia("(max-width: 580px)");
  const tip = figure.querySelector(".mbx-tip");
  const statusLine = figure.querySelector(".mbx-const-status");
  let W;
  const nodes = new Map();                        // id -> { m, x, y, g (svg group) }
  const lines = [];                               // { a, b, e (svg line) }
  let hover = null, picked = "", match = () => true, nameLayer = null;

  const routes = new Map();
  let scope = "", authors = new Set(), coauthor = "";
  const panel = PublicationPanel(ctx, figure, (key, people, other) => {
    scope = key;
    authors = people;
    coauthor = other;
    // Clear the transient tooltip when the selection changes.
    hover = null;
    tip.hidden = true;
    paint();
  });

  /** Team sizes come from the current roster. Centres adapt to the viewport. */
  const manager = m => m.role === "gestionnaire" || (!m.equipe && fold(m.fonction) === "gestionnaire");
  const managers = ctx.members.filter(manager);
  const regions = CONFIG.teams.map((n) => {
    const roster = ctx.members.filter((m) => m.equipe === n);
    const people = roster.filter((m) => m.role !== "gestionnaire");
    return { n, people, count: roster.length };
  }).filter((region) => region.people.length);
  const unitMembers = ctx.members.filter(m => !m.equipe && !manager(m));

  /**
   * Layout, computed once: stars start on a sunflower spiral inside their region, then a small simulation moves them
   * (springs along the lines, collisions, gentle pull to the centre of the region) while keeping each star inside its
   * region. Fixed seed and fixed order: the same picture on every load and every screen.
   */
  function layout(fixed) {
    const rnd = prng(CONFIG.seed);
    const pts = [];
    const gap = narrow.matches ? 16.5 : CONFIG.minGap;
    regions.forEach((reg) => {
      const inner = reg.r - CONFIG.regionPad;
      reg.people.forEach((m, i) => {
        const a = i * 2.39996323 + rnd() * 0.3, d = inner * Math.sqrt((i + 0.5) / reg.people.length);
        pts.push({ m, reg, x: reg.cx + Math.cos(a) * d, y: reg.cy + Math.sin(a) * d });
      });
    });
    // A zero-radius anchor keeps a unit-level star in its own place during relaxation.
    fixed.forEach(({ m, x, y }) => {
      pts.push({ m, x, y, reg: { cx: x, cy: y, r: CONFIG.regionPad } });
    });
    const at = new Map(pts.map((p) => [p.m.id, p]));
    const springs = ctx.co.map(([a, b, n]) => [at.get(a), at.get(b), Math.min(1, 0.35 + n * 0.08)])
      .concat(ctx.sup.map(([a, b]) => [at.get(a), at.get(b), 0.6]));
    // Cross-team springs span the distance between the regions. Short springs here
    // would pull prolific co-authors into a single knot at the edge of each disc.
    const restLengths = springs.map(([p, q]) => p.reg === q.reg ? CONFIG.linkLength :
      Math.hypot(p.reg.cx - q.reg.cx, p.reg.cy - q.reg.cy) * 0.88);
    for (let k = 0; k < CONFIG.iterations; k++) {
      const alpha = 1 - k / CONFIG.iterations;
      springs.forEach(([p, q, s], i) => {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
        const f = (d - restLengths[i]) / d * 0.03 * s * alpha;
        p.x += dx * f; p.y += dy * f; q.x -= dx * f; q.y -= dy * f;
      });
      pts.forEach((p) => { p.x += (p.reg.cx - p.x) * 0.012 * alpha; p.y += (p.reg.cy - p.y) * 0.012 * alpha; });
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const p = pts[i], q = pts[j];
          const dx = q.x - p.x, dy = q.y - p.y;
          // Écarter les paires impossibles avant de calculer la distance exacte.
          if (Math.abs(dx) >= gap || Math.abs(dy) >= gap) continue;
          const d = Math.hypot(dx, dy);
          if (d < gap) {
            const push = (gap - (d || 0.01)) / 2, ux = d ? dx / d : 1, uy = d ? dy / d : 0;
            p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push;
          }
        }
      }
      pts.forEach((p) => {                         // keep the star inside its region
        const dx = p.x - p.reg.cx, dy = p.y - p.reg.cy, d = Math.hypot(dx, dy), max = p.reg.r - CONFIG.regionPad;
        if (d > max) { p.x = p.reg.cx + dx / d * max; p.y = p.reg.cy + dy / d * max; }
      });
    }
    return pts;
  }

  function roleLabel(m) {
    if (manager(m)) return tr("Gestionnaire", "Unit manager");
    if (!english) return m.role_label || "Statut non renseigné";
    return { chef: "Team leadership", doctorant: "PhD student", gestionnaire: "Unit manager" }[m.role] || "Directory profile";
  }
  /** Each bridge joins two team orbits. Its button shows distinct papers, not member pairs. */
  function bridges(defs, compact, height) {
    const paths = svg("g", { "aria-hidden": "true" }, "mbx-bridges");
    const badges = svg("g", {}, "mbx-badges");
    const stops = compact ? CONFIG.mobileRoutes : CONFIG.routes;
    const mask = svg("mask", { id: "mbx-sky-mask", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height });
    mask.appendChild(svg("rect", { width: W, height, fill: "white" }));
    for (const r of regions) {
      mask.appendChild(svg("circle", { cx: r.cx, cy: r.cy, r: r.r + 1, fill: "black" }));
    }
    defs.appendChild(mask);
    paths.setAttribute("mask", "url(#mbx-sky-mask)");
    routes.clear();
    for (const key of [...ctx.pairs.keys()].sort()) {
      const [a, b] = key.split("-").map(Number);
      const from = regions.find(r => r.n === a), to = regions.find(r => r.n === b);
      if (!from || !to || !stops[key]) continue;
      const count = ctx.pairs.get(key).length;
      const [x, y] = stops[key];
      const id = "mbx-ink-" + key;
      const gradient = svg("linearGradient", { id, gradientUnits: "userSpaceOnUse",
        x1: from.cx, y1: from.cy, x2: to.cx, y2: to.cy });
      gradient.append(svg("stop", { offset: .15, "stop-color": "var(--t" + a + ")" }),
        svg("stop", { offset: .85, "stop-color": "var(--t" + b + ")" }));
      defs.appendChild(gradient);
      // The quadratic reaches the numbered waypoint at t = 0.5.
      const cx = 2 * x - (from.cx + to.cx) / 2, cy = 2 * y - (from.cy + to.cy) / 2;
      const d = `M${from.cx} ${from.cy} Q${cx} ${cy} ${to.cx} ${to.cy}`;
      const arc = svg("g", { stroke: "url(#" + id + ")" }, "mbx-bridge");
      arc.style.setProperty("--weight", Math.min(7, 1 + Math.sqrt(count) * .75));
      arc.append(svg("path", { d }, "mbx-ribbon"), svg("path", { d }, "mbx-thread"));
      paths.appendChild(arc);
      const label = pairName(key) + ", " + plural(count, "publication", "publications");
      const badge = svg("g", { transform: `translate(${x} ${y})`, tabindex: 0, role: "button",
        "aria-label": label, "aria-controls": "mbx-scope", "data-pair": key }, "mbx-badge");
      const radius = (compact ? 16.5 : 12.5) + Math.max(0, String(count).length - 2) * 3;
      const title = svg("title");
      title.textContent = label;
      const number = svg("text", { y: compact ? 5.4 : 4.2 });
      number.textContent = count;
      badge.append(title, svg("circle", { r: radius + 5 }, "mbx-target"),
        svg("circle", { r: radius + 2.8 }, "mbx-bezel"), svg("circle", { r: radius }, "mbx-count"), number);
      badge.appendChild(svg("path", { d: "M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6Z",
        transform: `translate(0 ${-radius - 3})` }, "mbx-spark"));
      badges.appendChild(badge);
      routes.set(key, { arc, badge });
      const choose = () => {
        const value = !picked && scope === key ? "" : key;
        if (picked) onPick(picked);
        panel.selectPair(value);
      };
      badge.addEventListener("click", choose);
      badge.addEventListener("keydown", event => {
        if (event.key === " " || event.key === "Enter") { event.preventDefault(); choose(); }
        if (event.key === "Escape" && scope) { panel.selectPair(""); }
      });
      for (const type of ["pointerenter", "pointerleave", "focus", "blur"]) {
        badge.addEventListener(type, () => arc.classList.toggle("is-over", badge.matches(":hover, :focus-visible")));
      }
    }
    box.appendChild(paths);
    return badges;
  }

  function draw() {
    const compact = narrow.matches;
    W = compact ? 432 : 760;
    const H = compact ? 710 : 512;
    const center = { x: W / 2, y: H / 2 };
    const centres = narrow.matches ? CONFIG.mobileRegions : CONFIG.regions;
    regions.forEach(reg => {
      [reg.cx, reg.cy] = centres[reg.n];
      reg.r = (compact ? 10.7 : CONFIG.spread) * Math.sqrt(reg.people.length) + CONFIG.regionPad;
    });
    // Clearing the SVG fires focusout synchronously. Suspend painting until
    // both layers are attached again, then restore keyboard position.
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset : null;
    const activeId = focused?.id || box.querySelector('.mbx-node[tabindex="0"]')?.dataset.id;
    nameLayer = null;
    nodes.clear();
    lines.length = 0;
    hover = null;
    tip.hidden = true;
    box.textContent = "";
    box.setAttribute("viewBox", "0 0 " + W + " " + H);
    // decorative night sky
    const rnd = prng(CONFIG.seed + 1);
    const dust = svg("g", { "aria-hidden": "true" }, "mbx-dust");
    for (let i = 0; i < CONFIG.dust; i++) {
      dust.appendChild(svg("circle", { cx: (rnd() * W).toFixed(1), cy: (rnd() * H).toFixed(1), r: (0.4 + rnd() * 1.1).toFixed(2), opacity: (0.15 + rnd() * 0.45).toFixed(2) }));
    }
    box.appendChild(dust);

    const orbits = svg("g", { transform: `translate(${center.x} ${center.y})`, "aria-hidden": "true" }, "mbx-sky-orbits");
    [[compact ? 166 : 262, compact ? 237 : 132, -18], [compact ? 184 : 306, compact ? 251 : 164, 12]].forEach(([rx, ry, tilt]) => {
      orbits.appendChild(svg("ellipse", { rx, ry, transform: `rotate(${tilt})` }));
    });
    box.appendChild(orbits);
    const defs = svg("defs");
    const light = svg("radialGradient", { id: "mbx-core-light", cx: "34%", cy: "28%", r: "82%" });
    [[0, "#fff5de"], [.66, "#ecd6c6"], [1, "#b88b8f"]].forEach(([offset, color]) => {
      light.appendChild(svg("stop", { offset, "stop-color": color }));
    });
    defs.appendChild(light);
    box.appendChild(defs);

    // Team regions and their roster counts.
    const labels = svg("g", { "aria-hidden": "true" });
    const regLayer = svg("g", { "aria-hidden": "true" }, "mbx-regions");
    regions.forEach((reg) => {
      const g = svg("g", {}, "mbx-region t" + reg.n);
      const glow = svg("radialGradient", { id: "mbx-cloud-" + reg.n, cx: "29%", cy: "24%", r: "90%" }, "t" + reg.n);
      [[0, .22], [.62, .065], [1, .02]].forEach(([offset, opacity]) => {
        glow.appendChild(svg("stop", { offset, "stop-color": "var(--team)", "stop-opacity": opacity }));
      });
      defs.appendChild(glow);
      g.appendChild(svg("circle", { cx: reg.cx, cy: reg.cy, r: reg.r, fill: `url(#mbx-cloud-${reg.n})` }, "mbx-region-disc"));
      g.appendChild(svg("circle", { cx: reg.cx, cy: reg.cy, r: reg.r + 5 }, "mbx-region-orbit"));
      const above = reg.n === 1 || reg.n === 5 || (!compact && reg.n === 3);
      const labelX = reg.n === 5 ? reg.cx - 27 : reg.cx;
      const label = svg("text", { x: labelX, y: above ? reg.cy - reg.r - 14 : reg.cy + reg.r + 26 }, "mbx-region-label t" + reg.n);
      label.textContent = tr("Équipe ", "Team ") + reg.n;
      const count = svg("tspan", { dx: 5 }, "mbx-region-count");
      count.textContent = "· " + reg.count;
      label.appendChild(count);
      labels.appendChild(label);
      regLayer.appendChild(g);
    });
    const badges = bridges(defs, compact, H);
    box.appendChild(regLayer);

    const fixed = [];
    managers.forEach((m, i) => {
      const angle = Math.PI + 2 * Math.PI * i / managers.length;
      fixed.push({ m, x: center.x + 49 * Math.cos(angle), y: center.y + 49 * Math.sin(angle) });
    });
    unitMembers.forEach((m, i) => {
      const angle = -Math.PI / 2 + 2 * Math.PI * i / unitMembers.length;
      fixed.push({ m, x: center.x + 68 * Math.cos(angle), y: center.y + 68 * Math.sin(angle) });
    });
    const pts = layout(fixed);
    pts.forEach((p) => nodes.set(p.m.id, { m: p.m, x: p.x, y: p.y, g: null }));

    // lines: co-authors (solid, opacity by number of shared articles), supervision (dashed)
    const lineLayer = svg("g", { "aria-hidden": "true" }, "mbx-lines");
    ctx.co.forEach(([a, b, n]) => {
      const p = nodes.get(a), q = nodes.get(b);
      const dx = q.x - p.x, dy = q.y - p.y;
      // Bend inter-team paths in a consistent direction even if author IDs sort in reverse.
      const bend = p.m.equipe === q.m.equipe ? 0 : (p.m.equipe < q.m.equipe ? 0.13 : -0.13);
      const cx = (p.x + q.x) / 2 - dy * bend, cy = (p.y + q.y) / 2 + dx * bend;
      const e = svg("path", { d: `M ${p.x} ${p.y} Q ${cx} ${cy} ${q.x} ${q.y}` }, "mbx-edge mbx-edge--co");
      if (p.m.equipe !== q.m.equipe) e.classList.add("is-cross");
      e.style.setProperty("--w", Math.min(0.38, 0.1 + n * 0.025).toFixed(2));
      lineLayer.appendChild(e);
      lines.push({ a, b, e, co: true });
    });
    ctx.sup.forEach(([a, b]) => {
      const p = nodes.get(a), q = nodes.get(b);
      const e = svg("line", { x1: p.x.toFixed(1), y1: p.y.toFixed(1), x2: q.x.toFixed(1), y2: q.y.toFixed(1) }, "mbx-edge mbx-edge--sup");
      lineLayer.appendChild(e);
      lines.push({ a, b, e });
    });
    box.appendChild(lineLayer);
    const core = svg("g", { transform: `translate(${center.x} ${center.y})`, "aria-hidden": "true" }, "mbx-core");
    core.appendChild(svg("circle", { r: 35, fill: "url(#mbx-core-light)" }, "mbx-core-disc"));
    core.appendChild(svg("circle", { r: 49 }, "mbx-core-orbit"));
    for (let angle = 0; angle < 360; angle += 30) {
      core.appendChild(svg("line", { x1: 0, x2: 0, y1: -39, y2: -41.5, transform: `rotate(${angle})` }, "mbx-core-tick"));
    }
    core.appendChild(svg("image", { x: -40, y: -40, width: 80, height: 80, href: "assets/img/brand/hero-planet.svg" }));
    const signature = svg("text", { y: 64 }, "mbx-core-name");
    signature.textContent = "UMR-S 1144";
    core.appendChild(signature);
    box.appendChild(core);
    box.appendChild(labels);
    box.appendChild(badges);

    // stars: filled for a member, a halo for a team co-director, a ring for a doctoral student; roving focus
    const starLayer = svg("g", {}, "mbx-stars");
    let first = true;
    ctx.members.forEach((m) => {
      const n = nodes.get(m.id);
      const g = svg("g", { transform: "translate(" + n.x.toFixed(1) + " " + n.y.toFixed(1) + ")", tabindex: (activeId ? m.id === activeId : first) ? 0 : -1, role: "button",
        "aria-label": m.nomComplet + ", " + roleLabel(m) + ", " + memberAffiliation(m) +
          ", " + (m.links ? plural(m.links, tr("lien", "link"), tr("liens", "links")) : tr("aucun lien", "no links")) }, "mbx-node t" + m.equipe + (m.role === "doctorant" ? " is-doc" : "") + (m.role === "chef" ? " is-chef" : ""));
      first = false;
      g.dataset.id = m.id;
      g.appendChild(svg("circle", { r: CONFIG.hitR }, "mbx-hit"));
      g.appendChild(svg("circle", { r: CONFIG.nodeR + 2 }, "mbx-signer"));
      if (m.role === "chef") { g.appendChild(svg("circle", { r: CONFIG.nodeR + 4 }, "mbx-halo")); }
      if (manager(m)) {
        g.appendChild(svg("path", { d: "M0 -7 Q1 -1.5 6 0 Q1 1.5 0 7 Q-1 1.5 -6 0 Q-1 -1.5 0 -7Z" }, "mbx-star mbx-manager"));
      } else {
        g.appendChild(svg("circle", { r: m.role === "doctorant" ? CONFIG.nodeR - 1 : CONFIG.nodeR }, "mbx-star"));
      }
      n.g = g;
      starLayer.appendChild(g);
    });
    box.appendChild(starLayer);
    nameLayer = svg("g", { "aria-hidden": "true" }, "mbx-names");
    box.appendChild(nameLayer);

    starLayer.addEventListener("pointerover", (e) => { const g = e.target.closest(".mbx-node"); if (g) { setHover(g.dataset.id); } });
    starLayer.addEventListener("pointerout", (e) => { const g = e.target.closest(".mbx-node"); if (g && !g.contains(e.relatedTarget)) { setHover(null); } });
    starLayer.addEventListener("focusin", (e) => { const g = e.target.closest(".mbx-node"); if (g) { setHover(g.dataset.id); } });
    starLayer.addEventListener("focusout", () => setHover(null));
    starLayer.addEventListener("click", (e) => {
      const g = e.target.closest(".mbx-node");
      if (!g) { return; }
      onPick(g.dataset.id);
    });
    starLayer.addEventListener("keydown", keys);
    paint();
    if (focused?.id) nodes.get(focused.id)?.g.focus({ preventScroll: true });
    if (focused?.pair) routes.get(focused.pair)?.badge.focus({ preventScroll: true });
  }

  /** Arrow keys: the nearest star in that direction takes the focus; Enter or Space: its network; Escape: clear. */
  function keys(e) {
    const g = e.target.closest(".mbx-node");
    if (!g) { return; }
    const from = nodes.get(g.dataset.id);
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (dir) {
      e.preventDefault();
      let best = null, bestScore = Infinity;
      nodes.forEach((n) => {
        const dx = n.x - from.x, dy = n.y - from.y, along = dx * dir[0] + dy * dir[1];
        if (n === from || along <= 0) { return; }
        const across = Math.abs(dx * dir[1] - dy * dir[0]);
        const score = along + across * 2.5;            // prefer stars straight ahead
        if (score < bestScore) { bestScore = score; best = n; }
      });
      if (best) { g.setAttribute("tabindex", "-1"); best.g.setAttribute("tabindex", "0"); best.g.focus(); }
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick(g.dataset.id);
    } else if (e.key === "Escape" && picked) {
      onPick(picked);                                // the same id again clears the selection
    }
  }

  function setHover(id) {
    hover = id;
    paint();
    if (id) { showTip(id); } else { tip.hidden = true; }
  }

  function showTip(id) {
    const n = nodes.get(id), m = n.m;
    tip.textContent = "";
    tip.appendChild(el("strong", "", m.nomComplet));
    tip.appendChild(el("span", "mbx-tip-role", roleLabel(m) + " · " + memberAffiliation(m)));
    if (m.publications > 0) { tip.appendChild(el("span", "", plural(m.publications, "publication", "publications") + tr(" dans la liste des publications de l'unité", " in the publication catalogue"))); }
    const sups = ctx.sup.filter(([a, b]) => a === id || b === id).length;
    tip.appendChild(el("span", "mbx-tip-links", m.links
      ? plural(m.links, tr("lien", "link"), tr("liens", "links")) + tr(" dans la constellation", " in the network")
        + (sups ? tr(" (dont ", " (including ") + plural(sups, tr("direction de thèse", "PhD supervision"), tr("directions de thèse", "PhD supervisions")) + ")" : "")
      : tr("Aucun lien recensé", "No recorded links")));
    tip.hidden = false;
    const fig = figure.getBoundingClientRect(), r = n.g.getBoundingClientRect();
    const half = Math.min(150, fig.width / 2 - 8);
    tip.style.left = Math.min(Math.max(r.left + r.width / 2 - fig.left, half + 4), fig.width - half - 4) + "px";
    tip.style.top = r.top - fig.top - 6 + "px";
  }

  /** Classes of stars and lines from: the list filters (match), the hovered star, the picked network. */
  function paint() {
    if (!nameLayer) { return; }
    const focus = hover || picked || null;
    const near = focus ? (coauthor && !hover ? new Set([coauthor]) : ctx.nb.get(focus)) : null;
    box.classList.toggle("is-focus", !!focus);
    routes.forEach(({ arc, badge }, key) => {
      arc.classList.toggle("is-selected", scope === key);
      badge.setAttribute("aria-pressed", String(scope === key));
    });
    nodes.forEach((n, id) => {
      n.g.classList.toggle("is-author", authors.has(id));
      n.g.setAttribute("aria-pressed", String(id === picked));
      n.g.classList.toggle("is-out", !match(id));
      n.g.classList.toggle("is-hot", id === focus);
      n.g.classList.toggle("is-near", !!near && near.has(id));
      n.g.classList.toggle("is-picked", id === picked);
    });
    lines.forEach((l) => {
      const inPair = coauthor && (l.a === coauthor || l.b === coauthor);
      l.e.classList.toggle("is-scope", !!l.co && (inPair || (authors.has(l.a) && authors.has(l.b))));
      l.e.classList.toggle("is-out", !match(l.a) || !match(l.b));
      l.e.classList.toggle("is-hot", !!focus && (l.a === focus || l.b === focus) && (!coauthor || hover || inPair));
    });
    // Keep the selected names in the clear upper-left area of both layouts.
    // The tooltip already identifies the star being explored with the mouse or keyboard.
    const key = [picked, coauthor].filter(Boolean).join(" ");
    if (nameLayer.dataset.selection === key) return;
    nameLayer.dataset.selection = key;
    nameLayer.replaceChildren();
    if (!picked) return;
    if (coauthor) nameLayer.append(svg("path", { d: "M14 33v40" }));
    [picked, coauthor].filter(Boolean).forEach((id, i) => {
      const m = ctx.byId.get(id);
      const entry = svg("g", { transform: "translate(14 " + (33 + 40 * i) + ")" }, "t" + m.equipe);
      entry.append(svg("circle", { r: 5 }));
      nameLayer.append(entry);
      [m.prenom, m.nom].forEach((part, j) => {
        const name = svg("text", { x: 12, y: j ? 10 : -6 }, "mbx-star-name");
        name.textContent = part;
        entry.append(name);
        if (name.getComputedTextLength() > 152) {
          name.setAttribute("textLength", 152);
          name.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
      });
    });
  }

  /** From the explorer: which members match the list filters, and the picked network (member id or ""). */
  function update(m, p) {
    match = m;
    picked = p || "";
    panel.setMember(picked);
    paint();
    statusLine.textContent = "";
    statusLine.hidden = !picked;
    if (picked) {
      const who = ctx.byId.get(picked);
      if (english) {
        const profile = el("a", "mbx-linkbtn", who.nomComplet);
        profile.href = "people/" + who.id + ".html";
        const clear = button("mbx-linkbtn mbx-linkbtn--ghost", "Clear selection");
        clear.addEventListener("click", () => onPick(picked));
        statusLine.append(profile, " · " + plural(who.links, "link", "links") + " ", clear);
        return;
      }
      statusLine.appendChild(el("strong", "", "Réseau de " + who.nomComplet));
      statusLine.appendChild(document.createTextNode(" : " + plural(who.links, "membre relié", "membres reliés") + ", affichés avec cette personne dans la liste. "));
      const see = button("mbx-linkbtn", "Voir la liste");
      see.addEventListener("click", () => scrollToEl(root, "start"));
      const clear = button("mbx-linkbtn mbx-linkbtn--ghost", "Effacer");
      clear.addEventListener("click", () => onPick(picked));
      statusLine.appendChild(see);
      statusLine.appendChild(clear);
    }
  }

  narrow.addEventListener("change", draw);
  return { draw, update };
}

// ---------------------------------------------------------------------------
// THE EXPLORER
// ---------------------------------------------------------------------------
function Explorer(ctx) {
  // Retain the server-rendered contact links when enhancing the directory.
  const contacts = new Map(Array.from(root.querySelectorAll(".mbx-fallback .member"), row =>
    [row.id.slice(2), row.querySelector('a[href^="mailto:"]')]));
  const { members, byId, roles, siteNames, nb } = ctx;
  const activeLabel = root.querySelector('[data-scope="actuel"]')?.textContent || "Membres actuels";
  const isCurrent = m => m.actuel ?? !["these-soutenue", "doctorat-annonce"].includes(m.categorie);
  const $ = (s) => root.querySelector(s);
  const top = $(".pubx-top"), q = $("#pubx-q"), sortSel = $("#pubx-tri"), rail = $(".pubx-rail");
  const roleBox = $(".mbx-roles"), teamBox = $(".pubx-teams"), siteBox = $(".mbx-sites");
  const orcidBox = $("#mbx-orcid"), respBox = $("#mbx-resp"), netSel = $("#mbx-reseau");
  const status = $(".pubx-status"), active = $(".pubx-active"), jump = $(".mbx-jump"), list = $(".mbx-list");
  const moreBtn = $(".pubx-more-toggle"), moreN = $(".pubx-more-n");
  const teams = CONFIG.teams.concat(members.some((m) => !m.equipe) ? [0] : []);
  // sites, the most frequent first; the rarest are folded
  const siteCount = new Map();
  members.forEach((m) => m.siteKeys.forEach((k) => siteCount.set(k, (siteCount.get(k) || 0) + 1)));
  const siteOrder = Array.from(siteCount.keys()).sort((a, b) => siteCount.get(b) - siteCount.get(a) || siteNames.get(a).localeCompare(siteNames.get(b), "fr"));
  let sitesOpen = false;
  let listeners = [];
  let current = [];

  const defaults = () => ({ q: "", statut: "", eq: [], site: "", orcid: false, resp: false, reseau: "", tri: "statut" });
  let state = defaults();

  // ---- address <-> state ----
  function readAddress() {
    const p = new URLSearchParams(location.search), s = defaults();
    s.q = p.get("q") || "";
    const st = p.get("statut");
    s.statut = st === "actuel" || st === "nr" || roles.some((r) => r.key === st) ? st : "";
    s.eq = (p.get("eq") || p.get("equipe") || "").split(",").filter((x) => x !== "").map(Number).filter((n) => teams.includes(n));
    s.site = p.get("site") === "nr" || siteNames.has(p.get("site")) ? p.get("site") : "";
    s.orcid = p.get("orcid") === "1";
    s.resp = p.get("resp") === "1";
    s.reseau = byId.has(p.get("reseau")) ? p.get("reseau") : "";
    s.tri = ["nom", "equipe", "statut"].includes(p.get("tri")) ? p.get("tri") : s.tri;
    return s;
  }
  function writeAddress(push, keepHash) {
    const p = new URLSearchParams(), d = defaults();
    if (state.q) { p.set("q", state.q); }
    if (state.statut) { p.set("statut", state.statut); }
    if (state.eq.length) { p.set("eq", state.eq.slice().sort().join(",")); }
    if (state.site) { p.set("site", state.site); }
    if (state.orcid) { p.set("orcid", "1"); }
    if (state.resp) { p.set("resp", "1"); }
    if (state.reseau) { p.set("reseau", state.reseau); }
    if (state.tri !== d.tri) { p.set("tri", state.tri); }
    const url = location.pathname + (p.toString() ? "?" + p.toString() : "") + (keepHash ? location.hash : "");
    if (url !== location.pathname + location.search + (keepHash ? location.hash : "")) { history[push ? "pushState" : "replaceState"](null, "", url); }
  }

  // ---- filtering ----
  const words = () => fold(state.q).split(/[\s’'-]+/).filter(Boolean);
  function passes(m, skip, w) {
    skip = skip || {};
    if (!skip.statut && state.statut) {
      const match = state.statut === "actuel" ? isCurrent(m)
        : state.statut === "nr" ? m.statut_non_renseigne || !m.role : m.role === state.statut;
      if (!match) return false;
    }
    if (!skip.eq && state.eq.length && !state.eq.includes(m.equipe)) { return false; }
    if (!skip.site && state.site && (state.site === "nr" ? m.siteKeys.length > 0 : !m.siteKeys.includes(state.site))) { return false; }
    if (!skip.orcid && state.orcid && !m.orcid) { return false; }
    if (!skip.resp && state.resp && !m.fonction) { return false; }
    if (!skip.reseau && state.reseau && m.id !== state.reseau && !nb.get(state.reseau).has(m.id)) { return false; }
    return w.every((x) => m._text.includes(x));
  }
  const byName = (a, b) => a._sort.localeCompare(b._sort, "fr");
  /** Groups of the list for the chosen order: [{ key, label, sub, items }] */
  function grouped(items) {
    const groups = new Map();
    const add = (key, label, sub, m) => { if (!groups.has(key)) { groups.set(key, { key, label, sub, items: [] }); } groups.get(key).items.push(m); };
    if (state.tri === "equipe") {
      items.slice().sort((a, b) => (a.equipe || 9) - (b.equipe || 9) || a.rank - b.rank || byName(a, b))
        .forEach((m) => add("equipe-" + m.equipe, m.equipe ? "Équipe " + m.equipe : "Rattachement à l’unité", m.equipe ? ctx.teamNames[m.equipe] || "" : "Membres rattachés à l'unité", m));
    } else if (state.tri === "statut") {
      items.slice().sort((a, b) => a.rank - b.rank || byName(a, b)).forEach((m) => {
        const r = roles.find((x) => x.key === m.role);
        add("statut-" + (m.role || "nr"), r ? r.many : "Statut non renseigné", "", m);
      });
    } else {
      items.slice().sort(byName).forEach((m) => add("lettre-" + m._letter.toLowerCase(), m._letter, "", m));
    }
    return Array.from(groups.values());
  }

  // ---- controls ----
  function typeRow(cls, value, label) {
    const b = button("pubx-type " + cls);
    b.dataset.value = value;
    b.appendChild(el("span", "mbx-type-name", label));
    b.appendChild(el("span", "pubx-type-n"));
    return b;
  }
  function build() {
    // status (groups of the team sidebar, only those present, then "Non renseigné")
    roleBox.appendChild(typeRow("mbx-type--all", "", "Tous les statuts"));
    roleBox.appendChild(typeRow("", "actuel", activeLabel));
    roles.filter((r) => members.some((m) => m.role === r.key)).forEach((r) => roleBox.appendChild(typeRow("", r.key, r.many)));
    roleBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-value]");
      if (!b) { return; }
      state.statut = b.dataset.value === state.statut ? "" : b.dataset.value;
      changed();
    });

    // teams: large cards, as on publications.html
    const all = button("pubx-team pubx-team--all");
    all.dataset.team = "all";
    all.innerHTML = '<span class="pubx-team-name">Toutes les équipes</span><span class="pubx-team-n"></span>';
    teamBox.appendChild(all);
    teams.forEach((n) => {
      const b = button("pubx-team" + (n ? " t" + n : " mbx-team--none"));
      b.dataset.team = String(n);
      b.innerHTML = '<span class="pubx-team-swatch" aria-hidden="true"></span>' +
        '<span class="pubx-team-text"><span class="pubx-team-name"></span><span class="pubx-team-sub"></span></span>' +
        '<span class="pubx-team-n"></span><span class="pubx-team-share" aria-hidden="true"><span></span></span>';
      b.querySelector(".pubx-team-swatch").textContent = n ? String(n) : "✦";
      b.querySelector(".pubx-team-name").textContent = n ? "Équipe " + n : "Rattachement à l’unité";
      b.querySelector(".pubx-team-sub").textContent = n ? ctx.teamNames[n] || "" : "Membres rattachés directement à l’unité";
      teamBox.appendChild(b);
    });
    teamBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-team]");
      if (!b) { return; }
      if (b.dataset.team === "all") { state.eq = []; }
      else {
        const n = Number(b.dataset.team);
        state.eq = state.eq.includes(n) ? state.eq.filter((x) => x !== n) : state.eq.concat(n);
      }
      changed();
    });

    // work sites
    siteBox.appendChild(typeRow("mbx-type--all", "", "Tous les lieux"));
    siteOrder.forEach((k) => {
      const b = typeRow(siteCount.get(k) < CONFIG.siteFoldBelow ? "mbx-site--rare" : "", k, siteNames.get(k));
      siteBox.appendChild(b);
    });
    if (members.some((m) => !m.siteKeys.length)) { siteBox.appendChild(typeRow("mbx-type--nr", "nr", "Non renseigné")); }
    const rare = siteOrder.filter((k) => siteCount.get(k) < CONFIG.siteFoldBelow).length;
    if (rare) {
      const more = button("mbx-more-sites");
      more.setAttribute("aria-expanded", "false");
      more.textContent = "Afficher les " + rare + " autres lieux";
      more.addEventListener("click", () => { sitesOpen = !sitesOpen; renderSiteFold(); });
      siteBox.appendChild(more);
    }
    siteBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-value]");
      if (!b) { return; }
      state.site = b.dataset.value === state.site ? "" : b.dataset.value;
      changed();
    });

    orcidBox.addEventListener("change", () => { state.orcid = orcidBox.checked; changed(); });
    respBox.addEventListener("change", () => { state.resp = respBox.checked; changed(); });

    // "Réseau d'un membre": the list equivalent of a click in the constellation
    members.slice().sort(byName).forEach((m) => {
      const o = el("option", "", m.nom + " " + m.prenom + " (" + plural(m.links, "lien", "liens") + ")");
      o.value = m.id;
      netSel.appendChild(o);
    });
    netSel.addEventListener("change", () => { state.reseau = netSel.value; changed(); });

    let timer = 0;
    q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { state.q = q.value.trim(); changed(); }, CONFIG.searchDelay); });
    top.addEventListener("submit", (e) => { e.preventDefault(); state.q = q.value.trim(); changed(); });
    sortSel.addEventListener("change", () => { state.tri = sortSel.value; changed(); });
    $(".pubx-reset").addEventListener("click", () => { state = Object.assign(defaults(), { tri: state.tri }); changed(); });
    $(".pubx-csv").addEventListener("click", exportCSV);
    moreBtn.addEventListener("click", () => {
      const open = moreBtn.getAttribute("aria-expanded") !== "true";
      moreBtn.setAttribute("aria-expanded", String(open));
      rail.classList.toggle("is-open", open);
    });
    active.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-clear]");
      if (!b) { return; }
      const what = b.dataset.clear;
      if (what === "all") { state = Object.assign(defaults(), { tri: state.tri }); }
      else if (what.startsWith("eq")) { const n = Number(what.slice(2)); state.eq = state.eq.filter((x) => x !== n); }
      else if (what === "orcid" || what === "resp") { state[what] = false; }
      else { state[what] = ""; }
      changed();
    });
    jump.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-target]");
      const head = b && document.getElementById(b.dataset.target);
      if (head) { scrollToEl(head, "start"); }
    });
  }

  function renderSiteFold() {
    const btn = siteBox.querySelector(".mbx-more-sites");
    if (!btn) { return; }
    // a folded site stays visible while it is the chosen one (the toggle then steps aside)
    const chosenRare = siteBox.querySelector(".mbx-site--rare[aria-pressed='true']") !== null;
    siteBox.classList.toggle("is-open", sitesOpen || chosenRare);
    btn.hidden = chosenRare && !sitesOpen;
    btn.setAttribute("aria-expanded", String(sitesOpen));
    btn.textContent = sitesOpen ? "Masquer les lieux les moins fréquents"
      : "Afficher les " + siteBox.querySelectorAll(".mbx-site--rare").length + " autres lieux";
  }

  function sync() {
    q.value = state.q;
    sortSel.value = state.tri;
    orcidBox.checked = state.orcid;
    respBox.checked = state.resp;
    netSel.value = state.reseau;
  }
  function changed(push) { sync(); render(push); }

  // ---- rendering ----
  /** Counts of each choice with the other filters applied (cross-filtering); each group sums to its total. */
  function counts(w) {
    const role = {}, team = {}, site = {};
    let roleTotal = 0, teamTotal = 0, siteTotal = 0, orcidN = 0, respN = 0;
    members.forEach((m) => {
      if (passes(m, { statut: true }, w)) {
        roleTotal++;
        const k = m.role || "nr";
        role[k] = (role[k] || 0) + 1;
        if (isCurrent(m)) role.actuel = (role.actuel || 0) + 1;
      }
      if (passes(m, { eq: true }, w)) { teamTotal++; team[m.equipe] = (team[m.equipe] || 0) + 1; }
      if (passes(m, { site: true }, w)) {
        siteTotal++;
        (m.siteKeys.length ? m.siteKeys : ["nr"]).forEach((k) => { site[k] = (site[k] || 0) + 1; });
      }
      if (m.orcid && passes(m, { orcid: true }, w)) { orcidN++; }
      if (m.fonction && passes(m, { resp: true }, w)) { respN++; }
    });
    roleBox.querySelectorAll("button[data-value]").forEach((b) => {
      const v = b.dataset.value;
      b.querySelector(".pubx-type-n").textContent = v ? role[v] || 0 : roleTotal;
      b.setAttribute("aria-pressed", String(state.statut === v));
    });
    const maxTeam = Math.max(1, ...Object.values(team));
    teamBox.querySelectorAll("button").forEach((b) => {
      const v = b.dataset.team, n = v === "all" ? teamTotal : team[Number(v)] || 0;
      b.querySelector(".pubx-team-n").textContent = n;
      if (v !== "all") { b.style.setProperty("--share", (n / maxTeam).toFixed(3)); }
      b.setAttribute("aria-pressed", String(v === "all" ? !state.eq.length : state.eq.includes(Number(v))));
    });
    siteBox.querySelectorAll("button[data-value]").forEach((b) => {
      const v = b.dataset.value;
      b.querySelector(".pubx-type-n").textContent = v ? site[v] || 0 : siteTotal;
      b.setAttribute("aria-pressed", String(state.site === v));
    });
    renderSiteFold();
    orcidBox.closest("label").querySelector(".mbx-switch-n").textContent = "(" + orcidN + ")";
    respBox.closest("label").querySelector(".mbx-switch-n").textContent = "(" + respN + ")";
  }

  function pills() {
    const out = [];
    if (state.q) { out.push(["q", "« " + state.q + " »"]); }
    if (state.statut) { const r = roles.find((x) => x.key === state.statut); out.push(["statut", state.statut === "actuel" ? activeLabel : r ? r.many : "Statut non renseigné"]); }
    state.eq.slice().sort().forEach((n) => out.push(["eq" + n, n ? "Équipe " + n : "Rattachement à l’unité"]));
    if (state.site) { out.push(["site", state.site === "nr" ? "Lieu non renseigné" : siteNames.get(state.site)]); }
    if (state.orcid) { out.push(["orcid", "Avec ORCID"]); }
    if (state.resp) { out.push(["resp", "Responsabilités"]); }
    if (state.reseau) { out.push(["reseau", "Réseau de " + byId.get(state.reseau).nomComplet]); }
    active.textContent = "";
    active.hidden = !out.length;
    out.forEach(([k, label]) => {
      const li = el("li"), b = button("pubx-pill" + (/^eq[1-5]$/.test(k) ? " t" + k.slice(2) : ""));
      b.dataset.clear = k;
      b.appendChild(el("span", "", label));
      b.appendChild(el("span", "pubx-pill-x", "×"));
      b.setAttribute("aria-label", "Retirer le filtre " + label);
      li.appendChild(b);
      active.appendChild(li);
    });
    if (out.length > 1) {
      const li = el("li"), b = button("pubx-pill pubx-pill--all", "Tout effacer");
      b.dataset.clear = "all";
      li.appendChild(b);
      active.appendChild(li);
    }
    const n = out.filter(([k]) => k !== "q").length;
    moreN.textContent = n ? String(n) : "";
    moreN.hidden = !n;
  }

  /** Text with the searched words in <mark> (built from text nodes, never as HTML). */
  function highlighted(parent, text, w) {
    const folded = fold(text);
    if (!w.length || folded.length !== text.length) { parent.appendChild(document.createTextNode(text)); return; }
    const marks = [];
    w.forEach((x) => { let i = folded.indexOf(x); while (i >= 0) { marks.push([i, i + x.length]); i = folded.indexOf(x, i + x.length); } });
    marks.sort((a, b) => a[0] - b[0]);
    let at = 0;
    marks.forEach(([s, e]) => {
      if (s < at) { return; }
      parent.appendChild(document.createTextNode(text.slice(at, s)));
      parent.appendChild(el("mark", "", text.slice(s, e)));
      at = e;
    });
    parent.appendChild(document.createTextNode(text.slice(at)));
  }

  function card(m, w) {
    const li = el("li", "mbx-card t" + m.equipe);
    li.id = "m-" + m.id;
    const body = el("div", "mbx-card-body");
    const header = el("div", "mbx-identity");
    const identity = el("div");
    const role = el("p", "mbx-role");
    highlighted(role, m.role_label || "Statut non renseigné", w);
    if (m.grade) {
      role.appendChild(document.createTextNode(" · "));
      const g = el("abbr", "mbx-grade");
      if (m.grade_label) { g.title = m.grade_label; }
      highlighted(g, m.grade, w);
      role.appendChild(g);
    }

    const name = el("h4", "mbx-name");
    const a = el("a");
    a.href = m.url;
    highlighted(a, m.prenom, w);
    a.appendChild(document.createTextNode(" "));
    const nom = el("span", "mbx-nom");
    highlighted(nom, m.nom, w);
    a.appendChild(nom);
    name.appendChild(a);
    identity.append(name, role);
    const monogramme = () => {
      const badge = el("span", "mbx-portrait initials t" + (m.equipe || "0"), m.initiales);
      badge.setAttribute("aria-hidden", "true");
      return badge;
    };
    if (m.vignette) {
      const portrait = el("img", "mbx-portrait");
      portrait.alt = "";
      portrait.width = portrait.height = 56;
      portrait.loading = "lazy";
      portrait.decoding = "async";
      portrait.addEventListener("error", () => portrait.replaceWith(monogramme()), { once: true });
      portrait.src = m.vignette;
      header.appendChild(portrait);
    } else { header.appendChild(monogramme()); }
    header.appendChild(identity);
    body.appendChild(header);

    const where = el("p", "mbx-where");
    if (m.equipe) {
      const t = el("a", "pubx-tag t" + m.equipe, "Équipe " + m.equipe);
      t.href = "equipe-" + m.equipe + ".html";
      if (ctx.teamNames[m.equipe]) { t.title = ctx.teamNames[m.equipe]; }
      where.appendChild(t);
    } else { where.appendChild(el("span", "pubx-tag mbx-tag--none", memberAffiliation(m))); }
    if (m.site) { const s = el("span", "mbx-site"); highlighted(s, m.site, w); where.appendChild(s); }
    if (m.fonction) { const f = el("p", "mbx-resp"); highlighted(f, m.fonction, w); body.appendChild(f); }
    body.appendChild(where);
    if (m.these) {
      const t = el("p", "mbx-thesis");
      t.appendChild(el("span", "mbx-label", "Thèse "));
      highlighted(t, m.these, w);
      body.appendChild(t);
    }
    if (m.direction.length) {
      const d = el("p", "mbx-dir");
      d.appendChild(el("span", "mbx-label", "Direction "));
      m.direction.forEach(([label, id], i) => {
        if (i) { d.appendChild(document.createTextNode(i === m.direction.length - 1 ? " et " : ", ")); }
        if (id && byId.has(id)) {
          const x = el("a", "pubx-member");
          x.href = byId.get(id).url;
          highlighted(x, label, w);
          d.appendChild(x);
        } else { highlighted(d, label, w); }
      });
      body.appendChild(d);
    }

    const links = el("p", "mbx-links");
    const contact = contacts.get(m.id);
    if (contact) { links.appendChild(contact.cloneNode(true)); }
    if (m.supervised) {
      const x = el("a", "mbx-link");
      x.href = "theses.html?dir=" + encodeURIComponent("m:" + m.id);
      x.textContent = plural(m.supervised, "thèse dirigée", "thèses dirigées") + (m.encadrement.en_cours ? " · " + m.encadrement.en_cours + " en cours" : "");
      x.setAttribute("aria-label", x.textContent + " · " + m.nomComplet);
      links.appendChild(x);
    }
    if (m.publications > 0) {
      const x = el("a", "mbx-link", plural(m.publications, "publication", "publications"));
      x.href = "publications.html?membre=" + encodeURIComponent(m.id);
      x.setAttribute("aria-label", plural(m.publications, "publication", "publications") + " de " + m.nomComplet + " dans la liste des publications de l'unité");
      links.appendChild(x);
    }
    if (m.links) {
      const x = button("mbx-netbtn", "Réseau · " + m.links);
      x.setAttribute("aria-label", x.textContent + (m.links === 1 ? " membre relié à " : " membres reliés à ") + m.nomComplet);
      x.addEventListener("click", () => { state.reseau = m.id; changed(true); scrollToEl(root, "start"); });
      links.appendChild(x);
    }
    if (m.orcid) {
      const x = el("a", "mbx-orcid", "ORCID");
      x.href = "https://orcid.org/" + m.orcid;
      x.setAttribute("aria-label", "Profil ORCID de " + m.nomComplet);
      links.appendChild(x);
    }
    if (links.children.length) { body.appendChild(links); }
    li.appendChild(body);
    return li;
  }

  function render(push) {
    const w = words();
    const shown = members.filter((m) => passes(m, null, w));
    const groups = grouped(shown);
    current = groups.flatMap((g) => g.items);
    counts(w);
    pills();
    list.textContent = "";
    jump.textContent = "";
    const frag = document.createDocumentFragment();
    groups.forEach((g) => {
      const sec = el("section", "mbx-group");
      sec.setAttribute("aria-labelledby", g.key);
      const head = el("h3", "mbx-group-head");
      head.id = g.key;
      head.appendChild(el("span", "mbx-group-label", g.label));
      if (g.sub) { head.appendChild(el("span", "mbx-group-sub", g.sub)); }
      head.appendChild(el("span", "mbx-group-n", String(g.items.length)));
      sec.appendChild(head);
      const ol = el("ol", "mbx-cards");
      g.items.forEach((m) => ol.appendChild(card(m, w)));
      sec.appendChild(ol);
      frag.appendChild(sec);
      const j = button("mbx-jump-btn", g.label);
      j.dataset.target = g.key;
      j.setAttribute("aria-label", g.label + " (" + plural(g.items.length, "membre", "membres") + ")");
      jump.appendChild(j);
    });
    list.appendChild(frag);
    jump.hidden = groups.length < 2;
    jump.dataset.tri = state.tri;
    if (!shown.length) {
      const none = el("div", "pubx-empty");
      none.appendChild(el("strong", "", "Aucun membre ne correspond à ces critères."));
      const reset = button("pubx-linkbtn", "Réinitialiser les filtres");
      reset.addEventListener("click", () => { state = Object.assign(defaults(), { tri: state.tri }); changed(); });
      none.appendChild(reset);
      list.appendChild(none);
    }
    status.textContent = "";
    status.appendChild(el("strong", "pubx-status-n", String(shown.length)));
    status.appendChild(document.createTextNode(shown.length > 1 ? " fiches" : " fiche"));
    if (shown.length !== members.length) { status.appendChild(el("span", "pubx-status-of", " sur " + members.length)); }
    writeAddress(push, keepHash);
    const ids = new Set(shown.map((m) => m.id));
    listeners.forEach((f) => f((id) => ids.has(id), state.reseau));
  }
  let keepHash = false;

  function exportCSV() {
    const cell = (v) => { v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = [["Nom", "Prénom", "Équipe", "Statut", "Grade", "Intitulé du grade", "Responsabilités", "Sujet de thèse", "Direction de thèse",
      "Lieu de travail", "ORCID", "Publications (liste des publications de l'unité)", "Thèses dirigées", "Page"]];
    current.forEach((m) => rows.push([m.nom, m.prenom, m.equipe || "", m.role_label, m.grade, m.grade_label, m.fonction, m.these,
      m.direction.map((d) => d[0]).join(", "), m.site, m.orcid ? "https://orcid.org/" + m.orcid : "", m.publications || "", m.supervised || "",
      new URL(m.url, location.href).href]));
    const link = el("a");
    link.href = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    link.download = "membres-umrs1144-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  // ---- the ribbon follows the page (same behaviour as publications.html and theses.html) ----
  function followRail() {
    const GAP = 16;
    const tabs = document.querySelector(".section-tabs");
    let topNow = null, lastY = window.scrollY, queued = false;
    const update = () => {
      queued = false;
      if (getComputedStyle(rail).position !== "sticky") { rail.style.removeProperty("--rail-top"); topNow = null; return; }
      const header = document.querySelector(".site-header");
      const high = (header ? header.offsetHeight : 73) + (tabs?.offsetHeight || 0) + GAP;
      const low = Math.min(high, window.innerHeight - rail.offsetHeight - GAP);
      const y = window.scrollY;
      topNow = topNow === null ? high : topNow - (y - lastY);
      topNow = Math.max(low, Math.min(high, topNow));
      lastY = y;
      rail.style.setProperty("--rail-top", Math.round(topNow) + "px");
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    if (window.ResizeObserver) { new ResizeObserver(queue).observe(rail); }
    update();
  }

  return {
    onChange(f) { listeners.push(f); },
    /** From the constellation: the network of a member (person and the members linked to them); same id again clears. */
    network(id) {
      if (state.reseau === id) { state.reseau = ""; }
      else { state = Object.assign(defaults(), { tri: state.tri, reseau: id }); }
      changed(true);
    },
    start() {
      const hash = /^#m-[a-z0-9-]+$/.test(location.hash) ? location.hash.slice(1) : "";
      state = readAddress();
      build();
      sync();
      // the directory written by build_site.py is removed before the cards (which reuse its ids) are drawn
      const fallback = root.querySelector(".mbx-fallback");
      if (fallback) { fallback.remove(); }
      top.hidden = false;
      rail.hidden = false;
      root.classList.add("is-ready");
      const up = ctx.data.mis_a_jour || {};
      const line = el("p", "pubfeed-updated pubx-updated", "Sources : annuaire de l'unité ; PubMed et ORCID, mis à jour le " + frDate(up.publications) +
        " ; theses.fr, mis à jour le " + frDate(up.theses) + ".");
      root.querySelector(".pubx-main").insertBefore(line, root.querySelector(".pubx-method"));
      const constellationAnchor = location.hash === "#constellation";
      const directoryAnchor = location.hash === "#explorateur" || location.hash.startsWith("#vue-");
      keepHash = !!hash || constellationAnchor || directoryAnchor || !!selectedPaper();
      render(false);
      keepHash = false;
      followRail();
      // membres.html#m-<id>: the card of that person, highlighted for a moment
      const target = hash && document.getElementById(hash);
      if (target) {
        requestAnimationFrame(() => {
          scrollToEl(target, "center", true);
          target.classList.add("is-picked");
          setTimeout(() => target.classList.remove("is-picked"), CONFIG.pickedMs);
        });
      } else if (selectedPaper()) {
        scrollToEl(selectedPaper(), "start", true);
      } else if (constellationAnchor) {
        scrollToEl(document.getElementById("constellation"), "start", true);
      } else if (directoryAnchor || state.q || state.eq.length || state.statut) {
        scrollToEl(root, "start", true);
      }
      addEventListener("popstate", () => {
        keepHash = true;
        state = readAddress(); sync(); render(false);
        keepHash = false;
      });
    },
  };
}
