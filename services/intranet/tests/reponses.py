"""Contrôles anonymes après la mise en ligne. Ne suit jamais une redirection."""
from http.client import HTTPConnection, HTTPSConnection
from time import time_ns

HOST = 'intranet.umrs1144.fr'


def lire(chemin, tls=True):
    connexion = (HTTPSConnection if tls else HTTPConnection)(HOST, timeout=30)
    try:
        connexion.request('GET', chemin, headers={'Cache-Control': 'no-cache'})
        reponse = connexion.getresponse()
        assert reponse.headers["X-Robots-Tag"] == "noindex, nofollow"
        print(chemin.split('?')[0], reponse.status)
        return reponse.status, reponse.headers, reponse.read()
    finally:
        connexion.close()


for chemin in ('/user/login', '/documents', '/robots.txt'):
    cible = chemin + '?controle=' + str(time_ns())
    statut, entetes, contenu = lire(cible, False)
    assert statut == 308 and entetes['Location'] == 'https://' + HOST + cible
    statut, entetes, contenu = lire(cible)
    assert statut == (403 if chemin == '/documents' else 200)
    assert entetes['Strict-Transport-Security'] == 'max-age=31536000'
    if chemin == "/robots.txt":
        assert contenu.splitlines() == [b"User-agent: *", b"Disallow: /"]
    if chemin == '/user/login':
        assert 'Content-Length' not in entetes
    assert entetes['Referrer-Policy'] == 'no-referrer'
    assert 'camera=()' in entetes['Permissions-Policy']
    assert "object-src 'none'" in entetes['Content-Security-Policy']
    assert 'X-Generator' not in entetes
    if 'X-Powered-By' in entetes:
        print('::warning::L’hébergeur ajoute encore X-Powered-By.')
assert lire('/core/install.php')[0] == 403
assert lire("/confidentialite")[0] == 200
assert lire('/mon-compte/verification')[0] == 403
assert lire('/admin/people/1/verification')[0] == 403
assert lire('/statistiques')[0] == 403
