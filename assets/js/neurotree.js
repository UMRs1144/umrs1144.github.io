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
  trigger.addEventListener("click", () => {
    dialog.showModal();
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
