"""Contrôle local facultatif de l'annuaire bilingue. Utiliser sur un site généré."""
import argparse
from collections import defaultdict
from itertools import combinations
import json
from pathlib import Path
import shutil
from urllib.request import urlopen

from playwright.sync_api import sync_playwright


def capture(page, element, target):
    page.evaluate("document.fonts.ready")
    page.evaluate("window.scrollTo({top:0, behavior:'instant'})")
    box = page.locator(element).first.bounding_box()
    assert box, element
    x, y = page.evaluate("[scrollX,scrollY]")
    page.screenshot(path=target, clip=dict(box, x=box['x'] + x, y=box['y'] + y),
                    full_page=True, animations='disabled')


def verify_pairs(page, graph):
    teams = {m['id']: m['equipe'] for m in graph['membres']}
    pairs = defaultdict(list)
    for paper in graph['references']:
        authors = paper.get('signataires', paper['membres'])
        for a, b in combinations(sorted({teams[mid] for mid in authors} - {0}), 2):
            pairs[f'{a}-{b}'].append(paper)
    assert page.locator('.mbx-badge').count() == len(pairs)
    scope = page.locator('#mbx-scope')
    scope.select_option('')
    for key, papers in sorted(pairs.items()):
        badge = page.locator(f'.mbx-badge[data-pair="{key}"]')
        assert badge.locator('text').text_content() == str(len(papers))
        badge.click()
        assert scope.input_value() == key
        assert badge.get_attribute('aria-pressed') == 'true'
        assert int(page.locator('.mbx-paper-count').inner_text().split()[0]) == len(papers)
        assert page.locator('.mbx-paper-title').text_content() == papers[0]['titre']
        authors = papers[0].get('signataires', papers[0]['membres'])
        assert set(page.locator('.mbx-node.is-author').evaluate_all('(nodes) => nodes.map(n => n.dataset.id)')) == set(authors)
        year = page.locator('.mbx-year')
        if year.is_visible():
            oldest = year.locator('option').last.get_attribute('value')
            year.select_option(oldest)
            expected = sum(p['date'].startswith(oldest) for p in papers)
            assert int(page.locator('.mbx-paper-count').inner_text().split()[0]) == expected
            assert page.locator('.mbx-paper-meta').inner_text().startswith(oldest)
            page.locator('.mbx-column.is-current').click()
            assert year.input_value() == ''
    if pairs:
        badge.press('Space')
        assert scope.input_value() == ''
        badge.press('Enter')
        assert scope.input_value() == key
        badge.press('Escape')
        assert scope.input_value() == ''
    verify_labels(page)


def verify_labels(page):
    assert page.evaluate("""() => {
        const labels = [...document.querySelectorAll('.mbx-region-label, .mbx-count, .mbx-core-name, .mbx-names g')]
            .map(n => n.getBoundingClientRect());
        const box = document.querySelector('.mbx-const-svg').getBoundingClientRect();
        return labels.every((r,i) => r.left >= box.left && r.right <= box.right &&
            r.top >= box.top && r.bottom <= box.bottom &&
            labels.slice(i+1).every(q => r.bottom < q.top || r.top > q.bottom ||
                r.left > q.right || r.right < q.left));
    }"""), 'Un nombre ou un nom est masqué'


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
    verify_pairs(page, graph)
    # Exercise long surnames and the second label without relying on particular people.
    linked = [m for m in graph['membres'] if m.get('coauteurs')]
    if linked:
        author = max(linked, key=lambda m: len(m['nom']))
        partner = max((m for m in linked if m['id'] in author['coauteurs']), key=lambda m: len(m['nom']))
        page.locator(f'.mbx-node[data-id="{author["id"]}"]').click()
        scope = page.locator('#mbx-scope')
        scope.focus()
        scope.select_option(partner['id'])
        names = page.locator('.mbx-names g')
        assert names.count() == 2
        for i, member in enumerate([author, partner]):
            assert names.nth(i).locator('text').all_text_contents() == [member['prenom'], member['nom']]
        verify_labels(page)
        assert page.locator('.mbx-tip').is_hidden()
        page.locator('.mbx-badge').first.click()
        assert names.count() == 0
    first = page.locator('.mbx-node[tabindex="0"]')
    first.focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    assert page.locator('.mbx-node.is-picked').count() == 1
    for w in (390 if width > 580 else 1440, width):
        page.set_viewport_size(dict(width=w, height=980))
        page.wait_for_function('document.querySelector(".mbx-const-svg").viewBox.baseVal.width === (innerWidth<=580?432:760)')
        assert page.locator('.mbx-node.is-picked:focus').count() == 1
    page.keyboard.press('Escape')
    assert not page.locator('.mbx-node.is-picked').count()
    page.locator('#mbx-scope').select_option('')
    assert str(graph['totaux']['articles_cosignes']) in page.locator('.mbx-paper-count').inner_text()
    if graph['totaux']['articles_cosignes'] > 1:
        page.locator('.mbx-next').click()
        assert page.locator('.mbx-page').inner_text().startswith('2 /')
        page.locator('.mbx-prev').click()
    unlinked = next((m for m in graph['membres'] if not m['coauteurs'] and not m.get('direction')), None)
    if unlinked:
        star = page.locator('.mbx-node[data-id="' + unlinked['id'] + '"]')
        star.press('Enter')
        assert not page.locator('.mbx-paper-title').count()
        star.press('Escape')
        assert not page.locator('.mbx-node.is-picked').count()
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
