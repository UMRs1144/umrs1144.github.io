"""Copie de publication. Les fichiers sources et le dépôt restent intacts."""
import json
from pathlib import Path
import shutil
import sys


def diffuser(root, sortie):
    root, sortie = root.resolve(), sortie.resolve()
    if sortie.exists() or root in sortie.parents:
        raise ValueError("Prévoir un répertoire neuf en dehors du dépôt.")
    dossier = root / 'assets/img/membres'
    photos = set()
    for path in (root / 'content/membres').glob('*.json'):
        photo = (json.loads(path.read_text(encoding='utf-8')).get('photo') or '').strip().lstrip('/')
        if not photo:
            continue
        fichier = (root / photo).resolve()
        if root / 'assets' not in fichier.parents:
            raise ValueError("Chemin de portrait invalide")
        for suffixe in ('', '.portrait.webp', '.portrait-mini.webp'):
            public = fichier.with_name(fichier.name + suffixe)
            if not public.is_file() or public.is_symlink():
                raise ValueError("Portrait ou dérivé manquant")
            photos.add(public)

    def ignorer(rep, noms):
        parent = Path(rep)
        if parent == root:
            return {'.git'}
        if parent == root / 'content':
            return {'actualites', 'offres.json', 'membres', 'adresses.json', 'exploration.json'}
        if parent == dossier or dossier in parent.parents:
            return {n for n in noms if (parent / n).is_symlink() or
                    (not (parent / n).is_dir() and parent / n not in photos)}
        return set()

    shutil.copytree(root, sortie, ignore=ignorer, symlinks=True)
    return len(photos) // 3


if __name__ == '__main__':
    print(diffuser(Path(__file__).parents[2], Path(sys.argv[1])), 'portraits actifs copiés.')
