"""Static first page and annual tables of contents, independent of the JS explorer."""
from html import escape
from urllib.parse import quote

from publication_catalog import link


def public_articles(catalogue):
    return sorted((a for a in catalogue["articles"] if not a.get("profil_uniquement")),
                  key=lambda a: a["date"], reverse=True)


def by_year(articles):
    years = {}
    for article in articles:
        year = article["date"][:4]
        years.setdefault(year if len(year) == 4 and year.isdigit() else "nd", []).append(article)
    return years


def year_label(year, english):
    return year if year != "nd" else ("Undated" if english else "Sans date")


def archive_path(year, english):
    return f'publications/{year}{"-en" if english else ""}.html'


def year_menu(years, english, selected=None):
    title = "Browse all publications by year" if english else "Parcourir toutes les publications par année"
    links = []
    for year, papers in years.items():
        current = ' aria-current="page"' if year == selected else ""
        links.append(f'<a href="{archive_path(year, english)}"{current}>{year_label(year, english)} <small>({len(papers)})</small></a>')
    return f'<details class="pub-archive"><summary>{title}</summary><nav aria-label="{title}">{"".join(links)}</nav></details>'


def authors(a, english):
    names, previous = [], -1
    for i, (name, mid, pos) in enumerate(a["auteurs"]):
        if not mid and len(a["auteurs"]) > 15 and 10 <= i < len(a["auteurs"]) - 1:
            continue
        if names:
            names.append(", …, " if pos > previous + 1 else ", ")
        label = escape(name)
        if mid:
            href = "people.html#m-" + mid if english else f"membres/{mid}.html"
            label = f'<a class="pubx-member" href="{escape(href)}">{label}</a>'
        names.append(label)
        previous = pos
    if not names:
        return ""
    if a["n_auteurs"] > previous + 1:
        names.append(" et al.")
    if a["n_auteurs"] > 11:
        names.append(f'<span class="pubx-nauthors"> · {a["n_auteurs"]} {"authors" if english else "auteurs"}</span>')
    return f'<p class="pubx-authors">{"".join(names)}</p>'


def short_date(iso, english):
    months = ("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec" if english else
              "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.").split()
    parts = iso.split("-")
    if len(parts) < 2 or not parts[1].isdigit() or not 1 <= int(parts[1]) <= 12:
        return ""
    day = str(int(parts[2])) + " " if len(parts) == 3 and parts[2].isdigit() else ""
    return day + months[int(parts[1]) - 1]


def references(articles, english):
    team = "Team" if english else "Équipe"
    warning = "Retracted article" if english else "Article rétracté"
    rows = []
    for a in articles:
        url = escape(link(a))
        year = a["date"][:4] or "—"
        when = short_date(a["date"], english)
        teams = a["equipes"]
        color = f' t{teams[0]}' if teams else ""
        tags = "".join(f'<span class="pubx-tag t{n}">{team} {n}</span>' for n in teams)
        types = {"synthese": "Review or meta-analysis" if english else "Revue ou méta-analyse",
                 "autre": "Editorial, letter or other work" if english else "Éditorial, lettre ou autre"}
        if a.get("type") in types:
            tags += f'<span class="pubx-tag pubx-tag--type">{types[a["type"]]}</span>'
        if a["retire"]:
            tags += f'<strong class="pubx-tag pubx-tag--warn">{warning}</strong>'
        links = ""
        if a["pmid"]:
            links += f'<a href="{url}" aria-label="PubMed {escape(a["pmid"])}">PubMed</a>'
        if a["doi"]:
            doi = quote(a["doi"], safe="/():;")
            links += f'<a href="https://doi.org/{doi}" aria-label="DOI {escape(a["doi"])}">DOI</a>'
        if a.get("acces_ouvert"):
            label = "Open access" if english else "Accès ouvert"
            links += f'<a href="{escape(a["acces_ouvert"])}">{label}</a>'
        fields = {"volume": "vol. ", "numero": "no. " if english else "n° ", "numero_article": "art. ", "pages": "p. "}
        details = ", ".join(label + str(a[key]) for key, label in fields.items() if a.get(key))
        rows.append(f'<li id="{a["ancre"]}" class="pubx-item{color}"><div class="pubx-when"><span class="pubx-when-d">{when}</span>'
                    f'<span class="pubx-when-y">{escape(year)}</span></div><div class="pubx-body">'
                    f'<h3 class="pubx-title"><a href="{url}">{escape(a["titre"])}</a></h3>{authors(a, english)}'
                    f'<p class="pubx-meta"><cite class="pubx-journal">{escape(a["revue"] or a["revue_abr"])}</cite>'
                    f'{escape(details)}{tags}<span class="pubx-links">{links}</span></p></div></li>')
    return "\n".join(rows)


def archive_content(years, year, english):
    back = "publications-en.html" if english else "publications.html"
    label = "Search all publications" if english else "Rechercher dans toutes les publications"
    papers = years[year]
    filters = "Filter this year" if english else "Filtrer cette année"
    filter_link = f'<a href="{back}?de={year}&amp;a={year}#explorateur">{filters}</a>' if year.isdigit() else ""
    return f'''<main id="contenu">
<section class="page-hero"><div class="container">
  <a href="{back}">← {label}</a>
  <h1>Publications · {year_label(year, english)}</h1>
</div></section>
<section class="container block">
  {year_menu(years, english, year)}
{filter_link}
  <h2>{len(papers)} publication{"s" if len(papers) != 1 else ""}</h2>
  <ol class="pubx-list">{references(papers, english)}</ol>
  <a href="#contenu">↑ {"Back to top" if english else "Haut de page"}</a>
</section>
</main>'''
