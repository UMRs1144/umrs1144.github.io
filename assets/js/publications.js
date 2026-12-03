/*
 * publications.js - explorer of every team publication (publications.html).
 *
 * Data: assets/data/publications.json (scripts/fetch_publications.py, refreshed daily). If that file is missing,
 * the five short team feeds (assets/data/pubmed-equipe-N.json) are merged instead, so the page never stays empty.
 *
 * Features: free-text search (accent-insensitive, every word must match), team chips with counts, year range
 * (two selects + a clickable bar chart of papers per year), type, unit member, "UMR-S 1144 affiliation" switch,
 * four sort orders, 10/20/50/100 per page, numbered pagination, CSV export of the current selection.
 * The state lives in the address (?q=...&eq=1,3&de=2020&a=2024&page=2), so a filtered view can be shared and the
 * back button works. publications.html#equipe-2 (links from the team pages) opens with team 2 selected.
 * Every text from the data is inserted with textContent, never as HTML.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // PARAMETERS
  // ---------------------------------------------------------------------------
  var CONFIG = {
    perPageDefault: 20,
    perPageChoices: [10, 20, 50, 100],
    pagesAround: 1,            // numbered buttons shown on each side of the current page
    authorsShown: 10,          // authors written before the last one (members are always written)
    searchDelay: 180,          // ms of quiet typing before the list is filtered
    teams: [1, 2, 3, 4, 5],
    typeLabels: { synthese: "Revue ou méta-analyse", autre: "Éditorial, lettre ou autre" }
  };

  var root = document.getElementById("explorateur");
  if (!root || !window.fetch || !window.URLSearchParams) { return; }

  // ---- elements ---------------------------------------------------------------
  function $(selector) { return root.querySelector(selector); }
  var form = $(".pubx-controls"), q = $("#pubx-q"), sortSel = $("#pubx-tri"), teamBox = $(".pubx-teams");
  var fromSel = $("#pubx-de"), toSel = $("#pubx-a"), hist = $(".pubx-hist"), typeSel = $("#pubx-type");
  var memberSel = $("#pubx-membre"), unitBox = $("#pubx-unite"), status = $(".pubx-status"), tools = $(".pubx-tools");
  var perPageSel = $("#pubx-n"), list = $(".pubx-list"), pager = $(".pubx-pages");
  var moreBtn = $(".pubx-more-toggle"), moreN = $(".pubx-more-n");

  // ---- state ------------------------------------------------------------------
  var data = null;           // { articles: [...], membres: {...}, mis_a_jour: "" }
  var years = [];            // every year present, ascending
  var state = defaults();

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

  /** Lower case, accents removed: "Déclèves" -> "decleves". */
  function fold(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  function frDate(iso) {
    return iso && iso.length >= 10 ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : iso || "";
  }

  function plural(n, one, many) { return n + " " + (n > 1 ? many : one); }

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
    d.articles.forEach(function (a) {
      a.annee = (a.date || "").slice(0, 4);
      a._text = fold([a.titre, a.revue, a.revue_abr, a.pmid, a.doi].concat(a.auteurs.map(function (x) { return x[0]; })).join(" \u0001 "));
      a._titre = fold(a.titre);
      a._revue = fold(a.revue);
    });
    var seen = {};
    d.articles.forEach(function (a) { if (a.annee) { seen[a.annee] = true; } });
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
  /** Does a paper pass every filter except the ones named in `skip` (used for the counts)? */
  function passes(a, skip, words) {
    skip = skip || {};
    if (!skip.eq && state.eq.length && !a.equipes.some(function (n) { return state.eq.indexOf(n) >= 0; })) { return false; }
    if (!skip.annee && state.de && a.annee < state.de) { return false; }
    if (!skip.annee && state.a && a.annee > state.a) { return false; }
    if (state.type && a.type !== state.type) { return false; }
    if (state.membre && a.membres.indexOf(state.membre) < 0) { return false; }
    if (state.unite && !a.unite) { return false; }
    for (var i = 0; i < words.length; i++) { if (a._text.indexOf(words[i]) < 0) { return false; } }
    return true;
  }

  function queryWords() { return fold(state.q).split(/\s+/).filter(Boolean); }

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
  function buildControls() {
    // team chips: "Toutes" + one per team
    var all = el("button", "chip pubx-chip");
    all.type = "button";
    all.dataset.team = "0";
    all.innerHTML = '<span class="pubx-chip-name">Toutes les équipes</span> <span class="pubx-count"></span>';
    teamBox.appendChild(all);
    CONFIG.teams.forEach(function (n) {
      var b = el("button", "chip pubx-chip t" + n);
      b.type = "button";
      b.dataset.team = String(n);
      b.innerHTML = '<span class="pubx-dot" aria-hidden="true"></span><span class="pubx-chip-name">Équipe ' + n + '</span> <span class="pubx-count"></span>';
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

    // year selects and bars
    var first = el("option", "", "début");
    first.value = "";
    fromSel.appendChild(first);
    var last = el("option", "", "aujourd'hui");
    last.value = "";
    toSel.appendChild(last);
    years.forEach(function (y) {
      var o1 = el("option", "", y), o2 = el("option", "", y);
      o1.value = o2.value = y;
      fromSel.appendChild(o1);
      toSel.appendChild(o2);
      var bar = el("button", "pubx-bar");
      bar.type = "button";
      bar.dataset.year = y;
      bar.innerHTML = '<span class="pubx-bar-fill"></span><span class="pubx-bar-n"></span><span class="pubx-bar-y">' + y + "</span>";
      hist.appendChild(bar);
    });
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

    // unit members who appear in the list, as in the directory: "DECLEVES Xavier", by family name
    var members = Object.keys(data.membres || {}).map(function (id) { return { id: id, m: data.membres[id] }; });
    members.sort(function (x, y) {
      return fold(x.m.nom).localeCompare(fold(y.m.nom), "fr") || fold(x.m.prenom).localeCompare(fold(y.m.prenom), "fr");
    });
    members.forEach(function (x) {
      var o = el("option", "", x.m.nom + " " + x.m.prenom + " (équipe " + x.m.equipe + ")");
      o.value = x.id;
      memberSel.appendChild(o);
    });
    if (!members.length) { memberSel.closest(".pubx-field").hidden = true; }
    if (data.partiel) { unitBox.closest(".pubx-switch").hidden = true; typeSel.closest(".pubx-field").hidden = true; }

    // the other controls
    var timer = 0;
    q.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = q.value.trim(); changed(); }, CONFIG.searchDelay);
    });
    form.addEventListener("submit", function (e) { e.preventDefault(); state.q = q.value.trim(); changed(); });
    sortSel.addEventListener("change", function () { state.tri = sortSel.value; changed(); });
    typeSel.addEventListener("change", function () { state.type = typeSel.value; changed(); });
    memberSel.addEventListener("change", function () { state.membre = memberSel.value; changed(); });
    unitBox.addEventListener("change", function () { state.unite = unitBox.checked; changed(); });
    perPageSel.addEventListener("change", function () { state.n = Number(perPageSel.value); changed(); });
    $(".pubx-reset").addEventListener("click", function () { state = defaults(); changed(); q.focus(); });
    $(".pubx-csv").addEventListener("click", exportCSV);
    // phones: years, type, member and affiliation are folded behind "Filtres" (the CSS shows them on wider screens)
    moreBtn.addEventListener("click", function () {
      var open = moreBtn.getAttribute("aria-expanded") !== "true";
      moreBtn.setAttribute("aria-expanded", String(open));
      form.classList.toggle("is-open", open);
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

  /** Puts the state into the controls (after loading, reset or the back button). */
  function syncControls() {
    q.value = state.q;
    sortSel.value = state.tri;
    fromSel.value = state.de;
    toSel.value = state.a;
    typeSel.value = state.type;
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
    if (!words.length) { parent.appendChild(document.createTextNode(text)); return parent; }
    var folded = fold(text), marks = [];
    // fold() keeps the length of most Latin text, so positions in the folded text match the original
    if (folded.length !== text.length) { parent.appendChild(document.createTextNode(text)); return parent; }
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
    var line = el("span", "pub-authors"), prev = -1;
    a.auteurs.forEach(function (x, k) {
      if (k > 0) { line.appendChild(document.createTextNode(x[2] > prev + 1 ? ", …, " : ", ")); }
      if (x[1]) {
        var link = el("a", "pubx-member");
        link.href = "membres/" + x[1] + ".html";
        highlighted(link, x[0], words);
        line.appendChild(link);
      } else {
        highlighted(line, x[0], words);
      }
      prev = x[2];
    });
    if (a.n_auteurs > a.auteurs.length && !(a.auteurs.length && a.auteurs[a.auteurs.length - 1][2] === a.n_auteurs - 1)) {
      line.appendChild(document.createTextNode(" et al."));
    }
    if (a.n_auteurs > CONFIG.authorsShown + 1) {
      line.appendChild(el("span", "pubx-nauthors", " (" + a.n_auteurs + " auteurs)"));
    }
    return line;
  }

  function item(a, words) {
    var li = el("li", "pubx-item t" + a.equipes[0]);
    if (a.equipes.length > 1) {
      li.style.setProperty("--team-2", "var(--t" + a.equipes[1] + ")");
      li.classList.add("pubx-multi");
    }
    var title = el("a", "pub-title");
    title.href = "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/";
    highlighted(title, a.titre, words);
    li.appendChild(title);
    if (a.auteurs.length) { li.appendChild(authorsLine(a, words)); }

    var meta = el("span", "pub-meta");
    var journal = el("cite", "pubx-journal");
    highlighted(journal, a.revue || a.revue_abr, words);
    meta.appendChild(journal);
    meta.appendChild(document.createTextNode(" · " + frDate(a.date)));
    if (a.doi) {
      meta.appendChild(document.createTextNode(" · "));
      var doi = el("a", "pubx-doi", "DOI");
      doi.href = "https://doi.org/" + a.doi;
      doi.setAttribute("aria-label", "DOI " + a.doi);
      meta.appendChild(doi);
    }
    li.appendChild(meta);

    var tags = el("span", "pubx-tags");
    a.equipes.forEach(function (n) { tags.appendChild(el("span", "pubx-tag t" + n, "Équipe " + n)); });
    if (CONFIG.typeLabels[a.type]) { tags.appendChild(el("span", "pubx-tag pubx-tag--type", CONFIG.typeLabels[a.type])); }
    if (a.retire) { tags.appendChild(el("span", "pubx-tag pubx-tag--warn", "Article rétracté")); }
    li.appendChild(tags);
    return li;
  }

  function pageButton(label, page, opts) {
    var b = el("button", "pubx-page" + (opts.cls ? " " + opts.cls : ""), label);
    b.type = "button";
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
    pager.appendChild(pageButton("‹ Précédente", p - 1, { disabled: p === 1, cls: "pubx-page--step", aria: "Page précédente" }));
    var nums = el("span", "pubx-page-nums");
    var shown = [1, pages];
    for (var i = p - around; i <= p + around; i++) { if (i > 1 && i < pages) { shown.push(i); } }
    if (p - around === 3) { shown.push(2); }                 // no "…" standing for a single page
    if (p + around === pages - 2) { shown.push(pages - 1); }
    shown = shown.filter(function (v, k) { return shown.indexOf(v) === k; }).sort(function (x, y) { return x - y; });
    shown.forEach(function (n, k) {
      if (k > 0 && n > shown[k - 1] + 1) { nums.appendChild(el("span", "pubx-gap", "…")); }
      nums.appendChild(pageButton(String(n), n, { current: n === p, aria: "Page " + n + (n === p ? ", page actuelle" : "") }));
    });
    pager.appendChild(nums);
    pager.appendChild(el("span", "pubx-page-of", p + " / " + pages));
    pager.appendChild(pageButton("Suivante ›", p + 1, { disabled: p === pages, cls: "pubx-page--step", aria: "Page suivante" }));
  }

  /** Counts on the chips and bars: what each choice would give with the other filters unchanged. */
  function renderCounts(words) {
    var perTeam = {}, perYear = {}, total = 0;
    data.articles.forEach(function (a) {
      if (passes(a, { eq: true }, words)) {
        total++;
        a.equipes.forEach(function (n) { perTeam[n] = (perTeam[n] || 0) + 1; });
      }
      if (passes(a, { annee: true }, words)) { perYear[a.annee] = (perYear[a.annee] || 0) + 1; }
    });
    teamBox.querySelectorAll("button[data-team]").forEach(function (b) {
      var n = Number(b.dataset.team);
      b.querySelector(".pubx-count").textContent = n === 0 ? total : perTeam[n] || 0;
      b.setAttribute("aria-pressed", String(n === 0 ? state.eq.length === 0 : state.eq.indexOf(n) >= 0));
    });
    var max = 1;
    years.forEach(function (y) { max = Math.max(max, perYear[y] || 0); });
    hist.querySelectorAll("button[data-year]").forEach(function (b) {
      var y = b.dataset.year, n = perYear[y] || 0;
      var inside = (!state.de || y >= state.de) && (!state.a || y <= state.a);
      b.style.setProperty("--h", (n / max).toFixed(3));
      b.querySelector(".pubx-bar-n").textContent = n || "";
      b.classList.toggle("is-out", !inside);
      b.classList.toggle("is-empty", n === 0);
      b.setAttribute("aria-pressed", String(!!(state.de || state.a) && inside));
      b.setAttribute("aria-label", y + " : " + plural(n, "publication", "publications"));
    });
  }

  var current = [];          // the filtered and sorted selection (used by the CSV export)

  function render(push) {
    var words = queryWords();
    current = sorted(data.articles.filter(function (a) { return passes(a, null, words); }));
    var pages = Math.max(1, Math.ceil(current.length / state.n));
    state.page = Math.min(state.page, pages);
    renderCounts(words);

    list.textContent = "";
    var start = (state.page - 1) * state.n;
    var frag = document.createDocumentFragment();
    current.slice(start, start + state.n).forEach(function (a) { frag.appendChild(item(a, words)); });
    list.appendChild(frag);
    list.setAttribute("start", String(start + 1));
    if (!current.length) {
      var none = el("li", "pubx-empty", "Aucune publication ne correspond à ces critères. ");
      var reset = el("button", "pubx-linkbtn", "Réinitialiser les filtres");
      reset.type = "button";
      reset.addEventListener("click", function () { state = defaults(); changed(); });
      none.appendChild(reset);
      list.appendChild(none);
    }
    renderPager(pages);

    var text = plural(current.length, "publication", "publications");
    if (current.length > state.n) {
      text += " · " + (start + 1) + " à " + Math.min(start + state.n, current.length) + " · page " + state.page + " sur " + pages;
    }
    if (current.length !== data.articles.length) { text += " (sur " + data.articles.length + ")"; }
    status.textContent = text;
    var folded = (state.de || state.a ? 1 : 0) + (state.type ? 1 : 0) + (state.membre ? 1 : 0) + (state.unite ? 1 : 0);
    moreN.textContent = folded ? "(" + folded + " actif" + (folded > 1 ? "s" : "") + ")" : "";
    writeAddress(push);
  }

  // ---------------------------------------------------------------------------
  // CSV EXPORT (semicolons and a BOM, so that Excel in French opens it directly)
  // ---------------------------------------------------------------------------
  function exportCSV() {
    var cell = function (v) { v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [["PMID", "DOI", "Date", "Titre", "Revue", "Auteurs (extrait)", "Nombre d'auteurs", "Équipes", "Type", "Affiliation UMR-S 1144"]];
    current.forEach(function (a) {
      rows.push([a.pmid, a.doi, a.date, a.titre, a.revue, a.auteurs.map(function (x) { return x[0]; }).join(", "), a.n_auteurs,
                 a.equipes.join(", "), a.type, a.unite === null ? "" : a.unite ? "oui" : "non"]);
    });
    var blob = new Blob(["﻿" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
    var link = el("a");
    link.href = URL.createObjectURL(blob);
    link.download = "publications-umrs1144-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(link);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
  }

  // ---------------------------------------------------------------------------
  // START
  // ---------------------------------------------------------------------------
  status.setAttribute("tabindex", "-1");
  var startHash = location.hash;                 // read now: writeAddress() drops it from the address
  getJSON(root.getAttribute("data-src")).catch(fromFeeds).then(function (d) {
    data = prepare(d);
    state = readAddress();
    buildControls();
    syncControls();
    form.hidden = false;
    tools.hidden = false;
    root.classList.add("is-ready");
    var updated = el("p", "pubfeed-updated pubx-updated",
      "Source : PubMed" + (data.partiel ? " (flux récents des équipes seulement)" : "") + ", mis à jour le " + frDate((data.mis_a_jour || "").slice(0, 10)) + ".");
    root.insertBefore(updated, root.querySelector(".pubx-method"));
    render(false);
    if (/^#equipe-[1-5]$/.test(startHash)) {     // a team page link: show its list, not the archives below
      root.scrollIntoView({ block: "start" });
    }
    window.addEventListener("popstate", function () { state = readAddress(); syncControls(); render(false); });
  }).catch(function () {
    status.textContent = "Les publications n'ont pas pu être chargées. Les flux et archives de chaque équipe restent disponibles ci-dessous.";
  });
})();
