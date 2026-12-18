"""Parcours complets sur des comptes synthétiques. Le courrier reste dans la base d’essai."""
import os
import re
import secrets
import subprocess
import time
from html.parser import HTMLParser
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import build_opener, HTTPCookieProcessor

base = 'http://127.0.0.1:8090'
nom = 'essai-' + secrets.token_hex(6)
mot = secrets.token_urlsafe(27)


def drush(commande):
    return subprocess.check_output(['php', 'vendor/bin/drush.php', 'php:eval', commande],
                                   env=dict(os.environ, NOM=nom, MOT=mot), text=True).strip()


class Champs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.valeurs = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'input' and a.get('type') == 'hidden' and 'name' in a:
            self.valeurs[a['name']] = a.get('value', '')


def page(client, chemin, attendu=200, champs=None):
    try:
        reponse = client.open(base + chemin, None if champs is None else urlencode(champs).encode(), timeout=30)
    except HTTPError as erreur:
        reponse = erreur
    assert reponse.status == attendu, (chemin.split('?')[0], reponse.status)
    return urlsplit(reponse.url).path, reponse.read().decode()


def envoyer(client, chemin, donnees):
    formulaire = Champs()
    formulaire.feed(page(client, chemin)[1])
    return page(client, chemin, champs=dict(formulaire.valeurs, **donnees))


def connecter(client, longue=False):
    return envoyer(client, '/user/login?destination=/documents',
                   {'name': nom, 'pass': mot, 'rester_connecte': int(longue)})


uid = drush(r'''
\Drupal::configFactory()->getEditable("system.mail")->set("interface", ["default" => "test_mail_collector", "webform" => "test_mail_collector"])->save();
$u = \Drupal\user\Entity\User::create(["name"=>getenv("NOM"),"mail"=>getenv("NOM")."@example.org",
  "pass"=>getenv("MOT"),"status"=>1,"roles"=>["gestionnaire"]]);
$u->save();
echo $u->id();''')
assert uid.isdigit()
anonyme = build_opener()
for chemin in ('/mon-compte/verification', '/admin/people/1/verification'):
    page(anonyme, chemin, 403)
ouvert = build_opener(HTTPCookieProcessor(CookieJar()))
cible, texte = connecter(ouvert)
assert cible == '/documents' and 'Choisir ma méthode' in texte
assert '/mon-compte/verification' in page(ouvert, '/user/' + uid)[1]
page(ouvert, '/admin/people/1/verification', 403)
page(ouvert, '/mon-compte/verification')
drush(r'\Drupal\umrs1144\DoubleEtape::regler()->set("delai.' + uid + '", time() - 1);')
page(ouvert, '/documents')
cookies = CookieJar()
client = build_opener(HTTPCookieProcessor(cookies))
verification = '/connexion/verification'
assert connecter(client, True)[0] == verification
page(client, '/documents', 403)
code = drush(r'$m = \Drupal::state()->get("system.test_mail_collector"); echo end($m)["params"]["code"];')
assert re.fullmatch('[0-9]{6}', code)
assert envoyer(client, verification, {'code': 'incorrect'})[0] == verification
page(client, '/documents', 403)
assert envoyer(client, verification, {'code': code})[0] == '/documents'
page(client, '/documents')
for prefixe in ('SESS', '__Host-umrs1144-verification'):
    cookie, = [c for c in cookies if c.name.startswith(prefixe)]
    assert abs(cookie.expires - time.time() - 90 * 86400) < 60
    if prefixe.startswith('__Host'):
        assert cookie.secure and cookie.has_nonstandard_attr('HttpOnly')
# L’adresse électronique, acceptée à la place de l’identifiant, mène à la même seconde étape.
par_adresse = build_opener(HTTPCookieProcessor(CookieJar()))
assert envoyer(par_adresse, '/user/login?destination=/documents', {'name': nom + '@example.org', 'pass': mot})[0] == verification
page(par_adresse, '/documents', 403)
autre = build_opener(HTTPCookieProcessor(CookieJar()))
assert connecter(autre)[0] == verification
assert envoyer(autre, verification, {'code': code})[0] == verification
page(autre, '/documents', 403)
lien = drush(r'echo user_pass_reset_url(\Drupal\user\Entity\User::load(' + uid + '));')
reset = build_opener(HTTPCookieProcessor(CookieJar()))
assert page(reset, urlsplit(lien).path + '/login')[0] == verification
page(reset, '/documents', 403)
code = drush(r'$m = \Drupal::state()->get("system.test_mail_collector"); echo end($m)["params"]["code"];')
assert envoyer(reset, verification, {'code': code})[0] == '/user/' + uid + '/edit'
page(ouvert, '/documents')

# L’adhésion volontaire utilise le même parcours, même sans droit particulier.
nom = 'facultatif-' + secrets.token_hex(5)
simple = drush(r'''
$u = \Drupal\user\Entity\User::create(["name"=>getenv("NOM"),"mail"=>getenv("NOM")."@example.org",
  "pass"=>getenv("MOT"),"status"=>1]);
$u->save();
echo $u->id();''')
profil = build_opener(HTTPCookieProcessor(CookieJar()))
assert connecter(profil)[0] == '/documents'
page(profil, '/admin/people/1/verification', 403)
reglage = '/mon-compte/verification'
envoyer(profil, reglage, {'envoi': 'Recevoir un code par courriel'})
code = drush(r'$m = \Drupal::state()->get("system.test_mail_collector"); echo end($m)["params"]["code"];')
valider = {'valider': 'Enregistrer et renouveler les codes de secours', 'mot': mot, 'methode': 'courriel', 'preuve': code}
texte = envoyer(profil, reglage, valider)[1]
secours = re.findall(r'\b[a-f0-9]{20}\b', texte)
assert len(secours) == 8
assert secours[0] not in page(profil, reglage)[1]
nouveau = build_opener(HTTPCookieProcessor(CookieJar()))
assert connecter(nouveau)[0] == verification
assert envoyer(nouveau, verification, {'code': secours[0]})[0] == '/documents'
valider.update(methode='aucune', preuve=secours[1])
envoyer(profil, reglage, valider)
assert connecter(build_opener(HTTPCookieProcessor(CookieJar())))[0] == '/documents'
