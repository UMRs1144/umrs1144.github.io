"""L’accueil est alimenté par des notices vérifiables, y compris sans scripts."""
from html import unescape
import re
import unittest
from test_site import ROOT, site, data


class HomeTest(unittest.TestCase):
    def test_positions(self):
        options = dict.fromkeys(site.home.SLOTS, 'auto')
        for n in range(6):
            entries = {str(i): i for i in range(n)}
            self.assertEqual(site.home.choose(options, entries), (list(range(n)) + [None] * 4)[:4])
        self.assertEqual(site.home.choose(dict(options, carte1='0', carte2='off'), entries), [1, 0, None, 2])
        self.assertEqual(site.home.choose(dict(options, principal='absent'), entries), [0, 1, 2, 3])
        self.assertEqual(site.home.choose(dict(options, principal='off', carte3='1'), entries), [None, 0, 2, 1])

    def test_reference(self):
        for url in ['https://doi.org/10./', 'https://example.org/1/', 'javascript:1',
                    'https://pubmed.ncbi.nlm.nih.gov/0/', 'https://pubmed.ncbi.nlm.nih.gov/123/?q=4']:
            self.assertIsNone(site.home.identifier(url))
        self.assertEqual(site.home.identifier('https://doi.org/10.0000/Test'), ('doi', '10.0000/test'))

    def test_two_languages(self):
        for lang, page in [('fr', 'index'), ('en', 'en')]:
            html = site.read(page + '.html')
            labels = data('content/accueil-' + lang + '.json')
            options = data('assets/data/selection-' + lang + '.json')['choix']
            choice, *cards = site.home.choose(labels, options)
            expected = [n for n in cards if n]
            self.assertEqual(html.count('class="focus-label"'), len(expected))
            self.assertEqual(html.count('class="home-focus"'), int(bool(choice)))
            self.assertEqual(html.count('id="collaborations"'), int(labels['collaborations'] != 'off'))
            links = re.findall(r'<a class="news-card" href="([^"]+)"', html)
            self.assertEqual(len(set(links)), len(links))
            for n in options:
                f = data('content/actualites/' + n + '.json')
                self.assertEqual(f.get('statut', 'publié'), 'publié')
                self.assertTrue(site.home.identifier(f['lien_article']))
                self.assertIn(f['lien_article'], unescape(options[n]['principal']))
                self.assertIn(f['resume_en' if lang == 'en' else 'resume'], unescape(options[n]['principal']))
                alt = 'alt_accueil' if f.get('image_accueil') and f.get('alt_accueil') else 'alt'
                self.assertIn(f[alt + ('_en' if lang == 'en' else '')], unescape(options[n]['principal']))
            if choice:
                lead = html.split('class="home-focus"', 1)[1].split('</section>', 1)[0]
                self.assertLess(lead.index('class="focus-answer"'), lead.index('<figure>'))
                self.assertIn('<figcaption>', lead)
                self.assertNotIn(re.search('href="([^"]+)"', lead)[1], links)
                self.assertIn(re.search('href="(https://[^"]+)"', choice['principal'])[1], lead)
            for block in html.split('class="question-row ')[1:6]:
                self.assertRegex(block, r'<h3 id="ask-[1-5]"><a [^>]+>.+?</a> <span class="question-team">')

    def test_sky(self):
        self.assertNotIn('id="question-1"', site.read('teams.html'))
        for lang, page in [('fr', 'index'), ('en', 'en')]:
            html = site.read(page + '.html')
            labels = data('content/accueil-' + lang + '.json')
            links = site.home.sky(labels, lang == 'en')
            self.assertIn(links, html)
            self.assertEqual(links.count('tabindex="0"'), int('class="sky-links"' in links))
            for n in re.findall('href="#question-([1-5])"', links):
                self.assertIn('id="question-' + n + '" tabindex="-1"', html)
                self.assertIn('id="ask-' + n + '"', html)
            for n in range(1, 6):
                team = site.read(('team-' if lang == 'en' else 'equipe-') + str(n) + '.html')
                item = html.split(f'id="question-{n}"', 1)[1].split('</article>', 1)[0]
                topic = site.home.sky_topics(labels).get(str(n))
                value = ' · ' + site.home.esc(topic) if topic else ''
                self.assertIn(f'<span data-question-topic="{n}">{value}</span>', item)
                for result in re.findall('<p class="team-finding">.*?</p>', team):
                    self.assertIn(result, item)
            self.assertNotIn('<a ', site.home.sky(dict(labels, ciel='off'), False))
            forced = dict(labels, ciel='oui', etoile1='off', etoile2='1', etoile3='1',
                          etoile4='6', etoile5='off', sujet1='" < &')
            self.assertEqual(site.home.sky_topics(forced), {'1': forced['sujet1']})
            self.assertEqual(site.home.sky_topics(dict(forced, ciel='off')), {})
            compact = site.home.sky(forced, False)
            self.assertEqual(compact.count('<a '), 1)
            self.assertIn('class="star-2" tabindex="0"', compact)
            self.assertIn('&quot; &lt; &amp;', compact)
        for src in ('hero-planet', 'courtyard-light'):
            self.assertIn('*{animation:none!important}', site.read('assets/img/brand/' + src + '-still.svg'))
