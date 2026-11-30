"""Optimise the site's raster images in place and create WebP copies.

Run from anywhere:  python scripts/optimize_images.py
Requires Pillow (pip install pillow).

What it does, for every .jpg/.jpeg/.png in assets/img:
  1. Downscale to at most MAX_SIDE pixels on the long side (never upscales).
  2. JPEG: re-encode at JPEG_QUALITY (progressive, optimised). The new file is
     kept only if it is at least MIN_GAIN smaller, to avoid needless quality loss.
     PNG: lossless only (drops a fully opaque alpha channel, then optimises).
  3. Writes <name>.webp next to the original (lossy, alpha kept; quality starts
     at WEBP_QUALITY and is raised until PSNR >= MIN_PSNR).
     An existing .webp is rebuilt only if the source is newer.
Prints a table and writes scripts/image_report.csv (sizes before/after).
"""
import csv
import os
import sys

from PIL import Image

# ----------------------------- parameters ---------------------------------
MAX_SIDE = 1600        # longest side in pixels after resizing
JPEG_QUALITY = 80      # JPEG re-encoding quality
WEBP_QUALITY = 80      # first WebP quality tried (see WEBP_STEPS)
MIN_GAIN = 0.05        # keep a re-encoded JPEG only if >= 5 % smaller
MIN_PSNR = 33.0        # quality floor (dB) against the source pixels; protects fine
                       # detail in microscopy images. Below it the JPEG is left as is
                       # and the WebP quality is raised step by step.
WEBP_STEPS = (WEBP_QUALITY, 85, 90, 95)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
IMG_DIR = os.path.join(ROOT, "assets", "img")
REPORT = os.path.join(ROOT, "scripts", "image_report.csv")
# --------------------------------------------------------------------------


def psnr(a, b):
    """Peak signal-to-noise ratio (dB) between two same-size images, RGB."""
    from PIL import ImageChops, ImageStat
    diff = ImageChops.difference(a.convert("RGB"), b.convert("RGB"))
    mse = sum(v ** 2 for v in ImageStat.Stat(diff).rms) / 3.0
    return float("inf") if mse == 0 else 10 * __import__("math").log10(255 ** 2 / mse)


def resize_if_needed(im):
    """Return (image, resized?) with the long side capped at MAX_SIDE."""
    if max(im.size) <= MAX_SIDE:
        return im, False
    im = im.copy()
    im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return im, True


def optimise_jpeg(path, im, resized):
    """Re-encode a JPEG; replace the file only when it is clearly smaller (or resized)."""
    before = os.path.getsize(path)
    tmp = path + ".tmp"
    kw = dict(quality=JPEG_QUALITY, optimize=True, progressive=True)
    if im.info.get("icc_profile"):
        kw["icc_profile"] = im.info["icc_profile"]  # keep colour profile
    im.convert("RGB").save(tmp, "JPEG", **kw)
    after = os.path.getsize(tmp)
    with Image.open(tmp) as new:
        quality_ok = psnr(im, new) >= MIN_PSNR
    if resized or (quality_ok and after <= before * (1 - MIN_GAIN)):
        os.replace(tmp, path)
        return after
    os.remove(tmp)
    return before


def optimise_png(path, im, resized):
    """Lossless PNG optimisation: drop an all-opaque alpha channel, then optimise."""
    before = os.path.getsize(path)
    if im.mode == "RGBA" and im.getchannel("A").getextrema() == (255, 255):
        im = im.convert("RGB")
    tmp = path + ".tmp"
    im.save(tmp, "PNG", optimize=True)
    after = os.path.getsize(tmp)
    if resized or after < before:
        os.replace(tmp, path)
        return after
    os.remove(tmp)
    return before


def make_webp(path, im):
    """Write <name>.webp beside the original and return its size."""
    out = os.path.splitext(path)[0] + ".webp"
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path):
        return os.path.getsize(out)
    has_alpha = im.mode in ("RGBA", "LA") and im.getchannel("A").getextrema() != (255, 255)
    src = im.convert("RGBA" if has_alpha else "RGB")
    for q in WEBP_STEPS:  # raise quality until the floor is met
        src.save(out, "WEBP", quality=q, method=6)
        with Image.open(out) as new:
            if psnr(src, new) >= MIN_PSNR:
                break
    return os.path.getsize(out)


def main():
    rows = []
    for name in sorted(os.listdir(IMG_DIR)):
        ext = os.path.splitext(name)[1].lower()
        if ext not in (".jpg", ".jpeg", ".png"):
            continue
        path = os.path.join(IMG_DIR, name)
        before = os.path.getsize(path)
        with Image.open(path) as src:
            src.load()
            im, resized = resize_if_needed(src)
            im.info = src.info
            # WebP is built from the pre-recompression pixels (best available source)
            webp = make_webp(path, im)
            after = optimise_jpeg(path, im, resized) if ext in (".jpg", ".jpeg") else optimise_png(path, im, resized)
        with Image.open(path) as chk:
            w, h = chk.size
        rows.append(dict(file=name, width=w, height=h, bytes_before=before,
                         bytes_after=after, webp_bytes=webp, resized=resized))
    with open(REPORT, "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
        wr.writeheader()
        wr.writerows(rows)
    tb = sum(r["bytes_before"] for r in rows)
    ta = sum(r["bytes_after"] for r in rows)
    tw = sum(r["webp_bytes"] for r in rows)
    for r in rows:
        print(f"{r['file']:28} {r['width']:>5}x{r['height']:<5} {r['bytes_before']//1024:>5} kB -> "
              f"{r['bytes_after']//1024:>5} kB   webp {r['webp_bytes']//1024:>5} kB")
    print(f"TOTAL originals {tb//1024} kB -> {ta//1024} kB ; webp {tw//1024} kB")
    print("Report:", os.path.normpath(REPORT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
