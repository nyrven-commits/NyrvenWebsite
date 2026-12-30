# Phase 2B image-to-SVG benchmark results

Generated: 2026-12-29T22:28:28.693Z

Engine: VTracer 1.1.0 (Editable Vector) · NYRVEN pixel-run builder (Pixel-Perfect) · byte-identical embed (Exact Appearance).
Verification renderer: resvg 2.6.2 (resvg-wasm, tiny-skia). Every successful SVG was rasterized at the original dimensions and compared pixel-for-pixel; all metrics below are measured, never estimated.

## 01-simple-two-color-logo — Simple two-color logo

Crisp two-color geometric mark on a flat background.

Source: `01-simple-two-color-logo.png` · 480×480 (230,400 px) · 23.4 KB PNG.

Analysis: category **logo-flat** (Logo / flat graphic) — large flat areas, 42 sizable regions and limited color complexity. Recommended mode **pixel-perfect**, preset **logo-illustration**. Unique colors: 1,009. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.030, gradient density 0.050, flat ratio 0.935, 3,999 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 32,321 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 329 ms | PASS |
| pixel-perfect | ok | 445,562 B | 0/9374 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 469 ms | PASS |
| editable-vector | ok | 302,993 B | 6129/6130 | 0.65 | 39.6 | 0.9872 | 1.0000 | 0.0029 | 0.000 | 0.9933 | 1136 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 9,374 in 1,009 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Cutout spline, lossless colors" (attempt 2) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #F8F4EC added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.29 MB; 6,129 paths / 6,130 drawable shapes.
  - candidates: 1. Cutout polygon, lossless colors — valid, SSIM 0.8748, score 0.8479 · 2. Cutout spline, lossless colors — valid, SSIM 0.9872, score 0.9893 **[selected]** · 3. Stacked polygon, full geometric precision — valid, SSIM 0.9900, score 0.9856 · 4. Cutout spline, layer difference 8 — valid, SSIM 0.9761, score 0.9799

Artifacts: `01-simple-two-color-logo/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 02-complex-multicolor-logo — Complex multi-color logo

Badge mark with a 12-color radial burst, ribbon and accents.

Source: `02-complex-multicolor-logo.png` · 640×640 (409,600 px) · 102.9 KB PNG.

Analysis: category **logo-flat** (Logo / flat graphic) — large flat areas, 100 sizable regions and limited color complexity. Recommended mode **editable-vector**, preset **logo-illustration**. Unique colors: 6,761. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.057, gradient density 0.092, flat ratio 0.878, 15,560 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 140,793 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 269 ms | PASS |
| pixel-perfect | ok | 2,050,828 B | 0/42019 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 815 ms | PASS |
| editable-vector | ok | 1,316,314 B | 26607/26608 | 0.42 | 37.2 | 0.9892 | 1.0000 | 0.0020 | 0.000 | 0.9926 | 2979 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 42,019 in 6,761 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Cutout spline, lossless colors" (attempt 2) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #0F172A added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 1.26 MB; 26,607 paths / 26,608 drawable shapes.
  - candidates: 1. Cutout polygon, lossless colors — valid, SSIM 0.8330, score 0.8093 · 2. Cutout spline, lossless colors — valid, SSIM 0.9892, score 0.9916 **[selected]** · 3. Stacked polygon, full geometric precision — valid, SSIM 0.9687, score 0.9688 · 4. Cutout spline, layer difference 8 — valid, SSIM 0.9831, score 0.9785

Artifacts: `02-complex-multicolor-logo/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 03-transparent-illustration — Transparent PNG illustration

Rocket and planet cutout with transparent background and anti-aliased edges.

Source: `03-transparent-illustration.png` · 560×560 (313,600 px) · 56.1 KB PNG.

Analysis: category **transparent-illustration** (Transparent illustration) — 69% transparent pixels with soft alpha edges. Recommended mode **editable-vector**, preset **transparent-artwork**. Unique colors: 3,955. Alpha levels: 186 (transparent 68.98%, semi-transparent 2.63%). Edge density 0.033, gradient density 0.081, flat ratio 0.917, 11,356 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 76,917 B | 0/0 | 0.00 | 72.5 | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 259 ms | PASS |
| pixel-perfect | ok | 1,212,162 B | 0/23992 | 0.00 | 72.5 | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 420 ms | PASS |
| editable-vector | ok | 658,052 B | 3265/3265+8212m | 1.00 | 27.7 | 0.9916 | 0.9999 | 0.0026 | 0.008 | 0.9618 | 2367 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 23,992 in 3,955 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 8" (attempt 2) by measured fidelity score.
  - Vector alpha mask: exact 185 alpha level(s), 8,212 rectangles. VTracer itself ignores alpha except alpha=0, so this mask preserves transparency.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.63 MB; 3,265 paths / 3,265 drawable shapes.
  - candidates: 1. Cutout polygon, layer difference 8 — valid, SSIM 0.9587, score 0.9186 · 2. Stacked spline, layer difference 8 — valid, SSIM 0.9916, score 0.9871 **[selected]** · 3. Stacked polygon, full geometric precision — valid, SSIM 0.9917, score 0.9869 · 4. Cutout spline, layer difference 16 — valid, SSIM 0.9971, score 0.9828 · 5. Watershed polygon cutout — valid, SSIM 0.9327, score 0.9234

Artifacts: `03-transparent-illustration/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 04-pixel-art — Pixel art

32x32 sprite scaled 8x with a 16-color palette and hard pixel edges.

Source: `04-pixel-art.png` · 256×256 (65,536 px) · 1.4 KB PNG.

Analysis: category **pixel-art** (Pixel art) — 14 flat colors, 94% flat pixels and crisp low-gradient edges. Recommended mode **pixel-perfect**, preset **pixel-art**. Unique colors: 14. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.087, gradient density 0.018, flat ratio 0.938, 98 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 2,229 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 54 ms | PASS |
| pixel-perfect | ok | 8,871 B | 0/184 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 41 ms | PASS |
| editable-vector | ok | 4,437 B | 67/68 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 143 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 184 in 14 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Cutout polygon, lossless colors" (attempt 2) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #1D4ED8 added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.00 MB; 67 paths / 68 drawable shapes.
  - candidates: 1. Pixel fit cutout, lossless colors — valid, SSIM 1.0000, score 1.0000 · 2. Cutout polygon, lossless colors — valid, SSIM 1.0000, score 1.0000 **[selected]** · 3. Cutout spline, lossless colors — valid, SSIM 1.0000, score 1.0000

Artifacts: `04-pixel-art/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 05-flat-vector-illustration — Flat vector-style illustration

Layered landscape with a limited flat palette and anti-aliased polygons.

Source: `05-flat-vector-illustration.png` · 720×540 (388,800 px) · 49.4 KB PNG.

Analysis: category **logo-flat** (Logo / flat graphic) — large flat areas, 227 sizable regions and limited color complexity. Recommended mode **editable-vector**, preset **logo-illustration**. Unique colors: 3,057. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.030, gradient density 0.104, flat ratio 0.902, 6,972 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 67,801 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 208 ms | PASS |
| pixel-perfect | ok | 1,149,701 B | 0/23953 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 434 ms | PASS |
| editable-vector | ok | 598,351 B | 11736/11737 | 0.61 | 41.0 | 0.9888 | 1.0000 | 0.0028 | 0.000 | 0.9933 | 1824 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 23,953 in 3,057 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Cutout spline, lossless colors" (attempt 2) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #F6EBD6 added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.57 MB; 11,736 paths / 11,737 drawable shapes.
  - candidates: 1. Cutout polygon, lossless colors — invalid-svg (Path data must start with a move command.) · 2. Cutout spline, lossless colors — valid, SSIM 0.9888, score 0.9901 **[selected]** · 3. Stacked polygon, full geometric precision — valid, SSIM 0.9855, score 0.9816 · 4. Cutout spline, layer difference 8 — valid, SSIM 0.9820, score 0.9778

Artifacts: `05-flat-vector-illustration/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 06-anime-illustration — Anime illustration

Cel-shaded character portrait with line work, eyes, hair highlights and pastel background.

Source: `06-anime-illustration.png` · 600×720 (432,000 px) · 97.9 KB PNG.

Analysis: category **detailed-illustration** (Detailed illustration) — mixed detail, 86% flat pixels and 113 sizable regions. Recommended mode **editable-vector**, preset **maximum-fidelity**. Unique colors: 4,852. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.045, gradient density 0.135, flat ratio 0.863, 22,546 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 134,021 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 297 ms | PASS |
| pixel-perfect | ok | 2,723,878 B | 0/57933 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 903 ms | PASS |
| editable-vector | ok | 562,304 B | 6235/6236 | 1.64 | 28.9 | 0.9742 | 1.0000 | 0.0078 | 0.000 | 0.9154 | 3288 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 57,933 in 4,852 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 8" (attempt 4) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #DDF3FF added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.54 MB; 6,235 paths / 6,236 drawable shapes.
  - candidates: 1. Cutout polygon, lossless colors, full precision — valid, SSIM 0.7979, score 0.7616 · 2. Stacked spline, lossless colors, full precision — valid, SSIM 0.9755, score 0.9668 · 3. Cutout polygon, lossless colors, compact writer — valid, SSIM 0.7979, score 0.7616 · 4. Stacked spline, layer difference 8 — valid, SSIM 0.9742, score 0.9683 **[selected]** · 5. Watershed polygon cutout — valid, SSIM 0.8708, score 0.8398

Artifacts: `06-anime-illustration/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 07-gradient-illustration — Gradient illustration

Smooth multi-stop sky, radial sun glow and gradient hill layers.

Source: `07-gradient-illustration.png` · 640×480 (307,200 px) · 52.2 KB PNG.

Analysis: category **gradient-illustration** (Gradient illustration) — smooth tonal transitions across 77% of pixels. Recommended mode **editable-vector**, preset **maximum-fidelity**. Unique colors: 14,226. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.010, gradient density 0.770, flat ratio 0.986, 1,666 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 71,669 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 209 ms | PASS |
| pixel-perfect | ok | 3,119,170 B | 0/61947 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 916 ms | PASS |
| editable-vector | ok | 56,854 B | 523/524 | 9.39 | 23.9 | 0.9303 | 1.0000 | 0.0520 | 0.000 | 0.6526 | 1100 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 61,947 in 14,226 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 8" (attempt 4) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #FFF1B3 added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.05 MB; 523 paths / 524 drawable shapes.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
  - candidates: 1. Cutout polygon, lossless colors, full precision — valid, SSIM 0.8830, score 0.7553 · 2. Stacked spline, lossless colors, full precision — valid, SSIM 0.8933, score 0.7683 · 3. Cutout polygon, lossless colors, compact writer — valid, SSIM 0.8830, score 0.7553 · 4. Stacked spline, layer difference 8 — valid, SSIM 0.9303, score 0.8561 **[selected]** · 5. Watershed polygon cutout — valid, SSIM 0.9110, score 0.8536

Artifacts: `07-gradient-illustration/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 08-photograph — Photograph

Pseudo-photographic landscape with atmosphere, terrain noise, reflections and grain.

Source: `08-photograph.png` · 640×480 (307,200 px) · 508.7 KB PNG.

Analysis: category **photograph** (Photograph) — continuous tones, local texture and 9% flat pixels. Recommended mode **exact-appearance**, preset **photograph**. Unique colors: 65,536 (lower bound). Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.055, gradient density 0.945, flat ratio 0.089, 80,161 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 694,841 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 208 ms | PASS |
| pixel-perfect | **failed (complexity-limit)** | — | — | — | — | — | — | — | — | — | — | — |
| editable-vector | ok | 1,761,230 B | 5658/5659 | 4.15 | 28.7 | 0.8272 | 1.0000 | 0.0189 | 0.000 | 0.7887 | 7333 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
  - warning: Photographs rarely trace into compact, faithful vector art. Use Exact Appearance for pixel identity.
  - warning: Unique colors exceed 65,536; the count is a lower bound.
- **pixel-perfect** — failed with `complexity-limit`: Pixel-Perfect Geometry needs more than 20,001 rectangles, above the 10,000 rectangle/path budget.
  - hint: Use Exact Appearance for a pixel-identical SVG, raise the rectangle and path limits, or choose Editable Vector for traced paths.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 12" (attempt 2) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #F4C28C added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 1.68 MB; 5,658 paths / 5,659 drawable shapes.
  - warning: Photographs rarely trace into compact, faithful vector art. Use Exact Appearance for pixel identity.
  - warning: Unique colors exceed 65,536; the count is a lower bound.
  - candidates: 1. Cutout polygon, layer difference 16 — valid, SSIM 0.7536, score 0.8346 · 2. Stacked spline, layer difference 12 — valid, SSIM 0.8272, score 0.8779 **[selected]** · 3. Compact stacked spline, layer difference 24 — valid, SSIM 0.7839, score 0.8484 · 4. Watershed spline cutout — valid, SSIM 0.4634, score 0.5603

Artifacts: `08-photograph/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 09-thin-line-art — Thin line art

Monochrome botanical ink drawing with multiple line widths and hatching.

Source: `09-thin-line-art.png` · 640×480 (307,200 px) · 76.8 KB PNG.

Analysis: category **line-art** (Line art / monochrome) — 100% neutral colors with thin edges and low color complexity. Recommended mode **editable-vector**, preset **line-art**. Unique colors: 1,275. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.110, gradient density 0.092, flat ratio 0.824, 13,347 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 105,161 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 156 ms | PASS |
| pixel-perfect | ok | 1,694,261 B | 0/37142 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 492 ms | PASS |
| editable-vector | ok | 964,518 B | 19713/19714 | 1.49 | 38.3 | 0.9978 | 1.0000 | 0.0060 | 0.000 | 0.9988 | 1784 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 37,142 in 1,275 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Color cutout spline, lossless colors" (attempt 4) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #FBFBF8 added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.92 MB; 19,713 paths / 19,714 drawable shapes.
  - candidates: 1. Binary line-art strokes (Otsu threshold) — valid, SSIM 0.9733, score 0.9567 · 2. Binary line-art strokes, speckle 1 — valid, SSIM 0.9733, score 0.9567 · 3. Color cutout polygon, lossless colors — valid, SSIM 0.7823, score 0.7867 · 4. Color cutout spline, lossless colors — valid, SSIM 0.9978, score 0.9883 **[selected]**

Artifacts: `09-thin-line-art/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 10-tiny-details — Tiny details and isolated pixels

1px dots, dotted lines, 1px checkerboard and 3x5 micro glyphs.

Source: `10-tiny-details.png` · 320×240 (76,800 px) · 2.5 KB PNG.

Analysis: category **pixel-art** (Pixel art) — 10 flat colors, 94% flat pixels and crisp low-gradient edges. Recommended mode **pixel-perfect**, preset **pixel-art**. Unique colors: 10. Alpha levels: 1 (transparent 0.00%, semi-transparent 0.00%). Edge density 0.053, gradient density 0.042, flat ratio 0.937, 3,521 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 3,789 B | 0/0 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 55 ms | PASS |
| pixel-perfect | ok | 184,930 B | 0/4238 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 76 ms | PASS |
| editable-vector | ok | 154,826 B | 451/452 | 0.00 | ∞ | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 248 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 4,238 in 10 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Pixel fit cutout, lossless colors" (attempt 1) by measured fidelity score.
  - Source is fully opaque; no alpha mask is needed.
  - Solid background layer #F8FAFC added: VTracer omits the background layer in cutout output and draws no paper in line-art mode, so the backdrop keeps the SVG opaque like the source.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.15 MB; 451 paths / 452 drawable shapes.
  - candidates: 1. Pixel fit cutout, lossless colors — valid, SSIM 1.0000, score 1.0000 **[selected]** · 2. Cutout polygon, lossless colors — valid, SSIM 0.7092, score 0.7810 · 3. Cutout spline, lossless colors — valid, SSIM 0.9855, score 0.9881

Artifacts: `10-tiny-details/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 11-soft-transparent-edges — Soft transparent edges

Overlapping radial alpha blooms with smooth 8-bit transparency.

Source: `11-soft-transparent-edges.png` · 512×512 (262,144 px) · 70.9 KB PNG.

Analysis: category **transparent-illustration** (Transparent illustration) — 51% transparent pixels with soft alpha edges. Recommended mode **editable-vector**, preset **transparent-artwork**. Unique colors: 36,471. Alpha levels: 253 (transparent 51.26%, semi-transparent 48.74%). Edge density 0.000, gradient density 0.374, flat ratio 0.947, 1,186 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 97,165 B | 0/0 | 2.37 | 27.7 | 0.9985 | 1.0000 | 0.0005 | 0.000 | 0.9176 | 150 ms | PASS |
| pixel-perfect | ok | 5,495,146 B | 0/83377 | 2.37 | 27.7 | 0.9985 | 1.0000 | 0.0005 | 0.000 | 0.9176 | 1324 ms | PASS |
| editable-vector | ok | 3,323,004 B | 1143/1143+69481m | 4.21 | 22.7 | 0.9978 | 1.0000 | 0.0012 | 0.000 | 0.8731 | 4842 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 83,377 in 36,471 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 8" (attempt 2) by measured fidelity score.
  - Vector alpha mask: exact 252 alpha level(s), 69,481 rectangles. VTracer itself ignores alpha except alpha=0, so this mask preserves transparency.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 3.17 MB; 1,143 paths / 1,143 drawable shapes.
  - candidates: 1. Cutout polygon, layer difference 8 — valid, SSIM 0.9924, score 0.9423 · 2. Stacked spline, layer difference 8 — valid, SSIM 0.9978, score 0.9721 **[selected]** · 3. Stacked polygon, full geometric precision — valid, SSIM 0.9977, score 0.9711 · 4. Cutout spline, layer difference 16 — valid, SSIM 0.9957, score 0.9580 · 5. Watershed polygon cutout — valid, SSIM 0.9942, score 0.9421

Artifacts: `11-soft-transparent-edges/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## 12-high-resolution-artwork — High-resolution artwork

1600x1200 gradient-sky poster with layered skyline and hundreds of detail primitives.

Source: `12-high-resolution-artwork.png` · 1600×1200 (1,920,000 px) · 49.9 KB PNG.

Analysis: category **gradient-illustration** (Gradient illustration) — smooth tonal transitions across 25% of pixels. Recommended mode **editable-vector**, preset **maximum-fidelity**. Unique colors: 1,891. Alpha levels: 2 (transparent 0.00%, semi-transparent 0.84%). Edge density 0.106, gradient density 0.247, flat ratio 0.897, 1,255 connected regions.

| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| exact-appearance | ok | 68,511 B | 0/0 | 0.00 | 74.9 | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 833 ms | PASS |
| pixel-perfect | ok | 780,453 B | 0/15825 | 0.00 | 74.9 | 1.0000 | 1.0000 | 0.0000 | 0.000 | 1.0000 | 801 ms | PASS |
| editable-vector | ok | 226,711 B | 1037/1037+9m | 4.33 | 27.5 | 0.9643 | 1.0000 | 0.0213 | 0.000 | 0.9765 | 10669 ms | PASS |

- **exact-appearance** — verdict: all verification criteria passed. All 7 verification criteria passed.
  - Output kind: Embedded Raster / Exact Appearance. The original encoded image bytes are embedded unchanged; this file is NOT editable vector geometry.
  - The size budget for traced SVG output does not limit Exact Appearance; the embedded payload is bounded by the 50 MB source file cap.
  - resvg rasterization is compared pixel-for-pixel against the decoded source, including alpha.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
- **pixel-perfect** — verdict: all verification criteria passed. All 8 verification criteria passed.
  - Output kind: Pixel-Perfect Geometry. Every visible pixel run is an integer-aligned, non-overlapping SVG rectangle; no embedded raster, quantization, smoothing or simplification is used.
  - Rectangles: 15,825 in 1,891 RGBA color groups. Fully transparent pixels are omitted.
  - shape-rendering="crispEdges" keeps edges at exact pixel boundaries. resvg returns premultiplied pixels, so comparison unpremultiplies first: alpha and opaque RGB are exact; semi-transparent RGB is within the premultiply double-rounding bound (up to ~255 / (2 x alpha) per channel at low alpha), and any difference beyond that bound is reported as a violation.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
- **editable-vector** — verdict: all verification criteria passed. All 11 verification criteria passed.
  - Output kind: Editable Vector. Traced with VTracer 1.1.0; selected candidate "Stacked spline, layer difference 8" (attempt 4) by measured fidelity score.
  - Vector alpha mask: exact 2 alpha level(s), 9 rectangles. VTracer itself ignores alpha except alpha=0, so this mask preserves transparency.
  - VTracer options use colorPrecision 8 with no maxColors/palette, so AutoQuantize is disabled. filterSpeckle is 0 for lossless presets and at most 2 for photograph candidates; spline simplify is never enabled.
  - Selected candidate SVG size: 0.22 MB; 1,037 paths / 1,037 drawable shapes.
  - warning: Smooth gradients need many traced regions. If the size limit is reached, use Exact Appearance or raise the limits.
  - candidates: 1. Cutout polygon, lossless colors, full precision — valid, SSIM 0.9704, score 0.9434 · 2. Stacked spline, lossless colors, full precision — valid, SSIM 0.9644, score 0.9485 · 3. Cutout polygon, lossless colors, compact writer — valid, SSIM 0.9704, score 0.9434 · 4. Stacked spline, layer difference 8 — valid, SSIM 0.9643, score 0.9485 **[selected]**

Artifacts: `12-high-resolution-artwork/` contains `.svg` outputs, `.rendered.png` rasterizations, `.compare.png` side-by-side views and `.diff.png` amplified (8×) difference heatmaps for every successful run.

## Summary

- exact-appearance: 12/12 runs succeeded, 12 met all verification targets.
- pixel-perfect: 11/12 runs succeeded, 11 met all verification targets.
- editable-vector: 12/12 runs succeeded, 12 met all verification targets.

