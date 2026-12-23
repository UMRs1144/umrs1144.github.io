"""Rend, avec scripts/build_site.py, les blocs que l'éditeur « Mon équipe » reproduit en JavaScript.

Usage : python rendu_python.py > attendu.json  (appelé par equipe-rendu.test.js)
"""
from contextlib import redirect_stdout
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

# Réserver stdout au JSON, y compris si une fiche déclenche un avertissement.
with redirect_stdout(sys.stderr):
    equipes, membres = b.load_teams(), b.load_members()
sortie = {"equipes": {}, "membres": {}, "cas": [[c, b.md(c)] for c in CAS]}
news = [n for n in b.load_news() if not b.is_funding(n)]
sprite = b.read("assets/img/navigation.svg")
for item in news:
    path, _ = b.bulletins.visual(item["categorie"], sprite)
    item.update(category_image=path, category_key=path.split("/")[-1][:-4])
for t in equipes:
    n = t["num"]
    sortie["equipes"][str(n)] = {
        "vie": b.team_life(t, news),
        "entete": b.team_hero(t, membres),
        "onglets": b.team_tabs(t, b.read("equipe-%d.html" % n)),
        "presentation": b.md(t.get("presentation", ""), "lead-p", t.get("illustrations", [])),
        "axes": b.axes_block(t, membres),
        "membres": b.team_members(membres, n),
        "encart": b.team_aside(t, membres),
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
serie = {"category_key": "calendar", "category_image": "assets/actualites/calendar.svg",
         "date_evenement": "2027-01-12", "date_publication": "", "id": "reunion-test", "titre": "Réunion", "date": "2027-01-12", "date_fr": "12/01/2027",
         "categorie": "Séminaire", "equipe": "1", "evenement": True, "heure": "14:30",
         "lieu": "Salle A & B", "recurrence": {"frequence": "quinzaine", "fin": "2027-06-29"},
         "resume": "Réunion de test", "corps_html": ""}
sortie["serie"] = {"fiche": serie, "vie": b.team_life({"num": 1}, [serie]), "liste": b.news_list([serie])}
figures = [{"image": "assets/img/equipes/equipe-5-logo.png", "apres": i, "alt": "Logo du groupe",
            "legende": "Illustration %d & crédit" % k} for k, i in enumerate([1, 0, 1, 3, 4])]
texte = "Début **gras**.\n\n- A\n- B\n\nFin."
axe = {"num": 4, "axes": [{"titre": "Biologie", "texte": texte, "illustrations": figures}]}
sortie["images"] = {"texte": texte, "figures": figures, "fiche": axe, "axes": b.axes_block(axe),
                    "presentation": b.md(texte, "lead-p", figures)}
with redirect_stdout(sys.stderr):
    publications, _ = b.load_catalogue(membres)
articles = b.publication_html.public_articles(publications)
sources = b.focus.sources(articles)
options_science = json.loads(b.read("content/science-ouverte.json"))["science"]
choix = b.open_science.select(equipes, sources, news, options_science)
b.member_sections.attach(membres, [], sources)
sortie["science"] = dict(config=options_science, notices=[s for s in sources if s.get("affilie")],
                         pages=[b.open_science.page(choix, options_science, en)[0] for en in (False, True)])
for equipe in equipes:
    sortie['equipes'][str(equipe['num'])]['encart'] = b.team_aside(equipe, membres)
sortie["focus"] = {}
sortie["lecture"] = {}
for langue, lignes in (("fr", news), ("en", list(b.english_news(news)))):
    labels = json.loads(b.read("content/accueil-" + langue + ".json"))
    options = b.home.options_for(lignes, articles, labels, b.picture, lambda n: "", langue == "en")
    sortie["focus"][langue] = {k: v["principal"] for k, v in options.items()}
    sortie["lecture"][langue] = {}
    for n in lignes:
        if n['categorie'] not in ('Résultats', 'Results'):
            continue
        row = b.focus.match(n.get('lien_article'), sources)
        photo = b.picture(n['image'], n.get('alt', '')) if n.get('image') else ''
        sortie["lecture"][langue][n["id"]] = [row, b.focus.detail(n, langue == "en", row, photo)]
sortie["questions"] = []
exemple = dict(image="assets/img/met-vaisseau.jpg", alt="Essai", alt_en="Test", legende="Image & test",
               legende_en="Picture & test", credit="Atelier", licence="CC0", source="https://example.org", cadre="haut")
for t in equipes:
    num = str(t["num"])
    questions = dict(fr=json.loads(b.read("content/questions-equipes.json"))[num],
                     en=json.loads(b.read("content/questions-equipes-en.json"))[num],
                     resume_en=json.loads(b.read("content/teams-en.json"))[num].get("summary"))
    for options in ({}, dict(visuel_question=dict(exemple, type="donnees"), scene_equipe=dict(exemple, type="contexte"),
                             liens_question="off", focus_question="off"),
                    dict(parcours_question=[dict(cible="annuaire"), dict(cible="axes", affichage="off"),
                                                dict(cible="contact", fr="Contacter", en="Get in touch")], texte_question_en="Test"),
                    dict(visuel_question=dict(affichage="off"), affichage_question="off")):
        fiche = dict(t, **options)
        for en in (True, False):
            texte = questions["en" if en else "fr"]
            resume = questions["resume_en"] if en else fiche.get("resume")
            question = b.team_media.question(fiche, texte, resume, news, b.picture, en)
            carte = b.team_media.figure(b.team_media.visual(fiche, "visuel_question", news, en), b.picture, en, where="home")
            scene = b.team_media.figure(b.team_media.visual(fiche, "scene_equipe", news, en), b.picture, en, where="scene")
            sortie["questions"].append([num, questions, options, en, dict(question=question, carte=carte, scene=scene, focus=b.team_media.result(fiche, news, en))])
sortie["profils"] = []
exemple = dict(id="test", grade="TCH", role_equipe="", categorie="permanent", fonction="", equipe="1",
               presentation="Exemple", presentation_en="Example", parcours_fiche=[
                   dict(cible="question", texte_fr="Mission ?", texte_en="Mission?", en="My task"),
                   dict(cible="focus", selection=["exemple"]), dict(cible="presentation", visible_en="off"),
                   dict(cible="ressources", texte_fr="[Lien](https://example.org/)", texte_en="Resource")])
notice = dict(id='exemple', titre='Exemple & test', titre_en='Example', resume_en='Body')
for m in [*membres, exemple]:
    donnees = [notice] if m is exemple else []
    for anglais in (False, True):
        sortie["profils"].append([m["id"], exemple if m is exemple else None, donnees, anglais,
                                  b.member_sections.sections(dict(m, focus_lies=donnees), b.team_role(m), b.md, anglais)])
json.dump(sortie, sys.stdout, ensure_ascii=True)
