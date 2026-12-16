// Les marges racontent la page. Le dernier plan, sur la Seine, est commun.
(function () {
  "use strict";
  const footer = document.querySelector(".site-footer");
  if (!footer || !document.currentScript) return;
  const images = new URL("../img/brand/", document.currentScript.src);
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
    support: "soutenir",
    training: "formations",
    facilities: "plateaux",
    tutorials: "tutoriels",
  };
  const scene = profile || (Object.hasOwn(versions, page) ? versions[page] : page);
  const paper = [
    "publications",
    "publications-equipe-2",
    "actualites",
    "contact",
    "appels-offres",
    "mentions-legales",
    "tutoriels",
    "formations",
    "seminaires",
    "acces",
    "404",
  ].includes(scene);

  const gold = "#ca8b40",
    rose = "#ad4562",
    sage = "#49897f",
    ink = "#805276";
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
  const use = (parent, id, file = "herbier") => add(parent, "use", { href: images + file + ".svg#" + id });
  function margin(name) {
    const el = svg(document.body, name);
    attr(el, "viewBox", "0 0 120 560");
    attr(el, "data-scene", scene);
    return el;
  }
  const left = margin("herbier");
  const right = margin("herbier herbier-rive");
  const dust = use(left, "dust");
  const star = use(left, "spark");
  const garden = scene === "index";
  const fall = add(left, "path", {
    d: garden ? "M43 32C-42 156 120 179 36 311S90 448 38 511" : "M43 32C-32 142 122 163 38 268S100 357 44 435",
  });
  const art = add(left, "g", {
    transform: "translate(44 330)",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
  const flight = add(left, "path", {
    d: paper ? "M44 255L77 173L27 186L-30 58" : "M43 246C105 196 0 154 31 97S72 146-24 103",
  });
  const river = add(right, "path", {
    d: paper ? "M-32 54L68 168L27 158L40 380" : "M-24 63C75 104 81 140 41 167S3 85 52 172S-10 333 40 380",
  });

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
      trace(`M-21 ${y - 12 + i * 10}h${i === 3 ? 26 : 42}`, start, start + 0.036, ink, 2.5);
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
      dot(x, y, 5 + (i % 3), tint || colors[i % 5], from, from + 0.07, -x, 18);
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
      paint(halo, bloom * 0.76, pos(x, y, step(p, 0.39, 0.75) * 38 - 20));
      paint(upper, grow, pos(x, y, 0, 0.15 + 0.7 * bloom, grow));
      paint(lower, bloom, pos(x, y, 0, bloom * 0.83, bloom));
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
      trace(`M${x} 60Q${x * 1.6} 0 0 -73`, start, start + 0.135, c, 2.2);
      dot(x, 60, 4, c, start, start + 0.045);
    });
    twinkle(0, -73, 0.435, 1.7);
  }
  function teams() {
    colors.forEach((c, i) => {
      const ring = add(art, "ellipse", {
        rx: 16,
        ry: 45,
        cy: -36,
        fill: c,
        "fill-opacity": 0.11,
        stroke: c,
        "stroke-width": 2.5,
      });
      arrive(ring, 0.17 + i * 0.041, 0.35 + i * 0.041, t => pos(0, 0, i * 72 * t, 0.5 * t));
    });
    twinkle(0, 0, 0.43, 1.7);
  }
  function directory() {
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
    book(101, 0.16);
    trace("M0 81Q6 32-6-4T5-83M3 55Q-29 34-28 18M-2 23Q29 15 22-18M-6-12Q-28-25-24-45", 0.23, 0.43, sage, 3.8);
    [
      [-27, 19, -34],
      [2, 50, 45],
      [22, -15, 29],
      [-25, -42, -26],
      [4, -72, 9],
      [0, -33, 58],
    ].forEach(([x, y, a], i) => {
      stamp("leaf", 0.29 + i * 0.025, 0.37 + i * 0.025, t => pos(x, y, a * t, t * 0.64));
    });
    twinkle(5, -93, 0.46);
  }

  // Cinq sujets de recherche : rythmes, analyse, barrière, circulation et audition.
  function rhythms() {
    for (let i = 0; i < 3; i++) {
      const y = 54 - i * 48;
      trace(
        `M-39 ${y}h12q7 0 12 -12l10 34l9 -53l9 36l8 -5h18`,
        0.17 + i * 0.073,
        0.29 + i * 0.073,
        colors[i],
        2.65
      );
    }
    const moon = path("M0-15A16 16 0 1 0 15 5Q-4 9 0-15", ink, 1, ink);
    arrive(moon, 0.22, 0.45, t => pos(-18 + 36 * t, -88, -30 * t, t));
    twinkle(-21, -98, 0.39, 1.3);
  }
  function analysis() {
    stamp("flask", 0.15, 0.28, t => pos(0, 48, 0, t));
    const liquid = path("M-29 0H29L13-32Q0-25-13-32Z", sage, 2, "#76bcb0");
    arrive(liquid, 0.32, 0.49, t => pos(0, 92, 0, 1, t));
    const drop = path("M0-14Q-19 10 0 11Q19 10 0-14", gold, 1.5, "#f8c56d");
    animate(0.19, 0.36, t => paint(drop, step(t, 0, 0.17) * (1 - step(t, 0.88, 1)), pos(0, -101 + 177 * t)));
    for (let i = 0; i < 5; i++)
      dot((i % 2 ? 1 : -1) * i * 5, 25 - i * 26, 4 + i * 0.7, sage, 0.33 + i * 0.02, 0.42 + i * 0.025, 0, 47);
  }
  function barrier() {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const cell = add(art, "rect", {
          x: -5,
          y: -13,
          width: 10,
          height: 27,
          rx: 5,
          stroke: sage,
          "stroke-width": 1.7,
          fill: "#93c8bb",
        });
        arrive(cell, 0.14 + i * 0.023, 0.24 + i * 0.023, t =>
          pos(side * (13 + 25 * (1 - t)), 72 - i * 30, 0, t)
        );
      }
    }
    trace("M-33 86Q-4 48-31 13T0-3Q37-25 34-87", 0.29, 0.49, gold, 2.4);
    for (let i = 0; i < 4; i++) dot(-30, 60 - i * 37, 5, rose, 0.21 + i * 0.026, 0.37 + i * 0.02, -8, 24);
    twinkle(34, -87, 0.43, 1.1);
  }
  function flow() {
    const vessel = "M2 91C-41 19 44 1 2-93";
    trace(vessel, 0.14, 0.33, "#c67078", 24);
    trace(vessel, 0.14, 0.33, "#ffe4cd", 15);
    trace("M5 10Q-28 0-28-46", 0.26, 0.39, "#cc7778", 9);
    const route = path(vessel, "none");
    const distance = route.getTotalLength();
    for (let i = 0; i < 4; i++) {
      const cell = add(art, "ellipse", { rx: 5, ry: 8, stroke: rose, "stroke-width": 2.7, fill: "#e99583" });
      arrive(cell, 0.24 + i * 0.055, 0.47 + i * 0.055, t => {
        const pt = route.getPointAtLength(distance * t);
        return pos(pt.x, pt.y, 240 * t);
      });
    }
  }
  function sound() {
    trace("M-36 93l4-16l7 25l9-45l10 29l8-40l10 52l9-27l9 19l10-9", 0.15, 0.29, sage, 2.4);
    trace("M5 57Q42 35 38-1C33-46-31-45-34-4S21 35 21-1S-23-20-15 2Q-8 15 4 3", 0.24, 0.47, colors[4], 6);
    for (let i = 0; i < 3; i++)
      trace(`M-30 ${-44 - i * 21}q30-26 60 0`, 0.36 + i * 0.04, 0.44 + i * 0.04, gold, 2.5);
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
      const row = add(art, "g");
      add(row, "rect", { x: -36, y: -9, width: 72, height: 17, rx: 4, fill: colors[i], stroke: ink });
      add(row, "path", { d: "M-26-8V7M-21-8V7M-13 0H19M28-8V7", stroke: "#ffd091", "stroke-width": 2 });
      arrive(row, 0.14 + i * 0.047, 0.26 + i * 0.047, t =>
        pos(i % 2 ? -4 : 4, 89 - i * 19 - 110 * (1 - t), 9 * (1 - t), t)
      );
    }
    stamp("cap", 0.32, 0.5, t => pos(0, 6 - 94 * Math.sin(Math.PI * t), 25 * (t - 1), t));
    twinkle(2, -77, 0.44);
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
    stamp("lens", 0.32, 0.51, t => pos(2 - 14 * (1 - t), -70 + (1 - t) * 72, -38 * (1 - t), 1.2 * t));
  }
  function support() {
    for (const side of [-1, 1]) {
      stamp("palm", 0.13, 0.3, t => pos(0, 62, side * 27 * (1 - t), side * t, t));
    }
    const heart = use(art, "heart", "estampes");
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
    const bubble = (y, side, color, start) => {
      const outline = path(
        "M-33-22H22Q37-22 37-6V6Q37 19 24 19H6L-12 34V19H-25Q-38 19-38 5V-10Q-38-22-33-22Z",
        color,
        2.6
      );
      arrive(outline, start, start + 0.11, t => pos(0, y, 0, t * side, t));
      for (let i = 0; i < 3; i++)
        dot((i - 1) * 14 * side, y - 2, 4, color, start + 0.08 + i * 0.026, start + 0.14 + i * 0.026);
    };
    bubble(44, 1, rose, 0.15);
    bubble(-26, -1, sage, 0.27);
    for (let i = 0; i < 7; i++) {
      const h = 5 + 14 * Math.sin((i * Math.PI) / 6);
      trace(`M${i * 10 - 30} ${-84 + h}v${-h * 2}`, 0.35 + i * 0.02, 0.41 + i * 0.02, gold, 3.8);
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
      const key = path("M0-12a12 12 0 1 1-0.1 0M0 12V53H12V46H7V40H0", gold, 5);
      arrive(key, 0.18, 0.45, t => pos(0, -88 + 55 * t, t * 360, t));
    } else {
      for (let i = 0; i < 3; i++)
        stamp("leaf", 0.27 + i * 0.04, 0.4 + i * 0.04, t => pos(0, -31, 65 * (i - 1) * t, 0.69 * t));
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
    stamp("lens", 0.16, 0.47, t => pos(17 * Math.sin(3 * t * Math.PI) - 11 * t, 75 - 145 * t, 0, 1.03));
    twinkle(-11, -70, 0.4, 1.4);
  }
  function tutorials() {
    trace("M-42 85h18V60h20V35h20V10h21V-14", 0.13, 0.34, sage, 3.5);
    const bulb = path("M-10 18Q-10 10-20-3A25 25 0 1 1 20-3Q10 10 10 18ZM-9 24H9M-6 30H6", gold, 3, "#ffe5a0");
    arrive(bulb, 0.27, 0.46, t => pos(0, -60, 0, t));
    trace("M-4-44L-8-65L0-58L8-65L4-44", 0.35, 0.46, rose, 2.2);
    twinkle(0, -103, 0.42);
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
    "equipe-5": sound,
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
    intranet: () => doors(true),
    rejoindre: () => doors(false),
    acces: () => locationMap(false),
    404: () => locationMap(true),
    recherche: find,
    tutoriels: tutorials,
  };
  (Object.hasOwn(stories, scene) ? stories[scene] : directory)();

  // Le même passager passe de la marge à la lanterne puis au mât de la vedette.
  const passenger = add(left, "g", { class: paper ? "avion" : "papillon" });
  const halo = use(passenger, "aura", "escale");
  const front = paper ? use(passenger, "plane", "escale") : use(passenger, "wing");
  const back = paper ? null : use(passenger, "wing");
  if (back) use(passenger, "body");
  function carry(parent, alpha, x, y, angle, scale, beat) {
    if (passenger.parentNode !== parent) parent.appendChild(passenger);
    paint(passenger, alpha, pos(x, y, angle, scale));
    if (back) {
      paint(front, 1, pos(0, 0, 0, beat, 1));
      paint(back, 1, pos(0, 0, 0, -beat, 1));
    }
  }

  // Même échelle que le panorama (1600 × 260), recentré sur la Seine sur mobile.
  const port = svg(footer, "escale");
  const quay = use(port, "quay", "escale");
  const lantern = use(port, "lit", "escale");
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
  function drawPort(time, visible, width, scale, rect, progress, stopped) {
    const lamp = Math.min(454, width / 2 - 184);
    const startX = width / 2 - 44,
      startY = 44;
    const endX = Math.min(118, lamp - 130);
    const startMast = -Math.min(325, width * 0.28);
    const frozen = reduced.matches || stopped;
    // Un changement de largeur peut déplacer le quai de plusieurs écrans.
    // Ne recommencer la traversée que si le lecteur est remonté dans la page.
    const height = document.documentElement.scrollHeight;
    const returning = scrollY < previousOffset && height === previousHeight;
    if (frozen || (visible <= 0.07 && (scrollY <= 0 || returning))) arrival = null;
    previousOffset = scrollY;
    previousHeight = height;
    if (!frozen && arrival === null && visible >= 0.93) arrival = time;
    const elapsed = arrival === null ? 0 : clamp((time - arrival) / duration);
    const t = frozen ? 1 : Math.min(elapsed, step(visible, 0.31, 0.93));
    if (arrival !== null && elapsed < 1 && visible > 0.31 && !document.hidden) schedule();

    // Pendant que le panorama entre dans le cadre, raccorder les deux espaces SVG.
    const join = step(visible, 0.02, 0.81) * step(progress, 0.91, 1);
    // Le SVG est fixe et retourné. Son point (40, 380) se situe donc
    // à 40 unités du bord droit et à 180 unités du bas, avant translation.
    const style = getComputedStyle(right);
    const size = parseFloat(style.width) / 120;
    if (join) {
      const x = document.documentElement.clientWidth - parseFloat(style.right) - 40 * size;
      const y = innerHeight - parseFloat(style.bottom) - 180 * size;
      const dx = rect.right - 44 * scale - x;
      const dy = rect.top + startY * scale - y;
      right.style.transform = `translate(${dx * join}px,${dy * join}px) scaleX(-1)`;
      right.style.opacity = 0.55 + 0.45 * join;
      right.style.maskImage = join > 0.9 ? "none" : "";
    } else if (right.style.transform) {
      right.style.transform = right.style.opacity = right.style.maskImage = "";
    }
    attr(port, "viewBox", `${-width / 2} 0 ${width} 260`);
    attr(quay, "transform", pos(lamp, 119));
    paint(lantern, 0.14 + 0.86 * step(t, 0.13, 0.23), pos(lamp, 119));
    const mastX = startMast + (endX - startMast) * (1 - (1 - t) ** 1.55);
    const mastY = 193 + Math.sin(4 * Math.PI * t) * 1.6;
    attr(ship, "transform", pos(mastX, mastY));
    paint(glint, step(t, 0.63, 0.74) * (1 - 0.65 * step(t, 0.78, 1)), pos(0, -2, 0, 1.65));
    const lightX = lamp,
      lightY = 89;
    const perch = paper ? -17 : -13;
    const cross = step(t, 0.21, 0.73);
    const lift = Math.sin(cross * Math.PI);
    const first = step(t, 0, 0.2);
    const x = startX + (lightX - startX) * first + (mastX - lightX) * cross;
    const y =
      startY +
      (lightY - startY) * first -
      24 * Math.sin(first * Math.PI) +
      (mastY + perch - lightY) * cross -
      lift * (90 + 22 * Math.cos(cross * 3 * Math.PI));
    attr(approach, "d", `M${startX} ${startY} Q${(startX + lightX) / 2} 20 ${lightX} ${lightY}`);
    attr(approach, "opacity", 0.62 * step(t, 0.08, 0.23) * (1 - step(t, 0.25, 0.48)));
    paint(halo, 0.8 * step(t, 0.05, 0.22));
    if (t <= 0) return false;

    const settled = step(t, 0.72, 0.92);
    const beat = (0.81 + 0.41 * Math.sin(16 * Math.PI * t)) * (1 - settled) + 0.74 * settled;
    const angle = paper ? -116 + 87 * cross : -130 + 122 * cross + lift * 28;
    const initial = Math.min(1.35, size / scale);
    const finalSize = clamp(1.1 / scale) * 0.47 + 0.44;
    const k = initial + (finalSize - initial) * step(t, 0, 0.15);
    // Après le contact, les coordonnées deviennent locales au bateau, même au redimensionnement.
    if (t >= 0.73) carry(ship, 1, 0, perch, angle, k, beat);
    else carry(port, 1, x, y, angle, k, beat);
    return true;
  }

  const distances = new Map([fall, flight, river].map(el => [el, el.getTotalLength()]));
  const point = (el, t) => el.getPointAtLength(t * distances.get(el));
  let lastProgress;
  function draw(time) {
    pending = false;
    const rect = port.getBoundingClientRect();
    if (!rect.height) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    const end = Math.max(max * 0.65, max - rect.height);
    const stopped = max < 60;
    const p = reduced.matches || stopped ? 0.5 : clamp(scrollY / end);
    const visible = clamp((innerHeight - rect.top) / rect.height);
    const scale = rect.height / 260;
    const onBoard = drawPort(time, visible, rect.width / scale, scale, rect, p, stopped);

    if (p !== lastProgress || p < 0.23) {
      lastProgress = p;
      const drop = step(p, 0, 0.23);
      const seed = point(fall, drop);
      const lift = Math.max(0, innerHeight * 0.67 - left.clientHeight);
      left.style.transform = `translateY(${-lift * (1 - drop)}px)`;
      paint(dust, 0.65 * (1 - step(p, 0.15, 0.26)), pos(0, 52 * drop));
      paint(fall, 0.52 * (1 - step(p, 0.18, 0.29)));
      paint(star, 1 - step(p, 0.22, 0.29), pos(seed.x, seed.y, 360 * drop, 1.55));
      paint(art, 1 - step(p, 0.67, 0.85));
      steps.forEach(render => render(p));
      paint(flight, 0.42 * step(p, 0.52, 0.69) * (1 - step(p, 0.68, 0.77)));
      paint(river, 0.42 * step(p, 0.68, 0.76) * (1 - step(p, 0.89, 0.98)));
    }
    if (!onBoard) {
      const curve = p < 0.69 ? flight : river;
      const u = p < 0.69 ? step(p, 0.52, 0.69) : step(p, 0.69, 0.97);
      const wing = point(curve, u),
        ahead = point(curve, Math.min(1, u + 0.015)),
        before = point(curve, Math.max(0, u - 0.015));
      const angle = (Math.atan2(ahead.y - before.y, ahead.x - before.x) * 180) / Math.PI + 90;
      const beat = Math.sin(u * Math.PI * 7);
      const turn = curve === river ? step(u, 0.94, 1) : 0;
      const heading = angle + ((paper ? 116 : 130) - angle) * turn;
      carry(curve.parentNode, step(p, 0.5, 0.55), wing.x, wing.y, heading + beat * 12, 1, 0.78 + 0.38 * beat);
    }
    if (!footer.classList.contains("en-scene")) footer.classList.add("en-scene");
  }

  function follow() {
    window.removeEventListener("scroll", schedule);
    if (!reduced.matches) window.addEventListener("scroll", schedule, { passive: true });
    schedule();
  }
  reduced.addEventListener("change", follow);
  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("resize", schedule);
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
  follow();
})();
