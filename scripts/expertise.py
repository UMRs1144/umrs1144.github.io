"""Public search metadata derived from the rendered pages and the existing publication catalogue."""
from html import escape as esc
import json
import re
import unicodedata
from urllib.parse import quote

import publication_html

TYPES = {
    'equipes': ('Équipes', 'Teams'), 'membres': ('Fiches membres', 'People'),
    'projets': ('Axes et projets', 'Research themes and projects'),
    'resultats': ('Résultats', 'Research stories'), 'publications': ('Publications', 'Publications'),
    'ressources': ('Ressources', 'Resources'), 'actualites': ('Actualités', 'News'),
    'pages': ('Autres pages', 'Pages'),
}
CATEGORIES = {'theme': ('Thèmes', 'Topics'), 'pathologie': ('Pathologies', 'Conditions'),
              'methode': ('Méthodes', 'Methods')}


def fold(text):
    text = unicodedata.normalize('NFD', text.lower().replace('œ', 'oe').replace('æ', 'ae'))
    text = re.sub('[\u0300-\u036f]', '', text)
    return re.sub('[^a-z0-9]+', ' ', text).strip()


def guide_for(config):
    guide = {k: v for k, v in config['recherche'].items() if k in (
        'affichage', 'filtres', 'articles', 'taille', 'titre', 'titre_en', 'equipe', 'equipe_en',
        'effacer', 'effacer_en', 'vide', 'vide_en')}
    guide['types'] = TYPES
    guide['sujets'] = []
    used = set()
    for entry in config['sujets']:
        if entry['affichage'] != 'oui':
            continue
        item = {key: entry[key] for key in ('id', 'equipe', 'nature', 'titre', 'titre_en')}
        names = [entry['titre'], entry['titre_en'], *entry.get('synonymes', '').split(','),
                 *entry.get('synonymes_en', '').split(',')]
        item['termes'] = list(dict.fromkeys(fold(x) for x in names if fold(x)))
        if used.intersection(item['termes']):
            raise ValueError('Un terme ne peut pas désigner deux sujets actifs.')
        used.update(item['termes'])
        guide['sujets'].append(item)
    return guide


def tags(text, guide):
    phrase = ' ' + fold(text) + ' '
    return [s['id'] for s in guide['sujets'] if any(' ' + t + ' ' in phrase for t in s['termes'])]


def controls(guide, en):
    lang = 'en' if en else 'fr'
    key = lambda name: esc(guide[name + ('_en' if en else '')])
    types = ''.join(f'<option value="{k}">{v[en]}</option>' for k, v in TYPES.items() if k not in ('membres', 'pages'))
    enabled = guide['filtres'] == 'oui'
    team = 'Team' if en else 'Équipe'
    options = ''.join(f'<option value="{i}">{team} {i}</option>' for i in range(1, 6))
    filters = (f'<select id="search-team" name="equipe" aria-label="{key("equipe")}"><option value="">{key("equipe")}</option>'
               + options + '</select>')
    groups = []
    for kind, labels in CATEGORIES.items():
        links = []
        for s in guide['sujets']:
            if s['nature'] != kind:
                continue
            field = 'titre_en' if en else 'titre'
            target = ('team-' if en else 'equipe-') + s['equipe'] + '.html'
            query = quote(s[field], safe='')
            links.append(f'<li data-topic="{esc(s["id"])}"><a class="topic-link" href="{target}#axes" data-term="{query}">'
                         f'{esc(s[field])}</a><a href="{target}">{team} {s["equipe"]}</a></li>')
        if links:
            groups.append(f'<h3>{labels[en]}</h3><ul>{"".join(links)}</ul>')
    hidden = '' if guide['affichage'] == 'oui' and groups else ' hidden'
    # Team destinations remain usable on a static host with no JavaScript.
    path = 'search.html' if en else 'recherche.html'
    links = (f'<details class="search-paths" aria-labelledby="topics-title"{hidden}>'
             f'<summary><h2 id="topics-title">{key("titre")}</h2></summary>{"".join(groups)}</details>')
    return {'types:' + lang: types if enabled else '', 'filtres:' + lang: filters if enabled else '',
            'pistes:' + lang: links,
            'effacer:' + lang: f'<a class="search-clear" href="{path}">{key("effacer")}</a>'}


def article_rows(articles, guide, people):
    if guide['articles'] != 'oui':
        return
    for p in articles:
        if not p.get('unite') or p.get('retire') or p.get('profil_uniquement'):
            continue
        year = p['date'][:4]
        if not re.fullmatch('[0-9]{4}', year):
            year = 'nd'
        href = lambda en: publication_html.archive_path(year, en) + '#' + p['ancre']
        authors = [(name, mid) for name, mid, pos in p['auteurs'] if mid in people and mid in p['membres']]
        row = dict(u=href(False), en=href(True), k='publications', id=p['ancre'], t=p['titre'],
                   eq=[str(t) for t in p['equipes']], h=[p['doi'], p['pmid']],
                   x=' · '.join(v for v in (p['revue_abr'], p['date'], p['doi'] or p['pmid'],
                                            ', '.join(name for name, mid in authors)) if v))
        # Never turn team membership into personal expertise.
        for topic in tags(p['titre'], guide):
            for name, mid in authors:
                people[mid].setdefault('preuves', {}).setdefault(topic, [row['u'], row['en'], p['pmid'] or p['doi']])
        yield row


def enrich(index, articles, teams, members, news, read, text_of, biography):
    guide = guide_for(json.loads(read('content/exploration.json')))
    by_id = {m['id']: m for m in members}
    keywords = {str(t['num']): t['mots_cles'] for t in teams}
    stories = {n['id']: n for n in news}
    people, axes = {}, []
    for row in index:
        path = row['u']
        row.setdefault('k', 'pages')
        row.setdefault('id', path.removesuffix('.html'))
        row.setdefault('eq', [])
        team = re.fullmatch(r'(?:equipe|team)-([1-5])\.html', path)
        story = re.fullmatch(r'(?:actualites|news)/([a-z0-9-]+)\.html', path)
        if team:
            num = team[1]
            row.update(k='equipes', id='team-' + num, eq=[num])
            page = read(path)
            inquiry = re.search(r'<div class="team-inquiry">(.*?)<p class="question-path">', page, re.S)
            if inquiry:
                row['resume'] = text_of(inquiry[1])
            if row['lang'] == 'fr':
                row['h'].extend(keywords[num])
            # Use only visible content. The English team pages have their own axes.
            pattern = r'<section class="axe" id="(axe-\d+)"[^>]*>\s*<h3[^>]*><span[^>]*>.*?</span>(.*?)</h3>(.*?)</section>'
            for anchor, title, body in re.findall(pattern, page, re.S):
                title = text_of(title)
                if title:
                    axes.append(dict(k='projets', eq=[num], lang=row['lang'], u=path + '#' + anchor,
                                     id=row['id'] + '/' + fold(title).replace(' ', '-'), t=title,
                                     h=[row['t']], x=text_of(body)[:3000]))
        elif path.startswith('membres/'):
            mid = path.rsplit('/', 1)[1][:-5]
            m = by_id[mid]
            row.update(k='membres', id='person-' + mid, eq=[m['equipe']] if m['equipe'] else [])
            people[mid] = row
            for lang, field in [('fr', 'x'), ('en', 'role')]:
                for section in m.get('parcours_fiche', []):
                    if (section.get('cible') in ('question', 'expertises', 'methodes', 'projets', 'ressources', 'collaborations')
                            and section.get('visible_' + lang) != 'off' and section.get('texte_' + lang)):
                        row[field] += ' ' + text_of(section['texte_' + lang])
            row['x'] = ' '.join(filter(None, (row['x'], text_of(biography(m, False)))))
        elif story and story[1] in stories:
            n = stories[story[1]]
            kind = 'resultats' if n['categorie'] == 'Résultats' else 'actualites'
            row.update(k=kind, id='story-' + story[1], eq=[n['equipe']] if n.get('equipe') else [])
        elif path.startswith('publications/') or path.startswith('publications') or path == 'team-2-publications.html':
            row['k'] = 'publications'
            if m := re.search(r'(?:equipe|team)-([1-5])(?:-publications)?\.html$', path):
                row['eq'] = [m[1]]
        elif path in ('plateaux.html', 'facilities.html', 'tutoriels.html', 'tutorials.html'):
            row['k'] = 'ressources'
    index.extend(axes)
    index.extend(article_rows(articles, guide, people))
    for row in index:
        row['s'] = tags(' '.join([row['t'], *row['h'], row['x']]), guide)
        if row['k'] == 'membres':
            row['s_en'] = tags(row['t'] + ' ' + row['role'], guide)
        if row['k'] == 'equipes':
            row['direct'] = [s['id'] for s in guide['sujets'] if s['equipe'] in row['eq']]
    return guide
