"use strict";

const reveal = document.querySelector("#network-reveal");
reveal.hidden = false;
reveal.addEventListener("click", () => {
  const address = ["ali.goumane", "u-paris.fr"].join("@");
  const link = document.createElement("a");
  link.href = "mailto:" + address;
  link.textContent = address;
  document.querySelector("#network-contact").append(link);
  reveal.hidden = true;
  link.focus();
}, { once: true });
