"""Rend, avec scripts/build_site.py, les blocs que l'éditeur « Mon équipe » reproduit en JavaScript.

Usage : python rendu_python.py > attendu.json  (appelé par equipe-rendu.test.js)
"""
import json
import os
import sys

RACINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
sys.path.insert(0, os.path.join(RACINE, "scripts"))
import build_site as b  # noqa: E402

# Cas limites de la mise en forme (Markdown réduit du site).
CAS = [
    '**gras** et *ital* et _sous_ [lien](https://x.org/a?b="c")',
    "p < 0.05 et 3 > 2",
    r"\*pas italique\*",
    r"a \_b\_ c",
    "snake_case_mot",
    "- un\n- deux\n\n## Titre\n\ntexte\nsuite",
    "é*accent*é",
    "*Lewy*, **β-amyloïde**",
    "### Sous-titre\nsuite ignorée",
    "* étoile\n* liste",
    "x **gras *imbriqué* fin** y",
    "  \n\n  ",
    "## **Titre gras**",
]

equipes, membres = b.load_teams(), b.load_members()
sortie = {"equipes": {}, "membres": {}, "cas": [[c, b.md(c)] for c in CAS]}
news = b.load_news()
for t in equipes:
    n = t["num"]
    sortie["equipes"][str(n)] = {
        "vie": b.team_life(t, news),
        "entete": b.team_hero(t, membres),
        "onglets": b.team_tabs(t, b.read("equipe-%d.html" % n)),
        "presentation": b.md(t.get("presentation", ""), "lead-p"),
        "axes": b.axes_block(t, membres),
        "membres": b.team_members(membres, n),
        "encart": b.team_aside(t, membres),
        "portraits": b.THEME_PORTRAITS.get(str(n), []),
        "formation": 'id="formation"' in b.read("equipe-%d.html" % n),
    }
for m in membres:
    sortie["membres"][m["id"]] = b.md(m["presentation"])
# Tester aussi la section facultative tant qu’aucune équipe ne l’a renseignée.
financements = [{"organisme": "Institut A & B", "texte": "Une étude", "logo": "assets/img/equipes/equipe-5-logo.png"},
                {"organisme": "Fondation", "texte": "Une deuxième étude"}, {}]
exemple = {"num": 2, "publications_phares": [], "financements": b.funding_entries(financements, "test")}
sortie["financement"] = {"fiches": financements, "section": b.team_funding(exemple), "onglets": b.team_tabs(exemple, "")}
sortie["actualites"] = {"liste": b.news_list(news), "filtres": b.news_filters(news)}
# Aucune réunion de démonstration n’est ajoutée aux contenus publiés.
serie = {"id": "reunion-test", "titre": "Réunion", "date": "2027-01-12", "date_fr": "12/01/2027",
         "categorie": "Séminaire", "equipe": "1", "evenement": True, "heure": "14:30",
         "lieu": "Salle A & B", "recurrence": {"frequence": "quinzaine", "fin": "2027-06-29"},
         "resume": "Réunion de test", "corps_html": ""}
sortie["serie"] = {"fiche": serie, "vie": b.team_life({"num": 1}, [serie]), "liste": b.news_list([serie])}
json.dump(sortie, sys.stdout, ensure_ascii=True)
