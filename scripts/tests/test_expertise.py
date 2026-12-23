"""Recherche, dictionnaire et destination des résultats publics."""
import gzip
import json
from test_site import ROOT, data, site
from functools import lru_cache
import unittest
import expertise


class Expertise(unittest.TestCase):
    def test_sujets_et_masquage(self):
        sujet = dict(id='mot', titre='Épreuve', titre_en='Test', equipe='3', nature='methode',
                     affichage='oui', synonymes='Exemple, Exemples')
        config = dict(recherche={}, sujets=[sujet, dict(sujet, id='cache', titre='Confidentiel', affichage='off')])
        guide = expertise.guide_for(config)
        self.assertNotIn('confidentiel', str(guide).lower())
        for texte in ['épreuve', 'E\u0301preuve', 'Exemples', 'test']:
            self.assertEqual(expertise.tags(texte, guide), ['mot'])
        self.assertFalse(expertise.tags('épreuves et testeur', guide))
        config['sujets'][1]['affichage'] = 'oui'
        with self.assertRaises(ValueError):
            expertise.guide_for(config)

    def test_liens_et_equipes(self):
        @lru_cache(None)
        def page(path):
            return site.read(path)
        index = data('assets/data/recherche.json')
        for row in index:
            self.assertTrue(row['id'])
            self.assertTrue(set(row['eq']) <= set('12345'))
            for lien in (row['u'], row.get('en')):
                if not lien:
                    continue
                nom, _, ancre = lien.partition('#')
                self.assertTrue((ROOT / nom).is_file(), lien)
                if ancre:
                    self.assertIn('id="' + ancre + '"', page(nom), lien)
        for chemin in ['recherche.html', 'search.html']:
            self.assertIn('id="index-people"', page(chemin))
            self.assertIn('data-static-search=""', page(chemin))

    def test_attribution(self):
        art = dict(unite=True, titre='Test', date='2026', ancre='pub-fictif', pmid='123', doi='',
                   equipes=['3'], revue_abr='', membres=['a', 'b'], auteurs=[('A', 'a', 1), ('C', 'c', 2)])
        guide = dict(articles='oui', sujets=[dict(id='mot', termes=['test'])])
        personnes = {i: {} for i in 'abc'}
        rows = list(expertise.article_rows([art, dict(art, retire=True), dict(art, profil_uniquement=True),
                                            dict(art, unite=False)], guide, personnes))
        self.assertEqual(len(rows), 1)
        self.assertEqual(personnes['a']['preuves']['mot'], [rows[0]['u'], rows[0]['en'], '123'])
        self.assertFalse(personnes['b'] or personnes['c'])
        self.assertFalse(list(expertise.article_rows([art], dict(guide, articles='off'), {})))

    def test_compression(self):
        index = data('assets/data/recherche.json')
        for lang in ['fr', 'en']:
            fichier = ROOT / f'assets/data/recherche-{lang}.gz'
            with gzip.open(fichier, 'rt', encoding='utf-8') as stream:
                self.assertEqual(json.load(stream), [entry for entry in index if entry.get('lang', lang) == lang])
            self.assertLess(fichier.stat().st_size, (ROOT / 'assets/data/recherche.json').stat().st_size // 2)

    def test_index_alphabetique(self):
        config = dict(titre_index='Index', titre_index_en='Titles', ordre_index='az')
        self.assertIsNone(expertise.title_index([], config, False))
        entries = [dict(t=t, u='fr', en='en', k='publications') for t in ('Zoé', 'Élodie', 'Antoine', '3D & films')]
        _, _, fr = expertise.title_index(entries, config, False)
        self.assertIn('3D &amp; films', fr)
        self.assertLess(fr.index('Antoine'), fr.index('Élodie'))
        self.assertLess(fr.index('Élodie'), fr.index('Zoé'))
        titre, _, en = expertise.title_index(entries, dict(config, ordre_index='za'), True)
        self.assertEqual(titre, 'Titles')
        self.assertIn('href="en"', en)
        self.assertLess(en.index('Zoé'), en.index('Antoine'))
