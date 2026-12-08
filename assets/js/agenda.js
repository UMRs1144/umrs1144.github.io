// The events are listed in agenda-data.js (shared with theses.js).
import { events } from "./agenda-data.js?v=2";

const english = document.documentElement.lang === "en";
const locale = english ? "en-GB" : "fr-FR";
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
    const [date, name, topic, room, translation] = event;
    const day = new Date(date.slice(0, 10) + "T12:00:00Z");
    field("folio").textContent = String(day.getUTCDate()).padStart(2, "0");
    field("shortmonth").textContent = day.toLocaleDateString(locale, {month:"short", timeZone:"UTC"});
    field("month").textContent = day.toLocaleDateString(locale, {month:"long", year:"numeric", timeZone:"UTC"});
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
    field("when").textContent = day.toLocaleDateString(locale, {weekday:"long", day:"numeric", month:"long", timeZone:"UTC"}) + " · " + (english ? date.slice(11,16) + " (Paris)" : date.slice(11,16).replace(":", " h "));
    field("when").dateTime = date;
    field("name").textContent = english && translation ? translation[0] : name;
    field("topic").textContent = english && translation ? translation[1] : topic;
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
  field("pause").textContent = paused ? (english ? "Resume" : "Reprendre") : "Pause";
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
