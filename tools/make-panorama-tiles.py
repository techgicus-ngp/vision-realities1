"""Cut an equirectangular (2:1) photo into the files the viewer loads.
plus panorama.json with the drone's position and height, read from the photo.
Usage: python make-panorama-tiles.py photo.jpg out [heading]      (needs: pip install pillow)
heading = compass bearing of the photo's centre, if you know it; aligning works it out otherwise
"""
import json
import os
import re
import sys
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
COLS, ROWS = 8, 4  # keep in sync with the `cols` and `rows` props

src, out = sys.argv[1], sys.argv[2]
os.makedirs(f"{out}/tiles", exist_ok=True)
img = Image.open(src).convert("RGB")
if abs(img.width / img.height - 2) > 0.01:
    sys.exit(f"Expected a 2:1 panorama, got {img.width}x{img.height}")

for name, width, quality in (("preview", 1024, 70), ("base", 4096, 84)):
    img.resize((width, width // 2), Image.LANCZOS).save(
        f"{out}/{name}.jpg", quality=quality, progressive=True)

w, h = img.width // COLS, img.height // ROWS
for r in range(ROWS):
    for c in range(COLS):
        img.crop((c * w, r * h, (c + 1) * w, (r + 1) * h)).save(
            f"{out}/tiles/{r}_{c}.jpg", quality=84, optimize=True)

# DJI writes the drone's position into the photo as text (XMP)
with open(src, "rb") as f:
    head = f.read(512 * 1024).decode("latin-1")


def tag(name):
    m = re.search(name + r'(?:="|>)([+-]?[\d.]+)', head)
    return float(m.group(1)) if m else None


meta = {"lat": tag("GpsLatitude"), "lng": tag("GpsLongitude"),
        "height": tag("RelativeAltitude"), "heading": tag("PoseHeadingDegrees")}
if len(sys.argv) > 3:
    meta["heading"] = float(sys.argv[3])
with open(f"{out}/panorama.json", "w") as f:
    json.dump({k: v for k, v in meta.items() if v is not None}, f, indent=2)

print(f"Wrote {3 + COLS * ROWS} files to {out}")
for key, value in meta.items():
    print(f"  {key}: {value if value is not None else 'not in the photo'}")
