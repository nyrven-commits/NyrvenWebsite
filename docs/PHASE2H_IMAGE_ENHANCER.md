# Phase 2H — Image Enhancer (Cloud AI Super-Resolution)

Phase 2H replaces the previous local-looking Image Enhancer demo with the real typed cloud AI
workflow. The UI now uses the existing `frontend/src/services/ai.ts` client and the Worker
`POST /api/tools/ai/enhance` endpoint. No local CSS sharpening, Lanczos resampling, canvas
resizing, fake progress percentages, invented models, or fake output remain in the Image Enhancer.

Production AI remains **disabled by default** (`TOOLS_AI_ENHANCE_ENABLED=false`, unset credit
cost/endpoint/token in `wrangler.toml` and `.dev.vars.example`). Do not enable production
inference until the owner approves provider billing/commercial licensing, the private GPU
endpoint and token, documented storage/retention, output constraints, and final credit pricing.

## Approved model matrix

| Image type | Scale | Approved model | Native scale | Availability |
| --- | --- | --- | --- | --- |
| Photo / General Image | 2× | `RealESRGAN_x2plus` | 2× | Available |
| Photo / General Image | 4× | `RealESRGAN_x4plus` | 4× | Available |
| Anime / Anime-style Illustration | 4× | `RealESRGAN_x4plus_anime_6B` | 4× | Available |
| Anime / Anime-style Illustration | 2× | — | — | Unavailable; disabled in UI, rejected by contract/client/server |

There is no 1×–16× arbitrary scaling. Only these three model/scale/type combinations can be
selected and submitted. Selecting Anime / Anime-style Illustration automatically switches a 2×
selection to 4×; the 2× control is disabled with an explanation and never submitted.

## Backend (Phase 2D/2E additions reused by 2H)

- `packages/tools-contract/src/index.ts` exports `AI_ENHANCEMENT_MODELS`,
  `isEnhancementCombinationSupported(scale, imageType)`, and
  `resolveEnhancementModel(scale, imageType)`.
- `AiService.enhance` validates `scale`, `imageType`, and `outputFormat`, calls
  `assertOperationAvailable('enhance')`, parses input via `parseAiInput` (PNG/JPEG/WebP only,
  declared MIME must match actual bytes, max 4096 px edge and 16 MP, no downscaling), preflights
  `inputWidth * scale` / `inputHeight * scale` against shared `AI_LIMITS.maxEdge` and
  `AI_LIMITS.maxPixels`, rejects oversized output with `ENHANCEMENT_OUTPUT_TOO_LARGE` (413),
  resolves the approved model, reserves credits/idempotency, calls the private GPU provider,
  validates returned format/dimensions/bytes, stores the result, and returns the binary image
  with `X-Nyrven-*` metadata headers.
- Unsupported combinations such as illustration + 2× return `INVALID_REQUEST` (400) before any
  availability, provider, input, or credit work.
- Capability `enhance` reports `model: 'Real-ESRGAN'`, `models`, `scales: [2, 4]`,
  `imageTypes: ['photo', 'illustration']`, `outputFormats: ['png', 'webp']`, shared `limits`,
  input/output MIME lists, and reason values `available | disabled | pricing_not_configured |
  provider_not_configured`.
- `PrivateGpuEnhanceProvider` posts multipart fields (`image`, `scale`, `imageType`, `model`,
  `outputFormat`, `tiled=true`, `tileSize`, `tileOverlap`) to the private HTTPS endpoint with the
  bearer token, accepts binary image bytes or JSON with image/base64/data URI (rejecting URL
  references), and enforces `maxOutputBytes`.
- Backend defaults remain disabled: `TOOLS_AI_ENHANCE_ENABLED=false`, unset
  `TOOLS_AI_ENHANCE_CREDIT_COST` / `TOOLS_AI_ENHANCE_ENDPOINT` / `TOOLS_AI_ENHANCE_TOKEN`,
  provider timeout 60 s, tile size 512 / overlap 32.

## Frontend client (`frontend/src/services/ai.ts`)

Phase 2H extends the existing typed client without changing Background Remover helpers:

- Mirrored constants/helpers: `AI_ENHANCEMENT_MODELS`,
  `isEnhancementCombinationSupported`, `enhancementModelKey`, `resolveEnhancementModel`,
  `resolveEnhanceModelChoice`, `resolveEnhanceOutputFormats`, `resolveEnhanceOutputFormat`.
- Image inspection: `detectImageFormat`, `detectAiImage`, `inspectPngDimensions`,
  `inspectJpegDimensions`, `inspectWebpDimensions` (VP8X, VP8, VP8L), `isJpegBytes`,
  `isWebpBytes`, `inspectImageDimensions`.
- Input validation: `validateEnhanceInput` checks empty bytes, allowed MIME, byte limit, valid
  PNG/JPEG/WebP header, declared-vs-detected MIME match, and 4096 px / 16 MP input limits.
- Output preflight: `preflightEnhanceOutput` computes exact output dimensions and reports
  whether the server `maxEdge` or `maxPixels` limit is exceeded.
- Gating: `resolveEnhanceGate` returns `loading`, `available`, `disabled`,
  `pricing_not_configured`, `provider_not_configured`, `provider_unavailable`,
  `unsupported_input`, `model_unavailable`, or `output_too_large`, together with the resolved
  model, validated input, and output preflight.
- Consent: separate versioned key `nyrven.ai.image-enhancer.consent.v1` with
  `readAiEnhanceConsent` / `hasAiEnhanceConsent` / `grantAiEnhanceConsent` /
  `revokeAiEnhanceConsent`. It is never shared with the Background Remover consent key
  (`nyrven.ai.background-removal.consent.v1`).
- Idempotency: `computeEnhanceRequestSignature` fingerprints the original bytes plus
  scale/imageType/outputFormat/model (SHA-256 with FNV fallback); `planAiRequestKey` reuses the
  key while the previous outcome is `unknown` or `in_progress`, and creates a new key only for a
  changed or settled/failed operation.
- Output validation: `requestEnhance` sends
  `POST /api/tools/ai/enhance?scale=&imageType=&outputFormat=` with raw bytes, bearer token, and
  optional `Idempotency-Key`; it requires the response operation, model, input dimensions, output
  dimensions, output format, MIME, magic bytes, and WebP header dimensions to match. Oversized
  responses are rejected by the client and by the controller against
  `capability.limits.maxOutputBytes`.
- Download filename: `buildEnhanceOutputFilename` keeps the original base and appends
  `-{scale}x.{format}` (dotfiles keep their base; blank names fall back to `image`).

## Frontend UI

- `frontend/src/components/tools/ImageEnhancerWorkspace.tsx` is a thin wrapper around
  `useAiImageEnhancer` and `ToolWorkspaceLayout`.
- `frontend/src/components/tools/ai/useAiImageEnhancer.ts` is the controller. It keeps the
  original file bytes (no local downscale), creates/revokes source and result object URLs,
  fetches/refreshes capabilities, normalizes output format to the supported set, auto-switches
  Anime 2× → 4×, gates submission, reuses idempotency keys for `AI_REQUEST_IN_PROGRESS`,
  network/timeout/abort/invalid-binary/unknown outcomes, clears result previews on setting
  changes, validates returned bytes/dimensions/byte limit, downloads via `downloadBlob`, and
  refreshes the authoritative wallet after success and after charged/attempted failures.
- `frontend/src/components/tools/ai/AiImageEnhancerControls.tsx` contains:
  - “Image Enhancer” heading with the “Cloud AI Processing” badge and capability gate badge.
  - Capability/model/cost/contract/limits summary and a refresh-availability button.
  - Image type selector: Photo / General Image and Anime / Anime-style Illustration.
  - Scale selector showing each approved model, native scale, description, and server
    availability; Anime + 2× is disabled with an explanation.
  - Output format selector showing PNG/WebP only when reported by the server capability.
  - Output preflight: original dimensions, requested scale, predicted output, reported actual
    processing input/output, and server limits. Oversized predictions block Run; missing
    capability limits are reported as loaded from the server rather than invented.
  - Cloud processing disclosure and separate consent checkbox/timestamp/withdraw control, plus
    sign-in notice.
  - Truthful limitations copy: AI super-resolution estimates plausible detail, possible
    artificial texture, over-sharpened edges, altered small text/facial details, amplified
    compression artifacts, poor severe-blur results, no face reconstruction or identity
    alteration, and no “restores missing information” claim.
  - Run/cancel controls, error alert with code/request ID/retryability and per-code guidance,
    replayed-key note, and wallet sync status with retry on refresh failure.
- `frontend/src/components/tools/ai/AiImageEnhancerWorkspace.tsx` contains:
  - Accepted-formats-only upload drop zone with max-size rejection, original preview, name,
    size, dimensions, MIME, format, Replace, and Remove controls.
  - Gate banner for every non-available state, with refresh for loading/provider-unavailable.
  - Indeterminate processing state with elapsed time (no fake percentage).
  - Result stage with real verified output, original-vs-enhanced split compare, Fit / 100% /
    200% zoom inside an inner scroll container so the page never overflows horizontally, result
    metadata, export error state, and MIME/extension/filename download.
  - Operation receipt from `X-Nyrven-*` headers: operation/request IDs, model, processing input
    dimensions, output dimensions/format/size, credits/cost/wallet source, credit state, and
    replayed/tiled flags.
- `frontend/src/data/toolPresets.ts` removes the fake 1×–16× fields for `image-enhancer` and
  exposes truthful metadata (`Cloud AI Super-Resolution`, PNG/JPEG/WebP, 25 MB, single file,
  action “Enhance Image”); `frontend/src/data/tools.ts` description is updated.

## Error and failure coverage

- No image / unsupported format / invalid image / MIME mismatch / too-large input or dimensions
  (upload rejection, validation gate, or structured failure).
- Capability loading and capability request failure (`provider_unavailable`).
- Disabled, pricing not configured, provider not configured, provider unavailable, model not
  advertised (`model_unavailable`), unsupported output format (`unsupported_input`), output too
  large (`output_too_large`).
- Consent required, sign-in required, insufficient credits / credit reservation failure.
- Processing, cancel, timeout (`AI_CLIENT_TIMEOUT`, `AI_PROVIDER_TIMEOUT`), network error
  (`AI_NETWORK_ERROR`), provider failure (`AI_PROVIDER_FAILED`), in-progress replay
  (`AI_REQUEST_IN_PROGRESS`), idempotency key reuse conflict (`IDEMPOTENCY_KEY_REUSED`),
  invalid response metadata/format/dimensions (`AI_INVALID_BINARY`), provider output invalid
  (`AI_PROVIDER_OUTPUT_INVALID`), enhancement output too large (`ENHANCEMENT_OUTPUT_TOO_LARGE`).
- Export/download failure and wallet refresh failure with retry.

## Testing

- **Frontend unit tests (Node/Vitest)**:
  - `frontend/tests/background-tools/enhance.test.ts` covers the approved model matrix,
    capability model/format matching, PNG/JPEG/WebP (VP8X/VP8/VP8L) header parsing, input
    validation, output preflight, every gate state, typed enhance API client success/error
    mapping and response validation, separate enhance consent storage, request signatures and
    idempotency planning, filenames, and Image Enhancer preset regressions.
  - `frontend/tests/background-tools/ai.test.ts` covers existing Background Remover AI client,
    consent, idempotency, wallet sync, and cutout helpers (updated fixtures keep regression
    coverage).
- **Worker tests with mocked provider (no real inference)**:
  - `workers/api/test/ai-enhance.api.test.ts` covers the model matrix, capability reasons,
    mocked private GPU provider requests, photo 2×/4× and illustration 4× outputs, illustration
    2× rejection, WebP output, edge/16 MP output-too-large preflight, invalid provider
    dimensions/format with refunds, idempotent replay and key-reuse conflict, provider failure
    refund, sign-in, oversized input, and MIME mismatch.
  - `workers/api/test/ai.api.test.ts` continues to cover background removal with mocked Workers
    AI.
- **Browser verification (mocked responses only, not real inference)**: run against a local Vite
  dev server with mocked capability/API responses for gating, model selection, illustration 2×
  disable/auto-switch, mocked output and download, and responsive no-horizontal-overflow checks
  at 1920, 1440, 1280, 1024, 768, 390, and 360 px, alongside existing Background
  Remover/Background Eraser/Color Key regressions.
- **Real provider inference**: not tested and not claimed. Production AI remains disabled until
  the readiness gate above is met.
