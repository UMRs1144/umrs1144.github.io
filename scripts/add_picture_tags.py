"""Wrap local <img> tags in <picture> with a WebP <source>, and add width/height.

Run from anywhere:  python scripts/add_picture_tags.py
Safe to run again: images already inside <picture> only get their width/height refreshed.

Rules applied to every <img src="assets/img/NAME.jpg|png"> in the top-level *.html:
  * width/height attributes = real pixel size of the file (avoids layout shift);
  * if assets/img/NAME.webp exists, the tag is wrapped in
      <picture><source srcset="assets/img/NAME.webp" type="image/webp"><img ...></picture>
    (the original JPEG/PNG stays as the fallback);
  * the home page hero (HERO_FILE in index.html) loads eagerly with
    fetchpriority="high"; every other image keeps loading="lazy".
"""
import glob
import os
import re
import sys

from PIL import Image

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
HERO_PAGE, HERO_FILE = "index.html", "assets/img/accueil.jpg"
IMG_RE = re.compile(r'(<picture>\s*<source[^>]*>\s*)?(<img\s[^>]*src="(assets/img/[^"]+\.(?:jpe?g|png))"[^>]*>)(\s*</picture>)?')


def set_attr(tag, name, value):
    """Set (or replace) an attribute right after src="..."; value None removes it."""
    tag = re.sub(r'\s%s="[^"]*"' % name, "", tag)
    if value is None:
        return tag
    return re.sub(r'(src="[^"]*")', r'\1 %s="%s"' % (name, value), tag, count=1)


def patch(page, html):
    def repl(m):
        src = m.group(3)
        img = m.group(2)
        with Image.open(os.path.join(ROOT, src)) as im:
            w, h = im.size
        # order after src: width, height, then loading/fetchpriority
        is_hero = page == HERO_PAGE and src == HERO_FILE
        img = set_attr(img, "fetchpriority", "high" if is_hero else None)
        img = set_attr(img, "loading", None if is_hero else "lazy")
        if not is_hero:
            img = img.replace('src="%s" loading="lazy"' % src, 'src="%s"' % src)
            img = img.replace(" alt=", ' loading="lazy" alt=', 1) if ' loading="lazy"' not in img else img
        img = set_attr(img, "height", str(h))
        img = set_attr(img, "width", str(w))
        webp = os.path.splitext(src)[0] + ".webp"
        if not os.path.exists(os.path.join(ROOT, webp)):
            return img
        return '<picture><source srcset="%s" type="image/webp">%s</picture>' % (webp, img)
    return IMG_RE.sub(repl, html)


def main():
    for path in sorted(glob.glob(os.path.join(ROOT, "*.html"))):
        page = os.path.basename(path)
        with open(path, encoding="utf-8", newline="") as fh:
            old = fh.read()
        new = patch(page, old)
        if new != old:
            with open(path, "w", encoding="utf-8", newline="") as fh:
                fh.write(new)
            print("updated", page)
    return 0


if __name__ == "__main__":
    sys.exit(main())
