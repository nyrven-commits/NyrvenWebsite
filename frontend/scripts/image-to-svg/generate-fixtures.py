#!/usr/bin/env python3
"""Generate the deterministic 12-image Phase 2B benchmark dataset.

Pure Pillow + Python stdlib, no external assets, no network. Every fixture is
written as PNG and recorded with dimensions and SHA-256 in manifest.json.
Run from frontend/:  python scripts/image-to-svg/generate-fixtures.py
"""

from __future__ import annotations

import hashlib
import json
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[3]
OUT_DIR = ROOT / "docs" / "benchmarks" / "phase2b" / "fixtures"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def rgba(hex_color: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def supersample(w: int, h: int, bg, scale: int, draw_fn) -> Image.Image:
    big = Image.new("RGBA", (w * scale, h * scale), bg)
    d = ImageDraw.Draw(big, "RGBA")
    draw_fn(d, scale)
    return big.resize((w, h), Image.Resampling.LANCZOS)


def poly(d: ImageDraw.ImageDraw, pts, fill, scale: int, outline=None, width: int = 1):
    d.polygon([(int(x * scale), int(y * scale)) for x, y in pts], fill=fill)
    if outline is not None:
        d.line([(int(x * scale), int(y * scale)) for x, y in pts + [pts[0]]], fill=outline, width=max(1, int(width * scale)), joint="curve")


def ellipse(d: ImageDraw.ImageDraw, box, fill=None, outline=None, width: int = 1, scale: int = 1):
    b = [int(v * scale) for v in box]
    d.ellipse(b, fill=fill, outline=outline, width=max(1, int(width * scale)))


def line(d: ImageDraw.ImageDraw, pts, fill, width: int, scale: int):
    d.line([(int(x * scale), int(y * scale)) for x, y in pts], fill=fill, width=max(1, int(width * scale)), joint="curve")


def fixture_simple_logo() -> Image.Image:
    w, h = 480, 480
    bg = rgba("#F8F4EC")
    navy = rgba("#14264A")
    gold = rgba("#E8B03A")

    def draw(d, s):
        # Circular two-color badge mark.
        ellipse(d, [70, 70, 410, 410], fill=navy, scale=s)
        ellipse(d, [152, 100, 206, 154], fill=gold, scale=s)
        ellipse(d, [256, 100, 310, 154], fill=gold, scale=s)
        # Stylized N built from gold polygons.
        poly(d, [(160, 352), (160, 168), (206, 168), (306, 286), (306, 168), (346, 168), (346, 352), (300, 352), (200, 234), (200, 352)], gold, s)
        # Small gold dot for identity.
        ellipse(d, [336, 310, 368, 342], fill=gold, scale=s)
        # Bottom rule with two colors.
        d.rectangle([int(120 * s), int(424 * s), int(360 * s), int(432 * s)], fill=navy)
        d.rectangle([int(276 * s), int(424 * s), int(360 * s), int(432 * s)], fill=gold)

    return supersample(w, h, bg, 4, draw)


def fixture_complex_logo() -> Image.Image:
    w, h = 640, 640
    bg = rgba("#0F172A")
    colors = ["#F97316", "#F59E0B", "#FACC15", "#84CC16", "#10B981", "#14B8A6", "#06B6D4", "#3B82F6", "#6366F1", "#8B5CF6", "#D946EF", "#EC4899"]

    def draw(d, s):
        cx, cy = 320, 302
        # Ring and radial multi-color burst.
        ellipse(d, [58, 40, 582, 564], fill=rgba("#172554"), outline=rgba("#93C5FD"), width=6, scale=s)
        for i, c in enumerate(colors):
            angle = math.radians(i * 30 - 90)
            a0 = angle - math.radians(12)
            a1 = angle + math.radians(12)
            r0, r1 = 62, 190 if i % 2 == 0 else 164
            pts = [
                (cx + math.cos(a0) * r0, cy + math.sin(a0) * r0),
                (cx + math.cos(a0) * r1, cy + math.sin(a0) * r1),
                (cx + math.cos(angle) * (r1 + 14), cy + math.sin(angle) * (r1 + 14)),
                (cx + math.cos(a1) * r1, cy + math.sin(a1) * r1),
                (cx + math.cos(a1) * r0, cy + math.sin(a1) * r0),
            ]
            poly(d, pts, rgba(c), s)
            ellipse(d, [cx + math.cos(angle) * r1 - 11, cy + math.sin(angle) * (r1 + 14) - 11, cx + math.cos(angle) * r1 + 11, cy + math.sin(angle) * (r1 + 14) + 11], fill=rgba("#FFFFFF"), scale=s)
        # Center emblem.
        ellipse(d, [222, 204, 418, 400], fill=rgba("#081226"), outline=rgba("#FFFFFF"), width=7, scale=s)
        poly(d, [(320, 226), (378, 302), (320, 378), (262, 302)], rgba("#FDE68A"), s)
        poly(d, [(320, 258), (350, 302), (320, 346), (290, 302)], rgba("#0EA5E9"), s)
        # Ribbon banner with three color stripes.
        poly(d, [(92, 486), (548, 486), (520, 540), (120, 540)], rgba("#F8FAFC"), s, outline=rgba("#0F172A"), width=5)
        for i, c in enumerate(["#EF4444", "#F59E0B", "#10B981"]):
            x0 = 164 + i * 100
            poly(d, [(x0, 500), (x0 + 62, 500), (x0 + 46, 526), (x0 - 16, 526)], rgba(c), s)
        # Corner accents.
        for i, c in enumerate(colors):
            angle = math.radians(i * 45 + 22.5)
            x = cx + math.cos(angle) * 252
            y = cy + math.sin(angle) * 252
            ellipse(d, [x - 15, y - 15, x + 15, y + 15], fill=rgba(c), scale=s)
        ellipse(d, [288, 568, 352, 632], fill=rgba("#F8FAFC"), outline=rgba("#38BDF8"), width=5, scale=s)
        poly(d, [(320, 580), (342, 606), (320, 620), (298, 606)], rgba("#F97316"), s)

    return supersample(w, h, bg, 3, draw)


def fixture_transparent_illustration() -> Image.Image:
    w, h = 560, 560

    def draw(d, s):
        # Planet with ring.
        ellipse(d, [62, 150, 268, 356], fill=rgba("#14B8A6"), outline=rgba("#0F766E"), width=5, scale=s)
        ellipse(d, [92, 186, 140, 234], fill=rgba("#5EEAD4"), scale=s)
        ellipse(d, [172, 262, 214, 304], fill=rgba("#99F6E4"), scale=s)
        ellipse(d, [134, 142, 196, 160], fill=rgba("#FDE68A"), scale=s)
        # Ring arcs in front/behind.
        line(d, [(40, 284), (110, 332), (210, 344), (292, 306)], rgba("#F59E0B"), 13, s)
        line(d, [(46, 270), (128, 240), (222, 224), (286, 238)], rgba("#FBBF24"), 10, s)
        # Rocket body.
        poly(d, [(322, 96), (404, 180), (404, 356), (322, 420), (240, 356), (240, 180)], rgba("#F8FAFC"), s, outline=rgba("#1E293B"), width=6)
        poly(d, [(322, 96), (404, 180), (322, 208), (240, 180)], rgba("#EF4444"), s, outline=rgba("#1E293B"), width=6)
        ellipse(d, [278, 224, 366, 312], fill=rgba("#38BDF8"), outline=rgba("#1E293B"), width=6, scale=s)
        ellipse(d, [296, 240, 330, 274], fill=rgba("#BAE6FD"), scale=s)
        # Fins.
        poly(d, [(240, 300), (176, 386), (240, 370)], rgba("#EF4444"), s, outline=rgba("#1E293B"), width=6)
        poly(d, [(404, 300), (468, 386), (404, 370)], rgba("#EF4444"), s, outline=rgba("#1E293B"), width=6)
        # Exhaust flame.
        poly(d, [(290, 420), (322, 512), (354, 420)], rgba("#FB923C"), s, outline=rgba("#9A3412"), width=4)
        poly(d, [(308, 420), (322, 474), (336, 420)], rgba("#FDE047"), s)
        # Small stars and planets.
        for x, y, r, c in [(462, 108, 12, "#FDE68A"), (486, 420, 18, "#60A5FA"), (112, 452, 9, "#F472B6"), (214, 62, 8, "#FFFFFF"), (474, 284, 7, "#FFFFFF"), (78, 84, 6, "#FDE68A")]:
            poly(d, [(x, y - r), (x + r * 0.35, y - r * 0.35), (x + r, y), (x + r * 0.35, y + r * 0.35), (x, y + r), (x - r * 0.35, y + r * 0.35), (x - r, y), (x - r * 0.35, y - r * 0.35)], rgba(c), s)
        # Ground cloud cutouts near bottom.
        ellipse(d, [38, 500, 180, 544], fill=rgba("#E2E8F0"), scale=s)
        ellipse(d, [420, 496, 536, 540], fill=rgba("#CBD5E1"), scale=s)

    return supersample(w, h, (0, 0, 0, 0), 3, draw)


def fixture_pixel_art() -> Image.Image:
    w = h = 256
    cell = 8
    palette = {
        "K": "#0F172A",  # outline / night
        "N": "#1E293B",
        "B": "#1D4ED8",  # sky bands
        "C": "#0284C7",
        "S": "#38BDF8",
        "L": "#7DD3FC",
        "W": "#F8FAFC",
        "Y": "#FDE047",
        "O": "#FB923C",
        "R": "#DC2626",
        "G": "#16A34A",
        "D": "#166534",
        "M": "#78716C",
        "T": "#A16207",
        "P": "#F472B6",
        "E": "#FBCFE8",
    }
    grid = [["B" for _ in range(32)] for _ in range(32)]
    # Sky bands.
    for y in range(10, 14):
        for x in range(32):
            grid[y][x] = "C"
    for y in range(14, 18):
        for x in range(32):
            grid[y][x] = "S"
    for y in range(18, 22):
        for x in range(32):
            grid[y][x] = "L"
    # Stars.
    for x, y in [(2, 2), (7, 4), (13, 1), (19, 3), (25, 2), (29, 6), (5, 8), (16, 7), (23, 8), (10, 5), (21, 5)]:
        grid[y][x] = "W"
    # Sun with rays.
    for y in range(2, 9):
        for x in range(23, 30):
            if (x - 26) ** 2 + (y - 5) ** 2 <= 9:
                grid[y][x] = "Y"
    # Clouds.
    for x, y, c in [(2, 8, "W"), (3, 7, "W"), (4, 8, "W"), (5, 8, "W"), (14, 10, "W"), (15, 9, "W"), (16, 9, "W"), (17, 10, "W")]:
        grid[y][x] = c
    # Mountains.
    for x in range(32):
        h1 = 22 + int(4 * abs(math.sin((x + 2) * 0.45)))
        h2 = 23 + int(3 * abs(math.sin((x + 9) * 0.38)))
        for y in range(h1, 32):
            grid[y][x] = "D" if y >= 27 else "G"
        if 8 <= x <= 16 and h1 <= 21:
            for y in range(h1, min(32, h1 + 2)):
                grid[y][x] = "W"
        for y in range(h2, 32):
            if grid[y][x] not in ("W",):
                grid[y][x] = "G" if y < 28 else "D"
    # River/ground path.
    for x in range(32):
        y = 29 + int(1.5 * math.sin(x * 0.5))
        grid[min(31, y)][x] = "S"
        grid[min(31, y + 1)][x] = "C"
    # Tree.
    for y in range(20, 25):
        grid[y][21] = "T"
        grid[y][22] = "T"
    for y in range(16, 22):
        for x in range(18, 26):
            if abs(x - 21.5) + abs(y - 19) <= 4:
                grid[y][x] = "G" if (x + y) % 3 else "D"
    # House.
    for y in range(24, 28):
        for x in range(4, 10):
            grid[y][x] = "W" if x < 9 else "M"
    for x in range(3, 11):
        grid[23][x] = "R"
        if 4 <= x <= 9:
            grid[22][x] = "R"
    for x in range(4, 9):
        grid[21][x] = "R"
    grid[26][6] = "T"
    grid[26][7] = "T"
    grid[25][6] = "Y"
    # Character.
    for y in range(25, 28):
        for x in range(24, 27):
            grid[y][x] = "P"
    grid[24][25] = "E"
    grid[23][25] = "K"
    grid[23][26] = "K"
    grid[25][24] = "E"
    grid[25][27] = "E"
    grid[28][24] = "K"
    grid[28][27] = "K"
    # Foreground grass.
    for x in range(32):
        if x % 3 == 0:
            grid[31][x] = "D"
        if x % 5 == 0:
            grid[30][x] = "G"
    # Outline some sprite edges? Keep crisp.

    img = Image.new("RGBA", (w, h), rgba("#0F172A"))
    d = ImageDraw.Draw(img)
    for y in range(32):
        for x in range(32):
            d.rectangle([x * cell, y * cell, (x + 1) * cell - 1, (y + 1) * cell - 1], fill=rgba(palette[grid[y][x]]))
    return img


def fixture_flat_illustration() -> Image.Image:
    w, h = 720, 540
    bg = rgba("#F6EBD6")

    def draw(d, s):
        # Sun.
        ellipse(d, [500, 60, 640, 200], fill=rgba("#F97316"), scale=s)
        ellipse(d, [526, 86, 614, 174], fill=rgba("#FDBA74"), scale=s)
        # Clouds.
        for x, y, sc in [(80, 92, 1.0), (290, 138, 0.8), (560, 250, 0.9)]:
            ellipse(d, [x, y, x + 120 * sc, y + 42 * sc], fill=rgba("#FFF7ED"), scale=s)
            ellipse(d, [x + 28 * sc, y - 24 * sc, x + 98 * sc, y + 42 * sc], fill=rgba("#FFF7ED"), scale=s)
            ellipse(d, [x + 66 * sc, y - 6 * sc, x + 140 * sc, y + 42 * sc], fill=rgba("#FFEDD5"), scale=s)
        # Distant mountain layers.
        poly(d, [(0, 390), (118, 226), (206, 324), (310, 188), (446, 370), (540, 268), (720, 404), (720, 540), (0, 540)], rgba("#93C5FD"), s)
        poly(d, [(0, 414), (150, 288), (262, 380), (390, 252), (520, 400), (640, 312), (720, 402), (720, 540), (0, 540)], rgba("#3B82F6"), s)
        poly(d, [(0, 426), (180, 352), (328, 420), (474, 320), (610, 424), (720, 382), (720, 540), (0, 540)], rgba("#1D4ED8"), s)
        # Snow caps.
        poly(d, [(310, 188), (276, 234), (300, 224), (320, 242), (346, 216)], rgba("#F8FAFC"), s)
        poly(d, [(390, 252), (362, 292), (388, 280), (408, 298), (430, 276)], rgba("#F8FAFC"), s)
        # Lake.
        d.rectangle([int(0 * s), int(430 * s), int(720 * s), int(540 * s)], fill=rgba("#0E7490"))
        for i, y in enumerate([452, 476, 504]):
            d.rounded_rectangle([int((40 + i * 70) * s), int(y * s), int((250 + i * 90) * s), int((y + 8) * s)], radius=int(4 * s), fill=rgba("#22D3EE" if i % 2 == 0 else "#67E8F9"))
            d.rounded_rectangle([int((420 - i * 30) * s), int((y + 10) * s), int((670 - i * 60) * s), int((y + 16) * s)], radius=int(3 * s), fill=rgba("#A5F3FC"))
        # Left trees.
        for x, base, scale_t in [(64, 440, 1.0), (150, 452, 0.78), (224, 444, 0.9)]:
            d.rectangle([int((x - 9 * scale_t) * s), int((base - 86 * scale_t) * s), int((x + 9 * scale_t) * s), int(base * s)], fill=rgba("#78350F"))
            poly(d, [(x, base - 190 * scale_t), (x - 58 * scale_t, base - 88 * scale_t), (x - 28 * scale_t, base - 86 * scale_t), (x - 68 * scale_t, base - 42 * scale_t), (x + 68 * scale_t, base - 42 * scale_t), (x + 28 * scale_t, base - 86 * scale_t), (x + 58 * scale_t, base - 88 * scale_t)], rgba("#15803D"), s)
            poly(d, [(x, base - 190 * scale_t), (x, base - 44 * scale_t), (x + 68 * scale_t, base - 42 * scale_t), (x + 28 * scale_t, base - 86 * scale_t), (x + 58 * scale_t, base - 88 * scale_t)], rgba("#166534"), s)
        # Foreground dock and little boat.
        d.rectangle([int(0 * s), int(504 * s), int(250 * s), int(518 * s)], fill=rgba("#92400E"))
        for x in [40, 100, 160, 220]:
            d.rectangle([int(x * s), int(518 * s), int((x + 14) * s), int(564 * s)], fill=rgba("#78350F"))
        poly(d, [(300, 486), (430, 486), (402, 514), (328, 514)], rgba("#DC2626"), s)
        poly(d, [(358, 414), (358, 486), (410, 486)], rgba("#F8FAFC"), s)
        # Birds.
        for x, y in [(250, 92), (286, 68), (330, 100), (430, 126)]:
            line(d, [(x - 16, y), (x, y - 9), (x + 16, y)], rgba("#1E293B"), 4, s)

    return supersample(w, h, bg, 2, draw)


def fixture_anime_illustration() -> Image.Image:
    w, h = 600, 720
    bg = rgba("#DDF3FF")
    ink = rgba("#1F2937")

    def draw(d, s):
        # Flat background with circle and diagonal bands.
        ellipse(d, [64, 80, 536, 552], fill=rgba("#BAE6FD"), scale=s)
        poly(d, [(0, 592), (600, 430), (600, 532), (0, 694)], rgba("#93C5FD"), s)
        poly(d, [(0, 676), (600, 514), (600, 566), (0, 728)], rgba("#60A5FA"), s)
        for x, y, r in [(92, 96, 8), (510, 128, 7), (76, 288, 6), (528, 332, 9), (486, 64, 5)]:
            ellipse(d, [x - r, y - r, x + r, y + r], fill=rgba("#FFFFFF"), scale=s)
        # Back hair mass.
        poly(d, [(150, 640), (132, 452), (154, 296), (208, 202), (300, 164), (392, 202), (446, 296), (468, 452), (450, 640), (390, 612), (300, 636), (210, 612)], rgba("#312E81"), s, outline=ink, width=6)
        # Shoulders / dress.
        poly(d, [(100, 720), (142, 602), (232, 566), (368, 566), (458, 602), (500, 720)], rgba("#F8FAFC"), s, outline=ink, width=6)
        poly(d, [(244, 566), (300, 620), (356, 566), (340, 550), (260, 550)], rgba("#38BDF8"), s, outline=ink, width=5)
        poly(d, [(276, 598), (300, 624), (324, 598), (312, 578), (288, 578)], rgba("#EF4444"), s)
        # Neck.
        poly(d, [(270, 506), (270, 566), (330, 566), (330, 506)], rgba("#FCD9C4"), s, outline=ink, width=5)
        # Face.
        ellipse(d, [196, 238, 404, 512], fill=rgba("#FFE1CF"), outline=ink, width=7, scale=s)
        # Ears.
        ellipse(d, [180, 366, 214, 430], fill=rgba("#FFE1CF"), outline=ink, width=5, scale=s)
        ellipse(d, [386, 366, 420, 430], fill=rgba("#FFE1CF"), outline=ink, width=5, scale=s)
        # Hair bangs.
        poly(d, [(184, 304), (212, 198), (300, 158), (390, 198), (420, 306), (386, 262), (356, 326), (328, 250), (298, 334), (268, 250), (242, 324), (214, 262)], rgba("#4338CA"), s, outline=ink, width=6)
        poly(d, [(196, 288), (248, 196), (300, 178), (272, 224), (242, 278)], rgba("#818CF8"), s)
        poly(d, [(332, 196), (376, 236), (398, 300), (366, 262), (350, 226)], rgba("#818CF8"), s)
        # Side locks.
        poly(d, [(184, 330), (164, 466), (194, 604), (220, 520), (212, 394)], rgba("#3730A3"), s, outline=ink, width=6)
        poly(d, [(416, 330), (436, 466), (406, 604), (380, 520), (388, 394)], rgba("#3730A3"), s, outline=ink, width=6)
        # Eyes: white, iris, pupil, highlights, lash line.
        for ex, direction in [(252, 1), (348, -1)]:
            ellipse(d, [ex - 36, 358, ex + 36, 430], fill=rgba("#FFFFFF"), outline=ink, width=5, scale=s)
            ellipse(d, [ex - 22, 368, ex + 22, 424], fill=rgba("#0EA5E9"), outline=ink, width=4, scale=s)
            ellipse(d, [ex - 10, 382, ex + 10, 410], fill=rgba("#0F172A"), scale=s)
            ellipse(d, [ex - 16, 374, ex - 2, 390], fill=rgba("#FFFFFF"), scale=s)
            ellipse(d, [ex + 6, 404, ex + 14, 412], fill=rgba("#BAE6FD"), scale=s)
            line(d, [(ex - 38, 358), (ex, 344), (ex + 38, 358)], ink, 9, s)
            line(d, [(ex - 30, 430), (ex, 438), (ex + 26, 432)], ink, 4, s)
            poly(d, [(ex - 30, 344), (ex - 20, 326), (ex - 6, 340)], ink, s)
        # Brows, nose, mouth, blush.
        line(d, [(220, 326), (266, 312)], ink, 6, s)
        line(d, [(334, 312), (380, 326)], ink, 6, s)
        line(d, [(300, 432), (296, 452), (306, 454)], rgba("#D99A83"), 4, s)
        line(d, [(280, 474), (300, 486), (320, 474)], ink, 5, s)
        line(d, [(288, 486), (300, 492), (312, 486)], rgba("#F472B6"), 5, s)
        ellipse(d, [214, 444, 246, 456], fill=rgba("#FDA4AF"), scale=s)
        ellipse(d, [354, 444, 386, 456], fill=rgba("#FDA4AF"), scale=s)
        # Hair highlights arcs.
        line(d, [(230, 214), (286, 182), (352, 196)], rgba("#A5B4FC"), 8, s)
        line(d, [(180, 388), (174, 470), (190, 552)], rgba("#6366F1"), 5, s)
        line(d, [(420, 388), (426, 470), (410, 552)], rgba("#6366F1"), 5, s)
        # Star hairpin.
        poly(d, [(418, 250), (428, 274), (454, 276), (434, 294), (440, 320), (418, 306), (396, 320), (402, 294), (382, 276), (408, 274)], rgba("#FDE047"), s, outline=ink, width=4)

    return supersample(w, h, bg, 2, draw)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_color(c1, c2, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(lerp(c1[i], c2[i], t))) for i in range(3))


def gradient_stops(stops, t: float):
    t = max(0.0, min(1.0, t))
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        if t <= p1:
            local = 0.0 if p1 == p0 else (t - p0) / (p1 - p0)
            return lerp_color(c0, c1, local)
    return stops[-1][1]


def fixture_gradient_illustration() -> Image.Image:
    w, h = 640, 480
    img = Image.new("RGBA", (w, h))
    px = img.load()
    sky = [(0.0, (24, 20, 72)), (0.34, (86, 42, 138)), (0.58, (214, 72, 128)), (0.76, (250, 138, 92)), (1.0, (255, 214, 132))]
    sun_cx, sun_cy = 430.0, 178.0
    for y in range(h):
        for x in range(w):
            t = y / (h - 1)
            r, g, b = gradient_stops(sky, t)
            # Soft radial sun glow.
            dx, dy = x - sun_cx, y - sun_cy
            dist = math.sqrt(dx * dx + dy * dy)
            glow = max(0.0, 1.0 - dist / 250.0)
            glow = glow * glow
            r = min(255, r + 110 * glow)
            g = min(255, g + 96 * glow)
            b = min(255, b + 28 * glow)
            disc = max(0.0, min(1.0, (72.0 - dist) / 4.0))
            r = lerp(r, 255, disc)
            g = lerp(g, 241, disc)
            b = lerp(b, 179, disc)
            # Layered smooth hills along the bottom.
            ridge1 = 310 + 26 * math.sin(x * 0.011) + 14 * math.sin(x * 0.027 + 1.3)
            ridge2 = 372 + 22 * math.sin(x * 0.014 + 2.0) + 12 * math.sin(x * 0.033)
            ridge3 = 430 + 16 * math.sin(x * 0.018 + 0.6)
            if y >= ridge1:
                depth = min(1.0, (y - ridge1) / (h - ridge1))
                r, g, b = lerp_color((r, g, b), lerp_color((76, 29, 149), (30, 27, 75), depth), 0.92)
            if y >= ridge2:
                depth = min(1.0, (y - ridge2) / (h - ridge2))
                r, g, b = lerp_color((r, g, b), lerp_color((14, 116, 144), (8, 47, 73), depth), 0.94)
            if y >= ridge3:
                depth = min(1.0, (y - ridge3) / (h - ridge3))
                r, g, b = lerp_color((r, g, b), lerp_color((6, 78, 59), (6, 38, 46), depth), 0.95)
            px[x, y] = (int(round(r)), int(round(g)), int(round(b)), 255)
    return img


def value_noise(seed: int, gw: int, gh: int):
    rnd = random.Random(seed)
    grid = [[rnd.random() for _ in range(gw)] for _ in range(gh)]

    def sample(x: float, y: float) -> float:
        fx = (x % gw)
        fy = (y % gh)
        x0 = int(fx)
        y0 = int(fy)
        tx = fx - x0
        ty = fy - y0
        x1 = (x0 + 1) % gw
        y1 = (y0 + 1) % gh
        sx = tx * tx * (3 - 2 * tx)
        sy = ty * ty * (3 - 2 * ty)
        a = lerp(grid[y0][x0], grid[y0][x1], sx)
        b = lerp(grid[y1][x0], grid[y1][x1], sx)
        return lerp(a, b, sy)

    return sample


def fixture_photograph() -> Image.Image:
    w, h = 640, 480
    img = Image.new("RGB", (w, h))
    px = img.load()
    n1 = value_noise(20260210, 16, 12)
    n2 = value_noise(20260211, 48, 32)
    terrain = value_noise(20260212, 40, 10)
    grain_rnd = random.Random(20260213)
    grain = [[grain_rnd.uniform(-5.0, 5.0) for _ in range(w)] for _ in range(h)]
    for y in range(h):
        for x in range(w):
            # Sky with clouds and haze.
            t = y / 300.0
            sky = gradient_stops([(0.0, (54, 110, 178)), (0.42, (134, 184, 220)), (0.72, (242, 188, 132)), (1.0, (255, 226, 176))], t)
            cloud = n1(x / 38.0, y / 30.0) * 0.65 + n2(x / 16.0, y / 12.0) * 0.35
            cloud_mask = max(0.0, min(1.0, (cloud - 0.5) * 2.4)) * max(0.0, 1.0 - y / 260.0)
            cloud_col = (250, 244, 235)
            r, g, b = lerp_color(sky, cloud_col, cloud_mask * 0.7)
            # Sun glow near horizon.
            sd = math.sqrt((x - 430) ** 2 + (y - 250) ** 2)
            sun = max(0.0, 1.0 - sd / 100.0)
            r = min(255, r + 90 * sun * sun)
            g = min(255, g + 72 * sun * sun)
            b = min(255, b + 28 * sun * sun)
            # Distant mountain ridge.
            ridge = 286 + 70 * terrain(x / 58.0, 2.0) - 40 * n2(x / 28.0, 4.0)
            depth_ridge = (y - ridge) / 18.0
            if depth_ridge > -1:
                m = max(0.0, min(1.0, depth_ridge))
                rock_noise = n2(x / 10.0, y / 7.0) * 0.6 + n1(x / 22.0, y / 18.0) * 0.4
                mountain = lerp_color((68, 78, 98), (112, 118, 132), rock_noise)
                # Snow on distant peaks.
                snow = max(0.0, min(1.0, (ridge - 262) / 40.0)) * max(0.0, 1.0 - (y - ridge) / 16.0)
                mountain = lerp_color(mountain, (238, 244, 250), snow * 0.85)
                r, g, b = lerp_color((r, g, b), mountain, m)
            # Lake from y=322 down.
            shore = 322 + 5 * math.sin(x * 0.02) + 3 * math.sin(x * 0.07)
            if y >= shore:
                depth = min(1.0, (y - shore) / (h - shore))
                refl_y = max(0, int(shore - (y - shore) * 0.85))
                rx = (x + int(8 * math.sin(y * 0.13))) % w
                refl = px[rx, refl_y] if refl_y < y else (120, 150, 176)
                ripple = math.sin(y * 0.42 + math.sin(x * 0.05) * 2.0) * 8 + (n2(x / 35.0, y / 6.0) - 0.5) * 26
                water = (refl[0] * 0.62 + 16 + ripple, refl[1] * 0.68 + 28 + ripple, refl[2] * 0.76 + 44 + ripple)
                r, g, b = lerp_color(water, (22, 48, 72), depth * 0.55)
                sparkle = max(0.0, math.sin(y * 0.9 + x * 0.07 + n2(x / 8.0, y / 3.0) * 4)) ** 18
                r = min(255, r + 130 * sparkle)
                g = min(255, g + 120 * sparkle)
                b = min(255, b + 100 * sparkle)
            # Foreground rocks/grass on lower corners.
            fg = max(0.0, (y - 406) / 74.0)
            grass_mask = max(0.0, min(1.0, fg * 1.6 - (n2(x / 9.0, y / 8.0) - 0.35)))
            if grass_mask > 0:
                gc = lerp_color((66, 86, 42), (28, 42, 24), n2(x / 5.0, y / 4.0))
                r, g, b = lerp_color((r, g, b), gc, grass_mask)
            # Photographic grain.
            gr = grain[y][x]
            r = max(0, min(255, r + gr))
            g = max(0, min(255, g + gr * 0.9))
            b = max(0, min(255, b + gr * 0.75))
            px[x, y] = (int(round(r)), int(round(g)), int(round(b)))
    return img.convert("RGBA")


def fixture_line_art() -> Image.Image:
    w, h = 640, 480
    bg = rgba("#FBFBF8")
    ink = rgba("#16181D")

    def draw(d, s):
        # Border.
        d.rectangle([int(18 * s), int(18 * s), int((w - 18) * s), int((h - 18) * s)], outline=ink, width=int(2 * s))
        # Large botanical flower: petals as Bezier-like sampled loops.
        cx, cy = 320, 224
        for k in range(8):
            ang = k * math.pi / 4 + 0.18
            pts = []
            for i in range(61):
                t = i / 60.0
                # teardrop petal curve from center out and back.
                r = 150 * math.sin(math.pi * t) ** 0.85
                off = 36 * math.sin(math.pi * 2 * t) * (t - 0.5) * 2
                px = cx + math.cos(ang) * r - math.sin(ang) * off
                py = cy + math.sin(ang) * r + math.cos(ang) * off
                pts.append((px, py))
            line(d, pts, ink, 2.4, s)
            # Petal vein.
            vp = [(cx + math.cos(ang) * 16, cy + math.sin(ang) * 16), (cx + math.cos(ang) * 118, cy + math.sin(ang) * 118)]
            line(d, vp, ink, 1.3, s)
        ellipse(d, [cx - 34, cy - 34, cx + 34, cy + 34], outline=ink, width=2.6, scale=s)
        ellipse(d, [cx - 14, cy - 14, cx + 14, cy + 14], outline=ink, width=1.6, scale=s)
        for k in range(12):
            ang = k * math.pi / 6
            line(d, [(cx + math.cos(ang) * 10, cy + math.sin(ang) * 10), (cx + math.cos(ang) * 30, cy + math.sin(ang) * 30)], ink, 1.2, s)
        # Stem and leaves.
        line(d, [(320, 258), (312, 344), (336, 420), (300, 452)], ink, 3.0, s)
        for side in (-1, 1):
            pts = []
            for i in range(41):
                t = i / 40.0
                x = 320 + side * 108 * math.sin(math.pi * t)
                y = 350 + 56 * t - 40 * math.sin(math.pi * t) * (0.5 + 0.5 * side * 0.2)
                pts.append((x, y + 28 * side * math.sin(math.pi * t) * 0.3))
            line(d, pts, ink, 2.2, s)
            line(d, [(320, 352), (320 + side * 78, 350 + 22 * side * 0.3)], ink, 1.2, s)
        # Hatching on lower left and right to create line-art density.
        for i in range(26):
            x0 = 42 + i * 11
            line(d, [(x0, 414 + (i % 4) * 2), (x0 + 66, 456 - (i % 5) * 3)], ink, 1.1, s)
        for i in range(22):
            x0 = 430 + i * 8
            line(d, [(x0, 58 + (i % 3) * 2), (x0 + 38, 102 + (i % 4) * 2)], ink, 1.1, s)
        # Small butterflies and arcs.
        for bx, by, sc in [(104, 102, 1.0), (534, 362, 0.82), (508, 116, 0.6)]:
            line(d, [(bx, by), (bx - 24 * sc, by - 28 * sc), (bx - 34 * sc, by - 6 * sc), (bx - 8 * sc, by + 8 * sc), (bx, by)], ink, 1.8, s)
            line(d, [(bx, by), (bx + 24 * sc, by - 28 * sc), (bx + 34 * sc, by - 6 * sc), (bx + 8 * sc, by + 8 * sc), (bx, by)], ink, 1.8, s)
            line(d, [(bx, by), (bx, by + 22 * sc)], ink, 1.4, s)
        # Signature-like curve.
        pts = [(52 + i * 7, 72 + 12 * math.sin(i * 0.55) * math.cos(i * 0.11)) for i in range(18)]
        line(d, pts, ink, 1.7, s)

    return supersample(w, h, bg, 2, draw)


def fixture_tiny_details() -> Image.Image:
    w, h = 320, 240
    img = Image.new("RGBA", (w, h), rgba("#F8FAFC"))
    px = img.load()
    rnd = random.Random(20260214)
    colors = [(15, 23, 42), (220, 38, 38), (37, 99, 235), (22, 163, 74), (234, 88, 12), (147, 51, 234), (13, 148, 136), (202, 138, 4), (236, 72, 153)]

    # Crisp 1px checker patch.
    for y in range(16, 64):
        for x in range(16, 80):
            if (x + y) % 2 == 0:
                px[x, y] = (*colors[0], 255)
            else:
                px[x, y] = (*colors[7], 255)
    # Isolated single pixels and 1px dotted lines over the rest.
    for _ in range(180):
        x = rnd.randrange(6, w - 6)
        y = rnd.randrange(6, h - 6)
        if 12 <= x <= 84 and 12 <= y <= 68:
            continue
        c = colors[rnd.randrange(len(colors))]
        px[x, y] = (*c, 255)
    # Dotted horizontal lines.
    for row, y in enumerate([86, 102, 118, 134]):
        c = colors[(row + 1) % len(colors)]
        for x in range(18 + row * 7, 300, 6 if row % 2 == 0 else 9):
            px[x, y] = (*c, 255)
    # Dashed vertical micro-lines.
    for col, x in enumerate([100, 124, 148, 172, 196, 220, 244, 268]):
        c = colors[(col + 3) % len(colors)]
        for y in range(150, 226, 7):
            px[x, y] = (*c, 255)
            if col % 3 == 0:
                px[x, y + 1] = (*c, 255)
    # Tiny 2x2 and 3x3 motifs.
    for i in range(40):
        x = rnd.randrange(14, w - 16)
        y = rnd.randrange(146, h - 14)
        if (x // 24) % 2 == 0 and 90 <= x <= 280 and y < 145:
            continue
        c = colors[rnd.randrange(len(colors))]
        size = 1 + (i % 3)
        for dy in range(size):
            for dx in range(size):
                px[x + dx, y + dy] = (*c, 255)
    # Micro glyph-like 3x5 patterns in bottom-right corner.
    glyph_bits = [0b111, 0b001, 0b111, 0b100, 0b111]
    for gx in range(4):
        ox = 278 + gx * 8
        c = colors[(gx + 2) % len(colors)]
        for ry, bits in enumerate(glyph_bits):
            for rx in range(3):
                if bits & (1 << (2 - rx)):
                    px[ox + rx + gx * 8 - gx * 8, 214 + ry] = (*c, 255)
    # Keep the last glyph inside bounds; shift the row start.
    return img


def fixture_soft_transparent_edges() -> Image.Image:
    w, h = 512, 512
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    px = img.load()
    blobs = [
        (176.0, 208.0, 132.0, (54, 215, 232)),
        (330.0, 214.0, 138.0, (240, 90, 213)),
        (250.0, 326.0, 146.0, (255, 159, 67)),
        (152.0, 358.0, 92.0, (79, 140, 255)),
        (372.0, 370.0, 96.0, (69, 212, 131)),
    ]
    for y in range(h):
        for x in range(w):
            # Composite soft radial blobs from top to bottom with alpha blending.
            r = g = b = a = 0.0
            for cx, cy, rad, col in blobs:
                dist = math.hypot(x - cx, y - cy)
                t = max(0.0, 1.0 - dist / rad)
                alpha = (t * t * (3 - 2 * t)) ** 1.7
                # Add fine radial ring modulation for smooth edge stress.
                alpha *= 0.86 + 0.14 * math.sin(dist * 0.22)
                if alpha <= 0.002:
                    continue
                sa = alpha
                out_a = sa + a * (1 - sa)
                if out_a <= 0:
                    continue
                r = (col[0] * sa + r * a * (1 - sa)) / out_a
                g = (col[1] * sa + g * a * (1 - sa)) / out_a
                b = (col[2] * sa + b * a * (1 - sa)) / out_a
                a = out_a
            if a > 0:
                px[x, y] = (int(round(r)), int(round(g)), int(round(b)), int(round(a * 255)))
    return img


def fixture_high_resolution() -> Image.Image:
    w, h = 1600, 1200
    img = Image.new("RGB", (w, h))
    px = img.load()
    # Smooth gradient sky, then crisp vector-like city and geometric art.
    sky = [(0.0, (11, 18, 44)), (0.42, (39, 45, 112)), (0.68, (142, 70, 142)), (0.86, (246, 130, 112)), (1.0, (255, 209, 137))]
    for y in range(h):
        t = y / (h - 1)
        r, g, b = gradient_stops(sky, t)
        # Gentle horizontal hue drift keeps the gradient rich.
        drift = 14 * math.sin((y / h) * math.pi * 2.0)
        for x in range(w):
            rr = max(0, min(255, r + drift * (x / w - 0.5)))
            px[x, y] = (int(round(rr)), int(round(g)), int(round(b)))
    img = img.convert("RGBA")
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay, "RGBA")
    # Large sun / moon discs with concentric color bands.
    for i, (rad, col) in enumerate([(230, (255, 210, 122, 255)), (190, (255, 167, 112, 255)), (150, (255, 124, 124, 255))]):
        d.ellipse([1120 - rad, 340 - rad, 1120 + rad, 340 + rad], fill=(*col[:3], 255))
    # Stars across the sky.
    rnd = random.Random(20260215)
    for _ in range(260):
        x = rnd.randrange(30, w - 30)
        y = rnd.randrange(20, 620)
        r = rnd.choice([2, 2, 3, 4])
        c = rnd.choice([(255, 255, 255), (253, 224, 71), (191, 219, 254), (251, 207, 232)])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(*c, 255))
    # Layered mountain skyline.
    layers = [
        ("#3B2A6B", [(0, 820), (0, 630), (140, 560), (300, 646), (470, 520), (650, 660), (820, 574), (1010, 680), (1190, 566), (1400, 670), (1600, 592), (1600, 820)]),
        ("#2A2358", [(0, 900), (0, 700), (170, 632), (360, 724), (560, 612), (760, 738), (960, 666), (1160, 760), (1370, 648), (1600, 730), (1600, 900)]),
    ]
    for color, pts in layers:
        poly(d, pts, rgba(color), 1)
    # City buildings with many windows (detail stress).
    buildings = []
    x = 40
    palette = ["#22D3EE", "#A78BFA", "#F472B6", "#FBBF24", "#34D399", "#60A5FA", "#FB7185"]
    idx = 0
    while x < w - 80:
        bw = rnd.randrange(62, 132)
        bh = rnd.randrange(180, 520)
        top = 1030 - bh
        color = palette[idx % len(palette)]
        d.rectangle([x, top, x + bw, 1040], fill=(22, 27, 58, 255))
        d.rectangle([x + 8, top - 16, x + bw - 8, top], fill=(30, 38, 80, 255))
        # Roof light.
        d.rectangle([x + bw // 2 - 5, top - 38, x + bw // 2 + 5, top - 16], fill=rgba(color))
        # Windows grid.
        cols = max(2, (bw - 20) // 18)
        rows = max(3, (bh - 26) // 24)
        for r in range(rows):
            for c in range(cols):
                if rnd.random() < 0.34:
                    continue
                wx = x + 12 + c * 18
                wy = top + 18 + r * 24
                wc = rnd.choice([(253, 224, 71), (125, 211, 252), (251, 146, 60), (244, 114, 182), (167, 139, 250), (248, 250, 252)])
                d.rectangle([wx, wy, wx + 9, wy + 12], fill=(*wc, 255))
        buildings.append((x, top, bw, bh, color))
        x += bw + rnd.randrange(6, 18)
        idx += 1
    # Foreground geometric plaza bands with circles.
    d.rectangle([0, 1030, w, h], fill=(13, 17, 42, 255))
    for i in range(14):
        y = 1050 + i * 11
        d.rectangle([0, y, w, y + 5], fill=(24, 30, 70, 255) if i % 2 == 0 else (18, 23, 58, 255))
    for i, color in enumerate(palette * 2):
        cx = 80 + i * 78
        cy = 1118 + int(18 * math.sin(i * 1.3))
        rad = 20 + (i % 4) * 5
        d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=rgba(color))
        d.ellipse([cx - rad + 7, cy - rad + 7, cx + rad - 7, cy + rad - 7], fill=(13, 17, 42, 255))
    img = Image.alpha_composite(img, overlay)
    # Final subtle framing lines.
    d2 = ImageDraw.Draw(img, "RGBA")
    d2.rectangle([24, 24, w - 24, h - 24], outline=(248, 250, 252, 180), width=3)
    return img


FIXTURES = [
    ("01-simple-two-color-logo", "Simple two-color logo", "Crisp two-color geometric mark on a flat background.", fixture_simple_logo),
    ("02-complex-multicolor-logo", "Complex multi-color logo", "Badge mark with a 12-color radial burst, ribbon and accents.", fixture_complex_logo),
    ("03-transparent-illustration", "Transparent PNG illustration", "Rocket and planet cutout with transparent background and anti-aliased edges.", fixture_transparent_illustration),
    ("04-pixel-art", "Pixel art", "32x32 sprite scaled 8x with a 16-color palette and hard pixel edges.", fixture_pixel_art),
    ("05-flat-vector-illustration", "Flat vector-style illustration", "Layered landscape with a limited flat palette and anti-aliased polygons.", fixture_flat_illustration),
    ("06-anime-illustration", "Anime illustration", "Cel-shaded character portrait with line work, eyes, hair highlights and pastel background.", fixture_anime_illustration),
    ("07-gradient-illustration", "Gradient illustration", "Smooth multi-stop sky, radial sun glow and gradient hill layers.", fixture_gradient_illustration),
    ("08-photograph", "Photograph", "Pseudo-photographic landscape with atmosphere, terrain noise, reflections and grain.", fixture_photograph),
    ("09-thin-line-art", "Thin line art", "Monochrome botanical ink drawing with multiple line widths and hatching.", fixture_line_art),
    ("10-tiny-details", "Tiny details and isolated pixels", "1px dots, dotted lines, 1px checkerboard and 3x5 micro glyphs.", fixture_tiny_details),
    ("11-soft-transparent-edges", "Soft transparent edges", "Overlapping radial alpha blooms with smooth 8-bit transparency.", fixture_soft_transparent_edges),
    ("12-high-resolution-artwork", "High-resolution artwork", "1600x1200 gradient-sky poster with layered skyline and hundreds of detail primitives.", fixture_high_resolution),
]


def main():
    manifest = []
    for name, title, description, fn in FIXTURES:
        img = fn()
        path = OUT_DIR / f"{name}.png"
        img.save(path, format="PNG", optimize=True)
        data = path.read_bytes()
        manifest.append(
            {
                "id": name,
                "title": title,
                "description": description,
                "file": f"{name}.png",
                "width": img.width,
                "height": img.height,
                "mode": img.mode,
                "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )
        print(f"wrote {path.name} {img.width}x{img.height} {len(data)} bytes {img.mode}")
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"manifest: {OUT_DIR / 'manifest.json'} ({len(manifest)} fixtures)")


if __name__ == "__main__":
    main()
