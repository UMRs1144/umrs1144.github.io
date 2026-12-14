"""Offline regression checks, run after build_site.py, including the rendered profile links."""
from collections import Counter
import html
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from publication_catalog import catalogue, link, recent
from fetch_citations import DATA, identifiers
from fetch_publications import profile_only_dois


def read(name):
    return json.loads((DATA / (name + ".json")).read_text())


class CatalogueTest(unittest.TestCase):
    def test_orcid_only_work_and_cross_team_deduplication(self):
        one, two = "0000-0000-0000-0001", "0000-0000-0000-0002"
        people = [dict(id="a", prenom="Aline", nom="Durand", orcid=one, equipe="1"),
                  dict(id="b", prenom="Alain", nom="Durand", orcid=two, equipe="2")]
        w = dict(title="Same paper", date="2026-12", journal="Review", url="https://doi.org/10.1234/ABC")
        records = {one: dict(works=[w], checked="2026-12-01"), two: dict(works=[w], checked="2026-12-01")}
        raw = dict(mis_a_jour="2026-12-01", articles=[], requetes={})
        data, profiles = catalogue(people, raw, records, {}, [])
        self.assertEqual(len(data["articles"]), 1)
        self.assertEqual(profiles["a"], profiles["b"])
        self.assertEqual(profiles["a"][0]["equipes"], [1, 2])
        self.assertFalse(profiles["b"][0]["unite"])
        raw["articles"].append(dict(titre="Same paper", date="2026", pmid="123", equipes=[1], membres=["a"]))
        cache = {"10.1234/abc": dict(doi="10.1234/abc", pmid="123", volume="5", pages="12-18")}
        people[1]["equipe"] = "5"
        data, _ = catalogue(people, raw, records, cache, [])
        self.assertEqual(len(data["articles"]), 1)
        self.assertEqual(data["articles"][0]["equipes"], [1, 5])
        self.assertEqual(data["articles"][0]["pages"], "12-18")

        # A re-import through both PubMed and ORCID must respect the editorial exception.
        data, profiles = catalogue(people, raw, records, cache, [], {"10.1234/abc"})
        self.assertEqual(len(profiles["a"]), 1)
        self.assertEqual(profiles["a"][0]["equipes"], [])
        self.assertEqual(recent(data, 1)["articles"], [])
        self.assertEqual(recent(data, 5)["articles"], [])

    def test_real_profiles_and_teams(self):
        data, feeds, orcids = read("publications"), read("publications-recentes"), read("orcid")
        articles = data["articles"]
        excluded = profile_only_dois()
        for a in articles:
            private_to_profile = bool(excluded.intersection([a["doi"], *a.get("doi_aliases", [])]))
            self.assertEqual(bool(a.get("profil_uniquement")), private_to_profile)
            if private_to_profile:
                self.assertEqual(a["equipes"], [])
        for field in ("doi", "pmid"):
            ids = [r[field].lower() for r in articles if r[field]]
            self.assertEqual(len(ids), len(set(ids)), field)
        for team in range(1, 6):
            self.assertEqual(feeds[str(team)], recent(data, team))
        for m in read("membres")["membres"]:
            mid = m["id"]
            group = [a for a in articles if mid in a["membres"]]
            self.assertEqual(len(group), m["publications"], mid)
            page = (ROOT / m["url"]).read_text()
            urls = re.findall(r'class="work-title" href="([^"]+)"', page)
            self.assertEqual(Counter(map(html.unescape, urls)), Counter(map(link, group)), mid)
            if m["equipe"]:
                self.assertTrue(all(int(m["equipe"]) in a["equipes"] for a in group if not a.get("profil_uniquement")), mid)
            keys = {k for a in group for k in identifiers(a) if k}
            keys.update(doi for a in group for doi in a.get("doi_aliases", []))
            for w in orcids.get(m["orcid"], {}).get("works", []):
                doi, pmid = identifiers(w)
                if doi or pmid:
                    self.assertTrue(doi in keys or pmid in keys, (mid, doi, pmid))


if __name__ == "__main__":
    unittest.main()
