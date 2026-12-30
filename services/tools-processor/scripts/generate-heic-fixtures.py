"""Generates the real HEIC fixtures used by the processor tests.

Requires: pip install pillow-heif==1.9.0
Usage: python scripts/generate-heic-fixtures.py [output-dir]
"""

import os
import sys

from PIL import Image
import pillow_heif

pillow_heif.register_heif_opener()


def make_rgba(width: int, height: int, alpha: bool = False) -> Image.Image:
    image = Image.new("RGBA", (width, height))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            red = int(x * 255 / max(1, width - 1))
            green = int(y * 255 / max(1, height - 1))
            blue = (x + y) * 3 % 256
            a = 128 if (alpha and x < max(1, width // 8)) else 255
            pixels[x, y] = (red, green, blue, a)
    return image


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else "test/fixtures/heic"
    os.makedirs(out, exist_ok=True)

    make_rgba(96, 64).convert("RGB").save(os.path.join(out, "standard.heic"), format="HEIF", quality=85)
    make_rgba(320, 200).convert("RGB").save(os.path.join(out, "large-320x200.heic"), format="HEIF", quality=80)
    make_rgba(64, 96).convert("RGB").save(os.path.join(out, "portrait-64x96.heic"), format="HEIF", quality=85)
    make_rgba(96, 64, alpha=True).save(os.path.join(out, "alpha.heic"), format="HEIF", quality=85)

    exif_image = make_rgba(96, 64).convert("RGB")
    exif = Image.Exif()
    exif[274] = 6
    exif_image.save(os.path.join(out, "exif-orientation-6.heic"), format="HEIF", quality=85, exif=exif)

    standard = open(os.path.join(out, "standard.heic"), "rb").read()
    open(os.path.join(out, "truncated.heic"), "wb").write(standard[: len(standard) // 3])
    open(os.path.join(out, "corrupt.heic"), "wb").write(standard[:64] + bytes([0xAA]) * 512 + standard[576:])
    print("HEIC fixtures written to", out)


if __name__ == "__main__":
    main()
