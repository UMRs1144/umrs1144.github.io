"use strict";
const tools = document.getElementById("phd-tools");
const query = document.getElementById("phd-search");
const team = document.getElementById("phd-team");
const theses = document.querySelectorAll(".these-list > li");
const fold = value => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
tools.hidden = false;
tools.addEventListener("input", () => {
  const words = fold(query.value).trim().split(/\s+/);
  let count = 0;
  theses.forEach(row => {
    const text = fold(row.textContent);
    row.hidden = (team.value && !row.querySelector(".team-chip.t" + team.value)) || !words.every(w => text.includes(w));
    if (!row.hidden) count++;
  });
  document.getElementById("phd-results").textContent = count + (count === 1 ? " thesis" : " theses");
});
