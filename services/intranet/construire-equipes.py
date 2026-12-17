"""Embarque les titres et les vignettes du site public dans le sélecteur Drupal."""
import html
import json
import re
from pathlib import Path
import shutil
import sys

racine = Path(__file__).resolve().parents[2]
sortie = Path(sys.argv[1])
catalogue = {}
for fiche in sorted((racine / "content/equipes").glob("equipe-*.json")):
    equipe = json.loads(fiche.read_text(encoding="utf-8"))
    numero = equipe["num"]
    entree = {"titre": equipe["titre"].replace("« ", "«\u00a0").replace(" »", "\u00a0»")}
    if equipe.get("illustration"):
        image = (racine / equipe["illustration"]).resolve()
        if not image.is_relative_to(racine / "assets/img"):
            raise ValueError(f"Illustration hors du dossier des images pour l’équipe {numero}")
        variante = image.with_suffix(".webp")
        source = variante if variante.is_file() else image
        nom = f"vignette-{numero}{source.suffix}"
        shutil.copyfile(source, sortie / nom)
        entree["image"] = nom
    catalogue[numero] = entree
(sortie / "catalogue.json").write_text(json.dumps(catalogue, ensure_ascii=False), encoding="utf-8")

# Les <use> externes sont bloqués dans le cadre isolé. Embarquer les planches
# avec des identifiants distincts pour les motifs et les dégradés homonymes.
planches = []
for nom in ("herbier", "estampes", "escale"):
    svg = (racine / f"assets/img/brand/{nom}.svg").read_text(encoding="utf-8")
    svg = re.sub(r'(id="|href="#|url\(#)', rf"\g<1>apercu-{nom}-", svg)
    planches.append(svg)
(sortie / "planches.svg.html").write_text("".join(planches), encoding="utf-8")

# Liste fermée des pages réellement publiées, hors redirections et pages techniques.
pages = {}
for fichier in sorted(racine.glob("*.html")):
    source = fichier.read_text(encoding="utf-8")
    if "<main" not in source or 'http-equiv="refresh"' in source:
        continue
    titre = re.search(r"<title>(.*?)</title>", source).group(1)
    pages[fichier.name] = html.unescape(titre.removesuffix(" | UMR-S 1144"))
(sortie / "pages.json").write_text(json.dumps(pages, ensure_ascii=False), encoding="utf-8")
