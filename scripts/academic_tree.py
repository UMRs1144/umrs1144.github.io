"""Read a verified AcademicTree profile and render its immediate relationships."""
import html
import re
from datetime import date
from urllib.parse import parse_qs, urlsplit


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


def branch_group(kind, title, relations, area, host):
    if not relations:
        return ""
    items = []
    for person in relations:
        link = html.escape(tree_url(area, person["pid"], host), quote=True)
        note = " · ".join(filter(None, (TRAINING.get(person["type"]), person.get("institution"), person.get("year"))))
        detail = f'<small>{html.escape(note)}</small>' if note else ""
        items.append(f'<li><i class="nt-bud" aria-hidden="true"></i><a href="{link}">{html.escape(person["name"])}</a>{detail}</li>')
    return (f'<div class="nt-group nt-{kind}"><h3>{title}</h3>'
            f'<ul>{"".join(items)}</ul></div>')


def lineage_list(people, area, host):
    items = []
    for person in people:
        url = html.escape(tree_url(area, person["pid"], host), quote=True)
        parents = lineage_list(person["mentors"], area, host) if person.get("mentors") else ""
        items.append(f'<li><a href="{url}">{html.escape(person["name"])}</a>{parents}</li>')
    return f'<ul>{"".join(items)}</ul>'


def member_tree(member, profile, host, groups, attribution):
    area, pid = profile
    url = tree_url(area, pid, host)
    parts = ['<dialog class="nt-modal" id="neurotree" aria-labelledby="nt-heading"><div class="nt-panel">',
             '<header class="nt-head"><h2 id="nt-heading">Généalogie académique</h2>'
             '<form method="dialog"><button class="nt-close" aria-label="Fermer l’arbre" autofocus>'
             '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" '
             'stroke="currentColor" stroke-width="1.6"><path d="m5 5 10 10M15 5 5 15"/></svg>'
             '</button></form></header><div class="nt-drawing">'
             '<svg class="nt-branches" aria-hidden="true"></svg>']
    parts.append(branch_group(*GROUPS[0], groups["mentors"], area, host))
    parts.append(f'<p class="nt-root">{BRANCH}<strong>{html.escape(member["nom_complet"])}</strong></p>')
    for kind, title in GROUPS[1:]:
        parts.append(branch_group(kind, title, groups[kind], area, host))
    parts.append('</div>')
    lineages = [mentor for mentor in groups["mentors"] if mentor.get("mentors")]
    if lineages:
        parts.append('<details class="nt-lineages"><summary>Remonter les générations</summary>'
                     + lineage_list(lineages, area, host) + '</details>')
    if not groups["mentors"] and not groups["trainees"]:
        parts.append('<p class="nt-note">Aucun lien d’encadrement renseigné dans cet extrait.</p>')
    parts.append(f'<footer class="nt-source"><a href="{url}">Explorer l’arbre sur AcademicTree '
                 '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" '
                 'stroke="currentColor" stroke-width="1.5"><path d="M3 13 13 3M4 3h9v9"/></svg></a>'
                 f'<small>{attribution}</small></footer></div></dialog>')
    return "".join(parts)


def attach_trees(members, snapshot, verified=None):
    verified = verified or {}
    export_date = date.fromisoformat(snapshot["date"])
    profiles = snapshot["profiles"]
    by_orcid = {p["orcid"]: (p["area"], pid) for pid, p in profiles.items() if p.get("orcid")}
    assigned = {}
    for member in members:
        url = member.get("academic_tree_url")
        if url:
            try:
                profile = tree_profile(url)
            except (ValueError, TypeError) as error:
                raise ValueError(f'{member["id"]} : lien AcademicTree invalide') from error
        else:
            profile = by_orcid.get(member["orcid"])
        if not profile:
            continue
        area, pid = profile
        if pid in assigned:
            raise ValueError(f'AcademicTree {pid} attribué à {assigned[pid]} et {member["id"]}')
        assigned[pid] = member["id"]
        member["academic_tree_label"] = "Arbre Neurotree" if area == "neurotree" else "Arbre AcademicTree"
        host = urlsplit(url).hostname if url else "academictree.org"
        member["academic_tree_link"] = tree_url(area, pid, host)
        live = verified.get(pid)
        if live:
            checked = date.fromisoformat(live["date"]).strftime("%d/%m/%Y")
            source = f"https://{host}/{area}/peopleinfo.php?pid={pid}"
            live_credit = (f'<a href="{source}">Fiche AcademicTree consultée le {checked}</a> · Academic Family Tree'
                           ' · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>')
        if live and (pid not in profiles or date.fromisoformat(live["date"]) > export_date):
            record, attribution = live, live_credit
        elif pid in profiles:
            record = profiles[pid]
            checked = export_date.strftime("%d/%m/%Y")
            doi = html.escape(snapshot["doi"], quote=True)
            attribution = (f'<a href="https://doi.org/{doi}">Relevé du {checked}</a> · S. V. David, Academic Family Tree'
                           ' · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>')
            ancestry = {p["pid"]: p["mentors"] for p in (live or {}).get("mentors", []) if p.get("mentors")}
            if any(p["pid"] in ancestry for p in record["mentors"]):
                record = {**record, "mentors": [{**p, "mentors": ancestry.get(p["pid"], [])} for p in record["mentors"]]}
                attribution += f'<br>Générations antérieures · {live_credit}'
        else:
            continue
        member["academic_tree_figure"] = member_tree(member, profile, host, record, attribution)
