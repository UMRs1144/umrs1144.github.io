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
            href = f"people/{mid}.html" if english else f"membres/{mid}.html"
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


def controls(a, english):
    """Readable citation text includes only documented authors and identifiers."""
    names = ", ".join(r[0] for r in a["auteurs"][:6])
    if names and a["n_auteurs"] > 6:
        names += " et al."
    ref = ". ".join(filter(None, (names, a["titre"], a["revue"] or a["revue_abr"], a["date"], a.get("volume"),
                                  a.get("pages") or a.get("numero_article"), "doi:" + a["doi"] if a["doi"] else link(a))))
    rows = []
    if a.get("hal"):
        rows.append(f'<a href="https://hal.science/{escape(a["hal"])}">HAL {escape(a["hal"])}</a>')
    c = a.get("citations")
    if c:
        rows.append(f'<span>{c["nombre"]} citation{"s" if c["nombre"] != 1 else ""} · {c["source"]} · '
                    f'<time datetime="{c["date"]}">{c["date"]}</time></span>')
    label = "Copy reference" if english else "Copier la référence"
    rows.append(f'<button hidden class="pubx-copy" type="button" data-copy="{escape(ref)}">{label}</button>'
                '<span role="status"></span>')
    return "".join(rows)


def associations(a, english):
    if not a.get("rattachements"):
        return ""
    folder, label = ("people", "Members") if english else ("membres", "Membres")
    links = ", ".join(f'<a class="pubx-member" href="{folder}/{mid}.html">{escape(name)}</a>'
                      for mid, name in a["rattachements"].items())
    return f'<span class="pubx-authors">{label} · {links}</span>'


def exports(english):
    return ('<div class="archive-exports" data-catalog="../assets/data/publications.json" hidden>'
            + ("Export these publications" if english else "Exporter ces publications")
            + ''.join(f'<button type="button" data-format="{key}">{label}</button>'
                      for key, label in (("csv", "CSV"), ("bib", "BibTeX"), ("ris", "RIS")))
            + '<span role="status"></span></div>')


def team_content(papers, n, english):
    back, team, label = ("publications-en", "Team", "Filter these publications") if english else (
        "publications", "Équipe", "Filtrer ces publications")
    return f'''<section class="page-hero"><div class="container">
<a href="{"team" if english else "equipe"}-{n}.html">← {team} {n}</a>
<h1>Publications · {team} {n}</h1>
<p>{"All works linked to current team members, including earlier affiliations." if english else "Tous les travaux rattachés aux membres actuels de l’équipe, y compris sous d’autres affiliations."}</p>
</div></section>
<section class="container block">
<a href="{back}.html?eq={n}&amp;unite=0#explorateur">{label}</a>
{exports(english)}
<h2>{len(papers)} publications</h2>
<ol class="pubx-list">{references(papers, english)}</ol>
<a href="#contenu">↑ {"Back to top" if english else "Haut de page"}</a>
</section>'''


def chart(title, rows, english, percent=False):
    height = len(rows) * 32
    maximum = max([v for _, v in rows] + [1])
    bars, cells = [], []
    for position, (label, number) in enumerate(rows):
        y = 32 * position
        value = (f"{number:.1f}%" if english else f"{number:.1f}".replace(".", ",") + " %") if percent else str(number)
        width = 228 * number / maximum
        bars.append(f'<text x="0" y="{y+22}">{label}</text><rect x="124" y="{y+6}" width="{width:.1f}" height="20" rx="3"/>'
                    f'<text x="430" text-anchor="end" y="{y+22}">{value}</text>')
        cells.append(f'<tr><th scope="row">{label}</th><td>{value}</td></tr>')
    caption = "Data table" if english else "Tableau des données"
    return f'''<section class="pub-stats"><h2>{title}</h2>
<svg viewBox="0 0 432 {height}" aria-hidden="true">{"".join(bars)}</svg>
<details><summary>{caption}</summary>
<table><caption>{title}</caption><tbody>{"".join(cells)}</tbody></table></details></section>'''


def stats_content(papers, year, english):
    title = "Publications in figures" if english else "Les publications en chiffres"
    n = len(papers)
    annual = [(str(y), sum(a["date"].startswith(str(y)) for a in papers)) for y in range(2014, year+1)]
    teams = [(("Team " if english else "Équipe ") + str(t), sum(t in a["equipes"] for a in papers)) for t in range(1, 6)]
    opened = sum(bool(a.get("acces_ouvert")) for a in papers)
    shares = [(("Open access" if english else "Accès ouvert"), 100 * opened / n),
              (("Unconfirmed" if english else "Non établi"), 100 * (n - opened) / n)] if n else []
    description = (f"{n} publications citing UMR-S 1144. The annual chart runs from 2014 through the current year. "
                   f"A paper may involve several teams. An open version is known for {opened} papers." if english else
                   f"{n} publications mentionnent l’UMR-S 1144 en affiliation. Le graphique annuel va de 2014 à l’année en cours. "
                   f"Un article peut concerner plusieurs équipes. Une version en accès ouvert est connue pour {opened} publications.")
    body = f'''<section class="page-hero"><div class="container"><a href="publications{"-en" if english else ""}.html">← Publications</a>
<h1>{title}</h1><p>{description}</p></div></section>
<div class="block container pub-charts">
{chart("By year" if english else "Par année", annual, english)}
<div>{chart("By team" if english else "Par équipe", teams, english)}
{chart("Open access share" if english else "Part en accès ouvert", shares, english, True)}</div></div>'''
    return title, description, body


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
            links += f'<a href="{url}" aria-label="PMID {escape(a["pmid"])}">PMID {escape(a["pmid"])}</a>'
        if a["doi"]:
            doi = quote(a["doi"], safe="/():;")
            links += f'<a href="https://doi.org/{doi}" aria-label="DOI {escape(a["doi"])}">DOI {escape(a["doi"])}</a>'
        if a.get("acces_ouvert"):
            label = "Open access" if english else "Accès ouvert"
            links += f'<a href="{escape(a["acces_ouvert"])}">{label}</a>'
        links += controls(a, english)
        fields = {"volume": "vol. ", "numero": "no. " if english else "n° ", "numero_article": "art. ", "pages": "p. "}
        details = ", ".join(label + str(a[key]) for key, label in fields.items() if a.get(key))
        rows.append(f'<li id="{a["ancre"]}" class="pubx-item{color}"><div class="pubx-when"><span class="pubx-when-d">{when}</span>'
                    f'<span class="pubx-when-y">{escape(year)}</span></div><div class="pubx-body">'
                    f'<h3 class="pubx-title"><a href="{url}">{escape(a["titre"])}</a></h3>{authors(a, english)}{associations(a, english)}'
                    f'<p class="pubx-meta"><cite class="pubx-journal">{escape(a["revue"] or a["revue_abr"])}</cite>'
                    f'{escape(details)}{tags}<span class="pubx-links">{links}</span></p></div></li>')
    return "\n".join(rows)


def archive_content(years, year, english):
    back = "publications-en.html" if english else "publications.html"
    label = "Search all publications" if english else "Rechercher dans toutes les publications"
    papers = years[year]
    filters = "Filter this year" if english else "Filtrer cette année"
    filter_link = f'<a href="{back}?unite=0&amp;de={year}&amp;a={year}#explorateur">{filters}</a>' if year.isdigit() else ""
    return f'''<main id="contenu">
<section class="page-hero"><div class="container">
  <a href="{back}">← {label}</a>
  <h1>Publications · {year_label(year, english)}</h1>
</div></section>
<section class="container block">
  {year_menu(years, english, year)}
{filter_link}
  {exports(english)}
  <h2>{len(papers)} publication{"s" if len(papers) != 1 else ""}</h2>
  <ol class="pubx-list">{references(papers, english)}</ol>
  <a href="#contenu">↑ {"Back to top" if english else "Haut de page"}</a>
</section>
</main>'''
