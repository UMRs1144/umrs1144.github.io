(() => {
  const en = document.documentElement.lang === "en";
  const filters = document.getElementById("news-filters");
  const controls = Array.from(filters.querySelectorAll("select"));
  const rows = Array.from(document.querySelectorAll(".news-year article"));
  const years = Array.from(document.querySelectorAll(".news-year"));
  const pager = document.getElementById("story-pager");
  const [back, next] = pager.querySelectorAll("button");
  const count = document.getElementById("news-count");
  const language = document.querySelector("a.lang");
  const pageSize = 12;
  let page = 1;
  function show(read = false, scroll = false) {
    const url = new URL(location.href);
    const target = read && document.getElementById(url.hash.slice(1));
    if (read) {
      for (const select of controls) {
        select.value = url.searchParams.get(select.name) || "";
        if (select.selectedIndex < 0 || target) select.selectedIndex = 0;
      }
      page = Number.parseInt(url.searchParams.get("page"), 10) || 1;
    } else url.hash = "";
    const [category, team, year] = controls.map(c => c.value);
    const found = rows.filter(row => (!category || row.dataset.categorie === category) &&
      (!team || row.dataset.equipe.split(" ").includes(team)) && (!year || row.closest("section").id === "year-" + year));
    const total = Math.ceil(found.length / pageSize);
    if (target) {
      const row = target.matches(".news-year") ? target.querySelector("article") : target;
      page = Math.floor(found.indexOf(row) / pageSize) + 1;
      if (target.closest(".funding-notes")) target.closest(".funding-notes").open = true;
    }
    page = Math.max(1, Math.min(total, page));
    const visible = new Set(found.slice((page - 1) * pageSize, page * pageSize));
    for (const row of rows) row.hidden = !visible.has(row);
    for (const group of years) group.hidden = !group.querySelector("article:not([hidden])");
    pager.hidden = total < 2;
    back.disabled = page === 1;
    next.disabled = page >= total;
    pager.querySelector("span").textContent = page + " / " + total;
    count.textContent = found.length + (en ? (found.length === 1 ? " story" : " stories") : (found.length > 1 ? " actualités" : " actualité"));
    for (const c of controls) {
      if (c.value) url.searchParams.set(c.name, c.value);
      else url.searchParams.delete(c.name);
    }
    if (page > 1) url.searchParams.set("page", page);
    else url.searchParams.delete("page");
    if (language) language.search = url.search;
    history.replaceState(null, "", url);
    const agenda = document.getElementById("agenda-actualites");
    if (agenda) agenda.hidden = Boolean(category || team || year || page > 1);
    if (target || scroll) (target || count).scrollIntoView({block: "start", behavior: "instant"});
  }
  filters.hidden = false;
  document.querySelector(".year-jump").hidden = true;
  filters.onchange = () => { page = 1; show(); };
  filters.querySelector("button").onclick = () => {
    for (const select of controls) select.selectedIndex = 0;
    page = 1;
    show();
  };
  back.onclick = () => { page--; show(false, true); };
  next.onclick = () => { page++; show(false, true); };
  window.addEventListener("hashchange", () => show(true));
  show(true);
})();
