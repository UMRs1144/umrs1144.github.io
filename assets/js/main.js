// UMR-S 1144 • navigation, filtres et recherche
(function () {
  // Activer les commandes interactives.
  document.documentElement.classList.add("js");
  var english = document.documentElement.lang === "en";
  // Les deux langues partagent les mêmes paramètres de recherche et de filtrage.
  var language = document.querySelector(".utility-links .lang");
  if (language && /\/(?:publications(?:-en)?|people|membres|search|recherche|join|rejoindre)(?:\.html)?$/.test(location.pathname)) {
    language.addEventListener("click", function () { language.search = location.search; });
  }
  // Light is the default. Keep the visible theme and the toggle state in sync.
  var themeButton = document.querySelector(".theme-toggle");
  if (themeButton) {
    var root = document.documentElement;
    function applyTheme(dark) {
      root.dataset.theme = dark ? "dark" : "light";
      themeButton.setAttribute("aria-pressed", String(dark));
    }
    applyTheme(root.dataset.theme === "dark");
    themeButton.hidden = false;
    themeButton.addEventListener("click", function () {
      applyTheme(root.dataset.theme !== "dark");
      try { localStorage.setItem("umrs1144-theme", root.dataset.theme); } catch {}
    });
    window.addEventListener("storage", function (event) {
      if (event.key === "umrs1144-theme" || event.key === null) applyTheme(event.newValue === "dark");
    });
  }
  // Les volets HTML assurent l'ouverture sans script. Ajouter le survol,
  // les flèches et la restitution du focus, sans changer l'ordre de lecture.
  var shell = document.querySelector(".nav-shell");
  var membersMenu = document.querySelector(".members-menu");
  if (shell && membersMenu) {
    var toggle = shell.querySelector(".nav-toggle");
    var nav = shell.querySelector(".main-nav");
    var join = document.querySelector(".btn-join");
    var desktop = window.matchMedia("(min-width: 1241px)");
    var panels = Array.from(nav.querySelectorAll(".has-sub > details"));

    function expanded(panel, open) {
      panel.open = open;
      panel.querySelector("summary").setAttribute("aria-expanded", String(open));
      if (!open) delete panel.dataset.hover;
      if (panel === shell) nav.classList.toggle("open", open && !desktop.matches);
      else if (panel !== membersMenu) panel.parentElement.classList.toggle("open", open);
    }
    function closeSections(except) {
      panels.forEach(function (panel) {
        if (panel !== except) expanded(panel, false);
      });
    }
    function closeMobile() {
      closeSections();
      if (!desktop.matches) expanded(shell, false);
    }
    function layoutMenu() {
      // Sur téléphone, la touche Tab passe du bouton Menu à la première rubrique.
      if (desktop.matches) join.before(shell);
      else join.after(shell);
      closeSections();
      expanded(shell, desktop.matches);
      shell.classList.add("ready");
    }
    layoutMenu();
    desktop.addEventListener("change", layoutMenu);
    expanded(membersMenu, membersMenu.open);
    [membersMenu, shell].forEach(function (panel) {
      panel.addEventListener("toggle", function () {
        expanded(panel, panel.open);
        if (panel === membersMenu && panel.open) closeMobile();
        if (panel === shell && !panel.open) closeSections();
      });
      function leave(event) {
        var target = event.type === "focusout" ? event.relatedTarget : event.target;
        if (!target || panel.contains(target)) return;
        if (panel === membersMenu) expanded(panel, false);
        else closeMobile();
      }
      panel.addEventListener("focusout", leave);
      document.addEventListener("click", leave);
    });
    panels.forEach(function (panel) {
      var button = panel.querySelector(".sub-toggle");
      var links = Array.from(panel.querySelectorAll(".submenu a"));
      var timer;
      function open() {
        clearTimeout(timer);
        closeSections(panel);
        expanded(membersMenu, false);
        expanded(panel, true);
      }
      panel.addEventListener("pointerenter", function (event) {
        clearTimeout(timer);
        if (!desktop.matches || event.pointerType !== "mouse" || panel.open ||
            nav.querySelector(".submenu a:focus")) return;
        open();
        panel.dataset.hover = "true";
      });
      panel.addEventListener("pointerleave", function () {
        timer = setTimeout(function () {
          if (panel.dataset.hover && !panel.contains(document.activeElement)) expanded(panel, false);
        }, 200);
      });
      button.addEventListener("click", function (event) {
        event.preventDefault();
        if (!panel.open || panel.dataset.hover) open();
        else expanded(panel, false);
        delete panel.dataset.hover;
      });
      panel.addEventListener("keydown", function (event) {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        open();
        delete panel.dataset.hover;
        var index = links.indexOf(document.activeElement);
        var step = event.key === "ArrowDown" ? 1 : -1;
        if (index < 0 && step < 0) index = 0;
        links[(index + step + links.length) % links.length].focus();
      });
      panel.addEventListener("focusout", function (event) {
        if (event.relatedTarget && !panel.contains(event.relatedTarget)) expanded(panel, false);
      });
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeMobile();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      var current = panels.find(function (panel) { return panel.open; });
      if (membersMenu.open) {
        expanded(membersMenu, false);
        membersMenu.querySelector("summary").focus();
      } else if (current) {
        if (current.contains(document.activeElement)) current.querySelector("summary").focus();
        expanded(current, false);
      } else if (!desktop.matches && shell.open) {
        closeMobile();
        toggle.focus();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Outils communs
  // ---------------------------------------------------------------------------
  // Texte sans accents ni majuscules, pour comparer « Mégarbane » et « megarbane »
  function plain(s) {
    return (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text) { e.textContent = text; }   // toujours du texte, jamais du HTML
    return e;
  }
  function frDate(iso) {
    var p = (iso || "").split("T")[0].split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : p.length === 2 ? p[1] + "/" + p[0] : iso;
  }
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) { throw new Error(r.status); }
      return r.json();
    });
  }

  // ---------------------------------------------------------------------------
  // Publications récentes (extrait du catalogue commun des membres et équipes)
  // <div class="pubfeed" data-equipe="2" data-limit="5"> ou data-equipe="toutes"
  // ---------------------------------------------------------------------------
  document.querySelectorAll(".pubfeed").forEach(function (box) {
    if (!window.fetch) { return; }
    var which = box.getAttribute("data-equipe");
    var limit = parseInt(box.getAttribute("data-limit"), 10) || 5;
    var teams = which === "toutes" ? [1, 2, 3, 4, 5] : [parseInt(which, 10)];
    getJSON("assets/data/publications-recentes.json").then(function (all) {
      return teams.map(function (n) { return all[n]; });
    }).catch(function () {
      return Promise.all(teams.map(function (n) {
        return getJSON("assets/data/pubmed-equipe-" + n + ".json").catch(function () { return null; });
      }));
    }).then(function (feeds) {
      var byId = {}, list = [], updated = "";
      feeds.forEach(function (f) {
        if (!f) { return; }
        if (f.mis_a_jour > updated) { updated = f.mis_a_jour; }
        f.articles.forEach(function (a) {
          if (byId[a.lien]) { byId[a.lien].equipes.push(f.equipe); return; }
          var item = Object.assign({ equipes: [f.equipe] }, a);
          byId[a.lien] = item;
          list.push(item);
        });
      });
      if (!list.length) { return; }          // on garde le texte de repli
      list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      var ul = el("ul", "pubfeed-list");
      // Ne pas départager arbitrairement des références datées du même mois.
      if (teams.length === 1 && list.length > limit && list[limit - 1].date) {
        while (limit < list.length && list[limit].date.slice(0, 7) === list[limit - 1].date.slice(0, 7)) { limit++; }
      }
      list.slice(0, limit).forEach(function (a) {
        var li = el("li", "t" + a.equipes[0]);
        var link = el("a", "pub-title", a.titre);
        link.href = a.lien;
        li.appendChild(link);
        if (a.auteurs && a.auteurs.length) {
          li.appendChild(el("span", "pub-authors", a.auteurs.join(", ") + (a.et_al ? " et al." : "")));
        }
        var meta = [a.revue, english ? a.date : frDate(a.date)];
        if (teams.length > 1) { meta.push((english ? "Team" : "Équipe") + (a.equipes.length > 1 ? "s " : " ") + a.equipes.sort().join(", ")); }
        li.appendChild(el("span", "pub-meta", meta.filter(Boolean).join(" · ")));
        ul.appendChild(li);
      });
      box.textContent = "";
      box.appendChild(ul);
      if (updated) { box.appendChild(el("p", "pubfeed-updated", (english ? "Sources: PubMed and ORCID, updated " + updated.split("T")[0] : "Sources : PubMed et ORCID, mise à jour le " + frDate(updated)) + ".")); }
    });
  });

  // ---------------------------------------------------------------------------
  // Annuaire des membres : statut, équipe, texte (membres.html?equipe=2 présélectionne l'équipe)
  // ---------------------------------------------------------------------------
  var dir = document.getElementById("annuaire-liste");
  if (dir) {
    var members = Array.prototype.slice.call(dir.querySelectorAll(".member"));
    var state = { tag: "", eq: "", q: "" };
    var count = document.getElementById("f-compte");
    var sel = document.getElementById("f-equipe");
    var txt = document.getElementById("f-texte");
    var chips = document.querySelectorAll(".member-tools .chip");
    var applyMembers = function () {
      var terms = plain(state.q).split(/\s+/).filter(Boolean), shown = 0;
      members.forEach(function (m) {
        var ok = (!state.tag || (" " + m.getAttribute("data-tags") + " ").indexOf(" " + state.tag + " ") >= 0) &&
                 (!state.eq || m.getAttribute("data-equipe") === state.eq) &&
                 terms.every(function (t) { return m.getAttribute("data-search").indexOf(t) >= 0; });
        m.classList.toggle("is-hidden", !ok);
        if (ok) { shown++; }
      });
      dir.querySelectorAll("section").forEach(function (group) {
        group.hidden = !group.querySelector(".member:not(.is-hidden)");
      });
      if (count && english) {
        var params = new URLSearchParams();
        if (state.q) { params.set("q", state.q); }
        if (state.eq) { params.set("equipe", state.eq); }
        if (state.tag) { params.set("statut", state.tag); }
        var anchor = document.getElementById(location.hash.slice(1));
        var keepAnchor = anchor && !anchor.classList.contains("is-hidden");
        history.replaceState(null, "", location.pathname + (params.size ? "?" + params : "") + (keepAnchor ? location.hash : ""));
        count.textContent = shown + " of " + members.length + " people" + (shown ? "" : ". Try another name or clear the filters.");
      } else if (count) { count.textContent = shown + " membre" + (shown > 1 ? "s" : "") + " affiché" + (shown > 1 ? "s" : "") + " sur " + members.length + "."; }
    };
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        chips.forEach(function (o) { o.setAttribute("aria-pressed", o === c ? "true" : "false"); });
        state.tag = c.getAttribute("data-filtre");
        applyMembers();
      });
    });
    var directoryParams = new URLSearchParams(location.search);
    if (english) {
      state.q = txt.value = directoryParams.get("q") || "";
      if (Array.from(chips).some(function (c) { return c.dataset.filtre === directoryParams.get("statut"); })) {
        state.tag = directoryParams.get("statut");
        chips.forEach(function (chip) { chip.setAttribute("aria-pressed", String(chip.dataset.filtre === state.tag)); });
      }
    }
    if (sel) {
      var pre = directoryParams.get("equipe") || directoryParams.get("eq");
      if (pre && Array.from(sel.options).some(function (option) { return option.value === pre; })) {
        state.eq = sel.value = pre;
      }
      sel.addEventListener("change", function () { state.eq = sel.value; applyMembers(); });
    }
    if (txt) { txt.addEventListener("input", function () { state.q = txt.value; applyMembers(); }); }
    applyMembers();
  }

  // ---------------------------------------------------------------------------
  // Actualités : filtre par catégorie ou par équipe
  // ---------------------------------------------------------------------------
  var newsChips = document.querySelectorAll(".news-filters .chip");
  if (newsChips.length) {
    var articles = document.querySelectorAll("article.news:not(.funding-notes article)");
    var agenda = document.getElementById("agenda-actualites");
    var newsCount = document.getElementById("news-count");
    var unitChip = document.querySelector('.news-filters [data-cat="Vie de l’unité"]');
    var allChip = document.querySelector('.news-filters [data-cat=""]');
    var fundingLink = document.querySelector(".appel-entree");
    var fundingNotes = document.getElementById("dossiers-financements");

    function showNews(c) {
      newsChips.forEach(function (o) { o.setAttribute("aria-pressed", o === c ? "true" : "false"); });
      var cat = c.getAttribute("data-cat"), eq = c.getAttribute("data-eq"), shown = 0;
      var eventsOnly = c.hasAttribute("data-events");
      if (agenda) { agenda.hidden = c !== unitChip && Boolean(cat || eq); }
      if (fundingLink) { fundingLink.hidden = c !== allChip; }
      if (fundingNotes) { fundingNotes.hidden = c !== allChip; }
      articles.forEach(function (a) {
        var ok = eventsOnly ? a.hasAttribute("data-event") : eq ? a.getAttribute("data-equipe") === eq : (!cat || a.getAttribute("data-categorie") === cat);
        a.classList.toggle("is-hidden", !ok);
        if (ok) { shown++; }
      });
      var archive = document.getElementById("archives");
      if (archive) archive.hidden = !document.querySelector("#archives ~ article.news:not(.is-hidden)");
      if (newsCount) { newsCount.textContent = english ? shown + (shown === 1 ? " story" : " stories") : shown + " actualité" + (shown > 1 ? "s" : "") + " affichée" + (shown > 1 ? "s" : "") + "."; }
    }

    // Un lien direct doit ouvrir la bonne rubrique, même si elle était masquée.
    function openNewsLink() {
      var target = document.getElementById(location.hash.slice(1));
      var story = target && target.closest("article.news");
      var chip = story && Array.from(newsChips).find(function (c) {
        return c.dataset.cat === story.dataset.categorie;
      });
      showNews(chip || allChip);
      if (fundingNotes && fundingNotes.contains(target)) {
        fundingNotes.open = true;
        target.scrollIntoView({block: "start", behavior: "instant"});
      } else if (story) { story.scrollIntoView({block: "start", behavior: "instant"}); }
    }
    newsChips.forEach(function (c) {
      c.addEventListener("click", function () { showNews(c); });
    });
    openNewsLink();
    window.addEventListener("hashchange", openNewsLink);
  }

  // ---------------------------------------------------------------------------
  // Recherche dans le site (index assets/data/recherche.json produit par scripts/build_site.py)
  // ---------------------------------------------------------------------------
  var results = document.getElementById("search-results");
  if (results && window.fetch) {
    var searchParams = new URLSearchParams(location.search);
    var q = searchParams.get("q") || "";
    var scope = document.getElementById("search-scope");
    var paperSearch = document.getElementById("paper-search");
    if (paperSearch) { paperSearch.href += "?q=" + encodeURIComponent(q); }
    if (scope && ["membres", "pages"].indexOf(searchParams.get("dans")) !== -1) {
      scope.value = searchParams.get("dans");
    }
    var input = document.getElementById("q");
    var info = document.getElementById("search-count");
    if (input) { input.value = q; input.focus(); }
    var terms = plain(q).split(/\s+/).filter(function (t) { return t.length > 1; });
    if (terms.length) {
      getJSON("assets/data/recherche.json").then(function (index) {
        var found = [];
        index.forEach(function (e) {
          var member = e.u.indexOf("membres/") === 0;
          if (!member && e.lang && e.lang !== document.documentElement.lang) { return; }
          if (member && english) { e = {u: e.en, t: e.t, h: ["People"], x: e.role}; }
          if (scope && ((scope.value === "membres" && !member) || (scope.value === "pages" && member))) { return; }
          var t = plain(e.t), h = plain(e.h.join(" ")), x = plain(e.x), score = 0;
          var all = terms.every(function (term) {
            var s = 0;
            if (t.indexOf(term) >= 0) { s += 8; }
            if (h.indexOf(term) >= 0) { s += 4; }
            var n = x.split(term).length - 1;
            s += Math.min(n, 5);
            score += s;
            return s > 0;
          });
          if (all) { found.push({ e: e, score: score }); }
        });
        found.sort(function (a, b) { return b.score - a.score; });
        if (info && english) {
          info.textContent = found.length + (found.length === 1 ? " result" : " results") + " for “" + q + "”.";
        } else if (info) { info.textContent = found.length + " résultat" + (found.length > 1 ? "s" : "") + " pour « " + q + " »."; }
        found.slice(0, 40).forEach(function (r) {
          var li = el("li"), a = el("a", "", r.e.t);
          a.href = r.e.u;
          li.appendChild(a);
          if (r.e.u.indexOf("membres/") === 0) { li.appendChild(el("span", "result-kind", "Fiche membre")); }
          // extrait autour du premier terme trouvé, termes surlignés
          var px = plain(r.e.x), pos = -1;
          terms.some(function (term) { pos = px.indexOf(term); return pos >= 0; });
          if (pos >= 0) {
            var start = Math.max(0, pos - 90), snippet = r.e.x.substr(start, 220), ps = plain(snippet);
            var p = el("p"), i = 0;
            if (start > 0) { p.appendChild(document.createTextNode("… ")); }
            while (i < snippet.length) {
              var next = -1, len = 0;
              terms.forEach(function (term) {
                var k = ps.indexOf(term, i);
                if (k >= 0 && (next < 0 || k < next)) { next = k; len = term.length; }
              });
              if (next < 0) { p.appendChild(document.createTextNode(snippet.slice(i))); break; }
              p.appendChild(document.createTextNode(snippet.slice(i, next)));
              p.appendChild(el("mark", "", snippet.substr(next, len)));
              i = next + len;
            }
            p.appendChild(document.createTextNode(" …"));
            li.appendChild(p);
          }
          results.appendChild(li);
        });
      }).catch(function () {
        if (info) { info.textContent = english ? "Search is temporarily unavailable." : "La recherche est momentanément indisponible."; }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Hauteur de l'en-tête collant : sert à placer les onglets de section juste dessous
  // et à décaler les ancres pour que les titres ne passent pas sous les deux barres.
  // ---------------------------------------------------------------------------
  var header = document.querySelector(".site-header");
  function setHeaderHeight() {
    if (header) { document.documentElement.style.setProperty("--header-h", header.offsetHeight + "px"); }
  }
  setHeaderHeight();
  window.addEventListener("resize", setHeaderHeight);

  // ---------------------------------------------------------------------------
  // Onglets de section (pages d'équipe) : l'onglet de la section visible est mis en évidence.
  // Ce sont de simples liens d'ancre ; sans JavaScript ils fonctionnent tels quels.
  // ---------------------------------------------------------------------------
  var tabs = document.querySelector(".section-tabs");
  if (tabs && "IntersectionObserver" in window) {
    var links = Array.prototype.slice.call(tabs.querySelectorAll("a[href^='#']"));
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
    var mark = function (i) {
      links.forEach(function (a, k) {
        if (k === i) { a.setAttribute("aria-current", "true"); } else { a.removeAttribute("aria-current"); }
      });
      var active = links[i];
      if (active) {                                   // garder l'onglet actif visible sur mobile
        var ul = active.parentNode.parentNode;
        var left = active.offsetLeft - ul.offsetLeft;
        if (left < ul.scrollLeft || left + active.offsetWidth > ul.scrollLeft + ul.clientWidth) {
          ul.scrollLeft = left - 16;
        }
      }
    };
    var update = function () {
      var limit = (header ? header.offsetHeight : 0) + tabs.offsetHeight + 80;
      var current = 0;
      targets.forEach(function (t, k) { if (t && t.getBoundingClientRect().top <= limit) { current = k; } });
      mark(current);
    };
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(function () { ticking = false; update(); }); }
    }, { passive: true });
    update();
  }

  // ---------------------------------------------------------------------------
  // Diaporamas : piste à défilement natif (scroll-snap) ; ce script ajoute les boutons
  // précédent / suivant, les points et les flèches du clavier. Pas de défilement automatique.
  // ---------------------------------------------------------------------------
  document.querySelectorAll("[data-carousel]").forEach(function (box) {
    var track = box.querySelector(".carousel-track");
    var slides = box.querySelectorAll(".carousel-slide");
    var prev = box.querySelector(".carousel-prev");
    var next = box.querySelector(".carousel-next");
    var dotsBox = box.querySelector(".carousel-dots");
    var status = box.querySelector(".carousel-status");
    var n = slides.length;
    var index = 0;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var dots = [];
    for (var i = 0; i < n; i++) {
      var d = document.createElement("button");
      d.type = "button";
      d.setAttribute("aria-label", "Image " + (i + 1) + " sur " + n);
      d.addEventListener("click", (function (k) { return function () { go(k); }; })(i));
      dotsBox.appendChild(d);
      dots.push(d);
    }
    function render(announce) {
      dots.forEach(function (d, k) { d.setAttribute("aria-current", k === index ? "true" : "false"); });
      prev.disabled = index === 0;
      next.disabled = index === n - 1;
      if (announce && status) { status.textContent = "Image " + (index + 1) + " sur " + n; }
    }
    function go(k) {
      index = Math.max(0, Math.min(n - 1, k));
      track.scrollTo({ left: slides[index].offsetLeft - track.offsetLeft, behavior: reduce ? "auto" : "smooth" });
      render(true);
    }
    prev.addEventListener("click", function () { go(index - 1); });
    next.addEventListener("click", function () { go(index + 1); });
    track.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
      else if (e.key === "Home") { e.preventDefault(); go(0); }
      else if (e.key === "End") { e.preventDefault(); go(n - 1); }
    });
    var timer;
    track.addEventListener("scroll", function () {         // glissement au doigt ou au trackpad
      clearTimeout(timer);
      timer = setTimeout(function () {
        var k = Math.round(track.scrollLeft / track.clientWidth);
        if (k !== index) { index = Math.max(0, Math.min(n - 1, k)); render(true); }
      }, 90);
    }, { passive: true });
    render(false);
  });

  // ---------------------------------------------------------------------------
  // Publications phares : un résumé long est replié (fondu) avec un bouton « Lire la suite ».
  // Sans JavaScript, le résumé reste dans une zone défilante.
  // ---------------------------------------------------------------------------
  // Toutes les classes d'abord, puis toutes les mesures : un seul calcul de mise en page pour la page.
  var abstracts = Array.prototype.slice.call(document.querySelectorAll(".featured-abstract"));
  abstracts.forEach(function (box) { box.classList.add("is-clamped"); });
  var tall = abstracts.map(function (box) { return box.scrollHeight > box.clientHeight + 4; });
  abstracts.forEach(function (box, k) {
    if (!tall[k]) {                                     // texte court : rien à replier
      box.classList.remove("is-clamped");
      return;
    }
    if (!box.id) { box.id = "resume-" + Math.random().toString(36).slice(2, 8); }
    var more = document.createElement("button");
    more.type = "button";
    more.className = "featured-more";
    more.setAttribute("aria-controls", box.id);
    more.setAttribute("aria-expanded", "false");
    more.textContent = "Lire la suite";
    box.insertAdjacentElement("afterend", more);
    more.addEventListener("click", function () {
      var open = more.getAttribute("aria-expanded") !== "true";
      box.classList.toggle("is-clamped", !open);
      box.classList.toggle("is-open", open);
      more.setAttribute("aria-expanded", open ? "true" : "false");
      more.textContent = open ? "Réduire" : "Lire la suite";
      if (!open && box.getBoundingClientRect().top < 0) {   // repli : on remonte au début du résumé
        box.scrollIntoView({ block: "start" });
      }
    });
  });

  var y = document.getElementById("year");
  if (y) { y.textContent = new Date().getFullYear(); }
})();
