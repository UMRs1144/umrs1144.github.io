// The names remain ordinary links. Draw only the relationships present in the source.
(() => {
  const plate = document.querySelector(".nt-drawing");
  if (!plate || !window.ResizeObserver) return;
  const layer = plate.querySelector(".nt-branches");
  const root = plate.querySelector(".nt-root svg");
  const buds = plate.querySelectorAll(".nt-bud");
  if (!buds.length) return;
  plate.classList.add("nt-connected");

  function draw() {
    const board = plate.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    const wide = getComputedStyle(plate).display === "grid";
    const x = (wide ? origin.right : origin.left + origin.width / 2) - board.left;
    const y = (wide ? origin.top + origin.height / 2 : origin.bottom) - board.top;
    const paths = document.createDocumentFragment();
    for (const bud of buds) {
      const bounds = bud.getBoundingClientRect();
      const endX = bounds.left + bounds.width / 2 - board.left;
      const endY = bounds.top + bounds.height / 2 - board.top;
      const dx = endX - x;
      const dy = endY - y;
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const startY = !wide && endY < y ? origin.top - board.top : y;
      const bend = wide ? x + dx * .48 : x;
      path.setAttribute("d", `M${x},${startY} C${bend},${startY + (wide ? 0 : dy * .65)} ${endX - dx * .38},${endY} ${endX},${endY}`);
      if (bud.closest(".nt-collaborators")) path.classList.add("nt-collaboration");
      paths.appendChild(path);
    }
    layer.replaceChildren(paths);
  }

  new ResizeObserver(draw).observe(plate);
  if (document.fonts) document.fonts.ready.then(draw);
  draw();
})();
