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
            visual = site.news_figure({"titre": title, "category_image": "assets/actualites/scope.svg"})
            self.assertIn("assets/actualites/scope.svg", visual)
            self.assertNotIn("placeholder", visual)

    def test_pages_feeds_and_search(self):
        items = [n for n in site.load_news() if not site.is_funding(n)]
        search = {e["u"] for e in data("assets/data/recherche.json")}
        for folder in ("actualites", "news"):
            listing = site.read(folder + ".html")
            entries = ET.parse(ROOT / (folder + ".xml")).findall("channel/item")
            links = {e.findtext("link") for e in entries}
            pages = {site.seo.url(path.relative_to(ROOT).as_posix()) for path in (ROOT / folder).glob("*.html")}
            self.assertEqual(links, pages)
            self.assertEqual(len(links), len(entries))
            self.assertGreater(len(links), len(items))
            self.assertIn('id="news-filters"', listing)
            self.assertIn('id="story-pager"', listing)
            for path in (ROOT / folder).glob("*.html"):
                page = path.read_text()
                self.assertIn('data-copy=', page)
                self.assertIn('mailto:?subject=', page)
                if path.stem.startswith(("soutenance-", "publications-")):
                    self.assertIn("auto-note", page)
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

    def test_scheduling_and_manual_precedence(self):
        story = dict(titre="Séminaire A", categorie="Séminaire", date="2026-03-01",
                     date_publication="2026-02-20", evenement=True)
        with patch.object(site.glob, "glob", return_value=["a.json"]), patch.object(site, "load_json", return_value=story):
            self.assertEqual(site.load_news("2026-02-19"), [])
            self.assertEqual(len(site.load_news("2026-02-20")), 1)
        sessions = [["2026-03-01T10:00", "Séminaire A", "Sujet", "Lieu", ["Seminar A", "Topic"]]]
        self.assertFalse(site.bulletins.automatic([story], [], {}, sessions, "2026-03-02"))
        self.assertFalse(site.bulletins.automatic([], [], {}, sessions, "2026-02-28"))

    def test_drafts_invisible(self):
        for path in (ROOT / "content/actualites").glob("*.json"):
            if data(path).get("statut") != "brouillon":
                continue
            for folder in ("actualites","news"):
                name = folder + "/" + path.stem + ".html"
                self.assertFalse((ROOT / name).exists())
                for output in (folder + ".xml", folder + ".html", "sitemap.xml", "assets/data/recherche.json"):
                    self.assertNotIn(name, site.read(output))
