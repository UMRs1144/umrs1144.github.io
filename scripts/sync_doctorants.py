"""Synchronise the doctoral students of the directory with theses.fr (assets/data/theses-unite.json).

Usage:  python scripts/fetch_theses.py   then   python scripts/sync_doctorants.py [--appliquer]
Without --appliquer the script only prints what it would do.

  * every thesis "en cours" in the unit gets a member file (category doctorant) with the thesis title,
    its supervisors and the link to theses.fr; the team is the team of a supervisor who is a member
    of the unit (empty if none is);
  * a member file of category doctorant whose thesis is "soutenue" in the registry is removed
    (the thesis then appears in the defended theses of the page Thèses et soutenances);
  * doctoral students not found in the registry are only listed, never removed automatically;
  * fields edited in /admin (photo, presentation, e-mail, team role...) are kept.
"""
import glob
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
MEMBERS = os.path.join(ROOT, "content", "membres")
REGISTRY = os.path.join(ROOT, "assets", "data", "theses-unite.json")


def tokens(s):
    return unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower().replace("-", " ").split()


def slug(*parts):
    return re.sub(r"[^a-z0-9]+", "-", " ".join(" ".join(tokens(p)) for p in parts)).strip("-")


def same_person(a_prenom, a_nom, b_prenom, b_nom):
    return set(tokens(a_prenom + " " + a_nom)) == set(tokens(b_prenom + " " + b_nom))


def main():
    apply = "--appliquer" in sys.argv
    reg = json.load(open(REGISTRY, encoding="utf-8"))["theses"]
    files = {os.path.basename(p)[:-5]: json.load(open(p, encoding="utf-8")) for p in glob.glob(os.path.join(MEMBERS, "*.json"))}
    staff = [m for m in files.values() if m.get("categorie") != "doctorant"]

    def team_of(d):
        for m in staff:
            fam = tokens(m.get("nom"))
            if set(tokens(d["nom"])) <= set(fam) and tokens(d["prenom"])[:1] and tokens(m.get("prenom"))[:1] \
                    and tokens(d["prenom"])[0][:1] == tokens(m.get("prenom"))[0][:1] and m.get("equipe"):
                return m["equipe"]
        return ""
    created, updated, removed, unknown, no_team = [], [], [], [], []
    for t in reg:
        match = next((k for k, m in files.items() if m.get("categorie") == "doctorant"
                      and same_person(m.get("prenom", ""), m.get("nom", ""), t["prenom"], t["nom"])), None)
        if t["statut"] == "soutenue":
            if match:
                removed.append((match, "thèse soutenue le %s" % t["soutenance"]))
            continue
        team = next((team_of(d) for d in t["directeurs"] if team_of(d)), "")
        entry = dict(files.get(match, {})) if match else {"grade": "", "orcid": "", "site": "", "email": ""}
        entry.update({
            "prenom": t["prenom"], "nom": t["nom"].upper(), "categorie": "doctorant",
            "equipe": entry.get("equipe") or team,
            "fonction": "Thèse : " + t["titre"],
            "direction_these": ", ".join(("%s %s" % (d["prenom"], d["nom"])).strip() for d in t["directeurs"]),
            "these_url": t["url"],
        })
        key = match or slug(t["prenom"], t["nom"])
        if not entry["equipe"]:
            no_team.append(key)
        if files.get(key) != entry:
            (updated if match else created).append(key)
            files[key] = entry
    current = {slug(t["prenom"], t["nom"]) for t in reg if t["statut"] == "en cours"}
    for k, m in files.items():
        if m.get("categorie") == "doctorant" and k not in current and k not in dict(removed) \
                and not any(same_person(m.get("prenom", ""), m.get("nom", ""), t["prenom"], t["nom"]) for t in reg):
            unknown.append(k)
    print("in progress in the registry: %d" % len(current))
    print("create: %d %s" % (len(created), created))
    print("update: %d %s" % (len(updated), updated))
    print("remove (defended): %d %s" % (len(removed), removed))
    print("doctoral students NOT found in the registry (kept, check them in /admin): %d %s" % (len(unknown), unknown))
    print("without team (no supervisor among the members): %d %s" % (len(no_team), no_team))
    if not apply:
        print("\nDry run. Run again with --appliquer to write the changes.")
        return 0
    for k in created + updated:
        with open(os.path.join(MEMBERS, k + ".json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(files[k], fh, ensure_ascii=False, indent=2)
            fh.write("\n")
    for k, _ in removed:
        os.remove(os.path.join(MEMBERS, k + ".json"))
    print("written. Then run: python scripts/build_site.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
