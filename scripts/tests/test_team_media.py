"""Non-régression des questions avec des médias partiels et des choix locaux."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import team_media as m  # noqa: E402


class TeamMedia(unittest.TestCase):
    def setUp(self):
        self.src = 'assets/img/met-vaisseau.jpg'
        self.team = dict(num=1, illustration=self.src)
        self.news = dict(id='essai', equipe='1', image=self.src, alt='Exemple', alt_en='Sample',
                         categorie='Résultats', titre='Essai', lien_article='https://doi.org/10.0000/exemple',
                         annee_article='2024')

    def test_description_par_image_equipe_et_langue(self):
        foreign = dict(self.news, equipe='3', alt='Autre')
        other = dict(self.news, image='autre.jpg', alt='Autre')
        def alt(en=False):
            return m.visual(self.team, 'visuel_question', [foreign, other, self.news], en)['description']
        self.assertEqual('Exemple', alt())
        self.assertEqual('Sample', alt(True))
        self.team['visuel_question'] = dict(image=self.src, alt='', alt_en='Test')
        self.assertEqual('', alt())
        self.assertEqual('Test', alt(True))
        self.team['visuel_question']['affichage'] = 'off'
        self.assertFalse(m.visual(self.team, 'visuel_question', [], False))
        self.assertFalse(m.visual(self.team, 'scene_equipe', [], True))

    def test_resultat_inadmissible(self):
        self.assertTrue(m.result(self.team, [self.news], False))
        self.assertFalse(m.result(self.team, [self.news], True))
        for champ in [dict(equipe='2'), dict(evenement=True), dict(lien_article=''), dict(annee_article='')]:
            self.assertFalse(m.result(self.team, [dict(self.news, **champ)], False))
        for cle in ('off', 'retire'):
            self.assertFalse(m.result(dict(self.team, focus_question=cle), [self.news], False))

    def test_integrite_et_cadrage(self):
        def photo(*args, **kwargs):
            return '<picture></picture>'
        for genre in ('donnees', 'schema', 'equipe', 'contexte'):
            self.team['visuel_question'] = dict(image=self.src, type=genre, legende='A & B', cadre='haut')
            html = m.question(self.team, 'Q ?', '', [], photo)
            self.assertIn('A &amp; B', html)
            self.assertEqual('frame-haut' in html, genre == 'contexte')
            self.assertIn('<picture>', html)
            self.assertNotIn('<picture>', m.question(self.team, 'Q?', '', [], photo, True))
        self.assertFalse(m.question(self.team, '', '', [], photo))
        self.assertFalse(m.question(dict(self.team, affichage_question='off'), 'Q ?', '', [], photo))

    def test_scientific_media(self):
        new = dict(image=self.src, type='schema', alt='Coupe', alt_en='Section',
                   legende='Paroi', legende_en='Wall', source='https://example.org/study', credit='Labo')
        for key in ('visuel_question', 'scene_equipe'):
            for bad in (dict(alt_en=' '), dict(credit=None), dict(source='javascript:alert(1)'),
                        dict(source='https://user@example.com/'), dict(image='../autre.jpg'), dict(type='autre')):
                with self.subTest(key=key, bad=bad), self.assertRaises(ValueError):
                    m.validate({key: dict(new, **bad)})
            team = dict(self.team, **{key: new})
            m.validate(team)
            self.assertEqual('Section', m.visual(team, key, [], True)['description'])
            team[key] = dict(new, affichage='off', alt='')
            m.validate(team)
            self.assertFalse(m.visual(team, key, [], False))
            team[key] = dict(new, image='')
            fallback = m.visual(team, key, [self.news], False)
            self.assertNotIn('credit', fallback)
            self.assertNotIn('source', fallback)
            self.assertEqual(bool(fallback), key == 'visuel_question')
