"""Cas limites fictifs. L’archive reste indépendante des emplacements de la une."""
from unittest.mock import patch
import unittest

from test_site import site, data


class FocusTest(unittest.TestCase):
    def setUp(self):
        self.labels = data('content/accueil-fr.json')
        self.p = dict(doi='10.0000/exemple', pmid='123', date='2026-03', titre='Exemple', retire=False,
                      unite=True, revue='Revue', membres=['a'], auteurs=[('A', 'a', 0), ('B', '', 1)],
                      equipes=[1], ancre='pub-pmid-123', type='article')
        self.n = dict(titre='Question', date='2026-05-01', categorie='Résultats', id='exemple',
                      image='photo.jpg', alt='Photo', resume='Réponse.', equipe='1',
                      annee_article='2026', revue_article='Revue', lien_article='https://pubmed.ncbi.nlm.nih.gov/123/')

    def options(self, news, papers):
        with patch('pathlib.Path.is_file', return_value=True), patch('pathlib.Path.read_bytes', return_value=b'{}'):
            return site.home.options_for(news, papers, self.labels, lambda *args: 'image', lambda n: 'carte', False, '2026-05-20')

    def test_schedule_and_duplicate(self):
        n = self.n
        for changes in (dict(statut='brouillon'), dict(date='2026-05-21'), dict(date_publication='2026-05-22'),
                        dict(annee_article='2027'), dict(date_en_ligne='2026-06-18'), dict(alt=''), dict(image='')):
            self.assertFalse(self.options([dict(n, **changes)], [self.p]))
        self.assertTrue(self.options([dict(n, annee_article='2027', date_en_ligne='2026-04-04')], [self.p]))
        self.assertFalse(self.options([n], [dict(self.p, retire=True)]))
        self.assertFalse(self.options([n], [self.p, dict(self.p, ancre='autre')]))
        duplicate = dict(n, id='autre', lien_article='https://doi.org/10.0000/exemple')
        self.assertEqual(list(self.options([n, duplicate], [self.p])), ['exemple'])
        self.assertEqual(list(self.options([n], [dict(self.p, doi='')])), ['exemple'])
        self.assertEqual(list(site.english_news([dict(n, titre_en='Question')])), [])

    def test_fallback(self):
        for en, anchor in [(False, '#equipes'), (True, '#teams')]:
            def alternative(p):
                return site.home.fallback(p, self.labels, en, '2026-05-20')
            self.assertIn(anchor, alternative([]))
            self.assertIn(anchor, alternative([dict(self.p, date='2027'), dict(self.p, unite=False)]))
            html = alternative([self.p])
            self.assertIn('pubmed.ncbi.nlm.nih.gov/123/', html)
            self.assertIn('Exemple', html)
            self.assertNotIn('Réponse', html)

    def test_source(self):
        rows = site.focus.sources([self.p])
        row = site.focus.match(self.n['lien_article'], rows)
        self.assertEqual(row['auteurs'], [['A', 'a']])
        self.assertFalse(site.focus.match(self.n['lien_article'], rows * 2))
        n = dict(self.n, date_en_ligne='2026-03-14', annee_article='2027',
                 limites='Limite <texte>', limites_en='Limit', type_travail='revue')
        html = site.focus.detail(n, False, row, 'image')
        for s in ['14/03/2026', '2027', 'Revue de la littérature', 'Limite &lt;texte&gt;',
                  'Image de contexte', 'membres/a.html', 'equipe-1.html', 'DOI 10.0000/exemple', 'PMID 123']:
            self.assertIn(s, html)
        self.assertNotIn('pmc.ncbi', html)
        alt = site.focus.detail(dict(n, relations='off', complements='off'), True, row, '')
        self.assertNotIn('10.0000', alt)
        self.assertNotIn('focus-people', alt)
        self.assertIn('Limit', alt)
        self.assertNotIn('&lt;texte&gt;', alt)

    def test_unavailable_photo(self):
        with patch.object(site.glob, 'glob', return_value=['content/actualites/exemple.json']), \
                patch.object(site, 'load_json', return_value=dict(self.n, image='absente.jpg')):
            self.assertFalse(site.load_news('2026-08-03')[0]['image'])
