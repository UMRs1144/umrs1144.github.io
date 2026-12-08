"""Read a verified AcademicTree profile and render its immediate relationships."""
import html
import re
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


def tree_url(area, pid):
    return f"https://academictree.org/{area}/tree.php?pid={pid}"


# A branch with three buds, shared by the profile action and the root of the drawing.
BRANCH = ('<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" '
          'stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">'
          '<path d="M6 21c2-4 4.2-6.6 6-10.8M9.2 16.2c4.2.2 6.4-1.3 8.2-3.8M10.7 13.2C8.7 12 7 10.2 6.8 7.4"/>'
          '<path d="M12 10.2c-.6-3.6 1.1-6.3 4.1-7.5.3 3.4-.7 6-4.1 7.5ZM17.4 12.4c.1-3 2-4.5 4.4-4.7-.1 2.7-1.6 4.6-4.4 4.7ZM6.8 7.4C4.2 7.4 2.9 5.8 2.5 3.6c2.6-.1 4.1 1.2 4.3 3.8Z"/></svg>')

GROUPS = (("mentors", "Encadrement reçu"), ("trainees", "Personnes encadrées"),
          ("collaborators", "Collaborations scientifiques"))
TRAINING = {"0": "Stage de recherche", "1": "Formation de troisième cycle",
            "2": "Postdoctorat", "3": "Recherche encadrée"}


def branch_group(kind, title, relations, area):
    if not relations:
        return ""
    items = []
    for person in relations:
        link = html.escape(tree_url(area, person["pid"]), quote=True)
        note = " · ".join(filter(None, (TRAINING.get(person["type"]), person.get("year"))))
        detail = f'<small>{html.escape(note)}</small>' if note else ""
        items.append(f'<li><i class="nt-bud" aria-hidden="true"></i><a href="{link}">{html.escape(person["name"])}</a>{detail}</li>')
    return (f'<div class="nt-group nt-{kind}"><h3>{title}</h3>'
            f'<ul>{"".join(items)}</ul></div>')


def member_tree(member, profile, snapshot):
    area, pid = profile
    groups = snapshot["profiles"][pid]
    url = tree_url(area, pid)
    parts = ['<section class="nt-panel" id="neurotree" aria-labelledby="nt-heading" tabindex="-1">',
             '<h2 id="nt-heading">Généalogie académique</h2><div class="nt-drawing">'
             '<svg class="nt-branches" aria-hidden="true"></svg>']
    parts.append(branch_group(*GROUPS[0], groups["mentors"], area))
    parts.append(f'<p class="nt-root">{BRANCH}<strong>{html.escape(member["nom_complet"])}</strong></p>')
    for kind, title in GROUPS[1:]:
        parts.append(branch_group(kind, title, groups[kind], area))
    parts.append('</div>')
    if not groups["mentors"] and not groups["trainees"]:
        parts.append('<p class="nt-note">Aucun lien d’encadrement renseigné dans cet extrait.</p>')
    date = html.escape("/".join(reversed(snapshot["date"].split("-"))))
    doi = html.escape(snapshot["doi"], quote=True)
    parts.append(f'<footer class="nt-source"><a href="{url}">Explorer l’arbre sur AcademicTree '
                 '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" '
                 'stroke="currentColor" stroke-width="1.5"><path d="M3 13 13 3M4 3h9v9"/></svg></a>'
                 f'<small>Relations directes · <a href="https://doi.org/{doi}">Relevé du {date}</a>'
                 ' · S. V. David, Academic Family Tree · <a href="https://creativecommons.org/licenses/by/4.0/">'
                 'CC BY 4.0</a></small></footer></section>')
    return "".join(parts)


def attach_trees(members, snapshot):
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
        if pid in profiles:
            member["academic_tree_figure"] = member_tree(member, profile, snapshot)
            member["academic_tree_link"] = "#neurotree"
        else:
            # A confirmed profile may be newer than the most recent public export.
            member["academic_tree_link"] = tree_url(area, pid)
