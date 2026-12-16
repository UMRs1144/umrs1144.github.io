"""Public team introductions must stay in sync with the directory during generation."""
import json
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from build_site import load_teams, load_members, profile_link, team_features


class EditorialTest(unittest.TestCase):
    def test_questions_and_counts_follow_teams(self):
        teams, members = load_teams(), load_members()
        questions = json.loads((ROOT / "content/questions-equipes.json").read_text())
        self.assertEqual(set(questions), {str(t["num"]) for t in teams})
        for links in (False, True):
            page = team_features(teams, members, questions, link_profiles=links)
            for team in teams:
                num = str(team["num"])
                count = sum(m["equipe"] == num for m in members)
                self.assertIn(f'href="equipe-{num}.html"', page)
                self.assertIn(questions[num].replace(" ?", " ?"), page)
                self.assertIn(f'· {count} membre', page)
            self.assertEqual('class="profile-link"' in page, links)

    def test_home_gallery_keeps_photos_and_credits_together(self):
        page = (ROOT / "index.html").read_text()
        gallery = page.split('<div class="campus"', 1)[1].split('</section>', 1)[0]
        slides = re.findall(r'<figure([^>]*)>(.*?)</figure>', gallery, re.S)
        self.assertGreater(len(slides), 1)
        for i, (attrs, slide) in enumerate(slides):
            with self.subTest(slide=i):
                self.assertEqual('inert' in attrs, i != 0)
                self.assertRegex(slide, r'alt="[^"]+"')
                caption = slide.split('<figcaption>', 1)[1].split('</figcaption>', 1)[0]
                self.assertRegex(caption, r'<span>[^<]+</span>')
                self.assertRegex(caption, r'<small>.+</small>')
                self.assertRegex(caption, r'<small><a href="https://[^"]+"')
                files = re.findall(r'assets/img/[^" ,]+', slide)
                self.assertTrue(files)
                for path in set(files):
                    self.assertTrue((ROOT / path).is_file(), path)

    def test_unit_features_one_linked_study_per_team(self):
        page = (ROOT / "unite.html").read_text()
        story = page.split('<section id="recherches"', 1)[1].split('</section>', 1)[0]
        anchors = re.findall(r'<a href="#([^"]+)"', story.split('</nav>', 1)[0])
        studies = re.findall(r'<article id="([^"]+)"(.*?)</article>', story, re.S)
        teams = load_teams()
        self.assertEqual(len(studies), len(teams))
        self.assertEqual(anchors, [anchor for anchor, _ in studies])
        for team, (_, study) in zip(teams, studies):
            num = team["num"]
            with self.subTest(team=num):
                self.assertIn(f'href="equipe-{num}.html#axes"', study)
                self.assertIn('<figure>', study)
                self.assertRegex(study, r'href="https://pubmed\.ncbi\.nlm\.nih\.gov/\d+/"')

    def test_unit_shows_all_missions_without_expanding(self):
        page = (ROOT / "unite.html").read_text()
        contacts = page.split('id="direction"', 1)[1].split('</main>', 1)[0]
        self.assertNotIn('<details', contacts)
        self.assertNotIn('taches-collectives', page)
        missions = contacts.split('<section id="missions"', 1)[1].split('</section>', 1)[0]
        people = json.loads((ROOT / "content/organisation.json").read_text())["missions"]
        self.assertEqual(re.findall(r'href="membres/([^"]+)\.html"', missions),
                         [person["membre"] for person in people])

    def test_missing_portrait_keeps_only_the_name(self):
        person = {"id": "test", "photo": ""}
        html = profile_link(person, "Pr Nom")
        self.assertIn('href="membres/test.html"', html)
        self.assertIn('Pr Nom', html)
        self.assertNotIn('portrait-frame', html)
        person["photo"] = "assets/img/news-224.jpg"
        self.assertIn('portrait-frame', profile_link(person, "Pr Nom"))


if __name__ == "__main__":
    unittest.main()
