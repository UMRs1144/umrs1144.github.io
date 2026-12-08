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

  function arrangeLeaves(force = false) {
    if (!drawing || !dialog.open) return;
    const width = Math.round(drawing.getBoundingClientRect().width);
    if (!width || (!force && width === lastWidth)) return;
    lastWidth = width;
    const small = width < 560;
    const font = small ? (width < 350 ? 15 : 16) : 20;
    const gap = small ? 8 : 18;
    const padding = small ? 4 : 20;
    const usable = width - 2 * padding;
    const columns = Math.max(1, Math.floor((usable + gap) / ((small ? 138 : 189) + gap)));
    measure.font = "600 " + font + "px " + getComputedStyle(drawing).getPropertyValue("--serif");
    drawing.style.setProperty("--nt-label-size", font + "px");
    const nodes = sprigs.map((element, i) => ({
      element, i, level: Number(element.dataset.level), name: element.dataset.name,
      parent: element.dataset.parent === "" ? null : Number(element.dataset.parent)
    }));
    const depth = Math.max(...nodes.map(n => n.level));
    let top = small ? 14 : 24;
    for (let level = depth; level >= 1; level--) {
      const tier = nodes.filter(n => n.level === level);
      const cols = Math.min(tier.length, columns);
      const lanes = Array.from({length: cols}, () => []);
      const slot = usable / cols;
      tier.forEach((node, i) => {
        const column = Math.floor(i * cols / tier.length);
        const maxWidth = Math.min(slot - gap, small ? 235 : 318);
        node.lines = wrapName(node.name, maxWidth * .66);
        const longest = Math.max(...node.lines.map(line => measure.measureText(line).width));
        node.w = Math.min(maxWidth, Math.max(small ? 128 : 175, longest / .66 + 5));
        node.h = Math.max(small ? 68 : 87, node.w * .41, node.lines.length * font * 1.22 + font * 1.95);
        node.x = padding + slot * (column + .5);
        if (cols === 1) {
          const sway = Math.min(usable * .17, (usable - node.w) * .42);
          node.x += (level % 2 === 1 ? 1 : -1) * sway;
        }
        node.side = node.x < width/2 ? -1 : 1;
        lanes[column].push(node);
      });
      const rows = Math.max(...lanes.map(lane => lane.length));
      for (let row = 0; row < rows; row++) {
        const band = lanes.map(lane => lane[row]).filter(Boolean);
        const height = Math.max(...band.map(node => node.h));
        for (const node of band) {
          const stagger = (node.i % 3 - 1) * (small ? 3 : 7);
          node.y = top + height/2 + stagger;
          node.tilt = -node.side * (node.i % 2 === 0 ? 7 : 4);
        }
        top += height + (small ? 10 : 16);
      }
      top += small ? 12 : 23;
    }

    const fork = {x: width / 2, y: top + (small ? 14 : 21)};
    const rootScale = small ? .73 : .98;
    const height = Math.ceil(fork.y + 131 * rootScale);
    drawing.setAttribute("viewBox", "0 0 " + width + " " + height);
    drawing.style.height = height + "px";
    drawing.querySelector(".nt-ground").setAttribute("transform",
      "translate(" + fork.x + " " + fork.y + ") scale(" + rootScale + ") translate(-379 -282)");

    for (const node of nodes) {
      const angle = node.tilt * Math.PI / 180;
      const baseX = -node.side * node.w/2;
      const baseY = node.h * .04;
      node.stem = {
        x: node.x + baseX * Math.cos(angle) - baseY * Math.sin(angle),
        y: node.y + baseX * Math.sin(angle) + baseY * Math.cos(angle)
      };
      node.joint = {x: node.stem.x - node.side * (small ? 4 : 9), y: node.stem.y + (small ? 9 : 15)};
      const origin = node.parent === null ? fork : nodes[node.parent].joint;
      const tip = node.joint;
      const rise = origin.y - tip.y;
      const bend = (tip.x - origin.x) * .25;
      limbs[node.i].setAttribute("d", "M"+origin.x+" "+origin.y+" C"+(origin.x+bend)+" "+(origin.y-rise*.57)
        +" "+(tip.x-node.side*6)+" "+(tip.y+rise*.22)+" "+tip.x+" "+tip.y
        +" Q"+tip.x+" "+(tip.y-5)+" "+node.stem.x+" "+node.stem.y);
      node.element.setAttribute("transform", "translate("+node.x+" "+node.y+")");
      node.element.querySelector(".nt-leaf-shape").setAttribute("transform",
        "rotate("+node.tilt+") scale("+(node.side*node.w/200)+" "+(node.h/100)+")");
      const lineHeight = font * 1.14;
      const spans = node.lines.map((line, row) => {
        const span = document.createElementNS(svgNS, "tspan");
        span.setAttribute("x", 0);
        span.setAttribute("y", font*.29 + (row-(node.lines.length-1)/2)*lineHeight);
        span.textContent = line;
        return span;
      });
      node.element.querySelector(".nt-leaf-name").replaceChildren(...spans);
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
  if (drawing && window.ResizeObserver) new ResizeObserver(() => arrangeLeaves()).observe(drawing);
  if (drawing && document.fonts) document.fonts.ready.then(() => arrangeLeaves(true));
  if (zoom) {
    zoom.addEventListener("click", () => {
      const enlarged = plate.classList.toggle("is-zoomed");
      zoom.setAttribute("aria-pressed", String(enlarged));
      const label = enlarged ? "Revoir l’arbre entier" : "Agrandir le dessin";
      zoom.setAttribute("aria-label", label);
      zoom.title = label;
      arrangeLeaves(true);
      if (enlarged) sprigs[selected].scrollIntoView({block: "nearest", inline: "nearest"});
      else plate.querySelector(".nt-canvas").scrollTo(0, 0);
    });
  }
  if (sprigs.length) select(0);

  trigger.addEventListener("click", () => {
    dialog.showModal();
    arrangeLeaves(true);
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
