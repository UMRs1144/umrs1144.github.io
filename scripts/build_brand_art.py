"""Build the site's artwork from the pieces extracted by build_brand.mjs.

Usage:  python scripts/build_brand_art.py
Inputs  (assets/img/brand/):  emblem-source.svg, courtyard-source.svg
Outputs (assets/img/brand/ and assets/img/):
  emblem.svg            unit emblem (brain + orbit) in the theme colours, for light backgrounds
  emblem-light.svg      same emblem for dark backgrounds
  courtyard-light.svg   courtyard line drawing in pale lines, for the dark hero background,
                        animated: windows light up
  courtyard-brand.svg   courtyard line drawing in burgundy lines, for light backgrounds
  hero-art.svg          arched window: orbits, emblem and the courtyard (social preview artwork),
                        animated: the emblem's ring spins and courtyard windows light up
  hero-planet.svg       floating animated emblem for the homepage
  ../favicon.svg        browser tab icon
The UPC and Inserm signatures (upc.svg, inserm.svg) are NOT touched by this script.
All colours are set in the PALETTE block below, all motion in the ANIMATION block.

The animation is plain CSS written inside hero-art.svg, so it runs when the file is shown
through an <img> tag (no JavaScript) and stops for visitors who ask for reduced motion.
"""
import os
import random
import re
import sys

# ----------------------------------------------------------------- parameters
PALETTE = {
    "burgundy": "#8a1538",   # Université Paris Cité (u-paris.fr)
    "deep": "#5e0f27",       # darker burgundy
    "night": "#2a0c18",      # darkest tone (hero background)
    "ink": "#24141b",        # warm near-black (second hemisphere, orbit)
    "cream": "#fbf6ef",      # paper tone (from the unit's artwork, #fbf8f0)
    "rose": "#f2c4cf",       # light burgundy tint, emblem on dark backgrounds
    "orange": "#e64415",     # Inserm dot, used as a tiny accent only
}

# ------------------------------------------------------------------ animation
# Ring: the black swoosh never moves or disappears. Its rotation is shown by what travels
# along it, always in the same direction: soft coloured sheens, a bright reflection and
# star dust, like the arm of a galaxy. More dust circles the brain on the thin orbit line.
RING = {
    # path the light travels along, from the ring's tail to the tip of its horn (emblem source units)
    "track": ((15.79, 206.89), (32.72, 205.82), (54.27, 195.81), (75.83, 179.65), (94.30, 159.63),
              (108.15, 138.85), (118.93, 117.30), (119.70, 102.67), (111.23, 96.06), (94.30, 100.67),
              (77.37, 107.29)),
    # sheens: (colour, width, opacity, lit share of the path, number per lap, seconds per lap)
    "sheens": (("#b8325f", 34, 0.66, 0.20, 2, 9.0),     # burgundy-rose glow
               ("#5a54c4", 34, 0.40, 0.16, 1, 14.0),    # a hint of night-sky blue
               ("#e9a15b", 34, 0.30, 0.10, 1, 21.0)),   # warm amber
    "sheen_blur": 6.5,       # softness of the sheens
    # bright reflection running along the ring: (colour, width, opacity, lit share, number, seconds)
    "glint": ("#fff3e6", 1.0, 0.80, 0.15, 2, 9.0),
    "glint_blur": 0.9,
    # star dust inside the ring: (colour, dot size, opacity, number of stars, sideways shift, seconds per lap)
    "stars": (("#fff3e6", 0.75, 0.95, 26, 0.0, 17.0),
              ("#ffd9a0", 0.50, 0.85, 34, 3.2, 23.0),
              ("#f4b3c3", 0.55, 0.80, 30, -3.0, 29.0),
              ("#ffffff", 1.05, 0.90, 9, 1.4, 13.0)),
    # star dust on the orbit line around the brain: (colour, dot size, opacity, number, seconds per lap)
    "orbit_dust": (("#8a1538", 2.0, 0.55, 30, 46.0),
                   ("#e64415", 2.4, 0.70, 5, 46.0),
                   ("#24141b", 1.2, 0.45, 44, 61.0)),
    "seed": 7,               # same seed = same star positions at every build
    # where the swoosh is cut from the right hemisphere (both are one outline in the source)
    "subpath": 1,            # index of that outline in the dark path
    "top": 55,               # anchor where the swoosh meets the hemisphere, upper side
    "bottom": 106,           # same, lower side
    # points the cut goes through, top to bottom: it stays clear of the hemisphere's furrows
    "cut": ((119.24, 132.08), (115.24, 134.39), (112.004, 139.622), (102.305, 154.554), (86.295, 171.950)),
    "tuck": (-1.1, -0.8),    # shift of the hemisphere's new edge, to sit slightly under the swoosh
}
# Windows: warm lights fading in and out behind the courtyard's line drawing.
WINDOWS = {
    "seed": 1144,            # same seed = same "random" sequence at every build
    "colour": "#ffd27a",     # warm lamp light
    "halo_width": 4.5,       # soft outline around a lit window (courtyard source units)
    "halo_opacity": 0.3,
    "dark_share": 0.2,       # share of windows that never light up
    "backdrop_opacity": 0.4, # strength of the lights in the large drawing behind the hero text
    "period_s": (11.0, 29.0),   # each window gets its own cycle length in this range
    # courtyard-source.svg paths holding window shapes: index -> minimum height kept
    "layers": {9: 0.0, 14: 0.0, 23: 25.0},   # roof dormers, central pavilion, arcade arches
}
# ---------------------------------------------------------------------------
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
BRAND = os.path.join(ROOT, "assets", "img", "brand")
# ---------------------------------------------------------------------------


def read(name):
    with open(os.path.join(BRAND, name), encoding="utf-8") as fh:
        return fh.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    print("%-22s %6d bytes" % (os.path.basename(path), len(text.encode("utf-8"))))


def viewbox(svg):
    return [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]


def inner(svg):
    """Content of the root <svg> element."""
    return svg[svg.index(">", svg.index("<svg")) + 1: svg.rindex("</svg>")]


def strip_ids(fragment):
    return re.sub(r'\sid="[^"]*"', "", fragment)


# --- emblem ------------------------------------------------------------------
EMB_SRC = read("emblem-source.svg")
EMB_VB = viewbox(EMB_SRC)
EMB = strip_ids(inner(EMB_SRC))


def emblem_fragment(left, right):
    """Emblem paths with new colours: left hemisphere, right hemisphere + orbit."""
    return EMB.replace('fill="#C22D29"', 'fill="%s"' % left).replace('fill="#100F0F"', 'fill="%s"' % right)


def _fmt(points):
    return " ".join("%g %g" % p for p in points)


def smooth_curve(points):
    """Cubic Bezier segments (Catmull-Rom spline) through points, from the first to the last."""
    ext = [points[0]] + list(points) + [points[-1]]
    out = ""
    for i in range(1, len(ext) - 2):
        a, b, c, d = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        out += "C" + _fmt([(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6),
                           (c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6), c])
    return out


def split_ring():
    """Cut the dark path into (ring, rest): the swoosh alone, and everything else.

    In the source, the swoosh and the right hemisphere are a single outline made of cubic
    Bezier segments. It is cut at two anchors (RING top / bottom) and each side is closed
    with a new smooth curve through the RING cut points. The hemisphere's new edge sits a little under the swoosh, so that the
    two pieces drawn together look exactly like the original, without a seam.
    """
    d = re.search(r'd="([^"]*)" fill="#100F0F"', EMB).group(1)
    subs = re.findall(r"M[^M]*", d)
    nums = [float(v) for v in re.findall(r"-?\d+\.?\d*", subs[RING["subpath"]])]
    pts = list(zip(nums[0::2], nums[1::2]))      # anchor i is pts[3 * i]
    last = (len(pts) - 1) // 3

    def run(a, b):                               # segments from anchor a to anchor b
        return "".join("C" + _fmt(pts[3 * i + 1:3 * i + 4]) for i in range(a, b))

    top, bottom = RING["top"], RING["bottom"]
    a, b = pts[3 * top], pts[3 * bottom]
    via = list(RING["cut"])
    dx, dy = RING["tuck"]
    tucked = [(x + dx, y + dy) for x, y in via]
    ring = "M%s%s%s%sZ" % (_fmt(pts[:1]), run(0, top), smooth_curve([a] + via + [b]), run(bottom, last))
    hemi = "M%s%s%sZ" % (_fmt([a]), run(top, bottom), smooth_curve([b] + tucked[::-1] + [a]))
    others = "".join(sub for i, sub in enumerate(subs) if i != RING["subpath"])
    return ring, hemi + others


def scattered_dots(rng, count):
    """Dash pattern of `count` dots at irregular intervals along a path of length 1.

    A zero-length dash with round caps is drawn as a dot; the gaps add up to 1, so the
    pattern closes on itself and can slide forever without a visible jump.
    """
    gaps = [rng.uniform(0.25, 1.75) for _ in range(count)]
    total = sum(gaps)
    return " ".join("0 %.4f" % (g / total) for g in gaps)


def flowing(d, colour, width, opacity, dash, seconds, extra=""):
    """A line of length 1 whose dash pattern slides along it, one lap every `seconds`."""
    return ('<path class="flow" style="animation-duration:%gs" d="%s" fill="none" stroke="%s" stroke-width="%g" '
            'stroke-opacity="%g" pathLength="1" stroke-dasharray="%s"%s/>'
            % (seconds, d, colour, width, opacity, dash, extra))


def spinning_emblem(left, right):
    """Emblem with a living ring: the logo as it is, plus light flowing inside the ring.

    The moving layers are clipped to the ring's outline (split_ring), so nothing spills on
    the brain: wide blurred sheens, a thin bright reflection, then sharp star dots.
    """
    wrap = re.search(r'<g transform="[^"]*">', EMB).group(0)
    ring, _ = split_ring()
    rng = random.Random(RING["seed"])
    track = "M%s%s" % (_fmt(RING["track"][:1]), smooth_curve(RING["track"]))
    even = lambda lit, n: " ".join("%.4f %.4f" % (lit / n, (1 - lit) / n) for _ in range(n))
    sheens = "".join(flowing(track, c, w, o, even(lit, n), sec) for c, w, o, lit, n, sec in RING["sheens"])
    c, w, o, lit, n, sec = RING["glint"]
    glint = flowing(track, c, w, o, even(lit, n), sec, ' transform="translate(1.6 1.4)"')
    stars = "".join(
        flowing(track, c, size, o, scattered_dots(rng, count), sec,
                ' stroke-linecap="round" transform="translate(%g %g)"' % (0.76 * shift, 0.65 * shift))
        for c, size, o, count, shift, sec in RING["stars"])
    defs = ('<clipPath id="ha-ring"><path d="%s"/></clipPath>'
            '<filter id="ha-soft" x="-20%%" y="-20%%" width="140%%" height="140%%"><feGaussianBlur stdDeviation="%g"/></filter>'
            '<filter id="ha-fine" x="-20%%" y="-20%%" width="140%%" height="140%%"><feGaussianBlur stdDeviation="%g"/></filter>'
            % (ring, RING["sheen_blur"], RING["glint_blur"]))
    inner = EMB[EMB.index(wrap) + len(wrap):EMB.rindex("</g>")]      # the two original paths
    inner = inner.replace('fill="#C22D29"', 'fill="%s"' % left).replace('fill="#100F0F"', 'fill="%s"' % right)
    return ('%s%s%s<g clip-path="url(#ha-ring)"><g filter="url(#ha-soft)">%s</g>'
            '<g filter="url(#ha-fine)">%s</g>%s</g></g>' % (wrap, defs, inner, sheens, glint, stars))


def orbit_dust(cx, cy, rx, ry, tilt):
    """Star dust travelling on the thin orbit line drawn around the emblem."""
    rng = random.Random(RING["seed"] + 1)
    return "".join(
        '<ellipse class="flow" style="animation-duration:%gs" cx="%g" cy="%g" rx="%g" ry="%g" fill="none" stroke="%s" '
        'stroke-width="%g" stroke-opacity="%g" stroke-linecap="round" pathLength="1" stroke-dasharray="%s" '
        'transform="rotate(%g %g %g)"/>' % (sec, cx, cy, rx, ry, c, size, o, scattered_dots(rng, count), tilt, cx, cy)
        for c, size, o, count, sec in RING["orbit_dust"])


def ring_css():
    """CSS shared by everything that flows: the dash pattern slides by one full lap."""
    return ".flow{animation:ha-flow 10s linear infinite}@keyframes ha-flow{to{stroke-dashoffset:-1}}"


def emblem_svg(left, right, title):
    x, y, w, h = EMB_VB
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%g %g %g %g" width="%d" height="%d" role="img">'
            "<title>%s</title>%s</svg>\n" % (x, y, w, h, round(w), round(h), title, emblem_fragment(left, right)))


def place_emblem(cx, cy, size, left, right, spin=False):
    """Emblem centred on (cx, cy), longest side = size. spin=True: the ring is animated."""
    x, y, w, h = EMB_VB
    s = size / max(w, h)
    return '<g transform="translate(%g %g) scale(%g) translate(%g %g)">%s</g>' % (
        cx - w * s / 2, cy - h * s / 2, s, -x, -y,
        spinning_emblem(left, right) if spin else emblem_fragment(left, right))


# --- courtyard ---------------------------------------------------------------
COUR_SRC = read("courtyard-source.svg")
COUR_VB = viewbox(COUR_SRC)
COUR = strip_ids(inner(COUR_SRC))


def courtyard_fragment(colour, width_factor=1.0, opacity=1.0):
    frag = re.sub(r'stroke="#[0-9a-fA-F]{6}"', 'stroke="%s"' % colour, COUR)
    frag = re.sub(r'stroke-width="([\d.]+)"', lambda m: 'stroke-width="%.2f"' % (float(m.group(1)) * width_factor), frag)
    return '<g stroke-opacity="%g">%s</g>' % (opacity, frag)


def courtyard_svg(colour, opacity, lights=False):
    """Stand-alone courtyard drawing. lights=True: windows light up over the whole facade."""
    x, y, w, h = COUR_VB
    lamps = ""
    relief = ""
    if lights:
        lamps, count = window_lights(x, x + w, seed_shift=1, strength=WINDOWS["backdrop_opacity"])
        lamps = "<style>%s%s</style>%s" % (lights_css(), STILL_CSS, lamps)
        relief = inner(read("courtyard-relief.svg"))
        print("%-22s %6d windows" % ("courtyard lights", count))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%g %g %g %g" width="%d" height="%d" aria-hidden="true">%s%s%s</svg>\n'
            % (x, y, w, h, round(w), round(h), lamps, courtyard_fragment(colour, 1.0, opacity), relief))


_PATH_ARGS = dict(m=2, l=2, h=1, v=1, c=6, s=4, q=4, t=2, z=0)


def subpaths(d):
    """Split path data into subpaths: [[d starting with an absolute M, xs, ys]].

    The courtyard chains its shapes with relative "m" commands, so the pen position has to
    be followed through every command to know where each shape really starts.
    xs / ys are the positions the pen stops at (enough for a bounding box).
    """
    out, cur, start = [], (0.0, 0.0), (0.0, 0.0)
    for cmd, args in re.findall(r"([MmLlHhVvCcSsQqTtZz])([^MmLlHhVvCcSsQqTtZz]*)", d):
        low, rel = cmd.lower(), cmd.islower()
        nums = [float(v) for v in re.findall(r"-?(?:\d+\.?\d*|\.\d+)", args)]
        if low == "m":
            cur = start = (cur[0] + nums[0], cur[1] + nums[1]) if rel else (nums[0], nums[1])
            out.append(["M%g %g" % cur, [cur[0]], [cur[1]]])
            nums = nums[2:]
            if not nums:
                continue
            cmd, low = ("l" if rel else "L"), "l"      # extra pairs after a move are lines
        out[-1][0] += cmd + " ".join("%g" % v for v in nums)
        if low == "z":
            cur = start
            continue
        step = _PATH_ARGS[low]
        for i in range(0, len(nums), step):
            g = nums[i:i + step]
            if low == "h":
                cur = (cur[0] + g[0] if rel else g[0], cur[1])
            elif low == "v":
                cur = (cur[0], cur[1] + g[0] if rel else g[0])
            else:
                cur = (cur[0] + g[-2], cur[1] + g[-1]) if rel else (g[-2], g[-1])
            out[-1][1].append(cur[0])
            out[-1][2].append(cur[1])
    return out


# Three ways for a window to live through its cycle: (name, share of windows, keyframes).
# The quick dip just after switching on imitates a lamp that flickers before settling.
LIGHT_PATTERNS = [
    ("ha-w1", 0.45, "0%,44%,100%{opacity:0}2%{opacity:.85}3%{opacity:.35}5%,37%{opacity:1}"),
    ("ha-w2", 0.30, "0%,20%,54%,87%,100%{opacity:0}3%,14%{opacity:.95}57%{opacity:.9}58%{opacity:.4}60%,80%{opacity:1}"),
    ("ha-w3", 0.25, "0%,71%,100%{opacity:0}4%,62%{opacity:1}"),
]


def window_lights(x_min, x_max, seed_shift=0, strength=1.0):
    """Lamp-coloured shapes for the windows lying between x_min and x_max (source units).

    Each window gets, from a seeded generator, a pattern, a cycle length and a starting
    point in that cycle: the facade keeps changing, yet the file is identical at every
    build. seed_shift gives another drawing its own sequence, strength dims all its lamps.
    Returns (svg fragment, number of windows found).
    """
    rng = random.Random(WINDOWS["seed"] + seed_shift)
    data = re.findall(r' d="([^"]*)"', COUR_SRC)
    shapes = []
    for index, min_height in sorted(WINDOWS["layers"].items()):
        for d, xs, ys in subpaths(data[index]):
            if min(xs) >= x_min and max(xs) <= x_max and max(ys) - min(ys) >= min_height:
                shapes.append(d)
    names = [p[0] for p in LIGHT_PATTERNS]
    weights = [p[1] for p in LIGHT_PATTERNS]
    lo, hi = WINDOWS["period_s"]
    parts = []
    for d in shapes:
        if rng.random() < WINDOWS["dark_share"]:
            continue                                    # this window stays dark
        name = rng.choices(names, weights)[0]
        period = rng.uniform(lo, hi)
        still = " still" if rng.random() < 0.3 else ""   # lit in the motionless version
        parts.append('<path class="lamp%s" style="animation:%s %.1fs -%.1fs infinite" d="%s"/>'
                     % (still, name, period, rng.uniform(0, period), d))
    return ('<g opacity="%g" fill="%s" stroke="%s" stroke-width="%g" stroke-opacity="%g" stroke-linejoin="round">%s</g>'
            % (strength, WINDOWS["colour"], WINDOWS["colour"], WINDOWS["halo_width"], WINDOWS["halo_opacity"], "".join(parts)),
            len(shapes))


def lights_css():
    return ".lamp{opacity:0}" + "".join("@keyframes %s{%s}" % (n, k) for n, _, k in LIGHT_PATTERNS)


# shown instead of the animation to visitors who ask their device for reduced motion
STILL_CSS = "@media (prefers-reduced-motion:reduce){.flow,.lamp{animation:none!important}.lamp.still{opacity:.9}}"


def place_courtyard(x0, y0, width, colour, width_factor, opacity, lights=None):
    """Courtyard drawing, `width` wide, top-left corner at (x0, y0).

    lights=(left, right): also light the windows seen between these two x positions of the
    final picture; the lamps are drawn under the lines.
    """
    x, y, w, h = COUR_VB
    s = width / w
    lamps = ""
    if lights:
        lamps, count = window_lights(x + (lights[0] - x0) / s, x + (lights[1] - x0) / s)
        print("%-22s %6d windows in view" % ("hero-art lights", count))
    return '<g transform="translate(%g %g) scale(%g) translate(%g %g)">%s%s</g>' % (
        x0, y0, s, -x, -y, lamps, courtyard_fragment(colour, width_factor, opacity))


# --- hero art: an arched window ------------------------------------------------
def hero_art():
    W, H = 440, 560
    P = PALETTE
    cx, top, r = W / 2, 30, W / 2 - 30          # arch centre / radius
    arch = "M30 %g V%g a%g %g 0 0 1 %g 0 V%g Z" % (H - 20, top + r, r, r, 2 * r, H - 20)
    rings = "".join('<circle cx="%g" cy="%g" r="%g"/>' % (cx, top + r + 20, rr) for rr in (70, 96, 124, 154, 186, 220))
    band_y = H - 150
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" aria-hidden="true">' % (W, H, W, H),
        "<defs>",
        '<linearGradient id="ha-sky" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="%s"/>'
        '<stop offset=".62" stop-color="#f6e4e0"/><stop offset="1" stop-color="#ecc9cc"/></linearGradient>' % P["cream"],
        '<clipPath id="ha-clip"><path d="%s"/></clipPath>' % arch,
        "</defs>",
        # motion: ring spin + window lights; visitors who prefer less motion get a still picture
        "<style>%s%s%s</style>" % (ring_css(), lights_css(), STILL_CSS),
        # soft shadow ring behind the window
        '<path d="%s" fill="%s" opacity=".35" transform="translate(10 12)"/>' % (arch, P["night"]),
        '<g clip-path="url(#ha-clip)">',
        '<path d="%s" fill="url(#ha-sky)"/>' % arch,
        '<g fill="none" stroke="%s" stroke-opacity=".22" stroke-width="1">%s</g>' % (P["burgundy"], rings),
        # tilted orbit echoing the emblem's swoosh
        '<ellipse cx="%g" cy="%g" rx="190" ry="58" fill="none" stroke="%s" stroke-opacity=".35" stroke-width="1.4" '
        'transform="rotate(-28 %g %g)"/>' % (cx, top + r + 20, P["burgundy"], cx, top + r + 20),
        orbit_dust(cx, top + r + 20, 190, 58, -28),
        place_emblem(cx, top + r + 6, 300, P["burgundy"], P["ink"], spin=True),
        # burgundy ground with the courtyard drawn in pale lines
        '<rect x="0" y="%g" width="%d" height="%d" fill="%s"/>' % (band_y, W, H - band_y, P["burgundy"]),
        place_courtyard(-170, band_y - 30, 780, P["cream"], 2.2, 0.55, lights=(30, W - 30)),
        "</g>",
        '<path d="%s" fill="none" stroke="%s" stroke-opacity=".5" stroke-width="1.5"/>' % (arch, P["cream"]),
        # the orange dot, as at the end of "Neuropharmacologie" in the unit's logotype
        '<circle cx="%g" cy="%g" r="7" fill="%s"/>' % (W - 44, H - 36, P["orange"]),
        "</svg>\n",
    ]
    return "".join(parts)


def hero_planet():
    """Transparent homepage illustration above the independently lit courtyard."""
    P = PALETTE
    motion = (
        ".planet{animation:ha-float 12s ease-in-out infinite alternate}"
        "@keyframes ha-float{from{transform:translateY(3px)}to{transform:translateY(-4px)}}"
        ".mote{animation:ha-drift 17s ease-in-out infinite alternate}"
        "@keyframes ha-drift{to{transform:translate(4px,-6px);opacity:.28}}"
        "@media (prefers-reduced-motion:reduce){.flow,.planet,.mote{animation:none}}"
    )
    return "".join((
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 20 440 400" width="440" height="400">',
        '<defs><radialGradient id="ha-glow" fx="36%" fy="42%">',
        '<stop stop-color="#f2c4cf" stop-opacity=".47"/>',
        '<stop offset=".32" stop-color="#f2c4cf" stop-opacity=".33"/>',
        '<stop offset=".72" stop-color="#f2c4cf" stop-opacity=".065"/>',
        '<stop offset="1" stop-color="#f2c4cf" stop-opacity="0"/></radialGradient></defs>',
        "<style>%s%s</style>" % (ring_css(), motion),
        '<ellipse cx="220" cy="220" rx="217" ry="196" fill="url(#ha-glow)"/>',
        '<g fill="#fbf6ef" opacity=".66">',
        '<circle class="mote" cx="73" cy="168" r="1.3"/>',
        '<circle class="mote" style="animation-delay:-11s" cx="339" cy="99" r="1"/>',
        '<circle class="mote" style="animation-delay:-5s" cx="383" cy="266" r="1.5"/>',
        '<circle class="mote" style="animation-delay:-8s" cx="111" cy="333" r="1"/></g>',
        '<g class="planet">',
        '<ellipse cx="220" cy="240" rx="190" ry="58" transform="rotate(-28 220 240)" '
        'fill="none" stroke="#f2c4cf" stroke-opacity=".46" stroke-width=".85"/>',
        orbit_dust(220, 240, 190, 58, -28),
        place_emblem(220, 226, 300, P["burgundy"], P["ink"], spin=True),
        "</g></svg>\n",
    ))


# --- favicon -----------------------------------------------------------------
def favicon():
    """Light emblem on UPC burgundy: chosen after rendering 4 variants at 16/32/64 px."""
    P = PALETTE
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            '<rect width="64" height="64" rx="14" fill="%s"/>%s</svg>\n'
            % (P["burgundy"], place_emblem(32, 33, 60, "#f4b3c3", P["cream"])))


def main():
    P = PALETTE
    write(os.path.join(BRAND, "emblem.svg"), emblem_svg(P["burgundy"], P["ink"], "Emblème de l'UMR-S 1144"))
    write(os.path.join(BRAND, "emblem-light.svg"), emblem_svg(P["rose"], P["cream"], "Emblème de l'UMR-S 1144"))
    write(os.path.join(BRAND, "courtyard-light.svg"), courtyard_svg("#ffffff", 0.13, lights=True))
    write(os.path.join(BRAND, "courtyard-brand.svg"), courtyard_svg(P["burgundy"], 0.13))
    write(os.path.join(BRAND, "hero-art.svg"), hero_art())
    write(os.path.join(BRAND, "hero-planet.svg"), hero_planet())
    write(os.path.join(ROOT, "assets", "img", "favicon.svg"), favicon())
    return 0


if __name__ == "__main__":
    sys.exit(main())
