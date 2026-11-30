"""Step 2 of the featured publications (one-off, run on a computer, never in CI).

Reads .reports/publications_phares_candidats.json (scripts/candidats_publications_phares.py), applies the
selection rule, then for each selected article reads the full text on Europe PMC (PMC open access XML):
  - licence as stated in the article itself (<permissions><license>), not only the aggregator field;
  - abstract, verbatim (sections kept), in its original language;
  - figures with label and caption; figures whose caption says 'reproduced/adapted ... with permission'
    or 'from ref.' are excluded; the graphical abstract is preferred, otherwise Figure 1.
Downloads the chosen figure into .reports/phares/ (copied into the site only after visual check).

Selection rule (per team): reusable (Creative Commons + PMC), not in EXCLUDE, at most one article per
journal, highest OpenAlex 2-year mean citedness of the journal first, ties broken by the most recent year.
Usage (repo root): python -I -X utf8 scripts/preparer_publications_phares.py
"""
import json
import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REP = os.path.join(ROOT, ".reports")
OUT = os.path.join(REP, "phares")
UA = {"User-Agent": "umrs1144-site-build/1.0"}
PER_TEAM = 3
EXCLUDE = {"PMC12039941": "enseignement (classe inversée), hors thématique de recherche"}
FIGURE_OVERRIDE = {           # pmcid -> figure id, chosen after visual check (Figure 1 unreadable or not the key result)
    "PMC8877131": "pharmaceuticals-15-00133-f003",   # ROC curves (main result) instead of raw melt curves
    "PMC10459442": "pharmaceutics-15-02129-f004",    # observed vs predicted in volunteers instead of the TMDD sketch
    "PMC9657028": "ijms-23-12754-f007",              # whole-body PBPK model instead of the 2-compartment sketch
}
XLINK = "{http://www.w3.org/1999/xlink}href"
PERMISSION = re.compile(r"(reproduced|adapted|reprinted|modified)\s+(from|with)|with permission|copyright", re.I)


def fetch(url, binary=False):
    for k in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read()
                return data if binary else data.decode("utf-8")
        except Exception:
            if k == 2:
                raise
            time.sleep(3)


def text(el):
    return re.sub(r"\s+", " ", "".join(el.itertext())).strip() if el is not None else ""


def select(rows):
    chosen = {}
    for team in sorted({r["equipe"] for r in rows}):
        pool = [r for r in rows if r["equipe"] == team and r["reutilisable"] == "oui" and r["pmcid"] not in EXCLUDE]
        pool.sort(key=lambda r: (-(r["metrique_openalex_2ans"] or 0), -int(r["annee"] or 0)))
        picked, journals = [], set()
        for r in pool:
            j = r["revue"].lower()
            if j in journals:
                continue
            picked.append(r)
            journals.add(j)
            if len(picked) == PER_TEAM:
                break
        chosen[team] = picked
    return chosen


def abstract_md(root):
    """Abstract verbatim; structured abstracts keep their section titles in bold."""
    out = []
    for ab in root.iter("abstract"):
        if ab.get("abstract-type") in ("graphical", "teaser", "short", "summary"):
            continue
        secs = ab.findall("sec")
        if secs:
            for s in secs:
                title = text(s.find("title"))
                body = " ".join(text(p) for p in s.findall("p"))
                out.append(("**%s** %s" % (title.rstrip(":."), body)) if title else body)
        else:
            out += [text(p) for p in ab.findall("p")] or [text(ab)]
        break
    return "\n\n".join(x for x in out if x)


def main():
    rows = json.load(open(os.path.join(REP, "publications_phares_candidats.json"), encoding="utf-8"))
    chosen = select(rows)
    os.makedirs(OUT, exist_ok=True)
    result = {}
    for team, arts in chosen.items():
        result[team] = []
        for r in arts:
            pmc = r["pmcid"]
            # PMC Open Access subset on AWS (official NCBI open data): latest version of the article (JATS XML)
            listing = fetch("https://pmc-oa-opendata.s3.amazonaws.com/?list-type=2&prefix=%s." % pmc)
            keys = re.findall(r"<Key>([^<]+)</Key>", listing)
            versions = sorted({k.split("/")[0] for k in keys}, key=lambda v: int(v.split(".")[-1]))
            if not versions:
                print("équipe %s %s : absent du sous-ensemble Open Access de PMC, écarté" % (team, pmc))
                continue
            root = ET.fromstring(fetch("https://pmc-oa-opendata.s3.amazonaws.com/%s/%s.xml" % (versions[-1], versions[-1])))
            lic = root.find(".//permissions/license")
            lic_text = text(lic)
            lic_url = ""
            if lic is not None:                       # <ali:license_ref>, xlink:href, or a URL in the licence text
                for el in lic.iter():
                    if el.tag.endswith("license_ref") and (el.text or "").strip():
                        lic_url = el.text.strip()
                lic_url = lic_url or lic.get(XLINK) or ""
                if not lic_url:
                    m = re.search(r"https?://creativecommons\.org/[^\s)<\]]+", lic_text)
                    lic_url = m.group(0).rstrip(".") if m else ""
            figs = []
            for f in root.iter("fig"):
                g = f.find(".//graphic")
                if g is None:
                    continue
                cap = text(f.find("caption"))
                figs.append({"id": f.get("id"), "label": text(f.find("label")), "caption": cap, "href": g.get(XLINK),
                             "permission_flag": bool(PERMISSION.search(cap))})
            graphical = [f for f in figs if re.search(r"graphical abstract", f["label"] + " " + f["caption"], re.I)]
            usable = [f for f in figs if not f["permission_flag"]]
            fig = None
            if pmc in FIGURE_OVERRIDE:
                fig = next(f for f in figs if f["id"] == FIGURE_OVERRIDE[pmc])
            elif graphical and not graphical[0]["permission_flag"]:
                fig = graphical[0]
            elif usable:
                fig = usable[0]
            local = ""
            if fig:
                base = fig["href"].rsplit(".", 1)[0]
                hits = [k for k in keys if k.startswith(versions[-1] + "/") and k.split("/")[-1].rsplit(".", 1)[0] == base]
                if hits:
                    ext = hits[0].rsplit(".", 1)[-1].lower()
                    local = os.path.join(OUT, "equipe-%s-%s.%s" % (team, pmc, ext))
                    open(local, "wb").write(fetch("https://pmc-oa-opendata.s3.amazonaws.com/" + hits[0], binary=True))
            result[team].append(dict(r, licence_url=lic_url, licence_texte=lic_text[:400], resume_verbatim=abstract_md(root),
                                     figures=figs, figure=fig, figure_locale=local))
            print("équipe %s %s | %s | lic=%s | figs=%d (perm-flag %d) | choisie=%s %s | %s" % (
                team, pmc, r["revue"][:30], lic_url or "?", len(figs), sum(f["permission_flag"] for f in figs),
                fig and fig["label"], "(graphical)" if fig in graphical else "", os.path.basename(local) or "NON TÉLÉCHARGÉE"))
    json.dump(result, open(os.path.join(OUT, "selection.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
