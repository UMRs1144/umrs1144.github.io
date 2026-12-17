import re
import unittest
from test_site import site, data


class GivingTest(unittest.TestCase):
    def test_links_and_faq(self):
        for en, path in [(False, 'soutenir.html'), (True, 'support.html')]:
            page = site.read(path)
            self.assertIn('<a id="don-continue"', page)
            self.assertIn('"@type":"FAQPage"', page)
            self.assertEqual('id="mecenes"' in page, bool(data("content/mecenes.json").get("mecenes")))
            self.assertTrue(6 <= len(data("content/dons.json")["faq"]) <= 8)
            for n in range(1, 6):
                team = site.read(('team-' if en else 'equipe-') + str(n) + '.html')
                self.assertIn(f'href="{path}?equipe={n}#preparer"', team)
            for n in site.load_news():
                if n['titre'].lower().startswith('focus'):
                    self.assertIn('class="support-team"', site.read(site.news_path(n, en)))
