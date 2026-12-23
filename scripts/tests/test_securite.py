"""En-têtes de sécurité : la politique écrite pour umrs1144.fr couvre toutes les pages produites."""
import re
import unittest
from urllib.parse import urlsplit

import preparer_ovh
from test_site import public_pages

# Adresses que preparer_ovh.py remplace ou que la politique autorise pour les formulaires.
FORMULAIRES = {"umrs1144.fr", "don.fondation-inserm.org"}


class SecurityTest(unittest.TestCase):
    def test_policy_allows_every_inline_script(self):
        pages = [source for _, source in public_pages()]
        policy = preparer_ovh.politique(pages)
        script = re.search(r"script-src ([^;]+)", policy)[1]
        self.assertNotIn("unsafe", script)
        self.assertNotIn("EMPREINTES", policy)
        self.assertLessEqual(len(re.findall("sha256-", script)), 6, "Regrouper les scripts dans assets/js/")
        self.assertNotIn('"', policy)

    def test_known_fingerprint(self):
        # Valeur d'exemple de la spécification CSP (W3C).
        self.assertEqual(preparer_ovh.empreintes(["<script>alert('Hello, world.');</script>"]),
                         ["'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='"])

    def test_pages_only_load_the_site_itself(self):
        for path, source in public_pages():
            with self.subTest(page=path):
                self.assertNotRegex(source, r"<[^>]+\son[a-z]+=", "Attribut onclick, onload… : utiliser assets/js/")
                self.assertNotRegex(source, r"<(?:iframe|object|embed)\b")
                loads = re.findall(r'<(?:script|img|source|video|audio)\b[^>]*\bsrc="([^"]+)"', source)
                loads += re.findall(r'<link rel="(?:stylesheet|preload|modulepreload)"[^>]*href="([^"]+)"', source)
                for url in loads:
                    self.assertIn(urlsplit(url).netloc, ("", "umrs1144.fr"), url)
                for url in re.findall(r'<form\b[^>]*\baction="([^"]+)"', source):
                    self.assertIn(urlsplit(url).netloc, FORMULAIRES | {""}, url)

    def test_headers(self):
        for header in ("Strict-Transport-Security", "Content-Security-Policy", "X-Frame-Options",
                       "Permissions-Policy", "Referrer-Policy", "X-Content-Type-Options"):
            self.assertIn(header, preparer_ovh.HTACCESS)
        self.assertNotIn("includeSubDomains", preparer_ovh.HTACCESS)


if __name__ == "__main__":
    unittest.main()
