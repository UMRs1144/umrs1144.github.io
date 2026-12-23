#!/usr/bin/env python3
"""Prépare la version du site publiée sur https://umrs1144.fr/ (hébergement OVHcloud).

    python scripts/preparer_ovh.py DOSSIER

DOSSIER contient une copie du site déjà construit (voir .github/workflows/ovh.yml).
Le script remplace l’adresse github.io, adapte les mentions d'hébergement,
retire les fichiers de travail, installe les services PHP publics et ajoute le fichier .htaccess
avec les en-têtes de sécurité.
"""
import base64
import hashlib
import re
import shutil
import sys
from pathlib import Path

ANCIENNE = "https://umrs1144.github.io"
NOUVELLE = "https://umrs1144.fr"

# Fichiers utiles à la construction, inutiles en ligne.
A_RETIRER = ["content", "partials", "scripts", "services", "README.md", "admin/LISEZMOI.md",
             ".github", ".nojekyll", ".gitignore", ".htmlvalidate.json", ".htmlvalidateignore"]

TEXTES = {
    "GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, United States (GitHub Pages).":
        "OVH SAS, 2 rue Kellermann, 59100 Roubaix, France (phone 1007).",
    "The website provides forms for job applications and requests to take part in studies. It uses no analytics or advertising and sets no cookies.":
        "The application form emails your name, email address, message and two PDF files to the selected team "
        "or the unit office. The website keeps no copy. To prevent abuse and duplicate submissions, it temporarily "
        "stores a fingerprint of the IP address and submission. For questions or deletion requests, email "
        '<a href="mailto:contact@umrs1144.fr">contact@umrs1144.fr</a>. '
        "The website uses no analytics or advertising and sets no cookies.",
    "Site provisoire hébergé sur GitHub Pages pendant le déménagement du site de l’unité.":
        "Site hébergé en France par OVHcloud.",
    "Temporary website, hosted on GitHub Pages while the unit’s website moves.":
        "Website hosted in France by OVHcloud.",
    "GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis (service GitHub Pages).":
        "OVH SAS, 2 rue Kellermann, 59100 Roubaix, France (téléphone : 1007).",
    # Le formulaire de candidature est traité sur umrs1144.fr (services/candidatures/candidature.php).
    "https://umrs1144-candidatures.nnjiva.workers.dev/": "/api/candidature.php",
    "Le site propose un formulaire de candidature professionnelle et des demandes de participation aux études. Il n’utilise ni outil de mesure d’audience ni publicité et ne dépose aucun cookie.":
        "Le formulaire de candidature transmet par courriel votre nom, votre adresse, votre message et vos deux PDF "
        "à l’équipe choisie ou au secrétariat de l’unité. Le site n’en conserve pas de copie ; il garde temporairement "
        "une empreinte technique de l’adresse IP et de l’envoi pour éviter les abus et les doublons. Pour toute question "
        "sur ces données ou pour demander leur suppression : "
        "<a href=\"mailto:contact@umrs1144.fr\">contact@umrs1144.fr</a>. "
        "Le site n’utilise ni outil de mesure d’audience ni publicité, et ne dépose aucun cookie.",
}

# Sécurité : le navigateur n'exécute et ne charge que ce qui vient du site.
# Les scripts écrits dans les pages (thème, repère « js ») sont autorisés un par un par leur empreinte,
# recalculée à chaque préparation : les modifier ne demande aucun réglage ici.
# Pour intégrer un service extérieur (vidéo, carte, formulaire), ajouter son adresse à la bonne ligne.
POLITIQUE = {
    "default-src": "'self'",
    "script-src": "'self' EMPREINTES",
    "style-src": "'self' 'unsafe-inline'",      # attributs style="" des pages
    "img-src": "'self' data: blob:",
    "form-action": "'self' https://don.fondation-inserm.org",
    "object-src": "'none'",
    "base-uri": "'self'",
    "frame-ancestors": "'self'",
}
# L'administration (Sveltia CMS) charge son logiciel et parle à GitHub : seule sa mise en cadre est interdite.
POLITIQUE_ADMIN = "object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
SCRIPT_EN_PAGE = re.compile(r"<script(?![^>]*\bsrc=)(?![^>]*ld\+json)[^>]*>(.*?)</script>", re.S)

HTACCESS = """\
# Fichier produit par scripts/preparer_ovh.py : ne pas le modifier ici.
Options -Indexes
DirectoryIndex index.html
<Files "destinataires-etudes.json">
  Require all denied
</Files>
AddDefaultCharset utf-8
ErrorDocument 404 /404.html

AddType image/webp .webp
AddType image/svg+xml .svg
AddType text/javascript .js .mjs

RewriteEngine On
# Dossier .git et autres fichiers cachés : jamais servis.
RewriteRule "(^|/)\\.(?!well-known/)" - [R=404,L]
# Une seule adresse : https://umrs1144.fr/
RewriteCond %{HTTP_HOST} ^www\\.umrs1144\\.fr$ [NC]
RewriteCond %{REQUEST_URI} !^/\\.well-known/
RewriteRule ^ https://umrs1144.fr%{REQUEST_URI} [R=301,L,NE]
RewriteCond %{HTTP_HOST} ^umrs1144\\.fr$ [NC]
RewriteCond %{SERVER_PORT} =80
RewriteCond %{REQUEST_URI} !^/\\.well-known/
RewriteRule ^ https://umrs1144.fr%{REQUEST_URI} [R=301,L,NE]
# Requête des formulaires sans JavaScript, même URL publique et même langue.
RewriteCond %{QUERY_STRING} (^|&)mode=html(&|$)
RewriteRule ^(recherche|search)[.]html$ api/recherche.php [L]
# « /membres/ » est un dossier sans page d'accueil : renvoyer vers l'annuaire.
RewriteRule ^membres/?$ /membres.html [R=301,L]
RewriteRule ^membres/karim-farid(?:[.]html)?$ /membres/karim-fard.html [R=301,L]
RewriteRule ^publications/?$ /publications.html [R=301,L]
# Adresses sans « .html », comme sur GitHub Pages.
RewriteCond %{REQUEST_FILENAME} !-d
RewriteCond %{REQUEST_FILENAME}.html -f
RewriteRule ^(.+)$ $1.html [L]

<IfModule mod_headers.c>
  Header set X-Content-Type-Options "nosniff"
  Header set Referrer-Policy "strict-origin-when-cross-origin"
  # Un an de HTTPS obligatoire pour umrs1144.fr seulement : les sous-domaines ne sont pas concernés.
  Header always set Strict-Transport-Security "max-age=31536000"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Permissions-Policy "camera=(), geolocation=(), microphone=(), payment=(), usb=()"
  Header always set Content-Security-Policy "POLITIQUE_DU_SITE"
  # Le lecteur PDF de certains navigateurs s'affiche mal sous cette politique, prévue pour les pages.
  <FilesMatch "\\.pdf$">
    Header always unset Content-Security-Policy
  </FilesMatch>
  # Pages et données : le navigateur vérifie à chaque visite s'il existe une version plus récente.
  <FilesMatch "\\.(html|json|xml|txt|yml)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  <FilesMatch "\\.(css|js|svg|webp|jpg|png|pdf)$">
    Header set Cache-Control "max-age=86400"
  </FilesMatch>
</IfModule>
"""


def empreintes(pages):
    """Empreintes CSP des scripts écrits dans les pages, sans doublon et dans un ordre stable."""
    scripts = {s.replace("\r\n", "\n") for page in pages for s in SCRIPT_EN_PAGE.findall(page)}
    return sorted("'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() for s in scripts)


def politique(pages):
    """Valeur de l'en-tête Content-Security-Policy pour ces pages HTML."""
    regles = "; ".join(f"{nom} {valeur}" for nom, valeur in POLITIQUE.items())
    return regles.replace("EMPREINTES", " ".join(empreintes(pages))).replace("  ", " ")


def main():
    racine = Path(sys.argv[1])
    if not (racine / "index.html").is_file():
        sys.exit(f"{racine} ne contient pas le site (index.html absent).")
    # Installer uniquement les points d’entrée publics avant de retirer services/.
    (racine / "api").mkdir(exist_ok=True)
    shutil.copyfile(racine / "services/candidatures/candidature.php", racine / "api/candidature.php")
    shutil.copyfile(racine / "services/participation/participation.php", racine / "api/participation.php")
    shutil.copyfile(racine / "services/participation/destinataires.json", racine / "api/destinataires-etudes.json")
    shutil.copyfile(racine / "services/recherche.php", racine / "api/recherche.php")
    for nom in A_RETIRER:
        chemin = racine / nom
        if chemin.is_dir():
            shutil.rmtree(chemin)
        elif chemin.exists():
            chemin.unlink()
    vus = dict.fromkeys(TEXTES, 0)
    fichiers = [f for ext in ("html", "xml", "txt", "yml") for f in racine.rglob("*." + ext)]
    for fichier in fichiers:
        avant = fichier.read_text(encoding="utf-8")
        apres = avant.replace(ANCIENNE, NOUVELLE).replace(' data-static-search=""', '')
        if fichier.name in ("recherche.html", "search.html"):
            # Les sujets envoient la même requête que le formulaire sans JavaScript.
            apres = re.sub(r'class="topic-link" href="[^"]+" data-term="([^"]+)"',
                           r'class="topic-link" href="?q=\1&amp;mode=html" data-term="\1"', apres)
        for texte, remplacement in TEXTES.items():
            vus[texte] += apres.count(texte)
            apres = apres.replace(texte, remplacement)
        if apres != avant:
            fichier.write_text(apres, encoding="utf-8", newline="\n")
    pages = [f.read_text(encoding="utf-8") for f in fichiers if f.suffix == ".html" and f.parent != racine / "admin"]
    (racine / ".htaccess").write_text(HTACCESS.replace("POLITIQUE_DU_SITE", politique(pages)), encoding="utf-8", newline="\n")
    if (racine / "admin").is_dir():
        (racine / "admin/.htaccess").write_text(
            f'<IfModule mod_headers.c>\n  Header always set Content-Security-Policy "{POLITIQUE_ADMIN}"\n</IfModule>\n',
            encoding="utf-8", newline="\n")
    for texte, nombre in vus.items():
        if not nombre:
            print(f"::warning::Texte introuvable, à revoir dans preparer_ovh.py : {texte}")
    print(f"Version OVH prête : {len(fichiers)} fichiers texte examinés.")


if __name__ == "__main__":
    main()
