"""Builds NYRVEN favicon assets from the official wordmark logo.

Requires: Pillow (pip install pillow)
Usage: python frontend/scripts/generate-favicons.py
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
LOGO = ROOT / "public" / "assets" / "nyrven-logo.png"
PUBLIC = ROOT / "public"

CANVAS = 1024
BACKGROUND = (13, 15, 18, 255)  # matches dark-background-elevated (#0D0F12)
CORNER_RADIUS = 220
MARK_HEIGHT = 760

ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def load_mark() -> Image.Image:
    """Crops the leading N monogram from the official wordmark and lifts its
    contrast so the dark-grey half stays legible on the dark tile at 16px."""
    logo = Image.open(LOGO).convert("RGBA")
    crop = logo.crop(logo.getbbox())
    # The N glyph spans x=0..977 (bbox 978x821); the following Y starts at x>=980
    # near the bottom, so crop the monogram box before trimming transparent rows.
    region = crop.crop((0, 0, 978, crop.height))
    mark = region.crop(region.getbbox())
    pixels = mark.load()
    for y in range(mark.height):
        for x in range(mark.width):
            red, green, blue, alpha = pixels[x, y]
            luminance = (red * 299 + green * 587 + blue * 114) // 1000
            tone = min(255, 185 + (luminance * 70) // 255)
            pixels[x, y] = (tone, tone, max(0, tone - 1), alpha)
    target_width = round(mark.width * MARK_HEIGHT / mark.height)
    return mark.resize((target_width, MARK_HEIGHT), Image.Resampling.LANCZOS)


def build_tile(mark: Image.Image, rounded: bool) -> Image.Image:
    tile = Image.new("RGBA", (CANVAS, CANVAS), BACKGROUND)
    if rounded:
        supersample = 4
        mask = Image.new("L", (CANVAS * supersample, CANVAS * supersample), 0)
        draw = ImageDraw.Draw(mask)
        draw.rounded_rectangle(
            (0, 0, CANVAS * supersample - 1, CANVAS * supersample - 1),
            radius=CORNER_RADIUS * supersample,
            fill=255,
        )
        tile.putalpha(mask.resize((CANVAS, CANVAS), Image.Resampling.LANCZOS))
    offset = ((CANVAS - mark.width) // 2, (CANVAS - mark.height) // 2)
    tile.alpha_composite(mark, offset)
    return tile


def main() -> None:
    mark = load_mark()
    rounded = build_tile(mark, rounded=True)
    square = build_tile(mark, rounded=False)

    for size in (16, 32, 48, 256):
        icon = rounded.resize((size, size), Image.Resampling.LANCZOS)
        icon.save(PUBLIC / f"favicon-{size}x{size}.png", format="PNG", optimize=True)

    rounded.save(PUBLIC / "favicon.ico", format="ICO", sizes=ICO_SIZES)
    square.resize((180, 180), Image.Resampling.LANCZOS).save(
        PUBLIC / "apple-touch-icon.png", format="PNG", optimize=True
    )

    # Keep the legacy AI Studio path in sync with the valid icon so no stale
    # malformed 1 MB file can be served from a cached HTML reference.
    legacy = PUBLIC / "assets" / "aistudio" / "favicon.ico"
    if legacy.parent.exists():
        legacy.write_bytes((PUBLIC / "favicon.ico").read_bytes())

    print("Generated favicon.ico, favicon-{16,32,48,256}x*.png and apple-touch-icon.png")


if __name__ == "__main__":
    main()
