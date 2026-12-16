"""Public navigation, reciprocal language links and the script-free index."""
import re
import unittest
from urllib.parse import urljoin

from test_site import ROOT, data, public_pages, site
from seo import url


class NavigationTest(unittest.TestCase):
    def test_public_controls(self):
        for suffix, join, guides in [("", "rejoindre.html", "tutoriels.html"),
                                     ("-en", "join.html", "tutorials.html")]:
            header = site.read(f"partials/header{suffix}.html")
            menu = header.split('<nav class="main-nav"', 1)[1].split('</nav>', 1)[0]
            self.assertEqual(re.findall('data-section="(.*?)"', menu),
                             ["laboratoire", "recherche", "activites", "formations"])
            self.assertIn('class="nav-support"', menu)
            self.assertNotIn(guides, header)
            self.assertIn(guides, site.read(f"partials/footer{suffix}.html"))
            self.assertNotIn('class="btn-join"', header)
            self.assertEqual(header.count(f'href="{join}"'), 1)
            self.assertIn(f'href="{join}"', menu.split('id="menu-laboratoire"', 1)[1].split('</ul>', 1)[0])
            members = header.split('class="members-menu"', 1)[1].split('</details>', 1)[0]
            self.assertIn('href="intranet.html"', members)
            self.assertIn('href="https://umr1144.mygrr.net/"', members)
            for page in site.reading_route(header, 'en.html' if suffix else 'index.html'):
                with self.subTest(page=page):
                    source = site.read(page)
                    nav = source.split('<nav class="main-nav"', 1)[1].split('</nav>', 1)[0]
                    if page in {"index.html", "en.html"}:
                        self.assertIn(f'class="brand" href="{page}" aria-current="page"', source)
                    else:
                        self.assertEqual(nav.count('aria-current="page"'), 1)
        self.assertIn('href="tutoriels.html"', site.read("intranet.html"))

    def test_language_switch_matches_metadata_both_ways(self):
        for path, source in public_pages():
            if not (path.startswith("publications/") or path in site.ENGLISH_PAGES
                    or path in site.ENGLISH_PAGES.values()):
                continue
            with self.subTest(page=path):
                links = dict(re.findall(r'<link rel="alternate" hreflang="(.*?)" href="(.*?)">', source))
                switch = re.search(r'class="lang" href="([^"]+)" lang="(en|fr)"', source)
                self.assertEqual(set(links), {"fr", "en", "x-default"})
                self.assertEqual(links["fr"], links["x-default"])
                target = urljoin(url(path), switch[1]).replace("/index.html", "/")
                self.assertEqual(links[switch[2]], target)
                self.assertEqual(links["fr" if switch[2] == "en" else "en"], url(path))

    def test_static_index_contains_all_people_and_pages_in_its_language(self):
        entries = data("assets/data/recherche.json")
        for page, lang in [("search.html", "en"), ("recherche.html", "fr")]:
            source = (ROOT / page).read_text(encoding="utf-8")
            self.assertIn('name="mode" value="html"', source)
            index = source.split('<!-- index-site:debut -->')[1].split('<!-- index-site:fin -->')[0]
            hrefs = set(re.findall('<li><a href="([^"]+)"', index))
            expected = {e.get('en', e['u']) if lang == 'en' else e['u']
                        for e in entries if e.get('lang', lang) == lang}
            self.assertEqual(hrefs, expected)
