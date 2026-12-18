"""Vérifie les deux choix sur l'installation Drupal d'essai créée par le workflow."""
from html.parser import HTMLParser
from http.cookiejar import CookieJar
import re
import secrets
import subprocess
import time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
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
from pathlib import Path
from html import unescape

consigne = 'Première connexion : cliquez sur « Réinitialiser votre mot de passe » et indiquez votre adresse professionnelle.'
racine = Path(__file__).resolve().parents[3]
for source in ('content/intranet.json', 'intranet.html'):
    texte = unescape((racine / source).read_text())
    assert ' '.join(consigne.split()) in ' '.join(texte.split())

for chemin in ('/user/login', '/user/password'):
    with build_opener().open(BASE + chemin) as reponse:
        page = reponse.read().decode()
        assert 'Adresse électronique professionnelle' in page
        assert 'button--primary' in page
        if chemin == '/user/login':
            assert consigne in unescape(page) and '/user/password' in page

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

# Sans destination, la connexion ouvre l’accueil personnel plutôt que la fiche du compte.
accueil = build_opener(HTTPCookieProcessor(CookieJar()))
form = Formulaire()
with accueil.open(BASE + '/user/login') as r:
    form.feed(r.read().decode())
with accueil.open(BASE + '/user/login', urlencode(dict(form.champs, name=nom, **{'pass': mot_de_passe})).encode()) as r:
    assert urlsplit(r.url).path == '/accueil', r.url

# L’adresse ouvre aussi un compte dont l’identifiant est différent, sans le modifier ; un mauvais mot de passe échoue.
for identifiant, attendu in (('connexion@example.org', '/accueil'), ('Connexion@Example.org', '/accueil'), (nom, '/accueil')):
    client = build_opener(HTTPCookieProcessor(CookieJar()))
    form = Formulaire()
    with client.open(BASE + '/user/login') as r:
        form.feed(r.read().decode())
    with client.open(BASE + '/user/login', urlencode(dict(form.champs, name=identifiant, **{'pass': mot_de_passe})).encode()) as r:
        assert urlsplit(r.url).path == attendu, (identifiant, r.url)
form = Formulaire()
with build_opener().open(BASE + '/user/login') as r:
    form.feed(r.read().decode())
with build_opener().open(BASE + '/user/login', urlencode(dict(form.champs, name='connexion@example.org', **{'pass': 'faux-' + mot_de_passe})).encode()) as r:
    assert urlsplit(r.url).path == '/user/login'
nom_actuel = subprocess.run(['php', 'vendor/bin/drush.php', 'php:eval', 'echo user_load_by_mail("connexion@example.org")->getAccountName();'],
                            check=True, capture_output=True, text=True).stdout.strip()
assert nom_actuel == nom

# Déconnexion : la confirmation de secours est en français, le lien du rail suffit seul.
with accueil.open(BASE + '/user/logout') as r:
    confirmation = r.read().decode()
    formulaire = re.search(r'<form[^>]*user-logout-confirm[\s\S]*?</form>', confirmation).group(0)
    assert urlsplit(r.url).path == '/user/logout/confirm' and 'value="Se déconnecter"' in formulaire
    assert 'id="edit-cancel">Annuler</a>' in formulaire and 'Cancel' not in confirmation
with accueil.open(BASE + '/accueil') as r:
    # Le rail (ordinateur) et la feuille « Plus » (téléphone) portent le même lien à jeton.
    lien, = set(re.findall(r'href="(/user/logout\?token=[^"]+)"', r.read().decode()))
try:
    sortie = accueil.open(BASE + unescape(lien))
except HTTPError as erreur:
    sortie = erreur
assert urlsplit(sortie.url).path == '/' and 'user-login-form' in sortie.read().decode()
try:
    accueil.open(BASE + '/documents')
except HTTPError as erreur:
    assert erreur.code == 403
else:
    raise AssertionError('La session reste ouverte après un clic sur « Se déconnecter ».')

# ReviewHunter est réservé aux membres. Le téléchargement lui-même reste hébergé sur GitHub.
try:
    build_opener().open(BASE + '/reviewhunter')
except HTTPError as erreur:
    assert erreur.code == 403
else:
    raise AssertionError('La page ReviewHunter est ouverte aux visiteurs.')
with client.open(BASE + '/accueil') as r:
    assert 'href="/reviewhunter"' in r.read().decode()
with client.open(BASE + '/reviewhunter') as r:
    page = r.read().decode()
    assert r.url == BASE + '/reviewhunter' and 'Windows uniquement' in page
    assert 'href="https://github.com/Andrianarivelo/ReviewHunter/releases/latest/download/ReviewHunter-Setup.exe"' in page
