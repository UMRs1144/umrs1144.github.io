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
    b.addEventListener("click", function () {
      var li = b.closest(".has-sub");
      var open = li.classList.toggle("open");
      b.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
  document.addEventListener("click", function (e) {
    document.querySelectorAll(".has-sub.open").forEach(function (li) {
      if (!li.contains(e.target)) { li.classList.remove("open"); }
    });
  });

  // Images : si le fichier local n'a pas encore été récupéré, on affiche la copie archivée
  document.querySelectorAll("img[data-archive]").forEach(function (img) {
    var fallback = function () {
      img.removeEventListener("error", fallback);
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
