// Les marges racontent la page. Le dernier plan, sur la Seine, est commun.
(function () {
  "use strict";
  const footer = document.querySelector(".site-footer");
  if (!footer || !document.currentScript) return;
  // Garder les planches SVG synchronisées avec les déplacements du script en cache.
  const source = new URL(document.currentScript.src);
  const revision = source.search;
  const images = new URL("../img/brand/", source);
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active), print");
  const canonical = document.querySelector('link[rel="canonical"]');
  const page =
    (canonical ? new URL(canonical.href).pathname : location.pathname)
      .split("/")
      .pop()
      .replace(/\.html$/, "") || "index";
  const member = document.querySelector(".member-hero");
  const team = Number((member?.className.match(/\bt([1-5])\b/) || [])[1] || 0);
  const profile =
    member &&
    (member.querySelector(".team-eyebrow")?.textContent.includes("Doctorat")
      ? "doctorat"
      : team
        ? "profil"
        : "gestion");
  const versions = {
    en: "index",
    "team-5": "equipe-5",
    support: "soutenir",
    training: "formations",
    facilities: "plateaux",
    tutorials: "tutoriels",
    accessibility: "accessibilite",
  };
  const scene = profile || (Object.hasOwn(versions, page) ? versions[page] : page);
  // Le motif quitte la scène, puis continue sa course dans le panorama.
  const skyLantern = scene === "tutoriels";
  const graduation = scene === "formations";
  const brain = scene === "equipe-5";
  const pharmacy = graduation && document.getElementById("pharmacie");
  const botanical = ["theses", "equipes", "rejoindre"].includes(scene);
  const scientific =
    scene.startsWith("equipe-") ||
    [
      "plateaux",
      "publications-equipe-2",
      "participer-a-une-etude",
      "membres",
      "recherche",
      "profil",
      "doctorat",
      "gestion",
    ].includes(scene);
  const paper = [
    "publications",
    "actualites",
    "contact",
    "appels-offres",
    "mentions-legales",
    "accessibilite",
    "seminaires",
    "acces",
    "404",
  ].includes(scene);

  function passengerName() {
    if (skyLantern) return "lanterne";
    if (graduation) return "toque";
    if (botanical) return "feuille";
    if (scientific) return "astre";
    if (paper) return "avion";
    return scene === "index" ? "papillon" : "hirondelle";
  }
  const motif = passengerName();
  const gold = "#b36b21",
    rose = "#992c49",
    sage = "#156358",
    ink = "#522141";
  const colors = [ink, sage, gold, "#c35043", "#3f7296"];
  const clamp = t => Math.max(0, Math.min(1, t));
  function step(x, from, to) {
    const t = clamp((x - from) / (to - from));
    return t * t * (3 - 2 * t);
  }
  const pos = (x, y, angle = 0, sx = 1, sy = sx) => `translate(${x} ${y}) rotate(${angle}) scale(${sx} ${sy})`;
  function attr(node, key, value) {
    if (node.getAttribute(key) !== String(value)) node.setAttribute(key, value);
  }
  function paint(node, opacity, transform) {
    attr(node, "opacity", opacity);
    if (transform) attr(node, "transform", transform);
  }
  function add(parent, name, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) attr(node, key, value);
    return parent.appendChild(node);
  }
  const svg = (parent, name) => add(parent, "svg", { class: name, "aria-hidden": "true", focusable: "false" });
  // Seul le cadre isolé de l’éditeur embarque les planches SVG.
  const embedded = document.querySelector("[data-planches-apercu]");
  const use = (parent, id, file = "herbier") =>
    add(parent, "use", { href: embedded ? "#apercu-" + file + "-" + id : images + file + ".svg" + revision + "#" + id });
  function margin(name) {
    const el = svg(document.body, name);
    attr(el, "viewBox", "-16 0 120 560");
    attr(el, "data-scene", scene);
    return el;
  }
  const left = margin("herbier");
  const right = margin("herbier herbier-rive");
  // Repère (334,59) des cinq étoiles de ciel.svg. Une fois détachée, l’étoile
  // a son propre cadre pour que le halo traverse les sections d’un seul tenant.
  const banner =
    document.querySelector(".hero,.page-hero,.team-hero-text,.don-cover,.unit-opening") ||
    document.querySelector("main > section");
  const sky = document.createElement("span");
  sky.className = "ciel-voyage";
  const links = banner?.querySelector(".sky-links");
  const motion = banner?.querySelector(".sky-motion");
  if (links) {
    // Une seule tabulation. Le même choix existe en toutes lettres sous le Focus.
    sky.append(links);
    sky.classList.add("sky-map");
    const stars = Array.from(links.children);
    // Vérifier les lignes effectivement composées, y compris après un zoom ou une substitution de police.
    function checkSpace() {
      if (!stars[0].offsetWidth) return;
      const used = [];
      const range = document.createRange();
      for (const text of banner.querySelectorAll("h1, p, .hero-teams")) {
        const nodes = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
        while (nodes.nextNode()) {
          range.selectNodeContents(nodes.currentNode);
          used.push(...Array.from(range.getClientRects()).filter(rect => rect.width));
        }
      }
      const top = banner.getBoundingClientRect().top;
      const crowded = stars.some(link => {
        const boxes = [link, link.firstElementChild].map(n => n.getBoundingClientRect());
        const overlap = boxes.some(a => a.top < top || used.some(b =>
          a.left < b.right + 1 && b.left < a.right + 1 && a.top < b.bottom + 1 && b.top < a.bottom + 1));
        used.push(...boxes);
        return overlap;
      });
      links.classList.toggle("crowded", crowded);
    }
    if (window.ResizeObserver) {
      const resize = new ResizeObserver(checkSpace);
      resize.observe(banner);
      resize.observe(sky);
      stars.forEach(link => resize.observe(link.firstElementChild));
    } else window.addEventListener("resize", checkSpace);
    document.fonts?.ready.then(checkSpace);
    function select(link) {
      for (const a of stars) a.tabIndex = a === link ? 0 : -1;
    }
    links.addEventListener("focusin", event => select(event.target));
    links.addEventListener("keydown", event => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const i = stars.indexOf(event.target);
      const n = stars.length;
      const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      stars[(n + next) % n].focus();
    });
  } else attr(sky, "aria-hidden", true);
  banner?.classList.add("depart-voyage");
  banner?.appendChild(sky);
  const trail = svg(document.body, "etoile-filante");
  const sparks = [1, 2, 3, 4, 5].map(i => add(trail, "circle", { r: 1.65 - i * 0.2, fill: "#ce8633" }));
  const star = use(trail, "polaris");
  const garden = scene === "index";
  const header = document.querySelector(".site-header");
  const tabs = document.querySelector(".chapters, .section-tabs");

  function departure(p, end) {
    const fade = 1 - step(p, 0.22, 0.29);
    attr(trail, "visibility", fade ? "visible" : "hidden");
    if (!fade) return;
    const origin = sky.getBoundingClientRect();
    const frame = left.getBoundingClientRect();
    const unit = frame.width / 120;
    const startX = origin.left + (origin.width * 334) / 600;
    const startY = origin.top + scrollY + (origin.height * 59) / 260;
    const finishX = frame.left + (garden ? 54 : 60) * unit;
    const finishY = frame.top + (garden ? 511 : 425) * unit;
    const tabHeight = tabs?.offsetHeight || 0;
    const ceiling = (header?.getBoundingClientRect().bottom || 0) + tabHeight;
    const size = Math.max(0.56, origin.width / 450);
    // Sur un écran bas, attendre que le bandeau sous la photographie entre dans le cadre.
    const bottom = innerHeight - 23 * size - 2;
    const visible = step(bottom - (startY - scrollY), -1, 0);
    const y = Math.min(startY, bottom);
    const wait = Math.min(0.075, (2 * (startY - y)) / end);
    const start = Math.max(0, (0.145 * (p - wait)) / (0.145 - wait));
    const crest = Math.min(y, 30 + 0.16 * y + 0.84 * ((header?.offsetHeight || 0) + tabHeight));
    // Sur les longues fiches, éviter de faire traverser plusieurs écrans de texte à l’étoile.
    const pace = pharmacy ? 1 : Math.max(1, end / (8 * innerHeight));
    function at(delay) {
      const across = step(start * pace - delay, 0, 0.145);
      const down = step(p - delay, 0.078 + 0.5 * wait, 0.23);
      const x = startX + (finishX - startX) * across + 8 * unit * Math.sin(down * 2 * Math.PI);
      const h = y + (crest - y) * step(across, 0, 0.75) + (finishY - crest) * down;
      // Le halo fait 23 unités de rayon, y compris pendant une remontée rapide.
      const k = Math.min(
        (x - 0.15) / 23,
        Math.max(0.32, size + (0.61 - size) * across + (unit * 1.35 - 0.61) * down)
      );
      return pos(x, Math.max(ceiling + 23 * k, h), 270 * across + 90 * down, k);
    }
    const lit = step(start * pace, 0, 0.035) * (1 - step(p, 0.23, 0.27));
    sparks.forEach((s, i) => paint(s, visible * lit * (0.88 - i * 0.13), at((i + 1) * 0.0019)));
    paint(star, visible * fade, at(0));
  }
  const art = add(left, "g", {
    transform: "translate(44 330)",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  // À mi-vol, le motif s’éloigne puis revient sur l’autre rive. Le centre
  // reste à l’intérieur des deux cadres, y compris au sommet des courbes.
  function routes() {
    if (skyLantern)
      return ["M44 165C27 122 67 86 41 59Q37 53 29 49", "M30 523C48 508 23 489 40 463S56 413 44 380"];
    if (graduation)
      return ["M44 330C25 218 75 153 43 90Q34 73 28 69", "M31 72C62 48 51 130 36 182S69 288 44 380"];
    const flight =
      scene === "theses"
        ? "M48 244C44 185 72 168 60 131S35 102 26 96"
        : paper
          ? "M44 255C83 175 51 154 26 71"
          : scientific
            ? "M44 245C17 181 94 131 48 109Q32 95 25 80"
            : "M43 246C97 196 6 160 49 108Q65 87 30 61";
    const river = botanical
      ? "M37 85C57 128 56 163 41 216S33 316 44 380"
      : paper
        ? "M30 63Q81 157 57 206C15 270 34 287 44 380"
        : "M32 63C75 104 62 137 41 168S17 230 52 266S22 333 44 380";
    return [brain ? "M32 338C12 284 76 251 55 189S12 119 35 73" : flight, river];
  }
  const [outward, homeward] = routes();
  const flight = add(left, "path", { d: outward });
  const river = add(right, "path", { d: homeward });

  // Chaque motif est créé une seule fois. La lecture commande ses étapes dans les deux sens.
  const steps = [];
  function animate(from, to, render) {
    let last;
    steps.push(p => {
      const t = step(p, from, to);
      if (last !== t) render(t);
      last = t;
    });
  }
  function arrive(node, from, to, transform) {
    animate(from, to, t => paint(node, Math.min(1, t * 3), transform(t)));
    return node;
  }
  function stamp(name, from, to, transform, file = "estampes") {
    return arrive(use(art, name, file), from, to, transform);
  }
  function path(d, stroke = gold, width = 2, fill = "none") {
    return add(art, "path", { d, stroke, fill, "stroke-width": width });
  }
  function trace(d, from, to, color = gold, width = 2) {
    const line = path(d, color, width);
    attr(line, "pathLength", 1);
    attr(line, "stroke-dasharray", "1 1");
    animate(from, to, t => {
      attr(line, "stroke-dashoffset", 1 - t);
      attr(line, "opacity", t ? 1 : 0);
    });
  }
  function dot(x, y, r, color, from, to, dx = 0, dy = 0) {
    const node = add(art, "circle", { r, fill: color, stroke: "#ffe9be", "stroke-width": 1.1 });
    return arrive(node, from, to, t => pos(x + dx * (1 - t), y + dy * (1 - t), 0, t));
  }
  function twinkle(x, y, from, scale = 1) {
    stamp("spark", from, from + 0.08, t => pos(x, y, t * 90, t * scale), "herbier");
  }
  function book(y, from) {
    for (const side of [-1, 1]) {
      stamp("page", from, from + 0.14, t => pos(0, y, side * (t - 1) * 55, side * t, 1));
    }
  }
  function writing(from, y) {
    stamp("sheet", 0.17, 0.29, t => pos(0, y + 30 * (1 - t), 12 * (1 - t), t));
    for (let i = 0; i < 4; i++) {
      const start = from + i * 0.038;
      trace(`M-21 ${y - 12 + i * 10}h${i === 3 ? 26 : 42}`, start, start + 0.036, ink, 1.65);
    }
    const pen = use(art, "quill", "estampes");
    animate(from - 0.04, from + 0.2, t => {
      const u = clamp((t - 0.15) / 0.7);
      paint(
        pen,
        step(t, 0, 0.15),
        pos(-4 - 20 * Math.cos(7 * Math.PI * u), y - 16 + u * 32 - step(t, 0.85, 1) * 73, 4, 0.73)
      );
    });
  }
  function constellation(points, tint) {
    points.forEach(([x, y], i) => {
      const from = 0.17 + i * 0.04;
      if (i) {
        const [px, py] = points[i - 1];
        trace(`M${px} ${py}L${x} ${y}`, from - 0.03, from + 0.04, gold, 1.6);
      }
      const bead = use(art, "jewel", "estampes");
      attr(bead, "color", tint || colors[i % 5]);
      arrive(bead, from, from + 0.07, t => pos(x * t, y + 18 * (1 - t), 0, (0.64 + (i % 3) * 0.15) * t));
    });
  }
  function iris() {
    const plant = add(art, "g", { transform: "translate(-44 -330)" });
    const pool = use(plant, "water"),
      halo = use(plant, "orbit");
    const stem = use(plant, "stem"),
      leaves = use(plant, "leaves");
    const upper = use(plant, "standards"),
      lower = use(plant, "falls"),
      pollen = use(plant, "spark");
    steps.push(p => {
      const grow = step(p, 0.22, 0.45),
        bloom = step(p, 0.36, 0.51),
        sprout = step(p, 0.175, 0.38);
      paint(pool, step(p, 0.18, 0.24) * 0.72, pos(38, 511, 0, 0.55 + sprout * 0.65));
      paint(leaves, sprout, pos(38, 512, 0, sprout) + " translate(-38 -512)");
      paint(stem, grow, pos(38, 512, 0, grow) + " translate(-38 -512)");
      const x = 38 + grow * 5,
        y = 512 - grow * 266;
      paint(halo, bloom * 0.76, pos(x, y, step(p, 0.39, 0.75) * 38 - 20, 0.79));
      paint(upper, grow, pos(x, y, 0, 0.15 + 0.7 * bloom, grow));
      paint(lower, bloom, pos(x, y, 0, bloom * 0.75, bloom));
      paint(pollen, step(p, 0.34, 0.46) * (1 - step(p, 0.51, 0.57)), pos(x, y));
    });
  }

  // Sur une fiche, la couleur vient de l’équipe, le motif du parcours.
  // Le tracé personnel est ornemental et ne représente aucune mesure.
  function portrait() {
    let seed = 0;
    for (const letter of page) seed = (seed * 31 + letter.charCodeAt(0)) >>> 0;
    const points = Array.from({ length: 5 }, (_, i) => [((seed >>> (i * 6)) & 63) - 30, 43 - i * 29]);
    constellation(points, colors[team - 1] || rose);
    if (scene === "doctorat") stamp("cap", 0.25, 0.42, t => pos(0, 85 - 14 * t, 15 * (1 - t), 0.82 * t));
    else if (scene === "gestion") stamp("quarters", 0.24, 0.38, t => pos(0, 79, 0, t));
    else book(95, 0.18);
    twinkle(...points[4], 0.42, 1.3);
  }

  function uni() {
    stamp("quarters", 0.16, 0.3, t => pos(0, 70 + (1 - t) * 28, 0, 1, t));
    colors.forEach((c, i) => {
      const x = (i - 2) * 16;
      const start = 0.25 + i * 0.033;
      trace(`M${x} ${38 - Math.abs(2 - i) * 2}Q${x * 1.6} -10 0 -73`, start, start + 0.135, c, 2.2);
      dot(x, 38 - Math.abs(2 - i) * 2, 3, c, start, start + 0.045);
    });
    twinkle(0, -73, 0.435, 1.7);
  }
  function teams() {
    colors.forEach((c, i) => {
      const petal = use(art, "floret", "estampes");
      attr(petal, "color", c);
      arrive(petal, 0.17 + i * 0.041, 0.35 + i * 0.041, t => pos(0, -12, i * 72 * t, 0.92 * t));
    });
    twinkle(0, -12, 0.43, 1.3);
    for (const side of [-1, 1]) {
      trace(`M0 100 Q${side * 36} 78 ${side * 12} 35`, 0.21, 0.43, sage, 1.5);
      stamp("blade", 0.28, 0.45, t => pos(side * 12, 35, side * 27, 0.6 * t));
      stamp("blade", 0.32, 0.48, t => pos(side * 15, 83, side * 54, 0.72 * t));
    }
  }
  function directory() {
    for (const angle of [12, -12]) {
      const orbit = add(art, "ellipse", { rx: 29, ry: 89, stroke: gold, "stroke-width": 0.67, fill: "none" });
      arrive(orbit, 0.17, 0.4, t => pos(0, 0, angle * t, t));
    }
    const points = [
      [-16, 93],
      [25, 59],
      [-18, 34],
      [28, 4],
      [-28, -28],
      [16, -52],
      [0, -93],
    ];
    constellation(points);
    trace("M-16 93L-18 34L-28-28L0-93M25 59L28 4L16-52", 0.34, 0.53, sage, 1.8);
    twinkle(0, -93, 0.44);
  }
  function tree() {
    book(96, 0.12);
    stamp("ribbon", 0.22, 0.29, t => pos(0, 96, 0, 1, t));
    const crown = add(art, "g");
    arrive(crown, 0.22, 0.405, t => pos(0, 76, 0, t));
    const detail = add(crown, "g", { class: "arbre-detail" });
    use(detail, "trunk", "estampes");
    const small = add(crown, "g", { class: "arbre-poche" });
    use(small, "sapling", "estampes");
    const sprigs = [
      [-26, -55, -26],
      [31, -73, 10],
      [-29, -112, -19],
      [27, -131, 24],
      [-16, -148, -35],
      [24, -31, 39],
      [3, -68, -45],
    ];
    for (const [x, y, a] of sprigs) {
      const start = 0.26 - y * 0.001;
      arrive(use(small, "smallLeaf", "estampes"), start, start + 0.08, t => pos(x, y, a, 0.83 * t));
    }

    // En mode statique, la feuille reste sur la cime et le quai est déjà illuminé.
    const tip = use(crown, "autumn", "estampes");
    steps.push((p, still) => paint(tip, still ? 1 : 0, pos(4, -162, 4, 0.69)));
    // Les pétioles restent solidaires de leur branche pendant toute la pousse.
    // Une ligne par groupe de rameaux, de la base à la cime (x, y, angle, taille).
    // prettier-ignore
    const foliage = [
      [-28,-45,-27,.50],[-32,-66,-10,.4],[-31,-58,-58,.34],[-20,-56,8,.50],
      [-26,-33,-87,.43],[-17,-27,-57,.44],[-12,-35,27,.43],[-13,-28,-114,.46],
      [19,-44,7,.54],[21,-34,63,.58],[25,-30,105,.43],[15,-24,87,.58],[10,-17,115,.35],
      [-39,-95,2,.48],[-34,-84,-28,.42],[-31,-109,-31,.49],[-24,-119,-17,.5],
      [-26,-102,11,.39],[-34,-86,-42,.31],[-19,-108,-9,.45],[-14,-111,26,.42],
      [-9,-83,-23,.49],[-21,-69,-28,.5],[15,-88,16,.47],[15.5,-77,-15,.52],
      [27,-83,9,.57],[36,-92,-3,.5],[35,-81,14,.49],[37,-72,9,.31],
      [25,-128,20,.6],[36,-123,15,.47],[28,-112,36,.42],[16,-105,-5,.43],
      [-7,-135,6,.47],[-16,-138,-6,.62],[-28,-139,-21,.54],[-24,-127,-57,.44],
      [-9,-155,-39,.54],[22,-148,22,.55],[12,-140,12,.49],[5,-126,39,.52],[0,-73,-6,.62],
      [-16,-138,-53,.46],[4,-149,-21,.39],[-4,-111,-25,.49],[22,-148,-14,.4],
      [27,-111,7,.38],[0,-28,30,.6],[-8,-55,31,.51],[-31,-58,-22,.36],[16,-23,48,.42],
    ];
    foliage.forEach(([x, y, a, size], i) => {
      const start = 0.26 - y * 0.0009 + (i % 3) * 0.01;
      const leaf = use(detail, i % 8 === 1 ? "autumn" : "blade", "estampes");
      arrive(leaf, start, start + 0.08, t => pos(x, y, a + (1 - t) * 15, size * t * (i % 2 ? -1 : 1), size * t));
    });
    for (const [x, y, a] of [
      [-20, -56, 8],
      [16, -23, -11],
      [32, -76, -2],
      [-26, -102, -24],
      [21, -113, 23],
      [-7, -135, -10],
      [-1, -74, -45],
    ]) {
      arrive(use(detail, "bud", "estampes"), 0.385, 0.48, t => pos(x, y, a, t * 0.8));
    }
  }

  // Cinq sujets de recherche : rythmes, analyse, barrière, circulation et mémoire.
  function rhythms() {
    stamp("day", 0.12, 0.29, t => pos(0, 68, 70 * (1 - t), 0.86 * t));
    stamp("night", 0.24, 0.42, t => pos(0, -52, 32 * (t - 1), t));
    for (let i = 0; i < 5; i++) {
      const y = 5 + i * 4;
      trace(
        `M-39 ${y}Q-30 ${y - 21} -19 ${y}T2 ${y}T22 ${y}T41 ${y}`,
        0.21 + i * 0.032,
        0.37 + i * 0.032,
        colors[i],
        1.3
      );
    }
    twinkle(31, -88, 0.39, 0.82);
  }
  function analysis() {
    stamp("flask", 0.15, 0.28, t => pos(0, 48, 0, t));
    stamp("elixir", 0.31, 0.45, t => pos(0, 93, 0, 0.7 + 0.3 * t, t));
    stamp("graduation", 0.26, 0.32, t => pos(0, 48, 0, t));
    const drop = path("M0-14Q-19 10 0 11Q19 10 0-14", gold, 1.5, "#f8c56d");
    animate(0.19, 0.36, t => paint(drop, step(t, 0, 0.17) * (1 - step(t, 0.88, 1)), pos(0, -101 + 177 * t)));
    const points = [
      [0, 21],
      [-2, -17],
      [-20, -44],
      [12, -54],
      [6, -85],
      [25, -100],
    ];
    points.forEach(([x, y], i) => {
      if (i > 1) {
        const [px, py] = points[i - 1];
        trace(`M${px} ${py}L${x} ${y}`, 0.3 + i * 0.024, 0.35 + i * 0.024, ink, 1.2);
      }
      stamp("bubble", 0.29 + i * 0.024, 0.37 + i * 0.024, t =>
        pos(x, y + 47 * (1 - t), 0, (0.72 + (i % 3) * 0.34) * t)
      );
    });
  }
  function barrier() {
    for (const side of [-1, 1]) {
      const wall = add(art, "g", { transform: pos(side * 14, 0, 0, side, 1) });
      for (let i = 0; i < 6; i++) {
        const cell = use(wall, "wall", "estampes");
        arrive(cell, 0.13 + i * 0.023, 0.24 + i * 0.023, t =>
          pos(24 * (1 - t), 76 - i * 30, 0, i % 2 ? -t : t, t)
        );
      }
      trace(`M${side * 4} 89v-178`, 0.19, 0.36, ink, 1.15);
    }
    const route = path("M-33 96C-17 68-46 37-29 15C-17-1 20 12 29-20S20-72 34-97", "none");
    trace(route.getAttribute("d"), 0.25, 0.48, gold, 2.4);
    const length = route.getTotalLength();
    for (let i = 0; i < 4; i++) {
      stamp("bubble", 0.23 + i * 0.039, 0.49 + i * 0.04, t => {
        const pt = route.getPointAtLength(length * t * (1 - i * 0.11));
        return pos(pt.x, pt.y, 0, t * 0.32 + 0.54);
      });
    }
  }
  function flow() {
    const vessel = "M2 97C-44 5 49-5 2-98";
    stamp("network", 0.15, 0.38, t => pos(0, 0, 0, t));
    stamp("artery", 0.14, 0.33, t => pos(0, 0, 0, t));
    const route = path(vessel, "none");
    const length = route.getTotalLength();
    for (let i = 0; i < 6; i++) {
      const cell = use(art, "discocyte", "estampes");
      animate(0.18 + i * 0.052, 0.55 + i * 0.052, t => {
        const pt = route.getPointAtLength(length * t);
        paint(
          cell,
          step(t, 0, 0.09) * (1 - step(t, 0.93, 1)),
          pos(pt.x, pt.y, 320 * t + i * 30, 0.82, 0.67 + 0.22 * Math.sin(i + 12 * t))
        );
      });
    }
  }
  function memory() {
    stamp("brain", 0.14, 0.23, t => pos(0, 60 * (1 - t), 0, 0.55 + 0.45 * t));
    // Du bas vers le haut à l’arrivée, puis extinction progressive depuis le sommet.
    // L’astre en (-12, 8) reste allumé. Il appartient déjà au trajet vers le bateau.
    // prettier-ignore
    const lights = [
      [-12,-54,.81], [19,-54,.58], [-32,-46,.48], [34,-44,.84],
      [-10,-33,.57], [10,-31,.87], [-40,-26,.86], [42,-23,.49],
      [-23,-21,.64], [26,-16,.56], [-45,-6,.43], [14,-5,.56], [44,0,1.04],
      [-29,1,.95], [30,10,.49], [-47,16,.68], [10,17,.9],
      [-28,23,.55], [41,25,.54], [-13,27,.73], [24,31,1.02],
      [-39,36,.49], [-24,37,.55], [11,40,.44], [-10,47,.85], [32,48,.67],
      [-25,54,.54], [15,57,.7],
    ];
    lights.forEach(([x, y, size], i) => {
      const light = use(art, "memory-star", "estampes");
      if (size < 0.79) attr(light, "class", "etoile-fine");
      const start = 0.239 - y * 0.00055;
      const dim = 0.334 + i * 0.0036;
      let previous;
      steps.push((p, still) => {
        const brightness = still ? 1 : step(p, start, start + 0.042) * (1 - step(p, dim, dim + 0.042));
        if (previous === brightness) return;
        previous = brightness;
        paint(light, brightness, pos(x, y, 0, size * (0.32 + 0.68 * brightness)));
      });
    });
  }

  function papers() {
    book(93, 0.13);
    writing(0.28, -4);
    twinkle(-18, -87, 0.45);
  }
  function report() {
    stamp("flask", 0.14, 0.28, t => pos(0, 81, 0, 0.52 * t));
    stamp("sheet", 0.21, 0.34, t => pos(0, -29 + 60 * (1 - t), 0, t));
    trace("M-24-16h6l6-24l8 24h4l4-30l6 30h14", 0.33, 0.49, sage, 2.4);
    twinkle(4, -47, 0.4, 0.7);
  }
  function training() {
    for (let i = 0; i < 4; i++) {
      const row = use(art, "volume", "estampes");
      attr(row, "color", colors[i]);
      arrive(row, 0.14 + i * 0.047, 0.26 + i * 0.047, t =>
        pos(i % 2 ? -4 : 4, 89 - i * 19 - 110 * (1 - t), 9 * (1 - t), t)
      );
    }
    twinkle(-26, -48, 0.44, 0.7);
    twinkle(28, -69, 0.49, 0.48);
  }
  function microscope() {
    stamp("microscope", 0.15, 0.33, t => pos(0, 43, 20 * (1 - t), t));
    for (let i = 0; i < 5; i++)
      dot(
        ((i % 3) - 1) * 11,
        -79 + (i % 2) * 18,
        4 + i * 0.45,
        colors[i],
        0.24 + i * 0.034,
        0.33 + i * 0.04,
        0,
        66
      );
    stamp("lens", 0.32, 0.51, t => pos(-3 - 10 * (1 - t), -70 + (1 - t) * 72, -38 * (1 - t), 1.15 * t));
  }
  function support() {
    for (const side of [-1, 1]) {
      stamp("palm", 0.13, 0.3, t => pos(0, 62, side * 27 * (1 - t), side * t, t));
    }
    const heart = add(art, "g");
    use(heart, "heart", "estampes");
    use(heart, "facet", "estampes");
    animate(0.21, 0.6, t =>
      paint(
        heart,
        step(t, 0, 0.26),
        pos(0, 32 - 81 * t, 0, step(t, 0, 0.35) * (0.87 + 0.11 * Math.cos(4 * Math.PI * t)))
      )
    );
    for (const side of [-1, 1]) trace(`M${side * 12} 12q${side * 34} -6 ${side * 25} -56`, 0.29, 0.43, gold);
    twinkle(0, -96, 0.43, 1.3);
  }
  function lecture() {
    stamp("microphone", 0.15, 0.34, t => pos(0, 29, 0, t));
    for (let i = 0; i < 15; i++) {
      const h = 3 + Math.abs(Math.sin(i * 0.72)) * 24;
      trace(`M${i * 5 - 35} ${-69 + h}v${-h * 2}`, 0.24 + i * 0.013, 0.32 + i * 0.013, i % 2 ? ink : sage, 2.4);
    }
  }
  function letter() {
    const envelope = path("M-39 14L0-17L39 14V68H-39Z", ink, 2.3, "#d39372");
    arrive(envelope, 0.12, 0.26, t => pos(0, 0, 0, t));
    stamp("sheet", 0.17, 0.43, t => pos(0, -73 + 82 * t, 0, 0.8));
    const front = path("M-39 14L0 43L39 14V68H-39ZM-39 68L-6 39M39 68L6 39", ink, 1.75, "#ffe2b0");
    arrive(front, 0.12, 0.26, t => pos(0, 0, 0, t));
    const flap = path("M-39 0L0 31L39 0Z", ink, 2, "#f9cd94");
    arrive(flap, 0.37, 0.45, t => pos(0, 14, 0, 1, t));
    stamp("seal", 0.42, 0.51, t => pos(0, 41, 0, 0.72 * t));
  }
  function news() {
    const spread = use(art, "sheet", "estampes");
    arrive(spread, 0.13, 0.29, t => pos(-4, 22, 12 * t, t));
    stamp("sheet", 0.18, 0.34, t => pos(3, -7, 0, t));
    for (let i = 0; i < 4; i++) trace(`M7 ${-19 + i * 9}h20`, 0.31 + i * 0.023, 0.37 + i * 0.023, ink, 2.4);
    trace("M-20 8V-19H1V8ZM-19 4L-8-10L0-2", 0.33, 0.47, sage, 2.5);
    for (let i = 0; i < 3; i++) trace(`M${(i - 1) * 17} -65l${(i - 1) * 8} -18`, 0.38, 0.49, gold, 3.1);
  }
  function study() {
    stamp("sheet", 0.14, 0.28, t => pos(0, 50, 0, t));
    for (let i = 0; i < 3; i++) {
      const y = 42 + i * 16;
      trace(`M-23 ${y}l4 4 9-10`, 0.24 + i * 0.038, 0.32 + i * 0.038, sage, 3);
      trace(`M-4 ${y}h26`, 0.27 + i * 0.034, 0.34 + i * 0.034, ink);
    }
    stamp("heart", 0.27, 0.41, t => pos(0, -48, 0, t));
    trace("M-39-45H-18L-8-56L-1-29L9-65L16-45H38", 0.35, 0.49, "#ffcc6d", 3.3);
  }
  function grants() {
    writing(0.25, 23);
    stamp("seal", 0.39, 0.51, t => pos(13, 54, 30 * (1 - t), t));
    trace("M-33-64L-20-50L4-81", 0.36, 0.5, sage, 5);
  }
  function legal() {
    writing(0.25, 28);
    trace("M-24 47C12 3 3 17 -16 52Q-11 60 2 44Q0 57 13 48L23 43M-21 59L20 54", 0.4, 0.53, rose, 1.9);
  }
  function doors(locked) {
    stamp("arch", 0.12, 0.28, t => pos(0, 32, 0, t));
    for (const side of [-1, 1]) {
      const door = use(art, "door", "estampes");
      animate(0.18, 0.51, t =>
        paint(door, step(t, 0, 0.19), pos(-28 * side, 32, 0, side * (1 - step(t, 0.5, 1) * 0.86), 1))
      );
    }
    if (locked) {
      stamp("key", 0.18, 0.45, t => pos(0, -95 + 12 * t, 335 * t, t));
    } else {
      for (let i = 0; i < 3; i++)
        stamp("blade", 0.27 + i * 0.04, 0.4 + i * 0.04, t => pos(0, -26, 49 * (i - 1) * t, 0.97 * t));
    }
    twinkle(0, 46, 0.39, 1.55);
  }
  function locationMap(lost) {
    stamp("compass", 0.15, 0.28, t => pos(0, 42, 0, t));
    stamp("needle", 0.22, 0.47, t => pos(0, 42, (lost ? 880 : 385) * (1 - t) + (lost ? -25 : 12), t));
    if (lost) {
      trace("M-29-47V-78L0-97L29-78V-47H-29M-37-73L0-98L36-73", 0.27, 0.46, rose, 3.6);
      twinkle(0, -60, 0.42);
    } else {
      trace("M-4-10C-52-54 42-16 20-67S-42-63-7-91", 0.27, 0.46, sage);
      dot(-7, -91, 8, rose, 0.38, 0.48);
    }
  }
  function find() {
    constellation([
      [-24, 74],
      [24, 43],
      [-19, 0],
      [24, -34],
      [-11, -70],
    ]);
    stamp("lens", 0.16, 0.47, t => pos(12 * Math.sin(3 * t * Math.PI) - 11 * t, 75 - 145 * t, 0, 0.96));
    twinkle(-11, -70, 0.4, 1.4);
  }
  function tutorials() {
    for (let i = 0; i < 4; i++) {
      const row = use(art, "volume", "estampes");
      attr(row, "color", colors[i]);
      arrive(row, 0.13 + i * 0.04, 0.24 + i * 0.04, t =>
        pos(-31 + i * 18, 84 - i * 22, 0, t * (0.27 + 0.05 * i), t * 0.87)
      );
    }
    stamp("lamp", 0.27, 0.46, t => pos(0, -43, 0, t));
    trace("M-4-23L-8-55L0-48L8-55L4-23", 0.35, 0.46, rose, 1.8);
    twinkle(0, -103, 0.36);
    twinkle(-33, -130, 0.45, 0.46);
    twinkle(36, -185, 0.52, 0.39);
  }

  const stories = {
    index: iris,
    unite: uni,
    equipes: teams,
    membres: directory,
    profil: portrait,
    doctorat: portrait,
    gestion: portrait,
    "equipe-1": rhythms,
    "equipe-2": analysis,
    "equipe-3": barrier,
    "equipe-4": flow,
    "equipe-5": memory,
    publications: papers,
    "publications-equipe-2": report,
    theses: tree,
    formations: training,
    plateaux: microscope,
    soutenir: support,
    seminaires: lecture,
    contact: letter,
    actualites: news,
    "participer-a-une-etude": study,
    "appels-offres": grants,
    "mentions-legales": legal,
    accessibilite: legal,
    intranet: () => doors(true),
    rejoindre: () => doors(false),
    acces: () => locationMap(false),
    404: () => locationMap(true),
    recherche: find,
    tutoriels: tutorials,
  };
  if (!garden && !brain) {
    const y =
      {
        "equipe-1": -52,
        theses: -57,
        equipes: -12,
        soutenir: -42,
        contact: 12,
        acces: 42,
        404: 42,
        "participer-a-une-etude": -48,
        formations: 0,
        tutoriels: -54,
        seminaires: 0,
        plateaux: -67,
        rejoindre: 18,
        intranet: 18,
      }[scene] ?? -43;
    stamp("disc", 0.17, 0.45, t => pos(0, y, (t - 1) * 34, t));
  }
  (Object.hasOwn(stories, scene) ? stories[scene] : directory)();

  // Le même dessin passe de la marge au panorama de la Seine.
  const passenger = add(left, "g", { class: motif });
  const halo = use(passenger, "aura", "escale");
  const wings = motif === "papillon" || motif === "hirondelle";
  const sprite = {
    lanterne: "sky-lantern",
    toque: "cap-board",
    feuille: "autumn",
    astre: "nova",
    avion: "plane",
    papillon: "wing",
    hirondelle: "winglet",
  }[motif];
  const file = graduation || botanical ? "estampes" : garden ? "herbier" : "escale";
  const front = use(passenger, sprite, file);
  const flame = skyLantern && use(passenger, "flame", file);
  const tassel = graduation && use(passenger, "cap-tassel", file);
  const back = wings ? use(passenger, sprite, file) : null;
  if (back) use(passenger, garden ? "body" : "swallow", file);
  function carry(parent, alpha, x, y, angle, scale, beat) {
    if (passenger.parentNode !== parent) parent.appendChild(passenger);
    // Compenser le miroir de la rive droite pour garder le dessin dans le même sens.
    const flip = parent === right ? -1 : 1;
    paint(passenger, alpha, pos(x, y, flip * angle, flip * scale, scale));
    if (flame) paint(flame, 1, pos(0, 35, -angle + beat * 7, 1, 1 + 0.17 * beat));
    if (tassel) paint(tassel, 1, pos(31, -1, -angle * 0.76 + beat));
    if (back) {
      paint(front, 1, pos(0, 0, 0, beat, 1));
      paint(back, 1, pos(0, 0, 0, -beat, 1));
    } else if (botanical) {
      paint(front, 1, pos(0, 0, 0, 0.7 + 0.3 * beat, 1));
    }
  }

  // La traversée arme le lien. Seul un nouveau geste en bas de page peut l’ouvrir.
  function nextStop(link) {
    if (!link || window.top !== window) return () => {};
    const ring = link.querySelector(".passage-ring");
    let ready = false, leaving = false, touch = null;
    let lastWheel = -Infinity, distance = 0, fresh = false;

    function atBottom() {
      return scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    }

    // Avec une molette passive, scrollY peut déjà inclure le mouvement en cours.
    // Exiger que la page ait atteint le bas avant le début de ce geste.
    let bottomSince = Infinity;
    function rememberBottom() {
      if (!ready || !atBottom()) bottomSince = Infinity;
      else if (bottomSince === Infinity) bottomSince = performance.now();
    }
    window.addEventListener("scroll", rememberBottom, { passive: true });
    window.addEventListener("resize", rememberBottom);

    function hasDraft() {
      return [...document.querySelectorAll("#dossier, .etude-formulaire")].some(form =>
        [...form.elements].some(field => {
          if (field.tagName === "SELECT") return field.selectedIndex > 0;
          if (field.type === "checkbox" || field.type === "radio") return field.checked !== field.defaultChecked;
          if (field.matches("textarea, input:not([type=hidden])")) return !!field.value;
          return false;
        })
      );
    }

    function available(event) {
      if (!ready || leaving || event.defaultPrevented || !atBottom() || document.hidden ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          window.visualViewport?.scale > 1.01) return false;
      if (document.querySelector("dialog[open], .main-nav.open, .main-nav .has-sub.open") ||
          document.activeElement?.closest("input, textarea, select, [contenteditable]")) return false;
      const target = event.target instanceof Element ? event.target : document.body;
      if (target.closest("form, button, .site-header, .utility-bar, [contenteditable], [role=dialog]")) return false;
      // Un geste dans une liste, une carte ou un autre panneau défilant lui appartient.
      for (let el = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return false;
      }
      return !hasDraft();
    }

    function advance() {
      leaving = true;
      location.assign(link.href);
    }

    window.addEventListener("wheel", event => {
      // Ne pas confondre l’inertie du pavé tactile avec une nouvelle impulsion.
      const start = event.timeStamp - lastWheel > 180;
      lastWheel = event.timeStamp;
      if (start) {
        fresh = event.timeStamp - bottomSince >= 100;
        distance = 0;
      }
      if (!fresh) return;
      if (event.deltaY <= Math.abs(event.deltaX) || !available(event)) {
        fresh = false;
        return;
      }
      distance += event.deltaY * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? innerHeight : 1);
      if (distance >= 64) advance();
    }, { passive: true });

    window.addEventListener("touchstart", event => {
      touch = event.touches.length === 1 && available(event) ? event.touches[0] : null;
    }, { passive: true });
    window.addEventListener("touchcancel", () => { touch = null; }, { passive: true });
    window.addEventListener("touchend", event => {
      const start = touch;
      touch = null;
      if (!start || event.touches.length || !available(event)) return;
      const end = event.changedTouches[0];
      const dy = start.clientY - end.clientY;
      if (dy >= 55 && dy > 1.5 * Math.abs(start.clientX - end.clientX)) advance();
    }, { passive: true });

    window.addEventListener("keydown", event => {
      if (!event.repeat && ["ArrowDown", "PageDown", " "].includes(event.key) &&
          event.target === document.body && available(event)) advance();
    });

    window.addEventListener("pageshow", () => {
      leaving = false;
      touch = null;
      fresh = false;
      lastWheel = -Infinity;
      rememberBottom();
    });
    function updateHint() {
      link.classList.toggle("is-ready", ready && !hasDraft());
    }
    document.addEventListener("input", updateHint);
    document.addEventListener("reset", () => requestAnimationFrame(updateHint));
    let last = 0;
    return progress => {
      if (last === progress) return;
      last = progress;
      ring.style.strokeDashoffset = 1 - progress;
      if (ready === (progress === 1)) return;
      ready = progress === 1;
      rememberBottom();
      fresh = false;
      touch = null;
      updateHint();
    };
  }
  const crossing = nextStop(footer.querySelector(".passage-link"));

  // Même échelle que le panorama (1600 × 260), recentré sur la Seine sur mobile.
  const port = svg(footer, "escale");
  const quay = use(port, "quay", "escale");
  const lamplight = use(port, "lit", "escale");
  const ship = add(port, "g", { class: "vedette" });
  add(ship, "image", { href: images + "vedette.svg", x: -115, y: -2, width: 184, height: 60 });
  const glint = use(ship, "spark");
  const approach = add(port, "path", {
    stroke: "#ffe1a0",
    "stroke-width": 1.55,
    "stroke-linecap": "round",
    "stroke-dasharray": ".1 8",
    fill: "none",
  });
  const duration = 4750;
  let arrival = null;
  let previousOffset = 0,
    previousHeight = 0;
  let pending = false;
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  function drawPort(time, visible, width, scale, rect, progress, frozen) {
    const lamp = Math.min(454, width / 2 - 184);
    const startX = width / 2 - 44,
      startY = 54;
    const endX = Math.min(118, lamp - 130);
    const startMast = -Math.min(325, width * 0.28);
    // Un changement de largeur peut déplacer le quai de plusieurs écrans.
    // Ne recommencer la traversée que si le lecteur est remonté dans la page.
    const height = document.documentElement.scrollHeight;
    const returning = scrollY < previousOffset && height === previousHeight;
    if (frozen || (visible <= 0.07 && (scrollY <= 0 || returning))) arrival = null;
    previousOffset = scrollY;
    previousHeight = height;
    if (!frozen && arrival === null && visible >= 0.93 && progress >= 0.995) arrival = time;
    const elapsed = arrival === null ? 0 : clamp((time - arrival) / duration);
    const t = frozen ? 1 : Math.min(elapsed, step(visible, 0.31, 0.93));
    crossing(t);
    if (arrival !== null && elapsed < 1 && visible > 0.31 && !document.hidden) schedule();

    // Pendant que le panorama entre dans le cadre, raccorder les deux espaces SVG.
    const join = step(visible, 0.02, 0.81) * step(progress, 0.91, 1);
    // Le SVG est fixe et retourné. Son point (44, 380) se situe donc
    // à 60 unités du bord droit et à 180 unités du bas, avant translation.
    const style = join ? getComputedStyle(right) : null;
    const size = join ? parseFloat(style.width) / 120 : 0;
    if (join) {
      const x = document.documentElement.clientWidth - parseFloat(style.right) - 60 * size;
      const y = innerHeight - parseFloat(style.bottom) - 180 * size;
      const dx = rect.right - 44 * scale - x;
      const dy = rect.top + startY * scale - y;
      right.style.transform = `translate(${dx * join}px,${dy * join}px) scaleX(-1)`;
      right.style.opacity = 0.8 + 0.2 * join;
    } else if (right.style.transform) {
      right.style.transform = right.style.opacity = "";
    }
    attr(port, "viewBox", `${-width / 2} 0 ${width} 260`);
    attr(quay, "transform", pos(lamp, 119));
    paint(lamplight, 0.14 + 0.86 * step(t, 0.13, 0.23), pos(lamp, 119));
    const mastX = startMast + (endX - startMast) * (1 - (1 - t) ** 1.55);
    const mastY = 193 + Math.sin(4 * Math.PI * t) * 1.6;
    attr(ship, "transform", pos(mastX, mastY));
    paint(glint, step(t, 0.63, 0.74) * (1 - 0.65 * step(t, 0.78, 1)), pos(0, -2, 0, 1.65));
    const lightX = lamp,
      lightY = 89;
    const perch = paper ? -17 : botanical ? -2 : scientific ? -3 : -13;
    const cross = step(t, 0.21, 0.73);
    const lift = Math.sin(cross * Math.PI);
    const first = step(t, 0, 0.2);
    const drift = botanical ? Math.sin(4 * Math.PI * cross) * lift : 0;
    const x = startX + (lightX - startX) * first + (mastX - lightX) * cross + 30 * drift;
    const y =
      startY +
      (lightY - startY) * first -
      24 * Math.sin(first * Math.PI) +
      (mastY + perch - lightY) * cross -
      lift * (botanical ? 32 : scientific ? 79 : paper ? 52 : 90 + 22 * Math.cos(cross * 3 * Math.PI)) -
      18 * drift;
    attr(approach, "d", `M${startX} ${startY} Q${(startX + lightX) / 2} 20 ${lightX} ${lightY}`);
    attr(approach, "opacity", 0.62 * step(t, 0.08, 0.23) * (1 - step(t, 0.25, 0.48)));
    if ((graduation || skyLantern || brain) && frozen) {
      // La scène statique reste dans la marge.
      paint(halo, 0);
      return false;
    }
    if (skyLantern) {
      if (t <= 0) return false;
      // Frôler le réverbère, illuminer le mât puis prendre de la hauteur au-dessus de la Seine.
      const rise = step(t, 0.67, 1);
      const tilt =
        -10 * Math.sin(2 * Math.PI * first) - 13 * Math.sin(cross * Math.PI) + 8 * Math.sin(rise * Math.PI);
      const sizeAtQuay = (0.76 * size) / scale;
      const k = sizeAtQuay + (0.56 - sizeAtQuay) * step(t, 0, 0.16) - 0.12 * cross - 0.21 * rise;
      paint(halo, 0.95, pos(0, 12, 0, 1.56 + 0.54 * first));
      carry(
        port,
        1,
        x - 100 * rise,
        startY + (lightY - startY) * first - 16 * Math.sin(first * Math.PI) + 56 * cross - 125 * rise,
        tilt,
        k,
        Math.sin(t * Math.PI * 23)
      );
      return true;
    }
    paint(halo, 0.8 * step(t, 0.05, 0.22));
    if (t <= 0) return false;

    const settled = step(t, 0.72, 0.92);
    if (graduation) {
      const tilt = 16 * Math.sin(first * Math.PI) - 25 * Math.sin(2 * Math.PI * cross) - 5 * cross;
      const swing = 23 * Math.sin(t * Math.PI * 8) * (1 - settled);
      const sizeAtQuay = (0.66 * size) / scale;
      const k = sizeAtQuay + (0.55 - sizeAtQuay) * step(t, 0, 0.15);
      if (t >= 0.73) carry(ship, 1, 0, perch, tilt, k, swing);
      else carry(port, 1, x, y, tilt, k, swing);
      return true;
    }
    const beat = (0.81 + 0.41 * Math.sin(16 * Math.PI * t)) * (1 - settled) + 0.74 * settled;
    const angle = botanical
      ? -44 + 78 * cross + Math.sin(t * 19) * (1 - settled) * 42
      : scientific
        ? 90 * cross
        : paper
          ? -116 + 87 * cross
          : -130 + 122 * cross + lift * 28;
    const initial = Math.min(1.12, size / scale);
    const finalSize = clamp(1.1 / scale) * 0.47 + 0.44;
    // L’astre devient la lumière du mât, la feuille se pose contre le mât.
    const k =
      (initial + (finalSize - initial) * step(t, 0, 0.15)) * (scientific ? 1 - 0.58 * step(t, 0.52, 0.78) : 1);
    // Après le contact, les coordonnées deviennent locales au bateau, même au redimensionnement.
    if (t >= 0.73) carry(ship, 1, 0, perch, angle, k, beat);
    else carry(port, 1, x, y, angle, k, beat);
    return true;
  }

  const distances = new Map([flight, river].map(el => [el, el.getTotalLength()]));
  const point = (el, t) => el.getPointAtLength(t * distances.get(el));
  // Le lien direct ouvre le cursus au moment où la toque repose sur les livres.
  // Le lancer suit la hauteur de la rubrique, y compris si un volet est déplié.
  function readingProgress(end) {
    if (!pharmacy) return clamp(scrollY / end);
    const section = pharmacy.getBoundingClientRect();
    const start = scrollY + section.top - parseFloat(getComputedStyle(pharmacy).scrollMarginTop);
    const exit = start + section.height;
    if (start <= 0 || exit >= end) return clamp(scrollY / end);
    if (scrollY <= start) return 0.52 * clamp(scrollY / start);
    if (scrollY <= exit) return 0.52 + (0.17 * (scrollY - start)) / section.height;
    return 0.69 + 0.31 * clamp((scrollY - exit) / (end - exit));
  }

  // La toque part des livres, la lanterne naît dans l’éclat de l’ampoule.
  function launch(p) {
    const rising = p < 0.69;
    const curve = rising ? flight : river;
    const u = rising ? step(p, 0.52, 0.69) : 1 - (1 - clamp((p - 0.69) / 0.28)) ** 1.65;
    const here = point(curve, u);
    const fade = step(Math.abs(p - 0.69), 0, 0.033);
    if (skyLantern) {
      const appear = step(p, 0.39, 0.49);
      const tilt = (rising ? -9 : 9) * Math.sin(2 * Math.PI * u);
      const size = rising ? appear * (1 - 0.24 * u) : 0.76;
      paint(halo, 0.85 * appear, pos(0, 12, 0, 1.56));
      carry(
        curve.parentNode,
        appear * fade,
        here.x,
        here.y + 62 * (1 - appear),
        tilt,
        size * (0.42 + 0.58 * fade),
        Math.sin(72 * p)
      );
      return;
    }
    const appear = step(p, 0.34, 0.47);
    const tilt = rising ? -12 * (1 - appear) + 32 * Math.sin(2 * Math.PI * u) : -22 * Math.sin(4 * Math.PI * u);
    const swing = 24 * Math.sin(5 * Math.PI * u);
    const size = rising ? appear * (1 - 0.34 * step(u, 0, 0.62)) : 0.66;
    carry(
      curve.parentNode,
      appear * fade,
      here.x,
      here.y - 64 * (1 - appear),
      tilt,
      size * (0.42 + 0.58 * fade),
      swing
    );
  }

  // Deux fois moins de défilement pour passer de l’étoile à l’illustration.
  // Rejoindre graduellement le rythme initial avant le départ vers la Seine.
  function earlyScene(p) {
    return p < 0.145 ? p * 2 : p + 0.145 * (1 - step(p, 0.145, 0.5));
  }

  let progress, lastTime;
  function followScroll(target, time, still) {
    // Un lien profond doit déjà présenter le dessin de sa rubrique à l’ouverture.
    const anchored = pharmacy && location.hash === "#pharmacie" && Math.abs(target - 0.52) < 0.001;
    if (still || anchored || progress === undefined || Math.abs(target - progress) > 0.52) return target;
    const dt = Math.min(28, Math.max(1, time - lastTime));
    const delta = target - progress;
    if (Math.abs(delta) < 0.00015) return target;
    schedule();
    // Lissage indépendant de la fréquence de l’écran, même avec une molette crantée.
    const speed = 0.00045 + 0.00175 * step(progress, 0.06, 0.23);
    return progress + Math.sign(delta) * Math.min(dt * speed, Math.abs(delta) * (1 - Math.exp(-dt / 45)));
  }

  let lastProgress, lastStill;
  function draw(time) {
    pending = false;
    const rect = port.getBoundingClientRect();
    if (!rect.height) { crossing(1); return; }
    const max = document.documentElement.scrollHeight - innerHeight;
    const end = Math.max(max * 0.65, max - rect.height);
    const stopped = max < 60;
    const still = reduced.matches || paused || stopped;
    if (still !== lastStill) sky.classList.toggle("ciel-fixe", still);
    const target = still ? 0.5 : readingProgress(end);
    progress = followScroll(target, time, still || still !== lastStill);
    lastTime = time;
    const p = earlyScene(progress);
    const visible = clamp((innerHeight - rect.top) / rect.height);
    const scale = rect.height / 260;
    const onBoard = drawPort(time, visible, rect.width / scale, scale, rect, p, still);

    if (p !== lastProgress || p < 0.29 || still !== lastStill) {
      lastStill = still;
      lastProgress = p;
      departure(p, end);
      paint(art, 1 - step(p, 0.67, 0.85));
      steps.forEach(render => render(p, still));
      paint(flight, 0.42 * step(p, 0.52, 0.69) * (1 - step(p, 0.68, 0.77)));
      paint(river, 0.42 * step(p, 0.68, 0.76) * (1 - step(p, 0.89, 0.98)));
    }
    if (!onBoard && (graduation || skyLantern)) launch(p);
    else if (!onBoard) {
      const curve = p < 0.69 ? flight : river;
      const u = p < 0.69 ? step(p, 0.52, 0.69) : step(p, 0.69, 0.97);
      const here = point(curve, u),
        ahead = point(curve, Math.min(1, u + 0.015)),
        before = point(curve, Math.max(0, u - 0.015));
      const tangent = (Math.atan2(ahead.y - before.y, ahead.x - before.x) * 180) / Math.PI + 90;
      const angle = curve === river ? -tangent : tangent;
      const beat = Math.sin(u * Math.PI * 7);
      const turn = curve === river ? step(u, 0.94, 1) : 0;
      const heading = botanical
        ? (curve === river ? -1 : 1) * (4 + 39 * u + 61 * Math.sin(u * Math.PI * 4))
        : scientific
          ? 180 * u
          : angle + ((paper ? -116 : -130) - angle) * turn;
      const leaf = scene === "theses";
      const grow = brain ? step(p, 0.22, 0.265) : step(p, 0.405, 0.49);
      const fade = step(Math.abs(p - 0.69), 0, 0.033);
      const size = brain
        ? 0.45 + 0.14 * step(p, 0.4, 0.49) + 0.41 * step(p, 0.52, 0.585)
        : leaf ? grow * (0.69 + 0.31 * step(p, 0.52, 0.57)) : 1;
      carry(
        curve.parentNode,
        fade * (leaf || brain ? grow : step(p, 0.5, 0.55)),
        here.x,
        here.y,
        heading + beat * 10,
        size * (0.42 + 0.58 * fade),
        0.78 + 0.38 * beat
      );
    }
    if (!footer.classList.contains("en-scene")) footer.classList.add("en-scene");
  }

  let paused = motion?.dataset.start === "off";
  function follow() {
    if (motion) {
      motion.hidden = reduced.matches;
      motion.dataset.paused = String(paused);
      motion.title = paused ? motion.dataset.play : motion.dataset.stop;
      motion.setAttribute("aria-label", motion.title);
      document.documentElement.classList.toggle("sky-paused", paused);
      const image = banner.querySelector(".hero-figure img");
      if (image && image.src.endsWith("-still.svg") !== paused) {
        image.src = image.src.replace(/(?:-still)?\.svg$/, paused ? "-still.svg" : ".svg");
      }
    }
    window.removeEventListener("scroll", schedule);
    if (!reduced.matches && !paused) window.addEventListener("scroll", schedule, { passive: true });
    schedule();
  }
  motion?.addEventListener("click", () => { paused = !paused; follow(); });
  reduced.addEventListener("change", follow);
  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("resize", schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
  follow();
})();
