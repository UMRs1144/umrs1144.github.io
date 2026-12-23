"""Counts, dates, selection and destinations of the unit figures."""
from test_site import data, site
import re
import unittest
import figures


class Figures(unittest.TestCase):
    def test_population(self):
        members = [dict(id=str(n), categorie=c) for n, c in enumerate(
            ('these-soutenue', 'doctorat-annonce', 'permanent', 'doctorant', '', 'doctorant'))]
        theses = {'theses': [dict(membre='2', statut='soutenue'), dict(membre='3', statut='en cours'),
                             dict(membre='3', statut='en cours'), dict(membre='', statut='en cours')]}
        self.assertEqual(figures.counts(members, theses), {
            'total': 6, 'actuel': 4, 'doctorant': 2, 'matched': 1, 'these-soutenue': 1, 'doctorat-annonce': 1})
        self.assertEqual(figures.counts(members, None)['matched'], 0)
        self.assertEqual(len(site.active_members(members)), 4)
        with self.assertRaises(ValueError):
            figures.counts(members + members, theses)

    def test_dates(self):
        self.assertIn('31/12/2026', figures.stamp('2026-12-31T23:59Z', False))
        self.assertIn('2027-01-01', figures.stamp('2027-01-01T00:01Z', True))
        for value in (None, '', '2026', '2026-15-99'):
            self.assertNotIn('<time', figures.stamp(value, True))

    def test_order(self):
        labels = dict(data('content/accueil-fr.json'), chiffre1='degree', chiffre2='off', chiffre3='book',
                      chiffre4='off', chiffres_note='<test>', chiffres_precision='off')
        def render():
            return figures.homepage(labels, dict.fromkeys(figures.INDICATORS, 42),
                                    dict(annuaire='', theses='', publications=''), str, False)
        text = render()
        self.assertLess(text.index('data-indicator="degree"'), text.index('data-indicator="book"'))
        self.assertIn('data-indicator="teams" hidden', text)
        self.assertNotIn('<test>', text)
        self.assertNotIn('&lt;test&gt;', text)
        self.assertNotIn(labels['chiffres_teams'], text)
        labels['chiffres_precision'] = 'oui'
        self.assertIn('&lt;test&gt;', render())
        labels['chiffre2'] = 'book'
        with self.assertRaises(ValueError):
            render()

    def test_directory_filter(self):
        rows = data('assets/data/membres.json')['membres']
        c = figures.counts(rows, data('assets/data/theses.json'))
        self.assertEqual(c['actuel'], sum(m['actuel'] for m in rows))
        for en, name in [(False, 'membres'), (True, 'people')]:
            page = site.read(name + '.html')
            tags = re.findall(r'<li class="member" [^>]+data-tags="([^"]*)"', page)
            self.assertEqual(len(tags), c['total'])
            for k in figures.FILTERS:
                self.assertIn(f'id="vue-{k}"', page)
                self.assertEqual(sum(k in row.split() for row in tags), c[k])
            home = site.read('en.html' if en else 'index.html')
            for k in ('actuel', 'doctorant'):
                self.assertRegex(home, 'href="' + re.escape(figures.directory_url(k, en)) + '".*?<strong>' + str(c[k]) + '</strong>')
