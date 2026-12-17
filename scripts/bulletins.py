"""Generate bilingual, source-only news briefs. No calls to external services."""
from collections import defaultdict
from html import escape
import re
import unicodedata

import english
from publication_html import archive_path


def fold(value):
    simple = unicodedata.normalize("NFKD", value.casefold()).encode("ascii", "ignore").decode()
    return " ".join(re.findall("[a-z0-9]+", simple))


def automatic(manual, articles, theses, sessions, today):
    stories = []
    replaced = {n.get("remplace") for n in manual}
    texts = [fold(" ".join(n.get(k, "") for k in ("titre", "resume", "corps"))) for n in manual]

    def add(key, day, category, titles, summaries, bodies, teams=(), event=False):
        if key in replaced or day > today or any(fold(titles[0]) in text for text in texts):
            return
        group = [str(n) for n in sorted(set(teams)) if n]
        stories.append(dict(id=key, date=day, date_fr="/".join(day.split("-")[::-1]), date_publication="",
                            date_evenement=day if event else "", evenement=event, auto=True, categorie=category,
                            titre=titles[0], titre_en=titles[1], resume=summaries[0], resume_en=summaries[1],
                            corps_html=bodies[0], html_en=bodies[1], groupes=group,
                            equipe=group[0] if len(group) == 1 else ""))

    months = defaultdict(lambda: defaultdict(list))
    for paper in articles:
        day = paper["date"]
        if not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])(?:-[0-9]{2})?", day) or day < "2014" or day > today:
            continue
        if paper["retire"] or paper.get("profil_uniquement"):
            continue
        for number in paper["equipes"]:
            months[day[:7]][number].append(paper)
    for month, groups in months.items():
        bodies, titles, summaries = [], [], []
        for en in (False, True):
            team = "Team " if en else "Équipe "
            label = ("Monthly publications" if en else "Publications du mois") + " · " + month
            titles.append(label)
            summaries.append(label + " · " + " · ".join(f"{team}{n} ({len(groups[n])})" for n in sorted(groups)))
            blocks = []
            for n in sorted(groups):
                links = []
                for p in groups[n]:
                    href = archive_path(month[:4], en) + "#" + p["ancre"]
                    links.append(f'<li><a href="{href}">{escape(p["titre"])}</a> · {escape(p["revue"] or p["revue_abr"])} · {p["date"]}</li>')
                blocks.append(f'<h2 id="team-{n}">{team}{n}</h2><ul>{"".join(links)}</ul>')
            bodies.append("".join(blocks))
        add("publications-" + month, month, "Publications du mois", titles, summaries, bodies, groups)

    for t in (theses or {}).get("theses", []):
        day = t["soutenance"]
        if t["statut"] != "soutenue" or not day or day < "2014" or day > today:
            continue
        name = (t["prenom"] + " " + t["nom"]).strip()
        if any("soutenance" in text and fold(name) in text for text in texts):
            continue
        titles = ["Soutenance de " + name, "PhD defence · " + name]
        bodies = [f'<p lang="{english.thesis_lang(t["titre"])}">{escape(t["titre"])}</p>'
                  f'<p><a href="{escape(t["url"]) if day < "2019" and t.get("url") else page + ".html#notice-" + t["id"]}">{label}</a></p>'
                  for page, label in (("theses", "Registre des thèses"), ("phd", "Thesis register"))]
        add("soutenance-" + t["id"].lower(), day, "Soutenance", titles,
            [title + " · " + t["titre"] for title in titles], bodies, [t["equipe"]], True)

    for stamp, title, subject, place, *translation in sessions:
        if not fold(title).startswith("seminaire") or not translation or stamp[:10] > today:
            continue
        if any(fold(subject) and fold(subject) in text for text in texts):
            continue
        other, topic, *venue = translation[0]
        anchor = "session-" + stamp[:16].replace(":", "")
        bodies = [f'<p>{escape(topic_text)}</p><p>{stamp[11:16]} · {escape(room)}</p>'
                  f'<a href="{page}.html#{anchor}">{label}</a>'
                  for topic_text, room, page, label in ((subject, place, "seminaires", "Agenda"),
                                                        (topic, venue[0] if venue else place, "seminars", "Calendar"))]
        add("seminaire-" + anchor[8:].lower(), stamp[:10], "Séminaire", [title, other],
            [title + " · " + subject, other + " · " + topic], bodies, event=True)
    return stories


def groups(n):
    return n.get("groupes") or ([n["equipe"]] if n.get("equipe") else [])


def badge(n, en):
    if not n.get("auto"):
        return ""
    return '<span class="auto-note">' + ("Automatically generated" if en else "Généré automatiquement") + "</span>"


def visual(category, sprite):
    icon = {"Résultats": "scope", "Publications et médias": "book", "Vie de l’unité": "teams",
            "Vie du laboratoire": "lab", "Séminaire": "calendar", "Soutenance": "degree",
            "Congrès scientifiques": "network", "Prix et distinctions": "diploma", "Hommage": "garden",
            "Appels d’offres": "clipboard", "Publications du mois": "chart", "Offre de stage": "join",
            "Annonce": "news"}[category]
    shape = re.search(f'<symbol id="{icon}"[^>]*>(.*?)</symbol>', sprite, re.S)[1]
    drawing = f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
<rect width="600" height="360" fill="#432637"/>
<g fill="none" stroke="#f7debf"><circle cx="300" cy="180" r="127"/><circle cx="300" cy="180" r="157" stroke-dasharray="2 8"/>
<path d="M0 180h173m254 0h173"/></g>
<g transform="translate(192 72) scale(9)" fill="none" stroke="#f7debf" color="#f7debf" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.1">{shape}</g>
</svg>'''
    return "assets/actualites/" + icon + ".svg", drawing
