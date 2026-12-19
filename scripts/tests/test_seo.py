import json
import re
import unittest
from datetime import date
from xml.etree import ElementTree as ET
from test_site import ROOT, public_pages
import seo


class MetadataTest(unittest.TestCase):
    def test_breadcrumbs_only_include_navigable_parents(self):
        source = """<nav class="breadcrumb"><a href="../index.html">Accueil</a> /
            Laboratoire / <a href="../actualites.html">Actualités</a> / A &amp; B / C</nav>
            <h1>A &amp; B / C</h1>"""
        trail, = seo.breadcrumbs(source, "actualites/article.html")
        self.assertEqual([(i["position"], i["name"], i["item"]) for i in trail["itemListElement"]], [
            (1, "Accueil", seo.BASE),
            (2, "Actualités", seo.BASE + "actualites.html"),
            (3, "A & B / C", seo.BASE + "actualites/article.html"),
        ])

    def test_breadcrumbs_reported_by_search_console(self):
        for page in ("unite", "publications", "actualites", "equipes",
                     "unit", "publications-en", "news", "teams"):
            path = page + ".html"
            with self.subTest(page=path):
                trail, = seo.breadcrumbs((ROOT / path).read_text(), path)
                home = "" if page in {"unite", "publications", "actualites", "equipes"} else "en.html"
                self.assertEqual([i["item"] for i in trail["itemListElement"]],
                                 [seo.BASE + home, seo.url(path)])

    def test_metadata(self):
        titles, descriptions, types = {}, {}, set()
        sitemap = ET.parse(ROOT / "sitemap.xml").getroot()
        entries = {item.findtext("{*}loc"): item for item in sitemap}
        for path, source in public_pages():
            if 'http-equiv="refresh"' in source:
                self.assertNotIn(seo.url(path), entries)
                continue
            if '<main' not in source:
                continue
            with self.subTest(page=path):
                head = source.partition('</head>')[0]
                for img in re.findall(r'<img [^>]*>', source):
                    self.assertRegex(img, r' width="[1-9]\d*"')
                    self.assertRegex(img, r' height="[1-9]\d*"')
                for script in re.findall(r'<script [^>]*src=[^>]+>', source):
                    self.assertRegex(script, r' defer| type="module"')
                graph = []
                for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', head, re.S):
                    graph.extend(json.loads(block)['@graph'])
                local_types = {n["@type"] for n in graph}
                types.update(local_types)
                if 'class="breadcrumb"' in source:
                    self.assertIn('BreadcrumbList', local_types)
                for trail in (node for node in graph if node["@type"] == "BreadcrumbList"):
                    items = trail["itemListElement"]
                    self.assertGreaterEqual(len(items), 2)
                    for position, item in enumerate(items, 1):
                        self.assertEqual(item["@type"], "ListItem")
                        self.assertEqual(item["position"], position)
                        self.assertTrue(item["name"].strip())
                        if position < len(items):
                            self.assertIn(item.get("item"), entries, item["name"])
                        else:
                            self.assertEqual(item.get("item"), seo.url(path))
                if 'name="robots" content="noindex"' in head or path == "404.html":
                    continue
                self.assertIn(seo.url(path), entries)
                entry = entries[seo.url(path)]
                date.fromisoformat(entry.findtext('{*}lastmod'))
                for attr, seen in [(r'<title>(.*?)</title>', titles),
                                   (r'<meta name="description" content="([^"]*)"', descriptions)]:
                    values = re.findall(attr, head)
                    self.assertEqual(len(values), 1)
                    value = values[0].strip().casefold()
                    self.assertTrue(value)
                    self.assertNotIn(value, seen, f"{seen.get(value)} et {path}")
                    seen[value] = path
                alts = dict(re.findall('<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', head))
                self.assertEqual(alts, {l.get('hreflang'): l.get('href') for l in entry.findall('{*}link')})
                if alts:
                    self.assertEqual(set(alts), {'fr','en','x-default'})
                    self.assertEqual(alts['x-default'], alts['fr'])
        self.assertTrue({'Person', 'ResearchOrganization', 'ScholarlyArticle', 'Event', 'NewsArticle'} <= types)
