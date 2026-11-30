"""Step 3 of the featured publications (one-off, run on a computer after the figures were checked by eye).

Selection (per team, from .reports/publications_phares_candidats.json):
  the 3 articles of the journals with the highest OpenAlex 2-year mean citedness, at most one per journal,
  ties broken by the most recent year, articles in EXCLUDE left out. The licence does NOT decide the
  selection, it decides how the article is shown:
  - Creative Commons with a checked figure (.reports/phares/selection.json): key figure + verbatim abstract;
  - Creative Commons without a usable figure: illustrated card + verbatim abstract;
  - publisher's licence: illustrated card + a short French description written from the abstract
    (DESCRIPTIONS below, labelled as such on the site) + links to the article; nothing of the article
    (figure, page screenshot, abstract text) is reproduced.
Writes 'publications_phares' in content/equipes/equipe-N.json (then editable in /admin) and copies the
figures into assets/img/publications/.
Usage (repo root): python -I -X utf8 scripts/importer_publications_phares.py
"""
import json
import os
import re

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REP = os.path.join(ROOT, ".reports")
IMG_DIR = os.path.join(ROOT, "assets", "img", "publications")
PER_TEAM = 3
EXCLUDE = {}                                     # pmid -> reason
EXCLUDE_TITLES = ("Inverted Classroom",)          # teaching article (JMIR Med Educ 2025), outside the research themes
# Licence checked on the publisher record when the article is not in PMC (Crossref, version of record).
LICENCE_EXTRA = {"41730490": "https://creativecommons.org/licenses/by/4.0/"}   # Environmental Research 2026

# Descriptions written in French from each article's own abstract (figures checked against it).
DESCRIPTIONS = {
    "33549912": (  # Sleep Medicine Reviews 2021
        "Méta-analyse de 25 jeux de données (plus de 45 000 jeunes, âge moyen d'environ 17 ans) : les troubles "
        "du sommeil, quelle que soit leur définition, sont associés à un risque accru d'apparition d'un trouble "
        "de l'humeur ou d'un trouble psychotique à l'adolescence et au début de l'âge adulte (odds ratio 1,88). "
        "L'association est la plus forte pour les troubles du sommeil répondant aux critères diagnostiques "
        "(odds ratio 2,53).\n\nLes auteurs plaident pour des stratégies de dépistage partagées et pour davantage "
        "d'études prospectives des rythmes veille-sommeil chez les jeunes."),
    "39490983": (  # Kidney International 2025
        "Revue narrative sur la cristallurie à l'amoxicilline et la néphropathie cristalline qu'elle peut "
        "provoquer, plus fréquentes qu'on ne le pensait chez les patients recevant de fortes doses "
        "d'amoxicilline intraveineuse (150 mg/kg par jour ou plus). La prévalence de la cristallurie varie de "
        "24 à 41 % selon les études.\n\nLes auteurs détaillent le diagnostic (cristaux d'amoxicilline "
        "trihydratée dans les urines), les facteurs de risque et la prise en charge : réduction ou arrêt de "
        "l'amoxicilline et remplissage vasculaire. La fonction rénale récupère en général rapidement, mais une "
        "épuration extrarénale est nécessaire chez 10 à 40 % des patients atteints de néphropathie."),
    "33549730": (  # Pharmacological Research 2021
        "Revue sur le rôle des barrières cérébrales (barrière hémato-encéphalique et barrière sang-liquide "
        "cérébrospinal) dans la pharmacocinétique cérébrale du lithium, régulateur de l'humeur de référence "
        "dans le trouble bipolaire. Plus de la moitié des patients ne répondent pas ou seulement partiellement "
        "au lithium malgré des concentrations sériques dans la zone thérapeutique, et la spectroscopie par "
        "résonance magnétique montre une distribution cérébrale hétérogène, pas toujours corrélée aux "
        "concentrations sériques.\n\nLes auteurs examinent comment le passage du lithium à travers ces "
        "barrières, et ses propres effets sur elles, pourraient expliquer la variabilité de la réponse."),
    "38267188": (  # The Lancet Neurology 2024 (ACTIMIS)
        "Essai randomisé en double aveugle contre placebo (phases 1b et 2a, 26 centres dans six pays européens) "
        "évaluant le glenzocimab, fragment d'anticorps qui inhibe la glycoprotéine VI plaquettaire, associé à "
        "l'altéplase avec ou sans thrombectomie dans l'accident vasculaire cérébral ischémique aigu.\n\n"
        "La dose de 1000 mg a été bien tolérée. En phase 2a, aucune hémorragie intracrânienne symptomatique "
        "n'est survenue sous glenzocimab, contre 5 patients (10 %) sous placebo, et la mortalité toutes causes "
        "était plus faible (7 % contre 21 %). Ces résultats justifient la poursuite de l'évaluation de cette approche."),
    "36084847": (  # Neuroscience & Biobehavioral Reviews 2022
        "Mini-revue de 29 études sur le lien entre les mutations du gène GBA1, qui code la glucocérébrosidase "
        "lysosomale, et la démence à corps de Lewy : l'association est forte (odds ratio 8,28).\n\nLes porteurs "
        "présentent un tableau plus sévère : début plus précoce, atteintes motrices et cognitives plus marquées, "
        "hallucinations visuelles et troubles du comportement en sommeil paradoxal plus fréquents. Aucune "
        "recommandation thérapeutique n'existe encore et les essais ciblant la glucocérébrosidase débutent ; "
        "les auteurs soulignent le petit nombre d'études disponibles."),
}
HEADINGS = ("Background", "Methods", "Results", "Conclusions", "Findings", "Interpretation", "Funding",
            "Importance", "Objective", "Evidence review", "Conclusions and relevance")


def licence_label(url):
    """https://creativecommons.org/licenses/by-nc-nd/4.0/ -> 'CC BY-NC-ND 4.0'."""
    m = re.search(r"licenses/([a-z-]+)/(\d\.\d)", url or "")
    return "CC %s %s" % (m.group(1).upper(), m.group(2)) if m else ""


def short_authors(full):
    first = (full.split(",")[0] or "").strip()
    surname = first.rsplit(" ", 1)[0] if " " in first else first
    return surname + (" et al." if "," in full else "")


def structured(text):
    """'BackgroundSudden ... MethodsWe ...' (Europe PMC flattening) -> '**Background** Sudden ...' paragraphs."""
    pat = r"(%s)(?=[A-Z])" % "|".join(sorted(map(re.escape, HEADINGS), key=len, reverse=True))
    out = re.sub(pat, lambda m: "\n\n**%s** " % m.group(1), text).strip()
    return out


def select(rows):
    chosen = {}
    for team in sorted({r["equipe"] for r in rows}):
        pool = [r for r in rows if r["equipe"] == team and r["pmid"] not in EXCLUDE
                and not any(k in r["titre"] for k in EXCLUDE_TITLES)
                and (r["resume"].strip() or r["pmid"] in DESCRIPTIONS)]   # commentary without abstract: nothing to show
        pool.sort(key=lambda r: (-(r["metrique_openalex_2ans"] or 0), -int(r["annee"] or 0)))
        picked, journals = [], set()
        for r in pool:
            if r["revue"].lower() in journals:
                continue
            picked.append(r)
            journals.add(r["revue"].lower())
            if len(picked) == PER_TEAM:
                break
        chosen[team] = picked
    return chosen


def main():
    rows = json.load(open(os.path.join(REP, "publications_phares_candidats.json"), encoding="utf-8"))
    prepared = {}
    for arts in json.load(open(os.path.join(REP, "phares", "selection.json"), encoding="utf-8")).values():
        for a in arts:
            prepared[a["pmcid"]] = a
    os.makedirs(IMG_DIR, exist_ok=True)
    for team, arts in select(rows).items():
        entries = []
        for r in arts:
            prep = prepared.get(r["pmcid"]) if r["pmcid"] else None
            lic_url = (prep or {}).get("licence_url") or LICENCE_EXTRA.get(r["pmid"], "")
            is_cc = "creativecommons.org" in lic_url
            e = {
                "titre": r["titre"], "auteurs": r["auteurs"], "auteurs_courts": short_authors(r["auteurs"]),
                "revue": r["revue"], "annee": int(r["annee"]),
                "lien": "https://doi.org/" + r["doi"] if r.get("doi") else "https://pubmed.ncbi.nlm.nih.gov/%s/" % r["pmid"],
                "pmid": r.get("pmid", ""), "langue": "en", "acces": "ouvert" if is_cc else "editeur",
                "resume": "", "description": "", "licence": licence_label(lic_url) if is_cc else "",
                "licence_url": lic_url if is_cc else "", "figure": "", "figure_label": "", "figure_alt": "",
            }
            if is_cc:
                e["resume"] = (prep or {}).get("resume_verbatim") or structured(r["resume"])
                src = (prep or {}).get("figure_locale") or ""
                if src and os.path.exists(src) and prep.get("figure"):
                    im = Image.open(src).convert("RGB")
                    im.thumbnail((1100, 1100), Image.LANCZOS)
                    base = "assets/img/publications/equipe-%s-%s" % (team, r["pmcid"].lower())
                    im.save(os.path.join(ROOT, base + ".jpg"), quality=90, optimize=True, progressive=True)
                    im.save(os.path.join(ROOT, base + ".webp"), quality=90, method=6)
                    e["figure"] = base + ".jpg"
                    e["figure_label"] = prep["figure"]["label"].rstrip(".")
                    e["figure_alt"] = "%s de l'article : %s" % (e["figure_label"], prep["figure"]["caption"][:220].rstrip())
            else:
                if r["pmid"] not in DESCRIPTIONS:
                    raise SystemExit("Description manquante pour PMID %s (%s) : à rédiger d'après le résumé." % (r["pmid"], r["titre"]))
                e["description"] = DESCRIPTIONS[r["pmid"]]
            entries.append(e)
            print("équipe %s | %-7s | %-28s | %s" % (team, e["acces"], r["revue"][:28],
                  "figure" if e["figure"] else ("résumé verbatim + carte" if e["resume"] else "description + carte")))
        p = os.path.join(ROOT, "content", "equipes", "equipe-%s.json" % team)
        t = json.load(open(p, encoding="utf-8"))
        t["publications_phares"] = entries
        open(p, "w", encoding="utf-8", newline="\n").write(json.dumps(t, ensure_ascii=False, indent=2) + "\n")
    # figures no longer used
    used = set()
    for n in range(1, 6):
        used |= {os.path.basename(e["figure"])[:-4] for e in json.load(open(os.path.join(ROOT, "content", "equipes", "equipe-%d.json" % n), encoding="utf-8"))["publications_phares"] if e["figure"]}
    for f in os.listdir(IMG_DIR):
        if f.rsplit(".", 1)[0] not in used:
            os.remove(os.path.join(IMG_DIR, f))
            print("supprimé (plus utilisé) :", f)


if __name__ == "__main__":
    main()
