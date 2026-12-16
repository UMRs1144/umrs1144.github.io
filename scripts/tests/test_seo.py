import json
import re
import unittest
from datetime import date
from xml.etree import ElementTree as ET
from test_site import ROOT, public_pages
import seo


class MetadataTest(unittest.TestCase):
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
