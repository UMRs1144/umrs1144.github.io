"""Build the generated parts of the site from the content files.

    python scripts/build_site.py            (also run by GitHub Actions before each publication)

Content (editable in the administration interface /admin, or by hand):
  content/membres/*.json      one file per member (directory, member pages membres/<id>.html,
                              team lists, work sites)
  content/equipes/*.json      one file per team (title, presentation, axes, co-direction...)
  content/actualites/*.json   one file per news item (also feeds events and job offers)
  content/financeurs.json     official logos for the funders named in content/appels-offres.json
  content/intranet.json       links of the intranet page
  partials/header.html, partials/footer.html   menu and footer copied into every French page

Pages stay plain HTML: only the blocks between <!-- NAME:debut --> and <!-- NAME:fin -->
are regenerated; everything else in a page can be edited by hand.
Validation: if a content file is invalid (missing title, wrong date...), the script stops
with an explicit message and a non-zero exit code, so the publication is cancelled and
the live site stays as it was. Standard library only.
"""
import english as en
import jobs
import home
import focus
import team_media
import member_sections
import figures
import network
import expertise
import open_science
import giving
import bulletins
import publication_html
import quality
import seo
from grades import academic_title, public_grade
from academic_tree import BRANCH, attach_trees
from academic_tree_doctorates import doctoral_network
from thesis_affiliation import ThesisDirectory, name_key

from urllib.parse import urlsplit, quote
from publication_catalog import load_catalogue, link as publication_link, recent
from datetime import date, datetime
from zoneinfo import ZoneInfo

import glob
import hashlib
import html
import json
import os
import re
import struct
import sys
import unicodedata
import xml.etree.ElementTree as ET

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
BASE_URL = seo.BASE
ENGLISH_PAGES = {"unit.html": "unite.html", "access.html": "acces.html",
                 "phd.html": "theses.html", "legal.html": "mentions-legales.html",
                 "accessibility.html": "accessibilite.html",
                 "team-2-publications.html": "publications-equipe-2.html",
                 "en.html": "index.html", "training.html": "formations.html",
                 "tutorials.html": "tutoriels.html", "support.html": "soutenir.html",
                 "facilities.html": "plateaux.html", "people.html": "membres.html",
                 "teams.html": "equipes.html", "seminars.html": "seminaires.html",
                 "publications-en.html": "publications.html", "funding.html": "appels-offres.html",
                 "contact-en.html": "contact.html", "participate.html": "participer-a-une-etude.html",
                 "join.html": "rejoindre.html", "news.html": "actualites.html", "search.html": "recherche.html",
                 **{f"team-{i}.html": f"equipe-{i}.html" for i in range(1, 6)}}
MONTHS_EN = "January February March April May June July August September October November December".split()
NOT_IN_SITEMAP = {"404.html", "recherche.html", "search.html", "intranet.html"}
NOT_IN_SEARCH = {"intranet.html"}
SECTION_OF = {"publications-equipe-2.html": "recherche"}
EVENT_HINT = "evenement"

CATEGORIES = {   # member category -> label (directory filters use the keys)
    "permanent": "Personnel permanent", "non-permanent": "Personnel non permanent",
    "these-soutenue": "Thèse soutenue", "doctorat-annonce": "Arrivée en doctorat annoncée",
    "doctorant": "Doctorat en cours", "postdoc": "Post-doctorat", "etudiant": "Étudiant ou étudiante",
    "stagiaire": "Stagiaire",
}
# Groups of the team sidebar, in display order: key -> (singular label, plural label).
# team_role() applies the same membership rules to the sidebar, cards and directory.
TEAM_ROLES = {
    "chef": ("Chef d'équipe", "Chefs d'équipe"),
    "hospitalo-universitaire": ("Praticien hospitalier et enseignant-chercheur", "Praticiens hospitaliers et enseignants-chercheurs"),
    "chercheur": ("Chercheur", "Chercheurs"),
    "enseignant-chercheur": ("Enseignant-chercheur", "Enseignants-chercheurs"),
    "praticien": ("Praticien hospitalier", "Praticiens hospitaliers"),
    "ingenieur-technicien": ("Technicien ou ingénieur", "Techniciens et ingénieurs"),
    "these-soutenue": ("Thèse soutenue", "Thèses soutenues"),
    "doctorat-annonce": ("Arrivée en doctorat annoncée", "Arrivées en doctorat annoncées"),
    "doctorant": ("Doctorant", "Doctorants"),
    "etudiant": ("Étudiant", "Étudiants"),
    "stagiaire": ("Stagiaire", "Stagiaires"),
    "gestionnaire": ("Gestionnaire", "Gestionnaires"),
    "autre": ("Autre membre", "Autres membres"),
}
GRADES = {
    "Doctorante": "Doctorante",
    "PU-PH": "Professeur des universités - praticien hospitalier",
    "MCU-PH": "Maître de conférences des universités - praticien hospitalier",
    "MCF": "Maître de conférences", "PU": "Professeur des universités",
    "DR": "Directeur de recherche", "DR émérite": "Directeur de recherche émérite",
    "CR": "Chargé de recherche", "PH": "Praticien hospitalier",
    "AHU": "Assistant hospitalo-universitaire", "Postdoc": "Chercheur post-doctoral",
    "IE": "Ingénieur d'études", "AI": "Assistant ingénieur", "TCH": "Technicien",
    "IR": "Ingénieur de recherche", "Adj. tech.": "Adjoint technique",
    "PU émérite": "Professeur des universités émérite", "CCA": "Chef de clinique assistant",
    "Chercheur AP-HP": "Chercheur AP-HP",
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
    5: SVG % ('<circle cx="12" cy="10" r="3.3" %s/><path d="M12 6.7V2.8M9.2 8.3 5.2 5.6M14.8 8.3l4-2.7M9 11.4l-4 1.4"/>'
              '<path d="M12 13.3v8" stroke-dasharray="1.6 2.3"/><circle cx="16.6" cy="16.4" r=".9" fill="currentColor" stroke="none"/>'
              '<circle cx="7.4" cy="18.2" r=".9" fill="currentColor" stroke="none"/>' % DUO),
}
ORCID_ICON = ('<svg class="orcid-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">'
              '<circle cx="12" cy="12" r="12" fill="#A6CE39"/><circle cx="7.6" cy="6.9" r="1.15" fill="#fff"/>'
              '<path fill="#fff" d="M6.7 9.4h1.8v8.2H6.7z"/><path fill="#fff" fill-rule="evenodd" '
              'd="M10.4 9.4h3.4c2.6 0 4.3 1.7 4.3 4.1s-1.7 4.1-4.3 4.1h-3.4zm1.8 1.5v5.2h1.5c1.6 0 2.6-1 2.6-2.6s-1-2.6-2.6-2.6z"/></svg>')
INTRANET_ICONS = {
    "dossier": '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2.2h9A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" %s/><path d="M12 11v5M9.6 13.4 12 11l2.4 2.4"/>' % DUO,
    "calendrier": '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5" %s/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>' % DUO,
    "personnes": '<circle cx="9" cy="8" r="3" %s/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c2.8 0 5 2.2 5 5"/>' % DUO,
    "livre": '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z" %s/><path d="M13 4h5.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H13z"/>' % DUO,
    "courrier": '<rect x="3" y="5.5" width="18" height="13" rx="2" %s/><path d="m3.5 7 8.5 6.5L20.5 7"/>' % DUO,
    "lien": '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.1 1.1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.1-1.1"/>',
    "reglages": '<circle cx="12" cy="12" r="3" %s/><path d="M12 2.8v2.4M12 18.8v2.4M4.4 7.2l2.1 1.2M17.5 15.6l2.1 1.2M4.4 16.8l2.1-1.2M17.5 8.4l2.1-1.2"/>' % DUO,
}

esc = lambda s: html.escape(s or "", quote=True)


class ContentError(Exception):
    pass


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()).strip()


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8", newline="") as fh:
        return fh.read()


ASSET_VERSIONS = {}
METADATA = seo.Metadata(ENGLISH_PAGES)


def asset_version(rel):
    """Short content hash of a site asset: changes whenever the file changes, so browsers fetch the new one
    instead of a cached copy (GitHub Pages lets browsers keep files for 10 minutes)."""
    if rel not in ASSET_VERSIONS:
        with open(os.path.join(ROOT, rel), "rb") as fh:
            ASSET_VERSIONS[rel] = hashlib.sha1(fh.read()).hexdigest()[:10]
    return ASSET_VERSIONS[rel]


def stamp_assets(text):
    """Refresh the version on shared assets and on the training and tutorial page assets."""
    image = "assets/img/brand/og-image.jpg"
    text = re.sub(r'(https://umrs1144\.fr/assets/img/brand/og-image\.jpg)(?:\?v=[0-9a-f]+)?"',
                  lambda m: '%s?v=%s"' % (m.group(1), asset_version(image)), text)
    return re.sub(r'((?:\.\./)*)(assets/(?:css/(?:explorer|style|news|charte|editorial|unite|rejoindre|orcid|participation|formations|tutoriels|membres|theses|neurotree|publications|soutenir|vie-equipe|fil-actualites|appels-offres)\.css|js/(?:explorer|main|news|copy|exports|sommaire|voyage|phd|accueil|unite|orcid|formations|tutoriels|membres|theses|neurotree|soutenir|publications|vie-equipe|fil-actualites|recurrence|appels-offres)\.js))(?:\?v=[0-9a-f]+)?"',
                  lambda m: '%s%s?v=%s"' % (m.group(1), m.group(2), asset_version(m.group(2))), text)


def write(rel, text):
    path = os.path.join(ROOT, rel)
    if rel.endswith(".html"):
        # Apply the saved theme before CSS paints, including on nested member pages.
        if 'assets/css/style.css' in text and 'data-theme-init' not in text:
            init = '<script data-theme-init>try { if (localStorage.getItem("umrs1144-theme") === "dark") document.documentElement.dataset.theme = "dark"; } catch {}</script>'
            text = text.replace('<link rel="stylesheet"', init + '\n<link rel="stylesheet"', 1)
        if "assets/css/style.css" in text:
            prefix = "../" * rel.count("/")
            resources = (f'<link rel="preload" href="{prefix}assets/fonts/newsreader-normal.woff2" as="font" type="font/woff2" crossorigin>\n'
                         f'<link rel="apple-touch-icon" sizes="180x180" href="{prefix}assets/img/apple-touch-icon.png">\n'
                         f'<link rel="icon" type="image/png" sizes="32x32" href="{prefix}assets/img/favicon-32.png">\n')
            if 'assets/img/apple-touch-icon.png' not in text:
                text = text.replace('<link rel="icon"', resources + '<link rel="icon"', 1)
        text = text.replace("subject=PAGE_URL", "subject=" + quote("https://umrs1144.fr/" + rel, safe=""))
        def deferred(match):
            tag = match[0]
            if 'loading=' in tag or 'fetchpriority="high"' in tag:
                return tag
            return tag.replace("<img ", '<img loading="lazy" ') if any(fragment in tag for fragment in
                ('plan-', 'atlas-emblem', 'brand/inserm.svg', 'brand/upc.svg')) else tag
        before, sep, body = text.partition("<main")
        text = before + sep + re.sub(r"<img [^>]+>", deferred, body)
        text = re.sub(r'<script (?:defer )?src="([^"]+)"(?: defer)?>', r'<script defer src="\1">', text)
        text = text.replace('https://umrs1144.github.io/', BASE_URL)
        text = METADATA.head(rel, stamp_assets(text))
        if "<main" in text:
            english = '<html lang="en"' in text
            text = quality.normalize(text, english)
            text = METADATA.date_footer(rel, text, english)
    old = read(rel) if os.path.exists(path) else None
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
            raise ContentError("%s : repère « %s » introuvable" % (page, name))
        return s
    return pat.sub(lambda m: m.group(1) + "\n" + content.rstrip("\n") + "\n" + m.group(3), s)


# ------------------------------------------------------------------ Markdown (small, trusted subset)
def md_inline(t):
    """**gras**, *italique* / _italique_, [lien](url), échappements \\*. Le HTML en ligne est conservé tel quel
    (le contenu vient d'éditeurs de confiance qui ont un accès en écriture au dépôt)."""
    keep = {}

    def protect(m):
        key = "\u0000%d\u0000" % len(keep)
        keep[key] = m.group(1)
        return key
    t = re.sub(r"\\([\\`*_{}\[\]()#+\-.!<>])", protect, t)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", lambda m: '<a href="%s">%s</a>' % (m.group(2).replace('"', "%22"), m.group(1)), t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    t = re.sub(r"(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])", r"<em>\1</em>", t)
    for k, v in keep.items():
        t = t.replace(k, esc(v) if v in "<>" else v)
    return t


def md(text, first_class="", illustrations=()):
    """Blocks separated by blank lines: paragraphs, '- ' lists, '## ' / '### ' headings, raw HTML blocks."""
    out = []
    for i, block in enumerate(re.split(r"\n\s*\n", (text or "").replace("\r\n", "\n").strip())):
        if not block.strip():
            continue
        lines = [l.rstrip() for l in block.split("\n")]
        if lines[0].lstrip().startswith("<"):
            out.append(block.strip())
        elif all(re.match(r"\s*[-*] ", l) for l in lines if l.strip()):
            out.append("<ul>\n%s\n</ul>" % "\n".join("<li>%s</li>" % md_inline(re.sub(r"^\s*[-*] ", "", l)) for l in lines if l.strip()))
        elif lines[0].startswith("### "):
            out.append("<h4>%s</h4>" % md_inline(lines[0][4:]))
        elif lines[0].startswith("## "):
            out.append("<h3>%s</h3>" % md_inline(lines[0][3:]))
        else:
            cls = ' class="%s"' % first_class if first_class and not out else ""
            out.append("<p%s>%s</p>" % (cls, md_inline(" ".join(l.strip() for l in lines))))
    # An illustration belongs to a gap between complete Markdown blocks. Never
    # split a list, a heading, or the markup of the introductory paragraph.
    total = len(out)
    for item in reversed(sorted(illustrations, key=lambda x: x["apres"])):
        caption = f'<figcaption>{esc(item["legende"])}</figcaption>' if item.get("legende") else ""
        out.insert(min(item["apres"], total), '<figure class="text-figure">' + picture(item["image"], item["alt"], responsive=True) + caption + '</figure>')
    return "\n".join(out)


def text_of(html_fragment):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html_fragment or ""))).strip()


# ------------------------------------------------------------------ images
def image_size(rel):
    """(width, height) of a JPEG, PNG, GIF or WebP file, read from its header (standard library only)."""
    path = os.path.join(ROOT, rel)
    if path.lower().endswith(".svg"):
        view = ET.parse(path).getroot().get("viewBox")
        if view:
            return tuple(round(float(n)) for n in view.split()[2:])
        raise ContentError("viewBox manquant : " + rel)
    with open(path, "rb") as fh:
        head = fh.read(64)
        if head[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", head[16:24])
        if head[:6] in (b"GIF87a", b"GIF89a"):
            return struct.unpack("<HH", head[6:10])
        if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
            kind = head[12:16]
            if kind == b"VP8X":
                return (int.from_bytes(head[24:27], "little") + 1, int.from_bytes(head[27:30], "little") + 1)
            if kind == b"VP8L":
                b = head[21:25]
                return (((b[1] & 0x3F) << 8 | b[0]) + 1, ((b[3] & 0xF) << 10 | b[2] << 2 | (b[1] & 0xC0) >> 6) + 1)
            return struct.unpack("<HH", head[26:30])[0] & 0x3FFF, struct.unpack("<HH", head[26:30])[1] & 0x3FFF
        if head[:2] == b"\xff\xd8":
            fh.seek(2)
            while True:
                marker = fh.read(2)
                if len(marker) < 2 or marker[0] != 0xFF:
                    break
                if marker[1] in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                    fh.read(3)
                    h, w = struct.unpack(">HH", fh.read(4))
                    return w, h
                length = struct.unpack(">H", fh.read(2))[0]
                fh.seek(length - 2, 1)
    raise ContentError("image illisible : %s" % rel)


def variant(src, suffix):
    """Light variant written by scripts/variantes_images.py (photo.jpg -> photo-mini.webp), or "" if absent
    (images added later through /admin have none until the script is run again)."""
    v = os.path.splitext(src.lstrip("/"))[0] + suffix
    return v if os.path.exists(os.path.join(ROOT, v)) else ""


def picture(src, alt="", cls="", lazy=True, mini=False, mobile=False, responsive=False):
    """<picture> with the .webp sibling when it exists, width/height from the file.
    mini: 120 x 160 thumbnail (avatars); mobile: 960 px version for screens up to 700 px wide (banners).
    Width lists are only used on top-level pages. Nested member pages keep single source URLs."""
    src = src.lstrip("/")
    if mini and src.endswith(".portrait.webp"):
        src = variant(src, "-mini.webp") or src
    if not os.path.exists(os.path.join(ROOT, src)):
        raise ContentError("image introuvable : %s" % src)
    w, h = image_size(src)
    img = '<img%s src="%s" width="%d" height="%d"%s alt="%s">' % (
        ' class="%s"' % cls if cls else "", esc(src), w, h, ' loading="lazy"' if lazy else "", esc(alt))
    sources = []
    if mobile and variant(src, "-960.webp"):
        sources.append('<source media="(max-width: 700px)" srcset="%s" type="image/webp">' % esc(variant(src, "-960.webp")))
    webp = (mini and variant(src, "-mini.webp")) or os.path.splitext(src)[0] + ".webp"
    reduced = [f'{esc(src)}.question-{size}.webp {size}w' for size in (352, 640, 960)
               if responsive and size < w and os.path.isfile(os.path.join(ROOT, f'{src}.question-{size}.webp'))]
    if reduced:
        # Use the same candidate for a question and its Focus on the same page.
        candidates = reduced + ([f'{esc(webp)} {w}w'] if os.path.isfile(os.path.join(ROOT, webp)) else [])
        if len(candidates) == len(reduced):
            candidates.append(f'{esc(src)} {w}w')
        sizes = '(max-width: 599px) 90vw, (max-width: 1000px) 43vw, 35vw'
        sources.append('<source srcset="%s" sizes="%s" type="image/webp">' % (', '.join(candidates), sizes))
    elif not src.endswith(".webp") and os.path.exists(os.path.join(ROOT, webp)):
        sources.append('<source srcset="%s" type="image/webp">' % esc(webp))
    # Reserve exactly the visible area of the illustration, even before its first paint.
    ratio = f' style="--image-ratio:{w}/{h}"' if cls == 'question-illustration' else ''
    return f'<picture{ratio}>{"".join(sources)}{img}</picture>'


# ------------------------------------------------------------------ content loading + validation
def load_json(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except json.JSONDecodeError as e:
        raise ContentError("%s : JSON invalide (%s)" % (os.path.relpath(path, ROOT), e))


def need(entry, field, where):
    v = entry.get(field)
    if v in (None, "", []):
        raise ContentError("%s : le champ « %s » est obligatoire" % (where, field))
    return v


def funding_entries(items, where):
    """Skip blank editor rows. A grant must identify its funder and what it supports."""
    rows = []
    for i, item in enumerate(items or [], 1):
        row = {key: (item.get(key) or "").strip() for key in ("organisme", "texte", "texte_en", "logo")}
        if not any(row.values()):
            continue
        for field in ("organisme", "texte"):
            need(row, field, f"{where}, financement {i}")
        rows.append(row)
    return rows


def load_teams():
    teams = []
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "equipes", "*.json"))):
        t = load_json(path)
        where = os.path.relpath(path, ROOT)
        t["num"] = int(need(t, "num", where))
        need(t, "titre", where)
        need(t, "axes", where)
        need(t, "illustration", where)
        try:
            team_media.validate(t)
        except ValueError as exc:
            raise ContentError(f"{where} · {exc}") from exc
        axes = []
        for i, a in enumerate(t["axes"], 1):
            a = {"titre": a} if isinstance(a, str) else dict(a)
            need(a, "titre", "%s, axe %d" % (where, i))
            a["texte"] = a.get("texte") or ""
            a["libelle"] = (a.get("libelle") or "").strip()
            a["responsables"] = [r for r in (a.get("responsables") or []) if str(r).strip()]
            axes.append(a)
        t["axes"] = axes
        for section in [t, *axes]:
            for item in section.get("illustrations", []):
                if (not isinstance(item, dict) or type(item.get("apres")) is not int or item["apres"] < 0
                        or not str(item.get("alt") or "").strip()
                        or not re.fullmatch(r"/?assets/img/[\w./-]+\.(?:jpg|jpeg|png|webp)", item.get("image", ""))
                        or ".." in item["image"]):
                    raise ContentError("Illustration de texte invalide : " + where)
        t["financements"] = funding_entries(t.get("financements"), where)
        for k in ("codirection", "services", "mots_cles", "publications", "diaporama", "publications_phares"):
            t[k] = t.get(k) or []
        for i, sl in enumerate(t["diaporama"], 1):
            need(sl, "image", "%s, diaporama %d" % (where, i))
        t["codirection_texte"] = " et ".join(t["codirection"])
        teams.append(t)
    teams.sort(key=lambda t: t["num"])
    if [t["num"] for t in teams] != list(range(1, len(teams) + 1)):
        raise ContentError("content/equipes : numéros d'équipe attendus 1 à %d" % len(teams))
    return teams


def load_members():
    approved = set(load_json(os.path.join(ROOT, "content/adresses.json"))["adresses"])
    members = []
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "membres", "*.json"))):
        m = load_json(path)
        where = os.path.relpath(path, ROOT)
        need(m, "nom", where)
        m["id"] = os.path.splitext(os.path.basename(path))[0]
        for k in ("prenom", "grade", "equipe", "categorie", "fonction", "orcid", "site", "email", "photo", "presentation", "presentation_en", "role_equipe",
                  "direction_these", "these_url"):
            m[k] = str(m.get(k) or "").strip()
        m["prenom"], m["nom"] = quality.display(m)
        m["grade"] = public_grade(m["grade"])
        m["libelle_grade"] = public_grade(m.get("libelle_grade") or "")
        if m["email"] and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[A-Za-z]{2,}", m["email"]):
            raise ContentError("%s : adresse électronique mal formée (%s)" % (where, m["email"]))
        if m["email"] and m["email"] not in approved:
            print(f"::warning::{where} · adresse non référencée, contact via le secrétariat")
            m["email"] = ""
        if m["photo"]:
            picture(m["photo"])                      # raises if the photo is missing
        if m["orcid"] and not re.fullmatch(r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]", m["orcid"]):
            raise ContentError("%s : identifiant ORCID mal formé (%s)" % (where, m["orcid"]))
        if m["categorie"] and m["categorie"] not in CATEGORIES:
            raise ContentError("%s : catégorie inconnue (%s)" % (where, m["categorie"]))
        if m["role_equipe"] and m["role_equipe"] not in TEAM_ROLES:
            raise ContentError("%s : rôle dans l'équipe inconnu (%s)" % (where, m["role_equipe"]))
        m["permanent"] = m["categorie"] == "permanent"
        m["direction"] = m["fonction"].lower().startswith("direct")     # unit direction, not team co-direction
        m["doc"] = m["categorie"] in ("doctorant", "postdoc")
        m["nom_complet"] = ("%s %s" % (m["prenom"], m["nom"])).strip()
        members.append(m)
    by_id = {m["id"]: m for m in members}
    for m in members:
        if m["categorie"] == "doctorat-annonce" and (m.get("direction_prevue") not in by_id
                or by_id[m["direction_prevue"]]["equipe"] != m["equipe"]):
            raise ContentError("Direction de doctorat annoncée à vérifier : " + m["id"])
    members.sort(key=lambda m: (norm(m["nom"]), norm(m["prenom"])))
    return members


RECURRENCE_LABELS = {
    "hebdomadaire": ("Chaque semaine", "Every week"),
    "quinzaine": ("Toutes les deux semaines", "Every two weeks"),
    "mensuelle": ("Chaque mois", "Every month"),
}


def recurrence_attrs(item):
    """Carry the rule on the article so its calendar can calculate any requested month."""
    rule = item.get("recurrence") or {}
    if not rule.get("frequence"):
        return ""
    attrs = {"frequence": rule["frequence"], "fin": rule.get("fin"),
             "heure": item.get("heure"), "lieu": item.get("lieu")}
    return "".join(' data-%s="%s"' % (name, esc(value)) for name, value in attrs.items() if value)


def schedule_label(item, english=False, details=True):
    """Describe the series once on the news story, including the optional last date."""
    if not item.get("evenement"):
        return ""
    rule = item.get("recurrence") or {}
    frequency = RECURRENCE_LABELS.get(rule.get("frequence"))
    cadence = frequency[int(english)] if frequency else ""
    if cadence and rule.get("fin"):
        end = rule["fin"]
        cadence += (" until " + end if english else " jusqu’au " + "/".join(end.split("-")[::-1]))
    parts = [cadence, item.get("heure"), item.get("lieu")] if details else [cadence]
    return " · ".join(esc(part) for part in parts if part)


def load_news(today=None):
    today = today or datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
    news = []
    for path in glob.glob(os.path.join(ROOT, "content", "actualites", "*.json")):
        n = load_json(path)
        where = os.path.relpath(path, ROOT)
        n["id"] = os.path.splitext(os.path.basename(path))[0]
        if n.get("statut", "publié") == "brouillon":
            continue
        if n.get("statut", "publié") != "publié":
            raise ContentError("Statut inconnu : " + where)
        need(n, "titre", where)
        need(n, "categorie", where)
        d = str(need(n, "date", where))[:10]
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
            raise ContentError("%s : date attendue au format AAAA-MM-JJ (%s)" % (where, d))
        # Legacy events carry only a calendar date, with no known publication day.
        if n.get("evenement"):
            n["date_evenement"] = n.get("date_evenement") or d
            n.setdefault("date_publication", "")
            d = n["date_evenement"]
        else:
            n["date_publication"] = n.get("date_publication") or d
            d = n["date_publication"]
        for day in (d, n.get("date_publication")):
            if day:
                date.fromisoformat(day)
        if (n.get("date_publication") or d) > today:
            continue
        rule = n.get("recurrence") or {}
        if not isinstance(rule, dict):
            raise ContentError("%s : règle de récurrence invalide" % where)
        if rule.get("frequence") or rule.get("fin"):
            if not n.get("evenement") or rule.get("frequence") not in RECURRENCE_LABELS:
                raise ContentError("%s : récurrence d’événement invalide" % where)
            end = rule.get("fin")
            try:
                start = date.fromisoformat(d)
                if end and (not re.fullmatch(r"\d{4}-\d{2}-\d{2}", end) or date.fromisoformat(end) < start):
                    raise ValueError("ordre ou format des dates")
            except (ValueError, TypeError) as erreur:
                raise ContentError("%s : dates de récurrence invalides" % where) from erreur
        if n.get("evenement") and n.get("heure") and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", n["heure"]):
            raise ContentError("%s : heure de l’événement attendue au format HH:MM" % where)
        if n.get("lien_article") and not n["lien_article"].startswith("https://"):
            raise ContentError("Lien de référence HTTPS attendu : " + where)
        if n.get("annee_article"):
            year = str(n["annee_article"]).strip()
            if not re.fullmatch(r"[12][0-9]{3}", year):
                raise ContentError("%s : année de l’article attendue sur quatre chiffres" % where)
            n["annee_article"] = year
        n["date"] = d
        n["date_fr"] = "%s/%s/%s" % (d[8:10], d[5:7], d[:4])
        n["equipe"] = str(n.get("equipe") or "")
        n["corps_html"] = md(n.get("corps", ""))
        if n['categorie'] == 'Résultats':
            for field in ('image', 'image_accueil'):
                if n.get(field) and not os.path.isfile(os.path.join(ROOT, n[field].lstrip('/'))):
                    print(f"::warning::{where} · illustration de résultat indisponible ({field})")
                    n[field] = ''
                    # Do not transfer a different photograph's caption or credit.
                    if field == 'image_accueil':
                        n.update(legende='', legende_en='', credit_image=n.get('credit_article', ''))
            if n.get('date_en_ligne'):
                date.fromisoformat(n['date_en_ligne'])
        if n.get("image"):
            picture(n["image"])                      # raises if the image is missing
        news.append(n)
    news.sort(key=lambda n: (n["date"], n["id"]), reverse=True)
    return news


# ------------------------------------------------------------------ team blocks
def illu(t):
    return t["illustration"].lstrip("/")


def profile_link(member, name, detail=""):
    """Keep the frame and the name in one keyboard-accessible link."""
    face = ""
    if member["photo"]:
        face = '<span class="portrait-frame" aria-hidden="true">%s</span>' % picture(member["photo"], "", mini=True)
    return (f'<a class="profile-link" href="{member_url(member)}">'
            f'{face}'
            f'<span class="profile-copy"><span class="profile-name">{esc(name)}</span>'
            f'<span class="profile-detail">{esc(detail)}</span></span></a>')


def organisation_profiles(entries, members):
    """Render the unit appointments in editorial order, using the directory's portraits."""
    by_id = {m["id"]: m for m in members}
    links = []
    for entry in entries:
        member = by_id.get(entry["membre"])
        if member is None:
            raise ContentError("Membre inconnu dans organisation.json : " + entry["membre"])
        detail = entry["qualification"]
        if (entry["role"], detail) != ("Gestion", "Gestionnaire"):
            detail = entry["role"] + " · " + detail
        links.append(profile_link(member, entry["nom"], detail))
    return '<div class="profile-list">' + "\n".join(links) + '</div>'


def leader_names(team, members, english=False):
    """Use directory grades without losing the editorial spelling or institutional detail."""
    result = []
    for label in team["codirection"]:
        name, _, detail = label.partition(" (")
        plain = re.sub(r"^(Pr|Dr) ", "", name)
        matches = [m for m in members if m["equipe"] == str(team["num"]) and norm(m["nom_complet"]) == norm(plain)]
        rank = academic_title(matches[0]["grade"], english) if len(matches) == 1 else ""
        titled = f"{rank} {plain}" if rank else (re.sub("^Pr ", "Prof. ", name) if english else name)
        result.append(titled + (" (" + detail if detail else ""))
    return result


def lead_profiles(labels, members):
    """Match editorial names with directory entries while preserving ranks and accents."""
    links = []
    for label in labels:
        name, _, grade = label.partition(" (")
        key = norm(re.sub(r"^(Pr|Dr) ", "", name)).replace("-", " ")
        matches = [m for m in members if norm(m["nom_complet"]).replace("-", " ") == key]
        if len(matches) == 1:
            links.append(profile_link(matches[0], name, grade.rstrip(")")))
        else:
            links.append('<span class="tf-leads">' + esc(label) + '</span>')
    return "".join(links)


def active_members(members, number=None):
    return [m for m in members if figures.active(m)
            and (number is None or m["equipe"] == str(number))]


def headcount(members, number, english=False):
    group = active_members(members, number)
    n = len(group)
    d = sum(m["categorie"] == "doctorant" for m in group)
    label = (f'{n} member{"s" if n != 1 else ""}, including {d} PhD student{"s" if d != 1 else ""}'
             if english else f'{n} membre{"s" if n != 1 else ""}, dont {d} doctorant{"s" if d > 1 else ""}')
    return f'<span data-team-count="{number}">{label}</span>'


def team_features(teams, members, questions, *, link_profiles=False, english=False, summaries_en=None, news=(), topics=None):
    """Pair each team's official name with its research question on both pages."""
    rows = []
    for t in teams:
        num = t["num"]
        question = esc(questions.get(str(num))).replace(" ?", " ?")
        team = f"Team {num}" if english else f"Équipe {num}"
        count = headcount(members, num, english)
        sky = topics is not None
        if sky:
            subject = ' · ' + esc(topics[str(num)]) if str(num) in topics else ''
            label = f'<span>{team}<span data-question-topic="{num}">{subject}</span></span> {count}'
        else:
            label = team + " · " + count if link_profiles else f'<span>{team}</span> {count}'
        if link_profiles:
            text = f'<div class="question-leads">{lead_profiles(leader_names(t, members), members)}</div>'
            media = ""
        else:
            names = [name.partition(" (")[0] for name in leader_names(t, members, english)]
            text = '<p class="question-subject">%s</p>' % esc((" and " if english else " et ").join(names))
            summary = (summaries_en or {}).get(str(num), {}).get("summary") if english else t.get("resume")
            if summary:
                text = f'<p class="question-summary">{esc(summary)}</p>' + text
            visual = team_media.visual(t, 'visuel_question', news, english)
            media = team_media.figure(visual, picture, english, where='home')
        destination = "team" if english else "equipe"
        link = question or ("Meet the team" if english else "Découvrir l’équipe")
        name = f'<span class="question-team">{esc(t["titre"])}</span>'
        anchor = f'<a href="{destination}-{num}.html" aria-label="{team} — {link}">{link}</a>'
        heading = name + " " + anchor if link_profiles else anchor + " " + name
        attrs = '' if not sky else f' id="question-{num}" tabindex="-1"'
        heading_id = '' if not sky else f' id="ask-{num}"'
        finding = team_media.result(t, news, english) if sky else ''
        rows.append(
            f'<article class="question-row t{num}"{attrs}>{media}<div>'
            f'<p class="eyebrow">{label}</p>'
            f'<h3{heading_id}>{heading}</h3>'
            f'{text}{finding}</div><span class="question-arrow" aria-hidden="true">→</span></article>')
    return '<div class="questions">' + "\n".join(rows) + '</div>'


def cards_list(teams, members):
    out = ['<div class="team-rows">']
    for i, t in enumerate(teams):
        out.append(
            '<article class="team-row t%d" id="equipe-%d">\n  <a class="team-row-media" href="equipe-%d.html" tabindex="-1" aria-hidden="true">%s</a>\n'
            '  <div class="team-row-body">\n    <p class="team-num"><span class="team-ico" aria-hidden="true">%s</span>Équipe %d</p>\n'
            '    <h2><a href="equipe-%d.html">%s</a></h2>\n%s%s'
            '    <h3>Axes de recherche</h3>\n    <ol class="axes-list">%s</ol>\n'
            '    <p class="team-row-foot">%s<a class="more" href="equipe-%d.html">Découvrir l\'équipe</a></p>\n'
            '  </div>\n</article>'
            % (t["num"], t["num"], t["num"], picture(illu(t), lazy=i > 0), TEAM_ICONS.get(t["num"], ""), t["num"], t["num"], esc(t["titre"]),
               '    <p class="leads">%s</p>\n' % esc(" et ".join(leader_names(t, members))) if t["codirection"] else "",
               md(t["presentation"].split("\n\n")[0]) + "\n" if t["num"] == 5 and t.get("presentation") else
               ('    <p>%s</p>\n' % esc(t["resume"]) if t.get("resume") else ""),
               "".join("<li>%s</li>" % esc(("%s : " % a["libelle"] if a["libelle"] else "") + a["titre"]) for a in t["axes"]), headcount(members, t["num"]), t["num"]))
    out.append("</div>")
    return "\n".join(out)


def carousel(slides, label, first_eager=True):
    """Accessible slideshow: scroll-snap track (usable without JavaScript), previous/next buttons and dots added
    by main.js, no autoplay. A single slide is shown as a plain figure."""
    def fig(sl, i):
        cls = "carousel-slide fit-contain" if sl.get("ajustement") == "contenir" else "carousel-slide"
        cls += {"haut": " focus-top", "bas": " focus-bottom"}.get(sl.get("point_focal", ""), "")
        cap = sl.get("legende") or ""
        backdrop = variant(sl["image"], "-flou.jpg") or sl["image"].lstrip("/")
        style = (' style="background-image: url(&#39;%s&#39;)"' % esc(backdrop)) if sl.get("ajustement") == "contenir" else ""
        return ('<figure class="%s"%s>%s%s</figure>'
                % (cls, style, picture(sl["image"], "" if sl.get("conceptuelle") else (sl.get("alt") or cap), lazy=not (first_eager and i == 0), mobile=True),
                   '<figcaption>%s</figcaption>' % esc(cap) if cap else ""))
    if len(slides) == 1:
        return '<div class="carousel single">%s</div>' % fig(slides[0], 0)
    return ('<section class="carousel" data-carousel aria-roledescription="carrousel" aria-label="%s">\n'
            '  <div class="carousel-track" tabindex="0">%s</div>\n'
            '  <div class="carousel-controls js-only"><button type="button" class="carousel-prev" aria-label="Image précédente">'
            '<span aria-hidden="true">&#8249;</span></button><div class="carousel-dots"></div>'
            '<button type="button" class="carousel-next" aria-label="Image suivante"><span aria-hidden="true">&#8250;</span></button></div>\n'
            '  <p class="visually-hidden carousel-status" aria-live="polite"></p>\n</section>'
            % (esc(label), "".join(fig(sl, i) for i, sl in enumerate(slides))))


def section_icon(name):
    return ('<svg class="section-icon" width="20" height="20" aria-hidden="true" focusable="false">'
            '<use href="assets/img/navigation.svg#%s"/></svg>' % name)


def news_time(item, english, label, feed=False):
    """Show the paper year on a Focus. Keep the editorial date for the calendar."""
    year = item.get("annee_article")
    if year and item.get("categorie") in ("Résultats", "Results"):
        extra = f' data-focus-date="{esc(item["date"])}"' if feed else ""
        return f'<time datetime="{esc(year)}"{extra}>{"Published in" if english else "Article de"} {esc(year)}</time>'
    return f'<time datetime="{esc(item["date"])}">{esc(label)}</time>'


def feed_article(item, english=False):
    day = item["date"]
    featured = ' data-une' if item.get("a_la_une") and item.get("evenement") else ""
    details = " · ".join(filter(None, (item.get("heure"), item.get("lieu"))))
    cadence = schedule_label(item, english, details=False)
    return ('<article%s>%s<h3>%s</h3>%s%s%s%s</article>'
            % (recurrence_attrs(item) + featured, news_time(item, english, day, feed=True), esc(item["titre"]), '<small data-heure="%s" data-lieu="%s">%s</small>' % (esc(item.get("heure")), esc(item.get("lieu")), esc(details)) if details else "",
               '<span class="meta">%s</span>' % cadence if cadence else "",
               "<p>%s</p>" % esc(item["texte"]) if item.get("texte") else "",
               '<a href="%s">%s</a>' % (news_path(item, english), "Read more" if english else "Lire l’actualité") if item.get("id") else ""))


def team_life(t, news):
    stories = [dict(n, texte=n.get("resume", "")) for n in news if n["equipe"] == str(t["num"])]
    events = sorted([*t.get("calendrier", []), *(n for n in stories if n.get("evenement"))],
                    key=lambda item: (item["date"], item.get("heure", "")))
    return ('<umrs-vie-equipe data-equipe="%s"><section class="ve-agenda"><h2>Calendrier de l’équipe</h2><div data-evenements>%s'
            '</div></section><section class="ve-actus"><h2>Actualités de l’équipe</h2><div data-actualites>%s'
            '</div></section></umrs-vie-equipe>'
            % (t["num"], "".join(map(feed_article, events)), "".join(map(feed_article, stories)) or "<p>Aucune actualité publiée pour le moment.</p>"))


def team_funding(t, english=False):
    if not t.get("financements"):
        return ""
    rows = []
    for item in t["financements"]:
        logo = picture(item["logo"]) if item["logo"] else ""
        description = esc(item["texte_en"] if english else item["texte"])
        if english and not description:
            description = f'<a href="equipe-{t["num"]}.html#financements" hreflang="fr">Project description in French →</a>'
        rows.append(f'<li>{logo}<div><h3>{esc(item["organisme"])}</h3><p>{description}</p></div></li>')
    title = "Research funding" if english else "Financements de l’équipe"
    css = "team-funding container" if english else "team-funding"
    return (f'<section class="{css}" id="financements" aria-labelledby="titre-financements">'
            f'<h2 id="titre-financements">{title}</h2><ul>{"".join(rows)}</ul></section>')


def team_tabs(t, page_html):
    """In-page links to the sections that exist on this team page."""
    tabs = []
    if t.get("presentation") or t.get("illustrations"):
        tabs.append(("presentation", "Présentation"))
    tabs.append(("axes", "Axes de recherche"))
    tabs += [("membres", "Membres"), ("vie-equipe", "Actualités de l’équipe"), ("recrutement", "Recrutement"), ("publications", "Publications récentes")]
    if t.get("financements"):
        tabs.insert(-2, ("financements", "Financements"))
    if 'id="formation"' in page_html:
        tabs.append(("formation", "Formation"))
    if t["publications_phares"]:                   # band placed after the main block (page order = tab order)
        tabs.append(("publications-phares", "Publications phares"))
    icons = {"recrutement": "join", "vie-equipe": "news", "presentation": "institute", "axes": "network", "membres": "people", "publications": "book",
             "financements": "support", "formation": "degree", "publications-phares": "feature"}
    return ('<nav class="section-tabs" aria-label="Sections de la page"><div class="container"><ul>%s</ul></div></nav>'
            % "".join('<li><a href="#%s">%s%s</a></li>' % (k, section_icon(icons[k]), esc(v)) for k, v in tabs))


def team_hero(t, members):
    """Team page header: full-width banner slideshow, then breadcrumb, logo, team name and co-direction."""
    # Single scientific plate with a short team name. Keep the existing slideshow
    # if the team later adds slides or replaces its title in the editor.
    title = re.fullmatch(r"(.+?)\s*«\s*(Transand)\s*»", t["titre"])
    if t["num"] == 5 and title and len(t["diaporama"]) == 1:
        slide = t["diaporama"][0]
        names = []
        for label in t["codirection"]:
            plain = re.sub(r"^(Pr|Dr) ", "", label.partition(" (")[0])
            matches = [m for m in members if m["equipe"] == "5" and norm(m["nom_complet"]) == norm(plain)]
            names.append(f'<a href="{member_url(matches[0])}">{esc(label)}</a>' if len(matches) == 1 else esc(label))
        caption = esc(slide.get("legende", ""))
        logo = picture(t["logo"], "Logo de l’équipe 5", lazy=False) if t.get("logo") else ""
        return (f'<section class="team-hero team-plate"><div class="container team-hero-text"><div>'
                '<a class="plate-back" href="equipes.html"><span aria-hidden="true">←</span> Les cinq équipes</a>'
                '<p class="eyebrow team-eyebrow t5">Équipe 5 · UMR-S 1144</p>'
                f'<h1>{esc(title[2])}</h1><p class="plate-subtitle">{esc(title[1])}</p>'
                + ('<p class="leads"><span>Codirection</span>' + ' et '.join(names) + '</p>' if names else '')
                + '</div><figure>' + picture(slide["image"], "", lazy=False, mobile=True)
                + f'{logo}<figcaption>{caption}</figcaption></figure></div></section>')
    banner = carousel(t["diaporama"], "Images de l'équipe %d" % t["num"]) if t["diaporama"] else ""
    return ('<section class="team-hero">%s<div class="container team-hero-text">'
            '<nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a> / Recherche / '
            '<a href="equipes.html">Nos équipes</a> / Équipe %d</nav><div class="team-title">%s<div>'
            '<p class="eyebrow team-eyebrow t%d">Équipe %d</p><h1>%s</h1>%s</div></div></div></section>'
            % ('<div class="team-banner">%s</div>' % banner if banner else "", t["num"],
               '<div class="team-logo">%s</div>' % picture(t["logo"], "Logo de l'équipe %d" % t["num"], lazy=False) if t.get("logo") else "",
               t["num"], t["num"], esc(t["titre"]),
               '<p class="leads">%s</p>' % esc(t["codirection_texte"]) if t["codirection"] else ""))



def team_role(m):
    """Shared display category for team pages and the directory; team leadership comes first."""
    if m["role_equipe"] == "chef" or (m["equipe"] and re.search(r"co-direction de l'équipe %s\b" % re.escape(m["equipe"]), m["fonction"], re.I)):
        return "chef"
    if re.sub(r"[-\s]+", "", m["grade"]).upper() in ("PUPH", "MCUPH", "MCFPH"):
        return "hospitalo-universitaire"
    if m["role_equipe"]:
        return m["role_equipe"]
    if m["categorie"] in ("doctorant", "doctorat-annonce", "these-soutenue", "etudiant", "stagiaire"):
        return m["categorie"]
    g = m["grade"].upper().replace(" ", "")
    if g == "STAGIAIRE":
        return "stagiaire"
    if g.startswith(("DR", "CR")) or g == "POSTDOC":
        return "chercheur"
    if g.startswith(("PU", "MCU", "MCF", "PR", "AHU", "CCA")):
        return "enseignant-chercheur"
    if g.startswith("PH"):
        return "praticien"
    if g.startswith(("IE", "IR", "AI", "ASI", "TCH", "TECH", "ADJ")):
        return "ingenieur-technicien"
    return "autre"


def featured(t):
    """'Publications phares': dark band with the key figure (open-access licence, credited) on the left and the
    title, authors, journal and verbatim abstract on the right. Several entries form a carousel; none, nothing."""
    pubs = [p for p in t["publications_phares"] if p.get("titre") and p.get("lien")]
    if not pubs:
        return ""

    def slide(p, i):
        lang = p.get("langue") or "en"
        fig = ""
        if p.get("figure"):
            credit = "%s%s, %s, %s. %s" % (
                esc(p.get("figure_label") or "Figure") + " · " if p.get("figure_label") else "",
                esc(p.get("auteurs_courts") or ""), esc(p.get("revue") or ""), esc(str(p.get("annee") or "")),
                '<a href="%s" rel="license">%s</a>' % (esc(p["licence_url"]), esc(p.get("licence") or "Licence"))
                if p.get("licence_url") else esc(p.get("licence") or ""))
            fig = ('<figure class="featured-figure"><a href="%s" title="Agrandir la figure">%s</a>'
                   '<figcaption>%s</figcaption></figure>'
                   % (esc(p["figure"]), picture(p["figure"], p.get("figure_alt") or "Figure clé de l'article"), credit))
        else:
            theme = "assets/img/equipes/equipe-%d-theme-1.jpg" % t["num"]
            fig = ('<div class="featured-card" aria-hidden="true">%s<div class="featured-card-text">'
                   '<span class="featured-card-kicker">%s</span><span class="featured-card-journal">%s</span>'
                   '<span class="featured-card-year">%s</span></div></div>'
                   % (picture(theme) if os.path.exists(os.path.join(ROOT, theme)) else "",
                      "Accès ouvert" if p.get("acces") == "ouvert" else "Article", esc(p.get("revue") or ""),
                      esc(str(p.get("annee") or ""))))
        meta = " · ".join(x for x in (esc(p.get("revue") or ""), esc(str(p.get("annee") or ""))) if x)
        return ('<article class="carousel-slide featured-slide">%s<div class="featured-text">'
                '<p class="featured-meta">%s</p><h3 lang="%s">%s</h3><p class="featured-authors">%s</p>'
                '%s'
                '<p class="featured-actions"><a class="btn btn-light" href="%s">%sLire l\'article</a>%s</p></div></article>'
                % (fig, meta, lang, esc(p["titre"]), esc(p.get("auteurs") or ""), summary(p, lang),
                   esc(p["lien"]), section_icon("book"), ' <a class="featured-pubmed" href="https://pubmed.ncbi.nlm.nih.gov/%s/">PubMed</a>' % esc(p["pmid"]) if p.get("pmid") else ""))

    def summary(p, lang):
        """Verbatim abstract (open licence) or the unit's French description (publisher's licence)."""
        if p.get("resume"):      # external text: escaped, only **bold** kept
            return ('<div class="featured-abstract" lang="%s"><p class="featured-abstract-title">Abstract</p>%s</div>'
                    % (lang, md(esc(p["resume"]))))
        if p.get("description"):
            return ('<div class="featured-abstract"><p class="featured-abstract-title">Principaux résultats</p>%s</div>'
                    '<p class="featured-disclaimer">Synthèse rédigée par l\'unité d\'après le résumé de l\'article. '
                    'Texte intégral et figures sur le site de l\'éditeur.</p>' % md(esc(p["description"])))
        return ""

    slides = "".join(slide(p, i) for i, p in enumerate(pubs))
    if len(pubs) > 1:
        body = ('<section class="carousel featured-carousel" data-carousel aria-roledescription="carrousel" aria-label="Publications phares de l\'équipe %d">'
                '<div class="carousel-track" tabindex="0">%s</div>'
                '<div class="carousel-controls js-only"><button type="button" class="carousel-prev" aria-label="Publication précédente">'
                '<span aria-hidden="true">&#8249;</span></button><div class="carousel-dots"></div>'
                '<button type="button" class="carousel-next" aria-label="Publication suivante"><span aria-hidden="true">&#8250;</span></button></div>'
                '<p class="visually-hidden carousel-status" aria-live="polite"></p></section>' % (t["num"], slides))
    else:
        body = '<div class="carousel featured-carousel single"><div class="carousel-track">%s</div></div>' % slides
    return ('<section class="featured-band t%d" aria-labelledby="publications-phares"><div class="container">'
            '<h2 id="publications-phares">Publications phares</h2>'
            '<p class="featured-note">Articles dont un membre de l\'équipe est premier ou dernier auteur.</p>%s</div></section>'
            % (t["num"], body))


def team_aside(t, members):
    parts = [giving.support(t["num"], False),
             f'<p><a href="publications/equipe-{t["num"]}.html">Publications de l’équipe →</a></p>']
    if t.get('science'):
        parts.append('<p>' + open_science.link(t['science_path'][0], t['science'][0] + ' →') + '</p>')
    if t["codirection"]:
        parts.append("  <h3>Co-direction</h3>\n  <p>%s</p>" % "<br>".join(esc(c) for c in t["codirection"]))
    rows = active_members(members, t["num"])
    if rows:
        groups = []
        for key, (one, many) in TEAM_ROLES.items():
            group = [m for m in rows if team_role(m) == key]
            if group:
                groups.append('    <h4>%s <span class="count">(%d)</span></h4>\n    <ul class="aside-members">%s</ul>'
                              % (one if len(group) == 1 else many, len(group),
                                 "".join('<li><a href="%s">%s<span class="aside-person"><span class="aside-first">%s</span>'
                                         '<span class="nom">%s</span></span></a></li>'
                                         % (member_url(m), avatar(m, "thumb"), esc(m["prenom"]), esc(m["nom"])) for m in group)))
        parts.append('  <h3 class="aside-members-title">Membres de l\'équipe <span class="count">(%d)</span></h3>\n  <div class="aside-groups">\n%s\n  </div>'
                     % (len(rows), "\n".join(groups)))
    if t["services"]:
        parts.append("  <h3>Services associés</h3>\n  <ul>%s</ul>" % "".join("<li>%s</li>" % esc(s) for s in t["services"]))
    if t["mots_cles"]:
        parts.append('  <h3>Mots-clés</h3>\n  <ul class="tags">%s</ul>' % "".join("<li>%s</li>" % esc(k) for k in t["mots_cles"]))
    links = ['<li><a href="%s">Flux RSS PubMed</a></li>' % esc(t["flux"])] if t.get("flux") else []
    links += ['<li><a href="%s">%s</a></li>' % (esc(p.get("url", "")), esc(p.get("titre", ""))) for p in t["publications"]]
    if links:
        parts.append("  <h3>Publications</h3>\n  <ul>%s</ul>" % "\n".join(links))
    parts.append('  <h3>Autres équipes</h3>\n  <ul><li><a href="equipes.html">Nos équipes</a></li></ul>')
    return "\n".join(parts)


def person_link(label, members):
    """'L. Chevillard' or 'Mouly' -> link to the member page when exactly one member matches."""
    toks = lambda x: norm(x).replace("-", " ").replace(".", " ").split()
    parts = toks(label)
    if not parts:
        return esc(label)
    initial = parts[0] if len(parts) > 1 and len(parts[0]) == 1 else ""
    family = parts[1:] if initial else parts
    hits = [m for m in members if set(family) <= set(toks(m["nom"]))
            and (not initial or toks(m["prenom"])[:1] and toks(m["prenom"])[0][0] == initial)]
    if len(hits) == 1:
        return '<a href="%s">%s</a>' % (member_url(hits[0]), esc(label))
    return esc(label)


def axes_block(t, members=(), english=False):
    """The same linked sections on all five team pages, including the English summaries."""
    labels = [a.get("libelle") or ("Theme " if english else "Axe ") + str(i) for i, a in enumerate(t["axes"], 1)]
    jump = "Go to a research theme" if english else "Accéder à un axe de recherche"
    links = "".join(f'<a href="#axe-{i}" title="{esc(a["titre"])}">{esc(labels[i-1])}</a>'
                    for i, a in enumerate(t["axes"], 1))
    out = [f'<nav class="axes-nav" aria-label="{jump}">{links}</nav>', '<div class="axes-detail">']
    for i, a in enumerate(t["axes"], 1):
        people = a.get("responsables") or []
        out.append(f'<section class="axe" id="axe-{i}" aria-labelledby="titre-axe-{i}">')
        out.append(f'  <h3 id="titre-axe-{i}"><span class="axe-num">{esc(labels[i-1])}</span>{esc(a["titre"])}</h3>')
        if a.get("question"):
            out.append(f'  <p class="axe-question">{esc(a["question"])}</p>')
        if a.get("texte") or a.get("illustrations"):
            out.append('  <div class="axe-text">' + md(a.get("texte"), illustrations=a.get("illustrations", [])) + '</div>')
        if people:
            role = "Responsables scientifiques" if len(people) > 1 else "Responsable scientifique"
            names = ", ".join(person_link(r, members) for r in people)
            out.append(f'  <p class="axe-leads"><span>{role}</span> {names}</p>')
        out.append('</section>')
    out.append("</div>")
    return "\n".join(out)


# ------------------------------------------------------------------ members
def grade_html(m):
    g = m["grade"]
    if not g:
        return esc(CATEGORIES.get(m["categorie"], "")) if m["categorie"] in ("doctorant",) else ""
    title = m.get("libelle_grade") or GRADES.get(g)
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


def member_url(m):
    return "membres/%s.html" % m["id"]


# Retained for the editor preview. Generic theme illustrations are never portraits.
THEME_PORTRAITS = {}


def avatar(m, size=""):
    """Only use a member’s own photo. Otherwise show their initials."""
    cls = "avatar%s t%s" % (" avatar-" + size if size else "", m["equipe"] or "0")
    if m["photo"]:
        return '<span class="%s has-photo" aria-hidden="true">%s</span>' % (cls, picture(m["photo"], mini=True))
    return '<span class="%s" aria-hidden="true">%s</span>' % (cls, esc(initials(m)))


def directory_thumbnail(member):
    photo = member["photo"].lstrip("/")
    return (variant(photo, "-mini.webp") or photo) if photo else ""


def directory(members, teams):
    titles = {str(t["num"]): t["titre"] for t in teams}
    groups = {key: [] for key in TEAM_ROLES}
    for m in members:
        groups[team_role(m)].append(m)

    def card(m):
        tags = " ".join(k for k in ("permanent", "direction", "doc") if m[k])
        tags = " ".join(filter(None, [tags, m["categorie"], "actuel" if figures.active(m) else ""]))
        search = norm(" ".join([m["prenom"], m["nom"], m["grade"], m["grade"].replace("-", "") if "-" in m["grade"] else "", m["fonction"], m["site"],
                                CATEGORIES.get(m["categorie"], ""), "equipe " + m["equipe"] if m["equipe"] else ""]))
        team = ('<a class="team-chip t%s" href="equipe-%s.html" title="%s">Équipe %s</a>'
                % (m["equipe"], m["equipe"], esc(titles.get(m["equipe"], "")), m["equipe"]) if m["equipe"] else "")
        meta = [grade_html(m)] if grade_html(m) else []
        if m["fonction"]:
            meta.append(esc(m["fonction"]))
        src = directory_thumbnail(m)
        portrait = ('<img class="mbx-portrait" src="%s" width="56" height="56" alt="" loading="lazy" decoding="async">' % esc(src)) if src else (
            '<span class="mbx-portrait initials t%s" aria-hidden="true">%s</span>' % (m["equipe"] or "0", esc(initials(m))))
        return (
            '<li class="member" id="m-%s" data-equipe="%s" data-tags="%s" data-search="%s">\n'
            '  <div class="mbx-identity">%s<div class="member-body">\n'
            '    <p class="member-name"><a href="%s">%s <span class="nom">%s</span></a></p>\n'
            '%s%s  </div></div>\n  <div class="member-links">%s%s</div>\n</li>'
            % (m["id"], m["equipe"], tags, esc(search), portrait, member_url(m), esc(m["prenom"]), esc(m["nom"]),
               '    <p class="member-meta">%s</p>\n' % " · ".join(meta) if meta else "",
               '    <p class="member-site">%s</p>\n' % esc(m["site"]) if m["site"] else "",
               team, orcid_link(m) + '<a class="mbx-link" href="%s">%s</a>' %
               (esc(mailto(m)), "Contacter" if m["email"] else "Écrire via le secrétariat")))
    out = ['<div id="annuaire-liste">']
    for key, group in groups.items():
        if group:
            one, many = TEAM_ROLES[key]
            out.append('<section><h3>%s <span class="count">(%d)</span></h3><ul class="members">' %
                       (one if len(group) == 1 else many, len(group)))
            out.extend(card(m) for m in group)
            out.append("</ul></section>")
    out.append("</div>")
    return "\n".join(out)


def mailto(m):
    if m["email"]:
        return "mailto:" + m["email"]
    return "mailto:secretariat.u1144@inserm.fr?subject=" + quote("À l’attention de " + m["nom_complet"], safe="")


def mail_link(m, label="Contacter"):
    if not m["email"]:
        return ""
    return ('<a class="person-mail" href="%s">%s<span>%s</span></a>'
            % (esc(mailto(m)), SVG % INTRANET_ICONS["courrier"], label))


def role_line(m):
    """Grade only: the category is already the heading of the group (doctorants show their topic instead)."""
    if team_role(m) == "doctorant":
        return ""
    return m["grade"]


def team_members(members, num):
    """'Meet the team': portrait cards grouped by role (photo or monogram)."""
    rows = active_members(members, num)

    def card(m):
        src = m["photo"]
        pic = picture(src, mini=True) if src else '<span class="person-initials">%s</span>' % esc(initials(m))
        extra = ""
        if m["categorie"] == "doctorant" and m["fonction"].startswith("Thèse : "):
            extra = '<p class="person-card-topic">%s</p>' % esc(m["fonction"][8:])
        return ('<li class="person-card">\n  <a class="person-photo" href="%s" tabindex="-1" aria-hidden="true">%s</a>\n'
                '  <h4 class="person-card-name"><a href="%s">%s <span class="nom">%s</span></a></h4>\n'
                '  %s%s<p class="person-card-links">%s%s</p>\n</li>'
                % (member_url(m), pic, member_url(m), esc(m["prenom"]), esc(m["nom"]),
                   ('<p class="person-card-role">%s</p>\n  ' % esc(role_line(m))) if role_line(m) else "",
                   extra, mail_link(m), orcid_link(m)))
    out = [f'<p class="count-line">{headcount(members, num)}</p>']
    for key, (one, many) in TEAM_ROLES.items():
        group = [m for m in rows if team_role(m) == key]
        if not group and key != "stagiaire":
            continue
        heading = one if len(group) == 1 else many
        body = ""
        if group:
            heading += ' <span class="count">(%d)</span>' % len(group)
            body = '<ul class="people-grid">%s</ul>' % "\n".join(card(m) for m in group)
        anchor = ""
        width = min(len(group), 6)
        if key == "stagiaire":
            anchor = ' id="stagiaires"'
            width = max(2, width)
            body += ('<a class="stage-link" href="formations.html?stage=%d#candidature">'
                     'Candidater à un stage <span aria-hidden="true">→</span></a>' % num)
        out.append('<div class="people-group"%s style="--n: %d"><h3 class="team-members-sub">%s</h3>\n%s</div>'
                   % (anchor, width, heading, body))
    return out[0] + '\n<div class="people-groups">' + "\n".join(out[1:]) + "</div>"


SITE_ALIASES = {"Fernand-Widal et Lariboisière (Paris 10e)": ["Hôpital Fernand-Widal (Paris 10e)", "Hôpital Lariboisière (Paris 10e)"]}
MAIN_SITE = "Faculté de pharmacie, site Observatoire (Paris 6e)"


def site_id(name):
    return "site-" + re.sub(r"[^a-z0-9]+", "-", norm(name)).strip("-")


def site_team_link(number):
    return '<a class="site-team t%s" href="equipe-%s.html">Équipe %s</a>' % (number, number, number)


def site_profile(m):
    return '<a href="%s">%s</a>' % (member_url(m), esc(m["nom_complet"]))


def named_site_member(m):
    grade = m["grade"].upper().replace(" ", "")
    return (m["permanent"] or grade in ("PH", "PU-PH", "MCU-PH")
            or team_role(m) == "praticien"
            or re.search(r"\bmédecin\b", m["fonction"] + " " + (m.get("libelle_grade") or ""), re.I))


def paris_sites_map(sites):
    """Reuse the city plan's districts, ordered 1–20, for the current member sites."""
    districts = {int(m[1]) for site in sites if (m := re.search(r"\(Paris (\d+)e\)", site))}
    if not districts:
        return ""
    root = ET.fromstring(read("assets/img/plan-paris.svg"))
    ns = {"s": "http://www.w3.org/2000/svg"}
    outlines, labels = [], []
    for number, path in enumerate(root.findall("s:g[@class='map__arr']/s:path", ns), 1):
        d = path.attrib["d"]
        active = number in districts
        outlines.append('<path %s d="%s"/>' % ('class="site-zone" data-zone="%d"' % number if active else 'class="district"', d))
        if active:
            # The source contains straight-sided polygons in projected SVG coordinates.
            points = [tuple(map(float, xy.split())) for xy in re.findall(r"[ML]([\d.]+ [\d.]+)", d)]
            x, y = (sum(coords) / len(points) for coords in zip(*points))
            labels.append('<text x="%.1f" y="%.1f">%de</text>' % (x, y, number))
    river = "".join('<path d="%s"/>' % path.attrib["d"] for path in root.findall("s:g[@class='map__seine']/s:path", ns))
    names = ", ".join("%de" % n for n in sorted(districts))
    entries = []
    options = []
    for name in sorted(sites, key=norm):
        match = re.search(r"\(Paris (\d+)e\)", name)
        if not match:
            continue
        district = match[1]
        people = list(sites[name].values())
        teams = sorted({m["equipe"] for m in people if m["equipe"]})
        named = [m for m in people if named_site_member(m)]
        excerpt = ", ".join(site_profile(m) for m in named[:2])
        more = "Tous les membres du site" if len(named) > 2 else "Voir la fiche du site"
        entries.append('<div class="map-note" data-district="%s"><span class="eyebrow">Paris %se</span>'
                       '<h3>%s</h3><div class="map-teams">%s</div><p>%s</p><a href="#%s">%s</a></div>'
                       % (district, district, esc(name.split(" (Paris")[0]), " ".join(map(site_team_link, teams)),
                          excerpt, site_id(name), more))
        options.append('<option value="%d">%s</option>' % (len(entries) - 1, esc(name)))
    return ('<figure class="sites-map"><svg viewBox="0 0 1000 620" role="img" aria-label="Arrondissements des implantations parisiennes : %s">'
            '%s<g class="sites-river">%s</g>%s</svg>'
            '<div class="map-explorer" hidden><div class="map-controls"><label>Établissement parisien'
            '<select>%s</select></label></div>'
            '<div class="map-notes">%s</div></div><figcaption>Implantations à Paris par arrondissement. '
            'Les établissements hors de Paris figurent dans la liste ci-dessous. Fond : <a href="https://opendata.paris.fr/">Ville de Paris</a>.</figcaption></figure>'
            % (names, "".join(outlines), river, "".join(labels), "".join(options), "".join(entries)))


def implantations(members):
    sites = {}
    for m in members:
        for s in [x.strip() for x in m["site"].split(" / ") if x.strip()]:
            s = s.replace(" (rattachement de recherche)", "")
            for name in SITE_ALIASES.get(s, [s]):
                if name != MAIN_SITE:
                    sites.setdefault(name, {})[m["id"]] = m
    cards = []
    for name in sorted(sites, key=norm):
        people = sites[name].values()
        teams = sorted({m["equipe"] for m in people if m["equipe"]})
        rows = ['<li>%s%s</li>' % (site_profile(m), site_team_link(m["equipe"]) if m["equipe"] else "")
                for m in people if named_site_member(m)]
        roster = ('<ul class="site-roster">%s</ul>' % "".join(rows) if rows else
                  '<p>Aucun titulaire ou praticien renseigné pour ce site.</p>')
        cards.append('<article class="site-record" id="%s"><h3>%s</h3>%s%s</article>'
                     % (site_id(name), esc(name), roster,
                        "" if rows else " ".join(map(site_team_link, teams))))
    return paris_sites_map(sites) + '\n<div class="site-directory">%s</div>' % "\n".join(cards)


# ------------------------------------------------------------------ news, events, offers
def funding_logos(label, funders):
    """Match the named funders, skipping programme subtitles and unknown names."""
    logos = {}
    for part in label.split(" · "):
        names = [part] if part in funders else part.split(" et ")
        for name in names:
            if name not in funders:
                continue
            item = funders[name]
            filename = need(item, "logo", "content/financeurs.json")
            path = "assets/img/financeurs/" + filename
            if (not re.fullmatch(r"[a-z0-9-]+\.(png|svg|jpe?g|webp)", filename)
                    or not os.path.isfile(os.path.join(ROOT, path))):
                raise ContentError(f"content/financeurs.json : logo invalide pour {name}")
            variant = ' class="fond-sombre"' if item.get("fond_sombre") else ""
            width, height = image_size(path)
            logos[path] = f'<img{variant} width="{width}" height="{height}" src="{path}" alt="" loading="lazy" decoding="async">'
    if not logos:
        return ""
    return '<div class="appel-logos" aria-hidden="true">' + "".join(logos.values()) + '</div>'


def funding_calls(english=False):
    funders = load_json(os.path.join(ROOT, "content/financeurs.json"))
    path = "content/appels-offres.json"
    calls = load_json(os.path.join(ROOT, path))
    months = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
    if english:
        months = MONTHS_EN
    deadlines, ids = [], set()
    for entry in calls:
        for key in ("id", "titre", "financeur", "resume", "etape", "echeance", "url"):
            need(entry, key, path)
        key = entry["id"]
        if not re.fullmatch(r"[a-z0-9-]+", key) or key in ids or not entry["url"].startswith("https://"):
            raise ContentError(f"{path} : identifiant ou lien invalide pour {key}")
        ids.add(key)
        end = datetime.fromisoformat(entry["echeance"])
        if end.tzinfo is None:
            raise ContentError(f"{path} : fuseau manquant pour {key}")
        deadlines.append((end.astimezone(ZoneInfo("Europe/Paris")), entry))
    now = datetime.now(ZoneInfo("Europe/Paris"))
    rows = []
    for end, entry in sorted(deadlines, key=lambda item: item[0]):
        if end <= now:
            continue
        month = months[end.month - 1]
        action = "View call" if english else "Consulter l’appel"
        date_label = (f"{end.day} {month} {end.year} · {end:%H:%M}" if english else
                      f"{end.day} {month} {end.year} à {end:%H} h {end:%M}")
        if english:
            entry = dict(entry, titre=entry.get("titre_en") or entry["titre"],
                         resume=entry.get("resume_en") or "See the funder’s website for details and eligibility.",
                         etape=entry.get("etape_en") or "Deadline")
        rows.append(
            f'<article class="appel-ligne" id="{esc(entry["id"])}" data-appel>'
            f'<div class="appel-feuillet" aria-hidden="true"><b>{end.day:02d}</b><span>{month}</span></div>'
            f'<div class="appel-texte">{funding_logos(entry["financeur"], funders)}'
            f'<p class="appel-organisme">{esc(entry["financeur"])}</p>'
            f'<h2>{esc(entry["titre"])}</h2><p>{esc(entry["resume"])}</p>'
            f'<a class="appel-source" href="{esc(entry["url"])}" aria-label="{action} — {esc(entry["titre"])}">'
            f'{action} <span aria-hidden="true">↗</span></a></div>'
            f'<div class="appel-echeance"><strong>{esc(entry["etape"])}</strong>'
            f'<time datetime="{end.isoformat()}">{date_label}</time>'
            '<span data-decompte hidden></span></div></article>'
        )
    empty = "No open calls match your selection." if english else "Aucun appel en cours dans cette sélection."
    return "\n".join(rows + ['<p data-appels-vide%s>%s</p>' % (' hidden' if rows else '', empty)])


def news_figure(n, lazy=True):
    if n.get("image"):
        return "<figure>%s</figure>" % picture(n["image"], n.get("alt", ""), lazy=lazy)
    src = n["category_image"]
    return f'<figure><img src="{src}" width="600" height="360" alt="" loading="lazy"></figure>'


def document(path, other, title, description, main, header, footer, english, image="", extra="", kind="article"):
    """Build a standalone page one level below the site root."""
    lang, switch, default = ("en", "fr", "index.html") if english else ("fr", "en", "en.html")
    header = header.replace(f'href="{default}" lang="{switch}"', f'href="{other}" lang="{switch}"')
    skip = "Skip to content" if english else "Aller au contenu"
    short = title
    while len(esc(short)) > 70:
        short = short[:-2].rsplit(" ", 1)[0] + "…"
    preview = seo.url((image or "assets/img/brand/og-image.jpg").lstrip("/"))
    source = f'''<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(short)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{seo.url(path)}">
<meta property="og:type" content="{kind}">
<meta property="og:url" content="{seo.url(path)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:image" content="{esc(preview)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/css/style.css">
{extra}</head>
<body>
<a class="skip-link" href="#contenu">{skip}</a>
{header}
<main id="contenu">
{main}
</main>
{footer}
<script defer src="assets/js/main.js"></script>
</body>
</html>
'''
    return prefix_paths(source)


def feed(path, label, page, entries, english):
    from email.utils import format_datetime
    root = ET.Element("rss", version="2.0")
    channel = ET.SubElement(root, "channel")
    for tag, value in (("title", label + " · UMR-S 1144"), ("description", label),
                       ("language", "en" if english else "fr"), ("link", seo.url(page))):
        ET.SubElement(channel, tag).text = value
    for target, title, desc, day in entries:
        item = ET.SubElement(channel, "item")
        for tag, value in (("title", title), ("link", seo.url(target)), ("guid", seo.url(target)), ("description", desc)):
            ET.SubElement(item, tag).text = value
        if day:
            stamp = datetime.fromisoformat(day).replace(tzinfo=ZoneInfo("Europe/Paris"))
            ET.SubElement(item, "pubDate").text = format_datetime(stamp)
    ET.indent(root)
    write(path, '<?xml version="1.0" encoding="UTF-8"?>\n' + ET.tostring(root, encoding="unicode") + "\n")


def news_path(n, english):
    return ("news/" if english else "actualites/") + n["id"] + ".html"


def story_dates(n, english):
    dates = []
    for day, label in ((n.get("date_publication", n["date"]), "Published" if english else "Publié le"),
                       (n.get("date_evenement"), "Event" if english else "Événement le")):
        if day:
            text = day if english else date.fromisoformat(day).strftime("%d/%m/%Y")
            dates.append(f'{label} <time datetime="{day}">{text}</time>')
    if n.get("evenement"):
        dates.append(schedule_label(n, english))
    return " · ".join(filter(None, dates))


def build_stories(items, header, footer, english, sitemap, index, sources):
    folder, label, home = ("news", "News", "en.html") if english else ("actualites", "Actualités", "index.html")
    page = folder + ".html"
    os.makedirs(os.path.join(ROOT, folder), exist_ok=True)
    records, graph = [], []
    for i, n in enumerate(items):
        path, other = news_path(n, english), news_path(n, not english)
        if n.get("titre_en") and n.get("resume_en"):
            METADATA.pair(news_path(n, False), news_path(n, True))
        desc = (n.get("texte") or summary(n)) or n["titre"]
        desc = ("News · " if english else "Actualités · ") + desc
        image = n.get("image") or n["category_image"]
        node = seo.story(dict(n, image=image), path, desc)
        graph.append(node)
        METADATA.graph[path] = [node]
        title = esc(n["titre"])
        credit = f'<p class="meta">{esc(n["auteurs"])}</p>' if n.get("auteurs") else ""
        result = n["titre"].lower().startswith("focus") or (n["categorie"] in ("Résultats", "Results") and n.get("lien_article"))
        if result:
            row = focus.match(n.get('lien_article'), sources)
            photo = picture(n['image'], n.get('alt', ''), lazy=False) if n.get('image') else ''
            body = focus.detail(n, english, row, photo)
        else:
            photo = news_figure(n, lazy=False)
            if n.get("credit_image") and n.get("image") and not n.get("image_accueil"):
                photo = photo.replace('</figure>', f'<figcaption>{esc(n["credit_image"])}</figcaption></figure>')
            body = photo + '\n' + n["corps_html"]
        main = f'''<section class="page-hero"><div class="container">
<nav class="breadcrumb" aria-label="{"Breadcrumb" if english else "Fil d’Ariane"}"><a href="{home}">{"Home" if english else "Accueil"}</a> / <a href="{page}">{label}</a> / {title}</nav>
<p class="eyebrow">{esc(n["categorie"])}</p><h1>{title}</h1>
<p>{story_dates(n, english)} {bulletins.badge(n, english)}</p>{credit}</div></section>
<article class="container block story-body{' focus-story' if result else ''}">
{body}
{giving.support(n.get("equipe"), english) if n["titre"].lower().startswith("focus") else ""}
{news_navigation(items, i, english)}
<p><a href="{page}#{esc(n["id"])}">← {label}</a></p>
</article>'''
        rss = f'<link rel="alternate" type="application/rss+xml" href="{folder}.xml" title="{label} · RSS">\n'
        write(path, document(path, other, ("News · " if english else "Actualités · ") + n["titre"], desc, main, header, footer, english, image, rss +
                             '<link rel="stylesheet" href="assets/css/news.css">\n<script defer src="assets/js/copy.js"></script>\n'))
        sitemap.append(path)
        index.append({"u": path, "lang": "en" if english else "fr", "t": n["titre"],
                      "h": [label, n["categorie"]], "x": text_of(body if result else n["corps_html"])})
        records.append((path, n["titre"], desc, n.get("date_publication", n["date"])))
    METADATA.graph[page] = graph
    feed(folder + ".xml", label, page, records, english)
    for old in glob.glob(os.path.join(ROOT, folder, "*.html")):
        if os.path.relpath(old, ROOT) not in sitemap:
            os.remove(old)


def news_navigation(items, i, en):
    story = items[i]
    path = news_path(story, en)
    groups = set(bulletins.groups(story))
    related = [n for n in items if n != story and groups.intersection(bulletins.groups(n))]
    related.sort(key=lambda n: bool(n.get("auto")))
    rows = "".join(f'<li><a href="{news_path(n, en)}">{esc(n["titre"])}</a></li>' for n in related[:3])
    previous, following = ("Previous", "Next") if en else ("Précédente", "Suivante")
    links = []
    for pos, rel, label in ((i+1, "prev", previous), (i-1, "next", following)):
        if 0 <= pos < len(items):
            other = items[pos]
            links.append(f'<a rel="{rel}" href="{news_path(other, en)}">{label} · {esc(other["titre"])}</a>')
    related_title = "Related team news" if en else "Sur les mêmes équipes"
    related_block = f'<h2>{related_title}</h2><ul>{rows}</ul>' if rows else ""
    copy, email = ("Copy link", "Email this story") if en else ("Copier le lien", "Envoyer par e-mail")
    mail = "mailto:?subject=" + quote(story["titre"], safe="") + "&amp;body=" + quote(seo.url(path), safe="")
    return (f'<div class="story-share"><button hidden type="button" class="btn btn-outline" data-copy="{seo.url(path)}">{copy}</button>'
            f'<a href="{mail}">{email}</a><span role="status"></span></div>{related_block}'
            f'<nav class="story-nav" aria-label="{"News" if en else "Actualités"}">{"".join(links)}</nav>')


def news_filters(news, english=False):
    sections = []
    for param, label, values in [
        ("categorie", "Category" if english else "Catégorie",
         {n["category_key"]: n["categorie"] for n in news}),
        ("equipe", "Team" if english else "Équipe", {str(i): str(i) for i in range(1, 6)}),
        ("annee", "Year" if english else "Année", {n["date"][:4]: n["date"][:4] for n in news}),
    ]:
        options = '<option value="">' + ("All" if english else "Toutes") + '</option>'
        for key, value in values.items():
            options += f'<option value="{esc(key)}">{esc(value)}</option>'
        sections.append(f'<label>{label}<select name="{param}">{options}</select></label>')
    return ('<div class="story-filters" hidden id="news-filters">' + "".join(sections)
            + f'<button type="button" class="btn btn-outline">{"Reset" if english else "Réinitialiser"}</button></div>')


def news_list(news, english=False):
    if news and is_funding(news[0]):
        return funding_archive(news)
    years = dict.fromkeys(n["date"][:4] for n in news)
    year_links = " · ".join(f'<a href="#year-{y}">{y}</a>' for y in years)
    jump = f'<nav class="year-jump" aria-label="{"By year" if english else "Par année"}">{year_links}</nav>'
    pager = ('<nav class="story-nav" id="story-pager" hidden aria-label="Pagination">'
             f'<button type="button" class="btn btn-outline">{"Previous page" if english else "Page précédente"}</button>'
             f'<span></span><button type="button" class="btn btn-outline">{"Next page" if english else "Page suivante"}</button></nav>')
    out = [f'<div id="archives">{jump}']
    for year in years:
        out.append(f'<section class="news-year" id="year-{year}"><h2>{year}</h2>')
        for n in news:
            if not n["date"].startswith(year):
                continue
            desc = n.get("texte") or summary(n)
            excerpt = n["corps_html"] if desc == n["titre"] else f'<p>{esc(desc)}</p>'
            groups = " ".join(bulletins.groups(n))
            out.append(f'<article class="news" id="{esc(n["id"])}" data-categorie="{esc(n["category_key"])}" '
                       f'data-equipe="{groups}">{news_figure(n)}<div>'
                       f'<div class="meta"><span class="badge">{esc(n["categorie"])}</span>'
                       f'{story_dates(n, english)} {bulletins.badge(n, english)}</div>'
                       f'<h3><a href="{news_path(n, english)}">{esc(n["titre"])}</a></h3>{excerpt}</div></article>')
        out.append("</section>")
    return "".join(out) + pager + "</div>"


def funding_archive(news, english=False):
    out = []
    for n in news:
        schedule = schedule_label(n, english)
        out.append('<article class="news" id="%s" data-categorie="%s" data-equipe="%s"%s>\n  %s\n  <div>\n'
                   '    <div class="meta"><span class="badge">%s</span>%s%s</div>\n'
                   '    <h2>%s</h2>\n%s\n  </div>\n</article>'
                   % (esc(n["id"]), esc(n["categorie"]), esc(n["equipe"]), " data-event" if n.get(EVENT_HINT) else "", news_figure(n), esc(n["categorie"]), news_time(n, english, n["date"] if english else n["date_fr"]),
                      " · %s" % esc(n["auteurs"]) if n.get("auteurs") else "", esc(n["titre"]), ('<p class="meta">%s</p>\n' % schedule if schedule else "") + n["corps_html"]))
    return "".join(out)


def summary(n, length=170):
    if n.get("resume"):
        return n["resume"]
    t = text_of(n["corps_html"])
    return t if len(t) <= length else t[:length].rsplit(" ", 1)[0] + "…"


NEWS_LABELS = {
    "Soutenance": "PhD defence", "Publications du mois": "Monthly publications",
    "Résultats": "Results", "Offre de stage": "Internships",
    "Vie de l’unité": "Unit life", "Vie du laboratoire": "Unit life",
    "Congrès scientifiques": "Scientific meetings", "Séminaire": "Seminar",
    "Publications et médias": "Research and media", "Annonce": "Opportunities",
    "Hommage": "In memoriam", "Prix et distinctions": "Awards",
}


def is_funding(item):
    return re.sub("[^a-z]", "", norm(item["categorie"])) in ("appelsdoffres", "appeldoffres", "appelsaprojets", "appelaprojets")


def english_news(news):
    for n in news:
        if n.get("titre_en") and n.get("resume_en"):
            yield dict(n, titre=n["titre_en"], texte=n["resume_en"],
                       categorie=NEWS_LABELS.get(n["categorie"], "News"),
                       corps_html=n.get("html_en") or md(n.get("corps_en") or n["resume_en"]),
                       auteurs=("Team " + n["equipe"]) if n["equipe"] else "", alt=n.get("alt_en", ""), lieu=n.get("lieu_en", n.get("lieu", "")))


def news_cards(news, count=3, english=False, today=None, *, wrap=True):
    """Use Paris dates, including explicitly featured upcoming events, at every build."""
    today = today or datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
    def eligible(n):
        if is_funding(n):
            return False
        if n.get("a_la_une") and n.get("evenement"):
            return n["date"] >= today
        return n["date"] <= today

    selection = [n for n in news if eligible(n)]
    # The latest illustrated research highlights have dedicated space. Upcoming events stay in the calendar.
    def priority(n):
        focus = n["categorie"] in ("Résultats", "Results") and bool(n.get("image_accueil") or n.get("image"))
        return focus, bool(not focus and n.get("a_la_une")), n["date"], n["id"]
    selection.sort(key=priority, reverse=True)
    page = "news" if english else "actualites"

    out = ['<div class="news-grid">']
    for i, n in enumerate(selection[:count]):
        src = n.get("image_accueil") or n.get("image")
        art = (picture(src, n.get("alt", ""), responsive=not wrap) if src else
               f'<img src="{n.get("category_image", "assets/actualites/teams.svg")}" width="600" height="360" alt="" loading="lazy">')
        credit = f'<small>{esc(n["credit_image"])}</small>' if n.get("credit_image") else ""
        day = date.fromisoformat(n["date"])
        label = f"{day.day} {MONTHS_EN[day.month - 1]} {day.year}" if english else n["date_fr"]
        category = n["categorie"]
        is_result = category in ("Résultats", "Results")
        flag = '<span class="focus-label">Focus</span>' if is_result else ""
        title = n["titre"].removeprefix("Focus · ") if is_result else n["titre"]
        if n.get("equipe"):
            category += (" · Team " if english else " · Équipe ") + n["equipe"]
        out.append(
            f'<a class="news-card" href="{news_path(n, english)}">'
            f'<div class="thumb">{art}{flag}{credit}</div>'
            f'<div class="meta"><span>{esc(category)}</span>{news_time(n, english, label)}</div>'
            f'<h3>{esc(title)}</h3><span class="story-arrow" aria-hidden="true">→</span></a>')
    return "\n".join(out + ["</div>"] if wrap else out[1:])


def recent_papers(catalogue, english=False, team=None, count=4):
    """A complete, readable first view even before (or without) client-side search."""
    rows = []
    for a in catalogue["articles"]:
        if a["retire"] or a.get("profil_uniquement") or not a["equipes"] or (team and team not in a["equipes"]):
            continue
        byline = ", ".join(author[0] for author in a["auteurs"][:6])
        if byline and a["n_auteurs"] > 6:
            byline += " et al."
        teams = ("Team" if english else "Équipe") + ("s" if len(a["equipes"]) > 1 else "")
        teams += " " + ", ".join(map(str, a["equipes"]))
        meta = " · ".join(filter(None, [a["revue"], a["date"], "" if team else teams]))
        rows.append(f'<li class="t{team or a["equipes"][0]}"><span class="pub-meta">{esc(meta)}</span>'
                    f'<a class="pub-title" href="{esc(publication_link(a))}">{esc(a["titre"])}</a>'
                    f'<span class="pub-authors">{esc(byline)}</span></li>')
        if len(rows) == count:
            break
    if not rows:
        return "<p>No publications listed yet.</p>" if english else "<p>Aucune publication pour le moment.</p>"
    updated = "Catalogue updated" if english else "Catalogue mis à jour le"
    last_update = catalogue["mis_a_jour"][:10]
    if not english:
        last_update = "/".join(last_update.split("-")[::-1])
    return ('<div class="pubfeed-cards"><ul class="pubfeed-list">' + "\n".join(rows) + '</ul>'
            f'<p class="pubfeed-updated">{updated} {esc(last_update)}</p></div>')


def english_team(team, copy, members, catalogue, stories, job_rows, question='', scene=''):
    n = team["num"]
    group = active_members(members, n)
    leads = "".join(f'<a href="{profile_en(m)}">{avatar(m)}{esc(academic_title(m["grade"], True))} {esc(m["nom_complet"])}</a>'
                    for m in group if team_role(m) == "chef")
    topics = axes_block(copy, english=True)
    return f'''<section class="team-intro t{n}"><div class="container">
  <div>
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="en.html">Home</a> / <a href="teams.html">Research teams</a> / Team {n}</nav>
    <p class="eyebrow">Team {n} · {headcount(members, n, True)}</p>
    <h1>{esc(copy["title"])}</h1>
    <p>{esc(copy["intro"])}</p>
    <h2>Team leaders</h2><div class="team-leads">{leads}</div>
  </div>
  {picture(illu(team), lazy=False)}
</div></section>
{question}
<section class="block"><div class="container team-topics">
  <div class="t{n}"><h2 id="axes">Research themes</h2>{topics}</div>
  <aside class="team-apply t{n}"><h2>Work with us</h2>
    <p>Interested in a postdoc? Tell us which question you would like to explore with Team {n} and how your experience could help answer it.</p>
    <a class="btn btn-accent" href="join.html?postdoc={n}#candidature">Apply to Team {n} →</a>
    <a href="people.html?equipe={n}">Meet the team →</a>
    <a href="facilities.html">Explore our facilities →</a>
    <a href="funding.html">Find a fellowship →</a>
    <a href="publications/team-{n}.html">Team publications →</a>
    {open_science.link(team['science_path'][1], team['science'][1] + ' →') if team.get('science') else ''}
    {giving.support(n, True)}
  </aside>
</div></section>
{scene}
{team_sections(team, group, stories)}
{team_funding(team, english=True)}
{team_recruitment(job_rows, n, True)}
<section class="block soft"><div class="container">
  <div class="section-head"><h2>Recent publications</h2><a href="publications-en.html?eq={n}">All Team {n} publications →</a></div>
  {recent_papers(catalogue, english=True, team=n)}
</div></section>'''


ROLE_EN = {
    "chef": "Team leader", "hospitalo-universitaire": "Clinical academic",
    "chercheur": "Researcher", "enseignant-chercheur": "Faculty member",
    "praticien": "Hospital clinician", "ingenieur-technicien": "Engineer or technician",
    "these-soutenue": "PhD completed", "doctorat-annonce": "Incoming PhD student",
    "doctorant": "PhD student", "etudiant": "Student", "stagiaire": "Intern",
    "gestionnaire": "Administrative staff", "autre": "Unit member", "postdoc": "Postdoctoral researcher"
}


def english_role(m):
    return "postdoc" if m["categorie"] == "postdoc" or m["grade"] == "Postdoc" else team_role(m)


def profile_en(m):
    return "people/" + m["id"] + ".html"


def grade_en(m):
    grade = en.GRADES.get(m["grade"])
    if grade:
        return grade + " (" + m["grade"] + ")"
    return ROLE_EN[english_role(m)]


def english_profile(member, copy, works, header, footer):
    m = member
    path = profile_en(m)
    name = esc(m["nom_complet"])
    grade = grade_en(m)
    team = m["equipe"]
    title = m["nom_complet"] + (", " + m["grade"] if m["grade"] else "") + (", Team " + team if team else "") + " | UMR-S 1144 (EN)"
    desc = m["nom_complet"] + " · " + grade + (" · Team " + team if team else "") + " · UMR-S 1144"
    METADATA.graph[path] = [seo.person(m, path, grade)]
    photo = (picture(m["photo"], name, lazy=False) if m["photo"] else
             f'<span class="member-initials" aria-hidden="true">{esc(initials(m))}</span>')
    contact = "Email" if m["email"] else "Email via the unit office"
    buttons = f'<a class="btn btn-accent btn-contact" href="{esc(mailto(m))}">{contact}</a>'
    if m["orcid"]:
        buttons += f'<a class="btn btn-outline" href="https://orcid.org/{m["orcid"]}">{ORCID_ICON}ORCID</a>'
    team_name = (f'<a href="team-{team}.html">Team {team} · {esc(copy[team]["title"])}</a>' if team else 'UMR-S 1144')
    bio = member_sections.sections(m, team_role(m), md, True)
    if m["fonction"].startswith("Thèse : "):
        thesis = m["fonction"][8:]
        bio += f'<h2>PhD thesis</h2><p lang="{en.thesis_lang(thesis)}">{esc(thesis)}</p>'
        if m["direction_these"]:
            bio += f'<p>Supervision · {esc(m["direction_these"])}</p>'
    if m["these_url"]:
        bio += f'<p><a href="{esc(m["these_url"])}">theses.fr</a></p>'
    papers = en.labels(bibliography(m, works, english=True), {
        "Aucune publication identifiée dans les sources consultées.": "No publications identified in the sources consulted.",
        "Voir dans le catalogue de l’unité": "View in the unit catalogue", "publications.html?": "publications-en.html?",
        "Rechercher dans les publications": "Search publications", "Titre, auteur, année, DOI, PMID": "Title, author, year, DOI, PMID",
        "Sans date": "Undated", "Accès ouvert": "Open access", "Article rétracté": "Retracted paper",
        " référence": " reference", " auteurs": " authors", "n° ": "no. "})
    body = f'''<section class="page-hero member-hero t{team or "0"}"><div class="container member-hero-grid">
<div class="member-photo{" has-portrait" if m["photo"] else ""}">{photo}</div>
<div><nav class="breadcrumb" aria-label="Breadcrumb"><a href="en.html">Home</a> / <a href="people.html">People</a> / {name}</nav>
<p class="eyebrow">{team_name}</p><h1>{esc(m["prenom"])} <span class="nom">{esc(m["nom"])}</span></h1>
<p class="member-grade">{esc(grade)}</p><div class="btn-row">{buttons}</div></div></div></section>
<section class="block t{team or "0"}"><div class="container layout-aside"><div class="prose">{bio}{papers}</div>
<aside class="aside-card aside-static"><h2>Affiliation</h2><p>{team_name}</p><p>{esc(m["site"])}</p>
<a href="people.html">All members</a></aside></div></section>'''
    extra = ('<link rel="stylesheet" href="assets/css/orcid.css">\n'
             '<script defer src="assets/js/copy.js"></script><script defer src="assets/js/orcid.js"></script>\n') if works else ""
    return document(path, member_url(m), title, desc, body, header, footer, True, m["photo"], extra, "profile")


def team_sections(team, group, stories):
    number = team["num"]
    cards = []
    for m in group:
        photo = picture(m["photo"], mini=True) if m["photo"] else f'<span class="person-initials">{esc(initials(m))}</span>'
        cards.append(f'<li class="person-card"><a class="person-photo" href="{profile_en(m)}" tabindex="-1" aria-hidden="true">{photo}</a>'
                     f'<h3 class="person-card-name"><a href="{profile_en(m)}">{esc(m["nom_complet"])}</a></h3>'
                     f'<p class="person-card-role">{esc(grade_en(m))}</p></li>')
    papers = [dict(p, description=p.get("description_en", ""), figure_alt=p.get("figure_alt_en", p["titre"]))
              for p in team["publications_phares"]]
    highlights = en.labels(featured(dict(team, publications_phares=papers)), en.FEATURED)
    rows = "".join(f'<li><time datetime="{n["date"]}">{n["date"]}</time><div><strong>'
                   f'<a href="{news_path(n, True)}">{esc(n["titre"])}</a></strong><p>{esc(n["texte"])}</p></div></li>'
                   for n in stories if n["equipe"] == str(number))
    updates = f'<ul class="archive-list">{rows}</ul>' if rows else '<p>No team news published yet.</p>'
    return (f'<section class="container block t{number}" id="membres"><h2>Team members</h2>'
            f'<ul class="people-grid">{"".join(cards)}</ul></section>{highlights}'
            f'<section class="container block t{number}" id="actualites"><h2>Team news</h2>{updates}</section>')


def english_register(registry):
    return en.mark_titles(en.labels(theses_registry(registry), {
        "D'après": "Source", "le registre national des thèses (ABES), dernière mise à jour du registre :": "the national thesis register (ABES), last updated",
        "Les soutenances confirmées par l’unité le complètent.": "The unit provides additional confirmed defences.",
        "Thèses en cours": "Ongoing theses", "Thèses soutenues depuis 2019": "Theses defended since 2019",
        "Soutenance confirmée par l’unité": "Defence confirmed by the unit", "Depuis ": "Since ",
        "Direction : ": "Supervision · ", "Équipe ": "Team ", "Registre des thèses indisponible pour le moment.": "The thesis register is currently unavailable."}))


def english_people(members, teams, profiles, scopes):
    options = "".join(f'<option value="{t["num"]}">Team {t["num"]}</option>' for t in teams)
    filters = [("", "Everyone"), ("actuel", esc(scopes["actuel"])), ("chef", "Team leaders"),
               ("doctorant", esc(scopes["doctorant"])), ("postdoc", "Postdocs")]
    filters.extend((k, esc(scopes[k])) for k in figures.OUTSIDE if any(m["categorie"] == k for m in members))
    buttons = "".join(f'<button class="chip" type="button" aria-pressed="{str(not key).lower()}" data-filtre="{key}">{label}</button>'
                      for key, label in filters)
    rows = []
    for m in members:
        mid, num = m["id"], m["equipe"]
        role = english_role(m)
        job = ROLE_EN[role]
        if m["direction"]:
            job = ("Deputy director" if "adjoint" in m["fonction"].lower() else "Unit director") + " · " + job
        search = " ".join([m["nom_complet"], job, m["grade"], m["site"], "Team " + num if num else ""])
        team = f'<a class="team-chip t{num}" href="team-{num}.html">Team {num}</a>' if num else ""
        links = []
        label = "Email" if m["email"] else "Email via the unit office"
        links.append(f'<a href="{esc(mailto(m))}">{label}</a>')
        if m["orcid"]:
            links.append(f'<a href="https://orcid.org/{esc(m["orcid"])}">ORCID</a>')
        if profiles.get(mid):
            links.append(f'<a href="publications-en.html?membre={esc(mid)}">Publications</a>')
        links.append(f'<a href="{profile_en(m)}">Profile</a>')
        tags = role + (' actuel' if figures.active(m) else '')
        rows.append(f'<li class="member" id="m-{esc(mid)}" data-tags="{tags}" data-equipe="{num}" data-search="{esc(norm(search))}">'
                    f'{avatar(m)}<div class="member-body"><h2 class="member-name"><a tabindex="-1" href="{profile_en(m)}">{esc(m["nom_complet"])}</a></h2>'
                    f'<p class="member-meta">{esc(job)}</p><p class="member-site">{esc(m["site"])}</p></div>'
                    f'<div class="member-links">{team}{"".join(links)}</div></li>')
    return f'''<div class="member-tools js-only">
  <div class="tool-fields"><label>Search by name, role or site<input type="search" id="f-texte" placeholder="e.g. Bellivier" autocomplete="off"></label>
  <label>Research team<select id="f-equipe"><option value="">All teams</option>{options}</select></label></div>
  <div class="filter-group" role="group" aria-label="Filter by role">{buttons}</div>
  <p class="tool-count" id="f-compte" role="status"></p>
</div>
<div id="annuaire-liste"><ul class="members">''' + "\n".join(rows) + '</ul></div>'


def agenda_sessions():
    """Read the same dated, translated sessions as the animated calendar."""
    source = re.search(r"^export const events\s*=\s*(\[.*\])\s*;?\s*\Z", read("assets/js/agenda-data.js"), re.M | re.S)
    if not source:
        raise ContentError("Tableau events introuvable dans assets/js/agenda-data.js")
    return sorted(json.loads(re.sub(r",\s*\]\Z", "]", source[1])), key=lambda row: datetime.fromisoformat(row[0]))


def next_event(english=False, now=None):
    """Show one appointment even without JS. Store later dates for automatic expiry."""
    now = now or datetime.now(ZoneInfo("Europe/Paris"))
    months = MONTHS_EN if english else "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
    entries = []
    for stamp, title, _, _, *translation in agenda_sessions():
        start = datetime.fromisoformat(stamp).astimezone(ZoneInfo("Europe/Paris"))
        if start <= now:
            continue
        if english and translation:
            title = translation[0][0]
        clock = start.strftime("%H:%M" if english else "%H h %M")
        label = f"{start.day} {months[start.month-1]} {start.year} · {clock}" + (" Paris time" if english else "")
        entries.append((stamp, label, title))
    if not entries:
        return ""
    stamp, label, title = entries[0]
    href = "seminars.html#programme" if english else "seminaires.html"
    upcoming = esc(json.dumps(entries[1:], ensure_ascii=False))
    return (f'<a class="next-event" href="{href}" data-upcoming="{upcoming}">{section_icon("calendar")}'
            f'<strong>{"Next event" if english else "Prochain rendez-vous"}</strong>'
            f'<time datetime="{stamp}">{label}</time><span>{esc(title)}</span><span aria-hidden="true">→</span></a>')


def seminar_programme(english=True, defences=False):
    sessions = agenda_sessions()
    now = datetime.now(ZoneInfo("Europe/Paris"))
    upcoming, archive = [], []
    graph = []
    for stamp, title, subject, place, *translation in sorted(sessions):
        if defences and not title.startswith("Soutenance de "):
            continue
        start = datetime.fromisoformat(stamp)
        if english and translation:
            title, subject, *venue = translation[0]
            place = venue[0] if venue else place
        graph.append(seo.session(stamp, title, subject, place))
        months = MONTHS_EN if english else MONTH_NAMES
        row = (f'<li id="session-{stamp[:16].replace(":", "")}"><time datetime="{stamp}">'
               f'{start.day} {months[start.month - 1]} {start.year}<br>{start:%H:%M}</time>'
               f'<div><strong>{esc(title)}</strong><p>{esc(subject)}</p><p>{esc(place)}</p></div></li>')
        (upcoming if start >= now else archive).append(row)
    page = (("phd" if english else "theses") if defences else ("seminars" if english else "seminaires"))
    METADATA.graph[page + ".html"] = graph
    title = ("Upcoming defences" if english else "Prochaines soutenances") if defences else (
        "Upcoming events" if english else "Prochains événements")
    past = ("Past defences" if english else "Soutenances passées") if defences else (
        "Past events" if english else "Événements passés")
    empty = "New dates will appear here once confirmed." if english else "Les nouvelles dates seront indiquées après confirmation."
    return (f'<h2>{title}</h2><ul class="archive-list">' + "\n".join(upcoming) +
            '</ul>' + ('' if upcoming else f'<p>{empty}</p>') +
            f'<details class="past-events"><summary>{past}</summary><ul class="archive-list">' +
            "\n".join(reversed(archive)) + '</ul></details>')


def events(news):
    ev = [n for n in news if n.get(EVENT_HINT)]
    if not ev:
        return '<p class="note">Aucun événement publié pour le moment.</p>'
    return '<ul class="archive-list">%s</ul>' % "".join(
        '<li><time datetime="%s">%s</time><div><strong><a href="actualites.html#%s">%s</a></strong><p>%s</p></div></li>'
        % (n["date"], n["date_fr"], esc(n["id"]), esc(n["titre"]), " · ".join(filter(None, (schedule_label(n), esc(n.get("auteurs", "")))))) for n in ev)


def participation():
    """Seules les annonces ouvertes sont publiées ; le relais vérifie aussi cette liste."""
    modele = read("partials/participation-formulaire.html")
    accord = "J’accepte que l’unité et son secrétariat utilisent mes coordonnées pour me recontacter"
    general = modele.format(id="unite", accord=accord + " au sujet de futures études.")
    collecte = bool(load_json(os.path.join(ROOT, "services", "participation", "destinataires.json")))
    attente = '<p class="etude-vide">Le formulaire de contact ouvrira prochainement.</p>'
    cartes, ouvertes = [], {}
    for chemin in sorted(glob.glob(os.path.join(ROOT, "content", "etudes", "*.json"))):
        identifiant = os.path.basename(chemin)[:-5]
        nom = re.fullmatch(r"e([1-5])-[a-f0-9]{16}", identifiant)
        fiche = load_json(chemin)
        if not nom or type(fiche.get("ouverte")) is not bool:
            raise ContentError("Annonce d’étude invalide : " + identifiant)
        for champ in ("titre", "resume", "public", "lieu"):
            need(fiche, champ, identifiant)
        if not fiche["ouverte"]:
            continue
        url = fiche.get("formulaire", "")
        if url:
            parsed = urlsplit(url)
            if parsed.scheme != "https" or not parsed.hostname or parsed.username is not None or any(c.isspace() for c in url):
                raise ContentError("Lien de candidature invalide : " + identifiant)
            action = '<a class="btn btn-accent" rel="noreferrer" href="%s">Ouvrir le formulaire de l’étude</a>' % esc(url)
        elif collecte:
            ouvertes[identifiant] = fiche["titre"]
            action = ('<details><summary>Proposer ma participation</summary>' +
                      modele.format(id=identifiant, accord=accord + " au sujet de cette étude.") + '</details>')
        else:
            action = attente
        cartes.append('<article class="etude-carte" id="%s"><span class="eyebrow">Équipe %s</span><h3>%s</h3>'
                      '<p>%s</p><dl><dt>Qui peut participer ?</dt><dd>%s</dd><dt>Lieu</dt><dd>%s</dd></dl>%s</article>'
                      % (identifiant, nom[1], esc(fiche["titre"]), esc(fiche["resume"]), esc(fiche["public"]), esc(fiche["lieu"]), action))
    write("assets/data/etudes-ouvertes.json", json.dumps(ouvertes, ensure_ascii=False) + "\n")
    contact_en = read("partials/participation-formulaire-en.html").format(
        id="unite", accord="I agree that the unit and its administrative office may use my contact details to contact me about future studies.")
    return {"studies:list": ('<a href="participer-a-une-etude.html#recrutement" hreflang="fr">View open studies and eligibility criteria →</a>'
                             if cartes else '<p class="etude-vide">No studies are currently recruiting.</p>'),
            "studies:contact": contact_en if collecte else '<p class="etude-vide">The contact form will be available soon.</p>',
            "etudes:annonces": "\n".join(cartes) or '<p class="etude-vide">Aucune annonce de recrutement n’est publiée pour le moment.</p>',
            "etudes:contact": general if collecte else attente}


def team_recruitment(rows, n, english):
    # Reuse the exact same recipients for the form and for direct contact without JS.
    form = read("partials/candidature-en.html" if english else "partials/candidature.html")
    option = re.search(f'<option data-route="{n}"[^>]+>', form)
    contact = re.search(r'data-to="([^"]+)"', option[0]) if option else None
    if not contact:
        raise ContentError(f"Destinataire manquant dans le formulaire pour l’équipe {n}")
    return jobs.team_block(rows, n, english, contact[1])


def build_jobs(rows, header, footer, english, sitemap, index):
    folder, label = ("jobs", "Job openings") if english else ("offres", "Offres de recrutement")
    records = []
    if rows:
        os.makedirs(os.path.join(ROOT, folder), exist_ok=True)
    for job in rows:
        path, other = jobs.path(job, english), jobs.path(job, not english)
        METADATA.pair(jobs.path(job, False), jobs.path(job, True))
        METADATA.graph[path] = jobs.graph(job, english)
        name = jobs.title(job, english)
        status = ("Closed" if english else "Archivée") if job["archive"] else label
        desc = f'{status} · {name} · {jobs.summary(job, english)}'
        title = f'{"Team" if english else "Équipe"} {job["equipe"]} · {name}' + (" · " + job["date_limite"] if job["date_limite"] else "")
        body = jobs.detail(job, english)
        rss = f'<link rel="alternate" type="application/rss+xml" href="{folder}.xml" title="{label} · RSS">\n'
        write(path, document(path, other, title, desc, body, header, footer, english, extra=rss, kind="website"))
        sitemap.append(path)
        index.append({"u": path, "lang": "en" if english else "fr", "t": status + " · " + name,
                      "h": [status, jobs.kind(job, english)], "x": text_of(body)})
        if not job["archive"]:
            records.append((path, name, desc, job["date_publication"]))
    feed(folder + ".xml", label, jobs.page(english), sorted(records, key=lambda x: x[3], reverse=True), english)
    for old in glob.glob(os.path.join(ROOT, folder, "*.html")):
        if os.path.relpath(old, ROOT) not in sitemap:
            os.remove(old)


# ------------------------------------------------------------------ intranet
def intranet_block(data):
    cards = []
    depot = data.get("depot") or {}
    if depot.get("url"):
        cards.append(('dossier', depot.get("titre") or "Dépôt de documents", depot["url"], depot.get("texte", ""), True))
    for l in data.get("liens") or []:
        cards.append((l.get("icone") or "lien", l.get("titre", ""), l.get("url", ""), l.get("description", ""), False))
    out = ['<div class="intranet-intro">%s</div>' % md(data.get("presentation", "")), '<ul class="intranet-grid">']
    for icon, title, url, text, main in cards:
        out.append('<li%s><a href="%s"><span class="intranet-ico" aria-hidden="true">%s</span><strong>%s</strong><span>%s</span></a></li>'
                   % (' class="intranet-main"' if main else "", esc(url), SVG % INTRANET_ICONS.get(icon, INTRANET_ICONS["lien"]),
                      esc(title), md_inline(esc(text))))
    out.append("</ul>")
    return "\n".join(out)


# ------------------------------------------------------------------ theses registry (assets/data/theses-unite.json)
def theses_registry(data):
    if data is None:
        return '<p class="note">Registre des thèses indisponible pour le moment.</p>'
    fr = lambda d: "%s/%s/%s" % (d[8:10], d[5:7], d[:4]) if d else ""

    def item(t, when):
        team = t["equipe"]
        name = esc(("%s %s" % (t["prenom"], t["nom"].upper())).strip())
        if t["membre"]:
            name = '<a href="membres/%s.html">%s</a>' % (esc(t["membre"]), name)
        sup = ", ".join(d[0] for d in t["directeurs"])
        source = f'<a href="{esc(t["url"])}">theses.fr</a>' if t["url"] else ""
        if t.get("confirmation_unite"):
            source = "Soutenance confirmée par l’unité" + (" · " + source if source else "")
        return ('<li id="notice-%s">%s<div><p class="these-who">%s%s</p><p class="these-title">%s</p><p class="these-meta">%s · %s</p></div></li>'
                % (esc(t["id"]), '<span class="these-date">%s</span>' % when, name,
                   ' <span class="team-chip t%s">Équipe %s</span>' % (team, team) if team else "", esc(t["titre"]),
                   "Direction : %s" % esc(sup) if sup else "", source))
    ongoing = sorted([t for t in data["theses"] if t["statut"] == "en cours"], key=lambda t: t["inscription"], reverse=True)
    defended = sorted([t for t in data["theses"] if t["statut"] == "soutenue" and t["soutenance"] >= "2019"],
                      key=lambda t: t["soutenance"], reverse=True)
    return ('<p class="note">D\'après <a href="https://theses.fr/">theses.fr</a>, le registre national des thèses (ABES), '
            'dernière mise à jour du registre : %s. Les soutenances confirmées par l’unité le complètent.</p>\n'
            '<h2 id="theses-en-cours" style="margin-top:1rem">Thèses en cours <span class="count">(%d)</span></h2>\n'
            '<ul class="these-list">%s</ul>\n'
            '<h2 id="theses-soutenues">Thèses soutenues depuis 2019 <span class="count">(%d)</span></h2>\n<ul class="these-list">%s</ul>'
            % (fr(data.get("mis_a_jour", "")[:10]), len(ongoing),
               "".join(item(t, "Depuis " + fr(t["inscription"])[3:] if t["inscription"] else "") for t in ongoing),
               len(defended), "".join(item(t, fr(t["soutenance"])) for t in defended)))


def confirmed_defences(records, confirmations, directory):
    """Combine unit confirmations with ABES. The definitive national record takes priority."""
    def supervisor_key(person):
        member = directory.supervisor(person)
        return member["id"] if member else name_key(person)

    records = list(records)
    for notice in confirmations:
        if not directory.team(notice):
            raise ContentError("Soutenance sans rattachement : " + notice["id"])
        date.fromisoformat(notice["soutenance"])
        supervisors = {supervisor_key(d) for d in notice["directeurs"]}
        matches = [t for t in records if t["id"] == notice["id"] or
                   (name_key(t) == name_key(notice)
                    and (t["soutenance"] == notice["soutenance"] or norm(t["titre"]) == norm(notice["titre"]))
                    and any(supervisor_key(d) in supervisors for d in t["directeurs"]))]
        final = [t for t in matches if t["statut"] == "soutenue" and t["soutenance"]]
        if len(final) > 1 or (not final and len(matches) > 1):
            raise ContentError("Plusieurs notices candidates pour " + notice["id"])
        if final:
            result = final[0]
        else:
            base = matches[0] if matches else dict(notice, inscription="", etablissement="",
                     url="https://theses.fr/" + notice["id"] if not notice["id"].startswith("unite-") else "")
            result = dict(base, statut="soutenue", soutenance=notice["soutenance"], confirmation_unite=True)
        records = [t for t in records if t not in matches]
        records.append(result)
    return records


def read_thesis_registry(members):
    path = os.path.join(ROOT, "assets/data/theses-unite.json")
    if not os.path.exists(path):
        return None
    data = load_json(path)
    data["theses"] = confirmed_defences(data["theses"],
        load_json(os.path.join(ROOT, "content/soutenances-confirmees.json")), ThesisDirectory(members))
    return data


def theses_data(members, data):
    """assets/data/theses.json for the explorer of theses.html: the registry of theses.fr plus what the directory
    knows (team, page of the doctoral student, supervisors who are members). Spellings of a supervisor that differ
    only by accents or case ("Mégarbane", "Megarbane") share one key and the most frequent spelling."""
    if data is None:
        return None
    directory = ThesisDirectory(members)
    records = data["theses"]
    eligible = [(t, directory.team(t)) for t in records]
    eligible = [(t, team) for t, team in eligible if team]
    staff = {}                                     # supervisor -> member of the unit, looked up once

    def key(d):
        """A supervisor who is a member is keyed by the member (merges "Mikael" and "Mikhael"); others by name."""
        k = (d.get("prenom", ""), d.get("nom", ""))
        if k not in staff:
            staff[k] = directory.supervisor(d)
        return "m:" + staff[k]["id"] if staff[k] else norm("%s %s" % k).replace("-", " ")

    def first_name(s):                             # "jean-philippe" -> "Jean-Philippe"
        return " ".join("-".join(w[:1].upper() + w[1:] for w in part.split("-")) for part in s.split(" "))

    spellings = {}
    for t, _ in eligible:
        for d in t["directeurs"]:
            spelled = (d["prenom"].strip(), d["nom"].strip())
            spellings.setdefault(key(d), {}).setdefault(spelled, 0)
            spellings[key(d)][spelled] += 1
    # most frequent spelling, accented one first on a tie; shown as "Prénom NOM" like the doctoral students
    best = {}
    for k, v in spellings.items():
        first, family = max(v.items(), key=lambda kv: (kv[1], " ".join(kv[0]) != norm(" ".join(kv[0]))))[0]
        if k.startswith("m:"):                     # a member: as in the directory
            m = next(x for x in members if x["id"] == k[2:])
            first, family = m["prenom"], m["nom"]
        best[k] = ("%s %s" % (first_name(first), family.upper())).strip()
    out = []
    for t, team in eligible:
        m = directory.student(t)
        directors = []
        for d in t["directeurs"]:
            k = key(d)
            directors.append([best[k], k[2:] if k.startswith("m:") else "", k])
        out.append({"id": t["id"], "prenom": m["prenom"] if m else t["prenom"],
                    "nom": m["nom"] if m else t["nom"], "statut": t["statut"],
                    "inscription": t["inscription"], "soutenance": t["soutenance"], "titre": t["titre"],
                    "etablissement": t["etablissement"], "url": t["url"], "equipe": int(team),
                    "membre": m["id"] if m else "", "directeurs": directors,
                    **({"confirmation_unite": True} if t.get("confirmation_unite") else {})})
    return {"source": "theses.fr (ABES) et soutenances confirmées par l’unité",
            "mis_a_jour": data.get("mis_a_jour", ""), "theses": out}


def hdr_canopy(people, children, number, ongoing, incoming=()):
    """Les branches montrent les directions. Les totaux comptent les thèses distinctes."""
    mode = "cours" if ongoing else "soutenues"
    branches, ids = [], set()
    for member in people:
        theses = sorted((t for t in children.get(member["id"], []) if (t["statut"] == "en cours") == ongoing),
                        key=lambda t: (norm(t["nom"]), norm(t["prenom"])))
        leaves = []
        for t in theses:
            ids.add(t["id"])
            year = (t["inscription"] if ongoing else t["soutenance"])[:4]
            status = "En cours" if ongoing else "Soutenue"
            if year:
                if ongoing:
                    status += " depuis " + year
                elif t.get("parcours_membre"):
                    status += " en " + year
                else:
                    status += " le " + "/".join(reversed(t["soutenance"].split("-")))
            if t.get("parcours_membre"):
                status += " · parcours de membre"
            if len(t["directeurs"]) > 1:
                status += " · codirection"
            author = esc((t["prenom"] + " " + t["nom"]).strip())
            subject = f'<em class="hdr-subject">{esc(t["titre"])}</em>' if ongoing and t["titre"] else ""
            target = t["url"] or "#notice-" + t["id"]
            leaves.append(f'<li><a href="{esc(target)}" data-hdr-thesis="{esc(t["id"])}" title="{esc(t["titre"])}">'
                          f'<i class="hdr-bud" aria-hidden="true"></i><span>{author}</span><small>{status}</small>{subject}</a></li>')
        for student in incoming:
            if student["direction_prevue"] == member["id"]:
                leaves.append(f'<li class="hdr-expected"><a href="{member_url(student)}"><i class="hdr-bud" aria-hidden="true"></i>'
                              f'<span>{esc(student["prenom"])} {esc(student["nom"])}</span><small>Arrivée en doctorat annoncée</small></a></li>')
        if not leaves:
            continue
        branches.append(f'<li class="hdr-bough"><h4><a href="{member_url(member)}"><i class="hdr-joint" aria-hidden="true"></i>'
                        f'{esc(member["prenom"])} {esc(member["nom"])}</a></h4><ul>{"".join(leaves)}</ul></li>')
    body = ('<ul class="hdr-crown">' + "".join(branches) + '</ul>' if branches
            else '<p class="hdr-empty">Aucune thèse recensée pour cette sélection.</p>')
    title = "Thèses en cours" if ongoing else "Thèses soutenues"
    return (len(ids), f'<div class="hdr-specimen" data-stage="{mode}" id="hdr-{mode}-{number}" role="group" '
            f'aria-label="{title}, équipe {number}"><h4 class="hdr-stage-title">{title}</h4>{body}</div>')


def hdr_tree(members, teams, registry, notices):
    """Relie les directions du registre aux membres et présente les HDR documentées."""
    sources = {}
    for entry in load_json(os.path.join(ROOT, "content", "hdr.json")):
        for member_id in entry["membres"]:
            sources[member_id] = entry
    children = {}
    records = (registry or {}).get("theses", [])
    for thesis in records:
        for director_id in {d[1] for d in thesis["directeurs"] if d[1]}:
            children.setdefault(director_id, []).append(thesis)

    # A member's own ABES notice can document supervision outside the unit registry.
    directory = ThesisDirectory(members)
    registered_ids = {t["id"] for t in records}
    registered_students = {t["membre"] for t in records if t["membre"]}
    for notice in notices:
        student = directory.thesis_urls.get(notice["url"])
        if not student or notice["id"] in registered_ids or student["id"] in registered_students:
            continue
        supervisors = (directory.supervisor(person) for person in notice["directeurs"])
        for director_id in {m["id"] for m in supervisors if m and m["equipe"] == student["equipe"]}:
            children.setdefault(director_id, []).append({
                **notice, "prenom": student["prenom"], "nom": student["nom"],
                "titre": student["fonction"].removeprefix("Thèse : ") if student["fonction"].startswith("Thèse : ") else "",
                "statut": "soutenue" if notice.get("soutenance") else "en cours",
                "parcours_membre": True,
            })

    links, panels = [], []
    for team in teams:
        number = team["num"]
        people = sorted((m for m in members if m["equipe"] == str(number) and (m["id"] in sources or m["id"] in children)),
                        key=lambda m: norm(m["nom"]))
        links.append(f'<a href="#hdr-equipe-{number}" class="t{number}">Équipe {number}</a>')
        incoming = [m for m in members if m["categorie"] == "doctorat-annonce" and m["equipe"] == str(number)]
        live, canopy = hdr_canopy(people, children, number, True, incoming)
        past, archive = hdr_canopy(people, children, number, False)
        directory = []
        for member in people:
            if member["id"] not in sources:
                continue
            source = sources[member["id"]]
            directory.append(f'<li><a href="{member_url(member)}">{esc(member["nom_complet"])}</a>'
                             f'<a href="{esc(source["url"])}">{esc(source["source"])}</a></li>')
        panels.append(f'<section class="hdr-team t{number}" id="hdr-equipe-{number}">'
                      f'<header class="hdr-caption"><h3><span>Équipe {number}</span>{esc(team["titre"])}</h3>'
                      f'<div class="hdr-stages" role="group" aria-label="Thèses représentées" hidden>'
                      f'<button type="button" aria-controls="hdr-cours-{number}" aria-pressed="true">En cours <b>{live}</b></button>'
                      f'<button type="button" aria-controls="hdr-soutenues-{number}" aria-pressed="false">Soutenues <b>{past}</b></button>'
                      f'</div></header>{canopy}{archive}'
                      f'<details class="hdr-directory"><summary>Habilitations et sources <span>{len(directory)} HDR</span></summary>'
                      f'<ul>{"".join(directory)}</ul></details></section>')
    return ('<nav class="hdr-teams" aria-label="Équipes de l’arbre doctoral">' + "".join(links)
            + '</nav>\n' + "\n".join(panels))


# ------------------------------------------------------------------ members explorer (assets/data/membres.json)
def member_sites(m):
    """Work sites of a member as separate names, spelled as on the map of the sites (implantations()):
    "A / B" gives two sites, the "(rattachement de recherche)" mention is dropped, aliases are split."""
    out = []
    for s in [x.strip() for x in m["site"].split(" / ") if x.strip()]:
        s = s.replace(" (rattachement de recherche)", "")
        for name in SITE_ALIASES.get(s, [s]):
            if name not in out:
                out.append(name)
    return out


def members_data(members, teams, theses):
    """assets/data/membres.json for the explorer of membres.html (script assets/js/membres.js).

    Only listed fields are copied (never the e-mail address). Co-authorships come from assets/data/publications.json
    (articles of the shared catalogue whose authors were matched to members, by ORCID or by name); supervisions from the
    theses.json built just before (theses.fr registry, supervisors matched to members). Every source is optional:
    a missing or unreadable file leaves the matching fields empty instead of stopping the publication of the site."""
    ids = {m["id"] for m in members}

    # ---- publications: per member, number of articles; per pair of members, number of shared articles
    pubs, pairs, references, signed, pubs_date = {}, {}, [], 0, ""
    try:
        with open(os.path.join(ROOT, "assets", "data", "publications.json"), encoding="utf-8") as fh:
            pdata = json.load(fh)
        pubs_date = str(pdata.get("mis_a_jour", ""))[:10]
        for a in pdata.get("articles", []):
            authors = sorted(set(a.get("membres") or []) & ids)
            for i in authors:
                pubs[i] = pubs.get(i, 0) + 1
            # Keep the existing catalogue totals. Only displayable records can be explored.
            signed += 1 if authors else 0
            if a.get("profil_uniquement") or a.get("retire"):
                continue
            if len(authors) >= 2:
                ref = dict(lien=publication_link(a), **{key: a[key] for key in
                           ("pmid", "titre", "revue_abr", "date", "ancre", "unite")})
                # Preserve all catalogue links in the reading list. Only identified
                # bylines establish co-authorship, regardless of the number of sources.
                signed_ids = list(dict.fromkeys(mid for _, mid, _ in a["auteurs"] if mid in authors))
                ref["membres"] = signed_ids + [mid for mid in authors if mid not in signed_ids]
                if len(signed_ids) < len(authors):
                    ref["signataires"] = signed_ids
                references.append(ref)
                # Key pairs independently of the order on the paper.
                signed_ids = sorted(signed_ids)
                for x, first in enumerate(signed_ids):
                    for other in signed_ids[x + 1:]:
                        pairs[(first, other)] = pairs.get((first, other), 0) + 1
    except (OSError, ValueError, AttributeError, TypeError):
        pubs, pairs, references, signed, pubs_date = {}, {}, [], 0, ""
    coauthors = {}
    for (a, b), n in pairs.items():
        coauthors.setdefault(a, {})[b] = n
        coauthors.setdefault(b, {})[a] = n

    # ---- theses: theses supervised by each member (distinct theses), supervisors of each doctoral student
    supervised, directors_of = {}, {}
    for t in (theses or {}).get("theses", []):
        for name, member, key in t.get("directeurs", []):
            if member in ids:
                s = supervised.setdefault(member, {"en_cours": set(), "soutenues": set()})
                s["en_cours" if t.get("statut") == "en cours" else "soutenues"].add(t["id"])
        if t.get("membre") in ids and t.get("statut") == "en cours":
            directors_of[t["membre"]] = [[name, member if member in ids else ""] for name, member, key in t.get("directeurs", [])]

    out = []
    for m in members:
        role = team_role(m)
        thesis = m["fonction"][len("Thèse :"):].strip() if m["fonction"].startswith("Thèse :") else ""
        entry = {
            "id": m["id"], "prenom": m["prenom"], "nom": m["nom"], "url": member_url(m),
            "equipe": int(m["equipe"]) if m["equipe"].isdigit() else 0,
            "categorie": m["categorie"], "actuel": figures.active(m), "role": role, "role_label": TEAM_ROLES[role][0],
            **({"statut_non_renseigne": True} if role == "autre" and not (m["categorie"] or m["grade"] or m["role_equipe"]) else {}),
            "grade": m["grade"], "grade_label": m.get("libelle_grade") or GRADES.get(m["grade"], ""),
            "fonction": "" if thesis else m["fonction"], "these": thesis,
            "site": m["site"], "sites": member_sites(m), "orcid": m["orcid"], "initiales": initials(m),
            "publications": pubs.get(m["id"], 0),
            "coauteurs": dict(sorted(coauthors.get(m["id"], {}).items())),
        }
        if m["photo"]:
            entry["vignette"] = directory_thumbnail(m)
        if m["id"] in supervised:
            s = supervised[m["id"]]
            entry["encadrement"] = {"en_cours": len(s["en_cours"]), "soutenues": len(s["soutenues"])}
        if m["categorie"] == "doctorant":
            if m["id"] in directors_of:
                entry["direction"] = directors_of[m["id"]]
            elif m["direction_these"]:              # registry not matched: the names written in the directory
                entry["direction"] = [[x.strip(), ""] for x in re.split(r",| et ", m["direction_these"]) if x.strip()]
        out.append(entry)
    return {
        # labels shared with the rest of the site: team titles (content/equipes) and the groups of TEAM_ROLES, in order
        "equipes": {str(t["num"]): t["titre"] for t in teams},
        "roles": [[k, one, many] for k, (one, many) in TEAM_ROLES.items()],
        "mis_a_jour": {"publications": pubs_date, "theses": str((theses or {}).get("mis_a_jour", ""))[:10]},
        "totaux": {"membres": len(out), "doctorants": sum(m["categorie"] == "doctorant" for m in members),
                   "equipes": len({e["equipe"] for e in out if e["equipe"]}),
                   "sites": len({s for e in out for s in e["sites"]}), "articles_rattaches": len(references),
                   "articles_cosignes": sum(len(r.get("signataires", r["membres"])) >= 2 for r in references),
                   "articles_membres": signed},
        "membres": out,
        "references": references,
    }


# ------------------------------------------------------------------ member pages (membres/<id>.html)
def prefix_paths(s, pre="../"):
    """Make the relative links of a root page work from a sub-folder."""
    def fix(m):
        url = m.group(2)
        if re.match(r"(https?:|mailto:|tel:|#|/|data:)", url):
            return m.group(0)
        return '%s="%s%s"' % (m.group(1), pre, url)
    return re.sub(r'\b(href|src|srcset)="([^"]*)"', fix, s)


def contact_button(m):
    label = "Contacter" if m["email"] else "Écrire via le secrétariat"
    return ('<a class="btn btn-accent btn-contact" href="%s">%s%s</a>'
            % (esc(mailto(m)), SVG % INTRANET_ICONS["courrier"], label))


MONTH_NAMES = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()


def member_citation(a, mid, english=False):
    date_parts = a["date"].split("-")
    when = date_parts[0]
    if len(date_parts) > 1 and date_parts[1].isdigit() and 1 <= int(date_parts[1]) <= 12:
        when = (MONTHS_EN if english else MONTH_NAMES)[int(date_parts[1]) - 1] + " " + when
    aliases = ' data-dois="' + esc(" ".join(a["doi_aliases"])) + '"' if a.get("doi_aliases") else ""
    parts = [f'<li id="{a["ancre"]}"{aliases}><a class="work-title" href="{esc(publication_link(a))}">{esc(a["titre"])}</a>']
    if a["retire"]:
        parts.append('<strong class="work-warning">Article rétracté</strong>')
    authors, prev = [], -1
    for name, member_id, pos in a["auteurs"]:
        if pos > prev + 1:
            authors.append("…")
        label = esc(name)
        if member_id:
            folder = "people" if english else "membres"
            label = f'<a href="{folder}/{member_id}.html">{label}</a>'
        authors.append(f'<strong>{label}</strong>' if member_id == mid else label)
        prev = pos
    if authors:
        if prev + 1 < a["n_auteurs"]:
            authors.append("et al.")
        if len(authors) > 15 and len(authors) == a["n_auteurs"] and "…" not in authors:
            # A native disclosure is itself a control. Links belong in its full list.
            preview = ", ".join(esc(name) for name, _, _ in a["auteurs"][:3]) + ", …, " + esc(a["auteurs"][-1][0])
            parts.append(f'<details class="work-authors"><summary>{preview} · {len(authors)} auteurs</summary>'
                         + ", ".join(authors) + '</details>')
        else:
            parts.append('<span class="work-authors">' + ", ".join(authors) + '</span>')
    parts.append(publication_html.associations(a, english))
    journal = a["revue"] or a["revue_abr"]
    info = [f'<cite>{esc(journal)}</cite>' if journal else "", esc(when)]
    for key, label in (("volume", "vol."), ("numero", "n°"), ("pages", "p."), ("numero_article", "art.")):
        if a.get(key):
            info.append(label + " " + esc(a[key]))
    parts.append('<span class="work-meta">' + " · ".join(filter(None, info)) + '</span>')
    links = []
    if a["doi"]:
        links.append(f'<a href="https://doi.org/{esc(quote(a["doi"], safe="/():;"))}">DOI {esc(a["doi"])}</a>')
    if a["pmid"]:
        links.append(f'<a href="https://pubmed.ncbi.nlm.nih.gov/{esc(a["pmid"])}/">PMID {esc(a["pmid"])}</a>')
    if a.get("acces_ouvert"):
        links.append(f'<a href="{esc(a["acces_ouvert"])}">Accès ouvert</a>')
    links.append(publication_html.controls(a, english))
    if links:
        parts.append('<span class="work-links">' + " ".join(links) + '</span>')
    return "".join(parts) + "</li>"


def bibliography(m, works, english=False):
    """Use the same catalogue as the team filter. Year disclosures work without JavaScript."""
    years = {}
    for work in works:
        years.setdefault(work["date"][:4] or "Sans date", []).append(work)
    if not years:
        return ""
    total = len(works)
    label = "référence" if total == 1 else "références"
    parts = [f'<section class="orcid-works"><h2>Publications</h2>'
             f'<p class="works-source">{total} {label} · <a href="publications.html?membre={esc(m["id"])}">'
             'Voir dans le catalogue de l’unité</a></p>']
    if total > 5:
        parts.append('<div class="works-filter" hidden><label for="work-query">Rechercher dans les publications</label>'
                     '<input id="work-query" type="search" placeholder="Titre, auteur, année, DOI, PMID">'
                     '<span role="status" class="filter-count"></span></div>')
    for i, (year, entries) in enumerate(years.items()):
        opened = " open" if i == 0 else ""
        count = len(entries)
        parts.append(f'<details class="works-year"{opened}><summary>{esc(year)}'
                     f'<small>{count} {"référence" if count == 1 else "références"}</small></summary><ul>')
        parts.extend(member_citation(a, m["id"], english) for a in entries)
        parts.append("</ul></details>")
    return "".join(parts) + "</section>"


def member_main(m, teams, members, works):
    team = next((t for t in teams if str(t["num"]) == m["equipe"]), None)
    grade_title = m.get("libelle_grade") or GRADES.get(m["grade"], "")
    grade_line = ("%s (%s)" % (grade_title, m["grade"]) if grade_title else m["grade"]) or CATEGORIES.get(m["categorie"], "")
    eyebrow = ("Équipe %s" % m["equipe"]) if team else "UMR-S 1144"
    if m["grade"] and m["categorie"] in CATEGORIES:
        eyebrow += " · " + CATEGORIES[m["categorie"]]
    if m["photo"]:
        photo = picture(m["photo"], "Photo de %s" % m["nom_complet"], lazy=False)
    else:
        photo = '<span class="member-initials" aria-hidden="true">%s</span>' % esc(initials(m))
    buttons = [contact_button(m)]
    if m["orcid"]:
        buttons.append('<a class="btn btn-outline" href="https://orcid.org/%s">%sProfil ORCID</a>' % (m["orcid"], ORCID_ICON))
    if m.get("academic_tree_link"):
        label = esc(f'{m["academic_tree_label"]} · {m["nom_complet"]}')
        buttons.append(f'<a class="nt-launch" href="{esc(m["academic_tree_link"])}" '
                       f'title="{label}" aria-label="{label}">{BRANCH}</a>')
    if m["these_url"]:
        buttons.append('<a class="btn btn-outline" href="%s">%sFiche theses.fr</a>' % (esc(m["these_url"]), SVG % INTRANET_ICONS["livre"]))
    body = []
    if m["categorie"] == "doctorat-annonce":
        supervisor = next(d for d in members if d["id"] == m["direction_prevue"])
        body.append(f'<h2>Projet de doctorat</h2><p>Arrivée annoncée dans l’équipe {esc(m["equipe"])} sous la direction de '
                    f'<a href="{member_url(supervisor)}">{esc(supervisor["nom_complet"])}</a>.</p>')
    if editorial := member_sections.sections(m, team_role(m), md):
        body.append(editorial)
    if m["fonction"].startswith("Thèse : "):
        body.append('<h2%s>Sujet de thèse</h2>\n<p class="lead-p" lang="%s">%s</p>%s' % (
            "" if body else ' style="margin-top:0"', en.thesis_lang(m["fonction"][8:]), esc(m["fonction"][8:]),
            '\n<p>Direction de thèse : %s.%s</p>' % (esc(m["direction_these"]),
                                                    ' Source : <a href="%s">theses.fr</a>, registre national des thèses.' % esc(m["these_url"]) if m["these_url"] else "")
            if m["direction_these"] else ""))
    if m.get("academic_tree_figure"):
        body.append(m["academic_tree_figure"])
    body.append(bibliography(m, works))
    aside = ['  <h2>Informations</h2>\n  <dl class="facts">%s%s%s%s</dl>' % (
        '<dt>Équipe</dt><dd><a href="equipe-%s.html">Équipe %s</a><br><span class="meta">%s</span></dd>' % (m["equipe"], m["equipe"], esc(team["titre"])) if team else "",
        "<dt>Statut</dt><dd>%s</dd>" % esc(grade_line) if grade_line else "",
        "<dt>Fonction</dt><dd>%s</dd>" % esc(m["fonction"]) if m["fonction"] and not m["fonction"].startswith("Thèse : ") else "",
        "<dt>Lieu de travail</dt><dd>%s</dd>" % "<br>".join(esc(x.strip()) for x in m["site"].split(" / ")) if m["site"] else "")]
    colleagues = [c for c in members if team and c["equipe"] == m["equipe"] and c["id"] != m["id"]]
    if colleagues:
        aside.append('  <h2>Équipe %s <span class="count">(%d autres membres)</span></h2>\n  <ul class="aside-members">%s</ul>'
                     % (m["equipe"], len(colleagues), "".join('<li><a href="%s">%s%s <span class="nom">%s</span></a></li>'
                                                             % (member_url(c), avatar(c, "xs"), esc(c["prenom"]), esc(c["nom"])) for c in colleagues)))
    aside.append('  <h2>Annuaire</h2>\n  <ul><li><a href="membres.html">Tous les membres</a></li></ul>')
    return ('<section class="page-hero member-hero t%s"><div class="container member-hero-grid">\n'
            '  <div class="member-photo%s">%s</div>\n  <div>\n'
            '    <nav class="breadcrumb" aria-label="Fil d\'Ariane"><a href="index.html">Accueil</a> / Laboratoire / <a href="membres.html">Membres</a> / %s</nav>\n'
            '    <p class="eyebrow team-eyebrow t%s">%s</p>\n    <h1>%s <span class="nom">%s</span></h1>\n'
            '    <p class="member-grade">%s</p>\n%s    <div class="btn-row">%s</div>\n  </div>\n</div></section>\n'
            '<section class="block t%s"><div class="container layout-aside"><div class="prose">\n%s\n</div>'
            '<aside class="aside-card aside-static">\n%s\n</aside></div></section>'
            % (m["equipe"] or "0", " has-portrait" if m["photo"] else "", photo, esc(m["nom_complet"]), m["equipe"] or "0", esc(eyebrow), esc(m["prenom"]), esc(m["nom"]),
               esc(grade_line),
               '    <p class="member-fonction">%s</p>\n' % esc(m["fonction"]) if m["fonction"] and not m["fonction"].startswith("Thèse : ") else "",
               "".join(buttons), m["equipe"] or "0", "\n".join(body), "\n".join(aside)))


def publication_pages(articles, header, footer, english, sitemap, index):
    assets = ('<link rel="stylesheet" href="assets/css/publications.css">\n'
              '<script defer src="assets/js/copy.js"></script>\n'
              '<script defer src="assets/js/exports.js"></script>\n')
    for num in range(6):
        if num:
            fr, en_path = f"publications/equipe-{num}.html", f"publications/team-{num}.html"
            selected = [a for a in articles if num in a["equipes"]]
            title = ("Team " + str(num) + " publications" if english else "Catalogue des publications de l’équipe " + str(num))
            desc = (f"All publications associated with Team {num} of UMR-S 1144, with references and export options." if english
                    else f"Travaux rattachés à l’équipe {num} de l’UMR-S 1144, avec références et exports bibliographiques.")
            body = publication_html.team_content(selected, num, english)
        else:
            fr, en_path = "publications/chiffres.html", "publications/figures.html"
            selected = []
            title, desc, body = publication_html.stats_content([a for a in articles if a["unite"]], date.today().year, english)
        path, other = (en_path, fr) if english else (fr, en_path)
        METADATA.pair(fr, en_path)
        if selected:
            METADATA.graph[path] = [seo.article(a) for a in selected]
        extra = assets if num else assets.split("<script")[0]
        write(path, document(path, other, title + " | UMR-S 1144", desc, body, header, footer, english, extra=extra, kind="website"))
        sitemap.append(path)
        index.append({"u": path, "lang": "en" if english else "fr", "t": title, "h": [title], "x": desc})


def build_archives(years, header, footer, english, sitemap, changed):
    """Write the full catalogue in small, crawlable annual pages on every Pages build."""
    for year in years:
        path = publication_html.archive_path(year, english)
        alternate = publication_html.archive_path(year, not english)
        label = publication_html.year_label(year, english)
        other = "fr" if english else "en"
        home = "index.html" if english else "en.html"
        nav = header.replace(f'href="{home}" lang="{other}"', f'href="{alternate}" lang="{other}"')
        nav = nav.replace('class="has-sub" data-section="activites"', 'class="has-sub is-current" data-section="activites"')
        METADATA.pair(publication_html.archive_path(year, False), publication_html.archive_path(year, True))
        METADATA.graph[path] = [seo.article(a) for a in years[year]]
        title = "Research publications" if english else "Publications scientifiques"
        desc = (f"Browse UMR-S 1144 publications for {label} by author, journal and team." if english else
                f"Consulter les publications de l’UMR-S 1144 pour {label}, avec auteurs, revues et équipes.")
        head = f"""<!DOCTYPE html>
<html lang="{"en" if english else "fr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{desc}">
<title>{title} · {label} | UMR-S 1144</title>
<link rel="canonical" href="{BASE_URL}{path}">
<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../assets/css/style.css">
<link rel="stylesheet" href="../assets/css/publications.css">
<script defer src="../assets/js/copy.js"></script>
<script defer src="../assets/js/exports.js"></script>
</head>"""
        skip = "Skip to content" if english else "Aller au contenu"
        content = publication_html.archive_content(years, year, english)
        body = f"""<body>
<a class="skip-link" href="#contenu">{skip}</a>
{nav}
{content}
{footer}
<script src="assets/js/main.js"></script>
</body></html>
"""
        if write(path, head + "\n" + prefix_paths(body)):
            changed.append(path)
        sitemap.append(path)


def member_page(m, teams, members, works, header, footer):
    desc = ", ".join(filter(None, [m["nom_complet"], m["grade"] or CATEGORIES.get(m["categorie"], ""), "équipe %s" % m["equipe"] if m["equipe"] else "", "UMR-S 1144"]))
    title = desc.removesuffix(", UMR-S 1144")
    if len(title + " | UMR-S 1144") > 70:
        title = ", ".join(filter(None, [m["nom_complet"], m["grade"], "équipe " + m["equipe"] if m["equipe"] else ""]))
    METADATA.graph[member_url(m)] = [seo.person(m, member_url(m), m.get("libelle_grade") or GRADES.get(m["grade"]))]
    head = ('<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="theme-color" content="#8a1538">\n'
            '<title>%s | UMR-S 1144</title>\n<meta name="description" content="%s">\n'
            '<meta property="og:title" content="%s | UMR-S 1144">\n<meta property="og:description" content="%s">\n'
            '<meta property="og:type" content="profile">\n<meta property="og:image" content="https://umrs1144.fr/assets/img/brand/og-image.jpg">\n'
            '<meta property="og:image:type" content="image/jpeg">\n'
            '<meta property="og:image:width" content="1200">\n'
            '<meta property="og:image:height" content="630">\n'
            '<meta property="og:image:alt" content="UMR-S 1144">\n'
            '<meta name="twitter:image" content="https://umrs1144.fr/assets/img/brand/og-image.jpg">\n'
            '<meta name="twitter:image:alt" content="UMR-S 1144">\n'
            '<meta name="twitter:card" content="summary_large_image">\n<link rel="canonical" href="%s%s">\n'
            '<link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">\n<link rel="stylesheet" href="../assets/css/style.css">\n</head>\n'
            % (esc(title), esc(desc), esc(title), esc(desc), BASE_URL, member_url(m)))
    h = header.replace('<li class="has-sub" data-section="laboratoire">', '<li class="has-sub is-current" data-section="laboratoire">')
    h = h.replace('href="en.html" lang="en"', f'href="{profile_en(m)}" lang="en"')
    body = ('<body>\n<a class="skip-link" href="#contenu">Aller au contenu</a>\n%s\n<main id="contenu">\n%s\n</main>\n%s\n'
            '<script src="assets/js/main.js"></script>\n</body>\n</html>\n'
            % (h.rstrip("\n"), member_main(m, teams, members, works), footer.rstrip("\n")))
    if m.get("academic_tree_link"):
        head = head.replace("</head>", '<link rel="stylesheet" href="../assets/css/neurotree.css">\n</head>')
    if m.get("academic_tree_figure"):
        head = head.replace("</head>", '<script defer src="../assets/js/neurotree.js"></script>\n</head>')
    if works:
        head = head.replace("</head>", '<link rel="stylesheet" href="../assets/css/orcid.css">\n'
                            '<script defer src="../assets/js/copy.js"></script><script defer src="../assets/js/orcid.js"></script>\n</head>')
    return head + prefix_paths(body)


# ------------------------------------------------------------------ header / footer
def social_links(accounts, english=False):
    links = []
    for account in accounts:
        name, url = (str(account.get(key) or "").strip() for key in ("nom", "url"))
        if not (name or url):
            continue
        if not (name and url.startswith("https://") and urlsplit(url).hostname):
            raise ContentError("reseaux.json : nom et lien HTTPS du compte officiel requis")
        links.append(f'<li><a href="{esc(url)}">{esc(name)}</a></li>')
    if not links:
        return ""
    label = "Follow the unit" if english else "Suivre l’unité"
    return f'<h2 class="unit-social-title">{label}</h2><ul>{"".join(links)}</ul>'


def reading_route(header, home):
    """One stop per local page, in the order of the main menu for this language."""
    menu = ET.fromstring(re.search(r'<nav class="main-nav".*?</nav>', header, re.S).group())
    pages = {home: ""}
    for group in menu.findall("./ul/li"):
        for link in group.iter("a"):
            page, _, fragment = link.get("href", "").partition("#")
            if page in pages or link.get("hreflang") or not re.fullmatch(r"[a-z0-9-]+\.html", page):
                continue
            # The training menu has several anchors, all on the same page.
            label = link.find('.//span[@class="mi-title"]')
            if fragment and group.find("details/summary") is not None:
                label = group.find("details/summary")
            pages[page] = "".join((label if label is not None else link).itertext()).strip()
    if home == "index.html":
        for page, title in (("unite.html", "L’unité et ses missions"), ("membres.html", "Les membres de l’unité")):
            if page in pages:
                pages[page] = title
    return pages


def reading_footers(header, footer, english=False):
    """The next page is an ordinary link even when animation or scripting is off."""
    pages = reading_route(header, "en.html" if english else "index.html")
    following = dict(zip(pages, list(pages)[1:]))
    if not english:
        # Side trips return to the main itinerary without visiting every profile.
        following.update({"membres/": "membres.html", "contact.html": "acces.html",
                          "publications-equipe-2.html": "publications.html"})
    following["tutorials.html" if english else "tutoriels.html"] = "support.html" if english else "soutenir.html"
    eyebrow = "Next stop" if english else "Prochaine escale"
    hint = "Scroll down to continue" if english else "Faites défiler pour continuer"
    result = {}
    for page, target in following.items():
        link = f'''<div class="container passage">
    <a class="passage-link" rel="next" href="{target}">
      <span class="passage-label">{eyebrow}</span>
      <span class="passage-destination">
        <span class="passage-title">{esc(pages[target])}</span>
        <svg class="passage-compass" viewBox="0 0 52 52" width="52" height="52" aria-hidden="true" focusable="false">
          <circle cx="26" cy="26" r="24"/>
          <circle class="passage-ring" cx="26" cy="26" r="24" pathLength="1" transform="rotate(-90 26 26)"/>
          <path d="M26 16v20m-8-8 8 8 8-8"/>
        </svg>
      </span>
      <span class="passage-hint" aria-hidden="true">{hint}</span>
    </a>
  </div>'''
        result[page] = footer.replace("</footer>", "  " + link + "\n</footer>")
    return result


def header_for(page, header):
    # Mark exact matches in each navigation area, including the home link.
    h = re.sub(r'(<a [^>]*?href="' + re.escape(page) + r'")', r'\1 aria-current="page"', header)
    if page in {"formations.html", "training.html"}:
        # All entries in this menu are fragments of a single page.
        h = h.replace('aria-controls="menu-formations"', 'aria-controls="menu-formations" aria-current="page"')
    section = SECTION_OF.get(page)
    if not section:
        for block in header.split('<li class="has-sub"')[1:]:
            block = block.partition("</ul>")[0]
            if 'href="%s"' % page in block or 'href="%s#' % page in block:
                section = re.match(r' data-section="(\w+)"', block).group(1)
                break
    if section:
        h = h.replace('<li class="has-sub" data-section="%s">' % section, '<li class="has-sub is-current" data-section="%s">' % section)
    if page in ENGLISH_PAGES:
        h = h.replace('href="%s#' % page, 'href="#')
    return h


def inject_partials(page, s, header, footer):
    if "<!-- en-tete:debut -->" not in s:
        s = re.sub(r"(<div class=\"utility-bar\">.*?</div>\s*</div>\s*)?<header class=\"site-header\">.*?</header>",
                   "<!-- en-tete:debut -->\n<!-- en-tete:fin -->", s, count=1, flags=re.S)
        s = re.sub(r"<footer class=\"site-footer\">.*?</footer>", "<!-- pied:debut -->\n<!-- pied:fin -->", s, count=1, flags=re.S)
    s = fill(page, s, "en-tete", header_for(page, header))
    return fill(page, s, "pied", footer)


def static_search_index(index, english):
    """Browsable HTML index for static hosts and browsers without scripting."""
    lang = "en" if english else "fr"
    pages = [(row["t"], row["u"]) for row in index if row.get("lang") == lang]
    people = [(row["t"], row["en" if english else "u"]) for row in index if row["k"] == "membres"]
    titles = next(((name, path) for name, path in pages if path == expertise.TITLE_PATHS[english]), None)
    heading = "Site index" if english else "Index du site"
    hint = ("Use Find in page to look up a name or topic." if english else
            "Utilisez « Rechercher dans la page » pour retrouver un nom ou un sujet.")
    label = "People" if english else "Membres"
    parts = [f'<section id="site-index"><h2>{heading}</h2><p>{hint} <a href="#index-people">{label} ↓</a></p>']
    if titles:
        parts.append(f'<p><a id="index-papers" href="{titles[1]}">{esc(titles[0])} →</a></p>')
    for title, anchor, entries in [("Pages", "index-pages", pages), (label, "index-people", people)]:
        if not entries:
            continue
        parts.append(f'<h3 id="{anchor}">{title}</h3><ul class="index-list">')
        for text, target in sorted(entries, key=lambda pair: norm(pair[0])):
            parts.append(f'<li><a href="{esc(target)}">{esc(text)}</a></li>')
        parts.append("</ul>")
    return "\n".join(parts + ["</section>"])


def page_text(s):
    s = re.sub(r"(?s)<!-- en-tete:debut -->.*?<!-- en-tete:fin -->|<!-- pied:debut -->.*?<!-- pied:fin -->", " ", s)
    main = re.search(r"(?s)<main[^>]*>(.*)</main>", s)
    body = main.group(1) if main else s
    body = re.sub(r"(?s)<(script|style|svg|noscript|template)\b.*?</\1>", " ", body)
    heads = [text_of(h) for h in re.findall(r"(?s)<h[1-3][^>]*>(.*?)</h[1-3]>", body)]
    return heads, text_of(body)


# ------------------------------------------------------------------ main
def build():
    teams, members, news = load_teams(), load_members(), load_news()
    quality.SPELLINGS = quality.Spellings(members)
    for member in members:
        for field in ("direction_these", "presentation", "presentation_en", "fonction"):
            member[field] = quality.SPELLINGS.normalize(member[field])
    try:
        job_rows = jobs.select(load_json(os.path.join(ROOT, "content/offres.json"))["offres"],
                               datetime.now(ZoneInfo("Europe/Paris")).date(),
                               {str(t["num"]) for t in teams},
                               set(load_json(os.path.join(ROOT, "content/adresses.json"))["adresses"]))
    except ValueError as exc:
        raise ContentError(str(exc)) from exc
    # Use the same non-destructive crop on every page, including the directory JSON.
    for member in members:
        photo = member["photo"].lstrip("/")
        if photo and os.path.isfile(os.path.join(ROOT, photo + ".portrait.webp")):
            member["photo"] = photo + ".portrait.webp"
    registry = read_thesis_registry(members)
    member_notices = load_json(os.path.join(ROOT, "content/academic-tree-theses.json"))
    notices = {t["id"]: t for t in member_notices}
    notices.update((t["id"], t) for t in (registry or {}).get("theses", []))
    parents, students = doctoral_network(members,
        load_json(os.path.join(ROOT, "content/academic-tree-doctorats.json")), notices.values())
    try:
        attach_trees(members, load_json(os.path.join(ROOT, "assets/data/academic-tree.json")),
                     {**load_json(os.path.join(ROOT, "content/academic-tree-verifie.json")),
                      **load_json(os.path.join(ROOT, "assets/data/academic-tree-live.json"))},
                     parents, students)
    except ValueError as error:
        raise ContentError(str(error)) from error
    intranet = load_json(os.path.join(ROOT, "content", "intranet.json"))
    header, footer = read("partials/header.html"), read("partials/footer.html")
    english_header, english_footer = read("partials/header-en.html"), read("partials/footer-en.html")
    accounts = load_json(os.path.join(ROOT, "content/reseaux.json")).get("comptes") or []
    footer = footer.replace("<!-- comptes-unite -->", social_links(accounts))
    english_footer = english_footer.replace("<!-- comptes-unite -->", social_links(accounts, english=True))
    stops = reading_footers(header, footer)
    english_stops = reading_footers(english_header, english_footer, english=True)
    english_for = {fr: en for en, fr in ENGLISH_PAGES.items()}
    pages = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, "*.html")))
    real = [p for p in pages if 'http-equiv="refresh"' not in read(p) and "<main" in read(p)]
    questions = load_json(os.path.join(ROOT, "content", "questions-equipes.json"))
    questions_en = load_json(os.path.join(ROOT, "content", "questions-equipes-en.json"))
    organisation = load_json(os.path.join(ROOT, "content", "organisation.json"))
    theses = theses_data(members, registry)
    # Render doctoral status from the same notices as the two figures; keep the editorial profile.
    by_member = {m["id"]: m for m in members}
    notices = (theses or {}).get("theses", [])
    enrolled = {t["membre"] for t in notices if t["statut"] == "en cours"}
    for t in notices:
        m = by_member.get(t["membre"])
        if not m:
            continue
        if t["statut"] == "soutenue" and m["categorie"] in ("doctorant", "doctorat-annonce") and m["id"] not in enrolled:
            m.update(categorie="these-soutenue", doc=False)
        elif t["statut"] == "en cours" and m["categorie"] == "doctorat-annonce":
            m.update(categorie="doctorant", doc=True, these_url=t["url"], fonction="Thèse : " + t["titre"],
                     direction_these=", ".join(d[0] for d in t["directeurs"]))
    funding_news = [item for item in news if is_funding(item)]
    news = [item for item in news if not is_funding(item)]
    team_copy = load_json(os.path.join(ROOT, "content/teams-en.json"))
    catalogue, profiles = load_catalogue(members)
    # Display spellings are applied after identity resolution, without linking additional authors.
    for article in catalogue["articles"]:
        for byline in article["auteurs"]:
            byline[0] = quality.SPELLINGS.normalize(byline[0])
    articles = publication_html.public_articles(catalogue)
    sources = focus.sources(articles)
    settings = load_json(os.path.join(ROOT, "content/science-ouverte.json"))["science"]
    resources = open_science.select(teams, sources, news, settings)
    unit_papers = [a for a in articles if a["unite"]]
    years = publication_html.by_year(articles)
    today = datetime.now(ZoneInfo("Europe/Paris")).date().isoformat()
    briefs = bulletins.automatic(news, articles, theses, agenda_sessions(), today)
    stream = sorted(news + briefs, key=lambda n: (n["date"], n["id"]), reverse=True)
    os.makedirs(os.path.join(ROOT, "assets/actualites"), exist_ok=True)
    sprite = read("assets/img/navigation.svg")
    for category in {n["categorie"] for n in stream + funding_news}:
        path, svg = bulletins.visual(category, sprite)
        write(path, svg)
        for n in stream + funding_news:
            if n["categorie"] == category:
                n.update(category_image=path, category_key=path.split("/")[-1][:-4])
    translated = list(english_news(news))
    stream_en = list(english_news(stream))
    for page in ("publications.html", "publications-en.html"):
        METADATA.graph[page] = [seo.article(a) for a in unit_papers[:20]]
    english_teams = [dict(t, titre=team_copy[str(t["num"])]["title"]) for t in teams]
    staff = figures.counts(members, theses)
    dates = dict(annuaire=figures.source_date(), theses=(theses or {}).get('mis_a_jour', ''),
                 publications=catalogue.get('mis_a_jour', ''))
    totals = dict(teams=len(teams), people=staff['actuel'], degree=staff['doctorant'],
                  book=sum(bool(a['unite']) for a in articles))
    scopes = {lang: json.loads(read(f'content/reseau-{lang}.json'))['effectif'] for lang in ('fr', 'en')}
    home.still_art(write)

    def homepage(items, english=False):
        card = lambda n: news_cards([n], english=english, wrap=False)
        lang = 'en' if english else 'fr'
        labels = json.loads(read(f'content/accueil-{lang}.json'))
        blocks = home.render(items, articles, lambda src, alt: picture(src, alt, responsive=True), card, write, labels, english)
        blocks['figures:' + lang] = figures.homepage(labels, totals, dates, section_icon, english)
        key = 'equipes:accueil:en' if english else 'equipes:accueil'
        blocks[key] = team_features(english_teams if english else teams, members, questions_en if english else questions,
                                    english=english, summaries_en=team_copy, news=news, topics=home.sky_topics(labels))
        return blocks

    def reports(items, english=False):
        # The agenda and the research selection have their own places on the page.
        return news_cards([n for n in items if not n.get("evenement")
                           and n["categorie"] not in ("Résultats", "Results")], english=english)

    blocks = {
        **homepage(news), **homepage(translated, True),
        "unit:teams": en.labels(team_features(english_teams, members, questions_en, english=True, link_profiles=True), en.ROLES),
        "unit:direction": en.labels(organisation_profiles(organisation["direction"], members), en.ROLES),
        "unit:missions": en.labels(organisation_profiles(organisation["missions"], members), en.ROLES),
        "sites:en": en.labels(implantations(members), en.SITES),
        "phd:agenda": seminar_programme(True, True),
        "phd:list": english_register(theses),
        "phd:timeline": en.timeline(theses),
        "phd:hdr": en.mark_titles(en.labels(hdr_tree(members, english_teams, theses, member_notices), en.HDR)),
        **participation(),
        "catalogue:count": f'<strong class="pubx-status-n">{len(unit_papers)}</strong> publications',
        "catalogue:fr": publication_html.references(unit_papers[:20], False),
        "catalogue:en": publication_html.references(unit_papers[:20], True),
        "archives:fr": publication_html.year_menu(years, False),
        "archives:en": publication_html.year_menu(years, True),
        "appels:archives": news_list(funding_news),
        "appels:en": funding_calls(english=True),
        "candidature:en": read("partials/candidature-en.html").strip(),
        "people:en": english_people(members, teams, profiles, scopes["en"]),
        "seminars:programme": seminar_programme(),
        "seminaires:programme": seminar_programme(False),
        "theses:agenda": seminar_programme(False, True),
        "papers:fr": recent_papers(catalogue),
        "papers:en": recent_papers(catalogue, english=True),
        "appels:liste": funding_calls(),
        "fil:modele:en": read("partials/fil-actualites-en.html").strip(),
        "fil:modele": read("partials/fil-actualites.html").strip(),
        "agenda": read("partials/agenda.html").strip(),
        "candidature:formulaire": read("partials/candidature.html").strip(),
        "don:equipes": "\n".join(
            '<option>Équipe %d — %s</option>' % (t["num"], esc(t["titre"])) for t in teams
        ),
        "unite:direction": organisation_profiles(organisation["direction"], members),
        "unite:missions": organisation_profiles(organisation["missions"], members),
        "equipes:liste:en": team_features(english_teams, members, questions_en, english=True, summaries_en=team_copy, news=news),
        "equipes:unite": team_features(teams, members, questions, link_profiles=True),
        "equipes:liste": cards_list(teams, members),
        "annuaire": directory(members, teams), "annuaire:total": str(len(members)),
        "annuaire:actuels": str(staff["actuel"]),
        "annuaire:doctorants": (f'{staff["doctorant"]} doctorants recensés par l’unité. '
                                 f'Parmi eux, {staff["matched"]} sont identifiés comme'),
        "implantations": implantations(members),
        "next:fr": next_event(),
        "next:en": next_event(english=True),
        "news:fr": reports(news),
        "news:en": reports(translated, english=True),
        "news:filters:en": news_filters(stream_en, english=True),
        "news:archive:en": news_list(stream_en, english=True),
        "news:feed:en": "".join(feed_article(n, english=True) for n in translated),
        "actualites:liste": news_list(stream), "actualites:filtres": news_filters(stream), "actualites:accueil":
            "".join(feed_article(dict(n, texte=summary(n))) for n in news),
        "rejoindre:archives": jobs.archive(job_rows, False),
        "join:archives": jobs.archive(job_rows, True),
        "rejoindre:stages": jobs.openings(job_rows, internships=True),
        "join:jobs": jobs.openings(job_rows, english=True),
        "join:internships": jobs.openings(job_rows, internships=True, english=True),
        "seminaires:liste": events(news), "rejoindre:offres": jobs.openings(job_rows), "intranet": intranet_block(intranet),
        "theses:registre": en.mark_titles(theses_registry(theses)), "theses:hdr": en.mark_titles(hdr_tree(members, teams, theses, member_notices)),
    }
    faq = load_json(os.path.join(ROOT, "content/dons.json"))["faq"]
    sponsors = load_json(os.path.join(ROOT, "content/mecenes.json")).get("mecenes") or []
    for page, suffix in (("soutenir.html", "fr"), ("support.html", "en")):
        markup, node = giving.questions(faq, suffix == "en")
        METADATA.graph[page] = [node]
        blocks["faq:" + suffix] = markup
        blocks["mecenes:" + suffix] = giving.patrons(sponsors, suffix == "en")
    blocks["don:equipes:en"] = "\n".join(
        f'<option value="Équipe {t["num"]} — {esc(t["titre"])}">Team {t["num"]} — {esc(team_copy[str(t["num"])]["title"])}</option>'
        for t in teams)
    feeds = {t["num"]: recent(catalogue, t["num"]) for t in teams}
    for t in teams:
        n = t["num"]
        def scene(en):
            return team_media.figure(team_media.visual(t, 'scene_equipe', news, en), picture, en, where='scene')
        question_fr = team_media.question(t, questions.get(str(n)), t.get('resume'), news, picture)
        question_en = team_media.question(t, questions_en.get(str(n)), team_copy[str(n)].get('summary'), news, picture, True)
        blocks[f"team-{n}:en"] = english_team(t, team_copy[str(n)], members, catalogue, translated, job_rows, question_en, scene(True))
        blocks[f"equipe-{n}:recrutement"] = team_recruitment(job_rows, n, False)
        blocks["membres:equipe-%d" % n] = scene(False) + team_members(members, n)
        blocks["axes:equipe-%d" % n] = axes_block(t, members)
        blocks["equipe-%d:vie" % n] = team_life(t, news)
        blocks[f"equipe-{n}:financements"] = team_funding(t)
        flux = feeds[n]
        feed_articles = sorted(flux.get("articles", []), key=lambda article: article.get("date", ""), reverse=True)
        reperes = ['<article><time datetime="%s"></time><h3>%s</h3><p>%s</p><a href="%s">Voir la publication</a></article>'
                   % (esc(article["date"]), esc(article["titre"]), esc(article.get("revue")), esc(article["lien"]))
                   for article in feed_articles if re.fullmatch(r"\d{4}-\d{2}-\d{2}", article.get("date", ""))]
        blocks["equipe-%d:fil-publications" % n] = '<template id="fil-publications">%s</template>' % "".join(reperes[:3])
        blocks["equipe-%d:entete" % n] = team_hero(t, members) + question_fr
        blocks["equipe-%d:presentation" % n] = md(t.get("presentation", ""), "lead-p", t.get("illustrations", []))
        blocks["equipe-%d:encart" % n] = team_aside(t, members)
        blocks["equipe-%d:onglets" % n] = team_tabs(t, read("equipe-%d.html" % n))
        blocks["equipe-%d:phares" % n] = featured(t)
    changed, index, sitemap, used = [], [], [], set()
    build_jobs(job_rows, header, footer, False, sitemap, index)
    build_jobs(job_rows, english_header, english_footer, True, sitemap, index)
    member_sections.attach(members, news, sources)
    write("assets/data/sources-focus.json", json.dumps(sources, ensure_ascii=False, separators=(',', ':')))
    build_stories(stream, header, footer, False, sitemap, index, sources)
    build_stories(stream_en, english_header, english_footer, True, sitemap, index, sources)
    os.makedirs(os.path.join(ROOT, "publications"), exist_ok=True)
    publication_pages(articles, header, footer, False, sitemap, index)
    publication_pages(articles, english_header, english_footer, True, sitemap, index)
    build_archives(years, header, footer, False, sitemap, changed)
    build_archives(years, english_header, english_footer, True, sitemap, changed)
    for year, papers in years.items():
        for english in (False, True):
            label = publication_html.year_label(year, english)
            index.append({"u": publication_html.archive_path(year, english), "lang": "en" if english else "fr",
                          "t": ("Research publications" if english else "Publications scientifiques") + " · " + label,
                          "h": [label], "x": " ".join(p["titre"] for p in papers)[:6000]})
    for old in glob.glob(os.path.join(ROOT, "publications", "*.html")):
        filename = os.path.basename(old)
        if re.fullmatch(r"(?:[0-9]{4}|nd)(?:-en)?[.]html", filename) and "publications/" + filename not in sitemap:
            os.remove(old)
    for filename, data in (("publications", catalogue), ("publications-recentes", feeds)):
        path = f"assets/data/{filename}.json"
        if write(path, json.dumps(data, ensure_ascii=False, separators=(",", ":"))):
            changed.append(path)
    directory_data = members_data(members, teams, theses)
    for english, items, head, foot in ((False, news, header, footer), (True, translated, english_header, english_footer)):
        lang = "en" if english else "fr"
        path, other = open_science.PAGES[english], open_science.PAGES[not english]
        body, results = open_science.page(resources, settings, english)
        suffix = '_en' if english else ''
        title, note = settings['titre' + suffix], settings['intro' + suffix]
        blocks["science:" + lang] = open_science.link(path, title + ' →') if body else ''
        if body:
            METADATA.pair(*open_science.PAGES)
            extra = '<link rel="stylesheet" href="assets/css/publications.css">\n'
            write(path, document(path, other, title + " | UMR-S 1144", note, body, head, foot, english, extra=extra, kind="website"))
            sitemap.append(path)
            index.append(dict(u=path, lang=lang, t=title, k='ressources', id='open-science', h=[title], x=note))
            index.extend(results)
        elif os.path.isfile(os.path.join(ROOT, path)):
            os.remove(os.path.join(ROOT, path))
        blocks["effectif:" + lang], blocks["effectif:filtres:" + lang] = figures.directory(staff, scopes[lang], dates, english)
        blocks["reseau:" + lang] = network.directory(items, sources, articles, members, mailto, focus.match, english)
        title, note, body = network.catalogue(directory_data, articles, english)
        path, other = network.PAGES[english], network.PAGES[not english]
        METADATA.pair(*network.PAGES)
        extra = '<link rel="stylesheet" href="assets/css/membres.css">\n'
        write(path, document(path, other, title + " | UMR-S 1144", note, body, head, foot, english, extra=extra, kind="website"))
        sitemap.append(path)
        index.append({"u": path, "lang": lang, "t": title, "h": [title], "x": note})
    for key in ("equipes", "sites", "articles_cosignes", "articles_membres"):
        blocks["effectif:" + key] = str(directory_data["totaux"][key])
    os.makedirs(os.path.join(ROOT, "membres"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "people"), exist_ok=True)
    for old in glob.glob(os.path.join(ROOT, "people", "*.html")):
        if os.path.basename(old)[:-5] not in by_member:
            os.remove(old)
    wanted = set()
    for m in members:
        METADATA.pair(member_url(m), profile_en(m))
        if write(profile_en(m), english_profile(m, team_copy, profiles[m["id"]], english_header, english_footer)):
            changed.append(profile_en(m))
        sitemap.append(profile_en(m))
        wanted.add(m["id"] + ".html")
        if write(member_url(m), member_page(m, teams, members, profiles[m["id"]], header, stops["membres/"])):
            changed.append(member_url(m))
    # Keep inbound links from the former spelling working without indexing a second profile.
    for old, new in (("karim-farid", "karim-fard"), ("alexandra-derreux", "alexandra-dereux")):
        if new not in by_member or old in by_member:
            continue
        wanted.add(old + ".html")
        name = esc(by_member[new]["nom_complet"])
        redirect = (f'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>{name}</title>'
                    f'<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url={new}.html">'
                    f'<link rel="canonical" href="{new}.html"></head><body><a href="{new}.html">{name}</a></body></html>\n')
        if write(f"membres/{old}.html", redirect):
            changed.append(f"membres/{old}.html")
    for stale in sorted(set(os.listdir(os.path.join(ROOT, "membres"))) - wanted):
        if stale.endswith(".html"):
            os.remove(os.path.join(ROOT, "membres", stale))
            changed.append("removed membres/" + stale)
    search_templates = {}
    for page in real:
        s = read(page)
        if page in ENGLISH_PAGES:
            nav = english_header.replace('href="index.html" lang="fr"', 'href="%s" lang="fr"' % ENGLISH_PAGES[page])
            s = inject_partials(page, s, nav, english_stops.get(page, english_footer))
        else:
            nav = header.replace('href="en.html" lang="en"', 'href="%s" lang="en"' % english_for.get(page, "en.html"))
            s = inject_partials(page, s, nav, stops.get(page, footer))
        for name, content in blocks.items():
            if "<!-- %s:debut" % name in s:
                s = fill(page, s, name, content)
                used.add(name)
        if page in {"search.html", "recherche.html"}:
            search_templates[page] = s
            continue
        if write(page, s):
            changed.append(page)
        if page in NOT_IN_SITEMAP or 'name="robots" content="noindex"' in s:
            continue
        sitemap.append(page)
        if page in NOT_IN_SEARCH:
            continue
        s = read(page)
        title = re.search(r"<title>(.*?)</title>", s).group(1)
        heads, text = page_text(s)
        index.append({"u": page, "lang": "en" if page in ENGLISH_PAGES else "fr", "t": html.unescape(title.replace(" | UMR-S 1144", "")), "h": heads[:25], "x": text[:6000]})
    for m in members:
        index.append({"u": member_url(m), "en": profile_en(m),
                      "role": " · ".join(filter(None, [grade_en(m), ROLE_EN[english_role(m)],
                               "Team " + m["equipe"] if m["equipe"] else "", team_copy.get(m["equipe"], {}).get("title"),
                               m["site"], member_sections.biography(m, True)])), "t": m["nom_complet"], "h": ["Membres"],
                      "x": " ".join(filter(None, [m["grade"], m["grade"].replace("-", "") if "-" in m["grade"] else "", m.get("libelle_grade") or GRADES.get(m["grade"], ""), CATEGORIES.get(m["categorie"], ""),
                                                  m["fonction"], "Équipe " + m["equipe"] if m["equipe"] else "", m["site"]]))})
    os.makedirs(os.path.join(ROOT, "assets", "data"), exist_ok=True)
    for row in index:
        for key in ("t", "x", "role"):
            if row.get(key):
                row[key] = quality.SPELLINGS.normalize(row[key])
    guide = expertise.enrich(index, articles, teams, members, stream, read, text_of, member_sections.biography)
    write("assets/data/pistes.json", json.dumps(guide, ensure_ascii=False, separators=(",", ":")))
    METADATA.pair(*expertise.TITLE_PATHS)
    for english, head, foot in ((False, header, footer), (True, english_header, english_footer)):
        lang = "en" if english else "fr"
        path, other = expertise.TITLE_PATHS[english], expertise.TITLE_PATHS[not english]
        titles = expertise.title_index(index, guide, english)
        if titles:
            title, note, body = titles
            extra = '<link rel="stylesheet" href="assets/css/explorer.css">\n'
            write(path, document(path, other, title + " | UMR-S 1144", note, body, head, foot, english, extra=extra, kind="website"))
            sitemap.append(path)
            index.append({"u": path, "lang": lang, "k": "publications", "id": "article-index",
                          "eq": [], "t": title, "h": [title], "x": note, "s": []})
        elif os.path.isfile(os.path.join(ROOT, path)):
            # Like the annual archives, only these two generated pages can disappear.
            os.remove(os.path.join(ROOT, path))
        expertise.compressed_index(ROOT, lang, index)
    for page, template in search_templates.items():
        for key, block in expertise.controls(guide, page in ENGLISH_PAGES).items():
            template = fill(page, template, key, block)
        listing = static_search_index(index, page in ENGLISH_PAGES)
        if write(page, fill(page, template, "index-site", listing)):
            changed.append(page)
    if write(os.path.join("assets", "data", "recherche.json"), json.dumps(index, ensure_ascii=False, separators=(",", ":"))):
        changed.append("assets/data/recherche.json")
    if theses and write(os.path.join("assets", "data", "theses.json"), json.dumps(theses, ensure_ascii=False, separators=(",", ":"))):
        changed.append("assets/data/theses.json")
    # read by the explorer of membres.html (reuses the theses computed above for the supervisions)
    if write(os.path.join("assets", "data", "membres.json"), json.dumps(directory_data, ensure_ascii=False, separators=(",", ":"))):
        changed.append("assets/data/membres.json")
    xml = METADATA.sitemap(sitemap + [member_url(m) for m in members], write)
    if write("sitemap.xml", xml):
        changed.append("sitemap.xml")
    missing = [b for b in blocks if b not in used and not b.startswith(("equipes:", "annuaire:doctorants"))]
    if missing:
        raise ContentError("blocs sans page : %s" % ", ".join(missing))
    print("pages: %d | member pages: %d | teams: %d | news: %d | funding notices: %d | sitemap: %d | search entries: %d"
          % (len(real), len(members), len(teams), len(news), len(funding_news), len(sitemap) + len(members), len(index)))
    print("changed:", ", ".join(changed) if changed else "nothing")


def main():
    try:
        build()
    except ContentError as e:
        print("ERREUR DE CONTENU : %s" % e, file=sys.stderr)
        print("Rien n'a été publié ; corriger le contenu dans /admin ou dans le fichier indiqué.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
