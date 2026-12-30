# NYRVEN Useful Tools — Phase 2A (HEIC) + UI Polish Notes

- Date: 2026-12-30
- Status: implemented and tested locally (Node/Vitest, real HEIC fixtures, Worker↔processor E2E and browser UI checks); **not deployed**
- Scope: two HEIC conversions (`heic-to-jpg`, `heic-to-png`) on the Phase 1 platform, independent favicon repair, shared dropdown UI polish
- Explicitly out of scope and untouched: Image Enhancer, Background Remover, Background Eraser, Image to SVG, and all Phase 2B+ tools. Those tools still fail honestly with `TOOL_NOT_AVAILABLE` (or remain their existing browser placeholders).

## 1. HEIC tools

| Tool ID | Input | Output | Server engine | Cost / XP |
| --- | --- | --- | --- | --- |
| `heic-to-jpg` | HEIC/HEIF (HEVC) | JPEG (`image/jpeg`, `.jpg`) | `heic-decode` + Sharp | 10 credits / 5 XP |
| `heic-to-png` | HEIC/HEIF (HEVC) | PNG (`image/png`, `.png`) | `heic-decode` + Sharp | 10 credits / 5 XP |

Both tools use the existing Worker upload → job → processor claim → signed download flow, credit reservation/refund, idempotency, auth/ownership, limits and error envelope. No upload/job/credits/storage route was duplicated. Both are registered in `packages/tools-contract`, so the Worker catalog serves **8 AVAILABLE tools** (six Phase 1 + two Phase 2A) when no Firestore override changes them.

### 1.1 Engine evaluation and choice

| Option | Evaluation | Decision |
| --- | --- | --- |
| Sharp / libvips built-in HEIF | Prebuilt `sharp` binaries do not reliably ship an HEVC decoder; relying on them needs a custom Linux libvips/libheif build or system packages, and behavior varies by host. | Not used for HEIC decode. Sharp is still used for all post-decode transforms, encoding and output verification. |
| `pillow-heif` 1.9.0 + libheif | Mature Python binding (and what generated the local fixtures), but adds a second Python runtime/sidecar, process isolation and image build complexity to the Node processor. | Not used in production; local fixture generation only. |
| `heic-convert` | Thin JS wrapper over the same libheif-js WASM family; adds a layer without removing WASM time/memory isolation requirements. | Not chosen. |
| **`heic-decode` 2.1.0 + `libheif-js` 1.23.7** | Pure npm JS/WASM, no system libraries, real HEVC decode through libheif; async API is still CPU-heavy, so it is isolated in a worker thread. | **Chosen as the single primary decoder.** |

**Dependency/license facts (verified from installed `package.json` files):**

- `heic-decode@2.1.0` — ISC license, pinned exactly in `services/tools-processor/package.json`.
- `libheif-js@1.23.7` — LGPL-3.0, pulled transitively and pinned in `services/tools-processor/package-lock.json`.
- `sharp@^0.34.5` — existing Phase 1 dependency, used for resize/rotate/orientation/color/metadata/JPEG/PNG encoding and output verification.

**Install / runtime requirements:** `npm ci` in `services/tools-processor` installs both packages; there is no extra `apt` package, Python runtime, native build tool or system HEVC library. Runtime is Node 22 (`node:22-bookworm-slim` in the Dockerfile) with `worker_threads` and WASM support. The Dockerfile copies `heic-decode.worker.cjs` into both build and runtime stages.

**Maintenance notes:** both packages are pinned and MIT/ISC/LGPL obligations should be reviewed before distribution — in particular, keep the LGPL-3.0 notice/source availability for `libheif-js` in the deployed image and re-audit if bumping libheif. Upstream projects can lag new HEIC container variants; the contract test suite should be re-run on every dependency bump. Actual handling of any HEIC variant outside the validated HEIF structure is rejected honestly rather than guessed.

### 1.2 Conversion behavior

- **Content validation first:** extension and declared MIME are never trusted. `fileSignature.ts` reads container brands; `heicContainer.ts` parses `ftyp`, `meta` (`hdlr=pict`, `pitm`, `iinf`, `iloc`, `iprp`/`ipco`), checks item extents are within the file, requires the primary item to be HEVC (`hvcC`) or a `grid` derivation, and rejects AVIF (`avif`/`avis`), generic non-HEIC HEIF, truncated/corrupt files and over-limit `ispe` dimensions before the WASM decoder runs. The Exif item is parsed for orientation (both TIFF byte orders).
- **Decode:** `decodeHeicToRgba()` runs `heic-decode` in a short-lived `worker_threads` worker (`heic-decode.worker.cjs`), transfers a standalone `ArrayBuffer` of RGBA pixels back, and validates decoded dimensions/byte length and whether any alpha pixel is non-opaque.
- **Orientation:** `heic-decode` returns unrotated pixels. When `autoOrient` is true (default), the EXIF orientation 1–8 is applied explicitly in Sharp (all eight cases); when false, pixels stay unrotated.
- **Settings:** both tools reuse the existing 16-key `ImageSettings` validation and Sharp pipeline: optional width/height with `max|crop|scale|pad`, rotate 0/90/180/270, flip horizontal/vertical, color space (`srgb|grayscale|sepia|bw`), sharpen, density, quality/compression, progressive, filename suffix, auto-orient and strip-metadata.
- **Output differences:**
  - `heic-to-jpg`: alpha is flattened onto `settings.background` (default from the shared settings), then encoded as JPEG with the chosen quality/progressive settings. Output MIME `image/jpeg`, extension `.jpg`.
  - `heic-to-png`: transparency is preserved when the HEIC actually has non-opaque alpha; opaque HEIC inputs have alpha removed, then PNG encoding honours progressive/compression. Output MIME `image/png`, extension `.png`.
  - Filenames keep the original upload base name with the new extension (for example `iphone-photo.heic` → `iphone-photo.jpg`); declared content type and downloaded bytes were checked in E2E tests.
- **Metadata:** HEIC output never carries untrusted source EXIF/GPS/XMP; retained metadata is limited to normalized orientation `1` and the selected density (unless `stripMetadata` applies), matching the Phase 1 safety posture.

### 1.3 Security and resource controls

- **Input size:** 50 MB per file (`maxBytesPerFile`), re-checked inside the HEIC handler even though the Worker already enforces limits during upload/job creation.
- **Decoded pixel / decompression-bomb limits:** shared 50,000,000 input pixels and 10,000 px max dimension. Declared `ispe` dimensions are checked in container validation before decode; decoded dimensions are re-checked in the worker and parent process. `iloc` item/extent counts (4,096 caps), arithmetic overflow and out-of-file extents are rejected.
- **Isolated decode:** worker thread with V8 `resourceLimits` (384 MB old generation, 64 MB young generation, 8 MB stack), 20 s decode timeout, runner abort signal on job timeout (45 s job limit), and forced `worker.terminate()` on completion, timeout or abort.
- **Error mapping:** oversized decoded output/container → `PAYLOAD_TOO_LARGE`; non-HEIC/renamed/AVIF → `INVALID_FILE_TYPE`; corrupt/truncated/decoder-failure → `INVALID_INPUT`; timeout → `TOOL_TIMEOUT`; decoder missing/worker start failure or OOM → safe internal/limit errors. These are non-retryable input failures where appropriate, so the Worker refunds credits and writes `refunded` activity without requeueing.
- **Process isolation:** decode receives only a generated temp file path from the processor — no user-controlled path, filename or command ever reaches a shell; the runner already runs one temp directory per job with `try/finally` cleanup.
- **Known limitation:** the WASM decoder runs inside the Node process's worker; container-level CPU/memory limits and network isolation still depend on the production host configuration (see section 4).

## 2. HEIC fixtures and verification

Real fixtures live in `services/tools-processor/test/fixtures/heic/` with provenance in its `README.md`. Small fixtures were generated with `pillow-heif 1.9.0` (libheif 1.23.7 + x265 4.3) from deterministic gradients; `libheif-example.heic` is the public upstream libheif sample photo. None of the positive fixtures is a renamed JPEG/PNG.

| Fixture | Purpose | Result exercised in tests |
| --- | --- | --- |
| `standard.heic` | 96×64 RGB HEIC | Real JPG + PNG output, magic bytes, metadata, decoded gradient pixels, Worker job/download flow |
| `large-320x200.heic` | 320×200 landscape | Decode + dimensions through processor tests |
| `portrait-64x96.heic` | 64×96 portrait, declared `image/heif` | PNG output stays 64×96 in Worker E2E |
| `alpha.heic` | RGBA with left 12 columns at alpha 128 | PNG alpha ≈128 at x=0/y=32 and 255 at x=40; JPG flattened onto `#00FF00`, output has no alpha and green-dominant blended pixels |
| `exif-orientation-6.heic` | HEIF Exif item orientation 6 | `autoOrient` true yields 64×96 and rotated corner pixels; `autoOrient` false stays 96×64; E2E JPG 64×96 with green top-left |
| `libheif-example.heic` | Real upstream 1280×854 photo (718 KB) | Processor conversion and E2E `heic-to-png` resized to 640×427 (verified PNG >100 KB) |
| `truncated.heic` | First third of standard fixture | Direct and E2E failure `INVALID_INPUT`, non-retryable, refunded |
| `corrupt.heic` | Corrupted `meta` region | Direct and E2E failure `INVALID_INPUT`, non-retryable, refunded |
| `oversized-8000x8000.heic` | Patched `ispe` declaring 64 MP | Rejected before decode with `PAYLOAD_TOO_LARGE`; E2E refund |
| `fake-jpeg.heic` | JPEG bytes with `.heic` name | `INVALID_FILE_TYPE`; E2E refund |
| `fake-png.heic` | PNG bytes with `.heic` name | `INVALID_FILE_TYPE` |
| `fake-avif.heic` | AVIF bytes with `.heic` name | `INVALID_FILE_TYPE`; E2E refund |

Regenerate small fixtures with `python services/tools-processor/scripts/generate-heic-fixtures.py` (requires `pillow-heif`). Other test results:

- **Processor `test/heic.test.ts`: 15 tests passed** — brand/signature detection; container validation, pixel budget and EXIF orientation (both TIFF byte orders); rejection codes for all bad fixtures; JPG/PNG real output with magic bytes, Sharp-recognized MIME/format, metadata and decoded gradient pixels; alpha preservation/flattening; portrait/large dimensions; orientation 6 with `autoOrient` on/off; resize/rotate/quality/density; aborted signal and per-tool output pixel limit; runner job flow with upload, temp-dir cleanup and non-retryable failures.
- **Worker + processor E2E (`workers/api/test/tools.e2e.test.ts`): 5 HEIC tests (of 7 E2E tests) passed** — four real conversions (`heic-to-jpg` and `heic-to-png` standard, portrait via `image/heif`, EXIF orientation 6 JPG) verify output filename/MIME/extension/dimensions, downloaded bytes, Sharp pixel checks, 10-credit deduction, 5 XP, `completed` activity, spent ledger, queue cleanup and active-job cleanup; alpha/libheif-sample test; five bad fixtures fail once without retry, refund fully and leave no queue item; declaring `image/jpeg` for a HEIC upload is rejected at upload-session creation with HTTP 415 `INVALID_FILE_TYPE`.
- **Catalog/API tests:** `tools.api.test.ts` expects all eight `SERVER_TOOL_IDS` (not only six) and asserts `heic-to-jpg` has `creditCost: 10`, `xpReward: 5` and HEIC MIME types.
- **Full regression results (2026-12-30):** processor **62/62 tests passed** (was 47), Worker **87/87 tests passed** (was 83), contract build, Worker typecheck + `npm run check` (dry-run), processor typecheck/build, and frontend typecheck/build passed.

## 3. Frontend changes in this phase

### 3.1 HEIC wiring

- `frontend/src/services/tools.ts`: added `PHASE2A_TOOL_IDS`, `Phase2AToolId`, `ServerToolId`, `SERVER_TOOL_IDS`, `isServerToolId`, `heic` source format/MIME/fallback/extension handling and HEIC workspace profiles. Frontend still keeps its own contract copy (does not import the Worker package).
- `FileConverterWorkspace.tsx`, `ToolPlaceholderPage.tsx`, `stage3.ts`: server-tool checks use `isServerToolId`/`ServerToolId`. `/tools/heic-to-jpg` and `/tools/heic-to-png` render the existing `FileConverterWorkspace` with five `ToolSelect` controls, server progress/error flow and signed download UX unchanged. Guests see the existing sign-in requirement.

### 3.2 Favicon repair

- **Root cause:** `frontend/public/favicon.ico` and its legacy copy `frontend/public/assets/aistudio/favicon.ico` were 1,081,406-byte, single-entry ICOs claiming 256×256 while containing a 512×512 PNG; `frontend/index.html` referenced only `/assets/aistudio/favicon.ico?v=512`. The built site therefore served an invalid/oversized ICO with no PNG or Apple touch fallback.
- **Fix:** `frontend/scripts/generate-favicons.py` derives the leading "N" monogram from the existing official `frontend/public/assets/nyrven-logo.png` wordmark (crop 978×821, contrast-lifted, centered on the `#0D0F12` rounded tile) and generates:
  - `frontend/public/favicon.ico` — valid multi-resolution ICO with **7 entries** (16, 24, 32, 48, 64, 128, 256), 32-bit PNG-encoded entries, valid directory bounds; each entry loads in Pillow.
  - `frontend/public/favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`, `favicon-256x256.png` — transparent-corner rounded tile.
  - `frontend/public/apple-touch-icon.png` — 180×180 fully opaque square tile.
  - Legacy `frontend/public/assets/aistudio/favicon.ico` is overwritten with the same valid ICO.
- `frontend/index.html` now declares `/favicon.ico?v=2` (`rel="icon" sizes="any"` and `shortcut icon`), the 32/16/48 PNG icons and the 180×180 Apple touch icon. Root `index.html` and root `public/` copies were synced for the local preview wrapper.
- **Verified:** `frontend/dist` contains all six icon files with the new link tags. `vite preview` served every URL with HTTP 200 and the expected MIME (`favicon.ico` → `image/x-icon`, 44,937 bytes, magic `00 00 01 00`; PNGs → `image/png`, magic `89 50 4e 47`; Apple touch icon 13,950 bytes). Browser page exposed six icon links, all fetch checks passed, zero console errors.
- **Not yet live:** a probe of `https://nyrven.web.id/favicon.ico` on 2026-12-30 still returns the old 1,081,406-byte ICO because the updated frontend has not been deployed.

### 3.3 Shared dropdown UI

- **Audit:** workspace/Advanced Settings selects use `ToolSelect`; the design-system showcase uses `ui/Select`; admin, wallet and legal pages use native `<select>` controls with explicit utility classes. All were covered either by the new shared component or (native controls) by theme-aware base CSS.
- **New `frontend/src/components/ui/NyrvenSelect.tsx`:** single reusable portal-mounted dropdown (`document.body`, `position: fixed`, z-index 120) with viewport clamping, flip-to-top placement and scroll/resize/ResizeObserver tracking so menus are not clipped by overflow containers or stacking contexts. WAI-ARIA combobox/listbox model with `aria-haspopup`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-invalid`; keyboard supports ArrowUp/Down (wrap), Home/End, Enter/Space, Escape (close + refocus), Tab, 500 ms type-ahead; mouse hover/click, outside pointerdown close, disabled options, optional descriptions and separators. Trigger states cover hover, focus-visible, open, invalid and disabled in dark and light themes; menu has border, radius, layered shadow, cyan selected/highlight states, check icon, custom scrollbar and reduced-motion-aware entrance animation.
- **Wiring:** `ToolControls.tsx` `ToolSelect` and `ui/Select` now wrap `NyrvenSelect`; `ui/index.ts` exports it. `NyrvenSelect` options are `{ value, label, description?, disabled?, separatorBefore? }`, structurally compatible with existing `SettingOptionChoice`.
- **Native fallback:** `frontend/src/styles/globals.css` adds `color-scheme` (dark/light), `option`/`optgroup` colors, pointer/accent-color, disabled opacity and cyan `:focus-visible` outline for remaining native selects (wallet/admin/legal) without overriding their utility classes.
- **Browser validation (Chromium via in-app browser against `vite preview` at `http://localhost:4173`):**
  - `/dev/design-system`: ArrowDown opens on the selected option with `aria-activedescendant`; ArrowDown moves; Enter selects "Light Editorial" and keeps focus on the trigger; Space opens; End/Home jump; Escape closes/refocuses; three ArrowDowns wrap to the first enabled option; Tab closes and advances focus; trigger click toggles; outside pointerdown closes; mouse click selects and focuses the trigger; menu is a `document.body` child, `position: fixed`, z-index 120.
  - `/tools/heic-to-jpg`: `opt-fit` menu renders directly below its trigger, 147 px high, `elementFromPoint` confirms the menu is on top and not clipped; ArrowDown+Enter selects "Crop (Fill & Center)" and the header shows "1 custom"; `opt-rotate` near the viewport bottom flips to `placement: "top"` and stays inside the viewport (menu bottom 897 ≤ 940). Light theme trigger/menu styling verified (light trigger background `rgb(248, 249, 251)`), then theme reverted.
  - `/wallet` (guest): six native selects render with themed dark surfaces/readable text and the base CSS rules.
  - Zero console errors on these pages.
  - **Not browser-tested on this machine:** narrow/mobile viewport resizing (no viewport-resize tool was exposed; clamping logic was inspected), authenticated admin pages, and the light theme specifically on the design-system page (light theme was browser-tested on the tool workspace).
- Screenshots captured in `docs/screenshots/phase2a/`: `select-design-system-dark.jpg`, `select-workspace-dark.jpg`, `select-workspace-light.jpg`, `native-selects-wallet-dark.jpg`.

## 4. Deployment status, manual configuration and local commands

### 4.1 Confirmed status (2026-12-30)

- **Frontend:** canonical `https://nyrven.web.id` is live on **Vercel** (`200`, `Server: Vercel`); `https://nyrven.vercel.app` also returned `200` directly with the same ETag/Content-Length (no redirect), so it is eligible for the CORS allowlist if kept. Cloudflare Pages is legacy/preview only. The live frontend is still the pre-Phase-2A build (old favicon, six-tool build).
- **Worker:** `https://nyrven-api.nyrplay-app.workers.dev/api/health` returns `{"ok":true,"service":"nyrven-api","env":"production"}`. The deployed Worker is still the pre-tools build (`/api/tools` 404), and production CORS still reflects the legacy Pages origin.
- **R2/processor:** R2 was not enabled at the last check (Cloudflare code 10042); private bucket `nyrven-tools-temp` and a processor host do not exist yet. Phase 2A was **not deployed**.
- **No deployment commands were run in this phase.**

### 4.2 Manual steps still required before HEIC tools work in production

1. **Cloudflare R2:** enable R2 if needed, create private `nyrven-tools-temp`, scoped S3 token, lifecycle expiry (~2 days under `tool-jobs/`), and CORS for `https://nyrven.web.id` (optionally `https://nyrven.vercel.app` while it serves directly) with methods `GET, HEAD, PUT`, header `Content-Type`, expose `Content-Type, Content-Length, Content-Disposition, ETag`, max-age 3600. No Pages origin, no localhost.
2. **Worker config:** update `ALLOWED_ORIGINS` in `workers/api/wrangler.toml` (currently still `"https://nyrven-web.pages.dev,https://nyrven.vercel.app"`) to `"https://nyrven.web.id"` (optionally include `"https://nyrven.vercel.app"`), set Worker secrets `TOOLS_R2_ACCESS_KEY_ID`, `TOOLS_R2_SECRET_ACCESS_KEY`, `TOOLS_PROCESSOR_SERVICE_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and R2 vars (`TOOLS_R2_ENDPOINT`, `TOOLS_R2_BUCKET=nyrven-tools-temp`, `TOOLS_R2_REGION=auto`). Then deploy the updated Worker and verify `/api/tools` returns 8 tools and CORS preflight allows `Idempotency-Key`.
3. **Processor host:** build `services/tools-processor/Dockerfile` from the repository root and run it with `WORKER_BASE_URL=https://nyrven-api.nyrplay-app.workers.dev` and the same `TOOLS_PROCESSOR_SERVICE_TOKEN`. The Dockerfile needs no extra HEIC system packages; confirm on the real Linux host that `heic-decode` loads and a real HEIC job completes (local Node tests pass, but Docker build/run could not be executed here because Docker is unavailable).
4. **Firestore catalog — update manually, not assumed changed:** the Worker fallback catalog already serves all 8 tools as AVAILABLE, but if `app_config/tools_catalog` contains entries for `heic-to-jpg` / `heic-to-png` without an available status, they resolve as `COMING_SOON`. Update those entries to `availability: "AVAILABLE"`, `processingMode: "Server"`, `creditCost: 10`, `xpReward: 5` (keep the six Phase 1 entries consistent). Do not assume this document was changed by this phase.
5. **Redeploy the frontend** (Vercel) after the Worker/processor are ready so the new favicon and HEIC workspaces go live; then re-check `/favicon.ico` (expected `image/x-icon`, 44,937 bytes, valid ICO) and run one real HEIC conversion per tool from `https://nyrven.web.id`.

### 4.3 Local development (from repository root)

```powershell
# 1. Shared contract
cd packages\tools-contract; npm install; npm run build

# 2. Worker (fill workers\api\.dev.vars first; local storage + memory/firestore store as needed)
cd workers\api; npm install; npm run dev            # http://127.0.0.1:8787

# 3. Processor (needs matching WORKER_BASE_URL + TOOLS_PROCESSOR_SERVICE_TOKEN)
cd services\tools-processor; npm install
$env:WORKER_BASE_URL = "http://127.0.0.1:8787"
$env:TOOLS_PROCESSOR_SERVICE_TOKEN = "<same token as Worker>"
npm run dev                                           # /healthz on http://127.0.0.1:8080

# 4. Frontend (frontend\.env.local: VITE_API_BASE_URL=http://127.0.0.1:8787 + public VITE_FIREBASE_* / VITE_IMAGEKIT_* values)
cd frontend; npm install; npm run dev                 # http://localhost:5173

# Optional container path (requires Docker; build context = repo root)
docker build -f services/tools-processor/Dockerfile -t nyrven-tools-processor .
docker run --rm -p 8080:8080 --env-file services/tools-processor/.env nyrven-tools-processor
```

### 4.4 Full verification commands

```powershell
cd packages\tools-contract && npm run build
cd workers\api && npm run typecheck && npm test && npm run check
cd services\tools-processor && npm run typecheck && npm run build && npm test
cd frontend && npm run typecheck && npm run build
```

### 4.5 Docker status

Docker CLI/Desktop is not installed on the build machine, so no real `docker build`/`docker run` or Linux container HEIC runtime test was executed. Compatibility evidence is limited to: the Dockerfile copies the worker script and installs the pure-JS/WASM dependencies via `npm ci`; all local Node 26 tests (including isolated worker-thread decoding and 87 Worker tests) pass; Node 22 is the Docker base image. Treat the first Linux container build/run as a required pre-production check.
