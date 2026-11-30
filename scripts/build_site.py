"""Build the generated parts of the site. Run after any change to partials/ or data/:

    python scripts/build_site.py

What it does (pages stay plain HTML, editable by hand outside the generated blocks):
  1. copies partials/header.html and partials/footer.html into every French page, between
     the markers <!-- en-tete:debut --> / <!-- en-tete:fin --> and <!-- pied:debut --> /
     <!-- pied:fin -->, and highlights the current page and section in the menu;
  2. fills the generated blocks (between <!-- NAME:debut --> and <!-- NAME:fin -->):
       equipes:accueil, equipes:unite, equipes:liste   team cards (data/equipes.json)
       annuaire                                        members directory (data/membres.csv)
       membres:equipe-N                                members of team N
       axes:equipe-N                                   research axes of team N
       implantations                                   work sites of the members
  3. writes sitemap.xml and the search index assets/data/recherche.json.
Each block is regenerated entirely: edit the data files, not the generated HTML.
Standard library only. The script stops with an error if a marker is missing.
"""
import csv
import glob
import html
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
BASE_URL = "https://umrs1144.github.io/"
SKIP = {"en.html"}                     # English page keeps its own header and footer
NOT_IN_SITEMAP = {"404.html", "recherche.html"}

# page -> menu section (pages that are not themselves in a submenu)
SECTION_OF = {"publications-equipe-2.html": "recherche"}

# grade codes of the member list -> official name (shown as a tooltip, the code is displayed as written)
GRADES = {
    "PUPH": "Professeur des universités - praticien hospitalier",
    "PUPH1": "Professeur des universités - praticien hospitalier, 1re classe",
    "PUPH2": "Professeur des universités - praticien hospitalier, 2e classe",
    "PUPHEX": "Professeur des universités - praticien hospitalier, classe exceptionnelle",
    "MCUPH": "Maître de conférences des universités - praticien hospitalier",
    "MCUPH1": "Maître de conférences des universités - praticien hospitalier, 1re classe",
    "MCUPH2": "Maître de conférences des universités - praticien hospitalier, 2e classe",
    "MCF": "Maître de conférences", "MCFHC": "Maître de conférences hors classe",
    "PR": "Professeur des universités",
    "DR1 Emerite": "Directeur de recherche de 1re classe, émérite", "DR2": "Directeur de recherche de 2e classe",
    "CRHC": "Chargé de recherche hors classe", "PH": "Praticien hospitalier",
    "AHU": "Assistant hospitalo-universitaire", "Postdoc": "Chercheur post-doctoral",
    "IE": "Ingénieur d'études", "AI": "Assistant ingénieur", "Tech": "Technicien", "TCH": "Technicien",
}

SVG = ('<svg class="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
       'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>')
DUO = 'fill="currentColor" fill-opacity=".18"'
TEAM_ICONS = {
    1: SVG % ('<path d="M7.5 3c0 4.5 9 4.5 9 9s-9 4.5-9 9"/><path d="M16.5 3c0 4.5-9 4.5-9 9s9 4.5 9 9"/>'
              '<path d="M8.4 4.9h7.2M7.8 12h8.4M8.4 19.1h7.2" stroke-opacity=".55"/>'),
    2: SVG % ('<g transform="rotate(-45 12 12)"><path d="M12 8h5a4 4 0 0 1 0 8h-5z" %s stroke="none"/>'
              '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M12 8v8"/></g>'
              '<circle cx="5" cy="5" r="1" fill="currentColor" stroke="none"/>'
              '<circle cx="19.5" cy="19" r="1" fill="currentColor" stroke="none"/>' % DUO),
    3: SVG % ('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.2" %s/>'
              '<path d="M12.00 7.80L12.00 3.00M8.36 9.90L4.21 7.50M8.36 14.10L4.21 16.50M12.00 16.20L12.00 21.00'
              'M15.64 14.10L19.79 16.50M15.64 9.90L19.79 7.50" stroke-opacity=".6"/>' % DUO),
    4: SVG % ('<path d="M12 22v-6.5M12 15.5 6.5 10V3M12 15.5l5.5-5.5V7.4"/>'
              '<circle cx="17.5" cy="4.6" r="2.5" fill="currentColor" fill-opacity=".35"/>'
              '<path d="M5 17.5c0 1.1.8 1.9 1.7 1.9s1.7-.8 1.7-1.9c0-1.2-1.7-3.1-1.7-3.1S5 16.3 5 17.5z" %s/>' % DUO),
    # équipe 5 : neurone dont l'axone se fragmente (neurodégénérescence)
    5: SVG % ('<circle cx="12" cy="10" r="3.3" %s/><path d="M12 6.7V2.8M9.2 8.3 5.2 5.6M14.8 8.3l4-2.7M9 11.4l-4 1.4"/>'
              '<path d="M12 13.3v8" stroke-dasharray="1.6 2.3"/><circle cx="16.6" cy="16.4" r=".9" fill="currentColor" stroke="none"/>'
              '<circle cx="7.4" cy="18.2" r=".9" fill="currentColor" stroke="none"/>' % DUO),
}
ORCID_ICON = ('<svg class="orcid-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">'
              '<circle cx="12" cy="12" r="12" fill="#A6CE39"/><circle cx="7.6" cy="6.9" r="1.15" fill="#fff"/>'
              '<path fill="#fff" d="M6.7 9.4h1.8v8.2H6.7z"/><path fill="#fff" fill-rule="evenodd" '
              'd="M10.4 9.4h3.4c2.6 0 4.3 1.7 4.3 4.1s-1.7 4.1-4.3 4.1h-3.4zm1.8 1.5v5.2h1.5c1.6 0 2.6-1 2.6-2.6s-1-2.6-2.6-2.6z"/></svg>')

esc = lambda s: html.escape(s or "", quote=True)


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()).strip()


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8", newline="") as fh:
        return fh.read()


def write(rel, text):
    path = os.path.join(ROOT, rel)
    old = open(path, encoding="utf-8", newline="").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
        return True
    return False


def fill(page, s, name, content, required=True):
    """Replace the content between <!-- name:debut --> and <!-- name:fin -->."""
    pat = re.compile(r"(<!-- %s:debut[^>]*-->)(.*?)(<!-- %s:fin -->)" % (re.escape(name), re.escape(name)), re.S)
    if not pat.search(s):
        if required:
            sys.exit("%s: marker '%s' not found" % (page, name))
        return s
    return pat.sub(lambda m: m.group(1) + "\n" + content.rstrip("\n") + "\n" + m.group(3), s)


# ------------------------------------------------------------------------- data
def load_data():
    teams = json.loads(read("data/equipes.json"))["equipes"]
    with open(os.path.join(ROOT, "data", "membres.csv"), encoding="utf-8") as fh:
        members = list(csv.DictReader(fh))
    for m in members:
        m["permanent"] = m.get("permanent", "") == "oui"
        # unit direction only (Directeur, Directrice adjointe), not the team co-directions
        m["direction"] = m["fonction"].lower().startswith("direct")
        m["doc"] = m["grade"].lower() in ("postdoc", "doctorant", "doctorante")
        m["nom_complet"] = "%s %s" % (m["prenom"], m["nom"])
    return teams, members


def picture(base, alt, w, h, cls="", lazy=True):
    return ('<picture><source srcset="%s.webp" type="image/webp"><img%s src="%s.jpg" width="%d" height="%d"%s alt="%s"></picture>'
            % (base, ' class="%s"' % cls if cls else "", base, w, h, ' loading="lazy"' if lazy else "", esc(alt)))


# ---------------------------------------------------------------- team blocks
def cards_home(teams):
    out = ['<div class="team-grid">']
    for t in teams:
        out.append(
            '<a class="team-tile t%d" href="equipe-%d.html">%s<span class="team-tile-body">'
            '<span class="team-num">Équipe %d</span><span class="team-tile-title">%s</span></span></a>'
            % (t["num"], t["num"], picture(t["illustration"] + "-720", "", 720, 405, "team-tile-img"), t["num"], esc(t["titre"])))
    out.append("</div>")
    return "\n".join(out)


def cards_unite(teams):
    out = ['<div class="grid grid-5">']
    for t in teams:
        out.append('<a class="card team-card t%d" href="equipe-%d.html">\n  <span class="team-ico" aria-hidden="true">%s</span>\n'
                   '  <span class="team-num">Équipe %d</span>\n  <h3>%s</h3>\n%s  <span class="more">Découvrir l\'équipe</span>\n</a>'
                   % (t["num"], t["num"], TEAM_ICONS[t["num"]], t["num"], esc(t["titre"]),
                      '  <p class="leads">%s</p>\n' % esc(t["codirection"]) if t["codirection"] else ""))
    out.append("</div>")
    return "\n".join(out)


def cards_list(teams, members):
    out = ['<div class="team-rows">']
    for t in teams:
        n = sum(m["equipe"] == str(t["num"]) for m in members)
        axes = "".join("<li>%s</li>" % esc(a) for a in t["axes"])
        out.append(
            '<article class="team-row t%d" id="equipe-%d">\n  <a class="team-row-media" href="equipe-%d.html" tabindex="-1" aria-hidden="true">%s</a>\n'
            '  <div class="team-row-body">\n    <p class="team-num"><span class="team-ico" aria-hidden="true">%s</span>Équipe %d</p>\n'
            '    <h2><a href="equipe-%d.html">%s</a></h2>\n%s%s'
            '    <h3>Axes de recherche</h3>\n    <ol class="axes-list">%s</ol>\n'
            '    <p class="team-row-foot"><span>%d membres</span><a class="more" href="equipe-%d.html">Découvrir l\'équipe</a></p>\n'
            '  </div>\n</article>'
            % (t["num"], t["num"], t["num"], picture(t["illustration"] + "-720", "", 720, 405), TEAM_ICONS[t["num"]], t["num"],
               t["num"], esc(t["titre"]),
               '    <p class="leads">%s</p>\n' % esc(t["codirection"]) if t["codirection"] else "",
               '    <p>%s</p>\n' % esc(t["resume"]) if t["resume"] else "",
               axes, n, t["num"]))
    out.append("</div>")
    return "\n".join(out)


def axes_block(t):
    return '<ol class="axes-list axes-big">%s</ol>' % "".join(
        '<li><span class="axe-num">%d.%d.%d</span>%s</li>' % (2, t["num"], i, esc(a)) for i, a in enumerate(t["axes"], 1))


# ------------------------------------------------------------------- members
def grade_html(g):
    title = GRADES.get(g)
    return '<abbr title="%s">%s</abbr>' % (esc(title), esc(g)) if title else esc(g)


def orcid_link(m, label=True):
    if not m["orcid"]:
        return ""
    return ('<a class="orcid" href="https://orcid.org/%s" aria-label="Profil ORCID de %s">%s%s</a>'
            % (m["orcid"], esc(m["nom_complet"]), ORCID_ICON, "<span>ORCID</span>" if label else ""))


def initials(m):
    first = re.sub(r"[^A-Za-zÀ-ÿ]", "", m["prenom"])[:1]
    last = re.sub(r"[^A-Za-zÀ-ÿ]", "", m["nom"])[:1]
    return (first + last).upper()


def directory(members, teams):
    titles = {str(t["num"]): t["titre"] for t in teams}
    out = ['<ul class="members" id="annuaire-liste">']
    for m in members:
        tags = " ".join(k for k in ("permanent", "direction", "doc") if m[k])
        search = norm(" ".join([m["prenom"], m["nom"], m["grade"], m["fonction"], m["site"],
                                "equipe " + m["equipe"] if m["equipe"] else ""]))
        team = ('<a class="team-chip t%s" href="equipe-%s.html" title="%s">Équipe %s</a>'
                % (m["equipe"], m["equipe"], esc(titles.get(m["equipe"], "")), m["equipe"]) if m["equipe"] else "")
        meta = [grade_html(m["grade"])] if m["grade"] else []
        if m["fonction"]:
            meta.append(esc(m["fonction"]))
        out.append(
            '<li class="member" id="m-%s" data-equipe="%s" data-tags="%s" data-search="%s">\n'
            '  <span class="avatar t%s" aria-hidden="true">%s</span>\n'
            '  <div class="member-body">\n    <p class="member-name">%s <span class="nom">%s</span></p>\n'
            '%s%s  </div>\n  <div class="member-links">%s%s</div>\n</li>'
            % (m["id"], m["equipe"], tags, esc(search), m["equipe"] or "0", esc(initials(m)), esc(m["prenom"]), esc(m["nom"]),
               '    <p class="member-meta">%s</p>\n' % " · ".join(meta) if meta else "",
               '    <p class="member-site">%s</p>\n' % esc(m["site"]) if m["site"] else "",
               team, orcid_link(m)))
    out.append("</ul>")
    return "\n".join(out)


def team_members(members, num):
    rows = [m for m in members if m["equipe"] == str(num)]
    lis = "".join('<li><a href="membres.html#m-%s">%s <span class="nom">%s</span></a>%s%s</li>'
                  % (m["id"], esc(m["prenom"]), esc(m["nom"]),
                     ' <span class="grade">%s</span>' % grade_html(m["grade"]) if m["grade"] else "", orcid_link(m, False))
                  for m in rows)
    return '<p class="count-line">%d membres</p>\n<ul class="team-members">%s</ul>' % (len(rows), lis)


# how a work-site cell of the member list is counted in the "Autres implantations" list
SITE_ALIASES = {"Fernand-Widal et Lariboisière (Paris 10e)": ["Hôpital Fernand-Widal (Paris 10e)", "Hôpital Lariboisière (Paris 10e)"]}
MAIN_SITE = "Faculté de pharmacie, site Observatoire (Paris 6e)"


def implantations(members):
    sites = {}
    for m in members:
        for s in [x.strip() for x in m["site"].split(" / ") if x.strip()]:
            s = s.replace(" (rattachement de recherche)", "")
            for name in SITE_ALIASES.get(s, [s]):
                if name != MAIN_SITE:
                    sites.setdefault(name, set()).add(m["equipe"])
    lis = []
    for s in sorted(sites, key=norm):
        teams = ", ".join(sorted(t for t in sites[s] if t))
        lis.append("<li><strong>%s</strong>%s</li>" % (esc(s), ' <span class="meta">équipe%s %s</span>' % ("s" if "," in teams else "", teams) if teams else ""))
    return '<ul class="sites-list">%s</ul>' % "".join(lis)


# ------------------------------------------------------------------- header
def header_for(page, header):
    h = header
    if page.endswith(".html"):
        h = h.replace('<a href="%s">' % page, '<a href="%s" aria-current="page">' % page, 1)
    section = SECTION_OF.get(page)
    if not section:
        for block in header.split('<li class="has-sub"')[1:]:
            if 'href="%s"' % page in block or 'href="%s#' % page in block:
                section = re.match(r' data-section="(\w+)"', block).group(1)
                break
    if section:
        h = h.replace('<li class="has-sub" data-section="%s">' % section, '<li class="has-sub is-current" data-section="%s">' % section)
    return h


def inject_partials(page, s, header, footer):
    if "<!-- en-tete:debut -->" not in s:     # first run: wrap the existing header and footer
        s = re.sub(r"(<div class=\"utility-bar\">.*?</div>\s*</div>\s*)?<header class=\"site-header\">.*?</header>",
                   "<!-- en-tete:debut -->\n<!-- en-tete:fin -->", s, count=1, flags=re.S)
        s = re.sub(r"<footer class=\"site-footer\">.*?</footer>", "<!-- pied:debut -->\n<!-- pied:fin -->", s, count=1, flags=re.S)
    s = fill(page, s, "en-tete", header_for(page, header))
    s = fill(page, s, "pied", footer)
    return s


# ------------------------------------------------------------------- search + sitemap
def page_text(s):
    s = re.sub(r"(?s)<!-- en-tete:debut -->.*?<!-- en-tete:fin -->|<!-- pied:debut -->.*?<!-- pied:fin -->", " ", s)
    main = re.search(r"(?s)<main[^>]*>(.*)</main>", s)
    body = main.group(1) if main else s
    body = re.sub(r"(?s)<(script|style|svg|noscript)\b.*?</\1>", " ", body)
    heads = [html.unescape(re.sub(r"<[^>]+>", "", h)).strip() for h in re.findall(r"(?s)<h[1-3][^>]*>(.*?)</h[1-3]>", body)]
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", body))).strip()
    return heads, text


def main():
    teams, members = load_data()
    header, footer = read("partials/header.html"), read("partials/footer.html")
    pages = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "*.html")))
    # site pages only: skip redirect stubs and non-page files (e.g. the Google Search Console verification file)
    real = [p for p in pages if 'http-equiv="refresh"' not in read(p) and "<main" in read(p)]
    changed, index, sitemap = [], [], []
    for page in real:
        s = read(page)
        if page not in SKIP:
            s = inject_partials(page, s, header, footer)
            s = fill(page, s, "equipes:accueil", cards_home(teams), required=False)
            s = fill(page, s, "equipes:unite", cards_unite(teams), required=False)
            s = fill(page, s, "equipes:liste", cards_list(teams, members), required=False)
            s = fill(page, s, "annuaire", directory(members, teams), required=False)
            s = fill(page, s, "annuaire:total", "%d" % len(members), required=False)
            s = fill(page, s, "implantations", implantations(members), required=False)
            for t in teams:
                s = fill(page, s, "membres:equipe-%d" % t["num"], team_members(members, t["num"]), required=False)
                s = fill(page, s, "axes:equipe-%d" % t["num"], axes_block(t), required=False)
        if write(page, s):
            changed.append(page)
        if page in NOT_IN_SITEMAP or 'name="robots" content="noindex"' in s:
            continue
        sitemap.append(page)
        title = re.search(r"<title>(.*?)</title>", s).group(1)
        heads, text = page_text(s)
        index.append({"u": page, "t": html.unescape(title.replace(" | UMR-S 1144", "")), "h": heads[:25], "x": text[:6000]})
    for m in members:
        index.append({"u": "membres.html#m-" + m["id"], "t": m["nom_complet"],
                      "h": ["Membres"], "x": " ".join(filter(None, [m["grade"], GRADES.get(m["grade"], ""), m["fonction"],
                                                                     "Équipe " + m["equipe"] if m["equipe"] else "", m["site"]]))})
    os.makedirs(os.path.join(ROOT, "assets", "data"), exist_ok=True)
    if write(os.path.join("assets", "data", "recherche.json"), json.dumps(index, ensure_ascii=False, separators=(",", ":"))):
        changed.append("assets/data/recherche.json")
    order = lambda p: (p != "index.html", p)
    xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    xml += ["  <url><loc>%s%s</loc></url>" % (BASE_URL, "" if p == "index.html" else p) for p in sorted(sitemap, key=order)]
    xml.append("</urlset>\n")
    if write("sitemap.xml", "\n".join(xml)):
        changed.append("sitemap.xml")
    print("pages: %d (redirect stubs skipped: %d) | members: %d | sitemap URLs: %d | search entries: %d"
          % (len(real), len(pages) - len(real), len(members), len(sitemap), len(index)))
    print("changed:", ", ".join(changed) if changed else "nothing")


if __name__ == "__main__":
    main()
