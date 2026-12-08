<img src="assets/img/brand/emblem.svg" width="68" alt="">

# UMR-S 1144 · Optimisation thérapeutique en neuropharmacologie

Bienvenue sur le dépôt du site de l’UMR-S 1144, unité de recherche de l’Inserm et de l’Université Paris Cité. Sur **[umrs1144.fr](https://umrs1144.fr/)**, découvrez les cinq équipes, les personnes qui les composent et leurs travaux.

[Rencontrer les équipes](https://umrs1144.fr/equipes.html) · [Trouver un membre](https://umrs1144.fr/membres.html#explorateur) · [Lire les publications](https://umrs1144.fr/publications.html) · [Suivre les thèses](https://umrs1144.fr/theses.html)

## Mettre à jour le site

Vous avez un portrait à ajouter, une actualité à partager ou un axe de recherche à préciser ? L’équipe éditoriale peut le faire depuis l’[administration du site](https://umrs1144.fr/admin/). Pour une première connexion, suivez le [guide d’administration](admin/LISEZMOI.md).

| Vous souhaitez… | Rubrique à ouvrir |
| --- | --- |
| Ajouter un portrait ou corriger une fonction | **Membres**. La fiche alimente aussi l’annuaire et la page de l’équipe. |
| Présenter un projet ou ajouter une photo au diaporama | **Équipes**. Ouvrez la fiche de l’équipe concernée. |
| Annoncer un séminaire ou une offre | **Actualités**. La case *Événement* alimente l’agenda et la catégorie *Annonce* alimente la page *Rejoindre l’unité*. |
| Changer le lien vers un outil interne | **Intranet**. Les documents internes restent dans l’espace Fichiers de La Suite numérique. |

L’enregistrement nécessite un accès en écriture au dépôt. Les contenus sont publics. Pour les portraits, demandez l’accord des personnes photographiées.

## Prévisualiser une modification

Depuis la racine du dépôt, lancez ces deux commandes avec Python 3, puis ouvrez [la version locale](http://localhost:8000/).

```sh
python3 scripts/build_site.py
python3 -m http.server 8000 --bind 127.0.0.1
```

Modifiez les fiches dans [content/](content/). Le menu et le pied de page se trouvent dans [partials/](partials/). Pour corriger un bloc HTML délimité par les commentaires `nom:debut` et `nom:fin`, modifiez sa source puis relancez la génération.

## Comment les changements arrivent en ligne

Chaque modification de `main` déclenche **Publier le site** sur GitHub Actions. Ce workflow actualise les données, génère les pages et publie la copie GitHub Pages. **Préparer la version OVH** en reprend ensuite les fichiers pour alimenter la branche `ovh`, utilisée par OVHcloud pour servir **umrs1144.fr**. Les contributions se font sur `main`. En cas d’erreur, le détail figure dans le [journal des publications](https://github.com/UMRs1144/umrs1144.github.io/actions).

<details>
<summary><strong>Repères pour la maintenance</strong></summary>

**Publications et thèses.** Une actualisation quotidienne interroge PubMed, ORCID et theses.fr. Pour reporter les changements du registre des thèses dans l’annuaire, lancez `python3 scripts/fetch_theses.py`, puis `python3 scripts/sync_doctorants.py` pour examiner les ajouts, mises à jour et retraits proposés. L’option `--appliquer` les enregistre. Le rattachement à une équipe doit être vérifiable. Les [HDR documentées](content/hdr.json), les [soutenances confirmées](content/soutenances-confirmees.json) et les [arrivées annoncées](content/theses-en-attente.json) complètent l’arbre doctoral.

**Import de l’annuaire.** Pour fusionner une liste Excel avec les fiches existantes, utilisez `python3 scripts/import_membres.py "liste.xlsx"` avec le module `openpyxl`. Le script conserve les fonctions déjà saisies dans l’administration.

**Images et identité visuelle.** Les [sources graphiques](assets/brand/sources/) regroupent les dessins et les signatures institutionnelles. Les couleurs et les polices sont définies dans la [feuille de style](assets/css/style.css). Les [outils de traitement des images](scripts/variantes_images.py) préparent notamment les miniatures de portraits.

</details>
