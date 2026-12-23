"""Public navigation, reciprocal language links and the script-free index."""
import re
import unittest
from urllib.parse import urljoin

from test_site import ROOT, data, public_pages, site
from seo import BASE as seo_base, url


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
        exceptions = {
            "404.html": "Réponse technique aux erreurs, hors index",
            "charte.html": "Guide de style interne, hors index",
            "intranet.html": "Portail des services internes francophones, hors index",
        }
        indexed = {row.get("en", row["u"]) for row in data("assets/data/recherche.json")}
        pages = {p: s for p, s in public_pages() if '<main' in s and 'http-equiv="refresh"' not in s}
        for path, source in pages.items():
            if path in exceptions:
                self.assertIn('noindex', source)
                continue
            with self.subTest(page=path):
                links = dict(re.findall(r'<link rel="alternate" hreflang="(.*?)" href="(.*?)">', source))
                switch = re.search(r'class="lang" href="([^"]+)" lang="(en|fr)"', source)
                self.assertEqual(set(links), {"fr", "en", "x-default"})
                self.assertEqual(links["fr"], links["x-default"])
                target = urljoin(url(path), switch[1]).replace("/index.html", "/")
                self.assertEqual(links[switch[2]], target)
                self.assertEqual(links["fr" if switch[2] == "en" else "en"], url(path))

                other = target.removeprefix(seo_base) or "index.html"
                self.assertIn(other, pages)
                self.assertIn(f'<html lang="{switch[2]}">', pages[other])
                self.assertIn(f'hreflang="fr" href="{links["fr"]}"', pages[other])
                self.assertIn(f'hreflang="en" href="{links["en"]}"', pages[other])
                if switch[2] == "fr":
                    if path != "search.html":
                        self.assertIn(path, indexed)
                    for link in re.findall(r'<a [^>]+>.*?</a>', source, re.S):
                        if "(FR)" in link:
                            self.assertRegex(link, r'href="[^"]+\.(?:pdf|docx?)"')

    def test_english_profiles_and_teams(self):
        for member in site.load_members():
            source = site.read(site.profile_en(member))
            with self.subTest(person=member["id"]):
                if member["grade"]:
                    self.assertIn(site.en.GRADES[member["grade"]], source)
                if member["orcid"]:
                    self.assertIn("https://orcid.org/" + member["orcid"], source)
                bio = site.member_sections.biography(member, True)
                self.assertEqual('class="profile-presentation"' in source, bool(bio))
                if bio and not member.get('parcours_fiche'):
                    self.assertIn("<h2>Biography</h2>", source)
        for team in site.load_teams():
            source = site.read(f'team-{team["num"]}.html')
            self.assertIn("Team members", source)
            self.assertIn("Team news", source)
            self.assertEqual(source.count('class="carousel-slide featured-slide"'), len(team["publications_phares"]))

    def test_static_index_contains_all_people_and_pages_in_its_language(self):
        entries = data("assets/data/recherche.json")
        for page, lang in [("search.html", "en"), ("recherche.html", "fr")]:
            source = (ROOT / page).read_text(encoding="utf-8")
            self.assertIn('name="mode" value="html"', source)
            index = source.split('<!-- index-site:debut -->')[1].split('<!-- index-site:fin -->')[0]
            hrefs = set(re.findall('<li><a href="([^"]+)"', index))
            # The alphabetical supplement is loaded on demand, even on a static host.
            if any(row['k'] == 'publications' and 'en' in row for row in entries):
                supplement = re.search('<a id="index-papers" href="([^"]+)"', index)[1]
                self.assertIn(supplement, hrefs)
                page_source = site.read(supplement).split('id="alphabet"')[1].split('</main>')[0]
                papers = {urljoin(supplement, ref) for ref in re.findall('<li><a href="([^"]+)"', page_source)}
                self.assertEqual(papers, {r['en' if lang == 'en' else 'u'] for r in entries
                                          if r['k'] == 'publications' and 'en' in r})
                hrefs.update(papers)
            else:
                self.assertNotIn('id="index-papers"', index)
            expected = {e.get('en', e['u']) if lang == 'en' else e['u']
                        for e in entries if e.get('lang', lang) == lang}
            self.assertEqual(hrefs, expected)
