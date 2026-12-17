"""Contrôle du manifeste et des icônes dans le dossier déployé."""
from pathlib import Path
import json
import struct
import sys
import urllib.request

base = sys.argv[1]
html = urllib.request.urlopen(base + '/user/login', timeout=30).read().decode()
chemin = '/profiles/umrs1144/interface/'
assert chemin + 'intranet.webmanifest' in html and chemin + 'embleme-180.png' in html
app = json.loads(urllib.request.urlopen(base + chemin + 'intranet.webmanifest', timeout=30).read())
assert app['display'] == 'standalone' and app['scope'] == '/'
assert app['start_url'].startswith('/user/login?destination=/accueil')
assert {icone['sizes'] for icone in app['icons']} == {'192x192', '512x512'}
for taille in (180, 192, 512):
    nom = f'embleme-{taille}.png'
    if taille != 180:
        assert any(i['src'] == nom and i['sizes'] == f'{taille}x{taille}' for i in app['icons'])
    png = Path(chemin.lstrip('/'), nom).read_bytes()
    assert png[:8] == b'\x89PNG\r\n\x1a\n'
    assert struct.unpack('>II', png[16:24]) == (taille, taille)
