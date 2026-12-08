"""Draw the visible mentoring paths, with a named leaf for every occurrence of a mentor."""
from html import escape
from random import Random


def roots():
    # A taproot and lateral roots carry the silhouette below the soil line.
    rng = Random(43)
    lines = []
    for side in (-1, 1):
        for i in range(5):
            reach = (39 + i * 27) * side
            end = 399 - i * 11 + rng.uniform(-3, 3)
            x, y = 380 + reach, end
            bend = 380 + reach * .48
            lines.append(f'<path class="nt-rootwood" d="M{380+side*3} 327 '
                         f'C{380+side*8} 348 {bend:.1f} {end-8:.1f} {x:.1f} {y:.1f} '
                         f'C{bend:.1f} {end-4:.1f} {380+side*7} 352 {380-side*3} 332Z"/>')
            for j in (0, 1):
                dx = side * (11 + rng.uniform(1, 12))
                sx = x - side * (6 + j * 7)
                sy = y - j * 2
                lines.append(f'<path class="nt-rootlet" d="M{sx:.1f} {sy:.1f}q{dx*.5:.1f} 0 {dx:.1f} 9'
                             f't{dx*.65:.1f} 8m{-dx*.65:.1f} -8q1 7 {dx*.4:.1f} 12"/>')
    return "".join(lines)


def botanical_plate(member, mentors, source_url):
    nodes = []

    def visit(people, parent, level):
        for person in people:
            index = len(nodes)
            nodes.append({"person": person, "parent": parent, "level": level})
            visit(person.get("mentors", []), index, level + 1)

    visit(mentors, None, 1)
    svg = ['<div class="nt-plate">']
    if len(nodes) > 3:
        svg.append('<button class="nt-zoom" type="button" aria-pressed="false" aria-label="Agrandir le dessin" title="Agrandir le dessin">'
                   '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" '
                   'stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/>'
                   '<path d="m15.4 15.4 5 5M7 10h6"/><path class="nt-plus" d="M10 7v6"/></svg></button>')
    svg.append('<div class="nt-canvas"><svg class="nt-botany" role="group" viewBox="0 0 760 470" '
               'aria-labelledby="nt-plate-title nt-plate-desc"><title id="nt-plate-title">Arbre des encadrements</title>'
               '<desc id="nt-plate-desc">Chaque feuille porte le nom d’un encadrant. Les branches partent du tronc '
               'et remontent jusqu’à trois générations.</desc><defs>'
               '<linearGradient id="nt-leaf-wash" x2=".3" y2="1" gradientUnits="objectBoundingBox">'
               '<stop stop-color="#fff" stop-opacity=".32"/><stop offset=".57" stop-color="#fff" stop-opacity="0"/>'
               '<stop offset="1" stop-color="#425337" stop-opacity=".12"/></linearGradient>'
               '<path id="nt-outline" d="M-100 4C-86-10-83-21-67-32Q-47-47-26-46'
               'C-4-53 20-47 40-40Q69-30 86-15L101-7Q86 0 78 12C58 39 29 46 5 48'
               'Q-20 53-40 42C-68 36-88 18-100 4Z"/>'
               '<g id="nt-lamina"><use class="nt-blade" href="#nt-outline"/><use fill="url(#nt-leaf-wash)" href="#nt-outline"/>'
               '<path class="nt-midrib" d="M-98 4Q-55 27-9 26T96-6"/>'
               '<path class="nt-vein" d="M-65 16q-9-13-10-25m27 30q-14 5-19 4m43-1q-7 9-15 12'
               'm41-11q6 8 14 12m10-16q10 4 18 2m18-15q9-13 9-24M-59-28q8 4 13 12m50-25 14 10"/>'
               '</g></defs><g class="nt-ground" aria-hidden="true"><ellipse class="nt-soilwash" cx="380" cy="337" rx="141" ry="9"/>'
               '<path class="nt-earth" d="M220 336q38 2 72-1t54 0m55 0q20-2 42 0t45 0m8 1 32-1"/>')
    svg.append(roots())
    svg.append('<path class="nt-rootwood" d="M375 329q3 19-4 34t1 25q-2 10-10 18 13-9 12-18'
               't1-23q8-20 8-35Z"/><path class="nt-rootlet" d="M372 380q-6 7-13 9t-6 9m15-3q3 6 1 11"/>'
               '<path class="nt-trunk" d="M350 339c21-4 23-19 24-37l1-23 7-6 3 19'
               'c-2 21-2 39 22 47-13-1-21-5-26-8-7 5-18 7-31 8Z"/>'
               '<path class="nt-bark" d="M365 335q13-8 13-27l1-20m2 32q1 9 10 14m-12-10-4 6"/></g>')
    for n in nodes:
        svg.append(f'<path class="nt-limb" data-level="{n["level"]}" aria-hidden="true"/>')
    for i, n in enumerate(nodes):
        person, parent = n["person"], n["parent"]
        name = escape(person["name"], quote=True)
        child = escape(member["nom_complet"] if parent is None else nodes[parent]["person"]["name"], quote=True)
        level = n["level"]
        url = escape(source_url(person), quote=True)
        label = f"{name}, génération {level}, encadrement de {child}"
        svg.append(f'<g class="nt-specimen" role="button" tabindex="-1" aria-pressed="false" aria-label="{label}" '
                   f'data-index="{i}" data-parent="{parent if parent is not None else ""}" data-name="{name}" '
                   f'data-child="{child}" data-level="{level}" data-url="{url}"><title>{label}</title>'
                   '<g class="nt-leaf-shape"><use href="#nt-lamina"/></g>'
                   f'<text class="nt-leaf-name" text-anchor="middle" aria-hidden="true">{name}</text></g>')
    svg.append('</svg></div><p class="nt-key">Sélectionnez une feuille pour suivre sa lignée.</p></div>')
    first = nodes[0]["person"]
    svg.append('<div class="nt-reader"><div aria-live="polite" aria-atomic="true">'
               f'<a class="nt-selected-name" href="{escape(source_url(first), quote=True)}">{escape(first["name"])}</a>'
               f'<small class="nt-selected-detail">Génération 1 · Encadrement de {escape(member["nom_complet"])}</small></div>')
    if len(nodes) > 1:
        svg.append('<div class="nt-step"><button type="button" data-step="-1" aria-label="Rameau précédent">←</button>'
                   '<button type="button" data-step="1" aria-label="Rameau suivant">→</button></div>')
    svg.append('</div>')
    return "".join(svg)
