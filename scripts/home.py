"""Public homepage selections. No drafts or full directory data in the preview."""
import hashlib
import network
from datetime import datetime
from html import escape as esc
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SLOTS = ('principal', 'carte1', 'carte2', 'carte3')
STORY = (ROOT / 'partials/resultat.html').read_text(encoding='utf-8').strip()


def identifier(url):
    m = re.fullmatch(r'https://pubmed\.ncbi\.nlm\.nih\.gov/([1-9][0-9]{0,8})/?', url or '')
    if m:
        return 'pmid', m[1]
    m = re.fullmatch(r'https://doi\.org/(10\.[0-9]{4,9}/[^\s<>"\\]+)', url or '', re.I)
    return ('doi', m[1].lower()) if m else None


def choose(options, entries):
    """Reserve manual positions before filling automatic ones in publication order."""
    order = [options[key] for key in SLOTS]
    remaining = iter(key for key in entries if key not in order)
    selected = []
    for key in order:
        if key == 'off':
            selected.append(None)
        else:
            selected.append(entries[key] if key in entries else entries.get(next(remaining, None)))
    return selected


def related(paper, labels, english):
    """Use only the catalogue's linked byline, in order. Never infer from team membership."""
    people = 'people' if english else 'membres'
    links = []
    for name, mid, pos in (paper or {}).get('auteurs', []):
        if mid and mid in paper['membres'] and re.fullmatch('[a-z0-9-]+', mid):
            links.append(f'<li><a href="{people}/{mid}.html">{esc(name)}</a></li>')
    if len(links) < 2:
        return ''
    reference = ' · '.join(filter(None, (paper['revue'], paper['date'])))
    return (f'<p class="eyebrow" data-label="auteurs">{esc(labels["auteurs"])}</p>'
            f'<ul class="coauthors">{"".join(links)}</ul>'
            f'<p class="byline-source"><a href="{esc(paper["url"])}">{esc(paper["titre"])}</a>'
            f' <span>{esc(reference)}</span></p>')


def feature(n, labels, picture, english):
    prefix, team = ('news', 'Team') if english else ('actualites', 'Équipe')
    kind, ref = identifier(n['lien_article'])
    reference = 'PMID ' + ref if kind == 'pmid' else 'DOI ' + ref
    invitation = ('<a class="read-on" href="#collaborations"><span data-label="repere">'
                  + esc(labels['repere']) + '</span> <span aria-hidden="true">↓</span></a>')
    caption = n.get('legende_en' if english else 'legende') or n['alt']
    data = n.get('nature_accueil' if n.get('image_accueil') else 'nature_image') == 'donnees'
    story = STORY.replace('data-label="contexte"', 'data-label="donnees"') if data else STORY
    return story.format(
        team=' · ' + team + ' ' + esc(n['equipe']) if n.get('equipe') else '',
        year=esc(n['annee_article']), title=esc(n['titre'].removeprefix('Focus · ')),
        question=esc(labels['question']), answer=esc(n['texte'] if english else n['resume']),
        story=prefix + '/' + esc(n['id']) + '.html', lire=esc(labels['lire']),
        url=esc(n['lien_article']), journal=esc(n['revue_article']), reference=esc(reference),
        link=invitation, picture=picture(n.get('image_accueil') or n['image'], n['alt']),
        contexte=esc(labels['donnees' if data else 'contexte']), caption=esc(caption),
        credit=' · ' + esc(n['credit_image']) if n.get('credit_image') else '')


def options_for(news, papers, labels, picture, card, english, today=None):
    today = today or datetime.now(ZoneInfo('Europe/Paris')).date().isoformat()
    references = {}
    for paper in papers:
        if paper['retire'] or paper.get('profil_uniquement'):
            continue
        for field in ('doi', 'pmid'):
            if paper.get(field):
                key = (field, str(paper[field]).lower())
                existing = references.setdefault(key, paper)
                if existing and existing['ancre'] != paper['ancre']:
                    references[key] = None
    entries, seen = {}, set()
    for n in news:
        if n['categorie'] not in ('Résultats', 'Results') or n.get('evenement'):
            continue
        if (n.get('statut', 'publié') != 'publié' or (n.get('date_publication') or n['date']) > today
                or (n.get('date_en_ligne') or '') > today):
            continue
        ref = identifier(n.get('lien_article'))
        if n.get('image_accueil') and (n.get('alt_accueil') or n.get('alt_accueil_en')):
            n = dict(n, alt=n.get('alt_accueil_en' if english else 'alt_accueil'))
        if not ref or not all(n.get(k) for k in ('annee_article', 'revue_article', 'alt', 'texte' if english else 'resume')):
            continue
        photo = n.get('image_accueil') or n.get('image')
        if not photo or not (ROOT / photo.lstrip('/')).is_file():
            continue
        paper = references.get(ref)
        if not paper or (n['annee_article'] > today[:4] and not n.get('date_en_ligne')):
            continue
        key = paper['ancre'] if paper else ref
        if key in seen:
            continue
        seen.add(key)
        data = (ROOT / 'content/actualites' / (n['id'] + '.json')).read_bytes()
        # Git blob ID for an optimistic check against the same news file in Drupal.
        sha = hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
        entries[n['id']] = {
            'titre': n['titre'], 'sha': sha, 'principal': feature(n, labels, picture, english),
            'reseau': network.address(n, paper, english),
            'carte': card(n), 'auteurs': related(dict(paper, url=n['lien_article']), labels, english),
        }
    return entries


def fallback(papers, labels, english, today=None):
    today = today or datetime.now(ZoneInfo('Europe/Paris')).date().isoformat()
    for p in papers:
        if (not p.get('unite') or p.get('retire') or p.get('profil_uniquement') or not p.get('titre')
                or not p.get('revue') or not p.get('date') or p['date'] > today):
            continue
        url = ('https://pubmed.ncbi.nlm.nih.gov/' + p['pmid'] + '/' if p.get('pmid')
               else 'https://doi.org/' + p.get('doi', ''))
        if identifier(url):
            return (f'<section class="block container focus-alternative"><h2 data-label="publication">{esc(labels["publication"])}</h2>'
                    f'<p><a href="{esc(url)}">{esc(p["titre"])}</a><br>{esc(p["revue"])} · {esc(p["date"])}</p></section>')
    anchor = '#teams' if english else '#equipes'
    return (f'<p class="container focus-alternative"><a href="{anchor}" data-label="questions">'
            f'{esc(labels["questions"])}</a></p>')


def sky_topics(labels):
    """Keep the same topics in the sky and in the questions, including on small screens."""
    if labels['ciel'] == 'off':
        return {}
    teams = (labels[f'etoile{i}'] for i in range(1, 6))
    return {n: labels['sujet' + n] for n in teams if n in ('1', '2', '3', '4', '5')}


def sky(labels, english):
    """The five stars correspond to existing links. No extra stop without scripting."""
    links, seen, topics = [], set(), sky_topics(labels)
    for pos in range(1, 6):
        team = labels[f'etoile{pos}']
        if team not in topics or team in seen:
            continue
        seen.add(team)
        subject = esc(topics[team])
        name = 'Team' if english else 'Équipe'
        tab = '-1' if links else '0'
        links.append(f'<a href="#question-{team}" class="star-{pos}" tabindex="{tab}" '
                     f'aria-label="{name} {team} · {subject}" aria-describedby="ask-{team}">'
                     f'<span>{team} · {subject}</span></a>')
    toolbar = (f'<div class="sky-links" role="toolbar" aria-label="{esc(labels["titre_ciel"])}">'
               f'{"".join(links)}</div>') if links else ''
    return (toolbar + f'<button type="button" class="sky-motion" hidden data-start="{labels["mouvement"]}" '
            f'data-stop="{esc(labels["pause_ciel"])}" data-play="{esc(labels["reprise_ciel"])}"></button>')


def still_art(write):
    """Separate, on-demand still images preserve the original artwork and animation."""
    for name in ('hero-planet', 'courtyard-light'):
        src = (ROOT / f'assets/img/brand/{name}.svg').read_text(encoding='utf-8')
        rules = '*{animation:none!important}.lamp.still{opacity:.9}'
        write(f'assets/img/brand/{name}-still.svg', src.replace('</style>', rules + '</style>'))


def render(news, papers, picture, card, write, labels, english=False):
    lang = 'en' if english else 'fr'
    entries = options_for(news, papers, labels, picture, card, english)
    lead, *others = choose(labels, entries)
    html = lead['principal'] if lead else ''
    alternative = fallback(papers, labels, english) if not entries else ''
    if labels['principal'] != 'off' and not entries:
        html = alternative
    authors = lead['auteurs'] if lead else ''
    link = esc(labels['destination'])
    if lead and lead['reseau'] and labels.get('cible_reseau') == 'article':
        html = html.replace('href="#collaborations"', f'href="{esc(lead["reseau"])}"')
    elif not authors:
        html = html.replace('href="#collaborations"', f'href="{link}"')
    if 'href="#collaborations"' not in html:
        html = html.replace('aria-hidden="true">↓', 'aria-hidden="true">→')
    if labels['collaborations'] == 'off':
        html = re.sub('<a class="read-on".*?</a>', '', html)
    collab = (f'<section class="home-collab" id="collaborations"><div class="container"><div>'
              f'<h2 data-label="titre">{esc(labels["titre"])}</h2>'
              f'<a data-link="destination" class="read-on" href="{link}">'
              f'<span data-label="explorer">{esc(labels["explorer"])}</span> <span aria-hidden="true">→</span></a></div>'
              f'<div data-authors>{authors}</div></div></section>')
    grid = (f'<section class="block home-highlights"><div class="container"><div class="section-head">'
            f'<h2 data-label="selection">{esc(labels["selection"])}</h2>'
            f'<a data-link="catalogue" href="{esc(labels["catalogue"])}">'
            f'<span data-label="archives">{esc(labels["archives"])}</span> →</a></div>'
            '<div class="news-grid">{cards}</div></div></section>')
    # Only public, already eligible stories. This optional resource is never fetched by homepage visitors.
    preview = {'choix': entries, 'collaboration': collab, 'grille': grid, 'alternative': alternative}
    write(f'assets/data/selection-{lang}.json', json.dumps(preview, ensure_ascii=False))
    cards = ''.join(item['carte'] for item in others if item)
    return {f'ciel:{lang}': sky(labels, english), f'principal:{lang}': html,
            f'collaboration:{lang}': collab if labels['collaborations'] != 'off' else '',
            f'selection:{lang}': grid.replace('{cards}', cards) if cards else ''}
