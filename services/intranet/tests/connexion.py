"""Vérifie les deux choix sur l'installation Drupal d'essai créée par le workflow."""
from html.parser import HTMLParser
from http.cookiejar import CookieJar
import secrets
import subprocess
import time
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPCookieProcessor

BASE = 'http://127.0.0.1:8090'
DRUSH = ['php', 'vendor/bin/drush.php']
nom = 'essai-connexion'
mot_de_passe = secrets.token_urlsafe(24)


class Formulaire(HTMLParser):
    def __init__(self):
        super().__init__()
        self.champs = {}
        self.case = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'input' and a.get('type') == 'hidden':
            self.champs[a['name']] = a.get('value', '')
        if tag == 'input' and a.get('name') == 'rester_connecte':
            self.case = a


subprocess.run(DRUSH + ['user:create', nom, '--mail=connexion@example.org',
                        '--password=' + mot_de_passe], check=True, stdout=subprocess.DEVNULL)
for memoriser in (False, True):
    cookies = CookieJar()
    client = build_opener(HTTPCookieProcessor(cookies))
    adresse = BASE + '/user/login?destination=/documents'
    form = Formulaire()
    with client.open(adresse) as r:
        form.feed(r.read().decode())
    assert form.case and form.case['type'] == 'checkbox' and 'checked' not in form.case
    champs = dict(form.champs, name=nom, **{'pass': mot_de_passe})
    if memoriser:
        champs['rester_connecte'] = form.case['value']
    debut = time.time()
    with client.open(adresse, urlencode(champs).encode()) as r:
        assert '/user/login' not in r.url
    with client.open(BASE + '/documents') as r:
        assert r.status == 200 and r.url == BASE + '/documents'
    cookie, = [c for c in cookies if c.name.startswith('SESS')]
    if memoriser:
        assert abs(cookie.expires - debut - 90 * 86400) < 60
    else:
        assert cookie.expires is None
