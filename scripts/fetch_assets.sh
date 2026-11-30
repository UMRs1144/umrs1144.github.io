#!/usr/bin/env bash
# Récupère les images et documents de l'ancien site depuis le Wayback Machine (archive.org).
# À lancer une fois depuis la racine du dépôt : bash scripts/fetch_assets.sh
# Les fichiers déjà présents ne sont pas retéléchargés.
set -u
cd "$(dirname "$0")/.."
mkdir -p assets/img assets/docs
BASE="https://web.archive.org/web/2026"
ORIG="https://www.umrs1144.com/uploaded"
fail=0
get() { # $1 = mode (im_ ou id_), $2 = fichier d'origine, $3 = destination
  if [ -s "$3" ]; then echo "ok (déjà là) $3"; return; fi
  if curl -fsSL --retry 3 --retry-delay 5 -o "$3.tmp" "$BASE$1/$ORIG/$2"; then mv "$3.tmp" "$3"; echo "ok $3"; else rm -f "$3.tmp"; echo "ÉCHEC $3" >&2; fail=1; fi
}
get im_ "carte-accueil-2025%281%29.jpg" "assets/img/accueil.jpg"
get im_ "taches-collectives-recadra-es.jpg" "assets/img/taches-collectives.jpg"
get im_ "pgp-gfap-8-5-8-pg-027-rescala-1-2.jpg" "assets/img/equipe3-bhe.jpg"
get im_ "plethysmo-camille-3-recadra-e.jpg" "assets/img/plethysmographie.jpg"
get im_ "photol2-jpg.jpg" "assets/img/laboratoire-l2.jpg"
get im_ "photo-fac-2-jpg.jpg" "assets/img/radiopharmacologie.jpg"
get im_ "wt3-14070-grille-b1-0009-1-2.jpg" "assets/img/met-vaisseau.jpg"
get im_ "series001-gfap-1-3.jpg" "assets/img/astrocytes-gfap.jpg"
get im_ "microtep-scan.jpg" "assets/img/microtep.jpg"
get im_ "actualite_image/859be2f514191c6e6164b83614fe70151782139279.jpg" "assets/img/news-224.jpg"
get im_ "actualite_image/614c4a5f4d19c4df7b5880e9be2702161776590594.jpg" "assets/img/news-223.jpg"
get im_ "actualite_image/c6d74ed243fd1c04aaf641bec267839c1734083915.jpg" "assets/img/news-221.jpg"
get im_ "actualite_image/1b5ba2a45ceba68415dabc2d27c8df0b1696317443.png" "assets/img/news-220.png"
get im_ "actualite_image/f1475aed1a6ef80bc074feeea71c8f7e1688213772.png" "assets/img/news-218.png"
get id_ "publications-compla-tes-team-2-final%281%29.pdf" "assets/docs/publications-equipe2-2012-2017.pdf"
get id_ "publications-equipe3-u1144-2012-2017-version-finale.pdf" "assets/docs/publications-equipe3-2012-2017.pdf"
get id_ "la-perfusion-ca-ra-brale-in-situ.pdf" "assets/docs/perfusion-cerebrale-in-situ.pdf"
get id_ "plateau-dexploration-pla-thysmo.pdf" "assets/docs/plateau-exploration-physiologique.pdf"
[ "$fail" = 0 ] && echo "Terminé." || echo "Certains fichiers manquent : le site affichera alors la copie archivée."
exit 0
