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
from fetch_publications import display_title, profile_only_dois


def read(name):
    return json.loads((DATA / (name + ".json")).read_text())


class CatalogueTest(unittest.TestCase):
    def test_strip_only_the_spurious_pubmed_prefix(self):
        title = "Impact of FXI(a) inhibitors on coagulation assays"
        self.assertEqual(display_title("Ψ" + title, pmid="43166655"), title)
        self.assertEqual(display_title("Ψ " + title, doi="10.1182/BloodAdvances.2026023051"), title)
        self.assertEqual(display_title(title, pmid="43166655"), title)
        self.assertEqual(display_title("Ψ in RNA", pmid="1234"), "Ψ in RNA")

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

    def test_conference_records_and_author_identity(self):
        oid = "0000-0000-0000-0001"
        people = [dict(id="a", prenom="Alice", nom="Durand", orcid=oid, equipe="3"),
                  dict(id="b", prenom="Bruno", nom="Robert", orcid="", equipe="4")]
        title = "A research article and a conference abstract with the same title"
        article = dict(titre=title, date="2024", revue="Journal", pmid="123", membres=["a"], unite=True, auteurs=[["Alice Durand", "a", 0]])
        raw = dict(mis_a_jour="2026-12-01", articles=[article], requetes={})
        abstract = dict(title=title, date="2024", journal="Proceedings", volume="16",
                        url="https://orcid.org/" + oid, auteurs=["A. Durand", "S. Durand"], position=0)
        records = {oid: dict(works=[abstract], checked="2026-12-01")}
        posters = [dict(titre="Poster " + str(i), date="2024-02", revue="Poster",
                        unite=True, url="https://hal.science/hal-" + str(i), auteurs=["Alice Durand", "Bruno Robert"])
                   for i in (1, 2)]
        data, profiles = catalogue(people, raw, records, {}, [], hal=posters)
        self.assertEqual(len(data["articles"]), 4)
        self.assertEqual(len(profiles["a"]), 4)
        self.assertEqual(len(profiles["b"]), 2)
        self.assertTrue(all(a["equipes"] == [3, 4] for a in profiles["b"]))
        work = next(a for a in profiles["a"] if a["revue"] == "Proceedings")
        self.assertEqual([row[1] for row in work["auteurs"]], ["a", ""])

    def test_identity_and_exclusions(self):
        oid = "0000-0000-0000-0001"
        people = [dict(id="a", prenom="Alice", nom="Durand", orcid=oid, equipe="3")]
        row = dict(titre="Test", date="2024", pmid="123", auteurs=[["Alice Durand", "a", 0]],
                   doi="10.1234/abc", membres=["a"], pmcid="PMC123")
        raw = dict(mis_a_jour="2026-12-01", articles=[row], requetes={})
        for affiliation, evidence, blacklist, match in (
                (False, {}, [], False), (True, {}, [], True),
                (False, {"Alice Durand": oid}, [], True),
                (True, {"Alice Durand": "0000-0000-0000-0002"}, [], False),
                (True, {}, ["123"], False), (True, {}, ["10.1234/ABC"], False)):
            row.update(unite=affiliation, orcid_auteurs=evidence)
            data, profiles = catalogue(people, raw, {}, {}, [], exclusions=blacklist)
            item, = data["articles"]
            self.assertEqual(bool(profiles["a"]), match)
            self.assertEqual(bool(item["auteurs"][0][1]), match)
            self.assertIn("PMC123", item["acces_ouvert"])
        self.assertEqual(item["ancre"], "pub-pmid-123")

    def test_featured_authors(self):
        from publication_catalog import featured_issues
        from build_site import load_teams, load_members
        for num, key, authors in featured_issues(load_teams(), load_members()):
            print(f"::warning::Équipe {num}, {key} — vérifier les signatures {authors}")
            self.assertEqual((num, key, authors), (2, "39490983", ["Vodovar D", "Letavernier E"]))

    def test_static_catalogue_and_annual_archives(self):
        import publication_html as static
        articles = static.public_articles(read("publications"))
        years = static.by_year(articles)
        sitemap = (ROOT / "sitemap.xml").read_text()
        for english in (False, True):
            path = "publications-en.html" if english else "publications.html"
            page = (ROOT / path).read_text()
            from build_site import load_members
            from quality import normalize, Spellings
            expected = static.references([r for r in articles if r["unite"]][:20], english)
            self.assertIn(normalize(expected, english, Spellings(load_members())), page)
            self.assertIn(static.year_menu(years, english), page)
            self.assertNotIn("Chargement des publications", page)
            # Annual files are generated by the build and uploaded with the Pages artifact.
            for year, papers in years.items():
                target = static.archive_path(year, english)
                self.assertIn(target, sitemap)
                archive = (ROOT / target).read_text()
                self.assertEqual(archive.count('class="pubx-title"'), len(papers), target)
                self.assertIn('../' + static.archive_path(year, not english), archive)
                self.assertNotIn('src="../assets/js/publications.js', archive)

    def test_merge_and_dates(self):
        from publication_catalog import merge_versions, same_work
        from collections import defaultdict
        from itertools import combinations
        import publication_html as static
        items = static.public_articles(read("publications"))
        self.assertLessEqual(sum(not a["date"] for a in items), 25)
        article = dict(titre="An example publication with two versions and the same long title",
                       date="2025", doi="10.1234/abc", pmid="123", revue="Journal", auteurs=[],
                       unite=True, retire=False, equipes=[1])
        preprint = dict(article, titre=article["titre"].upper() + ".", revue="bioRxiv", date="2024",
                        doi="10.1101/test", pmid="456", equipes=[2])
        result, = merge_versions([preprint, article], defaultdict(set), defaultdict(dict))
        self.assertEqual((result["date"], result["equipes"], result["doi_aliases"], result["pmid_aliases"]),
                         ("2025", [1, 2], ["10.1101/test"], ["456"]))
        by_title = defaultdict(list)
        from publication_catalog import normalized_title
        for paper in items:
            by_title[normalized_title(paper["titre"])].append(paper)
            if "citations" in paper:
                self.assertGreaterEqual(paper["citations"]["nombre"], 0)
                self.assertRegex(paper["citations"]["date"], r"^\d{4}-\d{2}-\d{2}$")
        for group in by_title.values():
            for a, b in combinations(group, 2):
                self.assertFalse(same_work(a, b), a["titre"])
        for en in (False, True):
            stats = (ROOT / ("publications/figures.html" if en else "publications/chiffres.html")).read_text()
            self.assertEqual(stats.count('<section class="pub-stats">'), 3)
            self.assertEqual(stats.count("<table>"), 3)
            for n in range(1, 6):
                path = "publications/" + ("team" if en else "equipe") + f"-{n}.html"
                page = (ROOT / path).read_text()
                self.assertEqual(page.count('class="pubx-title"'), sum(n in r["equipes"] for r in items))
                self.assertEqual(page.count('class="pubx-title"'), page.count("data-copy="))

    def test_real_profiles_and_teams(self):
        data, feeds, orcids = read("publications"), read("publications-recentes"), read("orcid")
        articles = data["articles"]
        excluded = profile_only_dois()
        blocked = {str(x).lower() for x in json.loads((ROOT / "content/publications-controle.json").read_text()).get("exclusions") or []}
        self.assertEqual(len({a["ancre"] for a in articles}), len(articles))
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
            keys.update(pmid for a in group for pmid in a.get("pmid_aliases", []))
            for w in orcids.get(m["orcid"], {}).get("works", []):
                doi, pmid = identifiers(w)
                if (doi or pmid) and not {doi, pmid} & blocked:
                    self.assertTrue(doi in keys or pmid in keys, (mid, doi, pmid))


if __name__ == "__main__":
    unittest.main()
