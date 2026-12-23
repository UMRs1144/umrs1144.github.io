"""Public team introductions must stay in sync with the directory during generation."""
from html import escape
import json
from pathlib import Path
import re
import sys
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
from grades import public_grade
from build_site import (ContentError, funding_entries, team_funding, team_tabs, social_links, news_time,
                        load_teams, load_members, active_members, prefix_paths, profile_link, reading_footers,
                        reading_route, stamp_assets, team_features, load_news, news_cards, is_funding, ENGLISH_PAGES)


class EditorialTest(unittest.TestCase):
    def test_focus_article_year_and_calendar_date(self):
        item = {"date": "2026-12-16", "annee_article": "2021", "categorie": "Résultats"}
        self.assertEqual(news_time(item, False, "16 décembre"), '<time datetime="2021">Article de 2021</time>')
        feed = news_time(dict(item, categorie="Results"), True, "December 16", feed=True)
        self.assertIn("Published in 2021", feed)
        self.assertIn('data-focus-date="2026-12-16"', feed)
        self.assertIn("16 décembre", news_time(dict(item, categorie="Séminaire"), False, "16 décembre"))

    def test_hidden_and_complete_funding(self):
        team = dict(num=2, publications_phares=[], financements=funding_entries([{}, {"texte": " "}], "test"))
        self.assertNotIn("#financements", team_tabs(team, ""))
        for en in (False, True):
            self.assertEqual(team_funding(team, en), "")
        with self.assertRaises(ContentError):
            funding_entries([{"organisme": "Test"}], "test")
        team["financements"] = funding_entries([{"organisme": "A & B", "texte": "Projet"}], "test")
        self.assertIn('href="#financements"', team_tabs(team, ""))
        self.assertIn("A &amp; B", team_funding(team))
        self.assertIn("equipe-2.html#financements", team_funding(team, True))
        team["financements"][0]["texte_en"] = "English description"
        self.assertIn("English description", team_funding(team, True))

    def test_optional_unit_accounts(self):
        self.assertEqual(social_links([]), "")
        self.assertEqual(social_links([{"nom": "", "url": " "}], True), "")
        accounts = [{"nom": "UMR-S 1144", "url": "https://example.org/unit"}]
        self.assertIn("Follow the unit", social_links(accounts, True))
        self.assertIn('href="https://example.org/unit"', social_links(accounts))
        with self.assertRaises(ContentError):
            social_links([{"nom": "UMR-S 1144", "url": "invalide"}])

    def test_technician_grade(self):
        for label in ("TCH", "Tech", "tech "):
            self.assertEqual(public_grade(label), "TCH")

    def test_questions_and_counts_follow_teams(self):
        teams, members = load_teams(), load_members()
        questions = json.loads((ROOT / "content/questions-equipes.json").read_text())
        self.assertEqual(set(questions), {str(t["num"]) for t in teams})
        for links in (False, True):
            page = team_features(teams, members, questions, link_profiles=links)
            for team in teams:
                num = str(team["num"])
                count = len(active_members(members, num))
                self.assert_team_question(page, num, questions[num])
                self.assertIn(f'data-team-count="{num}">{count} membre', page)
            self.assertEqual('class="profile-link"' in page, links)

    def assert_team_question(self, page, num, question, english=False):
        prefix, label = ("team", "Team") if english else ("equipe", "Équipe")
        # Compare the HTML of the link, including the accessible name, with the editor's plain text.
        text = escape(question.replace(" ?", " ?"))
        self.assertIn(f'<a href="{prefix}-{num}.html" aria-label="{label} {num} — {text}">{text}</a>', page)

    def test_team_questions_with_editor_punctuation(self):
        team = load_teams()[0]
        num = str(team["num"])
        for english, question in [(False, """L'humeur & les "signaux" < 3 ?"""),
                                  (True, """What's a "signal" & what does < 3 mean?""")]:
            with self.subTest(english=english):
                page = team_features([team], [], {num: question}, english=english)
                self.assert_team_question(page, num, question, english)

    def test_join_page_exposes_the_shared_application_form(self):
        template = (ROOT / "partials/candidature.html").read_text().strip()
        self.assertEqual(re.findall(r'data-route="([^"]+)"', template),
                         ["unite", "1", "2", "3", "4", "5"])
        self.assertEqual(template.count('type="file"'), 2)
        self.assertIn("<noscript>", template)
        for page in ("rejoindre.html", "formations.html"):
            with self.subTest(page=page):
                html = (ROOT / page).read_text()
                self.assertIn(template, html)
                self.assertEqual(html.count('id="dossier"'), 1)
                self.assertEqual(html.count('id="titre-candidature"'), 1)
                self.assertIn('src="assets/js/formations.js', html)
                if page == "rejoindre.html":
                    main = html.split("<main", 1)[1].split("</main>", 1)[0]
                    self.assertIn('href="#candidature"', main)
                    self.assertIn('id="candidature"', main)
                    self.assertNotIn("<details", main.split(template, 1)[0])
                    self.assertIn("<!-- rejoindre:offres:debut", main)

    def test_home_heading_names_the_unit(self):
        for page, name in (("index.html", "Optimisation Thérapeutique en Neuropharmacologie"),
                           ("en.html", "Therapeutic Optimization in Neuropharmacology")):
            with self.subTest(page=page):
                html = (ROOT / page).read_text()
                hero = html.split('<section class="hero">', 1)[1].split('</section>', 1)[0]
                heading = re.search(r'<h1[^>]*>(.*?)</h1>', hero, re.S)
                self.assertIsNotNone(heading)
                plain = re.sub(r"<[^>]*>", "", heading[1])
                self.assertEqual(" ".join(plain.split()), "UMR-S 1144 " + name)
                self.assertRegex(hero, r'<p class="lead">[^<]+[?]</p>')

    def test_english_home_follows_the_same_directory_and_gallery(self):
        teams, members = load_teams(), load_members()
        questions = json.loads((ROOT / "content/questions-equipes-en.json").read_text())
        self.assertEqual(set(questions), {str(t["num"]) for t in teams})
        rows = team_features(teams, members, questions, english=True)
        for team in teams:
            num = str(team["num"])
            count = len(active_members(members, num))
            self.assert_team_question(rows, num, questions[num], english=True)
            self.assertIn(f'data-team-count="{num}">{count} member', rows)
            for lead in team["codirection"]:
                self.assertIn(escape(lead.partition(" (")[0].removeprefix("Pr ")), rows)
        fr, en = [(ROOT / name).read_text() for name in ("index.html", "en.html")]
        self.assertIn("<!-- equipes:accueil:en:debut -->", en)
        for page in (fr, en):
            self.assertIn('src="assets/js/accueil.js', page)
            self.assertIn('class="lookup-matches"', page)
        def photos(page):
            gallery = page.split('<div class="campus"', 1)[1].split('</figure>\n  </div>', 1)[0]
            return re.findall(r'(?:src|srcset|href)="([^"]+)"', gallery)
        self.assertEqual(photos(fr), photos(en))

    def test_seminars_share_the_news_widget_and_keep_the_archives(self):
        page = (ROOT / "seminaires.html").read_text()
        self.assertIn((ROOT / "partials/fil-actualites.html").read_text().strip(), page)
        self.assertIn('<umrs-fil-public data-agenda>', page)
        self.assertIn("<!-- seminaires:liste:debut -->", page)
        self.assertIn("<h2>Archives</h2>", page)
        self.assertNotIn("defense-agenda", page)
        for asset in ("fil-actualites", "vie-equipe"):
            self.assertIn(f"assets/css/{asset}.css", page)
            self.assertIn(f"assets/js/{asset}.js", page)

    def test_home_news_and_funding_are_separate(self):
        funding = [n for n in load_news() if is_funding(n)]
        archive = (ROOT / "actualites.html").read_text().split('id="dossiers-financements"', 1)[1]
        for n in funding:
            self.assertIn(f'id="{n["id"]}"', archive)
        for page, calls in (("index.html", "appels-offres.html"), ("en.html", "funding.html")):
            html = (ROOT / page).read_text()
            menu = html.split('id="menu-activites"', 1)[1].split('</ul>', 1)[0]
            self.assertIn(f'href="{calls}"', menu)
            self.assertNotIn('<umrs-fil-public', html)
            self.assertNotIn('fil-actualites.js', html)
            section = "teams" if page == "en.html" else "equipes"
            self.assertIn(f'class="hero-teams" href="#{section}"', html)
            self.assertIn(f'id="{section}"', html)
            self.assertIn('assets/img/brand/hero-planet.svg', html)
            lang = "en" if page == "en.html" else "fr"
            ordre = ['class="home-tools"', 'data-home="principal"', 'class="questions"',
                     'data-home="collaboration"', 'data-home="selection"', 'class="pub-title"',
                     f'<!-- news:{lang}:debut', f'<!-- next:{lang}:debut', 'class="audience-links"',
                     'class="inside container"', 'class="unit-figures"']
            positions = [html.index(element) for element in ordre]
            self.assertEqual(positions, sorted(positions))
            self.assertEqual(html.split('class="home-tools"', 1)[1].split('</nav>', 1)[0].split('<nav', 1)[1].count('<a '), 4)
            self.assertEqual(html.count('class="focus-label"'), html.split(f'<!-- news:{lang}:debut', 1)[0].count('class="news-card"'))
            archive_news = "news.html" if page == "en.html" else "actualites.html"
            self.assertIn("<umrs-fil-public data-unite>", (ROOT / archive_news).read_text())
            reports = html.split(f'<!-- news:{lang}:debut', 1)[1].split(f'<!-- news:{lang}:fin', 1)[0]
            self.assertEqual(reports.count('class="news-card"'), 3)
            self.assertNotIn('class="focus-label"', reports)
            self.assertEqual(html.count('class="pub-title"'), 4)
            self.assertEqual(html.split('class="unit-figures"', 1)[1].split('</section>', 1)[0].count('<strong>'), 4)
            for item in funding:
                self.assertNotIn("#" + item["id"] + '"', html)

    def test_cards_skip_future_and_expired_featured_events(self):
        def story(day, **extra):
            return dict(id=str(day), date=f"2026-12-{day}", date_fr=f"{day}/12/2026",
                        titre="Item", categorie="Vie de l’unité", **extra)
        items = [story(11), story(13), story(12), story(16), story(14, evenement=True, a_la_une=True)]
        items.append(dict(story(15), categorie="Appels d’offres"))
        for today, expected in (("2026-12-13", ["14", "13", "12"]), ("2026-12-15", ["13", "12", "11"])):
            cards = news_cards(items, today=today)
            self.assertEqual(re.findall(r'actualites/(\d+)\.html', cards), expected)
            self.assertEqual(cards.count("assets/actualites/teams.svg"), 3)

    def test_illustrated_results_are_updated_by_date(self):
        def result(day):
            return dict(id=str(day), date=f"2026-12-{day}", date_fr=f"{day}/12/2026",
                        titre="Focus · Article", categorie="Résultats", image="assets/img/met-vaisseau.jpg")
        news = [result(day) for day in (12, 14, 11, 13, 15)]
        cards = news_cards(news, today="2026-12-14")
        self.assertEqual(re.findall(r'actualites/(\d+)\.html', cards), ["14", "13", "12"])
        self.assertEqual(cards.count('class="focus-label"'), 3)
        for page, category in (("actualites", "Résultats"), ("news", "Results")):
            archive = (ROOT / (page + ".html")).read_text()
            self.assertIn(f'value="scope">{category}', archive)
            for team in range(1, 6):
                self.assertIn(f'value="{team}">{team}', archive)

    def test_profile_contacts_and_directory_are_static(self):
        directory = (ROOT / "membres.html").read_text()
        for m in load_members():
            with self.subTest(member=m["id"]):
                url = "membres/" + m["id"] + ".html"
                source = (ROOT / url).read_text()
                address = m["email"] or "secretariat.u1144@inserm.fr?subject="
                self.assertIn('class="btn btn-accent btn-contact" href="mailto:' + address, source)
                self.assertIn('href="' + url + '"', directory)
        self.assertNotIn("karim-farid.html", directory)
        self.assertNotIn("secretariat.u1114@", (ROOT / "contact.html").read_text())

    def test_recruitment_and_giving(self):
        for name in ("join", "rejoindre"):
            page = (ROOT / (name + ".html")).read_text()
            self.assertIn('id="stages"', page)
            self.assertNotIn("postdoc-equipe-2-2026", page)
        for name in ("soutenir", "support"):
            page = (ROOT / (name + ".html")).read_text()
            self.assertLess(page.index('id="don-fiscal"'), page.index('id="entreprise"'))
            self.assertLess(page.index('id="entreprise"'), page.index('id="don-contact-upc"'))
            self.assertIn('href="mailto:contact@umrs1144.fr"', page)
            self.assertIn('href="#entreprise"', page)
            self.assertEqual(page.count('class="don-rate"'), 2)

    def test_english_destinations(self):
        for page, french in ENGLISH_PAGES.items():
            html = (ROOT / page).read_text()
            self.assertIn('<html lang="en">', html)
            self.assertIn(f'href="{french}" lang="fr"', html)
            self.assertIn(f'href="{page}" lang="en"', (ROOT / french).read_text())
        people = (ROOT / "people.html").read_text()
        self.assertEqual(people.count('class="member"'), len(load_members()))
        for i in range(1, 6):
            page = (ROOT / f"team-{i}.html").read_text()
            for href in (f"people.html?equipe={i}", f"join.html?postdoc={i}#candidature", f"publications-en.html?eq={i}"):
                self.assertIn(f'href="{href}"', page)
            self.assertIn('class="pub-title"', page)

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

    def test_voyage_reaches_both_languages_and_nested_profiles(self):
        for name in ("footer", "footer-en"):
            footer = (ROOT / f"partials/{name}.html").read_text()
            for prefix in ("", "../"):
                with self.subTest(footer=name, prefix=prefix):
                    html = stamp_assets(prefix_paths(footer) if prefix else footer)
                    scripts = re.findall(r'<script defer src="([^"]+voyage\.js)\?v=[0-9a-f]+">', html)
                    self.assertEqual(scripts, [prefix + "assets/js/voyage.js"])
                    self.assertIn(prefix + "assets/js/sommaire.js?v=", html)
                    self.assertLess(html.index("sommaire.js"), html.index("voyage.js"))

    def test_reading_route_visits_each_menu_page_once_and_ends_at_support(self):
        for suffix, home, end in (("", "index.html", "soutenir.html"), ("-en", "en.html", "support.html")):
            header = (ROOT / f"partials/header{suffix}.html").read_text()
            footer = (ROOT / f"partials/footer{suffix}.html").read_text()
            pages = reading_route(header, home)
            footers = reading_footers(header, footer, english=bool(suffix))
            self.assertNotIn(end, footers)
            page, visited = home, []
            while page in footers:
                self.assertNotIn(page, visited)
                visited.append(page)
                target, = re.findall(r'rel="next" href="([^"]+)"', footers[page])
                self.assertTrue((ROOT / target).is_file(), target)
                self.assertTrue(pages[target])
                page = target
            self.assertEqual(visited + [page], list(pages))
            self.assertEqual(page, end)
            if suffix:
                self.assertEqual(set(visited), set(ENGLISH_PAGES) - {"search.html", "tutorials.html", "legal.html", "accessibility.html", "team-2-publications.html", end})
                self.assertEqual(visited[visited.index("team-5.html") + 1], "seminars.html")
            else:
                self.assertEqual(visited[:3], ["index.html", "unite.html", "membres.html"])
                self.assertEqual(visited[-1], "formations.html")
                self.assertEqual(visited[visited.index("equipe-5.html") + 1], "seminaires.html")
                self.assertIn('rel="next" href="../membres.html"', prefix_paths(footers["membres/"]))

    def test_voyage_illustrations_have_resolvable_paint_and_shape_references(self):
        for name in ("ciel", "courtyard-source", "herbier", "estampes", "escale", "vedette"):
            with self.subTest(svg=name):
                source = (ROOT / f"assets/img/brand/{name}.svg").read_text()
                tree = ElementTree.fromstring(source)
                ids = [el.attrib["id"] for el in tree.iter() if "id" in el.attrib]
                self.assertEqual(len(ids), len(set(ids)))
                for ref in re.findall(r'(?:url\(#|href="#)([\w-]+)', source):
                    self.assertIn(ref, ids)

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


class HomeAgendaTest(unittest.TestCase):
    def test_next_event_expires_at_its_paris_time_in_both_languages(self):
        from datetime import datetime
        from unittest.mock import patch
        from build_site import next_event
        dates = [["2027-01-02T10:00:00+01:00", "Séance 1", "", "", ["Session 1"]],
                 ["2027-06-02T10:00:00+02:00", "Séance 2", "", "", ["Session 2"]]]
        with patch("build_site.agenda_sessions", return_value=dates):
            start = datetime.fromisoformat("2027-01-02T09:00:00+00:00")
            self.assertIn("Séance 2", next_event(now=start))
            self.assertNotIn("Séance 1", next_event(now=start))
            self.assertIn("Session 2", next_event(True, start))
            self.assertEqual(next_event(True, datetime.fromisoformat("2027-06-02T08:00:00+00:00")), "")


if __name__ == "__main__":
    unittest.main()
