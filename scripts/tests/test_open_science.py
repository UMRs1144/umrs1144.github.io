"""Private fixtures, no network lookup and no inference from a publication title."""
from test_site import data, site
import unittest
from unittest.mock import patch


class OpenScienceTest(unittest.TestCase):
    def setUp(self):
        self.opts = data('content/science-ouverte.json')['science'] | dict(
            article='oui', affichage='oui', donnees='oui', ordre='2 1 3 4 5')
        self.p = dict(doi='10.0000/exemple', pmid='123', date='2024', titre='Title & reference',
                      unite=True, revue='Exemple', membres=['a'], auteurs=[('A', 'a', 0), ('B', '', 1)],
                      type='article', equipes=[1], retire=False, acces_ouvert='https://example.org/a')
        self.item = dict(id='test', nature='article', pmid='123', affichage='oui')
        self.team = dict(num=1, ressources_ouvertes=[self.item])

    def pick(self, papers=None, **options):
        rows = site.focus.sources([self.p] if papers is None else papers)
        return site.open_science.select([self.team], rows, [], self.opts | options)

    def test_require_open_attributed_and_unambiguous(self):
        self.assertEqual(len(self.pick()), 1)
        self.assertFalse(self.pick([self.p, self.p]))
        for changes in (dict(retire=True), dict(unite=False), dict(profil_uniquement=True),
                        dict(equipes=[2]), dict(acces_ouvert=''), dict(acces_ouvert='http://example.org')):
            self.assertFalse(self.pick([self.p | changes]))
        self.assertFalse(self.pick(article='off'))
        self.assertFalse(self.pick(affichage='off'))
        self.item['affichage'] = 'off'
        self.assertEqual(site.open_science.page(self.pick(), self.opts, True), ('', []))

    def test_reading_does_not_grant_reuse(self):
        items = self.pick()
        for en in (False, True):
            html, index = site.open_science.page(items, self.opts, en)
            self.assertIn('Title &amp; reference', html)
            self.assertNotIn('CC BY', html)
            self.assertIn('Check the terms' if en else 'Vérifiez les droits', html)
            self.assertIn('people/a.html' if en else 'membres/a.html', html)
            self.assertEqual(index[0]['k'], 'ressources')
            self.assertTrue(index[0]['u'].endswith('#r-1-test'))
            self.assertNotIn('href=""', html)
        self.item.update(licence='CC BY 4.0', conditions='https://creativecommons.org/licenses/by/4.0/')
        html, _ = site.open_science.page(self.pick(), self.opts, True)
        self.assertIn('indicate changes', html)
        self.item['conditions'] = 'javascript:example()'
        self.assertFalse(self.pick())

    def test_pmc_requires_both_identifiers(self):
        record = '{"123":{"doi":"10.0000/exemple","ouvert":"PMC123","en_ligne":"2024-01-03","type":"article"}}'
        with patch("pathlib.Path.read_text", return_value=record):
            body, _ = site.open_science.page(self.pick(), self.opts, True)
            self.assertIn('href="https://pmc.ncbi.nlm.nih.gov/articles/PMC123/"', body)
            self.assertIn('href="https://doi.org/10.0000/exemple"', body)
            for different in (dict(doi='10.0000/autre'), dict(pmid='321')):
                body, _ = site.open_science.page(self.pick([self.p | different]), self.opts, True)
                self.assertNotIn('PMC123', body)

    def test_related_works_and_order(self):
        rows = site.focus.sources([self.p])
        other = dict(nature='donnees', id='test', titre='Exemple', titre_en='Sample', version='1',
                     description='Texte', description_en='Text', url='https://example.org/d', affichage='oui')
        extra = dict(num=2, ressources_ouvertes=[other])
        story = dict(categorie='Résultats', id='story', lien_article='https://doi.org/10.0000/exemple')
        entries = site.open_science.select([self.team, extra], rows, [story], self.opts)
        self.assertEqual([x[0] for x in entries], ['r-2-test', 'r-1-test'])
        for en in (False, True):
            html, index = site.open_science.page(entries, self.opts, en)
            self.assertEqual(index[0]['t'], 'Sample' if en else 'Exemple')
            self.assertEqual('story.html' in html, not en)
            self.assertEqual(html.count('/a.html'), 1)
            self.assertIn('r-1-test', site.focus.detail(story, en, rows[0], ''))
        m = dict(id='a', parcours_fiche=[dict(cible='ressources', visible_fr='off')])
        site.member_sections.attach([m], [], rows)
        self.assertNotIn('r-1-test', site.member_sections.sections(m, '', site.md))
        self.assertIn('r-1-test', site.member_sections.sections(m, '', site.md, True))
