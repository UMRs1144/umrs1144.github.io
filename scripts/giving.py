"""Static bilingual donation information and its matching structured data."""
from html import escape
from urllib.parse import urlsplit
import re


def support(number, en):
    path = "support" if en else "soutenir"
    query = "?equipe=" + str(number) if number else ""
    if number:
        label = "Support this team" if en else "Soutenir cette équipe"
    else:
        label = "Choose a team to support" if en else "Choisir une équipe à soutenir"
    return f'<a class="support-team" href="{path}.html{query}#preparer">{label} →</a>'


def patrons(entries, en):
    if not entries:
        return ""
    rows = []
    for entry in entries:
        label = escape((entry.get("nom_en") if en else "") or entry["nom"])
        url = entry.get("url")
        if url:
            parts = urlsplit(url)
            if parts.scheme != "https" or not parts.hostname:
                raise ValueError("Adresse de mécène invalide")
            label = f'<a href="{escape(url)}">{label}</a>'
        rows.append(f"<li>{label}</li>")
    heading = "They support our research" if en else "Ils soutiennent nos recherches"
    return f'<section id="mecenes"><h2>{heading}</h2><ul>{"".join(rows)}</ul></section>'


def questions(entries, en):
    suffix = "_en" if en else ""
    graph = {"@type": "FAQPage", "mainEntity": []}
    rows = []
    for item in entries:
        q, a = (item[key + suffix].strip() for key in ("question", "reponse"))
        if not q or not a:
            raise ValueError("Question ou réponse manquante dans la FAQ des dons")
        graph["mainEntity"].append({"@type": "Question", "name": q,
                                    "acceptedAnswer": {"@type": "Answer", "text": a}})
        answer = re.sub(r'[\w.+-]+@[\w.-]+[.]\w+', r'<a href="mailto:\g<0>">\g<0></a>', escape(a))
        rows.append(f'<details><summary>{escape(q)}</summary><p>{answer}</p></details>')
    title = "Frequently asked questions" if en else "Questions fréquentes"
    return f'<section class="don-faq" id="faq"><h2>{title}</h2>{"".join(rows)}</section>', graph
