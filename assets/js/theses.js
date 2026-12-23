/*
 * theses.js - theses.html: upcoming defences, key figures, the timeline of theses, and the explorer of theses
 * (same layout and classes as publications.html: search band, list, filter ribbon on the right).
 *
 * Data:
 *   assets/data/theses.json   written by scripts/build_site.py from theses.fr (scripts/fetch_theses.py) and the
 *                             directory: team, page of the doctoral student, supervisors who are members;
 *   assets/js/agenda-data.js  the events of the unit; a defence is titled "Soutenance de <Prénom Nom>".
 * Every text from the data is inserted with textContent, never as HTML. Without script, the registry list written
 * by build_site.py stays on the page.
 */
import { events } from "./agenda-data.js?v=1";

// ---------------------------------------------------------------------------
// PARAMETERS
// ---------------------------------------------------------------------------
const CONFIG = {
  perPageDefault: 20,
  perPageChoices: [10, 20, 50, 100],
  pagesAround: 1,
  searchDelay: 180,
  viewDuration: 12000,
  teams: [1, 2, 3, 4, 5],
  teamNames: {
    1: "Biomarqueurs de la réponse thérapeutique et de la rechute dans les troubles neuropsychiatriques",
    2: "Mécanismes de toxicité, troubles de l’usage et optimisation thérapeutique « MDOT »",
    3: "Barrières hémato-encéphaliques : physiopathologie et thérapie",
    4: "Innovation diagnostique et thérapeutique dans les maladies cérébrovasculaires et thrombotiques",
    5: "Approche translationnelle des maladies neurodégénératives « Transand »",
  },
  thesisYears: [1, 2, 3, 4],        // "4" stands for 4th year and beyond
  defenceHours: 3,                  // indicative length written in the calendar file (.ics)
  months: ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."],
  monthsLong: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  days: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
};

const root = document.getElementById("explorateur");
if (root && window.fetch) { start(); }

// ---------------------------------------------------------------------------
// SMALL HELPERS
// ---------------------------------------------------------------------------
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) { e.className = cls; }
  if (text !== undefined && text !== null) { e.textContent = text; }
  return e;
}
function svg(tag, attributes, parent) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (parent) parent.appendChild(node);
  return node;
}
function button(cls, text) { const b = el("button", cls, text); b.type = "button"; return b; }
/** Lower case, accents removed: "Déclèves" -> "decleves". */
function fold(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
function plural(n, one, many) { return n + " " + (n > 1 ? many : one); }
function ordinal(n) { return n === 1 ? "1re" : n + "e"; }
function frDate(iso) { return iso ? Number(iso.slice(8, 10)) + " " + CONFIG.monthsLong[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4) : ""; }
function monthYear(iso) { return iso ? CONFIG.months[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4) : ""; }
function reduced() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }

/** Years since the first registration, counted from 1 ("1re année"), capped at the last choice (4 = 4e et +). */
function thesisYear(t, now) {
  if (!t.inscription) { return 0; }
  const d = new Date(t.inscription + "T12:00:00");
  let months = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth();
  if (now.getDate() < d.getDate()) { months--; }
  return Math.max(1, Math.min(4, Math.floor(months / 12) + 1));
}

/** Elapsed share of a 3-year thesis (can exceed 1). */
function thesisShare(t, now) {
  if (!t.inscription) { return 0; }
  return (now - new Date(t.inscription + "T12:00:00")) / (3 * 365.25 * 864e5);
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
async function start() {
  const now = new Date();
  let data;
  try {
    const r = await fetch(root.dataset.src, { cache: "no-cache" });
    if (!r.ok) { throw new Error(r.status); }
    data = await r.json();
  } catch (e) {
    // the registry list written by build_site.py stays visible
    root.querySelector(".pubx-status").textContent = "La liste interactive n'a pas pu être chargée ; voici le registre des thèses.";
    return;
  }
  const theses = data.theses.filter((t) => CONFIG.teams.includes(t.equipe)).map((t) => prepare(t, now));
  const defences = upcomingDefences(theses, now);
  renderDefences(defences, now);
  const explorer = Explorer(theses, defences, now, data.mis_a_jour);
  const frise = Frise(theses, now, (t) => explorer.show(t));
  explorer.onChange((match) => frise.highlight(match));
  renderFigures(theses, defences);
  document.querySelector(".thx-figures").hidden = false;
  explorer.start();
  setupResearchViews(theses, frise, explorer);
}

/** Draw the timber behind the HTML labels. A point on the drawing always uses the
 * actual text position, including after line wrapping, zoom or a font change. */
function drawDoctoralTree(plate) {
  const boughs = [...plate.querySelectorAll(".hdr-bough")];
  const box = plate.getBoundingClientRect();
  if (!box.width || !box.height || !boughs.length) return;
  const w = box.width, h = box.height;
  const narrow = matchMedia("(max-width: 650px)").matches;
  const axis = narrow ? Math.min(w * .085, 39) : w * .5;
  const base = h - (narrow ? 22 : 32);
  const xAt = y => axis + (narrow ? 6 : 12) * Math.sin(2.8 * Math.PI * y / base - .8) + (narrow ? 1.8 : 3.5) * Math.sin(y / 51);
  const point = node => {
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - box.left, y: rect.top + rect.height / 2 - box.top };
  };
  const art = svg("svg", { viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true", focusable: "false",
    fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
  const ink = "var(--wood)", green = "var(--foliage)";
  const path = (d, attrs = {}, parent = art) => svg("path", { d, stroke: ink, ...attrs }, parent);

  // Lanceolate blades with a midrib and two pairs of oblique veins.
  function blade(x, y, angle, size, tint) {
    const leaf = svg("g", { transform: `translate(${x} ${y}) rotate(${angle}) scale(${size / 24})` }, art);
    path("M0 0 Q7 -9 24 -3 Q14 6 0 0Z", { fill: green, "fill-opacity": tint, stroke: green, "stroke-width": .65 }, leaf);
    path("M1 0 Q12 -2 23 -3 M8 -1 L10 -4 M12 -1.6 L15 1 M15 -2 L17 -4", { stroke: green, "stroke-width": .55 }, leaf);
  }
  // Slim peripheral shoots, drawn in the open space between the trunk and the names.
  function shoot(x, y, reach, rise, pairs) {
    const sign = Math.sign(reach);
    const stem = t => ({ x: x + reach * t, y: y - rise * (1.45 * t - .45 * t * t) });
    path(`M${x} ${y} Q${x+reach/2} ${y-rise*.72} ${x+reach} ${y-rise}`, { stroke: green, "stroke-width": 1.15 });
    for (let i = 0; i < pairs; i++) {
      const t = (i + 1) / (pairs + 1);
      const a = stem(t), b = stem(t + .06);
      const size = Math.min(narrow ? 19 : 32, Math.max(10, Math.abs(reach) * .55)) * (1.16 - .43*t);
      blade(a.x, a.y, sign > 0 ? -61 : -122, size, .38 + t*.23);
      blade(b.x, b.y, sign > 0 ? 15 : 166, size*.82, .25 + t*.15);
    }
    const tip = stem(1);
    blade(tip.x, tip.y, sign > 0 ? -30 : -149, Math.min(26, Math.max(11, Math.abs(reach)*.36)), .4);
  }

  // A continuous tapered silhouette with a slightly winding spine and a flared foot.
  const top = narrow ? 64 : 57;
  const edges = [[], []];
  for (let i = 0; i <= 50; i++) {
    const f = i / 50, y = top + (base - top) * f;
    const r = 1.1 + (narrow ? 3.6 : 7)*f + (narrow ? 4.5 : 10)*Math.pow(f, 18);
    edges[0].push([xAt(y)-r, y]);
    edges[1].push([xAt(y)+r, y]);
  }
  const outline = edges[0].concat(edges[1].reverse());
  path("M" + outline.map(p => p.join(" ")).join(" L") + "Z", { fill: ink, stroke: "none" });
  for (const side of [-1, 1]) {
    const foot = xAt(base), spread = side * (narrow ? 19 : 49);
    path(`M${foot} ${base-20} Q${foot+spread*.18} ${base-1} ${foot+spread*.55} ${base+2} T${foot+spread} ${base+9}
           Q${foot+spread*.7} ${base+5} ${foot+spread*.5} ${base+5} T${foot} ${base-1}Z`, { fill: ink, "stroke-width": .6 });
    path(`M${foot+side*2} ${base-6} q${spread*.08} 10 ${spread*.25} 13
           t${spread*.22} 10 m${-spread*.19} -9 q${-spread*.05} 5 ${spread*.02} 12`, { "stroke-width": 1.15 });
    path(`M${foot+spread*.36} ${base+1} q${spread*.17} 6 ${spread*.36} 11`, { "stroke-width": .75 });
  }
  // Split the crown into sprays of unequal length, like a pressed specimen.
  function spray(x, y, reach, rise) {
    shoot(x, y, reach, rise, 4);
    shoot(x + reach*.30, y - rise*.395, reach*.34, rise*.93, 2);
    shoot(x + reach*.59, y - rise*.70, reach*.41, -rise*.10, 2);
  }
  if (narrow) {
    spray(xAt(top+13), top+13, Math.min(85, w*.28), 36);
    shoot(xAt(top), top+2, 20, 40, 3);
    shoot(xAt(top+12), top+12, -14, 37, 2);
  } else {
    spray(xAt(top), top, 51, 26);
    spray(xAt(top+34), top+34, -86, 39);
    shoot(xAt(top+5), top+5, -17, 35, 3);
    shoot(xAt(top+48), top+48, 73, 21, 3);
  }
  // Fine striations follow the same spine as the silhouette and fade at the tip.
  for (const side of [-1, 1]) {
    const barkLine = [];
    for (let i=0; i<=32; i++) {
      const f=i/32, y=base-(base-top)*(.07+.67*f);
      barkLine.push([xAt(y) + side*(1-f)*(narrow ? 2.2 : 4.5), y].join(" "));
    }
    path("M"+barkLine.join(" L"), { stroke:"var(--paper)", "stroke-width":.8, opacity:.48 });
  }

  for (const [i, bough] of boughs.entries()) {
    const end = point(bough.querySelector(".hdr-joint"));
    const sign = end.x > axis ? 1 : -1;
    const startY = Math.min(base-9, end.y + (narrow ? 44 : 64) + (i%3)*5);
    const startX = xAt(startY), dx = end.x - startX;
    const c1 = startX + dx * .2, c2 = end.x - dx * .30;
    const bark = narrow ? 4 : 7;
    path(`M${startX} ${startY+bark} C${c1} ${startY-8} ${c2} ${end.y+2} ${end.x} ${end.y}
           C${c2} ${end.y-4} ${c1} ${startY-20} ${startX} ${startY-bark}Z`, { fill: ink, "stroke-width": .6 });
    // The branch midpoint is a point on the cubic, keeping the foliage attached.
    const midX = (startX + 3*c1 + 3*c2 + end.x) / 8;
    const midY = (4*startY + 4*end.y - 42) / 8;
    if (narrow) {
      shoot(midX, midY, dx*.17, 24+(i%3)*4, 2);
      shoot(xAt(startY), startY, -Math.min(14, axis*.4), 20+(i%2)*9, 2);
    } else {
      spray(midX, midY, dx*.29, 33+(i%3)*5);
      spray(xAt(startY+13), startY+13, dx*(.44+(i%3)*.06), 12+(i%2)*8);
    }

    const buds = [...bough.querySelectorAll(".hdr-bud")].map(point);
    const fork = end.x - sign * 2;
    const last = buds[buds.length-1];
    path(`M${end.x} ${end.y+3} Q${fork} ${end.y+12} ${fork} ${(end.y+last.y)/2}
           T${fork+sign*3} ${last.y-7} Q${fork+sign*6} ${last.y} ${last.x} ${last.y}`, { "stroke-width": 1.15 });
    for (const bud of buds.slice(0,-1)) {
      path(`M${fork} ${bud.y-10} Q${fork+sign*3} ${bud.y} ${bud.x} ${bud.y}`, { "stroke-width": 1 });
    }
  }
  const previous = plate.querySelector(":scope > svg");
  if (previous) previous.replaceWith(art);
  else plate.prepend(art);
}

/** Move between the chronology and the supervision tree, keeping the controls in place. */
function setupResearchViews(theses, frise, explorer) {
  const timeline = document.getElementById("frise");
  const tree = document.getElementById("arbre-hdr");
  const switcher = document.querySelector(".thx-switch");
  const choices = [...switcher.querySelectorAll(".thx-plate")];
  const legend = document.getElementById("thx-switch-legend");
  const links = [...tree.querySelectorAll(".hdr-teams a")];
  const panels = [...tree.querySelectorAll(".hdr-team")];
  const hasTimeline = theses.some(t => t.date);
  let currentTeam = panels[0].id;

  let stage = "cours", drawFrame;
  function scheduleDrawing() {
    cancelAnimationFrame(drawFrame);
    drawFrame = requestAnimationFrame(() => {
      if (tree.hidden) return;
      const plate = tree.querySelector(".hdr-team:not([hidden]) .hdr-specimen:not([hidden])");
      if (plate) drawDoctoralTree(plate);
    });
  }
  function chooseStage() {
    for (const panel of panels) {
      panel.querySelector(".hdr-stages").hidden = false;
      for (const plate of panel.querySelectorAll(".hdr-specimen")) plate.hidden = plate.dataset.stage !== stage;
      for (const button of panel.querySelectorAll(".hdr-stages button")) {
        const target = document.getElementById(button.getAttribute("aria-controls"));
        button.setAttribute("aria-pressed", String(!target.hidden));
      }
    }
    scheduleDrawing();
  }
  tree.addEventListener("click", event => {
    const button = event.target.closest(".hdr-stages button");
    if (button) {
      stage = document.getElementById(button.getAttribute("aria-controls")).dataset.stage;
      chooseStage();
    }
  });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(scheduleDrawing);
    for (const plate of tree.querySelectorAll(".hdr-specimen")) observer.observe(plate);
  } else {
    window.addEventListener("resize", scheduleDrawing);
  }
  document.fonts?.ready.then(scheduleDrawing);
  chooseStage();

  function chooseTeam(id) {
    currentTeam = id;
    scheduleDrawing();
    for (const panel of panels) panel.hidden = panel.id !== id;
    for (const link of links) {
      if (link.hash === "#" + id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }

  function showTree(visible, animate) {
    const active = visible ? tree : timeline;
    tree.hidden = !visible;
    timeline.hidden = visible;
    for (const choice of choices) {
      choice.setAttribute("aria-pressed", String(choice.getAttribute("aria-controls") === active.id));
    }
    if (!visible) frise.draw();
    else scheduleDrawing();
    if (animate && !reduced() && active.animate) {
      active.animate([{ opacity: 0.15, transform: "translateX(" + (visible ? 22 : -22) + "px)" },
                      { opacity: 1, transform: "translateX(0)" }],
                     { duration: 460, easing: "cubic-bezier(.2,.7,.25,1)" });
    }
  }

  function followAddress() {
    const target = location.hash.slice(1);
    const team = panels.find(panel => panel.id === target);
    chooseTeam(team ? team.id : currentTeam);
    showTree(!hasTimeline || Boolean(team) || target === tree.id, false);
  }
  followAddress();
  switcher.hidden = !hasTimeline;
  // The fragment target was hidden while the registry was loading.
  if (hasTimeline && location.hash === "#" + switcher.id) {
    switcher.scrollIntoView({ block: "start", behavior: "instant" });
  }
  // Alternate only while the visitor can see the selector or a figure heading.
  // Never scroll, move focus or rewrite the visitor’s address on an automatic change.
  const overview = switcher.closest(".thx-overview");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const onScreen = new Set();
  let manual = /^#hdr-equipe-[1-5]$/.test(location.hash) || overview.contains(document.activeElement);
  let timer = null;

  function scheduleView() {
    const automatic = hasTimeline && !manual && !motion.matches && "IntersectionObserver" in window;
    legend.textContent = automatic ? "Les vues alternent automatiquement. Interagissez pour garder la vue affichée."
                                    : "Sélectionnez un dessin pour changer de vue.";
    if (!automatic || document.hidden || !onScreen.size) {
      clearTimeout(timer);
      timer = null;
    } else if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        showTree(tree.hidden, true);
        scheduleView();
      }, CONFIG.viewDuration);
    }
  }

  function stopRotation() {
    if (manual) return;
    manual = true;
    scheduleView();
  }
  for (const type of ["pointermove", "pointerdown", "touchstart", "wheel", "focusin", "keydown", "click"]) {
    overview.addEventListener(type, stopRotation, { capture: true, passive: true });
  }
  if ("IntersectionObserver" in window && hasTimeline) {
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target);
        else onScreen.delete(entry.target);
      }
      scheduleView();
    });
    for (const target of [switcher, timeline.querySelector("figcaption"), tree.querySelector(".thx-frise-cap")]) {
      visibility.observe(target);
    }
  }
  document.addEventListener("visibilitychange", scheduleView);
  motion.addEventListener("change", scheduleView);
  scheduleView();

  window.addEventListener("hashchange", () => {
    stopRotation();
    followAddress();
  });
  for (const choice of choices) {
    choice.addEventListener("click", () => {
      const opening = choice.getAttribute("aria-controls") === tree.id;
      if (opening === tree.hidden) showTree(opening, true);
      history.replaceState(null, "", "#" + (opening ? currentTeam : timeline.id));
    });
  }
  for (const link of links) {
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      chooseTeam(link.hash.slice(1));
      history.replaceState(null, "", link.hash);
    });
  }
  tree.addEventListener("click", event => {
    const link = event.target.closest("a[data-hdr-thesis]");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const thesis = theses.find(t => t.id === link.dataset.hdrThesis);
    if (!thesis) return;
    event.preventDefault();
    explorer.show(thesis);
    document.querySelector("#these-" + CSS.escape(thesis.id) + " a")?.focus({ preventScroll: true });
  });
}

/** Fields used by the filters and the list. */
function prepare(t, now) {
  t.nomComplet = (t.prenom + " " + t.nom.toUpperCase()).trim();
  t.date = t.statut === "soutenue" ? t.soutenance : t.inscription;      // the date that places the thesis
  t.annee = (t.soutenance || "").slice(0, 4);
  t.anneeThese = t.statut === "en cours" ? thesisYear(t, now) : 0;
  t.dirKeys = t.directeurs.map((d) => d[2]);
  t._text = fold([t.prenom, t.nom, t.titre, t.etablissement].concat(t.directeurs.map((d) => d[0])).join(" \u0001 "));
  t._nom = fold(t.nom + " " + t.prenom);
  t._titre = fold(t.titre);
  return t;
}

// ---------------------------------------------------------------------------
// UPCOMING DEFENCES (agenda-data.js)
// ---------------------------------------------------------------------------
function upcomingDefences(theses, now) {
  const byName = new Map(theses.map((t) => [fold(t.prenom + " " + t.nom), t]));
  return events
    .filter(([date, title]) => /^Soutenance de /.test(title) && Date.parse(date) + 3 * 3600e3 > now)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, title, topic, room]) => {
      const who = title.replace(/^Soutenance de /, "");
      const thesis = byName.get(fold(who)) || null;
      return { date, who, topic, room, thesis };
    }).filter(def => def.thesis?.statut !== "soutenue");
}

/**
 * Day, hour and weekday of an event as written in the agenda ("2026-12-04T14:00:00+01:00"), i.e. in Paris time,
 * whatever the visitor's time zone.
 */
function parts(iso) {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)), d = Number(iso.slice(8, 10));
  const h = Number(iso.slice(11, 13)), min = Number(iso.slice(14, 16));
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay(), hour: h + " h" + (min ? " " + String(min).padStart(2, "0") : "") };
}
/** Today's date in Paris, "YYYY-MM-DD". */
function parisToday(now) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now); } catch (e) { return now.toISOString().slice(0, 10); }
}

/** "aujourd'hui à 14 h", "demain à 9 h 30", "dans 5 jours" (days counted in Paris) */
function countdown(iso, now) {
  const p = parts(iso), today = parisToday(now);
  const n = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))) / 864e5);
  const hour = p.hour;
  if (new Date(iso) < now) { return "en cours"; }
  if (n === 0) { return "aujourd'hui à " + hour; }
  if (n === 1) { return "demain à " + hour; }
  if (n < 14) { return "dans " + n + " jours"; }
  return "dans " + Math.round(n / 7) + " semaines";
}

function ics(def) {
  const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const startAt = new Date(def.date), endAt = new Date(startAt.getTime() + CONFIG.defenceHours * 3600e3);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UMR-S 1144//Soutenances//FR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    "UID:soutenance-" + fold(def.who).replace(/[^a-z]+/g, "-") + "-" + def.date.slice(0, 10) + "@umrs1144.github.io",
    "DTSTAMP:" + stamp(new Date()), "DTSTART:" + stamp(startAt), "DTEND:" + stamp(endAt),
    "SUMMARY:" + esc("Soutenance de thèse de " + def.who),
    "DESCRIPTION:" + esc(def.topic + (def.thesis ? "\n\n" + def.thesis.titre + "\n" + def.thesis.url : "") + "\n\nHeure de fin indicative."),
    "LOCATION:" + esc(def.room), "END:VEVENT", "END:VCALENDAR"];
  return lines.join("\r\n") + "\r\n";
}

function download(name, text, type) {
  const link = el("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 0);
}

function renderDefences(defences, now) {
  const box = document.querySelector(".thx-defenses");
  if (!box || !defences.length) { return; }
  const list = box.querySelector(".thx-def-list");
  defences.forEach((def) => {
    const d = parts(def.date);
    const li = el("li", "thx-def" + (def.thesis && def.thesis.equipe ? " t" + def.thesis.equipe : "") + (list.children.length ? "" : " is-next"));
    const tile = el("div", "thx-def-date");
    tile.appendChild(el("span", "thx-def-wd", CONFIG.days[d.wd]));
    tile.appendChild(el("span", "thx-def-day", String(d.d)));
    tile.appendChild(el("span", "thx-def-month", CONFIG.monthsLong[d.m - 1]));
    tile.appendChild(el("span", "thx-def-hour", d.hour));
    li.appendChild(tile);

    const body = el("div", "thx-def-body");
    body.appendChild(el("p", "thx-def-when", countdown(def.date, now)));
    const who = el("h3", "thx-def-who");
    if (def.thesis && def.thesis.membre) {
      const a = el("a", "", def.who);
      a.href = "membres/" + def.thesis.membre + ".html";
      who.appendChild(a);
    } else { who.textContent = def.who; }
    body.appendChild(who);
    body.appendChild(el("p", "thx-def-topic", def.topic));
    const letters = (s) => fold(s).replace(/[^a-z0-9]+/g, "");
    if (def.thesis && def.thesis.titre && letters(def.thesis.titre) !== letters(def.topic)) {
      body.appendChild(el("p", "thx-def-title", def.thesis.titre));
    }
    body.appendChild(el("p", "thx-def-room", def.room));
    const actions = el("p", "thx-def-actions");
    const add = button("thx-btn thx-btn--small", "Ajouter à mon agenda");
    add.addEventListener("click", () => download("soutenance-" + fold(def.who).replace(/[^a-z]+/g, "-") + ".ics", ics(def), "text/calendar;charset=utf-8"));
    actions.appendChild(add);
    if (def.thesis?.url) {
      const tf = el("a", "thx-link", "theses.fr");
      tf.setAttribute("aria-label", "La thèse de " + def.who + " sur theses.fr");
      tf.href = def.thesis.url;
      actions.appendChild(tf);
    }
    body.appendChild(actions);
    li.appendChild(body);
    list.appendChild(li);
  });
  box.querySelector(".thx-def-next").textContent =
    defences.length === 1 ? "Une soutenance annoncée, " + countdown(defences[0].date, now) + "."
      : plural(defences.length, "soutenance annoncée", "soutenances annoncées") + " ; la prochaine " + countdown(defences[0].date, now) + ".";
  box.hidden = false;
}

// ---------------------------------------------------------------------------
// KEY FIGURES
// ---------------------------------------------------------------------------
function renderFigures(theses, defences) {
  const box = document.querySelector(".thx-figures");
  const ongoing = theses.filter((t) => t.statut === "en cours").length;
  const done = theses.filter((t) => t.statut === "soutenue");
  const first = done.map((t) => t.annee).filter(Boolean).sort()[0];
  const directors = new Set(theses.flatMap((t) => t.dirKeys)).size;
  const figures = [
    [ongoing, "thèses en cours", "inscrites en doctorat dans l'unité"],
    [done.length, "thèses soutenues", first ? "depuis " + first : ""],
    [directors, "directions de thèse", "membres de l'unité et partenaires"],
  ];
  if (defences.length) { figures.push([defences.length, defences.length > 1 ? "soutenances à venir" : "soutenance à venir", "dans l'agenda de l'unité"]); }
  figures.forEach(([n, what, note]) => {
    const f = el("div", "thx-figure");
    f.appendChild(el("span", "thx-figure-n", String(n)));
    f.appendChild(el("span", "thx-figure-what", what));
    if (note) { f.appendChild(el("span", "thx-figure-note", note)); }
    box.appendChild(f);
  });
}

// ---------------------------------------------------------------------------
// THE TIMELINE: one lane per team, a dot per thesis (filled = defended, ring = in progress)
// ---------------------------------------------------------------------------
function Frise(theses, now, onPick) {
  const figure = document.querySelector(".thx-frise");
  const plot = figure.querySelector(".thx-frise-plot");
  const scroller = plot.parentElement;
  const tip = figure.querySelector(".thx-tip");
  const dated = theses.filter((t) => t.date).sort((a, b) => a.date.localeCompare(b.date));
  if (!dated.length) {
    figure.hidden = true;
    return { draw() {}, highlight() {} };
  }

  const today = parisToday(now);
  const firstYear = Number([dated[0].date, today].sort()[0].slice(0, 4));
  const lastYear = Number([dated[dated.length - 1].date, today].sort()[1].slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const start = Date.UTC(firstYear, 0), end = Date.UTC(lastYear + 1, 0);
  const teams = CONFIG.teams.map((n) => {
    const items = dated.filter((t) => t.equipe === n);
    const counts = years.map((y) => items.filter((t) => Number(t.date.slice(0, 4)) === y).length);
    return { n, items, counts };
  }).filter((team) => team.items.length);
  const peak = Math.max(...teams.flatMap((team) => team.counts));
  const icons = ["network", "wave", "capsule", "barrier", "vessel", "neuron"];
  const dots = new Map();
  const nav = figure.querySelector(".thx-scroll-nav");
  const earlier = nav.querySelector(".thx-earlier"), later = nav.querySelector(".thx-later");
  let previousWidth = 0, labelWidth = 0, tickPositions = [], last = null;

  function laneLabel(team) {
    const label = el("div", "thx-lane-label");
    const icon = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "thx-team-icon" });
    icon.appendChild(svg("use", { href: "assets/img/navigation.svg#" + icons[team.n] }));
    label.appendChild(icon);
    const text = el("span", "thx-team-text");
    text.appendChild(el("strong", "", "Équipe " + team.n));
    text.appendChild(el("small", "", plural(team.items.length, "thèse", "thèses")));
    label.appendChild(text);
    return label;
  }

  // The ridge reaches the recorded annual count at midyear. Smooth horizontal
  // tangents keep every transition between its two neighbouring counts.
  function drawLane(team, x, yearStart, width, top) {
    const mid = years.map((_, i) => (yearStart[i] + yearStart[i + 1]) / 2);
    const scale = 48 / peak;
    const heights = team.counts.map((count) => count * scale);
    const placed = [];
    const step = 24;
    for (const t of team.items) {
      const px = x(Date.parse(t.date + "T12:00:00Z"));
      let i = mid.findIndex((center) => center >= px);
      if (i === -1) { i = mid.length; }
      let height = heights[Math.min(i, mid.length - 1)];
      if (i > 0 && i < mid.length) {
        const f = (px - mid[i - 1]) / (mid[i] - mid[i - 1]);
        height = heights[i - 1] + f * f * (3 - 2 * f) * (heights[i] - heights[i - 1]);
      }
      const ridgeY = -height;
      const nearby = placed.filter((p) => Math.abs(p.x - px) < step);
      const candidates = [ridgeY, ...nearby.flatMap((p) => [p.y - step, p.y + step])];
      const y = candidates.filter((slot) => nearby.every((p) => Math.abs(p.y - slot) >= step - .001))
        .sort((a, b) => Math.abs(a - ridgeY) - Math.abs(b - ridgeY))[0];
      placed.push({ t, x: px, y, ridgeY });
    }
    const base = 17 + Math.max(...heights, ...placed.map((p) => -p.y));
    const h = Math.max(66, base + 17 + Math.max(0, ...placed.map((p) => p.y)));
    const lane = el("div", "thx-lane" + (team.n ? " t" + team.n : ""));
    lane.style.top = top + "px";
    lane.style.height = h + "px";
    const landscape = svg("svg", { width, height: h, "aria-hidden": "true", class: "thx-landscape" });
    const first = yearStart[0], lastX = yearStart[yearStart.length - 1];
    function profile(fraction) {
      const levels = heights.map((height) => base - height * fraction);
      let path = `M${first} ${levels[0]} H${mid[0]}`;
      for (let i = 1; i < mid.length; i++) {
        const third = (mid[i] - mid[i - 1]) / 3;
        path += ` C${mid[i - 1] + third} ${levels[i - 1]} ${mid[i] - third} ${levels[i]} ${mid[i]} ${levels[i]}`;
      }
      return path + " H" + lastX;
    }
    const crest = profile(1);
    landscape.appendChild(svg("path", { d: crest + ` V${base} H${first} Z`, class: "thx-relief" }));
    landscape.appendChild(svg("path", { d: profile(.48), class: "thx-contour" }));
    landscape.appendChild(svg("path", { d: crest, class: "thx-crest" }));
    landscape.appendChild(svg("path", { d: `M${first} ${base} H${lastX}`, class: "thx-baseline" }));
    lane.appendChild(landscape);
    placed.forEach((p) => {
      if (p.y !== p.ridgeY) {
        landscape.appendChild(svg("line", { x1: p.x, x2: p.x, y1: base + p.ridgeY, y2: base + p.y, class: "thx-stem" }));
      }
      const done = p.t.statut === "soutenue";
      const b = button("thx-dot" + (done ? " is-done" : " is-open"));
      b.style.left = p.x + "px";
      b.style.top = base + p.y + "px";
      b.setAttribute("aria-label", p.t.nomComplet + ", " + (done ? "thèse soutenue le " + frDate(p.t.soutenance)
        : "thèse en cours depuis " + monthYear(p.t.inscription)) + (team.n ? ", équipe " + team.n : ""));
      b.addEventListener("click", () => { hideTip(); onPick(p.t); });
      b.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") { showTip(b, p.t); } });
      b.addEventListener("focus", () => {
        const bounds = scroller.getBoundingClientRect(), rect = b.getBoundingClientRect();
        if (rect.left < bounds.left + labelWidth || rect.right > bounds.right) {
          scroller.scrollLeft += rect.left - bounds.left - (scroller.clientWidth + labelWidth) / 2;
        }
        showTip(b, p.t);
      });
      b.addEventListener("pointerleave", hideTip);
      b.addEventListener("blur", hideTip);
      b.addEventListener("keydown", (e) => { if (e.key === "Escape") { hideTip(); } });
      lane.appendChild(b);
      dots.set(p.t.id, b);
    });
    lane.appendChild(laneLabel(team));
    plot.appendChild(lane);
    return h;
  }

  function draw() {
    const width = plot.clientWidth;
    if (!width || width === previousWidth) { updateNav(); return; }
    const firstDraw = !previousWidth;
    previousWidth = width;
    hideTip();
    dots.clear();
    plot.replaceChildren();
    labelWidth = parseFloat(getComputedStyle(plot).getPropertyValue("--thx-label"));
    const left = labelWidth + 12, right = width - 18;
    const x = (time) => left + (time - start) / (end - start) * (right - left);
    tickPositions = years.map((year) => x(Date.UTC(year, 0)));
    const boundaries = tickPositions.concat(right);
    const axis = el("div", "thx-axis");
    axis.setAttribute("aria-hidden", "true");
    let lastLabelX = -Infinity;
    years.forEach((year, i) => {
      const tick = el("span", "thx-tick");
      tick.style.left = tickPositions[i] + "px";
      const center = (boundaries[i] + boundaries[i + 1]) / 2;
      if (center - lastLabelX >= 40) {
        const label = el("span", "", String(year));
        label.style.left = center - tickPositions[i] + "px";
        tick.appendChild(label);
        lastLabelX = center;
      }
      axis.appendChild(tick);
    });
    const nowLine = el("span", "thx-today");
    nowLine.style.left = x(Date.parse(today + "T12:00:00Z")) + "px";
    nowLine.appendChild(el("span", "", "Aujourd’hui"));
    axis.appendChild(nowLine);
    plot.appendChild(axis);

    let top = 29;
    teams.forEach((team) => { top += drawLane(team, x, boundaries, width, top); });
    plot.style.height = top + 27 + "px";
    if (firstDraw) { scroller.scrollLeft = scroller.scrollWidth; }
    updateNav();
    if (last) { highlight(last); }
  }

  function updateNav() {
    if (!tickPositions.length) { return; }
    const limit = scroller.scrollWidth - scroller.clientWidth;
    nav.hidden = limit < 2;
    if (nav.hidden) { return; }
    earlier.disabled = scroller.scrollLeft < 2;
    later.disabled = scroller.scrollLeft >= limit - 2;
    const at = (coord) => years[Math.max(0, tickPositions.filter((pos) => pos <= coord).length - 1)];
    nav.querySelector(".thx-visible-years").textContent = at(scroller.scrollLeft + labelWidth) + " — " + at(scroller.scrollLeft + scroller.clientWidth);
  }

  function showTip(b, t) {
    tip.replaceChildren();
    tip.appendChild(el("strong", "", t.nomComplet));
    tip.appendChild(el("span", "thx-tip-when", t.statut === "soutenue" ? "Soutenue le " + frDate(t.soutenance)
      : "En " + ordinal(t.anneeThese) + " année" + (t.anneeThese === 4 ? " ou plus" : "") + " · inscription " + monthYear(t.inscription)));
    tip.appendChild(el("span", "thx-tip-title", t.titre));
    tip.hidden = false;
    positionTip(b);
  }
  function positionTip(b) {
    const fig = figure.getBoundingClientRect(), r = b.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.min(Math.max(r.left + r.width / 2 - fig.left, half), fig.width - half) + "px";
    tip.style.top = r.top - fig.top - 4 + "px";
  }
  function hideTip() { tip.hidden = true; }

  function highlight(match) {
    last = match;
    dots.forEach((b, id) => b.classList.toggle("is-out", !match(id)));
  }

  figure.querySelector(".thx-period").textContent = firstYear === lastYear ? String(firstYear) : firstYear + " — " + lastYear;
  const scroll = (direction) => scroller.scrollBy({ left: direction * (scroller.clientWidth - labelWidth) * .85, behavior: reduced() ? "instant" : "smooth" });
  earlier.addEventListener("click", () => scroll(-1));
  later.addEventListener("click", () => scroll(1));
  scroller.addEventListener("scroll", () => {
    const focused = document.activeElement;
    if (focused && focused.matches(".thx-dot") && !tip.hidden) {
      const rect = focused.getBoundingClientRect(), bounds = scroller.getBoundingClientRect();
      if (rect.left < bounds.left + labelWidth || rect.right > bounds.right) { hideTip(); }
      else { positionTip(focused); }
    } else { hideTip(); }
    updateNav();
  }, { passive: true });
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(draw);
    observer.observe(scroller);
    observer.observe(plot);
  } else { window.addEventListener("resize", draw); }
  return { draw, highlight };
}

// ---------------------------------------------------------------------------
// THE EXPLORER
// ---------------------------------------------------------------------------
function Explorer(theses, defences, now, updated) {
  const $ = (s) => root.querySelector(s);
  const top = $(".pubx-top"), q = $("#pubx-q"), sortSel = $("#pubx-tri"), rail = $(".pubx-rail");
  const statusBox = $(".thx-status"), teamBox = $(".pubx-teams"), hist = $(".pubx-hist"), yearBox = $(".thx-years");
  const dirSel = $("#thx-dir"), status = $(".pubx-status"), perPage = $(".pubx-perpage"), perPageSel = $("#pubx-n");
  const active = $(".pubx-active"), list = $(".pubx-list"), pager = $(".pubx-pages");
  const moreBtn = $(".pubx-more-toggle"), moreN = $(".pubx-more-n");
  const defenceOf = new Map(defences.filter((d) => d.thesis).map((d) => [d.thesis.id, d]));
  const defendedYears = Array.from(new Set(theses.map((t) => t.annee).filter(Boolean))).sort();
  const directors = new Map();
  theses.forEach((t) => t.directeurs.forEach(([name, member, key]) => {
    const d = directors.get(key) || { name, member, n: 0 };
    d.n++;
    directors.set(key, d);
  }));
  let listeners = [];
  let current = [];

  const defaults = () => ({ q: "", statut: "", eq: [], an: "", ath: 0, dir: "", tri: "recent", page: 1, n: CONFIG.perPageDefault });
  let state = defaults();

  // ---- address <-> state ----
  function readAddress() {
    const p = new URLSearchParams(location.search), s = defaults();
    s.q = p.get("q") || "";
    s.statut = ["en cours", "soutenue"].includes(p.get("statut")) ? p.get("statut") : "";
    s.eq = (p.get("eq") || "").split(",").filter(Boolean).map(Number).filter((n) => CONFIG.teams.includes(n));
    const hash = /^#equipe-([1-5])$/.exec(location.hash);
    if (hash && !p.get("eq")) { s.eq = [Number(hash[1])]; }
    if (location.hash === "#theses-en-cours") { s.statut = "en cours"; }
    if (location.hash === "#theses-soutenues") { s.statut = "soutenue"; }
    s.an = /^\d{4}$/.test(p.get("an")) ? p.get("an") : "";
    s.ath = CONFIG.thesisYears.includes(Number(p.get("ath"))) ? Number(p.get("ath")) : 0;
    s.dir = directors.has(p.get("dir")) ? p.get("dir") : "";
    s.tri = ["recent", "ancien", "nom", "titre"].includes(p.get("tri")) ? p.get("tri") : "recent";
    s.n = CONFIG.perPageChoices.includes(Number(p.get("n"))) ? Number(p.get("n")) : CONFIG.perPageDefault;
    s.page = Math.max(1, parseInt(p.get("page"), 10) || 1);
    return s;
  }
  function writeAddress(push) {
    const p = new URLSearchParams(), d = defaults();
    if (state.q) { p.set("q", state.q); }
    if (state.statut) { p.set("statut", state.statut); }
    if (state.eq.length) { p.set("eq", state.eq.slice().sort().join(",")); }
    if (state.an) { p.set("an", state.an); }
    if (state.ath) { p.set("ath", String(state.ath)); }
    if (state.dir) { p.set("dir", state.dir); }
    if (state.tri !== d.tri) { p.set("tri", state.tri); }
    if (state.n !== d.n) { p.set("n", String(state.n)); }
    if (state.page > 1) { p.set("page", String(state.page)); }
    const url = location.pathname + (p.toString() ? "?" + p.toString() : "");
    if (url !== location.pathname + location.search) {
      const view = /^#(?:arbre-hdr|hdr-equipe-[1-5]|frise|vues-des-theses)$/.test(location.hash) ? location.hash : "";
      history[push ? "pushState" : "replaceState"](null, "", url + view);
    }
  }

  // ---- filtering ----
  const words = () => fold(state.q).split(/\s+/).filter(Boolean);
  function passes(t, skip, w) {
    skip = skip || {};
    if (!skip.statut && state.statut && t.statut !== state.statut) { return false; }
    if (!skip.eq && state.eq.length && !state.eq.includes(t.equipe)) { return false; }
    if (!skip.an && state.an && t.annee !== state.an) { return false; }
    if (!skip.ath && state.ath && t.anneeThese !== state.ath) { return false; }
    if (!skip.dir && state.dir && !t.dirKeys.includes(state.dir)) { return false; }
    return w.every((x) => t._text.includes(x));
  }
  function sorted(items) {
    const by = {
      // by date, theses in progress (placed by registration) and defended ones (placed by defence) are not mixed:
      // "recent" lists the theses in progress first, "ancien" the defended ones first
      recent: (a, b) => (a.statut === b.statut ? 0 : a.statut === "en cours" ? -1 : 1) || (b.date || "").localeCompare(a.date || ""),
      ancien: (a, b) => (a.statut === b.statut ? 0 : a.statut === "soutenue" ? -1 : 1) || (a.date || "").localeCompare(b.date || ""),
      nom: (a, b) => a._nom.localeCompare(b._nom, "fr"),
      titre: (a, b) => a._titre.localeCompare(b._titre, "fr"),
    }[state.tri];
    return items.slice().sort(by);
  }

  // ---- controls ----
  function build() {
    [["", "Toutes les thèses", ""], ["en cours", "En cours", "open"], ["soutenue", "Soutenues", "done"]].forEach(([v, label, kind]) => {
      const b = button("thx-stat" + (kind ? " thx-stat--" + kind : " thx-stat--all"));
      b.dataset.statut = v;
      b.innerHTML = (kind ? '<span class="thx-stat-icon" aria-hidden="true"></span>' : "") + '<span class="thx-stat-name"></span><span class="thx-stat-n"></span>';
      b.querySelector(".thx-stat-name").textContent = label;
      statusBox.appendChild(b);
    });
    statusBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-statut]");
      if (!b) { return; }
      state.statut = b.dataset.statut === state.statut ? "" : b.dataset.statut;
      if (state.statut === "en cours") { state.an = ""; }
      if (state.statut === "soutenue") { state.ath = 0; }
      changed();
    });

    const all = button("pubx-team pubx-team--all");
    all.dataset.team = "all";
    all.innerHTML = '<span class="pubx-team-name">Toutes les équipes</span><span class="pubx-team-n"></span>';
    teamBox.appendChild(all);
    CONFIG.teams.forEach((n) => {
      const b = button("pubx-team t" + n);
      b.dataset.team = String(n);
      b.innerHTML = '<span class="pubx-team-swatch" aria-hidden="true">' + n + "</span>" +
        '<span class="pubx-team-text"><span class="pubx-team-name"></span><span class="pubx-team-sub"></span></span>' +
        '<span class="pubx-team-n"></span><span class="pubx-team-share" aria-hidden="true"><span></span></span>';
      b.querySelector(".pubx-team-name").textContent = "Équipe " + n;
      b.querySelector(".pubx-team-sub").textContent = CONFIG.teamNames[n];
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

    defendedYears.forEach((y) => {
      const bar = button("pubx-bar");
      bar.dataset.year = y;
      bar.innerHTML = '<span class="visually-hidden"></span><span class="pubx-bar-n" aria-hidden="true"></span><span class="pubx-bar-fill"></span>' +
        '<span class="pubx-bar-y" aria-hidden="true">' + y.slice(2) + "</span>";
      hist.appendChild(bar);
    });
    hist.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-year]");
      if (!b) { return; }
      state.an = state.an === b.dataset.year ? "" : b.dataset.year;
      if (state.an) { state.statut = "soutenue"; state.ath = 0; }
      changed();
    });

    CONFIG.thesisYears.forEach((n) => {
      const b = button("thx-year");
      b.dataset.ath = String(n);
      b.innerHTML = '<span class="thx-year-n"></span><span class="thx-year-label"></span><span class="thx-year-count"></span>';
      b.querySelector(".thx-year-n").textContent = ordinal(n);
      b.querySelector(".thx-year-label").textContent = n === 4 ? "année et +" : "année";
      yearBox.appendChild(b);
    });
    yearBox.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-ath]");
      if (!b) { return; }
      const n = Number(b.dataset.ath);
      state.ath = state.ath === n ? 0 : n;
      if (state.ath) { state.statut = "en cours"; state.an = ""; }
      changed();
    });

    Array.from(directors.entries())
      .sort((a, b) => b[1].n - a[1].n || fold(a[1].name.split(" ").pop()).localeCompare(fold(b[1].name.split(" ").pop()), "fr"))
      .forEach(([key, d]) => {
        const o = el("option", "", d.name + " (" + d.n + ")");
        o.value = key;
        dirSel.appendChild(o);
      });
    dirSel.addEventListener("change", () => { state.dir = dirSel.value; changed(); });

    let timer = 0;
    q.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { state.q = q.value.trim(); changed(); }, CONFIG.searchDelay); });
    top.addEventListener("submit", (e) => { e.preventDefault(); state.q = q.value.trim(); changed(); });
    sortSel.addEventListener("change", () => { state.tri = sortSel.value; changed(); });
    perPageSel.addEventListener("change", () => { state.n = Number(perPageSel.value); changed(); });
    $(".pubx-reset").addEventListener("click", () => { state = defaults(); changed(); });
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
      if (what === "all") { state = defaults(); }
      else if (what.startsWith("eq")) { const n = Number(what.slice(2)); state.eq = state.eq.filter((x) => x !== n); }
      else if (what === "ath") { state.ath = 0; }
      else { state[what] = ""; }
      changed();
    });
    pager.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-page]");
      if (!b || b.disabled) { return; }
      state.page = Number(b.dataset.page);
      render(true);
      root.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      status.focus({ preventScroll: true });
    });
  }

  function sync() {
    q.value = state.q;
    sortSel.value = state.tri;
    dirSel.value = state.dir;
    perPageSel.value = String(state.n);
  }
  function changed() { state.page = 1; sync(); render(false); }

  // ---- rendering ----
  function counts(w) {
    const st = { "": 0, "en cours": 0, "soutenue": 0 }, team = {}, yr = {}, ath = {};
    let teamTotal = 0;
    theses.forEach((t) => {
      if (passes(t, { statut: true }, w)) { st[""]++; st[t.statut]++; }
      if (passes(t, { eq: true }, w)) { teamTotal++; team[t.equipe] = (team[t.equipe] || 0) + 1; }
      if (t.annee && passes(t, { an: true, statut: true }, w) && t.statut === "soutenue") { yr[t.annee] = (yr[t.annee] || 0) + 1; }
      if (t.anneeThese && passes(t, { ath: true, statut: true }, w)) { ath[t.anneeThese] = (ath[t.anneeThese] || 0) + 1; }
    });
    statusBox.querySelectorAll("button").forEach((b) => {
      const v = b.dataset.statut;
      b.querySelector(".thx-stat-n").textContent = st[v];
      b.setAttribute("aria-pressed", String(state.statut === v));
    });
    const maxTeam = Math.max(1, ...Object.values(team));
    teamBox.querySelectorAll("button").forEach((b) => {
      const v = b.dataset.team, n = v === "all" ? teamTotal : team[Number(v)] || 0;
      b.querySelector(".pubx-team-n").textContent = n;
      if (v !== "all") { b.style.setProperty("--share", (n / maxTeam).toFixed(3)); }
      b.setAttribute("aria-pressed", String(v === "all" ? !state.eq.length : state.eq.includes(Number(v))));
    });
    const maxYear = Math.max(1, ...Object.values(yr));
    hist.querySelectorAll("button").forEach((b) => {
      const y = b.dataset.year, n = yr[y] || 0;
      b.style.setProperty("--h", (n / maxYear).toFixed(3));
      b.querySelector(".pubx-bar-n").textContent = n || "";
      b.classList.toggle("is-out", !!state.an && state.an !== y);
      b.classList.toggle("is-empty", !n);
      b.setAttribute("aria-pressed", String(state.an === y));
      b.querySelector(".visually-hidden").textContent = y + " : " + plural(n, "thèse soutenue", "thèses soutenues");
    });
    yearBox.querySelectorAll("button").forEach((b) => {
      const n = Number(b.dataset.ath);
      b.querySelector(".thx-year-count").textContent = ath[n] || 0;
      b.setAttribute("aria-pressed", String(state.ath === n));
    });
  }

  function pills() {
    const out = [];
    if (state.q) { out.push(["q", "« " + state.q + " »"]); }
    if (state.statut) { out.push(["statut", state.statut === "en cours" ? "En cours" : "Soutenues"]); }
    state.eq.slice().sort().forEach((n) => out.push(["eq" + n, "Équipe " + n]));
    if (state.an) { out.push(["an", "Soutenues en " + state.an]); }
    if (state.ath) { out.push(["ath", ordinal(state.ath) + " année" + (state.ath === 4 ? " et +" : "")]); }
    if (state.dir) { out.push(["dir", "Direction : " + directors.get(state.dir).name]); }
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

  function card(t, w) {
    const li = el("li", "thx-item pubx-item" + (t.equipe ? " t" + t.equipe : " thx-item--none") + (t.statut === "soutenue" ? " is-done" : " is-open"));
    li.id = "these-" + t.id;
    // left column: a seal for a defended thesis, the year of thesis for one in progress
    const when = el("div", "thx-when");
    if (t.statut === "soutenue") {
      when.appendChild(el("span", "thx-seal", ""));
      when.appendChild(el("span", "thx-when-label", "Soutenue"));
      when.appendChild(el("span", "thx-when-d", t.soutenance ? Number(t.soutenance.slice(8, 10)) + " " + CONFIG.months[Number(t.soutenance.slice(5, 7)) - 1] : ""));
      when.appendChild(el("span", "thx-when-y", t.annee));
    } else {
      when.appendChild(el("span", "thx-when-label", "En thèse"));
      when.appendChild(el("span", "thx-when-y", ordinal(t.anneeThese)));
      when.appendChild(el("span", "thx-when-d", t.anneeThese === 4 ? "année et +" : "année"));
    }
    li.appendChild(when);

    const body = el("div", "thx-body");
    const head = el("p", "thx-who");
    if (t.membre) {
      const a = el("a", "");
      a.href = "membres/" + t.membre + ".html";
      highlighted(a, t.nomComplet, w);
      head.appendChild(a);
    } else { highlighted(head, t.nomComplet, w); }
    if (t.equipe) { head.appendChild(el("span", "pubx-tag t" + t.equipe, "Équipe " + t.equipe)); }
    body.appendChild(head);
    const h = el("h3", "thx-title");
    const link = el(t.url ? "a" : "span");
    if (t.url) link.href = t.url;
    highlighted(link, t.titre, w);
    h.appendChild(link);
    body.appendChild(h);

    if (t.directeurs.length) {
      const dir = el("p", "thx-dir");
      dir.appendChild(el("span", "thx-dir-label", t.directeurs.length > 1 ? "Direction " : "Direction "));
      t.directeurs.forEach(([name, member], i) => {
        if (i) { dir.appendChild(document.createTextNode(i === t.directeurs.length - 1 ? " et " : ", ")); }
        if (member) {
          const a = el("a", "pubx-member");
          a.href = "membres/" + member + ".html";
          highlighted(a, name, w);
          dir.appendChild(a);
        } else { highlighted(dir, name, w); }
      });
      body.appendChild(dir);
    }

    if (t.statut === "en cours" && t.inscription) {
      // the thread of the thesis: three years from the first registration, a bead where it stands today
      const share = thesisShare(t, now);
      const thread = el("div", "thx-thread");
      thread.setAttribute("role", "img");
      thread.setAttribute("aria-label", "Inscription en " + monthYear(t.inscription) + ", " + ordinal(t.anneeThese) + " année" + (t.anneeThese === 4 ? " ou plus" : ""));
      const line = el("span", "thx-thread-line");
      const fill = el("span", "thx-thread-fill");
      fill.style.width = Math.min(1, share) * 100 + "%";
      line.appendChild(fill);
      [1, 2].forEach((k) => { const knot = el("span", "thx-knot"); knot.style.left = (k / 3) * 100 + "%"; line.appendChild(knot); });
      const bead = el("span", "thx-bead" + (share > 1 ? " is-over" : ""));
      bead.style.left = Math.min(1, share) * 100 + "%";
      line.appendChild(bead);
      thread.appendChild(el("span", "thx-thread-from", monthYear(t.inscription)));
      thread.appendChild(line);
      thread.appendChild(el("span", "thx-thread-to", share > 1 ? "au-delà de 3 ans" : "3 ans"));
      body.appendChild(thread);
    }

    const def = defenceOf.get(t.id);
    if (def) {
      const d = parts(def.date);
      const box = el("p", "thx-soon");
      box.appendChild(el("strong", "", "Soutenance " + countdown(def.date, now)));
      box.appendChild(document.createTextNode(" · " + CONFIG.days[d.wd] + " " + d.d + " " + CONFIG.monthsLong[d.m - 1] + " à " + d.hour + " · " + def.room));
      const add = button("thx-linkbtn", "Ajouter à mon agenda");
      add.addEventListener("click", () => download("soutenance-" + fold(def.who).replace(/[^a-z]+/g, "-") + ".ics", ics(def), "text/calendar;charset=utf-8"));
      box.appendChild(add);
      body.appendChild(box);
    }

    const meta = el("p", "pubx-meta thx-meta");
    if (t.etablissement) { meta.appendChild(el("span", "thx-etab", t.etablissement)); }
    const links = el("span", "pubx-links");
    if (t.confirmation_unite) links.appendChild(el("span", "", "Soutenance confirmée par l’unité"));
    if (t.url) {
      const tf = el("a", "", "theses.fr");
      tf.href = t.url;
      tf.setAttribute("aria-label", "La thèse de " + t.nomComplet + " sur theses.fr");
      links.appendChild(tf);
    }
    meta.appendChild(links);
    body.appendChild(meta);
    li.appendChild(body);
    return li;
  }

  function pageButton(label, page, o) {
    const b = button("pubx-page" + (o.cls ? " " + o.cls : ""), label);
    b.dataset.page = String(page);
    if (o.current) { b.setAttribute("aria-current", "page"); }
    if (o.disabled) { b.disabled = true; }
    if (o.aria) { b.setAttribute("aria-label", o.aria); }
    return b;
  }
  function renderPager(pages) {
    pager.textContent = "";
    pager.hidden = pages <= 1;
    if (pages <= 1) { return; }
    const p = state.page, around = CONFIG.pagesAround;
    pager.appendChild(pageButton("‹ Précédente", p - 1, { disabled: p === 1, cls: "pubx-page--step", aria: "Page précédente" }));
    const nums = el("span", "pubx-page-nums");
    let shown = [1, pages];
    for (let i = p - around; i <= p + around; i++) { if (i > 1 && i < pages) { shown.push(i); } }
    if (p - around === 3) { shown.push(2); }
    if (p + around === pages - 2) { shown.push(pages - 1); }
    shown = Array.from(new Set(shown)).sort((a, b) => a - b);
    shown.forEach((n, k) => {
      if (k && n > shown[k - 1] + 1) { nums.appendChild(el("span", "pubx-gap", "…")); }
      nums.appendChild(pageButton(String(n), n, { current: n === p, aria: "Page " + n + (n === p ? ", page actuelle" : "") }));
    });
    pager.appendChild(nums);
    pager.appendChild(el("span", "pubx-page-of", p + " / " + pages));
    pager.appendChild(pageButton("Suivante ›", p + 1, { disabled: p === pages, cls: "pubx-page--step", aria: "Page suivante" }));
  }

  function render(push) {
    const w = words();
    current = sorted(theses.filter((t) => passes(t, null, w)));
    const pages = Math.max(1, Math.ceil(current.length / state.n));
    state.page = Math.min(state.page, pages);
    counts(w);
    pills();
    list.textContent = "";
    const start = (state.page - 1) * state.n;
    const frag = document.createDocumentFragment();
    current.slice(start, start + state.n).forEach((t) => frag.appendChild(card(t, w)));
    list.appendChild(frag);
    if (!current.length) {
      const none = el("li", "pubx-empty");
      none.appendChild(el("strong", "", "Aucune thèse ne correspond à ces critères."));
      const reset = button("pubx-linkbtn", "Réinitialiser les filtres");
      reset.addEventListener("click", () => { state = defaults(); changed(); });
      none.appendChild(reset);
      list.appendChild(none);
    }
    renderPager(pages);
    status.textContent = "";
    status.appendChild(el("strong", "pubx-status-n", String(current.length)));
    status.appendChild(document.createTextNode(current.length > 1 ? " thèses" : " thèse"));
    if (current.length !== theses.length) { status.appendChild(el("span", "pubx-status-of", " sur " + theses.length)); }
    if (current.length > state.n) {
      status.appendChild(el("span", "pubx-status-page", (start + 1) + "–" + Math.min(start + state.n, current.length) + " · page " + state.page + " sur " + pages));
    }
    writeAddress(push);
    const ids = new Set(current.map((t) => t.id));
    listeners.forEach((f) => f((id) => ids.has(id)));
  }

  function exportCSV() {
    const cell = (v) => { v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const rows = [["Doctorant", "Titre", "Statut", "Première inscription", "Soutenance", "Direction", "Équipe", "Établissement", "theses.fr"]];
    current.forEach((t) => rows.push([t.nomComplet, t.titre, t.statut, t.inscription, t.soutenance, t.directeurs.map((d) => d[0]).join(", "),
      t.equipe || "", t.etablissement, t.url]));
    download("theses-umrs1144-" + new Date().toISOString().slice(0, 10) + ".csv",
      "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n"), "text/csv;charset=utf-8");
  }

  // ---- the ribbon follows the page (same behaviour as publications.html) ----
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
    /** From the timeline: show one thesis in the list. */
    show(t) {
      state = defaults();
      state.q = t.prenom + " " + t.nom;
      changed();
      root.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      const card = document.getElementById("these-" + t.id);
      if (card) { card.classList.add("is-picked"); setTimeout(() => card.classList.remove("is-picked"), 2400); }
    },
    start() {
      const startHash = location.hash;
      state = readAddress();
      build();
      sync();
      top.hidden = false;
      rail.hidden = false;
      perPage.hidden = false;
      root.querySelector(".thx-fallback").hidden = true;
      root.classList.add("is-ready");
      const up = el("p", "pubfeed-updated pubx-updated", "Soutenances confirmées par l’unité et registre theses.fr (ABES). Registre actualisé le " +
        (updated ? updated.slice(8, 10) + "/" + updated.slice(5, 7) + "/" + updated.slice(0, 4) : "") + ".");
      root.querySelector(".pubx-main").insertBefore(up, root.querySelector(".pubx-method"));
      render(false);
      followRail();
      if (/^#(equipe-[1-5]|theses-en-cours|theses-soutenues)$/.test(startHash)) { root.scrollIntoView({ block: "start" }); }
      addEventListener("popstate", () => { state = readAddress(); sync(); render(false); });
    },
  };
}
