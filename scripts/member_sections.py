"""Rubriques facultatives. La biographie reste dans ses deux champs historiques."""
from html import escape
import focus

TITLES = {
    'question': ('Ma question de recherche', 'My research question'),
    'presentation': ('Présentation', 'Biography'),
    'expertises': ('Expertises', 'Expertise'),
    'methodes': ('Méthodes', 'Methods'),
    'projets': ('Projets', 'Projects'),
    'focus': ('Résultats en lumière', 'Research highlights'),
    'ressources': ('Ressources', 'Resources'),
    'collaborations': ('Collaborations', 'Collaborations'),
}


def attach(members, news, sources):
    """Only explicit bylines. Never infer authorship from the person's team."""
    by_id = {m['id']: m for m in members}
    for m in members:
        m['focus_lies'] = []
        m['science'] = [entry for src in sources if src.get('science') and
                        any(mid == m['id'] for _, mid in src['auteurs']) for entry in src['science']]
    for n in news:
        if n['categorie'] != 'Résultats' or n.get('relations') in ('off', 'equipes'):
            continue
        row = focus.match(n.get('lien_article'), sources)
        for mid in {mid for _, mid in row.get('auteurs', [])} & by_id.keys():
            by_id[mid]['focus_lies'].append(n)


def biography(m, english=False):
    row = next((r for r in m.get('parcours_fiche', []) if r['cible'] == 'presentation'), {})
    if row.get('visible_en' if english else 'visible_fr') == 'off':
        return ''
    return m.get('presentation_en' if english else 'presentation', '')


def sections(m, role, md, english=False):
    lang = 'en' if english else 'fr'
    titles = TITLES.copy()
    if role in ('ingenieur-technicien', 'gestionnaire'):
        titles.update(question=('Ma mission', 'My role'), methodes=('Outils et méthodes', 'Tools and methods'))
    order = {item['cible']: item for item in m.get('parcours_fiche', []) if item['cible'] in titles}
    result = []
    for key in dict.fromkeys([*order, *titles]):
        row = order.get(key, {})
        if row.get('visible_' + lang) == 'off':
            continue
        if key == 'presentation':
            body = md(biography(m, english))
        elif key == 'focus':
            prefix = 'news/' if english else 'actualites/'
            links = []
            for n in m.get('focus_lies', []):
                if english and not (n.get('titre_en') and n.get('resume_en')):
                    continue
                if row.get('selection') and n['id'] not in row['selection']:
                    continue
                title = n['titre_en' if english else 'titre']
                links.append(f'<li><a href="{prefix}{escape(n["id"])}.html">{escape(title)}</a></li>')
            body = '<ul>' + ''.join(links) + '</ul>' if links else ''
        else:
            body = md(row.get('texte_' + lang, '').strip())
        if key == 'ressources' and m.get('science'):
            path = 'publications/open-science.html' if english else 'publications/science-ouverte.html'
            body += '<ul>' + ''.join(f'<li><a href="{path}#{entry[0]}">{escape(entry[1 + english])}</a></li>'
                                     for entry in m['science']) + '</ul>'
        if body:
            label = escape(row.get(lang, '').strip() or titles[key][english])
            result.append(f'<section class="profile-{key}"><h2>{label}</h2>{body}</section>')
    return '<div class="profile-editorial">' + ''.join(result) + '</div>' if result else ''
