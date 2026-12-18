"""Contrôles du site construit, archives et fiches comprises."""
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import unittest
from urllib.parse import unquote, urljoin, urlsplit, parse_qs

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as site
import quality


def data(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def public_pages():
    for path in ROOT.rglob('*.html'):
        if path.relative_to(ROOT).parts[0] not in {'admin', 'partials', 'scripts', 'services', 'node_modules', '.git'}:
            yield path.relative_to(ROOT).as_posix(), path.read_text(encoding='utf-8')


class Links(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.ids, self.urls = set(), set()
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        for key in ('href', 'src', 'data-to'):
            if key in attrs:
                self.urls.add(('mailto:' if key == 'data-to' else '') + attrs[key])
        if tag == 'meta' and attrs.get('http-equiv', '').lower() == 'refresh':
            self.urls.add(re.split('url=', attrs['content'], flags=re.I)[-1].strip())


class PublicTest(unittest.TestCase):
    def test_links(self):
        pages = {name: Links(s) for name, s in public_pages()}
        approved = set(data('content/adresses.json')['adresses'])
        errors = set()
        def verify(name, href):
            url = urlsplit(urljoin('https://umrs1144.fr/' + name, href))
            if url.scheme == 'mailto':
                params = parse_qs(url.query)
                for addresses in [unquote(url.path), *params.get('cc', []), *params.get('bcc', [])]:
                    for address in addresses.split(','):
                        if address.strip() and address.strip() not in approved:
                            errors.add('Courriel non référencé ' + address)
            elif url.hostname in ('umrs1144.fr', 'www.umrs1144.fr', 'umrs1144.github.io'):
                target = unquote(url.path).lstrip('/')
                if target.endswith('/') or not target:
                    target += 'index.html'
                anchor = unquote(url.fragment)
                if not (ROOT / target).is_file():
                    errors.add('Cible absente ' + target + ' (' + name + ')')
                elif anchor and target in pages and anchor not in pages[target].ids:
                    errors.add('Ancre absente ' + target + '#' + anchor + ' (' + name + ')')
        for name, page in pages.items():
            for href in page.urls:
                verify(name, href)
        for script in (ROOT / 'assets/js').glob('*.js'):
            for href in re.findall(r'mailto:[^"\s\']+@[^"\s\'?]+', script.read_text()):
                verify(script.name, href)
        self.assertFalse(errors, '\n'.join(sorted(errors)[:30]))

    def test_members(self):
        key = lambda name: re.sub('[^a-z0-9]', '', site.norm(name))
        for m in site.load_members():
            with self.subTest(member=m['id']):
                self.assertEqual(key(m['id']), key(m['nom_complet']))
                source = site.read(site.member_url(m))
                heading = re.search(r'<h1[^>]*>(.*?)</h1>', source, re.S)[1]
                self.assertEqual(key(site.text_of(heading)), key(m['nom_complet']))
                grade = data('content/membres/' + m['id'] + '.json').get('grade')
                if grade:
                    self.assertIn(grade, site.GRADES)

    def test_leads_and_titles(self):
        members = site.load_members()
        for team in site.load_teams():
            for axis in team['axes']:
                for name in axis.get('responsables', []):
                    self.assertTrue(len(name.split()) > 1 or '<a ' in site.person_link(name, members), name)
        papers = data('assets/data/publications.json')['articles']
        for team in site.load_teams():
            papers.extend(team['publications_phares'])
        for paper in papers:
            self.assertRegex(paper['titre'], r'^(?!Ψ)[^\W_]|^[“"‘«\[(]', paper['titre'])

    def test_research_questions_include_official_team_names(self):
        teams = site.load_teams()
        translations = data('content/teams-en.json')
        for page in ('index.html', 'unite.html', 'en.html', 'unit.html', 'teams.html'):
            english = page in site.ENGLISH_PAGES
            titles = [translations[str(t['num'])]['title'] if english else t['titre']
                      for t in teams]
            names = re.findall(r'<span class="question-team">([^<]+)</span>', site.read(page))
            # Compare the published typography (including apostrophes) of each official name.
            self.assertEqual([unescape(name).split() for name in names],
                             [unescape(quality.punctuation(site.esc(title), english)).split()
                              for title in titles], page)

    def test_counts(self):
        members = data('assets/data/membres.json')['membres']
        for number in range(1, 6):
            active = [m for m in members if str(m['equipe']) == str(number)
                      and m['categorie'] not in ('these-soutenue', 'doctorat-annonce')]
            n = len(active)
            d = sum(m['categorie'] == 'doctorant' for m in active)
            for page in ('index', 'unite', 'equipes', f'equipe-{number}', 'en', 'teams', f'team-{number}', 'unit'):
                text = site.read(page + '.html')
                label = (f'{n} member{"s" if n != 1 else ""}, including {d} PhD student{"s" if d != 1 else ""}' if page+'.html' in site.ENGLISH_PAGES
                         else f'{n} membre{"s" if n != 1 else ""}, dont {d} doctorant{"s" if d > 1 else ""}')
                self.assertIn(f'data-team-count="{number}">{label}<', text, page)
