"""Join a published result to a single public record, independent of its editorial date."""
from datetime import date
from html import escape as esc
import json
import re
import network

from home import ROOT, identifier

TEMPLATE = (ROOT / 'partials/lecture.html').read_text(encoding='utf-8').strip()
TYPES = {'revue': ('Revue de la littérature', 'Literature review'),
         'article': ('Article de recherche', 'Research article'),
         'meta': ('Revue systématique et méta-analyse', 'Systematic review and meta-analysis'),
         'synthese': ('Synthèse', 'Review'), 'autre': ('', '')}


def sources(papers):
    # Europe PMC fields are keyed by both identifiers. Never match titles or surnames.
    records = json.loads((ROOT / 'content/publications-focus.json').read_text(encoding='utf-8'))
    rows = []
    for p in papers:
        if p['retire'] or p.get('profil_uniquement') or not (p['pmid'] or p['doi']):
            continue
        row = {k: p[k] for k in ('pmid', 'doi', 'equipes')}
        row['annee'] = p['date'][:4]
        row['ancre'] = p.get('ancre', '')
        row['auteurs'] = [[name, mid] for name, mid, _ in p['auteurs']
                          if mid and mid in p['membres'] and re.fullmatch('[a-z0-9-]+', mid)]
        rec = records.get(p['pmid'])
        if rec and rec['doi'].lower() == p['doi'].lower():
            date.fromisoformat(rec['en_ligne'])
            row.update(rec)
        elif p['type'] == 'synthese':
            row['type'] = 'synthese'
        if not row.get('ouvert') and p.get('acces_ouvert', '').startswith('https://'):
            row['acces'] = p['acces_ouvert']
        if p.get('unite') and p['pmid']:
            row['affilie'] = True
            if row.get('ouvert') or row.get('acces'):
                row.update(titre=p['titre'], revue=p.get('revue_abr') or p.get('revue', ''),
                           lecture=('https://pmc.ncbi.nlm.nih.gov/articles/' + row['ouvert'] + '/'
                                    if row.get('ouvert') else row['acces']))
        rows.append(row)
    return rows


def match(url, rows):
    key = identifier(url)
    if not key:
        return {}
    field, ref = key
    found = [row for row in rows if row[field].lower() == ref]
    return found[0] if len(found) == 1 else {}


def detail(n, english, row, image):
    def tr(fr, en):
        return en if english else fr

    def addition(field, heading):
        value = n.get(field + tr('', '_en'))
        return f'<h2>{heading}</h2><p>{esc(value)}</p>' if value else ''

    def link(url, label):
        return f'<a href="{esc(url)}">{esc(label)}</a>'

    kind = n.get('type_travail')
    if not kind or kind == 'auto':
        kind = row.get('type')
    work = TYPES.get(kind, ('', ''))[english]
    journal = ', '.join(filter(None, (n.get('revue_article'), n.get('annee_article'))))
    url = n.get('lien_article', '')
    key = identifier(url)
    refs = dict([key]) if key else {}
    if n.get('complements') != 'off':
        refs.update(row)
    links = []
    if refs.get('pmid'):
        links.append(link(url if key[0] == 'pmid' else 'https://pubmed.ncbi.nlm.nih.gov/' + refs['pmid'] + '/', 'PMID ' + refs['pmid']))
    if refs.get('doi'):
        links.append(link(url if key[0] == 'doi' else 'https://doi.org/' + refs['doi'], 'DOI ' + refs['doi']))
    if re.fullmatch('PMC[0-9]+', refs.get('ouvert', '')):
        links.append(link('https://pmc.ncbi.nlm.nih.gov/articles/' + refs['ouvert'] + '/', tr('Texte intégral libre', 'Open full text')))
    elif refs.get('acces'):
        links.append(link(refs['acces'], tr('Texte intégral libre', 'Open full text')))
    for anchor, fr, en in refs.get('science', []):
        target = tr('publications/science-ouverte.html', 'publications/open-science.html')
        links.append(link(target + '#' + anchor, tr('Accès et réutilisation', 'Access and reuse')))
    if url and not key:
        links.append(link(url, tr('Consulter la source', 'View source')))
    network_url = network.address(n, row, english)
    if network_url:
        text = n.get(tr('libelle_reseau', 'libelle_reseau_en')) or tr('Explorer les collaborations', 'Explore collaborations')
        links.append(link(network_url, text))
    online = n.get('date_en_ligne') or refs.get('en_ligne', '')
    stamp = ''
    if online:
        day = date.fromisoformat(online)
        stamp = ('<p>' + tr('En ligne le ', 'First online ') +
                 f'<time datetime="{online}">{tr(day.strftime("%d/%m/%Y"), online)}</time></p>')
    if image:
        role = (tr('Données de l’étude', 'Study data') if n.get('nature_image') == 'donnees'
                else tr('Image de contexte', 'Context image'))
        caption = n.get('legende' + tr('', '_en')) if not n.get('image_accueil') else ''
        credit = n.get('credit_image') if not n.get('image_accueil') else n.get('credit_article')
        words = ' · '.join(filter(None, (role, caption or n.get('alt'), credit)))
        image = f'<figure>{image}<figcaption>{esc(words)}</figcaption></figure>'
    elif n.get('category_image'):
        image = f'<figure><img src="{esc(n["category_image"])}" width="600" height="360" alt="" loading="lazy"></figure>'
    directory = tr('membres/', 'people/')
    profiles = [link(directory + mid + '.html', name) for name, mid in row.get('auteurs', [])]
    teams = [link(tr('equipe-', 'team-') + str(i) + '.html', tr('Équipe ', 'Team ') + str(i))
             for i in row.get('equipes', []) if i in range(1, 6)]
    mode = n.get('relations')
    if mode in ('off', 'equipes'):
        profiles = []
    if mode in ('off', 'auteurs'):
        teams = []
    people = ''
    if profiles or teams:
        heading = tr('Retrouver les signataires', 'Find the authors')
        intro = tr('Dans l’annuaire de l’unité', 'In the unit directory')
        people = (f'<section class="focus-people"><h2>{heading}</h2><p class="eyebrow">{intro}</p>'
                  + ''.join('<ul><li>' + '</li><li>'.join(group) + '</li></ul>' for group in (profiles, teams) if group)
                  + '</section>')
    body = n.get('corps_html') or '<p>' + esc(n.get(tr('resume', 'texte'), '')) + '</p>'
    return TEMPLATE.format(body=body, image=image, people=people,
                           heading=tr('Référence de l’article', 'Article reference'),
                           info=esc(' · '.join(filter(None, (work, journal)))), date=stamp,
                           links=''.join('<p>' + a + '</p>' for a in links),
                           limits=addition('limites', tr('Limites', 'Limitations')),
                           next=addition('suite', tr('Question suivante', 'Next question')))
