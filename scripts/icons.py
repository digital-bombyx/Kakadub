"""Builds public/icon/*.png from the original artwork. Usage: py scripts/icons.py original.png"""
import sys
from PIL import Image, ImageDraw

src = Image.open(sys.argv[1]).convert("RGB")
TILE = (75, 70, 1178, 1178)  # the rounded tile inside the black margin


def rounded(im, radius):
    """Transparent corners, antialiased by drawing the mask 4x larger."""
    w, h = im.size
    mask = Image.new("L", (w * 4, h * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * 4 - 1, h * 4 - 1), radius * 4, fill=255)
    out = im.convert("RGBA")
    out.putalpha(mask.resize((w, h), Image.LANCZOS))
    return out


left, top, right, bottom = TILE
side = max(right - left, bottom - top)
full = rounded(src.crop(TILE).resize((side, side), Image.LANCZOS), int(side * 0.24))
full.resize((512, 512), Image.LANCZOS).save("assets/icon.png")

# The name is unreadable below 128 px, so small sizes show only the bird.
bird = rounded(src.crop((145, 92, 933, 880)), int(788 * 0.2))
for size in (16, 32, 48):
    bird.resize((size, size), Image.LANCZOS).save(f"public/icon/{size}.png")
full.resize((128, 128), Image.LANCZOS).save("public/icon/128.png")
