# Phase 2C — Real Background Tools (`background-eraser`, `background-remover`)

Status: implemented and verified locally. **Not deployed.**

Phase 2C replaces the two fake image workspaces with working, browser-side background tools. `background-eraser` was a CSS-only simulation ("brush" sliders that changed nothing) and `background-remover` was a placeholder that could not run anywhere. Both now process real pixels and export real transparent files. The third tool in the family, `image-enhancer`, is deliberately **deferred** — see section 9.

No processing engine, worker contract, API endpoint, credit rule, auth flow, Firebase config or catalog entry was modified beyond the two tool profiles that already existed for these slugs.

---

## 1. Scope

| Tool | Before Phase 2C | After Phase 2C |
|---|---|---|
| `background-eraser` | Fake UI, no image processing, no output | Manual erase / restore / magic-eraser canvas with undo, history and real PNG/WebP export |
| `background-remover` | Placeholder — `mode: 'engine'`, unavailable | Automatic colour-key removal from the border colour, eyedropper, feathering, replacement backdrop, real export |
| `image-enhancer` | Simulated sliders, honest "connects next" copy | **Unchanged.** Deferred to a later AI/ONNX phase |

Result for the image category: **31 of 40** tools now run in the browser, **8** are implemented server engines that are not yet deployed, and **1** (`image-enhancer`) is deferred. Catalog-wide: 61 tools run locally (30 developer + 31 image); the rest are untouched.

---

## 2. Engine approach: hybrid, colour-key based

The user chose the hybrid route: build real, useful tools now with deterministic image algorithms, and keep machine-learning segmentation for a later phase that can ship an actual model.

- **Pure pixel engine** — `frontend/src/utils/backgroundCutout.ts`. No DOM, no canvas, no browser globals; every function takes a plain `RgbaImage { data, width, height }`. Covered by 33 Node unit tests.
- **DOM / canvas plumbing** — `frontend/src/utils/backgroundCutoutClient.ts`. File decoding (`createImageBitmap` with an `<img>` fallback), budget-aware downscaling, shared `ImageData`, PNG/WebP encoding, download helper, filename and byte-size formatting.

Both workspaces are honest about what they are: a **colour-based algorithm**, not ML subject segmentation. Copy says "algorithmic colour-based removal", the format badge reads `COLOR KEY · PNG` / `MASK · PNG`, and the remover's note tells users it works best on solid, studio or soft gradient backdrops and that complex scenes may need manual cleanup. There is no "AI" claim anywhere in either tool.

### 2.1 Shared pixel operations

| Function | Behaviour |
|---|---|
| `fitWithinLimits(w, h)` | Scales down to the interactive budget (max edge 4096 px, max 16 MP), preserving aspect ratio; never upscales |
| `buildBackgroundMask(image, { tolerance, mode, reference? })` | Connected-to-border flood from every border pixel (default) or global colour match; reference colour is the dominant border colour unless supplied |
| `floodSelectColor(image, point, { tolerance, contiguous })` | Magic-eraser selection seeded at a click point; 4- or 8-connected, or global |
| `applyMaskToAlpha(image, mask)` | Sets alpha to 0 where the mask is set, leaves colour channels untouched |
| `featherAlpha(image, radius)` | Separable two-pass box blur over the alpha channel only (radius clamped to 32) |
| `paintBrush(target, from, to, options)` | Stamps a soft round brush along a segment with distance-based falloff |
| `summarizeAlpha(image)` | Opaque / partial / transparent counts, transparent ratio, optional subject bounds |
| `cropToBounds`, `flattenOnColor`, `averageColor`, `dominantBorderColor`, `hexToRgb` | Export helpers |

### 2.2 Brush model

- `radius` is in **image pixels**; the workspace converts the on-screen brush diameter per zoom level so the ring stays the size the user selected while the mask is written at full resolution.
- `hardness` 0–100 maps to an opaque core of `radius × (0.2 + 0.8 × hardness / 100)`. Even at 0% a soft brush still clears its centre instead of only ever tinting it.
- **One stroke = one decision.** The workspace snapshots the alpha channel at pointer-down (`reference`) and keeps a per-stroke `Uint8` weight buffer. Inside a stroke the strongest weight per pixel wins, so dragging slowly (many pointer samples) erases exactly as hard as dragging fast, and the feathered rim is not eaten away by successive interpolation steps. Lifting the pointer ends the stroke; the next stroke starts a fresh snapshot, so repeated passes still accumulate as users expect.
- Erasing multiplies alpha by `1 − weight`; restoring blends toward the original alpha (the classic soft-mask brush behaviour). Undo/redo snapshots store alpha only — colour channels never change.

### 2.3 Memory and interactive budgets

- Working canvas is capped at **max edge 4096 px / 16 MP**. Larger uploads are downscaled on load and the UI says so explicitly ("Edited at W × H px … The export uses this working resolution"). There is no silent quality loss.
- The eraser keeps one RGBA buffer plus a shared `ImageData` view; painting repaints only the dirty rectangle via `putImageData(data, 0, 0, x, y, w, h)`.
- Undo history stores alpha snapshots (`width × height` bytes each) under a **96 MB** budget, with at least 4 steps kept.
- `featherAlpha` uses two `Uint8ClampedArray` passes instead of float scratch buffers (~200 MB saved at 16 MP), and both flood fills use a plain frontier stack instead of a full-size `Int32Array` (~64 MB saved).

---

## 3. `background-eraser` workspace

`frontend/src/components/tools/BackgroundEraserWorkspace.tsx` — rewritten.

**Rail**

- **Brush mode** — Erase Brush, Restore Brush, Magic Eraser; Undo / Redo / Reset / Clear.
- **Brush & selection** — brush size (4–400 px), edge hardness, magic colour tolerance, "connected area only" toggle, preview zoom (75 / 100 / 150 / 200%), canvas backdrop (Grid / Dark / Light / Mask — preview only, exports always keep real transparency).
- **Export options** — collapsed `AdvancedSettingsPanel` (output format, trim transparent, filename suffix, quality).
- **Mask summary** — transparent %, kept pixels, soft-edge pixels, undo steps, stroke count, export format, primary Export CTA, local-only privacy note.

**Canvas**

- Pointer painting with `setPointerCapture`, segment interpolation between samples, and an imperative brush ring that never triggers a React re-render on pointer move.
- Backdrop is a CSS checkerboard / dark / light / magenta stage behind a real transparent canvas.
- File info card, downscale disclosure, result card with thumbnail and "Save again", toast feedback for export and errors.

**Export** — PNG or WebP via `canvas.toBlob`; optional trim to visible bounds; filename suffix (default `-erased`). WebP is guarded: if the browser cannot encode WebP the user gets an explicit error telling them to choose PNG instead of a silently mislabelled file.

---

## 4. `background-remover` workspace

`frontend/src/components/tools/BackgroundRemoverWorkspace.tsx` — new.

**Rail**

- **Colour keying** — detection mode (connected to border / every matching colour in frame), colour tolerance (0–100%), edge feather (0–10 px), target colour readout with **Pick** eyedropper (samples a 5×5 average around the click) and **Auto** reset back to the border colour, preview backdrop (Grid / Dark / Light).
- **Output options** — replacement background (transparent, solid colour with picker, soft white studio), trim empty border to subject (export-only), export format (PNG / WebP).
- **More export options** — collapsed advanced panel for the remaining generic image fields.
- **Mask summary** — removed %, kept pixels, subject box, export format, **Remove Background** CTA, link to `/tools/background-eraser` for manual touch-up, and the honest algorithm disclosure.

**Preview**

- The mask recomputes automatically whenever the source, tolerance, mode, feather, sampled colour or replacement backdrop changes.
- Before/after **split slider** over an explicitly sized preview box measured by `ResizeObserver`, so the split line and the eyedropper mapping stay pixel-accurate (no letterboxing offset). Toggle between "Split on" and "Result only".
- Result card with thumbnail and download link after export.

---

## 5. Wiring and catalog profile

| File | Change |
|---|---|
| `frontend/src/data/toolPresets.ts` | `specialKind` union gains `'bg-remover'`; `background-remover` is now `mode: 'browser'` with `specialKind`, `actionLabel: 'Remove Background'`, `formatHint: 'COLOR KEY · PNG'`, single-file upload, and a new `outputFormat` field; the family `isBrowserLive` check includes `background-remover` |
| `frontend/src/pages/ToolPlaceholderPage.tsx` | Dispatch to `BackgroundRemoverWorkspace`; browser-mode tools now show **No credits** in the header badge instead of the catalog's `creditCost` (see below) |
| `frontend/src/components/tools/index.ts` | New barrel export |

**Credit badge honesty fix.** Every in-browser tool is free — it never calls the API and never debits credits — yet the header rendered the catalog's `creditCost` (e.g. "10 credits") next to the "Live In-Browser" badge. That contradiction became visible on the two tools whose copy explicitly promises "no upload, no credits", so browser-mode tools now render **No credits**. Server-engine tools keep showing their cost. No credit logic, pricing data or catalog value was changed.

Existing profile behavior preserved: `background-eraser` keeps its `MASK · PNG` hint and `Export Cutout` label; `image-enhancer` still has no special kind override and keeps its honest "connects next" copy.

---

## 6. Tests

### 6.1 Unit tests (`frontend/tests/background-tools/cutout.test.ts`, 33 tests, Node environment)

- `fitWithinLimits` — no upscale, max edge, 16 MP cap, aspect ratio preserved.
- `toleranceToDistance`, `colorDistance`, `readColor`, `readColorAt`, `averageColor`, `dominantBorderColor`.
- `buildBackgroundMask` — border-connected vs global, strict tolerance stopping at the exact colour, custom reference, empty mask.
- `floodSelectColor` — contiguous vs global, transparent seed, click coordinates.
- `applyMaskToAlpha`, `featherAlpha` (interior unchanged, rim softened), `summarizeAlpha`, `cropToBounds`, `flattenOnColor`, `hexToRgb`.
- `paintBrush` — hard circle, segment interpolation, restore from original alpha, missing base alpha throws, feathered rim partial alpha, **per-stroke idempotence** (replaying the same stroke does not darken the rim; a new stroke does erase further).

Run:

```
cd frontend
npx tsc --noEmit        # clean
npx vitest run          # 97 tests, 10 files, all passing
npm run build           # production build OK
```

### 6.2 Browser verification (headless Chrome via CDP)

A 480×360 test image (white backdrop, red circle subject, blue corner block) was uploaded through the real hidden file input and edited with trusted `Input.dispatchMouseEvent` pointer input. **45/45 checks passed**, including:

**Eraser** — image decodes onto the canvas at source resolution; starts fully opaque; a real drag clears alpha under the cursor and only inside the painted band; **Undo** restores the erased pixel to 255; **Redo** re-applies it; the **Restore Brush** returns the original alpha; **Magic Eraser** removes 124 290 connected backdrop pixels while the subject stays opaque; the exported blob has transparent pixels, and the downloaded file (`subject-test-erased.png`, 12.9 kB) lands in the downloads folder.

**Remover** — both canvases mount; the white border is keyed out automatically (121 849 px) while the subject and the off-colour blue block stay opaque; the live mask summary shows a percentage; **Pick** samples the clicked colour (`#2D6BFF`, exact match to the block); **Auto** restores border detection; the split slider responds; the exported blob keeps transparency.

**Layout** — no horizontal page scroll on either route at 1920 / 1440 / 1280 / 1024 / 768 / 390 / 360 px. Dark and light themes were both captured at 1440 px, plus 390 px spot checks.

Screenshots were captured into the machine's temp folder and are **not committed** (the repository stays binary-free).

---

## 7. Honest limitations

- **Colour-based, not ML.** Both tools separate a subject from a backdrop by colour similarity and connectivity. A white shirt in front of a white wall, hair on a busy background, or a gradient studio sweep with strong shadows will key imperfectly. Complex scenes should go through the eraser for manual touch-up; the remover links to it.
- **No inpainting / generative fill.** Magic erase removes pixels; it does not invent replacement content behind them.
- **No ML segmentation or matting.** That is the deferred `image-enhancer` / future AI phase, not this one.
- **Large images are downscaled** to 4096 px edge / 16 MP for interaction, disclosed on screen; the export uses that working resolution.
- **Edge feather** is a box blur with radius clamped to 32 px (the UI exposes 0–10 px).
- **Undo history** is bounded to 96 MB of alpha snapshots (at least 4 steps), oldest steps dropped first.
- **WebP export** depends on the browser's encoder; PNG is always available.
- **320 px** viewports remain unsupported for the whole app, as documented in Phase 2B.1.

---

## 8. Files touched

| File | Status |
|---|---|
| `frontend/src/utils/backgroundCutout.ts` | New — pure pixel engine |
| `frontend/src/utils/backgroundCutoutClient.ts` | New — canvas / file / encode helpers |
| `frontend/tests/background-tools/cutout.test.ts` | New — 33 engine tests |
| `frontend/src/components/tools/BackgroundRemoverWorkspace.tsx` | New — colour-key remover workspace |
| `frontend/src/components/tools/BackgroundEraserWorkspace.tsx` | Rewritten — real interactive eraser |
| `frontend/src/data/toolPresets.ts` | `bg-remover` special kind, browser-live flag, label, format hint, `outputFormat` field |
| `frontend/src/pages/ToolPlaceholderPage.tsx` | Workspace dispatch + "No credits" badge for browser tools |
| `frontend/src/components/tools/index.ts` | New export |

---

## 9. Deferred: `image-enhancer`

`image-enhancer` keeps its current UI: the upscale factor and enhancement sliders remain a presentation-only simulation with the "connects next" copy, no fake output and no credit debit. Real enhancement needs a super-resolution / segmentation model that cannot ship in this phase's static bundle budget; it will be picked up in the AI/ONNX phase alongside ML background matting. Until then the image category stands at 31 live browser tools + 8 undeployed server converters + 1 deferred.

---

## 10. Next

Roadmap unchanged after this phase:

- **Phase 3A** — PDF tools (23 document routes).
- **Phase 3B** — Office document conversion.
- **Phase 4A / 4B** — media tools (27 media routes).
- **Phase 5** — hardening and deployment of the server image engines (AVIF / TIFF / HEIC).
