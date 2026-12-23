"""L’essai d’un lot ne doit pouvoir modifier que des copies de fiches connues."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import apercu_medias as media


class MediaPreview(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.batch = base / 'lot' / 'lot.json'
        self.batch.parent.mkdir()
        (self.batch.parent / 'image.jpg').write_bytes(b'image')
        self.root = base / 'copie'
        self.member = self.root / 'content/membres/test.json'
        self.team = self.root / 'content/equipes/equipe-2.json'
        for card in (self.member, self.team):
            card.parent.mkdir(parents=True)
            card.write_text('{"titre":"Test"}')

    def apply(self, changes):
        self.batch.write_text(json.dumps(changes))
        media.populate(self.root, self.batch)

    def test_partial_batch(self):
        self.apply(dict(membres=dict(test=dict(photo='image.jpg', presentation='Bonjour')),
                        equipes={'equipe-2': dict(visuel_question=dict(image='image.jpg'))}))
        self.assertEqual(media.read(self.member)['titre'], 'Test')
        self.assertTrue((self.root / media.read(self.member)['photo']).is_file())
        self.assertTrue((self.root / media.read(self.team)['visuel_question']['image']).is_file())
        self.assertEqual(media.inventory(self.root)['membres']['test'],
                         dict(photo=True, presentation=True, presentation_en=False))
        self.apply(dict(membres=dict(test=dict(photo=''))))
        self.assertFalse(media.inventory(self.root)['membres']['test']['photo'])
        self.assertTrue((self.batch.parent / 'image.jpg').exists())

    def test_reject(self):
        with self.assertRaises(ValueError):
            media.preview(self.batch, media.ROOT / 'apercu')
        for fields in [dict(photo='../image.jpg'), dict(email='new'), dict(photo='https://example.org/x.jpg'),
                       dict(presentation='<script>'), dict(photo=True)]:
            with self.assertRaises(ValueError):
                self.apply(dict(membres=dict(test=fields)))
        with self.assertRaises(ValueError):
            self.apply(dict(membres={'../equipes/equipe-2': dict(presentation='non')}))
        self.assertEqual(media.read(self.member), dict(titre='Test'))
