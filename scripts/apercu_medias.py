"""Simuler un lot de portraits, biographies ou illustrations hors du dépôt public."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SLOTS = ('visuel_question', 'scene_equipe')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def inventory(root):
    """Only public identifiers and the presence of assets, never contact information."""
    result = {'membres': {}, 'equipes': {}}
    for path in sorted((root / 'content/membres').glob('*.json')):
        card = read(path)
        result['membres'][path.stem] = {k: bool((card.get(k) or '').strip())
                                        for k in ('photo', 'presentation', 'presentation_en')}
    for path in sorted((root / 'content/equipes').glob('*.json')):
        team = read(path)
        result['equipes'][path.stem] = {k: bool((team.get(k) or {}).get('image')) for k in SLOTS}
    return result


def import_image(base, root, filename, folder, key):
    if not isinstance(filename, str) or Path(filename).is_absolute():
        raise ValueError(f'Nom de fichier relatif attendu pour {key}')
    source = (base / filename).resolve()
    ext = source.suffix.lower()
    if base not in source.parents or not source.is_file() or ext not in ('.jpg', '.jpeg', '.png', '.webp'):
        raise ValueError(f'Image locale JPG, PNG ou WebP attendue dans le lot pour {key}')
    target = Path('assets/img') / folder / ('apercu-' + key + ext)
    (root / target).parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(source, root / target)
    return target.as_posix()


def populate(root, batch):
    data = read(batch)
    if not isinstance(data, dict) or set(data) - {'membres', 'equipes'}:
        raise ValueError('Rubriques prévues dans le lot de médias : membres et equipes')
    for folder, edits in data.items():
        if not isinstance(edits, dict):
            raise ValueError(f'Fiches attendues dans {folder}')
        fields = SLOTS if folder == 'equipes' else ('photo', 'presentation', 'presentation_en')
        for key, changes in edits.items():
            path = root / 'content' / folder / (key + '.json')
            if not re.fullmatch(r'[a-z0-9-]+', key) or not path.is_file():
                raise ValueError(f'Fiche inconnue dans {folder} : {key}')
            if not isinstance(changes, dict) or set(changes) - set(fields):
                raise ValueError(f'Champ inconnu dans {key}')
            card = read(path)
            for k, value in changes.items():
                if k in SLOTS:
                    if not isinstance(value, dict):
                        raise ValueError(f'Illustration invalide pour {key}')
                    if value.get('image'):
                        value['image'] = import_image(batch.parent, root, value['image'], folder, key + '-' + k)
                elif not isinstance(value, str) or '<' in value:
                    raise ValueError(f'Texte sans HTML ou fichier attendu pour {key}')
                elif k == 'photo' and value:
                    value = import_image(batch.parent, root, value, folder, key)
                card[k] = value
            path.write_text(json.dumps(card, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def preview(batch, dest):
    if any(path == ROOT or ROOT in path.parents for path in (batch, dest)):
        raise ValueError('Conserver le lot et sa copie de travail hors du dépôt public.')
    if dest.exists():
        raise ValueError('Choisir un nouveau répertoire de travail.')
    # The copy needs neither Git credentials nor the intranet or an editorial session.
    shutil.copytree(ROOT, dest, ignore=shutil.ignore_patterns(
        '.git', '.github', 'node_modules', 'intranet', 'admin', '__pycache__', '.reports'))
    populate(dest, batch)
    modules = str(ROOT / 'scripts/portraits/node_modules')
    env = dict(os.environ, NODE_PATH=os.pathsep.join(filter(None, (modules, os.environ.get('NODE_PATH')))))
    subprocess.run(['node', 'scripts/portraits/preparer.js'], cwd=dest, env=env, check=True)
    subprocess.run([sys.executable, 'scripts/build_site.py'], cwd=dest, check=True)
    print(f'Aperçu local uniquement. Ne pas publier ce dossier : {dest}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventaire', action='store_true', help='Afficher la présence des médias au format JSON')
    parser.add_argument('lot', nargs='?', type=Path, help='Fichier JSON privé, à côté des images')
    parser.add_argument('sortie', nargs='?', type=Path, help='Nouveau dossier de travail privé')
    args = parser.parse_args()
    if args.inventaire:
        print(json.dumps(inventory(ROOT), ensure_ascii=False, indent=2))
    elif args.lot and args.sortie:
        try:
            preview(args.lot.resolve(), args.sortie.resolve())
        except (ValueError, OSError, subprocess.CalledProcessError) as error:
            parser.error(str(error))
    else:
        parser.error('Préciser le lot et le dossier de sortie ou --inventaire.')


if __name__ == '__main__':
    main()
