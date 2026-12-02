// Dates include the Paris offset so expiry is correct in every visitor's time zone.
const events = [
  ["2026-12-02T14:00:00+01:00", "Séminaire interdisciplinaire de l’Initiative Alimentation", "Recyclage et économies circulaires. Sur inscription, de 14 h à 16 h.", "Campus Pierre et Marie Curie, salle C404, Sorbonne Université"],
  ["2026-12-02T14:30:00+01:00", "Soutenance de Pauline Thiebot", "Identifier les profils de consommation de cannabinoïdes par une approche toxicologique métabolomique.", "Salle des ACIP, Faculté de pharmacie de Paris"],
  ["2026-12-03T11:30:00+01:00", "Séminaire NeuroSU avec Anne-Claire Compagnion", "The impact of neurodegeneration-associated genes on microglial function during brain development", "Salle C404, Sorbonne Université"],
  ["2026-12-04T11:00:00+01:00", "Séminaire avec Arsen Arakelyan", "Genomic bioinformatics of ageing-associated diseases", "Salle B501, Sorbonne Université"],
  ["2026-12-04T14:00:00+01:00", "Soutenance de Johanna Thurin", "Comment les régulateurs de l’humeur agissent-ils sur le maintien des télomères dans le trouble bipolaire ?", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-09T11:00:00+01:00", "Séminaire d’épigénétique avec Pierre Chymkowitch", "SUMOylation controls fat accumulation and adipocyte identity by maintaining the stem cell epigenetic landscape", "Salle François Jacob, bâtiment Buffon, 15 rue Hélène Brion, Paris"],
  ["2026-12-10T14:30:00+01:00", "Séminaire de l’Institut Jacques Monod avec Xavier Darzacq", "Live cell Biochemistry, studying the interactions governing transcription using single molecule microscopy", "Salle François Jacob, Institut Jacques Monod"],
  ["2026-12-10T15:00:00+01:00", "Séminaire avec Mehdi Khamassi", "Autonomy in humans, AI systems, and their interactions", "Salle B501, Sorbonne Université"],
  ["2026-12-15T09:00:00+01:00", "Soutenance de Vincent Hennion", "Étude des effets épigénétiques associés à l’exposition aux traitements régulateurs de l’humeur.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-15T12:00:00+01:00", "Séminaire Dev2A avec Susan Liao", "“Write-read-analyze” (WRA): interpretable AI approaches for RNA biology", "Auditorium C707, 9 quai Saint-Bernard, Paris"],
  ["2026-12-15T14:30:00+01:00", "Soutenance de Margot Chouchana", "Comparer la sévérité du trouble de l’usage de cocaïne chez les consommateurs de cocaïne et de crack.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-16T14:00:00+01:00", "Soutenance de Clément Aveneau", "Explorer les liens entre les conformations de l’α-synucléine et la diversité des manifestations cliniques de la maladie à corps de Lewy.", "Salle Bolet, Faculté de pharmacie de Paris"],
  ["2026-12-16T14:30:00+01:00", "Séminaire annuel de Cochrane France", "Avancées méthodologiques dans les revues systématiques et les méta-analyses. De 14 h 30 à 17 h.", "En ligne, sur inscription"],
  ["2026-12-17T16:00:00+01:00", "Soutenance de Perla Sader", "Des neuropathies périphériques induites par les traitements anticancéreux à la sécurité des gabapentinoïdes.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2027-01-26T14:30:00+01:00", "Réunion de l’équipe 2 de l’UMR-S 1144", "Accueil des étudiants de master 2. Réunion interne.", "Faculté de pharmacie de Paris"]
];

const panel = document.querySelector(".defense-agenda");
const field = name => panel.querySelector("[data-agenda=" + name + "]");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let paused = reduced.matches;
let selected;
let nextRotation = 0;

// Refresh the eligible events even when rotation is paused or the tab was asleep.
function render(step = 0) {
  const now = Date.now();
  const upcoming = events.filter(([date]) => Date.parse(date) > now)
    .sort(([a], [b]) => a.localeCompare(b));
  panel.hidden = !upcoming.length;
  if (panel.hidden) return;
  const previous = upcoming.indexOf(selected);
  const index = previous < 0 ? 0 : (previous + step + upcoming.length) % upcoming.length;
  const event = upcoming[index];
  if (event !== selected) {
    selected = event;
    const [date, name, topic, room] = event;
    const day = new Date(date.slice(0, 10) + "T12:00:00Z");
    field("folio").textContent = String(day.getUTCDate()).padStart(2, "0");
    field("shortmonth").textContent = day.toLocaleDateString("fr-FR", {month:"short", timeZone:"UTC"});
    field("month").textContent = day.toLocaleDateString("fr-FR", {month:"long", year:"numeric", timeZone:"UTC"});
    const first = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
    const total = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth()+1, 0)).getUTCDate();
    const marked = new Set(upcoming.filter(([start]) => start.startsWith(date.slice(0, 7)))
      .map(([start]) => Number(start.slice(8, 10))));
    field("days").replaceChildren();
    for (let n = 1; n <= total; n++) {
      const cell = document.createElement("span");
      cell.textContent = n;
      if (n === 1) cell.style.gridColumnStart = (first.getUTCDay()+6)%7+1;
      cell.classList.toggle("marked", marked.has(n));
      cell.classList.toggle("selected", n === day.getUTCDate());
      field("days").append(cell);
    }
    field("when").textContent = day.toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long", timeZone:"UTC"}) + " · " + date.slice(11,16).replace(":", " h ");
    field("when").dateTime = date;
    field("name").textContent = name;
    field("topic").textContent = topic;
    field("room").textContent = room;
    field("count").textContent = (index+1) + " / " + upcoming.length;
    if (!reduced.matches) {
      // Move the card in the direction of travel and turn the printed date into view.
      field("bubble").getAnimations().forEach(animation => animation.cancel());
      field("bubble").animate([
        {opacity:0.65, transform:`translateX(${step < 0 ? -16 : 16}px)`},
        {opacity:1, transform:"translateX(0)"}
      ], {duration:460, easing:"cubic-bezier(.2,.8,.2,1)"});
      field("folio").animate([
        {transform:"perspective(240px) rotateX(-65deg)"},
        {transform:"perspective(240px) rotateX(0)"}
      ], {duration:550, easing:"ease-out"});
    }
  }
  field("controls").hidden = upcoming.length < 2;
  field("pause").textContent = paused ? "Reprendre" : "Pause";
  nextRotation = now + 9000;
}

for (const [action, step] of [["prev",-1],["next",1]]) {
  field(action).onclick = () => { paused = true; render(step); };
}
field("pause").onclick = () => { paused = !paused; render(); };
reduced.addEventListener("change", () => { paused = reduced.matches; render(); });
render();
setInterval(() => {
  if (document.hidden || panel.hidden) return;
  if (Date.parse(selected[0]) <= Date.now()) render();
  else if (!paused && !panel.matches(":hover") && Date.now() >= nextRotation) render(1);
}, 1000);
