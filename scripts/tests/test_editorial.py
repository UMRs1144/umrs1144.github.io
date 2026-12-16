"""Public team introductions must stay in sync with the directory during generation."""
import json
from pathlib import Path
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
