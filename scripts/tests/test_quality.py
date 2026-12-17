"""Editorial checks over the complete generated site."""
import json
import re
import unittest
from datetime import date
from xml.etree import ElementTree as ET
from test_site import ROOT, site, public_pages, data
import quality
from freshness import reminders


def luminance(color):
    def linear(channel):
        c = int(channel, 16) / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return sum(k * linear(pair) for k, pair in zip((.2126, .7152, .0722), re.findall(r'..', color[1:])))


def contrasts(css):
    values = {}
    for mode, rule in [('clair', ':root'), ('sombre', ':scope')]:
        block = re.search(re.escape(rule) + r'\s*\{([^}]+)', css)[1]
        values.update(re.findall(r'--([\w-]+):\s*(#[\da-fA-F]{6}|var\(--[\w-]+\))\s*;', block))
        def lum(key):
            val = values[key]
            return lum(val[6:-1]) if val.startswith('var(') else luminance(val)
        for bg in ('bg', 'bg-soft', 'accent-soft'):
            for ink in ('ink', 'ink-soft', 'accent', 'navy', 'navy-2', 'muted', 't1', 't2', 't3', 't4', 't5'):
                lo, hi = sorted((lum(ink), lum(bg)))
                yield mode, ink, bg, (hi + .05) / (lo + .05)
        for bg in ('brand','brand-deep','brand-night'):
            yield mode, 'white', bg, 1.05 / (lum(bg) + .05)


class QualityTest(unittest.TestCase):
    def test_palette(self):
        rows = list(contrasts(site.read("assets/css/style.css")))
        self.assertEqual(len(rows), 72)
        for mode, ink, bg, ratio in rows:
            self.assertGreaterEqual(ratio, 4.5, (mode, ink, bg))

    def test_text(self):
        text = quality.punctuation
        self.assertEqual(text("A,&nbsp;", False), "A,&nbsp;")
        self.assertEqual(text("Nom&nbsp;: texte", False), "Nom : texte")
        self.assertEqual(text("L'unité : « Voici ! » ; prête ?", False), "L’unité : « Voici ! » ; prête ?")
        self.assertEqual(text('“Meet” « our lab » and "teams"', True), '“Meet” “our lab” and “teams”')
        self.assertEqual(text('12:15 · https://test.example/?a=b &amp; C', False),
                         '12:15 · https://test.example/?a=b &amp; C')

    def test_rendered_pages(self):
        names = quality.Spellings(site.load_members())
        accounts = data("content/reseaux.json")["comptes"]
        show = any(row.get("url") and row.get("nom") for row in accounts)
        entries = {item.findtext("{*}loc"): item.findtext("{*}lastmod") for item in ET.parse(ROOT / "sitemap.xml").getroot()}
        for path, source in public_pages():
            if "<main" not in source or 'http-equiv="refresh"' in source:
                continue
            with self.subTest(page=path):
                self.assertEqual('class="unit-social-title"' in source, show)
                headings = [int(n) for n in re.findall(r'<h([1-6])(?:\s|>)', source)]
                self.assertEqual(headings.count(1), 1)
                self.assertEqual(headings[0], 1)
                self.assertTrue(all(b <= a+1 for a, b in zip(headings, headings[1:])), path)
                for image in re.findall(r'<img [^>]+>', source):
                    alt = re.search(r' alt="([^"]*)"', image)
                    self.assertIsNotNone(alt, image)
                    if not alt[1].strip():
                        self.assertTrue('data-decorative="true"' in image and quality.decorative(image), image)
                stamps = re.findall('<time data-lastmod datetime="([^"]+)"', source)
                self.assertEqual(len(stamps), 1)
                date.fromisoformat(stamps[0])
                self.assertEqual(stamps[0], entries.get(site.seo.url(path), stamps[0]))
                en = '<html lang="en"' in source
                rendered = quality.normalize(source, en, names)
                if source != rendered:
                    at = next((i for i, pair in enumerate(zip(source, rendered)) if pair[0] != pair[1]), 0)
                    self.fail(f"{path} · {source[max(0,at-28):at+34]!r} → {rendered[max(0,at-28):at+34]!r}")

    def test_member_names(self):
        members = {m["id"]: m["nom_complet"] for m in site.load_members()}
        spellings = quality.Spellings(site.load_members())
        self.assertEqual(spellings.normalize("Bruno MEGARBANE"), "Bruno MÉGARBANE")
        self.assertEqual(spellings.normalize("Etain et al."), "Étain et al.")
        self.assertEqual(spellings.normalize("Claude Guerin"), "Claude Guerin")
        for m in data("assets/data/membres.json")["membres"]:
            self.assertEqual((m["prenom"] + " " + m["nom"]).strip(), members[m["id"]])
            for directory in ("people", "membres"):
                page = site.read(f'{directory}/{m["id"]}.html')
                graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)[1])["@graph"]
                person, = [v for v in graph if v["@type"] == "Person"]
                self.assertEqual(person["name"], members[m["id"]])
        for a in data("assets/data/publications.json")["articles"]:
            for name, mid, _ in a["auteurs"]:
                if mid:
                    self.assertEqual(name, members[mid])

    def test_freshness(self):
        sample = dict(nom_complet="Test", categorie="doctorat-annonce", date_annonce="2024-08-31")
        self.assertFalse(list(reminders(date(2025,2,28), [sample], [], [])))
        self.assertEqual(len(list(reminders(date(2025,3,1), [sample], [], []))), 1)
        story = dict(evenement=True, date_evenement="2025-01-03", titre="Test", a_la_une=True)
        self.assertEqual(len(list(reminders(date(2025,1,4), [], [], [story]))), 1)

    def test_external_report(self):
        import external
        values = {"https://example.org/a": {"index.html"}, "https://example.org/b": {"en.html"}}
        result = external.report([("https://example.org/a", 404), ("https://example.org/b", 429)], values)
        self.assertIn("404", result.split("## À vérifier")[0])
        self.assertIn("429", result.split("## À vérifier")[1])
        for url in ("http://127.0.0.1/", "http://[::1]/", "file:///etc/hosts"):
            with self.assertRaises(ValueError):
                external.public(url)

    def test_monitor_rejects_stale_version_and_bad_feeds(self):
        import monitor
        sha = "a" * 40
        def get(page):
            if page == "version-site.txt":
                return sha + "\n" + "b" * 40
            return site.read(page or "index.html").replace("</body>", "OVHcloud</body>")
        monitor.verify(sha, get)
        with self.assertRaises(ValueError):
            monitor.verify("b"*40, get)
        with self.assertRaises(ValueError):
            monitor.verify(sha, lambda page: "<html/>" if page == "news.xml" else get(page))
