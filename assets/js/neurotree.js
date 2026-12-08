// The names remain ordinary links. Draw only the relationships present in the source.
(() => {
  const dialog = document.getElementById("neurotree");
  const link = document.querySelector(".nt-launch");
  if (!link || !dialog || typeof dialog.showModal !== "function") return;
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = link.className;
  trigger.title = link.title;
  trigger.setAttribute("aria-label", link.getAttribute("aria-label"));
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", dialog.id);
  trigger.setAttribute("aria-expanded", "false");
  trigger.append(...link.childNodes);
  link.replaceWith(trigger);
  const sprigs = Array.from(dialog.querySelectorAll(".nt-specimen"));
  const limbs = dialog.querySelectorAll(".nt-limb");
  const name = dialog.querySelector(".nt-selected-name");
  const detail = dialog.querySelector(".nt-selected-detail");
  let selected = 0;

  const plate = dialog.querySelector(".nt-plate");
  const zoom = dialog.querySelector(".nt-zoom");

  const drawing = plate?.querySelector(".nt-botany");
  const callouts = plate ? Array.from(plate.querySelectorAll(".nt-callout")) : [];
  const svgNS = "http://www.w3.org/2000/svg";
  const measure = document.createElement("canvas").getContext("2d");
  let lastWidth = 0;

  function wrapName(name, maxWidth) {
    const lines = [];
    let line = "";
    for (const word of name.split(/\s+/)) {
      if (line && measure.measureText(line + " " + word).width > maxWidth) {
        lines.push(line);
        line = "";
      }
      if (measure.measureText(word).width > maxWidth) {
        for (const letter of word) {
          if (line && measure.measureText(line + letter).width > maxWidth) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      } else {
        line = line ? line + " " + word : word;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function annotate(force = false) {
    if (!drawing || !dialog.open) return;
    const width = Math.round(drawing.getBoundingClientRect().width);
    if (!width || (!force && width === lastWidth)) return;
    lastWidth = width;
    const small = width < 510;
    const font = small ? 13 : 15;
    const lineHeight = font * 1.18;
    const rail = Math.min(179, width * (small ? .31 : .235));
    const gap = small ? 8 : 9;
    const nodes = sprigs.map((sprig, i) => ({
      i, x: Number(sprig.dataset.x), y: Number(sprig.dataset.y), name: sprig.dataset.name
    }));
    measure.font = "500 " + font + "px " + getComputedStyle(drawing).getPropertyValue("--serif");
    const sides = [[], []];
    [...nodes].sort((a,b) => a.x-b.x).forEach((node, i) => {
      node.lines = wrapName(node.name, rail - 8);
      node.h = node.lines.length * lineHeight;
      sides[i < Math.floor(nodes.length / 2) ? 0 : 1].push(node);
    });

    const furthest = Math.max(175, ...nodes.map(node => Math.abs(node.x - 380) + 32));
    const sx = Math.min(1.05, (width - 1.55 * rail) / (2 * furthest));
    const required = Math.max(...sides.map(side => side.reduce((v, n) => v+n.h+gap, 0)));
    const canopy = Math.max(required+18, small ? 148 : 215, sx * 283);
    const sy = Math.min(canopy / 275, sx * (small ? 2.85 : 1.8));
    const center = width/2;
    const base = (canopy + 272*sy)/2;
    const yOffset = base - 282*sy;
    const xOffset = center - 380*sx;
    const height = Math.ceil(Math.max(canopy, base + 135*sx) + 6);
    drawing.setAttribute("viewBox", "0 0 " + width + " " + height);
    drawing.style.height = height + "px";
    drawing.style.setProperty("--nt-label-size", font + "px");
    drawing.querySelector(".nt-illustration").setAttribute("transform",
      "translate(" + xOffset + " " + yOffset + ") scale(" + sx + " " + sy + ")");
    drawing.querySelector(".nt-ground").setAttribute("transform",
      "translate(0 282) scale(1 " + (sx/sy) + ") translate(0 -282)");
    drawing.style.setProperty("--nt-leaf-optics", Math.min(1, sx/sy*1.3));
    for (const [side, list] of sides.entries()) {
      list.sort((a,b) => a.y-b.y || (side ? b.x-a.x : a.x-b.x));
      let cursor = 6;
      for (const n of list) {
        n.top = Math.max(cursor, yOffset+n.y*sy-n.h/2);
        cursor = n.top+n.h+gap;
      }
      cursor = canopy;
      for (const n of [...list].reverse()) {
        n.top = Math.min(n.top, cursor-n.h);
        cursor = n.top-gap;
      }
      for (const n of list) {
        const group = callouts[n.i];
        const text = group.querySelector("text");
        const anchor = side ? width-3 : 3;
        const x = xOffset+n.x*sx, y = yOffset+n.y*sy;
        const middle = n.top+n.h/2;
        text.setAttribute("text-anchor", side ? "end" : "start");
        const spans = n.lines.map((value, row) => {
          const span = document.createElementNS(svgNS, "tspan");
          span.setAttribute("x", anchor);
          span.setAttribute("y", n.top + font + row*lineHeight);
          span.textContent = value;
          return span;
        });
        text.replaceChildren(...spans);
        const length = Math.max(...n.lines.map(line => measure.measureText(line).width));
        const start = side ? width-length-8 : length+8;
        const elbow = side ? Math.max(x+4, width-rail-7) : Math.min(x-4, rail+7);
        group.querySelector("path").setAttribute("d",
          "M"+start+" "+middle+" L"+elbow+" "+middle+" Q"+(x+elbow)/2+" "+middle+" "+x+" "+y);
      }
    }
  }


  function select(index, focus = false) {
    selected = (index + sprigs.length) % sprigs.length;
    const sprig = sprigs[selected];
    const branch = new Set();
    for (let ancestor = sprig; ancestor; ancestor = sprigs[ancestor.dataset.parent]) {
      branch.add(Number(ancestor.dataset.index));
    }
    sprigs.forEach((other, i) => {
      other.setAttribute("aria-pressed", String(i === selected));
      other.setAttribute("tabindex", i === selected ? "0" : "-1");
      callouts[i].classList.toggle("is-selected", i === selected);
      limbs[i].classList.toggle("is-lineage", branch.has(i));
    });
    name.textContent = sprig.dataset.name;
    name.href = sprig.dataset.url;
    detail.textContent = "Génération " + sprig.dataset.level + " · Encadrement de " + sprig.dataset.child;
    if (focus) sprig.focus({preventScroll: true});
    if (plate.classList.contains("is-zoomed")) {
      sprig.scrollIntoView({block: "nearest", inline: "nearest"});
    }
  }

  for (const sprig of sprigs) {
    const index = Number(sprig.dataset.index);
    sprig.addEventListener("click", () => select(index));
    sprig.addEventListener("keydown", event => {
      const shifts = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1};
      if (event.key in shifts) {
        event.preventDefault();
        select(index + shifts[event.key], true);
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        select(index);
      }
    });
  }
  for (const button of dialog.querySelectorAll("[data-step]")) {
    button.addEventListener("click", () => select(selected + Number(button.dataset.step)));
  }
  callouts.forEach((group, i) => group.addEventListener("click", () => select(i)));
  if (drawing && window.ResizeObserver) new ResizeObserver(() => annotate()).observe(drawing);
  if (drawing && document.fonts) document.fonts.ready.then(() => annotate(true));
  if (zoom) {
    zoom.addEventListener("click", () => {
      const enlarged = plate.classList.toggle("is-zoomed");
      zoom.setAttribute("aria-pressed", String(enlarged));
      const label = enlarged ? "Revoir l’arbre entier" : "Agrandir le dessin";
      zoom.setAttribute("aria-label", label);
      zoom.title = label;
      annotate(true);
      if (enlarged) sprigs[selected].scrollIntoView({block: "nearest", inline: "nearest"});
      else plate.querySelector(".nt-canvas").scrollTo(0, 0);
    });
  }
  if (sprigs.length) select(0);

  trigger.addEventListener("click", () => {
    dialog.showModal();
    annotate(true);
    trigger.setAttribute("aria-expanded", "true");
  });
  dialog.addEventListener("close", () => {
    trigger.setAttribute("aria-expanded", "false");
    trigger.focus({preventScroll: true});
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
})();
