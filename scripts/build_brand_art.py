"""Build the site's artwork from the pieces extracted by build_brand.mjs.

Usage:  python scripts/build_brand_art.py
Inputs  (assets/img/brand/):  emblem-source.svg, courtyard-source.svg
Outputs (assets/img/brand/ and assets/img/):
  emblem.svg            unit emblem (brain + orbit) in the theme colours, for light backgrounds
  emblem-light.svg      same emblem for dark backgrounds
  courtyard-light.svg   courtyard line drawing in pale lines, for the dark hero background
  courtyard-brand.svg   courtyard line drawing in burgundy lines, for light backgrounds
  hero-art.svg          arched window: orbits, emblem and the courtyard (home page hero)
  ../favicon.svg        browser tab icon
The UPC and Inserm signatures (upc.svg, inserm.svg) are NOT touched by this script.
All colours are set in the PALETTE block below.
"""
import os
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


def emblem_svg(left, right, title):
    x, y, w, h = EMB_VB
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%g %g %g %g" width="%d" height="%d" role="img">'
            "<title>%s</title>%s</svg>\n" % (x, y, w, h, round(w), round(h), title, emblem_fragment(left, right)))


def place_emblem(cx, cy, size, left, right):
    """Emblem centred on (cx, cy), longest side = size."""
    x, y, w, h = EMB_VB
    s = size / max(w, h)
    return '<g transform="translate(%g %g) scale(%g) translate(%g %g)">%s</g>' % (
        cx - w * s / 2, cy - h * s / 2, s, -x, -y, emblem_fragment(left, right))


# --- courtyard ---------------------------------------------------------------
COUR_SRC = read("courtyard-source.svg")
COUR_VB = viewbox(COUR_SRC)
COUR = strip_ids(inner(COUR_SRC))


def courtyard_fragment(colour, width_factor=1.0, opacity=1.0):
    frag = re.sub(r'stroke="#[0-9a-fA-F]{6}"', 'stroke="%s"' % colour, COUR)
    frag = re.sub(r'stroke-width="([\d.]+)"', lambda m: 'stroke-width="%.2f"' % (float(m.group(1)) * width_factor), frag)
    return '<g stroke-opacity="%g">%s</g>' % (opacity, frag)


def courtyard_svg(colour, opacity):
    x, y, w, h = COUR_VB
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%g %g %g %g" width="%d" height="%d" aria-hidden="true">%s</svg>\n'
            % (x, y, w, h, round(w), round(h), courtyard_fragment(colour, 1.0, opacity)))


def place_courtyard(x0, y0, width, colour, width_factor, opacity):
    x, y, w, h = COUR_VB
    s = width / w
    return '<g transform="translate(%g %g) scale(%g) translate(%g %g)">%s</g>' % (
        x0, y0, s, -x, -y, courtyard_fragment(colour, width_factor, opacity))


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
        # soft shadow ring behind the window
        '<path d="%s" fill="%s" opacity=".35" transform="translate(10 12)"/>' % (arch, P["night"]),
        '<g clip-path="url(#ha-clip)">',
        '<path d="%s" fill="url(#ha-sky)"/>' % arch,
        '<g fill="none" stroke="%s" stroke-opacity=".22" stroke-width="1">%s</g>' % (P["burgundy"], rings),
        # tilted orbit echoing the emblem's swoosh
        '<ellipse cx="%g" cy="%g" rx="190" ry="58" fill="none" stroke="%s" stroke-opacity=".35" stroke-width="1.4" '
        'transform="rotate(-28 %g %g)"/>' % (cx, top + r + 20, P["burgundy"], cx, top + r + 20),
        place_emblem(cx, top + r + 6, 300, P["burgundy"], P["ink"]),
        # burgundy ground with the courtyard drawn in pale lines
        '<rect x="0" y="%g" width="%d" height="%d" fill="%s"/>' % (band_y, W, H - band_y, P["burgundy"]),
        place_courtyard(-170, band_y - 30, 780, P["cream"], 2.2, 0.55),
        "</g>",
        '<path d="%s" fill="none" stroke="%s" stroke-opacity=".5" stroke-width="1.5"/>' % (arch, P["cream"]),
        # the orange dot, as at the end of "Neuropharmacologie" in the unit's logotype
        '<circle cx="%g" cy="%g" r="7" fill="%s"/>' % (W - 44, H - 36, P["orange"]),
        "</svg>\n",
    ]
    return "".join(parts)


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
    write(os.path.join(BRAND, "courtyard-light.svg"), courtyard_svg("#ffffff", 0.13))
    write(os.path.join(BRAND, "courtyard-brand.svg"), courtyard_svg(P["burgundy"], 0.13))
    write(os.path.join(BRAND, "hero-art.svg"), hero_art())
    write(os.path.join(ROOT, "assets", "img", "favicon.svg"), favicon())
    return 0


if __name__ == "__main__":
    sys.exit(main())
