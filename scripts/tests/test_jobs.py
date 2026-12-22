"""Contrôles du recrutement. Les données de test restent hors du site."""
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET

from test_site import site, data
import jobs


def example():
    return dict({key: "test" for key in jobs.FIELDS}, statut="publié", equipe="1", type="thèse",
                contact="test@example.org", date_publication="2024-02-01",
                date_limite="2024-02-29", date_debut="2024-09-01")


def select(row, day="2024-02-29"):
    return jobs.select([row], date.fromisoformat(day), {"1"}, {"test@example.org"})


class JobTests(unittest.TestCase):
    def test_refuse_incomplete_or_invalid_posting(self):
        for key in jobs.FIELDS:
            with self.subTest(field=key), self.assertRaises(ValueError):
                select(dict(example(), **{key: " "}))
        for invalid in [dict(type="autre"), dict(equipe="2"), dict(date_limite="2024-02-30"),
                        dict(date_limite="2024-01-30"), dict(contact="x@example.org"),
                        dict(mission="test"), dict(id="../test")]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                select(dict(example(), **invalid))
        self.assertEqual(select({"statut": "brouillon"}), [])
        self.assertEqual(select(example(), "2024-01-31"), [])

    def test_unspecified_dates_and_funding(self):
        row = dict(example(), date_limite=None, date_debut=None, financement=None, financement_en=None)
        job, = select(row, "2026-01-01")
        self.assertFalse(job["archive"])
        for en in (False, True):
            graph, = jobs.graph(job, en)
            self.assertNotIn("validThrough", graph)
            self.assertNotIn("jobStartDate", graph)
            self.assertNotIn("<dd></dd>", jobs.detail(job, en))
            self.assertNotIn("<time", jobs.listing([job], en))
        del row["date_limite"]
        with self.assertRaises(ValueError):
            select(row)

    def test_deadline_inclusive_archive_and_rss(self):
        for en in (False, True):
            with self.subTest(english=en), TemporaryDirectory() as root:
                suffix = "-en" if en else ""
                header, footer = [site.read("partials/" + p + suffix + ".html") for p in ("header", "footer")]
                path = jobs.path(example(), en)
                channel = Path(root) / ("jobs.xml" if en else "offres.xml")
                # Isolate all generated files and metadata, including stale page cleanup.
                with patch.object(site, "ROOT", root), patch.object(site, "METADATA", site.seo.Metadata({})), \
                     patch.object(site, "stamp_assets", lambda x: x):
                    for day, live in [("2024-02-29", True), ("2024-03-01", False)]:
                        rows = select(example(), day)
                        self.assertEqual(path in jobs.openings(rows, english=en), live)
                        self.assertEqual(path in jobs.archive(rows, en), not live)
                        self.assertEqual(path in jobs.team_block(rows, 1, en, "test@example.org"), live)
                        self.assertIn("?equipe=2#candidature", jobs.team_block(rows, 2, en, "test@example.org"))
                        self.assertNotIn(path, jobs.openings(rows, True, en))
                        site.build_jobs(rows, header, footer, en, [], [])
                        source = (Path(root) / path).read_text()
                        self.assertEqual("JobPosting" in source, live)
                        self.assertEqual("test@example.org" in source, live)
                        self.assertEqual(len(ET.parse(channel).findall("./channel/item")), int(live))
                        if live:
                            self.assertIn("2024-02-29", source)
                            self.assertEqual(ET.parse(channel).findtext("./channel/item/link"), site.seo.url(path))
                    site.build_jobs([], header, footer, en, [], [])
                    self.assertFalse((Path(root) / path).exists())

    def test_recruitment_pages(self):
        for en in (False, True):
            source = site.read(jobs.page(en))
            for anchor in ("stage-master", "doctorat", "postdoctorat", "metiers-techniques", "international"):
                self.assertIn(f'id="{anchor}"', source)
            self.assertIn('type="application/rss+xml"', source)
            for n in range(1, 6):
                team = site.read(("team-" if en else "equipe-") + str(n) + ".html")
                self.assertIn('id="recrutement"', team)
            if not data("content/offres.json")["offres"]:
                self.assertNotIn("JobPosting", source)
                self.assertNotIn("<item>", site.read("jobs.xml" if en else "offres.xml"))
