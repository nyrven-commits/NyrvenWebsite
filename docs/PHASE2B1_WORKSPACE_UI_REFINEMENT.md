# Phase 2B.1 — Workspace UI Refinement (120 Tools)

Status: implemented and verified locally. **Not deployed.** Phase 2B (image-to-svg engine) is untouched: this phase changes presentation only.

Phase 2B.1 aligns every one of the 120 Useful Tools workspaces on a single visual language: a desktop two-column layout (fixed-feel controls rail on the left, flexible preview/output on the right) that collapses to one column on small screens, shared card/section primitives, consistent typography, and honest loading/error/empty states. No processing engine, worker contract, API endpoint, catalog entry, credit rule, auth flow or conversion behaviour was modified.

---

## 1. Scope and constraints

| Item | Decision |
|---|---|
| Routes in scope | 120 — one dynamic route, `/tools/:toolSlug`, rendered by `ToolPlaceholderPage.tsx` |
| Category split | image 40 · document 23 · media 27 · developer 30 |
| Workspace renderers | `FileConverterWorkspace` 86 · `DevTextWorkspace` 30 · `ImageToSvgWorkspace` 1 · `ImageEnhancerWorkspace` 1 · `BackgroundEraserWorkspace` 1 · `ColorPickerWorkspace` 1 |
| Engine / logic | Untouched — `toolProcessors`, `stage3` service, worker contracts, WASM pipelines, server tool IDs, credit debits and refunds stay byte-identical in behaviour |
| Visual language | NYRVEN brand kept: cyan accent `#36D7E8`, dark-first theme with full light theme, Space Grotesk headlines, Inter labels/body, monospace for technical values only |
| Breakpoints | 1920 / 1440 / 1280 / 1024 / 768 / 390 / 360 px — two columns at ≥1024, stacked below, no horizontal page scroll |

---

## 2. Design language applied

- **Two-column workspaces.** Left rail holds source, configuration, actions and summary; the right column holds preview, editor, queue, results or output. Desktop rail width is set with one CSS custom property (`--tool-controls-max`, default `360px`) instead of generated Tailwind width classes — required because Tailwind 3.4.17 cannot see dynamic class strings at build time.
- **Surfaces.** One card recipe everywhere: `rounded-md border border-light-border bg-light-surface` (dark: `dark:border-dark-border dark:bg-dark-surface`), header strip `px-lg py-md` with a border-bottom, body `p-lg`.
- **Typography.** Headlines/`h1`–`h3` in Space Grotesk; labels, buttons, descriptions and helper copy in Inter; monospace reserved for paths, dimensions, byte sizes, JSON/code, hashes, credit counts and metrics. No monospace body text, no sans-serif code blocks.
- **Controls.** Consistent 40 px inputs, 44 px primary buttons on the rail, `focus-visible` cyan rings, explicit disabled opacity + `cursor-not-allowed`, no placeholder clipping (single-line fields use `truncate` or wrapping descriptions above the field instead of inside it).
- **Status language.** Cyan = live/informational, green = success/verified, red = error, amber = warning; the same badge and note components are reused across families.
- **Motion.** All transitions stay on the existing duration/easing tokens and continue to honour the global reduced-motion toggle.

---

## 3. Shared primitives

All workspace primitives live in `frontend/src/components/tools/` and are imported by relative path inside that folder (avoids a barrel import cycle).

| Component | Responsibility |
|---|---|
| `ToolWorkspaceLayout` | 12-column desktop grid: controls `lg:col-span-4` capped by `--tool-controls-max`, workspace `lg:col-span-8`; optional `title`/`subtitle` row; optional sticky rail (`lg:sticky lg:top-[84px]`); single column below `lg` |
| `ToolPanel` | Vertical stack wrapper for the rail (`flex flex-col gap-lg`) |
| `ToolSection` | Card with header (title, description, `action` slot) and body; `bare` variant for stacking cards inside a card |
| `ToolCard` | Standalone surface for results, metrics and preview stages |
| `FileDropZone` | Shared upload surface: isolated `inputRef`, `useId()` + `aria-controls`, `compact` density, `onReject` hook, keyboard activation, `multiple` + `onFiles` batch API, dynamic copy from the tool profile |
| `AdvancedSettingsPanel` | Collapsible technical parameters; `compact` prop for the rail, `defaultOpen` for tools that need the settings visible first |
| `OutputPanel` | Result surface with a static `SETTINGS_GRID_COLS` map (no dynamic Tailwind classes) and shared metric rows |

---

## 4. Per-family changes

### 4.1 File conversion and media (86 routes — `FileConverterWorkspace`)

- Rebuilt on `ToolWorkspaceLayout`: **Source files** + **Run** on the rail, source/preview/queue/results on the right.
- Upload now uses `FileDropZone` with the tool's own accept list, size limit, `multiple` and batch handler; queue rows keep per-file status, size delta and download.
- `AdvancedSettingsPanel` sits inside the rail and defaults closed; the number of parameters is shown as a `N params` badge.
- Run button text follows `profile.actionLabel`; job orchestration (upload → poll → download → credit refund on failure) is unchanged.
- Result cards, error banners, unavailable-tool state (`TOOL_NOT_AVAILABLE` for engines that are not shipped) and empty queue state use the same card/badge recipe.

### 4.2 Dev / text tools (30 routes — `DevTextWorkspace`)

- Input/output editor cards standardised: 44 px card header with status dot, character/line counters, copy/download/sample actions, monospace content panes at 13 px.
- Tools with settings (`json-formatter`, `regex-tester`, `uuid-generator`, diff, svg, colour conversion, timestamp) get a left rail with **Tool options** / **Pattern** / **Generate**.
- The 15 tools that previously had no settings rail now also use the two-column layout with an **action rail** (Copy output, Download, Sample, input/output/status metrics, local-only privacy note) so they no longer render full-width: `url-encoder`, `url-decoder`, `html-entity-encoder`, `html-entity-decoder`, `jwt-decoder`, `json-minifier`, `yaml-to-json`, `xml-to-json`, `markdown-to-html`, `html-to-markdown`, `hex-to-rgb`, `rgb-to-hex`, `hex-to-hsl`, `hsl-to-hex`, `markdown-previewer`.
- Diff tool keeps its two-up editor above `xl` and stacks cleanly below it.

### 4.3 Image Enhancer (1 route)

- Rail: **Upscale factor** (2×/4× grid), **Enhancement settings** accordion, **Run & summary** with primary CTA, detected dimensions and a privacy note.
- Right: **Comparison stage** for the before/after slider plus **Output Size** / **Upscale** metric cards.

### 4.4 Background Eraser (1 route)

- Rail: **Brush mode**, **Brush & selection** (brush geometry, tolerance, canvas backdrop selector Grid/Dark/Light/Mask), **Export options**, **Mask summary** and CTA. CTA text respects `profile.actionLabel`.
- Right: **Canvas preview** with brush/eraser toolbar and undo/reset controls.

### 4.5 Color Picker (1 route)

- Rail: **Color value** (hex input + copy), **Preset swatches**, **Saved tray**, **Picker options**.
- Right: saturation/value field, hue slider, alpha slider and the token/format readout as a single grouped card; the hue thumb intentionally overhangs its track (clipped-scroll false positive, verified).

### 4.6 Image to SVG (1 route)

- Reference implementation for the visual language: analysis panel, three mode cards (Exact Appearance / Pixel-Perfect / Editable Vector), preset selector, budget overrides and verification report.
- Uses its own grid (workspace `xl:col-span-8`, rail `xl:col-span-4` sticky) but the same surfaces, typography and status language; stacks at ≤1279 px.

---

## 5. Global shell fix (mobile topbar)

The 360/390 px audit found one non-workspace overflow source: the public topbar utility cluster in `frontend/src/layouts/PublicShell.tsx` exceeded the viewport (420 px of content at 390 px, 45 px of document overflow).

- The "Nyrven" wordmark is now hidden below `sm` (the brand mark image remains the link, `alt="NYRVEN"`).
- Header gap and utility-cluster gap were tightened at the base breakpoint only (`gap-sm` / `gap-0.5`, restored to `gap-md` / `gap-sm` from `sm` upwards).
- Result: `docOverflow` 0 at 360 / 390 / 430 / 640 / 768 / 1024; 320 px remains outside the supported range (documented as a known limitation below).

---

## 6. Accessibility and interaction

- Drop zones are `role="button"`, `tabIndex=0`, Enter/Space activated, with `aria-controls` pointing at the isolated file input whose `id` comes from `useId()`; the input itself is visually hidden and removed from the tab order so focus stays on the zone, whose name comes from its visible text.
- Icon-only buttons in the workspaces carry `aria-label`; stateful toggles use `aria-pressed`/`aria-expanded`.
- Focus rings are visible on every interactive surface (`focus-visible:ring-2 ring-accent-cyan`); disabled actions keep readable contrast.
- Colour is never the only signal: status also uses text ("Verified", "Error", "Live", "Local only").

---

## 7. Audit and verification

### 7.1 Route sweep

Method: in-app browser session on the running Vite preview (`npm run dev -- --mode production`, port 5173), navigating all 120 slugs through `pushState` + `popstate` and measuring after each render.

Checked per route: `h1` present, error-boundary text absent, `documentElement.scrollWidth` overflow ≤ 1 px, no element inside `main` crossing the viewport edge, no mojibake, zero console errors.

| Theme | Routes | Failures | Console errors |
|---|---|---|---|
| Dark | 120 | 0 | 0 |
| Light | 120 | 0 | 0 |

Light theme was asserted before and after the sweep (`nyrven-theme=light`, body background `rgb(245, 246, 248)`) so the run cannot silently pass in dark mode.

One element-level flag is a verified false positive: on `color-picker` the hue slider thumb is translated outside its `overflow-hidden` track (564 vs 559 scrollWidth, 5 px). The overhang is the intended knob rendering; the page itself has no overflow.

### 7.2 Responsive matrix

Method: same-origin iframes at each width, eight representative workspaces (converter, image-to-svg, enhancer, eraser, colour picker, regex tester, diff checker, markdown previewer).

| Viewport | Layout | Controls / workspace width (converter) | Page overflow |
|---|---|---|---|
| 1920 | two columns | 360 / 779 | 0 |
| 1440 | two columns | 360 / 779 | 0 |
| 1280 | two columns | 360 / 779 | 0 |
| 1024 | two columns | 304 / 625 | 0 |
| 768 | stacked | 705 | 0 |
| 390 | stacked | 339 | 0 |
| 360 | stacked | 309 | 0 |

56 combinations total (8 × 7), 0 stacking, overflow or width failures. `image-to-svg` reports no `--tool-controls-max` grid because it uses its own `xl:col-span-8/4` grid; it was verified separately and stacks at 390/360 with no overflow.

### 7.3 Upload interaction

`FileDropZone` click-to-browse was verified per family (`jpg-to-png`, `pdf-merger`, `mp4-to-gif`, `image-enhancer`, `background-eraser`): the zone's `aria-controls` resolves to the hidden input and activating the zone calls `input.click()`. `image-to-svg` keeps its own upload button (no `aria-controls` zone) and still works.

### 7.4 Build and test gates

Run from `frontend/` unless noted:

```
npx tsc --noEmit                  # clean
npx vitest run                    # 64 tests, 9 files, all passing
npm run build                     # production build OK
cd workers/api && npm run check   # tsc --noEmit + wrangler deploy --dry-run OK
cd workers/api && npm test        # 87 tests, 3 files, all passing
```

---

## 8. Content correctness cleanup

- Several workspace files contained double-encoded UTF-8 (UTF-8 → Windows-1252 → UTF-8) and UTF-8 BOMs. All mojibake in `frontend/src` (including the `←`/`→`/`…` characters in workspace copy and `services/stage3.ts`) was repaired with a one-off Node rewrite and the BOMs stripped. No mojibake remains in the 120-route sweep.
- Status, error and empty-state copy was rewritten in-place; no tool names, IDs or output labels changed.

---

## 9. Screenshots

Captured locally only (not committed) with headless Chrome at `1440×1100` for dark and light variants of image converter, image-to-svg, image enhancer, background eraser, PDF converter, video converter, dev text and colour picker, plus `390×844` mobile spot checks. Screenshots live under the machine's temp folder; the repository intentionally stays binary-free for this phase.

---

## 10. Files touched

| File | Change |
|---|---|
| `frontend/src/components/tools/ToolWorkspaceLayout.tsx` | Grid + `ToolPanel`/`ToolSection`/`ToolCard` primitives |
| `frontend/src/components/tools/FileDropZone.tsx` | a11y, `multiple`/`onFiles`, `compact`, `onReject` |
| `frontend/src/components/tools/AdvancedSettingsPanel.tsx` | `compact` density variant |
| `frontend/src/components/tools/OutputPanel.tsx` | Static `SETTINGS_GRID_COLS` map |
| `frontend/src/components/tools/FileConverterWorkspace.tsx` | Rebuilt on the shared layout (logic unchanged) |
| `frontend/src/components/tools/DevTextWorkspace.tsx` | Shared editors + action rail for the 15 no-control tools |
| `frontend/src/components/tools/ImageEnhancerWorkspace.tsx` | Rail + comparison stage migration |
| `frontend/src/components/tools/BackgroundEraserWorkspace.tsx` | Rail + canvas preview migration, CTA label fix |
| `frontend/src/components/tools/ColorPickerWorkspace.tsx` | Rail + picker surface refactor |
| `frontend/src/components/tools/ImageToSvgWorkspace.tsx` | Visual-language reference (engine untouched) |
| `frontend/src/pages/ToolPlaceholderPage.tsx` | Encoding fixes in workspace copy |
| `frontend/src/services/stage3.ts` | Encoding fixes only |
| `frontend/src/layouts/PublicShell.tsx` | Mobile topbar overflow fix |

---

## 11. Known limitations

- 320 px viewports are not supported by the public topbar (the utility cluster still needs ~11 px more than available); the supported baseline is 360 px.
- Workspaces are presentation-only: tools whose backend engine is not deployed still show the existing `TOOL_NOT_AVAILABLE` state, by design.
- The `color-picker` hue-thumb overhang is intentional and excluded from the overflow budget.
