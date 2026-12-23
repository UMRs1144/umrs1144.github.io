"""Static reading paths for the member network. Join on catalogue identifiers only."""
from html import escape as esc
import json
from pathlib import Path
import re

import publication_html

ROOT = Path(__file__).resolve().parents[1]
PAGES = ('publications/reseau.html', 'publications/network.html')


def labels(english):
    name = 'reseau-en' if english else 'reseau-fr'
    return json.loads((ROOT / f'content/{name}.json').read_text(encoding='utf-8'))['reseau']


def anchor(n, row):
    """Either a verified article or no shortcut. The body of a withdrawn Focus is never used."""
    if (n.get('categorie') not in ('Résultats', 'Results') or n.get('evenement')
            or n.get('statut', 'publié') != 'publié' or n.get('reseau') == 'off'
            or n.get('relations') not in (None, '', 'auto') or n.get('complements') == 'off'
            or not re.fullmatch('pub-(?:pmid-[1-9][0-9]{0,8}|[a-f0-9]{20})', row.get('ancre', ''))
            or row.get('retire') or row.get('profil_uniquement')
            or not any(a[1] and ('membres' not in row or a[1] in row['membres']) for a in row.get('auteurs', []))):
        return ''
    return 'co-' + row['ancre']


def address(n, row, english):
    target = anchor(n, row)
    return (('people.html#' if english else 'membres.html#') + target) if target else ''


def profile(mid, name, english):
    folder = 'people' if english else 'membres'
    return f'<a href="{folder}/{esc(mid)}.html">{esc(name)}</a>'


def affiliation(p, en):
    if p.get('unite'):
        return 'UMR-S 1144 listed in the affiliations' if en else 'UMR-S 1144 citée en affiliation'
    return 'UMR-S 1144 affiliation unconfirmed' if en else 'Affiliation à l’UMR-S 1144 non établie'


def panel(n, paper, members, contact, options, en):
    target = anchor(n, paper)
    if not target:
        return ''
    ids, people = [], []
    for name, mid, pos in paper['auteurs']:
        if not mid or mid not in members or mid not in paper['membres'] or mid in ids:
            continue
        ids.append(mid)
        member = members[mid]
        team = member['equipe']
        assignment = ''
        if team and member['categorie'] not in ('these-soutenue', 'doctorat-annonce'):
            path, label = ('team', 'Team') if en else ('equipe', 'Équipe')
            assignment = f'<a href="{path}-{team}.html">{label} {team}</a>'
        email = ''
        public = ' data-contact="' + esc(mid) + '"' if member['email'] else ''
        if options['contacts'] == 'oui' and public:
            label = esc(options['contact'])
            email = f'<a class="co-mail" href="{esc(contact(member))}" aria-label="{label} · {esc(name)}">{label}</a>'
        people.append(f'<li class="t{team or 0}">{profile(mid, name, en)}<span{public}>{assignment}{email}</span></li>')
    if not ids:
        return ''
    reference = []
    if paper['pmid']:
        pmid = esc(paper['pmid'])
        reference.append(f'<a href="https://pubmed.ncbi.nlm.nih.gov/{pmid}/">PMID {pmid}</a>')
    if paper['doi']:
        doi = esc(paper['doi'])
        reference.append(f'<a href="https://doi.org/{doi}">DOI {doi}</a>')
    names = ', '.join(esc(a[0]) for a in paper['auteurs'])
    complete = len(paper['auteurs']) == paper['n_auteurs']
    credit = 'signature' if complete else 'incomplet'
    single = '' if len(ids) > 1 else f'<p data-network="unique">{esc(options["unique"])}</p>'
    date = ' '.join(filter(None, (publication_html.short_date(paper['date'], en), paper['date'][:4])))
    source = esc(' · '.join(filter(None, (paper['revue'], date))))
    story = ('news/' if en else 'actualites/') + esc(n['id']) + '.html'
    return (f'<article class="co-story" id="{target}" tabindex="-1" data-people="{" ".join(ids)}">'
            f'<div><p class="co-source">{source}</p><h2>{esc(paper["titre"])}</h2>'
            f'<div class="co-refs">{"".join(reference)}</div><p>{affiliation(paper, en)}</p>'
            f'<details><summary data-network="{credit}">{esc(options[credit])}</summary><p>{names}</p></details></div>'
            f'<div><h3 data-network="auteurs">{esc(options["auteurs"])}</h3>{single}<ul>{"".join(people)}</ul>'
            f'<p class="co-note" data-network="precision">{esc(options["precision"])}</p>'
            f'<div class="co-refs"><a href="{story}" data-network="lecture">{esc(options["lecture"])}</a>'
            f'<a href="#constellation" data-network="retour">{esc(options["retour"])}</a></div></div></article>')


def directory(news, rows, papers, members, contact, match, en):
    opts = labels(en)
    by_id = {m['id']: m for m in members}
    records = {p['ancre']: p for p in papers if not p['retire']}
    panels = {}
    for n in news:
        if n['categorie'] not in ('Résultats', 'Results'):
            continue
        row = match(n.get('lien_article'), rows)
        key = anchor(n, row)
        if not key or key in panels or row['ancre'] not in records:
            continue
        article = panel(n, records[row['ancre']], by_id, contact, opts, en)
        if article:
            panels[key] = (n['titre'].removeprefix('Focus · '), article)
    items = list(panels.items())
    if opts['ordre'] == 'inverse':
        items.reverse()
    links = ''.join(f'<li><a href="#{key}">{esc(title)}</a></li>' for key, (title, _) in items)
    menu = ''
    if links:
        hidden = '' if opts['choix'] == 'oui' else ' hidden'
        menu = (f'<details class="co-choice"{hidden}><summary data-network="titre">{esc(opts["titre"])}</summary>'
                f'<ol>{links}</ol></details>')
    return (f'<div class="co-reader" data-mode="{opts["selection"]}" data-order="{opts["ordre"]}"'
            f' data-chart="{opts["interaction"]}">'
            + ''.join(x[1] for x in panels.values()) + f'<div class="co-nav">{menu}'
            f'<a href="{PAGES[en]}" data-network="liste">{esc(opts["liste"])}</a></div></div>')


def catalogue(data, articles, en):
    """One row per shared record and per supervision, including associations outside the byline."""
    opts = labels(en)
    tr = lambda fr, eng: eng if en else fr
    directory_url = 'people.html' if en else 'membres.html'
    cards = {m['id']: m for m in data['membres']}
    papers = {p['ancre']: p for p in articles}
    groups = {}
    def person(mid):
        m = cards[mid]
        return profile(mid, m['prenom'] + ' ' + m['nom'], en)
    for r in data['references']:
        p = papers[r['ancre']]
        year = p['date'][:4]
        if not re.fullmatch('[0-9]{4}', year):
            year = 'nd'
        href = publication_html.archive_path(year, en) + '#' + p['ancre']
        confirmed = [mid for _, mid, _ in p['auteurs'] if mid in cards and mid in r['membres']]
        other = [mid for mid in r['membres'] if mid in cards and mid not in confirmed]
        credit = ', '.join(person(mid) for mid in confirmed)
        if other:
            credit += '<br>' + tr('Rattachement au catalogue uniquement', 'Catalogue association only')
            credit += ' · ' + ', '.join(person(mid) for mid in other)
        groups.setdefault(year, []).append(
            f'<li id="{p["ancre"]}"><h3><a href="{href}">{esc(p["titre"])}</a></h3>'
            f'<p>{esc(p["revue_abr"])} · {affiliation(p, en)}</p><p>{credit}</p></li>')
    thesis = []
    for mid, m in cards.items():
        supervisors = [person(i) for _, i in m.get('direction', []) if i in cards and i != mid]
        if supervisors:
            thesis.append(f'<li>{person(mid)} · {tr("Direction", "Supervision")} · {", ".join(supervisors)}</li>')
    title, note = opts['liste'], opts['introduction']
    links, chapters = [], []
    for year in sorted(groups, reverse=opts['ordre'] != 'inverse'):
        label = publication_html.year_label(year, en)
        links.append(f'<a href="#y-{year}">{label} ({len(groups[year])})</a>')
        chapters.append(f'<section id="y-{year}"><h2>{label}</h2><ol>{"".join(groups[year])}</ol>'
                        f'<a href="#annees">{tr("Retour aux années", "Back to years")}</a></section>')
    if thesis:
        links.append(f'<a href="#directions">{esc(opts["theses"])}</a>')
        chapters.append(f'<section id="directions"><h2>{esc(opts["theses"])}</h2><ul>{"".join(thesis)}</ul></section>')
    main = (f'<section class="page-hero"><div class="container"><a href="{directory_url}#constellation">'
            f'← {esc(opts["retour"])}</a><h1>{esc(title)}</h1><p>{esc(note)}</p></div></section>'
            f'<div class="container block co-list"><nav id="annees" aria-label="{esc(title)}">{"".join(links)}</nav>'
            f'{"".join(chapters)}</div>')
    return title, note, main
