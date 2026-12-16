import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET
from test_site import ROOT, site, data


class NewsTest(unittest.TestCase):
    def test_draft_filtered_before_processing(self):
        with patch.object(site, "load_json", return_value={"statut": "brouillon"}):
            self.assertEqual(site.load_news(), [])

    def test_focus_without_photo_has_no_placeholder(self):
        for title in ("Focus · Article", "Focus · Paper"):
            self.assertEqual(site.news_figure({"titre": title}), "")

    def test_pages_feeds_and_search(self):
        items = [n for n in site.load_news() if not site.is_funding(n)]
        search = {e["u"] for e in data("assets/data/recherche.json")}
        for folder in ("actualites", "news"):
            listing = site.read(folder + ".html")
            entries = ET.parse(ROOT / (folder + ".xml")).findall("channel/item")
            links = {e.findtext("link") for e in entries}
            self.assertEqual(len(links), len(items))
            for n in items:
                with self.subTest(story=n["id"], folder=folder):
                    self.assertTrue(all(n.get(k) for k in ("titre_en","resume_en","corps_en")))
                    path = site.news_path(n, folder == "news")
                    self.assertIn(path, search)
                    self.assertIn('id="' + n["id"] + '"', listing)
                    self.assertIn('href="' + path + '"', listing)
                    self.assertIn(site.seo.url(path), links)
                    page = site.read(path)
                    self.assertIn('property="og:image"', page)
                    if n["titre"].startswith("Focus"):
                        self.assertIn('class="article-reference"', page)
                        self.assertIn(n["lien_article"], page)

    def test_two_dates(self):
        result = site.story_dates(dict(date="2026-01-03", date_publication="2026-01-01",
                                       date_evenement="2026-01-03"), False)
        self.assertIn("01/01/2026", result)
        self.assertIn("03/01/2026", result)
