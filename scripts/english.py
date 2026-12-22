"""English labels shared by the directory, profiles, maps and thesis register."""
from collections import defaultdict
from html import escape, unescape
import re

GRADES = {
    "Doctorante": "PhD student",
    "PU-PH": "University professor and hospital practitioner",
    "MCU-PH": "Associate professor and hospital practitioner",
    "MCF": "Associate professor", "PU": "University professor",
    "DR": "Research director", "DR émérite": "Emeritus research director",
    "CR": "Research scientist", "PH": "Hospital practitioner",
    "AHU": "University hospital assistant", "Postdoc": "Postdoctoral researcher",
    "IE": "Study engineer", "AI": "Assistant engineer", "TCH": "Technician",
    "IR": "Research engineer", "Adj. tech.": "Technical assistant",
    "PU émérite": "Emeritus professor", "CCA": "Clinical fellow and teaching assistant",
    "Chercheur AP-HP": "AP-HP researcher",
}

ROLES = {"Pr ": "Prof. ", "Directeur": "Director", "Directrice adjointe": "Deputy director",
         "Gestionnaire": "Administrator", "Prévention et assurance qualité": "Safety and quality assurance",
         "Radioprotection (PCR)": "Radiation protection (PCR)",
         "Responsable du laboratoire L2": "Head of the L2 laboratory", "Correspondante formation": "Training officer"}

SITES = {
    'href="equipe-': 'href="team-', 'Équipe ': 'Team ', 'Tous les membres du site': 'All staff at this site',
    'Voir la fiche du site': 'Site details', 'Arrondissements des implantations parisiennes': 'Paris districts with unit sites',
    'Établissement parisien': 'Paris site', 'Implantations à Paris par arrondissement.': 'Paris locations by district.',
    'Les établissements hors de Paris figurent dans la liste ci-dessous. Fond :': 'Locations outside Paris are listed below. Map from',
    'Aucun titulaire ou praticien renseigné pour ce site.': 'No permanent members or clinicians listed for this site.',
}

HDR = {
    'Annuaire de l’ED 563 · équipe de ': 'Doctoral school 563 directory · team led by ',
    'Équipes de l’arbre doctoral': 'Doctoral tree by team', 'Équipe ': 'Team ', ', équipe ': ', team ',
    'Thèses en cours': 'Ongoing theses', 'Thèses soutenues': 'Completed theses',
    'Thèses représentées': 'Theses shown', 'Soutenue le ': 'Defended on ', 'Soutenue en ': 'Defended in ',
    'Soutenues': 'Completed', 'En cours depuis ': 'Ongoing since ', 'En cours': 'Ongoing',
    'parcours de membre': 'member history', 'codirection': 'joint supervision',
    'Arrivée en doctorat annoncée': 'Incoming PhD student', 'Habilitations et sources': 'Accreditations and sources',
    'Aucune thèse recensée pour cette sélection.': 'No theses recorded for this selection.',
}

FEATURED = {
    "Articles dont un membre de l'équipe est premier ou dernier auteur.": "Articles with a team member as first or last author.",
    "Publications phares de l'équipe": "Featured publications from Team", 'Publications phares': 'Featured publications',
    "Agrandir la figure": "Enlarge figure", "Accès ouvert": "Open access", "Lire l'article": "Read the article",
    "Principaux résultats": "Key findings", "Publication précédente": "Previous paper", "Publication suivante": "Next paper",
    "Synthèse rédigée par l'unité d'après le résumé de l'article. Texte intégral et figures sur le site de l'éditeur.":
        "Summary by the unit based on the article abstract. Full text and figures are available from the publisher.",
    "carrousel": "carousel",
}


def labels(markup, translations):
    for source, target in translations.items():
        markup = markup.replace(source, target)
    return markup.replace('href="membres/', 'href="people/')


def thesis_lang(title):
    # The English titles in the registry and the recorded doctoral projects.
    return "en" if re.match(r"^(Development of a Translational|Study of thromboinfl|Developing novel dia|Mechanistic modeling|Clinical study of no|Mechanisms of regula)", title, re.I) else "fr"


def mark_titles(markup):
    def tag(match):
        language = thesis_lang(unescape(match[2]))
        return f'<{match[1]} lang="{language}">{match[2]}'
    return re.sub(r'<(em class="hdr-subject"|p class="these-title")>([^<]*)', tag, markup)


def timeline(registry):
    years = defaultdict(list)
    for t in (registry or {}).get("theses", []):
        if t["statut"] != "soutenue" or t["soutenance"] < "2019":
            continue
        name = escape(t["prenom"] + " " + t["nom"])
        years[t["soutenance"][:4]].append(f'<a href="#notice-{escape(t["id"])}">{name}</a>')
    return '<h2>Thesis timeline</h2>' + ''.join(
        f'<details class="fold"><summary>{year} ({len(years[year])})</summary>'
        f'<div class="fold-body">{" · ".join(years[year])}</div></details>' for year in sorted(years, reverse=True))
