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
ROOT = Path(__file__).resolve().parents[1]


def url(path):
    return BASE + ("" if path == "index.html" else path)


def breadcrumbs(source, page):
    match = re.search(r'<nav class="breadcrumb"[^>]*>(.*?)</nav>', source, re.S)
    if not match:
        return []
    items = []
    for part in re.split(r"\s+/\s+", match[1]):
        name = html.unescape(re.sub(r"<[^>]*>", "", part)).strip()
        href = re.search(r'href="([^"]+)"', part)
        item = {"@type": "ListItem", "position": len(items)+1, "name": name}
        if href:
            item["item"] = urljoin(BASE + page, html.unescape(href[1])).replace(BASE+"index.html", BASE)
        if name:
            items.append(item)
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
        for en, fr in translations.items():
            self.pair(fr, en)
        self.graph = {"index.html": [UNIT], "en.html": [UNIT]}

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

    def sitemap(self, pages, write):
        # The deployment restores the previous successful snapshot, including untracked archives.
        path = 'assets/data/lastmod.json'
        previous = json.loads((ROOT/path).read_text()) if (ROOT/path).exists() else {}
        today = datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
        state = {}
        root = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9",
                          **{"xmlns:xhtml": "http://www.w3.org/1999/xhtml"})
        for page in sorted(set(pages)):
            source = (ROOT/page).read_text()
            fingerprint = hashlib.sha256(source.encode()).hexdigest()
            old = previous.get(page, {})
            date = old["date"] if old.get("hash") == fingerprint else today
            state[page] = {"hash": fingerprint, "date": date}
            child = ET.SubElement(root, "url")
            ET.SubElement(child, "loc").text = url(page)
            ET.SubElement(child, "lastmod").text = date
            for lang, target in self.pairs.get(page, {}).items():
                ET.SubElement(child, "xhtml:link", rel="alternate", hreflang=lang, href=target)
        write(path, json.dumps(state, ensure_ascii=False, indent=2) + "\n")
        ET.indent(root)
        return '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode") + "\n"
