/* Filter all years locally. Clearing the search restores the reader's open years. */
const filter = document.querySelector(".works-filter");
if (filter) {
  const en = document.documentElement.lang === "en";
  const input = filter.querySelector("input");
  const count = filter.querySelector('[role="status"]');
  const normalise = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const years = Array.from(document.querySelectorAll(".works-year"), group => ({
    group,
    rows: Array.from(group.querySelectorAll("li"), row => ({
      row, text: normalise((row.dataset.dois || "") + " " + group.querySelector("summary").firstChild.textContent + " " +
        Array.from(row.children, item => item.textContent).join(" "))
    }))
  }));
  let searching = false;
  filter.hidden = false;
  input.addEventListener("input", () => {
    const query = normalise(input.value.trim());
    let total = 0;
    for (const year of years) {
      if (!searching) year.wasOpen = year.group.open;
      let hits = 0;
      for (const {row, text} of year.rows) {
        row.hidden = !text.includes(query);
        if (!row.hidden) hits++;
      }
      total += hits;
      year.group.querySelector("small").textContent = hits + (en ? " reference" : " référence") + (hits === 1 ? "" : "s");
      year.group.hidden = !hits;
      year.group.open = query ? Boolean(hits) : year.wasOpen;
    }
    searching = Boolean(query);
    count.textContent = !query ? "" : total ? total + (en ? " result" : " résultat") + (total === 1 ? "" : "s") : en ? "No results" : "Aucun résultat";
  });
}
