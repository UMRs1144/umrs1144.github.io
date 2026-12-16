/*
 * publications.js - explorer of every team publication (publications.html), version 2.
 *
 * Layout: a search band on top; the list and its pages on the left; a filter ribbon on the right (teams as large
 * cards with their count and share, years as a clickable bar chart and two selects, type with counts, unit member,
 * "UMR-S 1144 affiliation" switch, CSV export). Above the list, every active filter is a pill that removes it.
 *
 * Data: assets/data/publications.json (scripts/publication_catalog.py, refreshed daily). If that file is missing,
 * the HTML references and yearly archives stay available without the filters.
 * The state lives in the address (?q=...&eq=1,3&de=2020&a=2024&type=synthese&page=2): a filtered view can be shared
 * and the back button works. publications.html#equipe-2 (links from the team pages) opens with team 2 selected.
 * Every text from the data is inserted with textContent, never as HTML.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // PARAMETERS
  // ---------------------------------------------------------------------------
  var english = document.documentElement.lang === "en";
  function tr(fr, en) { return english ? en : fr; }
  var teamLabel = tr("Équipe", "Team") + " ";
  var CONFIG = {
    perPageDefault: 20,
    perPageChoices: [10, 20, 50, 100],
    pagesAround: 1,            // numbered buttons on each side of the current page
    authorsShown: 10,          // authors written before the last one (members are always written)
    searchDelay: 180,          // ms of quiet typing before the list is filtered
    teams: [1, 2, 3, 4, 5],
    types: [["", tr("Tous les types", "All types")], ["article", tr("Articles originaux", "Original articles")], ["synthese", tr("Revues et méta-analyses", "Reviews and meta-analyses")],
            ["autre", tr("Éditoriaux, lettres, autres", "Editorials, letters and other works")]],
    typeTags: { synthese: tr("Revue ou méta-analyse", "Review or meta-analysis"), autre: tr("Éditorial, lettre ou autre", "Editorial, letter or other work") },
    months: english ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] :
            ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
  };

  var root = document.getElementById("explorateur");
  if (!root || !window.fetch || !window.URLSearchParams) { return; }

  // ---- elements ---------------------------------------------------------------
  function $(selector) { return root.querySelector(selector); }
  var top = $(".pubx-top"), q = $("#pubx-q"), sortSel = $("#pubx-tri"), rail = $(".pubx-rail");
  var teamBox = $(".pubx-teams"), hist = $(".pubx-hist"), fromSel = $("#pubx-de"), toSel = $("#pubx-a");
  var typeBox = $(".pubx-types"), memberSel = $("#pubx-membre"), unitBox = $("#pubx-unite");
  var status = $(".pubx-status"), perPage = $(".pubx-perpage"), perPageSel = $("#pubx-n");
  var active = $(".pubx-active"), list = $(".pubx-list"), pager = $(".pubx-pages");
  var moreBtn = $(".pubx-more-toggle"), moreN = $(".pubx-more-n");

  // ---- state ------------------------------------------------------------------
  var data = null;           // { articles: [...], membres: {...}, mis_a_jour: "" }
  var years = [];            // every year present, ascending
  var teamNames = {};        // full team titles, read from the "feeds and archives" cards of the page
  var state = defaults();
  var current = [];          // filtered and sorted selection (CSV export)

  function defaults() {
    return { q: "", eq: [], de: "", a: "", type: "", membre: "", unite: false, tri: "recent", page: 1, n: CONFIG.perPageDefault };
  }

  // ---------------------------------------------------------------------------
  // SMALL HELPERS
  // ---------------------------------------------------------------------------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text !== undefined && text !== null) { e.textContent = text; }
    return e;
  }

  function button(cls, text) {
    var b = el("button", cls, text);
    b.type = "button";
    return b;
  }

  /** Lower case, accents removed: "Déclèves" -> "decleves". */
  function fold(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  function frDate(iso) {
    return iso && iso.length >= 10 ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : iso || "";
  }

  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  function memberName(id, catalogue = data) {
    var m = catalogue.membres && catalogue.membres[id];
    return m ? m.prenom + " " + m.nom : id;
  }

  // ---------------------------------------------------------------------------
  // DATA
  // ---------------------------------------------------------------------------
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error(r.status); }
      return r.json();
    });
  }

  /** Fallback: the five team feeds (15 papers each) in the format of publications.json. */
  function fromFeeds() {
    return Promise.all(CONFIG.teams.map(function (n) {
      return getJSON("assets/data/pubmed-equipe-" + n + ".json").catch(function () { return null; });
    })).then(function (feeds) {
      var byId = {}, articles = [], updated = "";
      feeds.forEach(function (f) {
        if (!f) { return; }
        if (f.mis_a_jour > updated) { updated = f.mis_a_jour; }
        f.articles.forEach(function (a) {
          if (byId[a.pmid]) { byId[a.pmid].equipes.push(f.equipe); return; }
          byId[a.pmid] = {
            pmid: a.pmid, titre: a.titre, revue: a.revue, revue_abr: "", date: a.date, doi: a.doi,
            auteurs: a.auteurs.map(function (name, i) { return [name, "", i]; }),
            n_auteurs: a.auteurs.length + (a.et_al ? 1 : 0), membres: [], type: "article", unite: null, equipes: [f.equipe]
          };
          articles.push(byId[a.pmid]);
        });
      });
      if (!articles.length) { throw new Error("no data"); }
      return { articles: articles, membres: {}, mis_a_jour: updated, partiel: true };
    });
  }

  /** Precomputed fields used by the filters: folded search text, year. */
  function prepare(d) {
    var seen = {};
    d.articles.forEach(function (a, i) {
      if (!a.ancre) a.ancre = "pub-" + (a.pmid || i);
      a.annee = (a.date || "").slice(0, 4);
      var names = a.membres.map(function (id) { return memberName(id, d); });
      a._text = fold([a.titre, a.revue, a.revue_abr, a.pmid, a.doi, a.doi_aliases, a.numero_article, a.pages, a.date].concat(names, a.auteurs.map(function (x) { return x[0]; })).join(" \u0001 "));
      a._titre = fold(a.titre);
      a._revue = fold(a.revue);
      if (/^\d{4}$/.test(a.annee)) { seen[a.annee] = true; }
    });
    years = Object.keys(seen).sort();
    return d;
  }

  // ---------------------------------------------------------------------------
  // ADDRESS <-> STATE
  // ---------------------------------------------------------------------------
  function readAddress() {
    var p = new URLSearchParams(location.search), s = defaults();
    s.q = p.get("q") || "";
    s.eq = (p.get("eq") || "").split(",").map(Number).filter(function (n) { return CONFIG.teams.indexOf(n) >= 0; });
    var hash = /^#equipe-([1-5])$/.exec(location.hash);
    if (hash && !p.get("eq")) { s.eq = [Number(hash[1])]; }
    s.de = /^\d{4}$/.test(p.get("de")) ? p.get("de") : "";
    s.a = /^\d{4}$/.test(p.get("a")) ? p.get("a") : "";
    s.type = ["article", "synthese", "autre"].indexOf(p.get("type")) >= 0 ? p.get("type") : "";
    s.membre = p.get("membre") || "";
    s.unite = p.get("unite") === "1";
    s.tri = ["recent", "ancien", "titre", "revue"].indexOf(p.get("tri")) >= 0 ? p.get("tri") : "recent";
    s.n = CONFIG.perPageChoices.indexOf(Number(p.get("n"))) >= 0 ? Number(p.get("n")) : CONFIG.perPageDefault;
    s.page = Math.max(1, parseInt(p.get("page"), 10) || 1);
    return s;
  }

  /** push = true for a page change (the back button returns to the previous page). */
  function writeAddress(push) {
    var p = new URLSearchParams(), d = defaults();
    if (state.q) { p.set("q", state.q); }
    if (state.eq.length) { p.set("eq", state.eq.slice().sort().join(",")); }
    if (state.de) { p.set("de", state.de); }
    if (state.a) { p.set("a", state.a); }
    if (state.type) { p.set("type", state.type); }
    if (state.membre) { p.set("membre", state.membre); }
    if (state.unite) { p.set("unite", "1"); }
    if (state.tri !== d.tri) { p.set("tri", state.tri); }
    if (state.n !== d.n) { p.set("n", String(state.n)); }
    if (state.page > 1) { p.set("page", String(state.page)); }
    var url = location.pathname + (p.toString() ? "?" + p.toString() : "");
    if (url === location.pathname + location.search) { return; }
    history[push ? "pushState" : "replaceState"](null, "", url);
  }

  // ---------------------------------------------------------------------------
  // FILTERING
  // ---------------------------------------------------------------------------
  /** Does a paper pass every filter except the ones named in `skip` (used for the counts of each choice)? */
  function passes(a, skip, words) {
    skip = skip || {};
    if (!skip.eq && state.eq.length && !a.equipes.some(function (n) { return state.eq.indexOf(n) >= 0; })) { return false; }
    if (!skip.annee && state.de && a.annee < state.de) { return false; }
    if (!skip.annee && state.a && a.annee > state.a) { return false; }
    if (!skip.type && state.type && a.type !== state.type) { return false; }
    if (state.membre && a.membres.indexOf(state.membre) < 0) { return false; }
    if (state.unite && !a.unite) { return false; }
    for (var i = 0; i < words.length; i++) { if (a._text.indexOf(words[i]) < 0) { return false; } }
    return true;
  }

  // Accepter la référence telle qu’elle est copiée depuis la barre d’adresse.
  function queryWords() {
    var raw = state.q.trim();
    var pmid = /^(?:https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/|pmid\s*:\s*)(\d+)\/?(?:[?#].*)?$/i.exec(raw);
    if (pmid) { return [pmid[1]]; }
    var doi = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi\s*:\s*)(10\.\d{4,9}\/[^?#]+)/i.exec(raw);
    if (doi) {
      try { return [fold(decodeURIComponent(doi[1]))]; }
      catch (_) { return [fold(doi[1])]; }
    }
    return fold(raw).split(/\s+/).filter(Boolean);
  }

  function sorted(items) {
    var by = {
      recent: function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; },
      ancien: function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; },
      titre: function (x, y) { return x._titre.localeCompare(y._titre, "fr"); },
      revue: function (x, y) { return x._revue.localeCompare(y._revue, "fr") || (x.date < y.date ? 1 : -1); }
    }[state.tri];
    return items.slice().sort(by);
  }

  // ---------------------------------------------------------------------------
  // CONTROLS (built once from the data)
  // ---------------------------------------------------------------------------
  function buildTeams() {
    var all = button("pubx-team pubx-team--all");
    all.dataset.team = "0";
    all.innerHTML = '<span class="pubx-team-name">' + tr("Toutes les équipes", "All teams") + '</span><span class="pubx-team-n"></span>';
    teamBox.appendChild(all);
    CONFIG.teams.forEach(function (n) {
      var b = button("pubx-team t" + n);
      b.dataset.team = String(n);
      b.innerHTML = '<span class="pubx-team-swatch" aria-hidden="true">' + n + '</span>' +
        '<span class="pubx-team-text"><span class="pubx-team-name">' + teamLabel + n + '</span><span class="pubx-team-sub"></span></span>' +
        '<span class="pubx-team-n"></span><span class="pubx-team-share" aria-hidden="true"><span></span></span>';
      b.querySelector(".pubx-team-sub").textContent = teamNames[n] || "";
      if (teamNames[n]) { b.title = teamLabel + n + " · " + teamNames[n]; }
      teamBox.appendChild(b);
    });
    teamBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-team]");
      if (!b) { return; }
      var n = Number(b.dataset.team);
      if (n === 0) { state.eq = []; }
      else if (state.eq.indexOf(n) >= 0) { state.eq = state.eq.filter(function (x) { return x !== n; }); }
      else { state.eq = state.eq.concat(n); }
      if (state.eq.length === CONFIG.teams.length) { state.eq = []; }
      changed();
    });
  }

  var plot = el("div", "pubx-plot"), ticks = el("div", "pubx-ticks");
  var readout = el("output", "pubx-readout"), bars = [], scale = [];

  // Reserve space for both endpoints, then label only the decades (or half-decades) that fit.
  function labelYears() {
    var width = ticks.clientWidth;
    if (!width || !years.length) { return; }
    var first = Number(years[0]), last = Number(years[years.length - 1]);
    var unit = width / (last - first + 1);
    var gap = parseFloat(getComputedStyle(ticks).fontSize) * 3.25;
    ticks.textContent = "";
    function tick(year, x) {
      var label = el("span", "", year);
      label.style.left = x + "px";
      ticks.appendChild(label);
    }
    var edge = Math.min(width / 2, Math.max(unit / 2, gap * .4));
    tick(first, edge);
    if (width - 2 * edge < gap) { return; }
    var step = unit >= gap ? 1 : unit * 5 >= gap ? 5 : 10;
    var previous = edge;
    for (var y = first + 1; y < last; y++) {
      var x = (y - first + .5) * unit;
      if (y % step === 0 && x - previous >= gap && width - edge - x >= gap) {
        tick(y, x);
        previous = x;
      }
    }
    tick(last, width - edge);
  }

  function inspectYear(bar) {
    if (!bar) { return; }
    var old = plot.querySelector(".is-inspected");
    if (old) { old.classList.remove("is-inspected"); old.tabIndex = -1; }
    bar.classList.add("is-inspected");
    bar.tabIndex = 0;
    readout.textContent = bar.getAttribute("aria-label");
  }

  function buildYears() {
    if (!years.length) { hist.hidden = true; return; }
    hist.classList.add("pubx-timeline");
    var controls = el("div", "pubx-inspect");
    function browse(direction, label) {
      var b = button("pubx-browse", direction < 0 ? "‹" : "›");
      b.setAttribute("aria-label", label);
      b.addEventListener("click", function () {
        var i = bars.indexOf(plot.querySelector(".is-inspected"));
        inspectYear(bars[(i + direction + bars.length) % bars.length]);
      });
      return b;
    }
    controls.append(browse(-1, tr("Consulter l’année précédente", "Previous year")), readout, browse(1, tr("Consulter l’année suivante", "Next year")));
    ticks.setAttribute("aria-hidden", "true");
    hist.append(controls, plot, ticks);
    // Keep an empty column for years absent from the source, so time is linear.
    plot.style.gridTemplateColumns = "repeat(" + (years[years.length - 1] - years[0] + 1) + ", minmax(0, 1fr))";
    [0, 50, 100].forEach(function (percent) {
      var line = el("span", "pubx-gridline");
      line.style.bottom = percent + "%";
      line.setAttribute("aria-hidden", "true");
      plot.appendChild(line);
      scale.push(line);
    });
    var first = el("option", "", tr("début", "earliest")), last = el("option", "", tr("aujourd'hui", "latest"));
    first.value = last.value = "";
    fromSel.appendChild(first);
    toSel.appendChild(last);
    years.forEach(function (y) {
      var o1 = el("option", "", y), o2 = el("option", "", y);
      o1.value = o2.value = y;
      fromSel.appendChild(o1);
      toSel.appendChild(o2);
      var bar = button("pubx-bar");
      bar.dataset.year = y;
      bar.style.gridColumn = y - years[0] + 1;
      bar.appendChild(el("span", "pubx-bar-fill"));
      bar.addEventListener("pointerenter", function () { inspectYear(bar); });
      bar.addEventListener("focus", function () { inspectYear(bar); });
      bar.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") { return; }
        e.preventDefault();
        var next = bars[bars.indexOf(bar) + (e.key === "ArrowLeft" ? -1 : 1)];
        if (next) { next.focus(); }
      });
      bars.push(bar);
      plot.appendChild(bar);
    });
    labelYears();
    if (window.ResizeObserver) { new ResizeObserver(labelYears).observe(ticks); }
    else {
      window.addEventListener("resize", labelYears);
      moreBtn.addEventListener("click", function () { requestAnimationFrame(labelYears); });
    }
    hist.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-year]");
      if (!b) { return; }
      var y = b.dataset.year;
      if (state.de === y && state.a === y) { state.de = state.a = ""; }          // second click: all years again
      else if (e.shiftKey && (state.de || state.a)) {                          // shift + click: extend the range
        var lo = state.de || years[0], hi = state.a || years[years.length - 1];
        state.de = y < lo ? y : lo;
        state.a = y > hi ? y : hi;
      } else { state.de = state.a = y; }
      changed();
    });
    fromSel.addEventListener("change", function () {
      state.de = fromSel.value;
      if (state.de && state.a && state.a < state.de) { state.a = state.de; }
      changed();
    });
    toSel.addEventListener("change", function () {
      state.a = toSel.value;
      if (state.de && state.a && state.de > state.a) { state.de = state.a; }
      changed();
    });
  }

  function buildTypes() {
    CONFIG.types.forEach(function (t) {
      var b = button("pubx-type");
      b.dataset.type = t[0];
      b.innerHTML = '<span class="pubx-type-name"></span><span class="pubx-type-n"></span>';
      b.querySelector(".pubx-type-name").textContent = t[1];
      typeBox.appendChild(b);
    });
    typeBox.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-type]");
      if (!b) { return; }
      state.type = b.dataset.type === state.type ? "" : b.dataset.type;
      changed();
    });
  }

  function buildMembers() {
    // unit members who appear in the list, as in the directory: "DECLEVES Xavier", by family name
    var members = Object.keys(data.membres || {}).map(function (id) { return { id: id, m: data.membres[id] }; });
    members.sort(function (x, y) {
      return fold(x.m.nom).localeCompare(fold(y.m.nom), "fr") || fold(x.m.prenom).localeCompare(fold(y.m.prenom), "fr");
    });
    members.forEach(function (x) {
      var o = el("option", "", x.m.nom + " " + x.m.prenom + tr(" (équipe ", " (Team ") + x.m.equipe + ")");
      o.value = x.id;
      memberSel.appendChild(o);
    });
    if (!members.length) { memberSel.closest(".pubx-group").hidden = true; }
    memberSel.addEventListener("change", function () { state.membre = memberSel.value; changed(); });
  }

  function buildControls() {
    document.querySelectorAll(".pubx-source").forEach(function (card) {      // team titles, from the cards below
      var n = /equipe-(\d)/.exec(card.id), sub = card.querySelector(".h-sub");
      if (n && sub) { teamNames[n[1]] = sub.textContent.trim(); }
    });
    buildTeams();
    buildYears();
    buildTypes();
    buildMembers();
    if (data.partiel) { unitBox.closest(".pubx-group").hidden = true; typeBox.closest(".pubx-group").hidden = true; }

    var timer = 0;
    q.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = q.value.trim(); changed(); }, CONFIG.searchDelay);
    });
    top.addEventListener("submit", function (e) { e.preventDefault(); state.q = q.value.trim(); changed(); });
    sortSel.addEventListener("change", function () { state.tri = sortSel.value; changed(); });
    unitBox.addEventListener("change", function () { state.unite = unitBox.checked; changed(); });
    perPageSel.addEventListener("change", function () { state.n = Number(perPageSel.value); changed(); });
    $(".pubx-reset").addEventListener("click", function () { state = defaults(); changed(); });
    $(".pubx-csv").addEventListener("click", exportCSV);
    root.querySelectorAll("[data-format]").forEach(function (b) {
      b.addEventListener("click", function () { bibliographicFile(b.dataset.format); });
    });
    // narrow screens: the ribbon is folded above the list behind "Filtres" (the CSS opens it on wide screens)
    moreBtn.addEventListener("click", function () {
      var open = moreBtn.getAttribute("aria-expanded") !== "true";
      moreBtn.setAttribute("aria-expanded", String(open));
      rail.classList.toggle("is-open", open);
    });
    active.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-clear]");
      if (!b) { return; }
      var what = b.dataset.clear;
      if (what === "q") { state.q = ""; }
      else if (what === "annees") { state.de = state.a = ""; }
      else if (what.indexOf("eq") === 0) { var n = Number(what.slice(2)); state.eq = state.eq.filter(function (x) { return x !== n; }); }
      else if (what === "unite") { state.unite = false; }
      else { state[what] = ""; }
      changed();
    });
    pager.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-page]");
      if (!b || b.disabled) { return; }
      state.page = Number(b.dataset.page);
      render(true);
      root.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      status.focus({ preventScroll: true });
    });
  }

  /** Puts the state into the controls (after loading, a reset or the back button). */
  function syncControls() {
    q.value = state.q;
    sortSel.value = state.tri;
    fromSel.value = state.de;
    toSel.value = state.a;
    memberSel.value = state.membre;
    if (memberSel.value !== state.membre) { state.membre = ""; memberSel.value = ""; }
    unitBox.checked = state.unite;
    perPageSel.value = String(state.n);
  }

  function changed() {
    state.page = 1;
    syncControls();
    render(false);
  }

  // ---------------------------------------------------------------------------
  // RENDERING
  // ---------------------------------------------------------------------------
  /** Text with every searched word wrapped in <mark>, built from text nodes only. */
  function highlighted(parent, text, words) {
    var folded = fold(text);
    // fold() keeps the length of Latin text, so positions in the folded text match the original
    if (!words.length || folded.length !== text.length) { parent.appendChild(document.createTextNode(text)); return parent; }
    var marks = [];
    words.forEach(function (w) {
      var i = folded.indexOf(w);
      while (i >= 0) { marks.push([i, i + w.length]); i = folded.indexOf(w, i + w.length); }
    });
    marks.sort(function (x, y) { return x[0] - y[0]; });
    var at = 0;
    marks.forEach(function (m) {
      if (m[0] < at) { return; }
      parent.appendChild(document.createTextNode(text.slice(at, m[0])));
      parent.appendChild(el("mark", "", text.slice(m[0], m[1])));
      at = m[1];
    });
    parent.appendChild(document.createTextNode(text.slice(at)));
    return parent;
  }

  function authorsLine(a, words) {
    var line = el("p", "pubx-authors"), prev = -1;
    var authors = a.auteurs;
    if (authors.length > 15) {
      authors = authors.filter(function (x, k) { return x[1] || k < CONFIG.authorsShown || k === a.auteurs.length - 1; });
    }
    authors.forEach(function (x, k) {
      if (k > 0) { line.appendChild(document.createTextNode(x[2] > prev + 1 ? ", …, " : ", ")); }
      if (x[1]) {
        var link = el("a", "pubx-member");
        link.href = english ? "people/" + x[1] + ".html" : "membres/" + x[1] + ".html";
        highlighted(link, x[0], words);
        line.appendChild(link);
      } else {
        highlighted(line, x[0], words);
      }
      prev = x[2];
    });
    var lastShown = a.auteurs.length ? a.auteurs[a.auteurs.length - 1][2] : -1;
    if (a.n_auteurs > a.auteurs.length && lastShown !== a.n_auteurs - 1) { line.appendChild(document.createTextNode(" et al.")); }
    if (a.n_auteurs > CONFIG.authorsShown + 1) { line.appendChild(el("span", "pubx-nauthors", " · " + a.n_auteurs + tr(" auteurs", " authors"))); }
    return line;
  }

  /** One paper: a date column (day and month, year in large figures) and the reference. */
  function item(a, words) {
    var li = el("li", "pubx-item" + (a.equipes.length ? " t" + a.equipes[0] : ""));
    if (a.ancre) li.id = a.ancre;
    var when = el("div", "pubx-when");
    var month = Number((a.date || "").slice(5, 7));
    when.appendChild(el("span", "pubx-when-d", month ? (a.date.length >= 10 ? Number(a.date.slice(8, 10)) + " " : "") + CONFIG.months[month - 1] : ""));
    when.appendChild(el("span", "pubx-when-y", a.annee));
    li.appendChild(when);

    var body = el("div", "pubx-body");
    var h = el("h3", "pubx-title");
    var title = el("a");
    title.href = a.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/" : a.doi ? "https://doi.org/" + encodeURI(a.doi).replace(/#/g, "%23") : a.url;
    highlighted(title, a.titre, words);
    h.appendChild(title);
    body.appendChild(h);
    if (a.auteurs.length) { body.appendChild(authorsLine(a, words)); }

    var meta = el("p", "pubx-meta");
    var journal = el("cite", "pubx-journal");
    highlighted(journal, a.revue || a.revue_abr, words);
    meta.appendChild(journal);
    var details = [a.volume && "vol. " + a.volume, a.numero && tr("n° ", "no. ") + a.numero,
      a.numero_article ? "art. " + a.numero_article : a.pages && "p. " + a.pages].filter(Boolean);
    if (details.length) { meta.appendChild(el("span", "", details.join(", "))); }
    a.equipes.forEach(function (n) { meta.appendChild(el("span", "pubx-tag t" + n, teamLabel + n)); });
    if (CONFIG.typeTags[a.type]) { meta.appendChild(el("span", "pubx-tag pubx-tag--type", CONFIG.typeTags[a.type])); }
    if (a.retire) { meta.appendChild(el("span", "pubx-tag pubx-tag--warn", tr("Article rétracté", "Retracted article"))); }
    var links = el("span", "pubx-links");
    if (a.pmid) {
      var pm = el("a", "", "PubMed");
      pm.href = title.href;
      pm.setAttribute("aria-label", "PubMed " + a.pmid);
      links.appendChild(pm);
    }
    if (a.doi) {
      var doi = el("a", "", "DOI");
      doi.href = "https://doi.org/" + encodeURI(a.doi).replace(/#/g, "%23");
      doi.setAttribute("aria-label", "DOI " + a.doi);
      links.appendChild(doi);
    }
    if (a.acces_ouvert) {
      var free = el("a", "", tr("Accès ouvert", "Open access"));
      free.href = a.acces_ouvert;
      links.appendChild(free);
    }
    addCopy(links, title);
    meta.appendChild(links);
    body.appendChild(meta);
    li.appendChild(body);
    return li;
  }

  function addCopy(links, title) {
    if (navigator.clipboard && navigator.clipboard.writeText && /^https?:/.test(title.href)) {
      var copy = button("pubx-copy", tr("Copier le lien", "Copy link"));
      copy.setAttribute("aria-live", "polite");
      copy.addEventListener("click", async function () {
        try {
          await navigator.clipboard.writeText(title.href);
          copy.textContent = tr("Lien copié", "Link copied");
        } catch (_) {
          copy.textContent = tr("Copie impossible", "Could not copy link");
        }
        setTimeout(function () { copy.textContent = tr("Copier le lien", "Copy link"); }, 2500);
      });
      links.appendChild(copy);
    }
  }

  function pageButton(label, page, opts) {
    var b = button("pubx-page" + (opts.cls ? " " + opts.cls : ""), label);
    b.dataset.page = String(page);
    if (opts.current) { b.setAttribute("aria-current", "page"); }
    if (opts.disabled) { b.disabled = true; }
    if (opts.aria) { b.setAttribute("aria-label", opts.aria); }
    return b;
  }

  function renderPager(pages) {
    pager.textContent = "";
    pager.hidden = pages <= 1;
    if (pages <= 1) { return; }
    var p = state.page, around = CONFIG.pagesAround;
    pager.appendChild(pageButton(tr("‹ Précédente", "‹ Previous"), p - 1, { disabled: p === 1, cls: "pubx-page--step", aria: tr("Page précédente", "Previous page") }));
    var nums = el("span", "pubx-page-nums");
    var shown = [1, pages];
    for (var i = p - around; i <= p + around; i++) { if (i > 1 && i < pages) { shown.push(i); } }
    if (p - around === 3) { shown.push(2); }                 // no "…" standing for a single page
    if (p + around === pages - 2) { shown.push(pages - 1); }
    shown = shown.filter(function (v, k) { return shown.indexOf(v) === k; }).sort(function (x, y) { return x - y; });
    shown.forEach(function (n, k) {
      if (k > 0 && n > shown[k - 1] + 1) { nums.appendChild(el("span", "pubx-gap", "…")); }
      nums.appendChild(pageButton(String(n), n, { current: n === p, aria: "Page " + n + (n === p ? tr(", page actuelle", ", current page") : "") }));
    });
    pager.appendChild(nums);
    pager.appendChild(el("span", "pubx-page-of", p + " / " + pages));
    pager.appendChild(pageButton(tr("Suivante ›", "Next ›"), p + 1, { disabled: p === pages, cls: "pubx-page--step", aria: tr("Page suivante", "Next page") }));
  }

  /** Counts on the ribbon: what each choice would give with the other filters unchanged. */
  function renderCounts(words, scope) {
    var perTeam = {}, perYear = {}, perType = { "": 0 }, total = 0;
    scope.forEach(function (a) {
      if (passes(a, { eq: true }, words)) {
        total++;
        a.equipes.forEach(function (n) { perTeam[n] = (perTeam[n] || 0) + 1; });
      }
      if (passes(a, { annee: true }, words)) { perYear[a.annee] = (perYear[a.annee] || 0) + 1; }
      if (passes(a, { type: true }, words)) { perType[""]++; perType[a.type] = (perType[a.type] || 0) + 1; }
    });
    var maxTeam = 1;
    CONFIG.teams.forEach(function (n) { maxTeam = Math.max(maxTeam, perTeam[n] || 0); });
    teamBox.querySelectorAll("button[data-team]").forEach(function (b) {
      var n = Number(b.dataset.team), count = n === 0 ? total : perTeam[n] || 0;
      b.querySelector(".pubx-team-n").textContent = count;
      if (n) { b.style.setProperty("--share", (count / maxTeam).toFixed(3)); }
      b.setAttribute("aria-pressed", String(n === 0 ? state.eq.length === 0 : state.eq.indexOf(n) >= 0));
      b.setAttribute("aria-label", (n ? teamLabel + n : tr("Toutes les équipes", "All teams")) + " · " + plural(count, "publication", "publications"));
    });
    var maxYear = 0, peak = null;
    years.forEach(function (y) { maxYear = Math.max(maxYear, perYear[y] || 0); });
    var step = maxYear > 100 ? 25 : maxYear > 20 ? 5 : 1;
    var ceiling = Math.max(1, Math.ceil(maxYear / (2 * step))) * 2 * step;
    scale.forEach(function (line, i) { line.textContent = i * ceiling / 2; });
    bars.forEach(function (b) {
      var y = b.dataset.year, n = perYear[y] || 0;
      var inside = (!state.de || y >= state.de) && (!state.a || y <= state.a);
      if (inside && (!peak || n > (perYear[peak.dataset.year] || 0))) { peak = b; }
      b.style.setProperty("--h", n / ceiling);
      b.classList.toggle("is-out", !inside);
      b.classList.toggle("is-empty", n === 0);
      b.setAttribute("aria-pressed", String(!!(state.de || state.a) && inside));
      b.setAttribute("aria-label", y + " · " + plural(n, "publication", "publications"));
    });
    inspectYear(plot.querySelector(":focus") || peak || bars[0]);
    typeBox.querySelectorAll("button[data-type]").forEach(function (b) {
      var t = b.dataset.type;
      b.querySelector(".pubx-type-n").textContent = perType[t] || 0;
      b.setAttribute("aria-pressed", String(state.type === t));
    });
  }

  /** The pills above the list: one per active filter, each removes its filter. */
  function renderActive() {
    var pills = [];
    if (state.q) { pills.push(["q", tr("« ", "“") + state.q + tr(" »", "”")]); }
    state.eq.slice().sort().forEach(function (n) { pills.push(["eq" + n, teamLabel + n]); });
    if (state.de || state.a) {
      pills.push(["annees", state.de === state.a ? state.de : (state.de || years[0]) + tr(" à ", " to ") + (state.a || years[years.length - 1])]);
    }
    if (state.type) { pills.push(["type", CONFIG.types.filter(function (t) { return t[0] === state.type; })[0][1]]); }
    if (state.membre) { pills.push(["membre", memberName(state.membre)]); }
    if (state.unite) { pills.push(["unite", tr("Affiliation UMR-S 1144", "UMR-S 1144 affiliation")]); }
    active.textContent = "";
    active.hidden = !pills.length;
    pills.forEach(function (p) {
      var li = el("li"), b = button("pubx-pill");
      b.dataset.clear = p[0];
      b.appendChild(el("span", "", p[1]));
      b.appendChild(el("span", "pubx-pill-x", "×"));
      b.setAttribute("aria-label", tr("Retirer le filtre ", "Remove filter ") + p[1]);
      if (/^eq\d$/.test(p[0])) { b.classList.add("t" + p[0].slice(2)); }
      li.appendChild(b);
      active.appendChild(li);
    });
    if (pills.length > 1) {
      var li = el("li"), all = button("pubx-pill pubx-pill--all", tr("Tout effacer", "Clear all"));
      all.addEventListener("click", function () { state = defaults(); changed(); });
      li.appendChild(all);
      active.appendChild(li);
    }
    var folded = pills.filter(function (p) { return p[0] !== "q"; }).length;
    moreN.textContent = folded ? String(folded) : "";
    moreN.hidden = !folded;
  }

  function render(push, initial) {
    var words = queryWords();
    var scope = data.articles.filter(function (a) {
      return !a.profil_uniquement || (state.membre && a.membres.indexOf(state.membre) >= 0);
    });
    current = sorted(scope.filter(function (a) { return passes(a, null, words); }));
    var pages = Math.max(1, Math.ceil(current.length / state.n));
    state.page = Math.min(state.page, pages);
    renderCounts(words, scope);
    renderActive();

    var start = (state.page - 1) * state.n;
    var pageItems = current.slice(start, start + state.n);
    // Keep the published list intact on the first, unfiltered visit.
    if (initial && JSON.stringify(state) === JSON.stringify(defaults()) &&
        list.children.length === pageItems.length && pageItems.every(function (a, i) {
          return list.children[i].querySelector(".pubx-title").textContent === a.titre;
        })) {
      list.querySelectorAll(".pubx-item").forEach(function (row) {
        addCopy(row.querySelector(".pubx-links"), row.querySelector(".pubx-title a"));
      });
    } else {
      var frag = document.createDocumentFragment();
      pageItems.forEach(function (a) { frag.appendChild(item(a, words)); });
      list.replaceChildren(frag);
    }
    list.setAttribute("start", String(start + 1));
    if (!current.length) {
      var none = el("li", "pubx-empty");
      none.appendChild(el("strong", "", tr("Aucune publication ne correspond à ces critères.", "No publications match these filters.")));
      var reset = button("pubx-linkbtn", tr("Réinitialiser les filtres", "Reset filters"));
      reset.addEventListener("click", function () { state = defaults(); changed(); });
      none.appendChild(reset);
      list.appendChild(none);
    }
    renderPager(pages);

    status.textContent = "";
    status.appendChild(el("strong", "pubx-status-n", String(current.length)));
    status.appendChild(document.createTextNode(" " + (current.length !== 1 ? "publications" : "publication")));
    if (current.length !== scope.length) { status.appendChild(el("span", "pubx-status-of", tr(" sur ", " of ") + scope.length)); }
    if (current.length > state.n) {
      status.appendChild(el("span", "pubx-status-page", (start + 1) + "–" + Math.min(start + state.n, current.length) + " · page " + state.page + tr(" sur ", " of ") + pages));
    }
    writeAddress(push);
  }

  // ---------------------------------------------------------------------------
  // CSV EXPORT (semicolons and a BOM, so that Excel in French opens it directly)
  // ---------------------------------------------------------------------------
  function exportCSV() {
    var cell = function (v) { v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = english ? [["PMID", "DOI", "Date", "Title", "Journal", "Authors (excerpt)", "Author count", "Teams", "Type", "UMR-S 1144 affiliation"]] :
      [["PMID", "DOI", "Date", "Titre", "Revue", "Auteurs (extrait)", "Nombre d'auteurs", "Équipes", "Type", "Affiliation UMR-S 1144"]];
    current.forEach(function (a) {
      rows.push([a.pmid, a.doi, a.date, a.titre, a.revue, a.auteurs.map(function (x) { return x[0]; }).join(", "), a.n_auteurs,
                 a.equipes.join(", "), english ? (CONFIG.typeTags[a.type] || a.type) : a.type,
                 a.unite === null ? "" : a.unite ? tr("oui", "yes") : tr("non", "no")]);
    });
    var blob = new Blob(["﻿" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
    saveFile(blob, "csv");
  }

  function bibliographicFile(format) {
    function bib(value) {
      return String(value).replace(/[\\{}%&#_$]/g, function (c) {
        return c === "\\" ? "{\\textbackslash}" : "\\" + c;
      }).replace(/\s+/g, " ");
    }
    function ris(value) { return String(value).replace(/[\r\n]+/g, " "); }
    var text = current.map(function (a) {
      var authors = a.auteurs.map(function (row) { return row[0]; });
      var url = a.doi ? "https://doi.org/" + encodeURI(a.doi).replace(/#/g, "%23") :
        a.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/" : a.url;
      if (format === "bib") {
        var fields = { title: a.titre, journal: a.revue || a.revue_abr, year: a.date.slice(0, 4),
          date: a.date, volume: a.volume, number: a.numero, pages: a.pages || a.numero_article,
          doi: a.doi, pmid: a.pmid, url: url };
        var rows = Object.entries(fields).filter(function (pair) { return pair[1]; })
          .map(function (pair) { return "  " + pair[0] + " = {" + bib(pair[1]) + "}"; });
        if (authors.length) {
          var names = authors.map(function (s) { return "{" + bib(s) + "}"; });
          if (a.n_auteurs > authors.length) names.push("others");
          rows.push("  author = {" + names.join(" and ") + "}");
        }
        return "@article{" + a.ancre + ",\n" + rows.join(",\n") + "\n}\n";
      }
      var lines = ["TY  - JOUR"];
      authors.forEach(function (name) { lines.push("AU  - " + ris(name)); });
      var pages = (a.pages || "").split(/[-–]/);
      var tags = { TI: a.titre, JO: a.revue || a.revue_abr, PY: a.date.slice(0, 4), DA: a.date.replace(/-/g, "/"),
        VL: a.volume, IS: a.numero, SP: pages[0] || a.numero_article, EP: pages[1], DO: a.doi, AN: a.pmid, UR: url };
      Object.entries(tags).forEach(function (pair) {
        if (pair[1]) lines.push(pair[0] + "  - " + ris(pair[1]));
      });
      return lines.join("\r\n") + "\r\nER  - \r\n";
    }).join("\r\n");
    saveFile(new Blob([text], {type: format === "bib" ? "application/x-bibtex" : "application/x-research-info-systems"}), format);
  }

  function saveFile(blob, extension) {
    var link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = "publications-umrs1144-" + new Date().toISOString().slice(0, 10) + "." + extension;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  // ---------------------------------------------------------------------------
  // THE RIBBON FOLLOWS THE PAGE
  // A ribbon shorter than the window stays under the header. A taller one has its sticky "top" moved by the
  // scroll: going down, it scrolls with the page until its end is in view, then stays; going up, it scrolls back
  // until its start is in view. Narrow screens (ribbon above the list, not sticky) are not concerned.
  // ---------------------------------------------------------------------------
  function followRail() {
    var GAP = 16, topNow = null, lastY = window.scrollY, queued = false;
    function bounds() {
      var header = document.querySelector(".site-header");
      var high = (header ? header.offsetHeight : 73) + GAP;                 // top of the ribbon just under the header
      var low = Math.min(high, window.innerHeight - rail.offsetHeight - GAP); // bottom of the ribbon at the window bottom
      return [low, high];
    }
    function update() {
      queued = false;
      if (getComputedStyle(rail).position !== "sticky") { rail.style.removeProperty("--rail-top"); topNow = null; return; }
      var b = bounds(), y = window.scrollY;
      topNow = topNow === null ? b[1] : topNow - (y - lastY);
      topNow = Math.max(b[0], Math.min(b[1], topNow));
      lastY = y;
      rail.style.setProperty("--rail-top", Math.round(topNow) + "px");
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    if (window.ResizeObserver) { new ResizeObserver(queue).observe(rail); }
    update();
  }

  // ---------------------------------------------------------------------------
  // START
  // ---------------------------------------------------------------------------
  status.setAttribute("tabindex", "-1");
  var startHash = location.hash;                 // read now: writeAddress() drops it from the address
  getJSON(root.getAttribute("data-src")).catch(function (error) {
    if (list.children.length) { throw error; }
    return fromFeeds();
  }).then(function (d) {
    data = prepare(d);
    state = readAddress();
    buildControls();
    syncControls();
    top.hidden = false;
    rail.hidden = false;
    perPage.hidden = false;

    var updated = el("p", "pubfeed-updated pubx-updated",
      (data.partiel ? tr("Source : flux PubMed récents des équipes", "Recent PubMed feeds") :
        tr("Sources : PubMed, ORCID, Europe PMC, Crossref et HAL", "PubMed, ORCID, Europe PMC, Crossref and HAL")) +
        tr(", mis à jour le ", ", updated ") + frDate((data.mis_a_jour || "").slice(0, 10)) + ".");
    root.querySelector(".pubx-main").insertBefore(updated, root.querySelector(".pubx-method"));
    render(false, true);
    root.classList.add("is-ready");
    followRail();
    if (/^#equipe-[1-5]$/.test(startHash)) {     // a team page link: show its list, not the archives below
      root.scrollIntoView({ block: "start" });
    }
    window.addEventListener("popstate", function () { state = readAddress(); syncControls(); render(false); });
  }).catch(function () {
    status.textContent = tr("Les filtres sont indisponibles. Retrouvez les publications par année ci-dessous.", "Filters are unavailable. Browse the publications by year below.");
  });
})();
