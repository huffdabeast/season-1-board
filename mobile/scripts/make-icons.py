"""Generate the placeholder app icon set (Season 1 mark: "S1" over the bank progress bar).

    python3 scripts/make-icons.py

Replace assets/icon.png with a final design later and re-run to regenerate the rest.
"""
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FONT = os.path.join(ROOT, "node_modules/@expo-google-fonts/ibm-plex-mono/600SemiBold/IBMPlexMono_600SemiBold.ttf")
BG, INK, GO, FILL = (22, 19, 15), (243, 234, 216), (197, 209, 92), (44, 39, 31)


def mark(size, bg=BG, scale=1.0):
    img = Image.new("RGBA" if bg is None else "RGB", (size, size), (0, 0, 0, 0) if bg is None else bg)
    d = ImageDraw.Draw(img)
    s = size * scale
    off = (size - s) / 2
    font = ImageFont.truetype(FONT, int(s * 0.42))
    text = "S1"
    box = d.textbbox((0, 0), text, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    d.text((size / 2 - tw / 2 - box[0], off + s * 0.40 - th / 2 - box[1]), text, font=font, fill=INK)
    x0, x1 = off + s * 0.2, off + s * 0.8
    y0, y1 = off + s * 0.66, off + s * 0.71
    d.rectangle([x0, y0, x1, y1], fill=FILL)
    d.rectangle([x0, y0, x0 + (x1 - x0) * 0.68, y1], fill=GO)
    nx = x0 + (x1 - x0) * 0.8
    d.rectangle([nx - s * 0.006, y0 - s * 0.018, nx + s * 0.006, y1 + s * 0.018], fill=INK)
    return img


def out(name):
    return os.path.join(ROOT, name)


mark(1024).save(out("assets/icon.png"))                       # iOS app icon: opaque, no alpha
mark(1024, bg=None, scale=0.62).save(out("assets/adaptive-icon.png"))
mark(512, bg=None, scale=1.0).save(out("assets/splash-icon.png"))
mark(48).save(out("assets/favicon.png"))
os.makedirs(out("public/icons"), exist_ok=True)
for px in (192, 512):
    mark(px).save(out(f"public/icons/icon-{px}.png"))
    mark(px, scale=0.72).save(out(f"public/icons/maskable-{px}.png"))
mark(180).save(out("public/icons/apple-touch-icon.png"))
print("icons written")
