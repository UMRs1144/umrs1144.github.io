"""Bilingual discovery, structured data and per-document change dates (offline)."""
import hashlib
import html
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import urljoin
from zoneinfo import ZoneInfo
from xml.etree import ElementTree as ET

from publication_catalog import link

BASE = "https://umrs1144.fr/"
UNIT = {"@type": "ResearchOrganization", "@id": BASE + "#unite", "name": "Inserm UMR-S 1144", "url": BASE}
# Fiche complète, sur les deux pages d'accueil : elle relie le site aux répertoires publics de la recherche
# et rappelle les anciens noms, encore présents dans ces répertoires et dans les affiliations d'articles.
UNIT_CARD = {
    **UNIT,
    "alternateName": ["UMR-S 1144", "UMRS 1144", "U1144", "OPTeN",
                      "Optimisation Thérapeutique en Neuropharmacologie",
                      "Therapeutic Optimization in Neuropharmacology",
                      "Optimisation Thérapeutique en Neuropsychopharmacologie",
                      "Variabilité de réponse aux psychotropes"],
    "foundingDate": "2014-01-01",
    "email": "contact@umrs1144.fr",
    "logo": BASE + "assets/img/apple-touch-icon.png",
    "address": {"@type": "PostalAddress",
                "streetAddress": "Faculté de Pharmacie de Paris, 4 avenue de l’Observatoire",
                "postalCode": "75006", "addressLocality": "Paris", "addressCountry": "FR"},
    "parentOrganization": [
        {"@type": "ResearchOrganization", "name": "Inserm", "url": "https://www.inserm.fr/",
         "sameAs": "https://ror.org/02vjkv261"},
        {"@type": "CollegeOrUniversity", "name": "Université Paris Cité", "url": "https://u-paris.fr/",
         "sameAs": "https://ror.org/05f82e368"}],
    "identifier": [{"@type": "PropertyValue", "propertyID": "RNSR", "value": "201420735G"},
                   {"@type": "PropertyValue", "propertyID": "ISNI", "value": "0000000403672099"}],
    "sameAs": ["https://ror.org/05wzabs02", "https://www.idref.fr/204405564",
               "https://aurehal.archives-ouvertes.fr/structure/read/id/1004834",
               "https://openalex.org/I4387154652", "https://www.wikidata.org/wiki/Q51781816"],
}
ROOT = Path(__file__).resolve().parents[1]


def url(path):
    return BASE + ("" if path == "index.html" else path)


def breadcrumbs(source, page):
    match = re.search(r'<nav class="breadcrumb"[^>]*>(.*?)</nav>', source, re.S)
    if not match:
        return []

    def label(fragment):
        return html.unescape(re.sub(r"<[^>]*>", "", fragment)).strip()

    # Les rubriques de menu sans page propre ne sont pas des parents navigables.
    trail = match[1]
    pages = []
    for link in re.finditer(r'<a\b[^>]*\bhref="([^"]+)"[^>]*>(.*?)</a>', trail, re.S):
        target = urljoin(url(page), html.unescape(link[1]))
        if target == BASE + "index.html":
            target = BASE
        pages.append((label(link[2]), target))

    # Garder les « / » d’un titre et utiliser le h1 si le fil s’arrête au menu.
    tail = label(trail.rpartition("</a>")[2]).removeprefix("/").strip()
    if tail:
        heading = re.search(r'<h1\b[^>]*>(.*?)</h1>', source, re.S)
        title = label(heading[1]) if heading else ""
        if title and (tail == title or tail.endswith(" / " + title) or f">{html.escape(tail)}</summary>" in source):
            name = title
        else:
            name = re.split(r"\s+/\s+", tail)[-1]
        pages.append((name, url(page)))
    if len(pages) < 2:
        return []
    items = [{"@type": "ListItem", "position": position, "name": name, "item": target}
             for position, (name, target) in enumerate(pages, 1)]
    return [{"@type": "BreadcrumbList", "itemListElement": items}]


def person(member, path, job):
    node = {"@type": "Person", "name": member["nom_complet"], "url": url(path)}
    if member["categorie"] not in ("these-soutenue", "doctorat-annonce"):
        node["affiliation"] = UNIT
    if job:
        node["jobTitle"] = job
    if member["orcid"]:
        node["sameAs"] = "https://orcid.org/" + member["orcid"]
    return node


def article(a):
    node = {"@type": "ScholarlyArticle", "headline": a["titre"], "url": link(a)}
    if a["date"]:
        node["datePublished"] = a["date"]
    if a["doi"] or a["pmid"]:
        node["identifier"] = a["doi"] or "PMID:" + a["pmid"]
    if a["revue"]:
        node["isPartOf"] = {"@type": "Periodical", "name": a["revue"]}
    if a["auteurs"]:
        node["author"] = [name for name, _, _ in a["auteurs"]]
    return node


def story(n, path, summary):
    node = {"@type": "NewsArticle", "headline": n["titre"], "url": url(path),
            "description": summary, "publisher": UNIT}
    if n.get("date_publication", n["date"]):
        node["datePublished"] = n.get("date_publication", n["date"])
    if n.get("image"):
        node["image"] = url(n["image"].lstrip("/"))
    return node


def session(stamp, title, subject, place):
    node = {"@type": "Event", "startDate": stamp, "name": title, "description": subject}
    if place:
        node["location"] = place
    return node


class Metadata:
    def __init__(self, translations):
        self.pairs = {}
        self.dates = {}
        path = ROOT / "assets/data/lastmod.json"
        self.previous = json.loads(path.read_text()) if path.exists() else {}
        self.today = datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
        for en, fr in translations.items():
            self.pair(fr, en)
        self.graph = {"index.html": [UNIT_CARD], "en.html": [UNIT_CARD]}

    def pair(self, fr, en):
        self.pairs[fr] = self.pairs[en] = {"fr": url(fr), "en": url(en), "x-default": url(fr)}

    def head(self, page, source):
        source = re.sub(r'<!-- seo:debut -->.*?<!-- seo:fin -->\n?', '', source, flags=re.S)
        rows = [f'<link rel="alternate" hreflang="{lang}" href="{href}">'
                for lang, href in self.pairs.get(page, {}).items()]
        graph = self.graph.get(page, []) + breadcrumbs(source, page)
        if graph:
            payload = json.dumps({"@context": "https://schema.org", "@graph": graph},
                                 ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
            rows.append(f'<script type="application/ld+json">{payload}</script>')
        if not rows:
            return source
        block = "\n".join(["<!-- seo:debut -->", *rows, "<!-- seo:fin -->", ""])
        return source.replace("</head>", block + "</head>", 1)

    def date_footer(self, page, source, english):
        fingerprint = hashlib.sha256(source.encode()).hexdigest()
        previous = self.previous.get(page, {})
        stamp = previous["date"] if previous.get("hash") == fingerprint else self.today
        self.dates[page] = {"hash": fingerprint, "date": stamp}
        year, month, day = stamp.split("-")
        label = stamp if english else f"{day}/{month}/{year}"
        return source.replace("PAGE_LASTMOD", f'<time data-lastmod datetime="{stamp}">{label}</time>')

    def sitemap(self, pages, write):
        # The deployment restores the previous successful snapshot, including untracked archives.
        path = 'assets/data/lastmod.json'
        root = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9",
                          **{"xmlns:xhtml": "http://www.w3.org/1999/xhtml"})
        for page in sorted(set(pages)):
            date = self.dates[page]["date"]
            child = ET.SubElement(root, "url")
            ET.SubElement(child, "loc").text = url(page)
            ET.SubElement(child, "lastmod").text = date
            for lang, target in self.pairs.get(page, {}).items():
                ET.SubElement(child, "xhtml:link", rel="alternate", hreflang=lang, href=target)
        write(path, json.dumps(self.dates, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
        ET.indent(root)
        return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode") + "\n"
