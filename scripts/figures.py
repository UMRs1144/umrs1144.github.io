"""One set of counts for the homepage, the directory and its HTML filters."""
from collections import Counter
from datetime import date
from html import escape as esc
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
OUTSIDE = ('these-soutenue', 'doctorat-annonce')
FILTERS = ('actuel', 'doctorant', *OUTSIDE)
INDICATORS = ('teams', 'people', 'degree', 'book')


def active(m):
    return m['categorie'] not in OUTSIDE


def source_date(root=ROOT):
    """Last committed change to member records. A shallow boundary is not a change."""
    def git(*args):
        return subprocess.check_output(['git', '--no-optional-locks', *args], cwd=root, stderr=subprocess.DEVNULL, text=True).strip()
    try:
        if Path(git('rev-parse', '--show-toplevel')).resolve() != root.resolve():
            return ''
        if git('status', '--porcelain', '--', 'content/membres'):
            return ''
        entry = git('log', '-1', '--format=%P|%cs', '--', 'content/membres')
        parents, _, stamp = entry.partition('|')
        if parents:
            return date.fromisoformat(stamp).isoformat()
    except (OSError, ValueError, subprocess.CalledProcessError):
        pass
    return ''


def stamp(value, english):
    try:
        day = date.fromisoformat((value or '')[:10])
    except ValueError:
        return 'date unavailable' if english else 'date non renseignée'
    label = day.isoformat() if english else day.strftime('%d/%m/%Y')
    return f'<time datetime="{day}">{label}</time>'


def counts(members, theses):
    groups = {m['id']: m['categorie'] for m in members}
    if len(groups) != len(members):
        raise ValueError('Identifiant de fiche en double.')
    c = Counter(groups.values())
    registered = {t['membre'] for t in (theses or {}).get('theses', []) if t['statut'] == 'en cours'}
    return {**{k: c[k] for k in FILTERS}, 'total': len(groups), 'actuel': sum(map(active, members)),
            'matched': sum(groups.get(mid) == 'doctorant' for mid in registered if mid)}


def directory_url(key, en):
    return ('people' if en else 'membres') + f'.html?statut={key}#vue-{key}'


def dates(days, en, catalogue=True):
    names = (('annuaire', 'Directory records' if en else 'Fiches'),
             ('theses', 'Thesis register' if en else 'Registre des thèses'),
             ('publications', 'Catalogue'))
    return ' '.join(f'<span>{label} {stamp(days[key], en)}</span>' for key, label in names
                      if catalogue or key != 'publications')


def homepage(labels, values, days, icon, en):
    urls = dict(teams='teams.html' if en else 'equipes.html', people=directory_url('actuel', en),
                degree=directory_url('doctorant', en),
                book=('publications-en' if en else 'publications') + '.html?unite=1#explorateur')
    order = [labels[f'chiffre{i}'] for i in range(1, 5) if labels[f'chiffre{i}'] != 'off']
    if len(set(order)) != len(order) or set(order) - set(INDICATORS):
        raise ValueError('Vérifier l’ordre des chiffres clés.')
    # Keep a reusable element for each choice so the editor can restore a hidden item in place.
    rows = []
    for key in order + [n for n in INDICATORS if n not in order]:
        hide = '' if key in order else ' hidden'
        rows.append(f'<li data-indicator="{key}"{hide}><a href="{urls[key]}">{icon(key)}<strong>{values[key]}</strong>'
                    f'<span>{esc(labels["chiffres_" + key]) if not hide else ""}</span></a></li>')
    prefix, _, end = labels['chiffres_titre'].rpartition(' ')
    title = (esc(prefix) + ' ' if prefix else '') + '<em>' + esc(end) + '</em>'
    hidden = '' if order else ' hidden'
    note = '' if labels['chiffres_precision'] == 'oui' else ' hidden'
    return (f'<section class="unit-figures" aria-labelledby="figures"{hidden}><div class="container">'
            f'<h2 id="figures">{title if order else ""}</h2><ul>{"".join(rows)}</ul>'
            f'<p class="figure-note"{note}>{esc(labels["chiffres_note"]) if order and not note else ""}</p>'
            f'<p class="figure-dates">{dates(days, en)}</p></div></section>')


def directory(c, settings, days, en):
    keys = ('actuel', *OUTSIDE) if settings['ordre'] == 'actuel' else (*OUTSIDE, 'actuel')
    nav = []
    fallback = []
    for key in (*keys, 'doctorant'):
        text = f'<span data-scope="{key}">{esc(settings[key])}</span> <b>{c[key]}</b>'
        if c[key]:
            nav.append(f'<a href="{directory_url(key, en)}" data-group="{key}">{text}</a>')
        fallback.append(f'<p class="staff-filter" id="vue-{key}">{text} · '
                        f'<a href="#explorateur" data-scope="total">{esc(settings["total"])}</a></p>')
    hidden = '' if settings['liens'] == 'oui' else ' hidden'
    note = '' if settings['explication'] == 'oui' else ' hidden'
    opening = (f'<p>{c["total"]} profiles, including {c["doctorant"]} PhD students. '
               f'{c["matched"]} of these students match an ongoing thesis in the national register.</p>' if en else '')
    block = (f'<div class="staff-scope">{opening}<nav aria-label="{esc(settings["titre"])}"{hidden}>'
             f'{"".join(nav)}</nav><p class="figure-dates">{dates(days, en, False)}</p>'
             f'<details{note}><summary data-scope="titre">{esc(settings["titre"])}</summary>'
             f'<p data-scope="intro">{esc(settings["intro"]) if not note else ""}</p></details></div>')
    return block, ''.join(fallback)
