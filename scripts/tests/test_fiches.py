"""Identité, diffusion et provenance des rubriques d'une fiche."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from test_site import ROOT, site
from portraits.diffusion import diffuser


class Fiches(unittest.TestCase):
    def test_vignettes_et_adresses(self):
        members = site.load_members()
        for en, folder in [(False, 'membres'), (True, 'people')]:
            page = site.read(folder + '.html')
            for m in members:
                chemin = folder + '/' + m['id'] + '.html'
                with self.subTest(chemin=chemin):
                    self.assertEqual(page.count(f'id="m-{m["id"]}"'), 1)
                    self.assertIn(f'href="{chemin}"', page)
                    profil = site.read(chemin)
                    self.assertNotRegex(profil, r'<details class="work-authors"><summary>[^<]*<a ')
                    self.assertEqual(profil.count('rel="canonical"'), 1)
                    self.assertIn('rel="canonical" href="' + site.seo.url(chemin) + '"', profil)
                    photo = m['photo'].lstrip('/')
                    if not photo:
                        self.assertIn('class="member-initials" aria-hidden="true"', profil)
                    elif (ROOT / (photo + '.portrait.webp')).exists():
                        self.assertIn(photo + '.portrait.webp', profil)
                        self.assertIn(photo + '.portrait-mini.webp', page)
                        if m['equipe'] and site.active_members([m]):
                            self.assertIn(photo + '.portrait-mini.webp', site.read(
                                ('team-' if en else 'equipe-') + m['equipe'] + '.html'))

    def test_homonyme_changement_et_retrait(self):
        a = dict(id='a', nom='D’Été-Bernard', prenom='Élie', equipe='1')
        b = dict(a, id='b', equipe='2')
        news = dict(categorie='Résultats', titre='Essai', lien_article='https://pubmed.ncbi.nlm.nih.gov/12/', id='essai')
        source = dict(pmid='12', auteurs=[['Élie', 'a']])
        for team in ['1', '3']:
            a['equipe'] = team
            site.member_sections.attach([a, b], [news], [source])
            self.assertIn('actualites/essai.html', site.member_sections.sections(a, 'autre', site.md))
            self.assertFalse(site.member_sections.sections(a, 'autre', site.md, True))
            self.assertFalse(b['focus_lies'])
        site.member_sections.attach([a, b], [dict(news, relations='off')], [source])
        self.assertFalse(a['focus_lies'])

    def test_jeu_isole(self):
        with TemporaryDirectory() as work:
            racine = Path(work) / 'source'
            dossiers = racine / 'content/membres'
            photos = racine / 'assets/img/membres'
            for d in [dossiers, photos]:
                d.mkdir(parents=True)
            for n in range(5):
                for ext in ['', '.portrait.webp', '.portrait-mini.webp']:
                    (photos / f'{n}.jpg{ext}').write_bytes(b'test')
            for i, ids in enumerate([[], [0], [0, 1], [0, 1, 2, 3], [4, 1, 2, 3], [None, 1, 2, 3]]):
                for n in range(4):
                    ref = ids[n] if n < len(ids) else None
                    (dossiers / f'{n}.json').write_text(json.dumps({
                        'photo': '' if ref is None else f'assets/img/membres/{ref}.jpg'}))
                sortie = Path(work) / f'public-{i}'
                self.assertEqual(diffuser(racine, sortie), len(set(ids) - {None}))
                self.assertEqual({f.name for f in (sortie / 'assets/img/membres').iterdir()},
                                 {f'{ref}.jpg{ext}' for ref in ids if ref is not None
                                  for ext in ['', '.portrait.webp', '.portrait-mini.webp']})
                self.assertFalse((sortie / 'content/membres').exists())
                self.assertEqual(len(list(photos.iterdir())), 15)
