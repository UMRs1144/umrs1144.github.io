// UMR-S 1144 : petits comportements du site (menu mobile, repli sur l'archive)
(function () {
  var ARCHIVE = "https://web.archive.org/web/2026";
  var ORIGIN = "https://www.umrs1144.com/uploaded/";

  // Menu mobile
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("main-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  document.querySelectorAll(".sub-toggle").forEach(function (b) {
    var li = b.closest(".has-sub");
    // Après Échap, le sous-menu reste fermé jusqu'à ce que le focus ou la souris quitte l'élément
    var reset = function (e) {
      if (!e.relatedTarget || !li.contains(e.relatedTarget)) { li.classList.remove("esc-closed"); }
    };
    li.addEventListener("focusout", reset);
    li.addEventListener("mouseleave", function () { li.classList.remove("esc-closed"); });
    b.addEventListener("click", function () {
      li.classList.remove("esc-closed");
      var open = li.classList.toggle("open");
      b.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  document.addEventListener("click", function (e) {
    document.querySelectorAll(".has-sub.open").forEach(function (li) {
      if (!li.contains(e.target)) { li.classList.remove("open"); }
    });
  });
  // Clavier : Échap ferme le sous-menu « Équipes » ou le menu mobile et rend le focus au bouton
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") { return; }
    // Menu mobile ouvert : on le ferme entièrement
    if (nav && nav.classList.contains("open")) {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.focus();
      return;
    }
    // Bureau : on ferme le sous-menu dans lequel se trouve le focus
    var li = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".has-sub") : null;
    if (li) {
      var b = li.querySelector(".sub-toggle");
      li.classList.remove("open");
      li.classList.add("esc-closed"); // masque le sous-menu malgré :focus-within (voir style.css)
      if (b) { b.setAttribute("aria-expanded", "false"); b.focus(); }
    }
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

  var y = document.getElementById("year");
  if (y) { y.textContent = new Date().getFullYear(); }
})();
