"""Questions et illustrations. Les seuls textes scientifiques sont ceux des équipes."""
from html import escape as esc
import re
from urllib.parse import urlsplit

from home import ROOT, identifier

MODEL = (ROOT / 'partials/question.html').read_text(encoding='utf-8').strip()


def validate(team):
    """Align the file and administration paths with the intranet editor."""
    for key in ('visuel_question', 'scene_equipe'):
        m = team.get(key) or {}
        if not isinstance(m, dict):
            raise ValueError(f'{key} · objet attendu')
        if m.get('affichage') == 'off' or not m.get('image'):
            continue
        path = m['image']
        if (not isinstance(path, str) or not re.fullmatch(r'/?assets/img/[\w./-]+\.(?:jpe?g|png|webp)', path, re.I)
                or '..' in path or not (ROOT / path.lstrip('/')).is_file()):
            raise ValueError(f'{key} · image locale introuvable ou invalide')
        for field in ('alt', 'alt_en', 'legende', 'legende_en', 'credit'):
            if not isinstance(m.get(field), str) or not m[field].strip():
                raise ValueError(f'{key} · renseigner {field} ou masquer le visuel')
        if m.get('type') not in ('contexte', 'donnees', 'schema', 'equipe'):
            raise ValueError(f'{key} · préciser le type de visuel')
        if m.get('source'):
            url = urlsplit(m['source'])
            if url.scheme != 'https' or not url.hostname or url.username is not None or any(c.isspace() for c in m['source']):
                raise ValueError(f'{key} · source HTTPS publique attendue')


def visual(team, key, news, english):
    settings = team.get(key) or {}
    if settings.get('affichage') == 'off':
        return {}
    scene = key == 'scene_equipe'
    src = settings.get('image') or ('' if scene else team['illustration'])
    if not src or not (ROOT / src.lstrip('/')).is_file():
        return {}
    alt, cap = ('alt_en', 'legende_en') if english else ('alt', 'legende')
    # Reuse a caption only for the exact same image from the same team, in its own language.
    existing = next((s for s in team.get('diaporama', []) if s['image'] == src), {})
    article = next((s for s in news if s.get('image') == src and s.get('equipe') == str(team['num'])), {})
    auto = not settings.get('image')
    desc = (existing.get(alt) or article.get(alt) or existing.get(cap) or '') if auto else ''
    caption = (existing.get(cap) or article.get(alt) or '') if auto else ''
    # Removing a custom image restores the existing illustration with its own credits.
    return dict({} if auto else settings, image=src.lstrip('/'), description=desc if auto else settings.get(alt, ''),
                caption=caption if auto else settings.get(cap, ''))


def figure(m, picture, english, *, where='detail', reused=False):
    if not m:
        return ''
    tr = lambda fr, en: en if english else fr
    src = m['image']
    thumb = where == 'home'
    role = {'contexte': tr('Image de contexte', 'Context image'), 'donnees': tr('Données de l’étude', 'Study data'),
            'schema': tr('Schéma', 'Diagram'), 'equipe': tr('Vie de l’équipe', 'Team life')}.get(m.get('type'), '')
    links = []
    if not thumb:
        links.append(f'<a href="{esc(src)}">{tr("Agrandir l’image", "View full image")}</a>')
        if m.get('source'):
            links.append(f'<a href="{esc(m["source"])}">{tr("Source", "Source")}</a>')
    info = [] if thumb and not m.get('type') else [role, m['caption']]
    words = ' · '.join([esc(x) for x in info + [m.get('credit'), m.get('licence')] if x] + links)
    fit = m.get('cadre') if m.get('type') == 'contexte' else ''
    crop = ' frame-' + fit if fit in ('haut', 'centre', 'bas', 'gauche', 'droite') else ''
    css = 'question-illustration' if thumb else 'field-image'
    art = '' if reused else picture(src, m['description'], css, responsive=True)
    tag = 'div' if reused else 'figure'
    subtitle = 'p' if reused else 'figcaption'
    caption = f'<{subtitle}>{words}</{subtitle}>' if words else ''
    return f'<{tag} class="field-view field-{where}{crop}">{art}{caption}</{tag}>'


def result(team, news, english):
    choice = team.get('focus_question') or 'auto'
    for n in news:
        if (n.get('equipe') != str(team['num']) or n['categorie'] != 'Résultats'
                or choice not in ('auto', n['id']) or n.get('evenement')
                or not identifier(n.get('lien_article')) or not n.get('annee_article')
                or (english and not (n.get('titre_en') and n.get('resume_en')))):
            continue
        path = 'news' if english else 'actualites'
        name = n['titre_en' if english else 'titre'].removeprefix('Focus · ')
        return (f'<p class="team-finding"><span>Focus · {esc(n["annee_article"])}</span>'
                f'<a href="{path}/{esc(n["id"])}.html">{esc(name)}</a></p>')
    return ''


def question(team, text, summary, news, picture, english=False):
    if not text or team.get('affichage_question') == 'off':
        return ''
    num = team['num']
    m = visual(team, 'visuel_question', news, english)
    # A plate already visible in the header is linked at full size, never downloaded twice.
    header = [team['illustration']] if english else [s['image'] for s in team.get('diaporama', [])]
    reused = bool(m and m['image'] in [s.lstrip('/') for s in header])
    destinations = {
        'axes': ('#axes', 'Research themes' if english else 'Axes de recherche'),
        'membres': ('#membres', 'People' if english else 'Membres'),
        'publications': (f'publications/{"team" if english else "equipe"}-{num}.html', 'Publications'),
        'plateaux': ('facilities.html', 'Facilities') if english else ('plateaux.html', 'Plateaux'),
        'contact': ('contact-en.html' if english else 'contact.html', 'Contact'),
        'annuaire': (f'people.html?equipe={num}', 'Directory') if english else (f'membres.html?equipe={num}', 'Annuaire'),
    }
    paths = ''
    defaults = [dict(cible=k) for k in destinations if k != 'annuaire']
    if team.get('liens_question') != 'off':
        for link in team.get('parcours_question', defaults):
            if link.get('cible') not in destinations or link.get('affichage') == 'off':
                continue
            url, label = destinations[link['cible']]
            name = link.get('en' if english else 'fr') or label
            paths += f'<a href="{url}">{esc(name)}</a>'
    summary = team.get('texte_question_en' if english else 'texte_question_fr') or summary
    return MODEL.format(number=num, question=esc(text).replace(' ?', ' ?'),
                        summary=f'<p>{esc(summary)}</p>' if summary else '', paths=paths,
                        figure=figure(m, picture, english, reused=reused), focus=result(team, news, english))
