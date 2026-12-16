// UMR-S 1144 : petits comportements du site (menu mobile, repli sur l'archive)
(function () {
  // Signale que JavaScript est actif (les filtres et la recherche ne s'affichent qu'alors)
  document.documentElement.classList.add("js");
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
  var ARCHIVE = "https://web.archive.org/web/2026";
  var ORIGIN = "https://www.umrs1144.com/uploaded/";

  // Le bateau ne traverse la Seine qu’une fois, à l’arrivée au bas de la page.
  const quay = document.querySelector(".site-footer .footer-bottom");
  if (quay && window.IntersectionObserver && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    const arrival = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      quay.closest(".site-footer").classList.add("arrival");
      arrival.disconnect();
    });
    arrival.observe(quay);
  }

  // Ferme toutes les rubriques dépliées
  function closeSubmenus() {
    document.querySelectorAll(".has-sub.open").forEach(function (li) {
      li.classList.remove("open");
      var b = li.querySelector(".sub-toggle");
      if (b) { b.setAttribute("aria-expanded", "false"); }
    });
  }

  // Menu mobile
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("main-nav");
  if (toggle && nav) {
    nav.addEventListener("click", function (event) {
      if (event.target.closest('a[href^="#"]') && nav.classList.contains("open")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        // le menu précède le bouton dans la page : on y place le focus pour le parcourir au clavier
        var first = nav.querySelector("button, a");
        if (first) { first.focus(); }
      } else {
        closeSubmenus();
      }
    });
  }
  // ---------------------------------------------------------------------------
  // Menus déroulants
  // Bureau : ouverture au survol (fermeture avec un court délai pour traverser l'espace vers le panneau),
  // au clic et au clavier (Entrée / Espace / flèche bas) ; une seule rubrique ouverte ; un clic sur une
  // rubrique déjà ouverte par le survol ne la referme pas. Mobile : simple accordéon au toucher.
  // ---------------------------------------------------------------------------
  var desktop = window.matchMedia("(min-width: 1241px)");
  var menus = Array.prototype.slice.call(document.querySelectorAll(".main-nav .has-sub"));
  var closeTimer = null;
  function setOpen(li, open) {
    li.classList.toggle("open", open);
    var b = li.querySelector(".sub-toggle");
    if (b) { b.setAttribute("aria-expanded", open ? "true" : "false"); }
    if (!open) { li.removeAttribute("data-via"); }
  }
  function openOnly(li, via) {
    menus.forEach(function (o) { if (o !== li) { setOpen(o, false); } });
    setOpen(li, true);
    li.setAttribute("data-via", via);
  }
  menus.forEach(function (li) {
    var b = li.querySelector(".sub-toggle");
    var links = function () { return Array.prototype.slice.call(li.querySelectorAll(".submenu a")); };
    li.addEventListener("mouseenter", function () {
      if (!desktop.matches) { return; }
      clearTimeout(closeTimer);
      if (!li.classList.contains("open")) { openOnly(li, "hover"); }
    });
    li.addEventListener("mouseleave", function () {
      if (!desktop.matches) { return; }
      clearTimeout(closeTimer);
      closeTimer = setTimeout(function () { setOpen(li, false); }, 220);
    });
    b.addEventListener("click", function () {
      var isOpen = li.classList.contains("open");
      if (isOpen && desktop.matches && li.getAttribute("data-via") === "hover") {
        li.setAttribute("data-via", "click");          // déjà ouvert par le survol : on le garde ouvert
        return;
      }
      if (isOpen) { setOpen(li, false); } else { openOnly(li, "click"); }
    });
    b.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        openOnly(li, "key");
        var l = links();
        if (l[0]) { l[0].focus(); }
      }
    });
    li.addEventListener("keydown", function (e) {          // flèches haut / bas dans le panneau
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") { return; }
      var l = links();
      var k = l.indexOf(document.activeElement);
      if (k < 0) { return; }
      e.preventDefault();
      l[(k + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus();
    });
    li.addEventListener("focusout", function (e) {        // le focus quitte la rubrique : on la ferme
      if (desktop.matches && (!e.relatedTarget || !li.contains(e.relatedTarget)) && li.getAttribute("data-via") !== "hover") {
        setOpen(li, false);
      }
    });
  });
  document.addEventListener("click", function (e) {
    menus.forEach(function (li) { if (!li.contains(e.target)) { setOpen(li, false); } });
  });
  // Clavier : Échap ferme le menu mobile, ou la rubrique ouverte, et rend le focus au bouton
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") { return; }
    if (nav && nav.classList.contains("open")) {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      closeSubmenus();
      toggle.focus();
      return;
    }
    menus.forEach(function (li) {
      if (li.classList.contains("open")) {
        var hadFocus = li.contains(document.activeElement);
        setOpen(li, false);
        if (hadFocus) { li.querySelector(".sub-toggle").focus(); }
      }
    });
  });

  // Images : si le fichier local n'a pas encore été récupéré, on affiche la copie archivée.
  // Dans un <picture>, on retire d'abord les <source> (WebP), sinon le navigateur les garderait.
  document.querySelectorAll("img[data-archive]").forEach(function (img) {
    var fallback = function () {
      img.removeEventListener("error", fallback);
      if (img.parentNode && img.parentNode.tagName === "PICTURE") {
        img.parentNode.querySelectorAll("source").forEach(function (s) { s.remove(); });
      }
      img.addEventListener("error", function () { img.classList.add("missing"); });
      img.src = ARCHIVE + "im_/" + ORIGIN + img.getAttribute("data-archive");
    };
    img.addEventListener("error", fallback);
    if (img.complete && img.naturalWidth === 0) { fallback(); }
  });

  // Documents PDF : même principe
  document.querySelectorAll("a[data-archive]").forEach(function (a) {
    if (!window.fetch || location.protocol === "file:") { return; }
    fetch(a.getAttribute("href"), { method: "HEAD" }).then(function (r) {
      if (!r.ok) { throw new Error("absent"); }
    }).catch(function () {
      a.href = ARCHIVE + "id_/" + ORIGIN + a.getAttribute("data-archive");
    });
  });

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
    var english = document.documentElement.lang === "en";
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
      if (count) { count.textContent = shown + " membre" + (shown > 1 ? "s" : "") + " affiché" + (shown > 1 ? "s" : "") + " sur " + members.length + "."; }
    };
    chips.forEach(function (c) {
      c.addEventListener("click", function () {
        chips.forEach(function (o) { o.setAttribute("aria-pressed", o === c ? "true" : "false"); });
        state.tag = c.getAttribute("data-filtre");
        applyMembers();
      });
    });
    if (sel) {
      var pre = new URLSearchParams(location.search).get("equipe");
      if (pre) { sel.value = pre; state.eq = pre; }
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
    var articles = document.querySelectorAll("article.news");
    var agenda = document.getElementById("agenda-actualites");
    var newsCount = document.getElementById("news-count");
    var unitChip = document.querySelector('.news-filters [data-cat="Vie de l’unité"]');
    var allChip = document.querySelector('.news-filters [data-cat=""]');
    var fundingLink = document.querySelector(".appel-entree");
    if (unitChip) { unitChip.parentElement.prepend(unitChip); }

    function showNews(c) {
      newsChips.forEach(function (o) { o.setAttribute("aria-pressed", o === c ? "true" : "false"); });
      var cat = c.getAttribute("data-cat"), eq = c.getAttribute("data-eq"), shown = 0;
      var eventsOnly = c.hasAttribute("data-events");
      if (agenda) { agenda.hidden = c !== unitChip && Boolean(cat || eq); }
      if (fundingLink) { fundingLink.hidden = c !== allChip && cat !== "Appels d’offres"; }
      articles.forEach(function (a) {
        var ok = eventsOnly ? a.hasAttribute("data-event") : eq ? a.getAttribute("data-equipe") === eq : (!cat || a.getAttribute("data-categorie") === cat);
        a.classList.toggle("is-hidden", !ok);
        if (ok) { shown++; }
      });
      if (newsCount) { newsCount.textContent = shown + " actualité" + (shown > 1 ? "s" : "") + " affichée" + (shown > 1 ? "s" : "") + "."; }
    }

    // Un lien direct doit ouvrir la bonne rubrique, même si elle était masquée.
    function openNewsLink() {
      var target = document.getElementById(location.hash.slice(1));
      var story = target && target.closest("article.news");
      var chip = story && Array.from(newsChips).find(function (c) {
        return c.dataset.cat === story.dataset.categorie;
      });
      showNews(chip || unitChip || allChip);
      if (story) { story.scrollIntoView({block: "start", behavior: "instant"}); }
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
        if (info) { info.textContent = found.length + " résultat" + (found.length > 1 ? "s" : "") + " pour « " + q + " »."; }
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
        if (info) { info.textContent = "La recherche est momentanément indisponible."; }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Bouton « Contacter » des pages membres : l'adresse est écrite à l'envers dans la page
  // (data-courriel) pour échapper aux robots ; elle n'est reconstituée qu'au clic.
  // Sans JavaScript, le lien mène à la page Contact de l'unité.
  // ---------------------------------------------------------------------------
  document.querySelectorAll("[data-courriel]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      var addr = a.getAttribute("data-courriel").split("").reverse().join("");
      if (addr.indexOf("@") < 1) { return; }
      e.preventDefault();
      window.location.href = "mailto:" + addr;
    });
  });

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

  // ---------------------------------------------------------------------------
  // Bouton « retour en haut » : seulement sur les pages longues (plus de trois écrans),
  // visible après un écran et demi de défilement.
  // ---------------------------------------------------------------------------
  // Mis en place après le chargement complet : la hauteur de la page n'est lue qu'une fois, hors du démarrage.
  window.addEventListener("load", function () {
    if (document.documentElement.scrollHeight < window.innerHeight * 3) { return; }
    var en = (document.documentElement.lang || "fr").slice(0, 2) === "en";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "to-top";
    btn.setAttribute("aria-label", en ? "Back to top" : "Retour en haut de la page");
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.appendChild(btn);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var ticking = false;
    function update() {
      btn.classList.toggle("is-visible", window.scrollY > window.innerHeight * 1.5);
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      var home = document.querySelector(".site-header .brand");    // le focus revient en haut de page
      if (home) { home.focus({ preventScroll: true }); }
    });
    update();
  });

  var y = document.getElementById("year");
  if (y) { y.textContent = new Date().getFullYear(); }
})();

// Du ciel de l’Observatoire au jardin puis à la Seine. La lecture commande le dessin.
(function () {
  const footer = document.querySelector(".site-footer");
  if (!footer || !document.currentScript) return;
  const sprite = new URL("../img/brand/herbier.svg", document.currentScript.src);
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active), print");

  function add(parent, name, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return parent.appendChild(node);
  }
  const margin = name => add(document.body, "svg", {
    class: name, viewBox: "0 0 120 560", "aria-hidden": "true", focusable: "false"
  });
  const motif = (parent, name) => add(parent, "use", { href: sprite + "#" + name });
  const left = margin("herbier");
  const right = margin("herbier herbier-rive");
  const dust = motif(left, "dust");
  const fall = add(left, "path", { d: "M43 32C-42 156 120 179 36 311S90 448 38 511" });
  const star = motif(left, "spark");
  const plant = add(left, "g");
  const pool = motif(plant, "water");
  const orbit = motif(plant, "orbit");
  const stalk = motif(plant, "stem");
  const leaves = motif(plant, "leaves");
  const upper = motif(plant, "standards");
  const lower = motif(plant, "falls");
  const pollen = motif(plant, "spark");
  const flight = add(left, "path", { d: "M42 246C105 196 0 154 31 97S72 146-24 103" });
  const river = add(right, "path", { d: "M-24 63C75 104 81 140 41 167S3 85 52 172S-10 333 52 413Q77 450 40 488" });
  const reflection = motif(right, "spark");
  const ripples = motif(right, "water");
  const butterfly = add(left, "g");
  const front = motif(butterfly, "wing");
  const back = motif(butterfly, "wing");
  motif(butterfly, "body");

  // Les trois chemins restent fixes. La distance parcourue est réversible.
  const distances = new Map([fall, flight, river].map(path => [path, path.getTotalLength()]));
  const point = (path, ratio) => path.getPointAtLength(ratio * distances.get(path));
  function paint(node, opacity, transform) {
    if (node.getAttribute("opacity") !== String(opacity)) node.setAttribute("opacity", opacity);
    if (transform && node.getAttribute("transform") !== transform) node.setAttribute("transform", transform);
  }
  let pending = false;
  function draw() {
    pending = false;
    const end = Math.min(document.documentElement.scrollHeight - innerHeight,
      scrollY + footer.getBoundingClientRect().top - innerHeight * .52);
    const p = reduced.matches || end < 100 ? .5 : Math.min(1, Math.max(0, scrollY / end));
    function phase(from, to) {
      const t = Math.max(0, Math.min(1, (p - from) / (to - from)));
      return t * t * (3 - 2 * t);
    }
    const drop = phase(0, .23);
    const grow = phase(.22, .45);
    const bloom = phase(.36, .51);
    const depart = phase(.52, .69);
    const returnFlight = phase(.69, .91);
    const landing = phase(.87, .92);
    const dusk = phase(.93, 1);
    const seed = point(fall, drop);
    const curve = p < .69 ? flight : river;
    const progress = p < .69 ? depart : returnFlight;
    const wing = point(curve, progress);
    const ahead = point(curve, Math.min(1, progress + .015));

    // Au départ, aligner l’étoile sur la bannière, même si la marge est étroite.
    const lift = Math.max(0, innerHeight * .67 - left.clientHeight);
    left.style.transform = `translateY(${-lift * (1 - drop)}px)`;
    paint(dust, .65 * (1 - phase(.15, .26)), `translate(0 ${drop * 52})`);
    paint(fall, .52 * (1 - phase(.18, .29)));
    paint(star, 1 - phase(.22, .29), `translate(${seed.x} ${seed.y}) rotate(${360 * drop}) scale(1.55)`);

    // Les feuilles et la tige partent de la graine. Les pétales suivent la tige.
    paint(plant, 1 - phase(.67, .85));
    const sprout = phase(.175, .38);
    paint(pool, phase(.18, .24) * .72, `translate(38 511) scale(${.55 + sprout * .65})`);
    paint(leaves, sprout, `translate(38 512) scale(${sprout} ${sprout}) translate(-38 -512)`);
    paint(stalk, grow, `translate(38 512) scale(${grow} ${grow}) translate(-38 -512)`);
    const tip = `translate(${38 + grow * 5} ${512 - grow * 266})`;
    paint(orbit, bloom * .76, `${tip} rotate(${phase(.39, .75) * 38 - 20})`);
    paint(upper, grow, `${tip} scale(${.15 + .70 * bloom} ${grow})`);
    paint(lower, bloom, `${tip} scale(${bloom * .83} ${bloom})`);
    paint(pollen, phase(.34, .46) * (1 - phase(.51, .57)), tip);

    // Le papillon s’oriente dans le sens de la courbe, sur les deux rives.
    const bank = curve.parentNode;
    if (butterfly.parentNode !== bank) bank.appendChild(butterfly);
    const flap = Math.sin((depart + returnFlight) * Math.PI * 7);
    const turn = Math.atan2(ahead.y - wing.y, ahead.x - wing.x) * 180 / Math.PI + 90;
    paint(flight, .42 * depart * (1 - phase(.68, .77)));
    paint(river, .42 * phase(.68, .76) * (1 - landing));
    paint(butterfly, phase(.5, .55) * (1 - landing), `translate(${wing.x} ${wing.y}) rotate(${turn + flap * 15})`);
    paint(front, 1, `scale(${.78 + .38 * flap} 1)`);
    paint(back, 1, `scale(${-.78 - .38 * flap} 1)`);
    paint(reflection, landing * (1 - dusk), "translate(40 488)");
    paint(ripples, landing * (1 - dusk), `translate(40 490) scale(${phase(.88, .98) * 1.4})`);
  }

  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  function follow() {
    window.removeEventListener("scroll", schedule);
    if (!reduced.matches) window.addEventListener("scroll", schedule, { passive: true });
    schedule();
  }
  reduced.addEventListener("change", follow);
  window.addEventListener("resize", schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
  follow();
})();
