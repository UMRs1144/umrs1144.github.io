"""Recrutement bilingue, calculé une seule fois à la date de Paris."""
from datetime import date
from html import escape
import re

import seo

TYPES = {
    "stage M2": "Master’s internship (M2)",
    "thèse": "PhD position",
    "post-doctorat": "Postdoctoral position",
    "emploi": "Employment",
}
FIELDS = ("id", "intitule", "type", "equipe", "date_publication", "date_limite", "date_debut",
          "duree", "financement", "contact", "intitule_en", "duree_en", "financement_en")


def select(entries, today, teams, contacts):
    """Omettre les brouillons, refuser une fiche publiée incomplète. Échéance incluse."""
    result = []
    ids = set()
    for pos, entry in enumerate(entries, 1):
        where = f"Offre {pos} · "
        if entry.get("statut") == "brouillon":
            continue
        if entry.get("statut") != "publié":
            raise ValueError(where + "statut obligatoire (brouillon ou publié)")
        row = {k: v.strip() if isinstance(v, str) else "" for k, v in entry.items()}
        # Un null explicite distingue un renseignement non communiqué d’un oubli.
        optional = {"date_debut", "date_limite", "financement", "financement_en"}
        missing = [k for k in FIELDS if not row.get(k)
                   and not (k in optional and k in entry and entry[k] is None)]
        if bool(row.get("financement")) != bool(row.get("financement_en")):
            raise ValueError(where + "indiquer le financement dans les deux langues")
        if missing:
            raise ValueError(where + "à compléter avant publication · " + ", ".join(missing))
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", row["id"]) or row["id"] in ids:
            raise ValueError(where + "identifiant invalide ou déjà utilisé")
        ids.add(row["id"])
        if row["type"] not in TYPES or row["equipe"] not in teams:
            raise ValueError(where + "type ou équipe inconnu")
        if row["contact"] not in contacts or not re.fullmatch(r"[^@ ,]+@[^@ ,]+[.][^@ ,]+", row["contact"]):
            raise ValueError(where + "adresse à vérifier dans content/adresses.json")
        if bool(row.get("mission")) != bool(row.get("mission_en")):
            raise ValueError(where + "indiquer la mission dans les deux langues")
        for field in ("date_publication", "date_debut", "date_limite"):
            if not row[field]:
                continue
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", row[field]):
                raise ValueError(where + field + " attendue au format AAAA-MM-JJ")
            try:
                date.fromisoformat(row[field])
            except ValueError:
                raise ValueError(where + field + " invalide") from None
        if row["date_limite"] and row["date_publication"] > row["date_limite"]:
            raise ValueError(where + "date limite antérieure à la publication")
        if row["date_publication"] <= today.isoformat():
            result.append(dict(row, archive=bool(row["date_limite"]) and row["date_limite"] < today.isoformat()))
    return sorted(result, key=lambda x: x["date_limite"] or "9999-12-31")


def path(job, en):
    return ("jobs/" if en else "offres/") + job["id"] + ".html"


def page(en):
    return "join.html" if en else "rejoindre.html"


def title(job, en):
    return job["intitule_en" if en else "intitule"]


def kind(job, en):
    return TYPES[job["type"]] if en else job["type"]


def summary(job, en):
    n, start, end = job["equipe"], job["date_debut"], job["date_limite"]
    funding = job["financement_en" if en else "financement"]
    parts = [kind(job, en), ("Team " if en else "Équipe ") + n]
    if start:
        parts.append(("Start " if en else "Début le ") + start)
    parts.append(job["duree_en" if en else "duree"])
    if funding:
        parts.extend(["Funding" if en else "Financement", funding])
    if end:
        parts.append(("Deadline " if en else "Date limite ") + end)
    return " · ".join(parts)


def graph(job, en):
    if job["archive"]:
        return []
    mission = job.get("mission_en" if en else "mission", "")
    return [{"@type": "JobPosting", "title": title(job, en), "url": seo.url(path(job, en)),
             "description": " ".join(filter(None, [mission, summary(job, en)])),
             "hiringOrganization": seo.UNIT, "datePosted": job["date_publication"],
             **({"validThrough": job["date_limite"]} if job["date_limite"] else {}),
             **({"jobStartDate": job["date_debut"]} if job["date_debut"] else {}),
             "identifier": job["id"], "employmentType": kind(job, en)}]


def detail(job, en):
    home, back, crumb = ("Home", "Join us", "Breadcrumb") if en else ("Accueil", "Rejoindre l’unité", "Fil d’Ariane")
    suffix = "_en" if en else ""
    n = job["equipe"]
    team = "Team " if en else "Équipe "
    heading = escape(title(job, en))
    status = ("Applications closed" if en else "Candidatures closes") if job["archive"] else kind(job, en)
    fields = [("Published" if en else "Publication", "date_publication"),
              ("Application deadline" if en else "Date limite", "date_limite"),
              ("Start date" if en else "Prise de fonction", "date_debut"),
              ("Duration" if en else "Durée", "duree" + suffix),
              ("Funding" if en else "Financement", "financement" + suffix)]
    facts = "".join(f'<dt>{label}</dt><dd>{escape(job[key])}</dd>' for label, key in fields if job[key])
    address = escape(job["contact"])
    if not job["archive"]:
        facts += f'<dt>Contact</dt><dd><a href="mailto:{address}">{address}</a></dd>'
    mission = escape(job.get("mission" + suffix, "")).replace("\n\n", "</p><p>")
    return f'''<section class="page-hero"><div class="container">
<nav class="breadcrumb" aria-label="{crumb}"><a href="{"en" if en else "index"}.html">{home}</a> /
<a href="{page(en)}">{back}</a> / {heading}</nav>
<p class="eyebrow">{escape(status)} · <a href="{"team" if en else "equipe"}-{n}.html#recrutement">{team}{n}</a></p>
<h1>{heading}</h1></div></section><section class="block"><div class="container prose">
<h2>{"Position details" if en else "Détails de l’offre"}</h2>
{("<p>" + mission + "</p>") if mission else ""}<dl class="facts">{facts}</dl>
<a href="{page(en)}#offres">{back} →</a></div></section>'''


def listing(rows, en):
    items = []
    for job in rows:
        day = job["date_limite"]
        team = ("Team " if en else "Équipe ") + job["equipe"]
        label = "Deadline" if en else "Date limite"
        info = f'{label} · <time datetime="{day}">{day}</time>' if day else escape(job["duree_en" if en else "duree"])
        items.append(f'<li><a href="{path(job, en)}"><span class="badge">{team} · {escape(kind(job, en))}</span>'
                     f'<strong>{escape(title(job, en))}</strong><span>{info}</span></a></li>')
    return '<ul class="link-cards">' + "".join(items) + '</ul>' if items else ""


def openings(rows, internships=False, english=False):
    selected = [j for j in rows if not j["archive"] and (j["type"] == "stage M2") == internships]
    if english:
        empty = "No internships are currently advertised." if internships else "No positions are currently advertised."
    else:
        empty = "Aucune offre de stage pour le moment." if internships else "Aucune offre d’emploi publiée pour le moment."
    return listing(selected, english) or f'<p class="note">{empty}</p>'


def archive(rows, en):
    old = listing([j for j in reversed(rows) if j["archive"]], en)
    heading = "Closed positions" if en else "Offres archivées"
    return f'<section class="container" id="archives-offres"><h2>{heading}</h2>{old}</section>' if old else ""


def team_block(rows, n, en, address):
    current = listing([j for j in rows if not j["archive"] and j["equipe"] == str(n)], en)
    heading = "Join the team" if en else "Rejoindre l’équipe"
    label = f"Send a speculative application to Team {n}" if en else f"Envoyer une candidature spontanée à l’équipe {n}"
    fallback = (f'<p class="js-only"><a href="{page(en)}?equipe={n}#candidature">{label} →</a></p>'
                f'<noscript><p><a href="mailto:{escape(address)}">{label} →</a></p></noscript>')
    css = "container block" if en else "team-funding"
    return f'<section class="{css}" id="recrutement"><h2>{heading}</h2>{current or fallback}</section>'
