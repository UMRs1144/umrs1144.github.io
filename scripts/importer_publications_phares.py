"""Step 3 of the featured publications (one-off, after the figures were checked by eye).

Reads .reports/phares/selection.json (scripts/preparer_publications_phares.py) and writes, for each team,
the 'publications_phares' list of content/equipes/equipe-N.json; copies each checked figure into
assets/img/publications/ (web size, JPEG + WebP). The list can then be edited in /admin.

  SKIP_FIGURE: pmcid -> reason, figure not shown (e.g. permission flag, unreadable at web size).
  SKIP_ARTICLE: pmcid -> reason, article not proposed (e.g. no usable figure and no licence).
Usage (repo root): python -I -X utf8 scripts/importer_publications_phares.py
"""
import json
import os
import re

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEL = os.path.join(ROOT, ".reports", "phares", "selection.json")
IMG_DIR = os.path.join(ROOT, "assets", "img", "publications")
SKIP_FIGURE = {}
SKIP_ARTICLE = {}


def licence_label(url):
    """https://creativecommons.org/licenses/by-nc-nd/4.0/ -> 'CC BY-NC-ND 4.0'."""
    m = re.search(r"licenses/([a-z-]+)/(\d\.\d)", url or "")
    return "CC %s %s" % (m.group(1).upper(), m.group(2)) if m else ""


def short_authors(full):
    first = (full.split(",")[0] or "").strip()
    surname = first.rsplit(" ", 1)[0] if " " in first else first
    return surname + (" et al." if "," in full else "")


def main():
    sel = json.load(open(SEL, encoding="utf-8"))
    os.makedirs(IMG_DIR, exist_ok=True)
    for team, arts in sorted(sel.items()):
        entries = []
        for a in arts:
            pmc = a["pmcid"]
            if pmc in SKIP_ARTICLE:
                print("équipe %s: %s écarté (%s)" % (team, pmc, SKIP_ARTICLE[pmc]))
                continue
            lic_url = a.get("licence_url") or ""
            if not lic_url.startswith("http") or "creativecommons.org" not in lic_url:
                print("équipe %s: %s écarté (licence non Creative Commons dans l'article : %r)" % (team, pmc, lic_url))
                continue
            e = {
                "titre": a["titre"], "auteurs": a["auteurs"], "auteurs_courts": short_authors(a["auteurs"]),
                "revue": a["revue"], "annee": int(a["annee"]), "lien": "https://doi.org/" + a["doi"] if a.get("doi") else
                "https://pmc.ncbi.nlm.nih.gov/articles/%s/" % pmc, "pmid": a.get("pmid", ""), "langue": "en",
                "resume": a["resume_verbatim"], "licence": licence_label(lic_url), "licence_url": lic_url,
                "figure": "", "figure_label": "", "figure_alt": "",
            }
            src = a.get("figure_locale") or ""
            if src and os.path.exists(src) and pmc not in SKIP_FIGURE and a.get("figure"):
                im = Image.open(src).convert("RGB")
                im.thumbnail((1100, 1100), Image.LANCZOS)
                base = "assets/img/publications/equipe-%s-%s" % (team, pmc.lower())
                im.save(os.path.join(ROOT, base + ".jpg"), quality=86, optimize=True, progressive=True)
                im.save(os.path.join(ROOT, base + ".webp"), quality=84, method=6)
                e["figure"] = base + ".jpg"
                e["figure_label"] = a["figure"]["label"].rstrip(".")
                e["figure_alt"] = "%s de l'article : %s" % (e["figure_label"], a["figure"]["caption"][:220].rstrip())
            elif pmc in SKIP_FIGURE:
                print("équipe %s: %s sans figure (%s)" % (team, pmc, SKIP_FIGURE[pmc]))
            entries.append(e)
        p = os.path.join(ROOT, "content", "equipes", "equipe-%s.json" % team)
        t = json.load(open(p, encoding="utf-8"))
        t["publications_phares"] = entries
        open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(t, ensure_ascii=False, indent=2) + "\n")
        print("équipe %s: %d publication(s) phare(s), %d avec figure" % (team, len(entries), sum(bool(e["figure"]) for e in entries)))


if __name__ == "__main__":
    main()
