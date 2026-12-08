"""Lay out a botanical plate from the actual mentoring paths. Repeated ancestors keep both paths."""
from html import escape
from math import hypot, sqrt
from random import Random


def layout(mentors):
    def tips(node):
        return sum(tips(p) for p in node.get("mentors", [])) or 1

    def depth(group):
        return max((1 + depth(p.get("mentors", [])) for p in group), default=0)

    height = depth(mentors)
    nodes = []
    rng = Random(1144)

    def visit(group, left, right, parent, generation):
        weights = [sqrt(tips(p)) for p in group]
        total = sum(weights)
        x0 = nodes[parent]["x"] if parent is not None else 380
        for person, weight in zip(group, weights):
            end = left + (right - left) * weight / total
            middle = (left + end) / 2
            if len(group) == 1 and abs(middle - x0) < 38:
                middle += (-1 if generation % 2 else 1) * min(60, (end - left) / 3)
            x = x0 + (middle - x0) * (.8 if len(group) > 1 else .66) + rng.uniform(-5, 5)
            rise = 168 if height == 1 else 221
            y = 287 - rise * (generation / height) ** .79 + 35 * (abs(x - 380) / 330) ** 1.6
            idx = len(nodes)
            nodes.append(dict(person=person, parent=parent, level=generation, x=round(x, 1),
                              y=round(y + rng.uniform(-7, 7), 1)))
            visit(person.get("mentors", []), left, end, idx, generation + 1)
            left, total = end, total - weight

    visit(mentors, 34, 726, None, 1)
    return nodes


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


def wood(x, y, nx, ny, width, end_width):
    """Two offset Béziers meet at a tapered tip."""
    dx, dy = nx - x, ny - y
    bend = (5 if dx >= 0 else -5) if abs(dx) < 30 else 0
    cx, cy = x + dx * .14 + bend, y + dy * .49
    ex, ey = nx - dx * .28, ny - dy * .15
    def edge(px, py, vx, vy, radius):
        length = hypot(vx, vy) or 1
        return (px - vy * radius / length, py + vx * radius / length)
    start = (cx-x, cy-y)
    end = (nx-ex, ny-ey)
    points = [(x,y,*start,width), (cx,cy,dx,dy,width), (ex,ey,dx,dy,end_width), (nx,ny,*end,end_width)]
    def outline(sign):
        return ["%.1f %.1f" % edge(px,py,vx,vy,sign*r) for px,py,vx,vy,r in points]
    lower, upper = outline(-1), outline(1)
    return f"M{lower[0]}C{' '.join(lower[1:])}L{upper[3]}C{' '.join(reversed(upper[:3]))}Z"



def spray(x, y, side, scale, rotation, variant):
    # All leaflets on this sprig belong to the same selectable person.
    return (f'<g transform="translate({x} {y}) rotate({rotation}) scale({side*scale:.2f} {scale:.2f})">'
            f'<g class="nt-sprig-optics"><use href="#nt-sprig-{variant}"/></g></g>')


def side_shoots(node, parent, index, density):
    """The botanical leaflets on a shoot belong to one person."""
    x0, y0 = (parent["x"], parent["y"]) if parent else (379, 282)
    x, y = node["x"], node["y"]
    dx, dy = x-x0, y-y0
    rng = Random(index + 406)
    terminal = not node["person"].get("mentors")
    pairs = (4 if terminal else 2) if density <= 4 else (2 if terminal else 1)
    spread = 84 if density == 1 else 48 if density <= 4 else 26
    parts = []
    for k in range(pairs):
        for side in (-1, 1):
            t = .43 + .46 * (k + (side+1)*.18) / pairs
            # The petiole starts on the same Bézier that carries the numbered lineage.
            u = 1-t
            sx = x0 + (3*u*u*t*.14 + 3*u*t*t*.72 + t**3)*dx
            sy = y0 + (3*u*u*t*.49 + 3*u*t*t*.85 + t**3)*dy
            reach = spread * (1-.42*k/pairs) * rng.uniform(.72,1.05)
            ex = max(28, min(731, sx + side*reach))
            ey = max(35, sy - reach*rng.uniform(.28,.65))
            scale = (1.25 if density <= 4 else .77) * rng.uniform(.8,1.07)
            parts.append(f'<g class="nt-foliage nt-tone-{(k+index+side)%3}">'
                         f'<path class="nt-petiole" d="M{sx:.1f} {sy:.1f}Q{sx+side*reach*.48:.1f} {sy-2:.1f} {ex:.1f} {ey:.1f}"/>'
                         + spray(round(ex,1),round(ey,1),side,scale,round(side*rng.uniform(12,42)),(index+k)%2))
            if density <= 4:
                parts.append(spray(round(sx+(ex-sx)*.6,1),round(sy+(ey-sy)*.39,1),side,.68,-side*21,(index+k+1)%2))
            parts.append('</g>')
    return "".join(parts)


def botanical_plate(member, mentors, source_url):
    nodes = layout(mentors)
    narrow = len(nodes) <= 3 and len(mentors) <= 1
    view = "165 -10 430 433" if narrow else "0 -10 760 433"
    svg = ['<div class="nt-plate">']
    if len(nodes) > 3:
        svg.append('<button class="nt-zoom" type="button" aria-pressed="false" aria-label="Agrandir le dessin" title="Agrandir le dessin">'
                   '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" '
                   'stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="6.8"/>'
                   '<path d="m15.4 15.4 5 5M7 10h6"/><path class="nt-plus" d="M10 7v6"/></svg></button>')
    svg.append(f'<div class="nt-canvas"><svg class="nt-botany" viewBox="{view}" role="group" '
           'aria-labelledby="nt-plate-title nt-plate-desc"><title id="nt-plate-title">Arbre des encadrements</title>'
           '<desc id="nt-plate-desc">Le tronc représente le membre. Chaque nom est relié au rameau de la personne qu’il désigne. '
           'Les branches remontent vers les générations antérieures.</desc><defs>'
           '<g id="nt-leaf"><path class="nt-blade" d="M0 0C-5-2-8-9-5-15L-3-21'
           'C2-17 5-8 2-3Z"/><path class="nt-vein" d="M0 0Q-2-10-3-19m1.7 12-3-3m2.1-.6 2.5-4m-3-1-2-2"/></g>')
    for i, lean in enumerate((0, 7)):
        svg.append(f'<g id="nt-sprig-{i}"><path class="nt-twig" d="M0 2Q{4+lean} -13 {17+lean} -27"/>')
        for x, y, a, scale in [(4,-7,-37,.85), (8,-13,70,.85), (11,-17,-24,.86), (15,-22,62,.76), (18,-28,31,.85)]:
            svg.append(f'<use href="#nt-leaf" transform="translate({x+lean*abs(y)/28:.1f} {y}) rotate({a}) scale({scale})"/>')
        svg.append('</g>')
    svg.append('</defs><g class="nt-illustration"><g class="nt-ground" aria-hidden="true"><ellipse class="nt-soilwash" cx="380" cy="337" rx="131" ry="9"/>'
               '<path class="nt-earth" d="M222 336q38 2 72-1t54 0m55 0q20-2 42 0t45 0m8 1 32-1"/>')
    svg.append(roots())
    svg.append('<path class="nt-rootwood" d="M375 329q3 19-4 34t1 25q-2 10-10 18 13-9 12-18'
               't1-23q8-20 8-35Z"/><path class="nt-rootlet" d="M372 380q-6 7-13 9t-6 9m15-3q3 6 1 11"/>')
    svg.append('<path class="nt-trunk" d="M350 339c21-4 23-19 24-37l1-23 7-6 3 19'
               'c-2 21-2 39 22 47-13-1-21-5-26-8-7 5-18 7-31 8Z"/>'
               '<path class="nt-bark" d="M365 335q13-8 13-27l1-20m2 32q1 9 10 14m-12-10-4 6"/>')
    svg.append('</g>')
    for i, n in enumerate(nodes):
        up = nodes[n["parent"]] if n["parent"] is not None else {"x": 379, "y": 282}
        d = n["level"]
        branch = wood(up["x"], up["y"], n["x"], n["y"], 5.2 / d ** .66, 2.8 / d ** .66)
        svg.append(f'<path class="nt-limb" data-limb="{i}" d="{branch}" aria-hidden="true"/>')
    rng = Random(37)
    for i, n in enumerate(nodes):
        person = n["person"]
        up = nodes[n["parent"]] if n["parent"] is not None else None
        name = escape(person["name"], quote=True)
        child = escape(up["person"]["name"] if up else member["nom_complet"], quote=True)
        level, x, y = n["level"], n["x"], n["y"]
        parent_id = n["parent"] if up else ""
        side = -1 if x < (up["x"] if up else 380) else 1
        scale = (1.15 if not person.get("mentors") else .83) * rng.uniform(.95,1.08)
        rotation = round(side * rng.uniform(6,23))
        url = escape(source_url(person), quote=True)
        label = f"Rameau {i+1}, {name}, génération {level}, encadrement de {child}"
        svg.append(f'<g class="nt-specimen" role="button" tabindex="-1" aria-pressed="false" aria-label="{label}" '
                   f'data-index="{i}" data-parent="{parent_id}" data-name="{name}" data-child="{child}" '
                   f'data-level="{level}" data-url="{url}" data-x="{x}" data-y="{y}"><title>{label}</title>'
                   f'<ellipse class="nt-hit" cx="{x+side*8:.1f}" cy="{y-11:.1f}" rx="21" ry="22"/>'
                   + side_shoots(n, up, i, len(nodes))
                   + spray(x, y, side, scale * 1.14, rotation, i % 2)
                   + f'<circle class="nt-joint" cx="{x}" cy="{y}" r="3"/></g>')
    svg.append('</g><g class="nt-annotations" aria-hidden="true">')
    for i, node in enumerate(nodes):
        name = escape(node["person"]["name"])
        svg.append(f'<g class="nt-callout" data-label="{i}"><path class="nt-leader"/>'
                   f'<text class="nt-leaf-name">{name}</text></g>')
    svg.append('</g></svg></div><p class="nt-key">Sélectionnez un nom pour suivre sa lignée.</p></div>')
    first = nodes[0]["person"]
    svg.append('<div class="nt-reader"><div aria-live="polite" aria-atomic="true">'
               f'<a class="nt-selected-name" href="{escape(source_url(first), quote=True)}">{escape(first["name"])}</a>'
               f'<small class="nt-selected-detail">Génération 1 · Encadrement de {escape(member["nom_complet"])}</small></div>')
    if len(nodes) > 1:
        svg.append('<div class="nt-step"><button type="button" data-step="-1" aria-label="Rameau précédent">←</button>'
                   '<button type="button" data-step="1" aria-label="Rameau suivant">→</button></div>')
    svg.append('</div>')
    return "".join(svg)
