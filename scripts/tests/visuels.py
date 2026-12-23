"""Contrôle local facultatif de l'annuaire bilingue. Utiliser sur un site généré."""
import argparse
import json
from pathlib import Path
import shutil
from urllib.request import urlopen

from playwright.sync_api import sync_playwright


def capture(page, element, target):
    page.evaluate("document.fonts.ready")
    box = page.locator(element).first.bounding_box()
    assert box, element
    x, y = page.evaluate("[scrollX,scrollY]")
    page.screenshot(path=target, clip=dict(box, x=box['x'] + x, y=box['y'] + y),
                    full_page=True, animations='disabled')


def verify(browser, url, output, width, en, dark, graph):
    page = browser.new_page(viewport={'width': width, 'height': 980}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if dark:
        page.add_init_script('localStorage.setItem("umrs1144-theme","dark")')
    name = 'people' if en else 'membres'
    path = output / (name + '-' + str(width) + ('-sombre' if dark else '') + '.png')
    page.goto(url + name + '.html#constellation')
    page.locator('.mbx-node').first.wait_for()
    page.mouse.move(0, 0)
    assert page.locator('.mbx-node').count() == len(graph['membres'])
    assert page.locator('.mbx-region').count() == graph['totaux']['equipes']
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), path
    capture(page, '.mbx-const', path)
    first = page.locator('.mbx-node[tabindex="0"]')
    first.focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    assert page.locator('.mbx-node.is-picked').count() == 1
    page.keyboard.press('Escape')
    assert not page.locator('.mbx-node.is-picked').count()
    page.locator('#mbx-scope').select_option('')
    assert str(len(graph['references'])) in page.locator('.mbx-paper-count').inner_text()
    if len(graph['references']) > 1:
        page.locator('.mbx-next').click()
        assert page.locator('.mbx-page').inner_text().startswith('2 /')
        page.locator('.mbx-prev').click()
    assert not errors, errors
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', help='Adresse de la racine du site généré')
    parser.add_argument('sortie', type=Path, help='Dossier de captures hors du dépôt')
    args = parser.parse_args()
    args.sortie.mkdir(exist_ok=True, parents=True)
    url = args.url.rstrip('/') + '/'
    with urlopen(url + 'assets/data/membres.json', timeout=10) as response:
        graph = json.load(response)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for width, en, dark in [(1440, False, False), (390, False, False),
                                (1440, True, True), (390, True, True)]:
            verify(browser, url, args.sortie, width, en, dark, graph)
        page = browser.new_page(java_script_enabled=False)
        for directory in ['membres', 'people']:
            page.goto(url + directory + '.html')
            assert page.locator('.co-nav a[href^="publications/"]').is_visible()
            assert page.locator('#annuaire-liste .member').count() == len(graph['membres'])
        browser.close()
    print('Annuaire, réseau et lecture sans script vérifiés.')


if __name__ == '__main__':
    main()
