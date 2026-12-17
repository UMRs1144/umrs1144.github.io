"""Audit outbound HTTP links without credentials. Run separately from deployment."""
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from html import unescape, escape
import ipaddress
from http.client import HTTPException
from pathlib import Path
import re
import socket
import threading
import time
from urllib.error import HTTPError
from urllib.parse import urldefrag, urlsplit, urljoin, quote
from urllib.request import build_opener, HTTPRedirectHandler, Request

ROOT = Path(__file__).resolve().parents[1]
PER_HOST = defaultdict(lambda: threading.Semaphore(3))


def links():
    found = defaultdict(set)
    for folder in ("", "membres", "people", "publications", "actualites", "news", "offres", "jobs"):
        for path in (ROOT / folder).glob("*.html"):
            for raw in re.findall(r'\bhref=["\x27]((?:https?:)?//[^"\x27]+)', path.read_text(), re.I):
                link = urldefrag(urljoin("https://umrs1144.fr/", unescape(raw)))[0]
                if urlsplit(link).hostname not in ("umrs1144.fr", "www.umrs1144.fr", "umrs1144.github.io"):
                    found[link].add(path.relative_to(ROOT).as_posix())
    return found


def public(url):
    address = urlsplit(url)
    if address.scheme not in ("http", "https") or not address.hostname or address.username is not None or (
            address.port not in (None, 80, 443)):
        raise ValueError("Adresse non publique")
    for result in socket.getaddrinfo(address.hostname, None):
        ip = ipaddress.ip_address(result[4][0])
        if not ip.is_global or ip.is_multicast:
            raise ValueError("Adresse non publique")


class PublicRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, url):
        public(url)
        return super().redirect_request(req, fp, code, msg, headers, url)


def probe(url):
    with PER_HOST[urlsplit(url).hostname]:
        client = build_opener(PublicRedirects())
        for method in ("HEAD", "GET"):
            try:
                public(url)
                request = Request(quote(url, safe=":/?&=;+%!@,$()*[]~"), method=method,
                                  headers={"User-Agent": "UMRS1144-LinkCheck/1.0 (+https://umrs1144.fr/contact.html)"})
                with client.open(request, timeout=9) as response:
                    return response.status
            except HTTPError as error:
                status = error.code
                error.close()
                if status == 429:
                    return status
            except (OSError, ValueError, HTTPException):
                status = 0
            time.sleep(.2)
        return status


def report(results, sources):
    broken, uncertain = [], []
    for url, code in results:
        if 200 <= code < 400:
            continue
        page = sorted(sources[url])[0]
        label = "HTTP " + str(code) if code else "Connexion impossible"
        line = f"- {label} · <{escape(url, quote=False)}> · [source](https://umrs1144.fr/{page})"
        (broken if code in (400, 404, 410, 414) else uncertain).append(line)
    lines = [f"{len(sources)} liens distincts contrôlés. {len(broken)} erreurs et {len(uncertain)} réponses à vérifier.",
             "Les refus d’accès et les limites de débit ne prouvent pas qu’un lien est cassé.",
             "## Liens en erreur", *broken, "## À vérifier", *uncertain]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    sources = links()
    # Distribute large hosts across workers. The archive is public and the job has no write token.
    urls = sorted(sources, key=hash)
    with ThreadPoolExecutor(12) as pool:
        results = sorted(zip(urls, pool.map(probe, urls)))
    body = report(results, sources)
    Path("liens.md").write_text(body)
    print(Counter(code for url, code in results))
