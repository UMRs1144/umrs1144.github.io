#!/usr/bin/env bash
# Construit l'intranet dans un dossier : bash construire.sh DOSSIER
# Si DOSSIER contient déjà une version, elle est mise à jour (correctifs de sécurité compris).
set -euo pipefail
source="$(cd "$(dirname "$0")" && pwd)"
cible="$1"
# Le profil est entièrement reconstruit : un fichier retiré de services/intranet disparaît aussi de la branche.
rm -rf "$cible/profiles/umrs1144"
mkdir -p "$cible/umrs1144" "$cible/profiles/umrs1144/src/Controller" "$cible/profiles/umrs1144/src/Form"
cp "$source/composer.json" "$cible/composer.json"
cp "$source/reglages.php" "$cible/umrs1144/reglages.php"
cp "$source/tache.php" "$cible/umrs1144/tache.php"
cp "$source/sauvegarde.php" "$cible/umrs1144/sauvegarde.php"
cp "$source/secours.php" "$cible/umrs1144/secours.php"
cp "$source/actualiser.php" "$cible/actualiser.php"
cp "$source/publier-site.php" "$cible/publier-site.php"
printf 'Require all denied\n' > "$cible/umrs1144/.htaccess"
p="$cible/profiles/umrs1144"
cp "$source/umrs1144.info.yml" "$source/umrs1144.install" "$source/umrs1144.profile" "$source/umrs1144.routing.yml" "$source/umrs1144.permissions.yml" "$p/"
cp "$source/umrs1144.links.yml" "$p/umrs1144.links.menu.yml"
cp "$source/Reinitialisation.php" "$source/Annuaire.php" "$source/Accueil.php" "$source/Frequentation.php" "$source/Erreurs.php" "$source/Salons.php" "$source/Equipe.php" "$source/Unite.php" "$p/src/Controller/"
cp "$source/Depart.php" "$source/Demandes.php" "$source/Evenements.php" "$source/Verification.php" "$source/Securite.php" "$source/Retablir.php" "$source/ImportMembres.php" "$source/ResponsablesEquipes.php" "$source/DelegationEquipe.php" "$source/EtudesEquipe.php" "$source/DroitsUnite.php" "$p/src/Form/"
cp "$source/DoubleEtape.php" "$source/Umrs1144ServiceProvider.php" "$source/Connexion.php" "$source/Depot.php" "$source/ConflitException.php" "$source/PagePublique.php" "$source/Rubriques.php" "$p/src/"
cp "$source/umrs1144.libraries.yml" "$p/"
cp -R "$source/interface" "$p/"
cp "$source/../../partials/resultat.html" "$source/../../partials/lecture.html" "$source/../../partials/question.html" "$p/interface/"
cp -R "$source/../../scripts/portraits/portrait.js" "$source/../../scripts/portraits/pico" "$p/interface/"
cp "$source/../../assets/css/fil-actualites.css" "$p/interface/actualites-unite.css"
cp "$source/../../assets/js/recurrence.js" "$source/../../assets/js/fil-actualites.js" "$p/interface/"
php "$source/construire-actualites.php" "$p/interface/fil-actualites.json"
mkdir -p "$p/interface/equipes"
python3 "$source/construire-equipes.py" "$p/interface/equipes"
cp "$source/../../assets/img/navigation.svg" "$p/interface/equipes/"
cp "$source/../../assets/img/brand/emblem-light.svg" "$p/interface/equipes/unite.svg"
cp "$source/../../assets/img/equipes/equipe-2-logo.webp" "$source/../../assets/img/equipes/equipe-5-logo.png" "$p/interface/equipes/"
cp "$source/../../assets/img/brand/courtyard-light.svg" "$p/interface/"
# La police des titres du site public, avec sa licence (SIL OFL).
mkdir -p "$p/interface/fonts"
cp "$source/../../assets/fonts/newsreader-normal.woff2" "$source/../../assets/fonts/newsreader-italic.woff2" "$source/../../assets/fonts/Newsreader-OFL.txt" "$p/interface/fonts/"
cp "$source/../../assets/img/brand/hero-planet.svg" "$p/logo.svg"
# Le navigateur ne transmet pas toujours la préférence de mouvement aux SVG de fond.
# Garder la même composition au repos pour les deux couches de la bannière.
for dessin in courtyard-light hero-planet; do
  sed 's|</svg>|<style>*{animation:none!important}</style></svg>|' \
    "$source/../../assets/img/brand/$dessin.svg" > "$p/interface/$dessin-fixe.svg"
done
cd "$cible"
COMPOSER_ROOT_VERSION=1.0.0 COMPOSER_ALLOW_SUPERUSER=1 composer update --no-dev --with-all-dependencies --no-interaction --no-progress --optimize-autoloader
# Les dépôts et listes d'exclusion des paquets empêcheraient de tout enregistrer dans la branche.
find . -mindepth 2 \( -name .git -o -name .gitignore \) -prune -exec rm -rf {} +
rm -f INSTALL.txt README.md
find core modules/contrib -type d -name tests -prune -exec rm -rf {} +
# OVHcloud interdit l'accès direct au cache PHP (opcache.restrict_api) : sans cette condition, Drupal affiche
# des avertissements qui bloquent l'installation et les mises à jour.
sed -i "s/if (function_exists('opcache_invalidate')) {/if (function_exists('opcache_invalidate') \&\& !ini_get('opcache.restrict_api')) {/" core/lib/Drupal/Component/Utility/OpCodeCache.php
grep -q "opcache.restrict_api" core/lib/Drupal/Component/Utility/OpCodeCache.php
# Fichiers propres au serveur : jamais dans la branche, jamais touchés par une mise à jour.
printf '/sites/default/settings.php\n/sites/default/files/\n' > .gitignore

# Après le scaffold Drupal, préfixer ses règles une seule fois, même en cas de reconstruction.
if grep -qx '# Fin des règles UMR-S 1144' .htaccess; then
  sed -i '1,/^# Fin des règles UMR-S 1144$/d' .htaccess
fi
{ cat "$source/apache.conf"; echo '# Fin des règles UMR-S 1144'; cat .htaccess; } > .htaccess.neuf
mv .htaccess.neuf .htaccess
# En cas de modification du script intégré, revoir et mettre à jour son empreinte.
python3 - "$source/interface/equipe.js" <<'PY'
import base64, hashlib, re, sys
from pathlib import Path
script = re.search(r'const SCRIPT_APERCU = `([\s\S]+?)`;', Path(sys.argv[1]).read_text()).group(1)
assert "sha256-" + base64.b64encode(hashlib.sha256(script.encode()).digest()).decode() in Path('.htaccess').read_text()
PY
printf 'User-agent: *\nDisallow: /\n' > robots.txt
