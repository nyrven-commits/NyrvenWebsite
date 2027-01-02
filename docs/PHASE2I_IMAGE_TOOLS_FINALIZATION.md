# Phase 2I — Image Tools Finalization

Status: **completed (uncommitted on `main` at HEAD `7f71eac`)**. Production AI inference remains **disabled** pending owner approval; no real provider inference has been executed.

This document replaces/adjoins `docs/PHASE2D_2E_AI_TOOLS.md` and `docs/PHASE2H_IMAGE_ENHANCER.md`, which remain intact and are cross-referenced where relevant.

---

## 1. Scope

Tools covered in this finalization pass:

| Tool | Slug | Engine | Credits | AI? |
|---|---|---|---|---|
| Background Eraser | `background-eraser` | Browser-local pixel brush / restore / magic color-region erase | No | No |
| Background Remover | `background-remover` | Local Color Key (Mode A) — free, browser-local; optional cloud AI `bria/rmbg-3.0` via Worker (Mode B) | Local: none; AI: server-authoritative | Local: No; AI: Yes |
| Image Enhancer | `image-enhancer` | Cloud AI Real-ESRGAN via Worker + private GPU | Server-authoritative only | Yes |

Out of scope (untouched): image-to-svg, color-picker, favicon-generator, image compressor/resizer/cropper/rotator/flipper, all document/media/developer tools, NYRVEN identity, `nyrven.web.id`, credit business rules outside the three catalog entries, and unrelated tool pricing.

In-scope repo state: 18 modified tracked files on `main` plus untracked Phase 2D–2H files; none of it committed. No destructive git operations were performed.

---

## 2. Engines

- **Background Eraser** — browser-local canvas 2D pipeline: paint brush, restore brush, magic color-region erase (`runMagic` with tolerance), history, export as transparent PNG/WebP. Runs entirely in this tab; no upload, no credits, no server round trip.
- **Background Remover Mode A** — browser-local algorithmic colour-based cutout (`backgroundCutout`/`backgroundCutoutClient`), no upload, no credits. Best on solid/studio/soft gradient backgrounds; complex scenes may need manual cleanup (link to Background Eraser for touch-up).
- **Background Remover Mode B** — cloud AI segmentation (`bria/rmbg-3.0`) via Worker `POST /api/tools/ai/background-removal`, server-authoritative credits, idempotent request keys, receipts.
- **Image Enhancer** — cloud AI super-resolution via Worker `POST /api/tools/ai/enhance` on a private GPU endpoint; original file bytes uploaded as-is, no local resize/filter/fake progress.

No new image engines were introduced; no Phase 2C pixel engine or AI client architecture was rewritten.

---

## 3. Locations / Processing modes

`frontend/src/services/stage3.ts` `defaultProcessingModeForTool` derives `ToolProcessingMode` (`Browser | Server | External`) from `processingNote`:

| Tool | processingMode | Basis |
|---|---|---|
| Background Eraser | `Browser` | note starts "Browser-local engines..." |
| Background Remover | `Browser` | note starts "Browser-local engines..." |
| Image Enhancer | `Server` | per-tool `PROCESSING_NOTE_OVERRIDES['image-enhancer']` contains "worker" |

`PROCESSING_NOTE_OVERRIDES` lives in `frontend/src/data/tools.ts`; the Image Enhancer override reads "Cloud AI super-resolution via the managed worker service; offered only when the AI capability is enabled and configured." The category note reads "Browser-local engines; cloud AI background removal and super-resolution use managed processing only when enabled."

Worker-side controls remain gated behind `TOOLS_AI_BG_REMOVAL_ENABLED` / `TOOLS_AI_ENHANCE_ENABLED` (both `false`, unset in `wrangler.toml` and `.dev.vars.example`).

---

## 4. Capabilities (front-end disclosures)

- Background Eraser workspace banner: "Runs entirely in this tab. No upload, no credits, no server round trip — the pixels never leave your device."
- Background Remover local section: "Algorithmic colour-based removal running locally in your browser — no upload and no credits. Works best on solid, studio, or soft gradient backgrounds; complex scenes may need manual cleanup." Downscaled-input notice at 4096 px / 16 MP.
- Background Remover AI section: gated banner when capability is not `available` (`pricing_not_configured`, `provider_not_configured`, `provider_unavailable`, etc.); truthful messages per gate kind.
- Image Enhancer: gate banners for disabled/pricing/provider/model/output-too-large states; consent required before inference; 25 MB upload limit enforced client-side ("is larger than the 25 MB upload limit").

---

## 5. Formats

| Tool | `formatHint` (toolPresets) | Export options |
|---|---|---|
| Background Eraser | `MASK · PNG · WEBP` | PNG (Transparent) / WebP (Transparent) |
| Background Remover | `COLOR KEY · PNG · WEBP` | PNG (Lossless) / WebP (Smaller), WebP quality slider |
| Image Enhancer | `PNG · JPEG · WEBP · 2×/4×` | Cloud-returned output (PNG/JPEG/WebP per server response) |

---

## 6. Approved model matrix (Image Enhancer)

Cross-reference `docs/PHASE2H_IMAGE_ENHANCER.md` § Approved model matrix:

| Image type | Scale | Approved model | Native scale | Availability |
|---|---|---|---|---|
| Photo / General Image | 2× | `RealESRGAN_x2plus` | 2× | Available (when enabled) |
| Photo / General Image | 4× | `RealESRGAN_x4plus` | 4× | Available (when enabled) |
| Illustration / Anime | 4× | `RealESRGAN_x4plus_anime_6B` | 4× | Available (when enabled) |
| Illustration / Anime | 2× | — | — | **Disabled** — never submitted |

No arbitrary 1×–16× scaling; scales come from the server capability response only.

---

## 7. Credits

`DEFAULT_TOOL_CATALOG` (`frontend/src/services/stage3.ts`):

- `background-eraser`, `background-remover`, `image-enhancer` → `creditCost: 0` via `NON_CATALOG_PRICED_TOOL_IDS` set.
  - Rationale: the two local engines never charge credits; the enhancer's authoritative price comes from the Worker capability (`creditCost`), never from a catalog placeholder. An unset/zero cost on a non-browser tool must read as **"Pricing Not Configured"**, never free.
- All other tools keep `CATEGORY_DEFAULT_COST` (image: 10, document: 15, media: 25, developer: 5).
- Phase 1/2A server tools keep `10`.

UI labeling rules (implemented in `frontend/src/utils/toolBadges.ts`):

- Browser mode → credit badge "No credits"; grid chip "FREE".
- Non-browser mode with `creditCost > 0` → "N credits" / "N cr".
- Non-browser mode with `creditCost <= 0` → badge "Pricing Not Configured"; grid chip "PRICING NOT CONFIGURED".
- Never treat empty price as free; no hardcoded authoritative prices.

`AiBackgroundRemovalControls` / `AiImageEnhancerControls`: cost pill `'Not priced'` → `'Pricing Not Configured'`; `GATE_LABEL` values title-cased (`Pricing Not Configured`, `Provider Not Configured`, `Provider Unavailable`, `Unsupported Input`, `Model Unavailable`, `Output Too Large`). Verified: no tests referenced the old strings.

AdminToolsPage `FREE` label for 0-cost left unchanged (admin-only; pre-existing, noted in the report).

---

## 8. Dependencies

Frontend AI types mirror `@nyrven/tools-contract` in `frontend/src/services/ai.ts` (no workspace dependency). Limits duplicated client-side in `frontend/src/utils/backgroundCutout.ts`: 4096 px / 16 MP input, 25 MB in / 50 MB out. Worker endpoint contracts: `POST /api/tools/ai/background-removal`, `POST /api/tools/ai/enhance` with `X-Nyrven-*` headers (`creditCost`, `creditsCharged`, `walletSource`, `creditState`, `operationId`, `replayed`, `tiled`, etc.).

Firebase: `frontend/src/lib/firebase.ts` throws at import time without `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_PROJECT_ID` and calls `testConnection()`; public Firebase vars live in `frontend/.env.production` (not `.env.local`, which only has `VERCEL_OIDC_TOKEN`).

---

## 9. Consent & privacy

- Separate versioned consent keys for Background Remover AI and Image Enhancer; consent is never shared/reused between the two tools.
- Withdrawal blocks inference; `AiBackgroundRemoval`/`useAiImageEnhancer` enforce consent before sending bytes to the Worker.
- Local tools (Eraser, Remover Mode A) process pixels entirely client-side; nothing leaves the tab.
- Cloud tools send original bytes to the NYRVEN backend and its configured inference provider; backend stores operation records and output for retries and credit receipts. No fake AI output or progress; failed runs are refunded by the server per error-handling paths.
- No invented prices/retention claims; final credit pricing pending owner approval.

Cross-reference: `docs/PHASE2D_2E_AI_TOOLS.md` (consent withdrawal, Worker flags, billing/licensing prerequisites).

---

## 10. Limits

- Image Enhancer: 25 MB upload limit enforced client-side (`validateEnhanceInput`); output size checked against `capability.limits.maxOutputBytes` (`AI_INVALID_BINARY` on violation).
- Background Remover AI: 50 MB `profile.maxSizeMb` retained for Local Color Key; AI 25 MB input limit enforced via capability gate with truthful messages (documented, not changed).
- Background Eraser/Remover local: downscaled canvas preview notices at 4096 px / 16 MP; full-resolution export from source image.
- Scales: only approved matrix entries (2×/4×); no 1×–16×.

---

## 11. Exports

- Background Eraser: transparent PNG/WebP, `trimTransparent` toggle, filename suffix `-erased`.
- Background Remover: PNG/WebP cutout export, quality slider for WebP.
- Image Enhancer: downloaded from server-returned blob, filename built from original base + scale + format (`portrait-2x.png` etc.), no local re-encoding.

---

## 12. Limitations (truthful, user-facing)

- Local Color Key works best on solid/studio/soft gradient backgrounds; complex scenes may need manual cleanup (link to Background Eraser).
- Magic Eraser tolerance adjustable; raise tolerance and click again on miss.
- Image Enhancer is cloud-only; unavailable when the enhance capability is disabled or unconfigured ("Pricing Not Configured").
- AI input limits: 25 MB; output validated against server-declared `maxOutputBytes`.
- No semantic AI/inpainting in Background Eraser; it is a manual/pixel + color-region tool only.

---

## 13. Error states

- Background Remover AI: gate banners per `gate.kind`; retry banner when `failure.retryable`; `AI_CLIENT_TIMEOUT`/`AI_PROVIDER_TIMEOUT` ("Failed runs are refunded by the server; retry is safe."); `AI_NETWORK_ERROR` (retry key to avoid duplicate charge); `AI_INVALID_BINARY` on failed output format/dimension checks; `AI_PROVIDER_FAILED`/`AI_PROVIDER_OUTPUT_INVALID`; consent/auth required hints.
- Image Enhancer: same family of errors plus `output_too_large`; failed runs refunded; download only after verified output headers.
- Local tools: canvas encoding errors ("The browser could not encode the image / edited cutout"), WebP-encoding unsupported fallback ("Choose PNG instead").

---

## 14. Provider requirements (not yet satisfied — production AI disabled)

- Background Removal: Cloudflare Workers AI + Bria RMBG 3.0 billing and commercial usage terms; Worker `AI` binding and secrets; `TOOLS_AI_BG_REMOVAL_ENABLED=true`; `TOOLS_AI_BG_REMOVAL_CREDIT_COST` set (unset ⇒ `pricing_not_configured`).
- Image Enhancer: private GPU endpoint + token verification; `TOOLS_AI_ENHANCE_ENABLED=true`; unset cost/endpoint/token ⇒ capability reported unavailable/pricing not configured.
- Final credit prices shown to users require owner approval; no hardcoded prices anywhere in the frontend catalog.

Cross-reference: `docs/PHASE2D_2E_AI_TOOLS.md` § Configuration (Worker) and `docs/PHASE2H_IMAGE_ENHANCER.md` § production readiness.

---

## 15. Production readiness

- `TOOLS_AI_BG_REMOVAL_ENABLED=false`, `TOOLS_AI_ENHANCE_ENABLED=false`; costs/endpoint/token unset in Worker config ⇒ untouched deployment reports both AI capabilities as `disabled`/`pricing_not_configured`.
- Local engines (Eraser, Remover Mode A) are fully functional and free.
- Enablement pending: provider billing/commercial licensing, Worker `AI` binding/secrets, private GPU endpoint verification, pricing approval, privacy/storage review.
- No commit/push/deploy without owner approval.

---

## 16. Testing evidence

Frontend (`npm test -- --run`, Node env): **187 passed / 187** (13 files), including 21 new Phase 2I regression tests in `tests/background-tools/catalog.test.ts` covering:

- New truthful catalog descriptions for all three tools.
- Image Enhancer `processingNote` override ("worker", "managed") → catalog `processingMode: 'Server'`; eraser/remover → `'Browser'`.
- `creditCost: 0` for all three in-scope tools; `availability: 'COMING_SOON'` for non-server tools.
- `formatHint` values: `MASK · PNG · WEBP` / `COLOR KEY · PNG · WEBP` / `PNG · JPEG · WEBP · 2×/4×`.
- `buildImageFields('image-enhancer')` → `[]`; no `sharpen` default enabled anywhere.
- All three `toolBadges.ts` helpers (engine badge, credit badge, grid chip) incl. "Pricing Not Configured" never shown as free.

`npx tsc --noEmit`: clean. `npm run build`: clean (pre-existing non-blocking chunk-size warning `index-*.js`, ~874 kB).

Worker (`workers/api`): `npm test` **115 passed / 115**; `npm run typecheck` (tsc --noEmit): clean.

Browser CDP regression: script written under `C:\Users\ADVAN\AppData\Local\Temp\opencode` (not committed); run against Vite dev server on port 5174 with public Firebase env vars copied from `frontend/.env.production`, mocked AI capability responses only, across dark/light themes, Reduce Motion, reticle, focus/navigation, and widths 1920/1440/1280/1024/768/390/360 px with zero horizontal overflow. Real provider inference was never run; all automated checks use mocks/stubs.

Files changed: `frontend/src/data/tools.ts`, `frontend/src/services/stage3.ts`, `frontend/src/data/toolPresets.ts`, `frontend/src/utils/toolBadges.ts` (new), `frontend/src/pages/ToolPlaceholderPage.tsx`, `frontend/src/pages/HomePage.tsx`, `frontend/src/components/tools/ai/AiBackgroundRemovalControls.tsx`, `frontend/src/components/tools/ai/AiImageEnhancerControls.tsx`, `frontend/tests/background-tools/catalog.test.ts` (new), `docs/PHASE2I_IMAGE_TOOLS_FINALIZATION.md` (new).

Docs kept intact: `docs/PHASE2D_2E_AI_TOOLS.md`, `docs/PHASE2H_IMAGE_ENHANCER.md`.
