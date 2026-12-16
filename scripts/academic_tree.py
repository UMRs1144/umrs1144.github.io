"""Render documented academic lineages on matched directory profiles."""
import html
import re
import unicodedata
from collections import defaultdict
from datetime import date
from urllib.parse import parse_qs, urlencode, urlsplit

from academic_tree_drawing import botanical_plate


def normalized_name(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value).casefold() if c.isalpha())


def tree_profile(url):
    """Normalize a public person or tree link to (discipline, stable person ID)."""
    if not isinstance(url, str):
        raise ValueError("Lien personnel AcademicTree invalide")
    parts = urlsplit(url)
    route = re.fullmatch(r"/([a-z][a-z0-9_-]*)/(?:peopleinfo|tree)\.php", parts.path)
    ids = parse_qs(parts.query).get("pid", [])
    if (parts.scheme != "https" or parts.netloc.lower() not in
            {"academictree.org", "www.academictree.org", "neurotree.org", "www.neurotree.org"}
            or not route or len(ids) != 1 or not re.fullmatch(r"[1-9][0-9]*", ids[0])):
        raise ValueError("Lien personnel AcademicTree invalide")
    return route[1], ids[0]


def tree_url(area, pid, host="academictree.org"):
    return f"https://{host}/{area}/tree.php?pid={pid}"


# A branch with three buds, shared by the profile action and the root of the drawing.
BRANCH = ('<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" '
          'stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">'
          '<path d="M6 21c2-4 4.2-6.6 6-10.8M9.2 16.2c4.2.2 6.4-1.3 8.2-3.8M10.7 13.2C8.7 12 7 10.2 6.8 7.4"/>'
          '<path d="M12 10.2c-.6-3.6 1.1-6.3 4.1-7.5.3 3.4-.7 6-4.1 7.5ZM17.4 12.4c.1-3 2-4.5 4.4-4.7-.1 2.7-1.6 4.6-4.4 4.7ZM6.8 7.4C4.2 7.4 2.9 5.8 2.5 3.6c2.6-.1 4.1 1.2 4.3 3.8Z"/></svg>')

GROUPS = (("mentors", "Encadrement reçu"), ("trainees", "Personnes encadrées"),
          ("collaborators", "Collaborations scientifiques"))
TRAINING = {"0": "Stage de recherche", "1": "Formation de troisième cycle",
            "2": "Postdoctorat", "3": "Recherche encadrée"}


def visible_mentors(people, levels=3):
    if levels == 0:
        return []
    return [{**p, "mentors": visible_mentors(p.get("mentors", []), levels - 1)} for p in people]


def ancestry_depth(people):
    return max((1 + ancestry_depth(p.get("mentors", [])) for p in people), default=0)


def person_url(person, area, host):
    return person.get("source") or tree_url(area, person["pid"], host)


def lineage_list(people, area, host, level=1):
    if not people:
        return ""
    items = []
    for person in people:
        url = person_url(person, area, host)
        notes = (person.get("training") or TRAINING.get(person.get("type")), person.get("institution"), person.get("year"))
        note = " · ".join(html.escape(v) for v in notes if v)
        number = ("I", "II", "III", "IV", "V", "VI")[level - 1] if level <= 6 else str(level)
        items.append(f'<li><div class="nt-node"><span class="nt-generation"><span class="visually-hidden">Génération {level}</span><span aria-hidden="true">{number}</span></span>'
                     f'<div><a href="{html.escape(url, quote=True)}">{html.escape(person["name"])}</a>'
                     + (f'<small>{note}</small>' if note else "") + "</div></div>"
                     + lineage_list(person.get("mentors", []), area, host, level + 1) + "</li>")
    return '<ul class="nt-lineage">' + "".join(items) + "</ul>"


def extend_at_limit(nodes, previous, levels):
    """Retain older branches only beyond the most recent source's depth limit."""
    by_pid = {p["pid"]: p for p in previous}
    merged = []
    for node in nodes:
        older = by_pid.get(node["pid"], {}).get("mentors", [])
        if levels == 1 and older and not node.get("mentors"):
            node = {**node, "mentors": older}
        elif levels > 1 and older and node.get("mentors"):
            node = {**node, "mentors": extend_at_limit(node["mentors"], older, levels - 1)}
        merged.append(node)
    return merged


def search_tree(name):
    query = urlencode({"searchname": name, "searchalltrees": 1})
    return "https://www.academictree.org/neurotree/peoplelist.php?" + query


def doctoral_students(entries, trainees, area, host):
    links = defaultdict(set)
    for person in trainees:
        links[normalized_name(person["name"])].add(tree_url(area, person["pid"], host))
    items = []
    for entry in sorted(entries, key=lambda p: normalized_name(p["name"])):
        name = html.escape(entry["name"])
        notice = html.escape(entry["source"], quote=True)
        if entry["member"]:
            target = "membres/" + html.escape(entry["member"], quote=True) + ".html"
            label = f'<a class="nt-student-name" href="{target}">{name}</a>'
        else:
            label = f'<span class="nt-student-name">{name}</span>'
        targets = links[normalized_name(entry["name"])]
        tree = next(iter(targets)) if len(targets) == 1 else None
        action = "Voir sur AcademicTree" if tree else "Rechercher sur AcademicTree"
        href = html.escape(tree or search_tree(entry["name"]), quote=True)
        items.append(f'<li>{label}<span class="nt-student-sources">'
                     f'<a href="{notice}">Notice de thèse {html.escape(entry["year"])}</a> · '
                     f'<a href="{href}" aria-label="{action} · {name}">{action}</a></span></li>')
    return (f'<details class="nt-index nt-students"><summary>Thèses encadrées ({len(items)})</summary>'
            f'<ul>{"".join(items)}</ul></details>')


def member_tree(member, profile, host, groups, attribution, doctoral=False, doctoral_mentors=()):
    area = profile[0] if profile else "neurotree"
    url = member["academic_tree_link"]
    mentors = visible_mentors(groups["mentors"])
    depth = ancestry_depth(mentors)
    name = html.escape(member["nom_complet"])
    parts = ['<dialog class="nt-modal" id="neurotree" aria-labelledby="nt-heading"><div class="nt-panel">',
             '<div class="nt-bar"><span>Généalogie académique</span>'
             '<form method="dialog"><button type="submit" class="nt-close" aria-label="Fermer l’arbre" autofocus>'
             '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" '
             'stroke="currentColor" stroke-width="1.6"><path d="m5 5 10 10M15 5 5 15"/></svg>'
             '</button></form></div>',
             f'<header class="nt-head">{BRANCH}<h2 id="nt-heading">{name}</h2></header>']
    if mentors:
        title = "Lignées doctorales" if doctoral else "Lignées d’encadrement"
        count = "1 génération" if depth == 1 else f"{depth} générations"
        parts.append(f'<section class="nt-atlas"><div class="nt-caption"><h3>{title}</h3><span>{count}</span></div>'
                     + botanical_plate(member, mentors, lambda p: person_url(p, area, host))
                     + '<details class="nt-index"><summary>Lire les noms par lignée</summary>'
                     + lineage_list(mentors, area, host) + "</details></section>")
    if doctoral_mentors:
        parts.append('<details class="nt-index"><summary>Direction de thèse selon l’Abes</summary>'
                     + lineage_list(doctoral_mentors, area, host) + "</details>")
    for kind, title in GROUPS[1:]:
        items = [f'<li><a href="{tree_url(area, p["pid"], host)}">{html.escape(p["name"])}</a></li>'
                 for p in groups.get(kind, [])]
        if items:
            parts.append(f'<section class="nt-related"><h3>{title}</h3><ul>{"".join(items)}</ul></section>')
    if member.get("doctoral_students"):
        parts.append(doctoral_students(member["doctoral_students"], groups.get("trainees", []), area, host))
    if not mentors and not doctoral:
        parts.append('<p class="nt-note">Aucun encadrant renseigné dans la source consultée.</p>')
    action = "Rechercher sur AcademicTree" if not profile else "Explorer l’arbre sur AcademicTree"
    parts.append(f'<footer class="nt-source"><a href="{html.escape(url, quote=True)}">{action} '
                 '<span aria-hidden="true">↗</span></a>'
                 f'<small>{attribution}</small></footer></div></dialog>')
    return "".join(parts)


def doctoral_tree(member, profile, mentors, host="", related=None, credit=""):
    member["academic_tree_label"] = "Généalogie académique"
    attribution = "Sources doctorales de l’Abes (theses.fr et Sudoc). Chaque lien d’encadrement est documenté par une notice de thèse."
    if credit:
        attribution += "<br>" + credit
    return member_tree(member, profile, host, {**(related or {}), "mentors": mentors}, attribution, doctoral=True)


def attach_trees(members, snapshot, verified=None, doctorates=None, students=None):
    verified = verified or {}
    export_date = date.fromisoformat(snapshot["date"])
    profiles = snapshot["profiles"]
    by_orcid = {p["orcid"]: (p["area"], pid) for pid, p in profiles.items() if p.get("orcid")}
    by_member = {p["member_id"]: (p["area"], pid) for pid, p in profiles.items() if p.get("member_id")}
    discoveries = {record["member_id"]: (pid, record) for pid, record in verified.items() if record.get("member_id")}
    assigned = {}
    for member in members:
        if students and member["id"] in students:
            member["doctoral_students"] = students[member["id"]]
        url = member.get("academic_tree_url")
        if url:
            try:
                profile = tree_profile(url)
            except (ValueError, TypeError) as error:
                raise ValueError(f'{member["id"]} : lien AcademicTree invalide') from error
        else:
            profile = by_orcid.get(member["orcid"]) or by_member.get(member["id"])
        if not profile and member["id"] in discoveries:
            pid, entry = discoveries[member["id"]]
            if normalized_name(entry["name"]) == normalized_name(member["nom_complet"]):
                url = tree_url("neurotree", pid, "www.academictree.org")
                profile = tree_profile(url)
        local = (doctorates or {}).get(member["id"])
        if not profile:
            if local is not None or member.get("doctoral_students"):
                member["academic_tree_link"] = search_tree(member["nom_complet"])
                member["academic_tree_label"] = "Généalogie académique" if local or member.get("doctoral_students") else "Rechercher sur AcademicTree"
                if local or member.get("doctoral_students"):
                    member["academic_tree_figure"] = doctoral_tree(member, None, local or [])
            continue
        area, pid = profile
        if pid in assigned:
            raise ValueError(f'AcademicTree {pid} attribué à {assigned[pid]} et {member["id"]}')
        assigned[pid] = member["id"]
        member["academic_tree_label"] = "Arbre Neurotree" if area == "neurotree" else "Arbre AcademicTree"
        host = urlsplit(url).hostname if url else "academictree.org"
        member["academic_tree_link"] = tree_url(area, pid, host)
        live = verified.get(pid)
        if live and live.get("date"):
            checked = date.fromisoformat(live["date"]).strftime("%d/%m/%Y")
            source = f"https://{host}/{area}/peopleinfo.php?pid={pid}"
            live_credit = (f'<a href="{source}">Fiche AcademicTree consultée le {checked}</a> · Academic Family Tree'
                           ' · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>')
        if live and live.get("date") and (pid not in profiles or date.fromisoformat(live["date"]) > export_date):
            record, attribution = live, live_credit
        elif pid in profiles:
            record = profiles[pid]
            checked = export_date.strftime("%d/%m/%Y")
            doi = html.escape(snapshot["doi"], quote=True)
            attribution = (f'<a href="https://doi.org/{doi}">Relevé du {checked}</a> · S. V. David, Academic Family Tree'
                           ' · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>')
            if live and live.get("date"):
                mentors = extend_at_limit(record["mentors"], live["mentors"], snapshot.get("depth_requested", 1))
                if mentors != record["mentors"]:
                    record = {**record, "mentors": mentors}
                    attribution += f'<br>Générations antérieures · {live_credit}'
        else:
            if local:
                member["academic_tree_figure"] = doctoral_tree(member, profile, local)
            continue
        if local and not record["mentors"]:
            member["academic_tree_figure"] = doctoral_tree(member, profile, local, host, record, attribution)
        else:
            recorded_names = {normalized_name(p["name"]) for p in record["mentors"]}
            additional = local if any(normalized_name(p["name"]) not in recorded_names for p in local or []) else []
            member["academic_tree_figure"] = member_tree(member, profile, host, record, attribution, doctoral_mentors=additional)
        member["academic_tree_label"] = "Généalogie académique"
