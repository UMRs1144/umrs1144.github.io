"""Build publications-equipe-2.html from the archived page of the old site.

Usage:  python scripts/build_publications_equipe2.py <archived_page.html>

The source is the Wayback Machine copy (raw, "id_" mode) of
  https://www.umrs1144.com/196+publications-equipe-2-depuis-2018.html
Download it first, for example:
  curl -L -o page.html "https://web.archive.org/web/2026id_/https://www.umrs1144.com/196+publications-equipe-2-depuis-2018.html"

Rules (the references are copied, never corrected):
  * one <p> of the source = one <li>; a <p> holding only a year starts a new year group;
  * the inline markup of the source is kept (<strong>, <b>, <u>, <i>, <sub>, <sup>);
    paragraph styles are dropped;
  * DOIs (10.xxxx/...) and PMIDs (PMID: nnnn) become links, the visible text is untouched;
  * a fidelity check compares the visible text of every entry with its source paragraph
    and stops with an error if anything differs.
The header, menu and footer are copied from equipe-2.html so the page matches the site.
"""
import html
import os
import re
import sys

from build_site import section_icon

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "publications-equipe-2.html")
TEMPLATE = os.path.join(ROOT, "equipe-2.html")
ARCHIVE_URL = "https://web.archive.org/web/2026/https://www.umrs1144.com/196+publications-equipe-2-depuis-2018.html"
CANONICAL = "https://umrs1144.github.io/publications-equipe-2.html"  # change with the domain

# Identifiers printed in the source that were checked (NCBI esummary, doi.org handle API,
# 30/11/2026) and do NOT lead to the cited article. Their text is kept exactly as in the
# source, but they are not turned into links. To be corrected by the team, then removed here.
NO_LINK = {
    "3498598",                      # 2022, Dellière et al., J Clin Microbiol: 7-digit PMID, points to a 1987 paper
    "3511344",                      # 2022, Voicu et al., Eur Rev Med Pharmacol Sci: 7-digit PMID, points to a 1986 paper
    "10.1186/s13613-021-00911-8",   # 2021, Bruno RR et al., Ann Intensive Care: DOI not registered
    "8864105",                      # 2017, Hachon et al., Surg Obes Relat Dis: PMID does not exist
}

DOI_RE = re.compile(r"10\.\d{4,9}/[^\s<]+")
PMID_RE = re.compile(r"(PMID\s?:?(?:\s|&nbsp;)*)(\d+)")


def visible(fragment):
    """Visible text of an HTML fragment, whitespace normalised (used by the fidelity check)."""
    t = html.unescape(re.sub(r"<[^>]+>", "", fragment)).replace("\xa0", " ")
    return re.sub(r"\s+", " ", t).strip()


def clean_doi(raw):
    """Cut a DOI where the source glues the next field to it, and drop trailing punctuation."""
    doi = re.split(r"\.?PMID|&nbsp;|\.?Epub", raw)[0]
    return doi.rstrip(".,;:")


def link_ids(frag):
    """Turn DOIs and PMIDs into links without changing the visible text."""
    def doi_repl(m):
        raw = m.group(0)
        doi = clean_doi(raw)
        if html.unescape(doi) in NO_LINK:
            return raw
        href = "https://doi.org/" + html.unescape(doi).replace('"', "%22")
        return '<a href="%s">%s</a>%s' % (html.escape(href, quote=True), doi, raw[len(doi):])
    # DOIs first, outside existing tags
    parts = re.split(r"(<[^>]+>)", frag)
    parts = [p if p.startswith("<") else DOI_RE.sub(doi_repl, p) for p in parts]
    frag = "".join(parts)
    # PMIDs: only in text segments that are not already inside a link
    out, in_a = [], False
    for p in re.split(r"(<[^>]+>)", frag):
        if p.startswith("<a "):
            in_a = True
        elif p == "</a>":
            in_a = False
        elif not p.startswith("<") and not in_a:
            p = PMID_RE.sub(lambda m: m.group(0) if m.group(2) in NO_LINK else
                            '%s<a href="https://pubmed.ncbi.nlm.nih.gov/%s/">%s</a>'
                            % (m.group(1), m.group(2), m.group(2)), p)
        out.append(p)
    return "".join(out)


def clean_inline(frag):
    """Keep the source's inline markup, drop attributes, normalise <b> spacing only."""
    frag = re.sub(r"<(strong|b|u|i|em|sub|sup)\s[^>]*>", r"<\1>", frag)
    frag = re.sub(r"[\r\n]+", " ", frag)
    return frag.strip()


def parse(source_html):
    a = source_html.find('<div class="html-content">')
    if a < 0:
        sys.exit("html-content block not found")
    block = source_html[a:]
    block = block[:block.find("</div>")]
    groups, current = [], None
    for p in re.findall(r"<p[^>]*>(.*?)</p>", block, re.S):
        text = visible(p)
        if not text:
            continue
        if re.fullmatch(r"\d{4}", text):
            current = (text, [])
            groups.append(current)
            continue
        if current is None:
            sys.exit("reference found before any year heading: " + text[:80])
        current[1].append(p)
    return groups


def render(groups, template):
    head_end = template.find("<main id=\"contenu\">")
    foot_start = template.find("</main>")
    head, foot = template[:head_end], template[foot_start:]
    title = "Publications de l'équipe 2 | UMR-S 1144"
    desc = "Publications de l'équipe 2 depuis 2018, reprises de l'ancien site de l'unité."
    head = re.sub(r"<title>.*?</title>", "<title>%s</title>" % html.escape(title, quote=False), head)
    head = re.sub(r'(<meta name="description" content=")[^"]*', r"\g<1>" + html.escape(desc), head)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*', r"\g<1>" + html.escape(title), head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*', r"\g<1>" + html.escape(desc), head)
    head = re.sub(r'(<link rel="canonical" href=")[^"]*', r"\g<1>" + CANONICAL, head)
    # the team-2 menu entry stays highlighted, but this page is not equipe-2.html itself
    head = head.replace('<a href="equipe-2.html" aria-current="page">', '<a href="equipe-2.html">')

    total = sum(len(refs) for _, refs in groups)
    years = [y for y, _ in groups]
    nav = " ".join('<a href="#annee-%s">%s%s</a>' % (y, section_icon("calendar"), y) for y in years)
    body = []
    body.append('<main id="contenu">\n<section class="page-hero"><div class="container">'
                '<nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a> / '
                'Recherche / <a href="equipe-2.html">Équipe 2</a> / Publications</nav>'
                '<h1>Publications de l\'équipe 2 depuis 2018</h1>'
                '<p>%d références, regroupées par année.</p></div></section>\n' % total)
    body.append('<section class="block t2"><div class="container"><div class="prose pubs">\n')
    body.append('<p class="notice">Liste reprise telle quelle de l\'ancien site de l\'unité '
                '(<a href="%s">page archivée</a>). Les liens DOI et PubMed ont été ajoutés. '
                'Les publications 2012-2017 sont disponibles en '
                '<a href="assets/docs/publications-equipe2-2012-2017.pdf">PDF</a>.</p>\n' % ARCHIVE_URL)
    body.append('<nav class="year-nav" aria-label="Années">%s</nav>\n' % nav)
    for year, refs in groups:
        body.append('<h2 id="annee-%s">%s <span class="count">(%d)</span></h2>\n<ol class="pub-list">\n'
                    % (year, year, len(refs)))
        for p in refs:
            body.append("<li>%s</li>\n" % link_ids(clean_inline(p)))
        body.append("</ol>\n")
    body.append('<p><a href="equipe-2.html">← Retour à la page de l\'équipe 2</a></p>\n')
    body.append("</div></div></section>\n")
    return head + "".join(body) + foot


def fidelity_check(groups, page):
    """Every <li> must show exactly the text of its source paragraph, in the same order."""
    lists = re.findall(r'<ol class="pub-list">\n(.*?)</ol>', page, re.S)
    lis = [li for ol in lists for li in re.findall(r"<li>(.*?)</li>\n", ol, re.S)]
    src = [p for _, refs in groups for p in refs]
    if len(lis) != len(src):
        sys.exit("count mismatch: %d entries vs %d source paragraphs" % (len(lis), len(src)))
    bad = [(i, visible(s), visible(l)) for i, (s, l) in enumerate(zip(src, lis)) if visible(s) != visible(l)]
    if bad:
        for i, s, l in bad[:5]:
            print("MISMATCH", i, "\n  src:", s, "\n  out:", l)
        sys.exit("fidelity check failed")
    n_doi = page.count('href="https://doi.org/')
    n_pmid = page.count('href="https://pubmed.ncbi.nlm.nih.gov/')
    print("fidelity OK: %d entries; %d DOI links; %d PubMed links" % (len(lis), n_doi, n_pmid))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    with open(sys.argv[1], encoding="utf-8") as fh:
        source = fh.read()
    with open(TEMPLATE, encoding="utf-8") as fh:
        template = fh.read()
    groups = parse(source)
    for y, refs in groups:
        print(y, len(refs))
    page = render(groups, template)
    fidelity_check(groups, page)
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(page)
    print("written", OUT)


if __name__ == "__main__":
    main()
