"""Public HTTP checks, independent of the publishing credentials."""
import re
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

BASE = "https://umrs1144.fr/"
PAGES = ("", "en.html", "actualites.html", "news.html", "publications.html", "publications-en.html",
         "contact.html", "contact-en.html", "soutenir.html", "support.html", "equipes.html", "teams.html",
         "rejoindre.html", "join.html", "membres.html", "people.html")
FEEDS = ("actualites.xml", "news.xml", "offres.xml", "jobs.xml")


def fetch(page):
    request = Request(BASE + page + "?controle=" + str(time.time_ns()), headers={"Cache-Control": "no-cache"})
    with urlopen(request, timeout=20) as response:
        if response.status != 200 or not response.geturl().startswith(BASE):
            raise ValueError(f"{page} · HTTP {response.status} · {response.geturl()}")
        return response.read().decode("utf-8")


def verify(sha, get=fetch):
    version = get("version-site.txt").splitlines()[0]
    if not re.fullmatch("[a-f0-9]{40}", sha) or version != sha:
        raise ValueError(f"OVHcloud {version}, main {sha}")
    tree = ET.fromstring(get("sitemap.xml"))
    if tree.tag != "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset":
        raise ValueError("Format du plan de site incorrect")
    entries = {item.findtext("{*}loc", "") for item in tree}
    if len(tree) != len(entries) or not all(url.startswith(BASE) for url in entries):
        raise ValueError("URL invalide ou dupliquée dans le plan de site")
    for page in PAGES:
        body = get(page)
        if BASE + page not in entries or "<main" not in body or "<h1" not in body or "OVHcloud" not in body:
            raise ValueError("Page absente ou incomplète · " + BASE + page)
    for feed in FEEDS:
        root = ET.fromstring(get(feed))
        channel = root.find("channel")
        if root.tag != "rss" or root.get("version") != "2.0" or channel is None or not all(
                channel.findtext(field) for field in ("title", "link", "description")):
            raise ValueError("Flux RSS invalide · " + feed)
        if feed in FEEDS[:2] and not channel.findall("item"):
            raise ValueError("Flux d’actualités vide · " + feed)
        for item in channel.findall("item"):
            if not item.findtext("title") or item.findtext("link") not in entries:
                raise ValueError("Entrée RSS absente du plan de site · " + feed)
    print(f"Version {sha}, {len(entries)} URL, {len(PAGES)} pages et {len(FEEDS)} flux vérifiés")


if __name__ == "__main__":
    for attempt in range(16):
        try:
            expected = subprocess.check_output(["git", "ls-remote", "--exit-code", "origin", "refs/heads/main"], text=True).split()[0]
            verify(expected)
            break
        except (OSError, ValueError, IndexError, ET.ParseError, subprocess.CalledProcessError) as error:
            print(error, flush=True)
            if attempt == 15:
                sys.exit("::error::Échec du contrôle public de umrs1144.fr")
            time.sleep(30)
