"""Public and reversible article selections. No cross-reference by name."""
from collections import Counter
from itertools import combinations
from unittest.mock import patch
import re
import unittest

from test_site import site, data


class NetworkTest(unittest.TestCase):
    def setUp(self):
        self.paper = dict(titre='Example', revue='Journal', revue_abr='J.', date='2026', type='article',
                          auteurs=[('A', 'a', 1), ('Other', 'c', 2)], n_auteurs=2, membres=['a', 'b'],
                          pmid='123', ancre='pub-pmid-123', doi='', equipes=[1], unite=False, retire=False)
        self.n = dict(id='test', titre='Example', categorie='Résultats', lien_article='https://pubmed.ncbi.nlm.nih.gov/123/')
        self.people = [dict(id=i, nom=i.upper(), prenom=i, equipe='1', categorie='chercheur',
                            email='test@example.org' if i == 'a' else '') for i in 'abc']
        self.network = site.network

    def test_links(self):
        for en, name in [(True, 'people'), (False, 'membres')]:
            self.assertEqual(self.network.address(self.n, self.paper, en), name + '.html#co-pub-pmid-123')
        for change in (dict(statut='brouillon'), dict(categorie='Prix'), dict(evenement=True), dict(reseau='off'),
                       dict(relations='equipes'), dict(relations='auteurs'), dict(relations='off'), dict(complements='off')):
            self.assertFalse(self.network.anchor(dict(self.n, **change), self.paper))
        for change in (dict(retire=True), dict(ancre='pub-pmid-12?q'), dict(ancre='pub-pmid-012'),
                       dict(profil_uniquement=True), dict(membres=['b']), dict(auteurs=[])):
            self.assertFalse(self.network.anchor(self.n, dict(self.paper, **change)))

    def test_byline_and_privacy(self):
        rows = site.focus.sources([self.paper])
        for en, folder in [(True, 'people'), (False, 'membres')]:
            labels = self.network.labels(en)
            def render(news, **changes):
                with patch.object(self.network, 'labels', return_value=dict(labels, **changes)):
                    return self.network.directory(news, rows, [self.paper], self.people,
                                                  lambda m: 'mailto:' + m['email'], site.focus.match, en)
            html = render([self.n, self.n], contacts='oui', auteurs='<A>')
            self.assertEqual(html.count('id="co-pub-pmid-123"'), 1)
            self.assertIn('&lt;A&gt;', html)
            self.assertIn('A, Other', html)
            self.assertIn('mailto:test@example.org', html)
            self.assertIn(folder + '/a.html', html)
            self.assertNotIn(folder + '/c.html', html)
            self.assertNotIn(folder + '/b.html', html)
            self.assertIn('unconfirmed' if en else 'non établie', html)
            self.assertNotIn('mailto:', render([self.n], contacts='off'))
            self.assertNotIn('co-story', render([dict(self.n, reseau='off')]))
            self.assertIn('class="co-choice" hidden', render([self.n], choix='off'))

    def test_graph_equivalent(self):
        cards = self.people
        cards[2]['direction'] = [('A', 'a'), ('Unknown', '')]
        catalogue = dict(membres=cards, references=[self.paper])
        for en in [False, True]:
            html = self.network.catalogue(catalogue, [self.paper], en)[2]
            self.assertIn('#pub-pmid-123', html)
            self.assertIn('Catalogue association only' if en else 'Rattachement au catalogue uniquement', html)
            self.assertIn('#directions', html)
            self.assertIn('/b.html', html)
            self.assertIn('/c.html', html)
            self.assertNotIn('Unknown', html)

    def test_all_shared_articles(self):
        # The catalogue is refreshed independently of editorial content.
        graph = data('assets/data/membres.json')
        for name in self.network.PAGES:
            html = site.read(name)
            self.assertCountEqual([row['ancre'] for row in graph['references']], re.findall(r'<li id="(pub-[^"]+)">', html))
            pages = {}
            for page, anchor in re.findall(r'href="\.\./(publications/[^"#]+\.html)#(pub-[^"]+)"', html):
                if page not in pages:
                    pages[page] = set(re.findall(r'id="(pub-[^"]+)"', site.read(page)))
                self.assertIn(anchor, pages[page])

    def test_graph_integrity(self):
        """Une notice par ancre. Une fiche rattachée ne vaut pas nécessairement signature."""
        graph = data('assets/data/membres.json')
        records = {p['ancre']: p for p in data('assets/data/publications.json')['articles']
                   if not p.get('retire') and not p.get('profil_uniquement')}
        members = {m['id'] for m in graph['membres']}
        refs = graph['references']
        self.assertEqual(len(refs), len({r['ancre'] for r in refs}))
        self.assertEqual(len(refs), graph['totaux']['articles_rattaches'])
        co = Counter()
        cosigned = 0
        for ref in refs:
            record = records[ref['ancre']]
            linked = members.intersection(record['membres'])
            self.assertGreaterEqual(len(linked), 2)
            self.assertEqual(linked, set(ref['membres']))
            signed = list(dict.fromkeys(mid for _, mid, _ in record['auteurs'] if mid in linked))
            self.assertEqual(ref.get('signataires', ref['membres']), signed)
            cosigned += len(signed) >= 2
            co.update(combinations(sorted(signed), 2))
        self.assertEqual(cosigned, graph['totaux']['articles_cosignes'])
        for m in graph['membres']:
            expected = {other: co[tuple(sorted([m['id'], other]))] for other in members}
            self.assertEqual(m['coauteurs'], {k: v for k, v in expected.items() if v})
            self.assertNotIn('email', m)
            self.assertNotIn('photo', m)
            self.assertNotIn(m['id'], m['coauteurs'])
            self.assertTrue(set(m['coauteurs']) <= members)
