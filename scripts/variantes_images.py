"""Light image variants for small screens and thumbnails (run locally, needs Pillow; the site build itself
stays standard-library only and simply uses a variant when the file exists).

Variants written next to each source image, never replacing it:
  <name>-mini.webp   120 x 160 max   portraits and member photos shown as 40-48 px avatars
  <name>-960.webp    960 px longest  banner photos of the team pages, served to screens <= 700 px wide
  <name>-flou.jpg     40 px wide     blurred backdrop behind banner photos in "contenir" mode

Usage (from the repository root):  python scripts/variantes_images.py
Images added later through /admin work without variants (the full image is used); rerun this script to
produce their variants.
"""
import glob
import json
import os

from PIL import Image, ImageOps

# ------------------------------------------------------------------ parameters
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MINI_BOX = (120, 160)        # avatars are 40-48 css px, so 120 px covers 3x screens
MOBILE_LONGEST = 960         # banner on phones: 220 css px tall, about 390 css px wide
BLUR_WIDTH = 40              # backdrop is blurred by CSS, a tiny file is enough
WEBP_QUALITY = 78
JPEG_QUALITY = 70


def out_path(src, suffix, ext):
    """assets/img/x/photo.jpg + '-mini' + '.webp' -> assets/img/x/photo-mini.webp"""
    return os.path.splitext(src)[0] + suffix + ext


def is_variant(path):
    """Never derive a variant from a variant."""
    stem = os.path.splitext(os.path.basename(path))[0]
    return stem.endswith(("-mini", "-960", "-flou"))


def load(path):
    """Open an image, apply the EXIF orientation, drop metadata, convert to RGB."""
    im = Image.open(path)
    im = ImageOps.exif_transpose(im)
    return im.convert("RGB")


def save(im, dest, **kw):
    """Write the variant and return its path."""
    im.save(dest, **kw)
    return dest


def fresh(src, dest):
    """True when the variant exists and is newer than its source (then it is not rewritten: small git diffs)."""
    return os.path.exists(dest) and os.path.getmtime(dest) >= os.path.getmtime(src)


def make_mini(src):
    dest = out_path(src, "-mini", ".webp")
    if fresh(src, dest):
        return None
    im = load(src)
    im.thumbnail(MINI_BOX, Image.LANCZOS)
    return save(im, dest, format="WEBP", quality=WEBP_QUALITY, method=6)


def make_mobile(src):
    dest = out_path(src, "-960", ".webp")
    if fresh(src, dest):
        return None
    im = load(src)
    if max(im.size) <= MOBILE_LONGEST:          # already small: the full image is fine, no variant
        return None
    im.thumbnail((MOBILE_LONGEST, MOBILE_LONGEST), Image.LANCZOS)
    return save(im, dest, format="WEBP", quality=WEBP_QUALITY, method=6)


def make_blur(src):
    dest = out_path(src, "-flou", ".jpg")
    if fresh(src, dest):
        return None
    im = load(src)
    h = max(1, round(im.size[1] * BLUR_WIDTH / im.size[0]))
    im = im.resize((BLUR_WIDTH, h), Image.LANCZOS)
    return save(im, dest, format="JPEG", quality=JPEG_QUALITY, optimize=True)


def sources_with_ext(folder):
    files = []
    for ext in ("jpg", "jpeg", "png"):
        files += glob.glob(os.path.join(ROOT, folder, "*." + ext))
    return sorted(f for f in files if not is_variant(f))


def banner_images():
    """(path, contain) for each image of the 'diaporama' field of every team (content/equipes/*.json);
    contain = the slide uses the "contenir" fit, the only case that needs the blurred backdrop."""
    found = []
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "equipes", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            team = json.load(fh)
        for slide in team.get("diaporama") or []:
            img = (slide.get("image") or "").lstrip("/")
            if img and os.path.exists(os.path.join(ROOT, img)):
                found.append((os.path.join(ROOT, img), slide.get("ajustement") == "contenir"))
    return found


def main():
    written = []
    for src in sources_with_ext("assets/img/portraits") + sources_with_ext("assets/img/membres"):
        written.append(make_mini(src))
    for src, contain in banner_images():
        written.append(make_mobile(src))
        if contain:
            written.append(make_blur(src))
    written = [w for w in written if w]
    for w in written:
        print("écrit", os.path.relpath(w, ROOT), os.path.getsize(w) // 1024, "Ko")
    print(len(written), "variante(s) écrite(s)")


if __name__ == "__main__":
    main()
