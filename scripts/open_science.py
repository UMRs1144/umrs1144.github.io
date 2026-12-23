"""Public selection. Published references, affiliations and bylines stay in the catalogue."""
from html import escape as esc
import re
from urllib.parse import urlsplit

import focus

PAGES = ('publications/science-ouverte.html', 'publications/open-science.html')
KINDS = {'article': ('Article', 'Article'), 'logiciel': ('Logiciel', 'Software'),
         'donnees': ('Jeu de données', 'Dataset'), 'protocole': ('Protocole', 'Protocol'),
         'atlas': ('Atlas', 'Atlas'), 'depot': ('Dépôt', 'Repository')}


def secure(value):
    parsed = urlsplit(value)
    return (parsed.scheme == 'https' and parsed.hostname and not parsed.username
            and not re.search(r'[\s\\<>"]', value))


def select(teams, rows, news, opts):
    """Filter before making links. Never upgrade a personal work to a unit resource."""
    for n in news:
        if n['categorie'] == 'Résultats' and n.get('complements') != 'off':
            src = focus.match(n.get('lien_article'), rows)
            if src.get('affilie'):
                src['focus'] = n['id']
                if n.get('titre_en') and n.get('resume_en'):
                    src['focus_en'] = n['id']
    selected = []
    by_team = {str(t['num']): t for t in teams}
    order = opts['ordre'].split()
    if sorted(order) != list('12345'):
        raise ValueError('Science ouverte : ordre des cinq équipes incorrect.')
    for num in order:
        t = by_team.get(num, {})
        for item in t.get('ressources_ouvertes', []):
            kind = item['nature']
            if (opts['affichage'] != 'oui' or item['affichage'] != 'oui'
                    or kind not in KINDS or opts[kind] != 'oui'):
                continue
            mid = item.get('pmid')
            row = focus.match('https://pubmed.ncbi.nlm.nih.gov/' + mid + '/', rows) if mid else {}
            if mid and (not row.get('affilie') or int(num) not in row['equipes']):
                continue
            article = kind == 'article'
            url = row.get('lecture', '') if article else item.get('url', '')
            if not secure(url) or (article and not row.get('titre')):
                continue
            if (not article and not all(item.get(k) for k in ('titre', 'titre_en', 'description',
                                                               'description_en', 'version'))):
                continue
            if item.get('conditions') and not secure(item['conditions']):
                continue
            key = 'r-' + num + '-' + item['id']
            if not re.fullmatch('r-[1-5]-[a-z0-9-]{1,60}', key):
                raise ValueError('Identifiant de ressource invalide.')
            title = [row['titre']] * 2 if article else [item['titre'], item['titre_en']]
            selected.append((key, num, item, row, url, title))
            t.setdefault('science_path', [path + '#' + key for path in PAGES])
            t.setdefault('science', [opts['titre'], opts['titre_en']])
            if row:
                row.setdefault('science', []).append([key, *title])
    return selected


def link(url, label):
    return f'<a href="{esc(url)}">{esc(label)}</a>'


def entry(data, opts, en):
    key, num, item, row, url, titles = data
    suffix = '_en' if en else ''
    def tr(fr, english):
        return english if en else fr
    def label(k):
        return esc(opts[k + suffix])
    kind = item['nature']
    article = kind == 'article'
    heading = KINDS[kind][en]
    if article and row.get('type') in ('synthese', 'revue', 'meta'):
        heading = focus.TYPES[row['type']][en]
    stamp = row['annee'] if article else item['version']
    meta = ' · '.join(filter(None, (heading, stamp, row.get('revue') if article else '')))
    desc = item.get('description' + suffix, '')
    team = link(tr('equipe-', 'team-') + num + '.html', tr('Équipe ', 'Team ') + num)
    refs = []
    if row:
        refs.append(link('https://pubmed.ncbi.nlm.nih.gov/' + row['pmid'] + '/', 'PMID ' + row['pmid']))
        if row.get('doi'):
            refs.append(link('https://doi.org/' + row['doi'], 'DOI ' + row['doi']))
        if row.get('focus' + suffix):
            refs.append(link(tr('actualites/', 'news/') + row['focus' + suffix] + '.html',
                             tr('Lire le Focus', 'Read the highlight')))
    authors = [link(tr('membres/', 'people/') + mid + '.html', name) for name, mid in row.get('auteurs', [])]
    def group(links, title=''):
        return ('<p>' + (title + ' · ' if title else '') + ' · '.join(links) + '</p>') if links else ''
    rights = tr('Vérifiez les droits auprès de la source avant toute réutilisation.',
                'Check the terms with the source before reusing this work.')
    if item.get('conditions') and item.get('licence'):
        rights = link(item['conditions'], item['licence'])
        if item['conditions'] == 'https://creativecommons.org/licenses/by/4.0/':
            rights += tr(' · Citez les auteurs et la source, indiquez la licence et signalez les modifications.',
                         ' · Credit the authors and source, link to the licence and indicate changes.')
    body = (f'<article class="open-entry t{num}" id="{key}"><div>'
            f'<p class="eyebrow">{team} · {esc(meta)}</p><h2>{esc(titles[en])}</h2>'
            + ('<p>' + esc(desc) + '</p>' if desc else '') + group(refs)
            + group(authors, tr('Signataires dans l’annuaire', 'Authors in the directory')) + '</div>'
            + f'<div class="open-use"><a class="btn btn-accent" href="{esc(url)}">'
            + label('lire' if article else 'ouvrir') + ' →</a>'
            + f'<p class="eyebrow">{label("usage")}</p><p>{rights}</p></div></article>')
    return body, dict(id=key, k='ressources', t=titles[en], u=PAGES[en] + '#' + key, lang=tr('fr', 'en'),
                      eq=[num], h=[opts['titre' + suffix], meta],
                      x=' '.join(filter(None, [desc, row.get('doi'), item.get('licence'), row.get('pmid'),
                                               *(name for name, _ in row.get('auteurs', []))])))


def page(items, opts, en):
    if not items:
        return '', []
    suffix = '_en' if en else ''
    home = link('en.html' if en else 'index.html', 'Home' if en else 'Accueil')
    back = link('publications-en.html' if en else 'publications.html', 'Publications')
    crumb = 'Breadcrumb' if en else 'Fil d’Ariane'
    nav, entries, index = {}, [], []
    for data in items:
        key, num = data[:2]
        nav.setdefault(num, link('#' + key, ('Team ' if en else 'Équipe ') + num))
        html, result = entry(data, opts, en)
        entries.append(html)
        index.append(result)
    return (f'<section class="page-hero"><div class="container">'
            f'<nav class="breadcrumb" aria-label="{crumb}">{home} / {back} / {esc(opts["titre" + suffix])}</nav>'
            f'<h1>{esc(opts["titre" + suffix])}</h1><p>{esc(opts["intro" + suffix])}</p></div></section>'
            '<div class="container open-works"><nav aria-label="' + ('Teams' if en else 'Équipes') + '">'
            + ''.join(nav.values()) + '</nav>' + ''.join(entries) + '</div>'), index
