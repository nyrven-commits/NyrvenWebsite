# HEIC test fixtures

These are real HEVC-coded HEIF (`heic`/`mif1`/`miaf`) files, not renamed images.
The small fixtures were generated with `pillow-heif 1.9.0` (libheif 1.23.7 + x265 4.3)
from deterministic gradient images; `libheif-example.heic` is the public sample from
the upstream libheif repository (`examples/example.heic`).

| File | Purpose |
| --- | --- |
| `standard.heic` | 96×64 RGB still image with opaque alpha |
| `large-320x200.heic` | 320×200 RGB landscape |
| `portrait-64x96.heic` | 64×96 RGB portrait |
| `alpha.heic` | 96×64 RGBA, left 12 columns at alpha 128 |
| `exif-orientation-6.heic` | 96×64 pixels with a HEIF Exif item carrying TIFF orientation 6 (display 64×96) |
| `libheif-example.heic` | 1280×854 upstream real-world sample photo |
| `truncated.heic` | First third of `standard.heic` |
| `corrupt.heic` | `standard.heic` with a corrupted `meta` region |
| `oversized-8000x8000.heic` | `standard.heic` with patched `ispe` declaring 64 MP |
| `fake-jpeg.heic` | JPEG bytes with a `.heic` name |
| `fake-png.heic` | PNG bytes with a `.heic` name |
| `fake-avif.heic` | AVIF bytes with a `.heic` name |

Regenerate the small fixtures with `scripts/generate-heic-fixtures.py` (requires
`pillow-heif`). The oversized/fake variants are produced with the commands recorded in
`docs/PHASE2A_HEIC.md`.
