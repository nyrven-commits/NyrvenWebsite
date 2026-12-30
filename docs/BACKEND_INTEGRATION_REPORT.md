# NYRVEN Useful Tools — Backend Integration Report

- Date: 2026-12-29 (deployment-status and Phase 2A updates 2026-12-30)
- Status: Pre-implementation findings and architecture proposal; Phase 1 and Phase 2A are now implemented locally (see `docs/PHASE1_TOOLS.md`, `docs/PHASE2A_HEIC.md`)
- Scope: Processing backend and integration for the 120 Useful Tools on the existing frontend
- Repository changes: Phase 1 platform + six image converters, Phase 2A HEIC tools + favicon/dropdown polish; no production deployment performed
- **Deployment status note (2026-12-30):** production frontend hosting is **Vercel**, **live** at canonical `https://nyrven.web.id` (`Server: Vercel`, HTTP 200); `https://nyrven.vercel.app` also returns 200 directly (no redirect) and is eligible for the CORS allowlist if kept. The live frontend build predates the Phase 1/2A tools work. Cloudflare Pages (`https://nyrven-web.pages.dev`) is legacy/preview only and is not the production frontend. The deployed Worker is still the pre-tools build; R2, processor host, tools Worker deploy and updated frontend remain pending manual configuration. See `docs/PHASE1_TOOLS.md` section 7 and `docs/PHASE2A_HEIC.md` section 4.

## 1. Executive summary

1. The product is a React 19 + Vite 6 SPA (`frontend/`) deployed as a static site on **Vercel**, live at canonical `https://nyrven.web.id` (`https://nyrven.vercel.app` also serves directly). Its production API is a TypeScript Cloudflare Worker (`workers/api/`, deployed as `nyrven-api`; currently a pre-tools version). Cloudflare Pages (`https://nyrven-web.pages.dev`) is legacy/preview only. The root Express server (`server.js`) is a local preview wrapper only and must not become the production tools backend.
2. Of 120 catalog tools, **58 currently produce a real output entirely in the browser** (30 Developer & Text tools, 27 image tools through `FileConverterWorkspace`, and Color Picker). **62 do not**:
   - 59 engine/profile tools write a fake `spec.json` or `ffmpeg.txt` blob with status `queued` (`FileConverterWorkspace.tsx`): 9 image engine tools, all 23 document tools, and all 27 media tools.
   - 3 image workspaces are UI-only placeholders whose buttons show a toast: `ImageEnhancerWorkspace` (classified as an engine tool), `BackgroundEraserWorkspace`, and `ImageToSvgWorkspace` (both classified as browser tools).
3. Cloudflare Workers cannot run FFmpeg, LibreOffice, Ghostscript, native image libraries, or Python/ML models. The Worker must remain the **public control plane** (auth, registry, validation, credits, job ownership, signed URLs), while a containerized **internal processing service** performs heavy work. This matches the project brief: Workers host all application-owned API endpoints, and Workers may access external processing services for tools that need server-side processing.
4. Large files, especially video, must go **browser → object storage directly** with short-lived presigned URLs. The Worker must not proxy file content. A private Cloudflare R2 bucket with CORS and a short lifecycle expiry is the recommended store; ImageKit (currently used for avatars and report bugs) is not suitable for transient arbitrary-file jobs.
5. The existing Worker is missing the tools domain entirely. It currently exposes only `/api/health`, `/api/auth/*`, and `/api/media/*`. There are no tests in any package, no server-side guest wallet, and no server-side tool credit deduction.
6. Recommended next step: **Phase 1 — Shared tool platform + first real image conversion slice** (six AVIF/TIFF conversions via `sharp`), wired into the existing workspace without redesigning UI. Phases 2–5 complete the remaining image, document, media, and hardening work. Phase 1 should not start until its scope, especially guest access and credit charging, is confirmed.

## 2. Repository inventory

### 2.1 Current stack and tooling

| Area | Finding |
| --- | --- |
| Frontend | React `^19.0.0`, Vite `^6.0.7`, TypeScript `^5.7.2`, Tailwind CSS `^3.4.17`, `react-router-dom` `^7.18.8`, Firebase JS SDK `^13.5.1`. Package manager: npm (`frontend/package-lock.json`). |
| Frontend scripts | `dev`, `build` (`tsc --noEmit && vite build`), `typecheck`, `preview`. No lint or test script. |
| Production API | Cloudflare Worker in `workers/api/`, TypeScript, Wrangler `^3.109.2`, no runtime dependencies in `package.json`. Scripts: `dev`, `typecheck`, `check` (`tsc --noEmit && wrangler deploy --dry-run`). |
| Preview server | Root `server.js`, Express `^5.3.0`, port 3000. Its header explicitly marks it as a local/AI Studio preview wrapper. It serves `frontend/dist`, `/library`, `/refs`, and preview APIs for auth OTP, payments, webhooks, admin, and media. |
| Data / auth | Firebase Authentication and Cloud Firestore. Frontend Firebase config is loaded from public `VITE_FIREBASE_*` environment variables (validated at startup; `VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_PROJECT_ID` required), alongside public `VITE_IMAGEKIT_*` and `VITE_API_BASE_URL`. The repository-root `firebase-applet-config.json` is used only by the local preview `server.js`, not imported by the Vercel frontend build. |
| Media storage | ImageKit signing exists in the Worker for `/nyrven/avatar` and private `/nyrven/reportbug`. No general-purpose job/object storage exists yet. |
| Deployment | Worker: `https://nyrven-api.nyrplay-app.workers.dev` (deployed pre-tools build; `/api/health` live). Frontend: **Vercel, live** at canonical `https://nyrven.web.id` (purchased at Exabytes); `https://nyrven.vercel.app` also serves directly (HTTP 200, identical ETag/Content-Length, no redirect). The live frontend still predates the tools work. Legacy Cloudflare Pages `https://nyrven-web.pages.dev` is preview/outdated and not authoritative production. |
| Tests | No test files, test runner, or CI test workflow found in the repository. |
| Local machine at inspection | Node `v26.13.0`, npm `12.2.1`, Python `3.12.10`, FFmpeg/ffprobe `9.0.2`. Python had Pillow only among the likely doc/image/ML libraries; Ghostscript, LibreOffice, Poppler, ImageMagick, `pypdf`, `pdfplumber`, `python-docx`, `python-pptx`, `openpyxl`, OpenCV, NumPy, PyTorch, and ONNX Runtime were not installed on this machine. |

### 2.2 Frontend routing and workspace dispatch

- `frontend/src/data/tools.ts` defines all 120 tools: Image 40, Document & PDF 23, Video & Audio 27, Developer & Text 30. Slugs are generated by `toSlug(name)`.
- `/tools/:toolSlug` is handled by `frontend/src/pages/ToolPlaceholderPage.tsx`.
- The page loads the catalog from Firestore `app_config/tools_catalog`, merges it with `DEFAULT_TOOL_CATALOG`, then derives a workspace profile from `getToolWorkspaceProfile(slug, name, category)` in `frontend/src/data/toolPresets.ts`.
- Workspace selection today:
  - `family === 'dev-text'` → `DevTextWorkspace` (all 30 developer tools, real client-side processing through `runDevTool`).
  - `specialKind === 'color-picker'` → `ColorPickerWorkspace` (real client-side).
  - `specialKind === 'bg-eraser'` → `BackgroundEraserWorkspace` (UI placeholder).
  - `specialKind === 'enhancer'` → `ImageEnhancerWorkspace` (UI placeholder).
  - `specialKind === 'image-to-svg'` → `ImageToSvgWorkspace` (UI placeholder).
  - Everything else → `FileConverterWorkspace` (images, all documents, all media).
- Workspace profiles expose `mode` (`browser`, `hybrid`, or `engine`), `family`, `sourceFormat`, `targetFormat`, `accept`, `maxSizeMb`, `multiple`, and field schemas. File limits are UI hints only and are not security controls.
- `FileConverterWorkspace` has one processing path for images in `browser` mode (`processImageInBrowser`). For every other tool—including document profiles marked `hybrid`—it creates a text blob containing the client-generated command/spec preview, marks the row `queued`, labels it “Spec Ready”, and offers it as a download. `doneCount` counts `queued` rows as done. This is the fake-success path that must be removed.
- `buildEngineCommandPreview` in `frontend/src/utils/toolProcessors.ts` is display-only. Its output must never be parsed or executed by a backend.

### 2.3 Existing API client and Worker API contracts

- `frontend/src/services/apiClient.ts` uses `VITE_API_BASE_URL`, attaches an optional bearer token, expects JSON, and throws `ApiClientError` with `status`, `code`, `requestId`. It has no binary/upload/download or polling support yet.
- Existing Worker routes:

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | None | Service health, environment name, timestamp. |
| `POST /api/auth/otp/send` | Firebase ID token (Bearer) | Creates email verification OTP challenge and dispatches via Apps Script webhook. |
| `POST /api/auth/otp/verify` | Firebase ID token (Bearer) | Verifies OTP; marks Firebase email verified when service account is configured. |
| `GET /api/auth/otp/status` | Firebase ID token (Bearer) | Cooldown/active challenge status. |
| `POST /api/auth/recovery/send` | None (email body) | Creates password recovery OTP challenge and dispatches via webhook. |
| `GET /api/media/imagekit-auth?purpose=avatar\|reportbug` | Firebase ID token (Bearer) | Returns ImageKit upload signature or a local fallback marker. |
| `POST /api/media/sign-private` | Firebase ID token + admin check | Signs private `/nyrven/reportbug/...` ImageKit URLs. |

- Common conventions in `workers/api/src/index.ts`, `middleware/cors.ts`, `utils/response.ts`:
  - Exact-origin allowlist from `ALLOWED_ORIGINS` (comma-separated).
  - JSON success responses include `ok: true` where applicable; error envelope is `{ ok: false, error: { code, message }, requestId }`.
  - `X-Request-Id` accepted from a safe header or generated; security headers (`nosniff`, referrer policy, CSP, frame denial) applied.
  - CORS currently allows headers `Content-Type, Authorization, X-Request-Id` and exposes `X-Request-Id`. Tools API will additionally need `Idempotency-Key` (or another agreed idempotency header).
- Auth verification already exists in `workers/api/src/utils/authCrypto.ts`:
  - `verifyFirebaseIdToken()` verifies RS256 Firebase ID tokens against Google’s JWKS using Web Crypto, including audience, issuer, expiry, and subject checks.
  - Google OAuth service-account JWT flow and Firestore REST read/write helpers exist for auth challenges.
  - The Worker cannot use the Node `firebase-admin` SDK directly; the existing Web Crypto/JWKS verifier is the Workers equivalent. Any Node/TypeScript service that directly verifies user tokens should use `firebase-admin`.

### 2.4 Frontend requests and deployment drift found

- Several existing frontend calls still use relative `/api/...` URLs rather than `VITE_API_BASE_URL`: 4 OTP/recovery calls in `frontend/src/app/AuthProvider.tsx`; 3 payment calls in `frontend/src/services/payments.ts`; 4 admin/webhook/pricing calls in `frontend/src/services/admin.ts`; and system status in `frontend/src/services/stage4.ts`. On Vercel these hit the Vercel frontend origin unless a targeted proxy/rewrite exists. Audit result: the 4 auth routes exist in the Worker, while all 8 payment/admin routes are **not implemented in the Worker** (live probe returned 404; they exist only in the local preview `server.js`). A blanket `/api/*` rewrite must not be added; see `docs/PHASE1_TOOLS.md` section 7.2. These calls are outside tools scope and must not be copied by the new tools client.
- Local `workers/api/wrangler.toml` currently still contains the legacy `ALLOWED_ORIGINS = "https://nyrven-web.pages.dev,https://nyrven.vercel.app"` and must not be deployed as-is. A live check of the deployed Worker on 2026-12-29 returned `Access-Control-Allow-Origin: https://nyrven-web.pages.dev`, so the deployed Worker and local config have drifted; the deployed Worker is also a pre-tools version lacking `Idempotency-Key`. The canonical frontend `https://nyrven.web.id` is now live on Vercel (confirmed 2026-12-30) and `https://nyrven.vercel.app` serves it directly. Before deploying the tools release, set `ALLOWED_ORIGINS = "https://nyrven.web.id"`, remove the legacy Pages origin, and optionally keep `https://nyrven.vercel.app` if it remains in the allowlist; verify CORS preflight after deploy.
- `firestore.rules` already restricts `users/{uid}/tool_activity` and `credit_ledger` writes to admins; server-side tools operations will need service-account access and should not loosen these rules.
- Tool catalog defaults: all entries in `DEFAULT_TOOL_CATALOG` are `availability: 'COMING_SOON'` with default costs image 10, document 15, media 25, developer 5 credits. Workspaces currently do not block `COMING_SOON` tools; only `MAINTENANCE` disables action buttons. Catalog state also comes from Firestore and can be admin-edited.
- There is no trusted backend implementation yet for guest sessions, guest credits, credit deduction, or tool operation logging. Guest credits on `WalletPage` are a frontend constant for display. The project brief requires guest sessions and atomic credit reservation eventually.

## 3. Tool processing inventory

### 3.1 Summary

| Category | Total | Real output today | Fake/placeholder today | Notes |
| --- | ---: | ---: | ---: | --- |
| Image | 40 | 28 | 12 | 27 real via `FileConverterWorkspace` + real Color Picker; 9 engine spec blobs + 3 UI-only placeholders. |
| Document & PDF | 23 | 0 | 23 | All produce `spec.json` blobs, including the two profiles marked `hybrid`. |
| Video & Audio | 27 | 0 | 27 | All produce `ffmpeg.txt` blobs. |
| Developer & Text | 30 | 30 | 0 | Real local browser processing; keep browser-only. |
| **Total** | **120** | **58** | **62** | No server-side tool processing exists yet. |

Existing browser-tool caveats: the favicon generator wraps a single rendered PNG into one ICO entry rather than producing the full multi-size icon set described in its copy; several dev-tool parsers are intentionally lightweight. These are pre-existing browser behaviors, not part of the server backend, and should be tracked separately.

### 3.2 Tools requiring backend work or real workspace logic (62)

**Image tools currently writing fake `spec.json` (9)**

`png-to-avif`, `jpg-to-avif`, `avif-to-png`, `avif-to-jpg`, `tiff-to-png`, `tiff-to-jpg`, `heic-to-jpg`, `heic-to-png`, `background-remover`

**Image UI-only placeholders (3) — buttons currently show a toast only**

`image-enhancer` (engine mode), `background-eraser` (browser mode), `image-to-svg` (browser mode)

**Document & PDF (23) — currently fake `spec.json`**

`pdf-to-png`, `pdf-to-jpg`, `pdf-to-webp`, `docx-to-pdf`, `pptx-to-pdf`, `xlsx-to-pdf`, `markdown-to-pdf`, `html-to-pdf`, `txt-to-pdf`, `pdf-to-docx`, `pdf-to-txt`, `pdf-to-markdown`, `csv-to-xlsx`, `xlsx-to-csv`, `pdf-merger`, `pdf-splitter`, `pdf-compressor`, `pdf-page-rotator`, `pdf-page-extractor`, `pdf-page-numbering`, `pdf-watermark`, `pdf-text-extractor`, `pdf-metadata-viewer`

**Video & Audio (27) — currently fake `ffmpeg.txt`**

`mp4-to-webm`, `webm-to-mp4`, `mov-to-mp4`, `mkv-to-mp4`, `avi-to-mp4`, `mp4-to-mov`, `mp4-to-gif`, `webm-to-gif`, `mov-to-gif`, `gif-to-mp4`, `gif-to-webm`, `mp4-to-mp3`, `mp4-to-wav`, `mkv-to-mp3`, `webm-to-mp3`, `mp3-to-wav`, `wav-to-mp3`, `m4a-to-mp3`, `flac-to-mp3`, `flac-to-wav`, `ogg-to-mp3`, `mp3-to-ogg`, `mp3-to-m4a`, `video-compressor`, `video-trimmer`, `audio-compressor`, `gif-optimizer`

### 3.3 Settings and limits already present in the UI

`toolPresets.ts` is the source for setting keys, enums, defaults, accept filters, and UI size limits:

- Image limits: 50 MB per file; settings include dimensions, fit mode, DPI, quality, color space, background fill, compression effort, rotate, flip, auto-orient, sharpen, metadata strip, progressive output, and filename suffix, plus tool-specific fields for enhancer, background remover/eraser, image-to-svg, palette, favicon, and ICO.
- Document limits: 100 MB per file; settings include PDF standard, compression preset, page range, page size, orientation, margins, font embedding, flattening, OCR language, strip metadata, plus rotation/watermark/numbering/split/spreadsheet-specific fields.
- Media limits: 250 MB per file; video settings include codec, CRF, preset, profile, resolution, aspect ratio, FPS, video bitrate, audio codec/bitrate, trim range, faststart, deinterlace, metadata strip; GIF settings include width, FPS, colors, dithering, loop, trim, lossy level; audio settings include codec, bitrate mode/bitrate, sample rate, channels, gain, trim, normalize, fades, metadata strip.
- Backend validation must re-declare allowed settings per tool. UI fields, accept filters, and `maxSizeMb` are not trusted. Parameter values must be mapped through allowlists to fixed subprocess arguments; no client string is passed to a shell or used as a filesystem path.

## 4. Production deployment constraints

- **Required runtime:** The master brief makes Cloudflare Workers the required host for all application-owned API endpoints. A separate public Express/Node API host must not be introduced. External processing services may be used only as internal engines behind the Worker.
- **Worker limits for tools:** Workers are V8 isolates without native binaries, persistent local disk, or practical long-running CPU. They cannot run FFmpeg, LibreOffice, Ghostscript, `sharp`, Python, or ML inference. Jobs can take seconds to minutes, far beyond a safe Worker request.
- **Object size:** Writing large video bodies through the Worker adds cost, memory pressure, and request limits. Uploads and downloads must use direct object-storage URLs.
- **Internal processing service:** Requires a container host with FFmpeg and, in later phases, Python/system document tools. The host must be chosen/approved before deployment; local development can run the same container or a local process.
- **Storage requirements:** Private bucket, short-lived presigned PUT/GET, CORS for the live canonical Vercel frontend origin `https://nyrven.web.id` (optionally direct-serving `https://nyrven.vercel.app`; not the Pages origin), server-side encryption at rest, and automatic expiry cleanup. No permanent public URLs.
- **Firebase Auth / Firestore:** Existing Firebase project remains authoritative. The Worker can use the service-account JWT flow already in `authCrypto.ts` for Firestore REST operations. Client rules must remain locked down.
- **External providers:** ImageKit is retained only for existing avatar/reportbug media. BuatQris and email webhooks are unrelated to tools processing.

## 5. Proposed architecture

### 5.1 Topology

```text
Browser (existing SPA)
   |  1. JSON API calls with Firebase ID token
   v
Cloudflare Worker `nyrven-api`  <---- internal claim/complete ---->  Tools processor pool (container)
   |  - auth / ownership                                              - Node/TS orchestrator
   |  - tool registry + validation                                    - image / document / media / AI modules
   |  - credit reservation + job records                              - Node `sharp`, FFmpeg, Python helpers
   |  - presigned upload/download URLs                                - subprocess isolation + temp cleanup
   |                                                                        |
   |  2. presigned PUT/GET (direct, short TTL)                               | 3. presigned GET input / PUT output
   +-----------------------> Private object storage (Cloudflare R2) <--------+
                                  - short TTL / lifecycle expiry
                                  - no public bucket access

Worker <---- Firestore REST (service account) ----> Firebase Firestore
   - `tool_jobs` (new, server-only), `app_config/tools_catalog`,
     `users/{uid}` balances, `users/{uid}/credit_ledger`,
     `users/{uid}/tool_activity`, idempotency records
```

- **Public API:** Only the Worker. No browser request goes to the processor or storage credentials.
- **Processor pull model:** Processor instances poll an authenticated Worker internal endpoint to claim one queued job at a time. The claim returns a lease, signed input GET URL(s), and signed output PUT URL(s). This avoids Cloudflare Queue dependency, avoids duplicating job dispatch from the Worker, and makes retries lease-based. Optional Cloudflare Queues/Cron wakeups can be added later without changing the job model.
- **Why pull instead of Worker calling the processor:** The Worker never needs to hold long-lived outbound requests or retry partially accepted jobs. A crashed processor’s lease expires; another instance can reclaim the same `jobId` idempotently.
- **Local development:** A local storage adapter (dev-only upload proxy to filesystem or local R2) and local Worker dev server can run the full flow without production credentials. Production behavior remains direct-to-R2.

### 5.2 Proposed code layout

```text
workers/api/src/
  routes/tools.ts                     # public /api/tools/* and internal claim/complete dispatch
  tools/registry/                     # canonical registry: tool ID -> handler/module/limits/settings schema
  tools/validation/                   # request schemas, settings validators, upload constraints
  tools/jobs/                         # job state machine, leases, idempotency, status mapping
  tools/storage/                      # R2 SigV4 presigning + local dev adapter
  tools/credits/                      # server-side pricing, atomic reservation/refund, activity records
  tools/firestore/                    # Firestore REST client / transaction helper for tool docs

services/tools-processor/             # new containerized processing service
  src/index.ts                        # claim loop, worker pool, cancellation/timeouts, logging
  src/controlPlaneClient.ts           # authenticated claim/progress/complete/fail calls
  src/storage.ts                      # signed URL download/upload, temp workspace cleanup
  src/validation/fileSignature.ts     # magic-byte/content verification
  src/handlers/image/                 # sharp and later HEIC/upscale/removal adapters
  src/handlers/document/              # PDF/office handlers (later phases)
  src/handlers/media/                 # FFmpeg/ffprobe handlers (later phases)
  python/                             # Python sidecar/CLI, added only when first Python handler lands
  Dockerfile
```

- Keep processing handlers independent and discovered through the registry. Adding a tool should mean registering its definition and handler, not adding branches to the Worker router.
- Share contract definitions (tool IDs, allowed settings, limits) as a small pure-TS/JSON package or generated manifest between Worker, processor, and tests. Add a contract test asserting the registry IDs exist in `frontend/src/data/tools.ts` and match supported profiles.

### 5.3 Tool registry

Each registered tool should declare at least:

```ts
interface ToolDefinition {
  toolId: string;                 // exact frontend slug, e.g. "png-to-avif"
  module: 'image' | 'document' | 'media' | 'ai';
  handler: string;                // stable handler key
  enabled: boolean;               // only true after real output tests pass
  inputs: {
    min: number;
    max: number;
    acceptedTypes: string[];      // detected content types, not just MIME headers
    maxBytesPerFile: number;
    maxTotalBytes: number;
  };
  settings: SettingsSchema;       // per-tool allowlisted keys, enums, ranges, defaults
  output: { ext: string; mime: string; maxBytes: number };
  limits: { timeoutMs: number; attempts: number; maxConcurrentPerUser: number };
  creditCategory: 'image' | 'document' | 'media' | 'developer';
}
```

- Server-side price is read from the authoritative catalog (`app_config/tools_catalog`, falling back to defaults only if the document is absent) and not from the client.
- Server registry `enabled` is the technical gate. The catalog availability is the product gate; a tool marked `MAINTENANCE` must be rejected by the API even if the UI still shows the workspace. Unimplemented tools must return a clear `TOOL_NOT_AVAILABLE` error and must never create a fake output.

### 5.4 Job lifecycle and idempotency

**Upload session → job → lease → completion**

1. `POST /api/tools/uploads` validates tool ID, input count, declared sizes, and allowed input types for that tool. It creates random object keys and upload records, then returns short-lived presigned R2 PUT URLs and required headers. No user filename is used in storage keys.
2. Browser uploads each file directly to R2, then calls `POST /api/tools/jobs` with `toolId`, upload IDs, settings, and an idempotency key.
3. In one atomic Firestore transaction, the Worker:
   - re-checks upload sessions/objects (existence, actual byte size, allowed count/total),
   - validates and normalizes all settings,
   - resolves server-side credit cost and reserves/deducts credits (for signed-in accounts; see 5.6),
   - creates a `tool_jobs/{jobId}` document in `queued` state, including ownership (`uid`), input object keys, normalized settings, credit reservation reference, attempt count, and timestamps.
   - Repeated requests with the same user + idempotency key return the existing job instead of creating or charging another one.
4. A processor claims the job via a service-authenticated internal endpoint. Claim and state transition are transactional; the job gets a lease (`claimedBy`, `leaseExpiresAt`). Re-claiming the same job after a crash is safe because handlers write to deterministic job-scoped output keys and completion is idempotent.
5. Processor downloads inputs through signed GET URLs, verifies content signatures, runs the handler in a per-job temp directory, verifies the output file (non-zero size, expected magic bytes/decodable content, limits), uploads via signed PUT, then reports `succeeded` with output metadata.
6. Worker validates the completion callback against the lease/attempt, transitions to `succeeded`, marks the spend as settled, and writes the tool activity record. On failure attributable to the service, it writes a ledger reversal/refund, marks the job `failed`, and surfaces a safe error code to the client.
7. Browser polls `GET /api/tools/jobs/:id` (or uses SSE later) and requests a download URL only when `succeeded`. A separate `GET /api/tools/jobs/:id/download` returns a short-lived signed GET URL with attachment disposition; files are never streamed through the Worker.

**States:** `queued → claimed → processing → succeeded | failed | cancelled | expired`. `upload` records separately move `created → uploaded → consumed | expired`.

**Retry bounds:** attempts and lease duration per tool; a job exceeding `attempts` becomes `failed` with refund. Errors are categorized (`INVALID_INPUT`, `UNSUPPORTED_FORMAT`, `TOOL_TIMEOUT`, `PROCESSOR_UNAVAILABLE`, `OUTPUT_TOO_LARGE`, `INTERNAL_ERROR`); raw subprocess output and paths never reach the browser.

### 5.5 Storage and direct uploads

- **Bucket:** private Cloudflare R2 bucket named `nyrven-tools-temp` (planned; R2 is not enabled on the Cloudflare account yet and the bucket has not been created/verified — inspect the Dashboard before creating), separate from profile/report media.
- **Presigning:** Worker holds a scoped R2 S3 access key/secret and generates SigV4 presigned PUT/GET URLs. The processor holds no storage credentials; it receives short-lived signed URLs only when claiming a job.
- **Upload constraints:** presigned PUT binds content length range and required headers where supported; the Worker still checks actual stored size at job creation. Input object keys use `tool-jobs/{ownerScope}/{uploadId}/{slot}-{random}`.
- **Download:** short TTL (for example 5 minutes) and attachment filename generated from sanitized original base name + suffix + server extension.
- **CORS:** allow the canonical Vercel frontend origin `https://nyrven.web.id`, plus `https://nyrven.vercel.app` while it serves the frontend directly (confirmed 200, no redirect, on 2026-12-30; never the legacy Pages origin); methods `PUT`, `GET`, `HEAD`; request header `Content-Type` (presigned PUT is sent directly from the browser). Localhost is development-only and not added to the production bucket. Not yet applied because R2/bucket are pending.
- **Lifecycle:** R2 lifecycle rule expires temp job objects automatically (for example 24–48 hours). Worker also deletes inputs/outputs after download expiry or job expiry. Outputs are never public.
- **Local dev:** storage adapter interface with a local filesystem/R2-emulated mode. A dev-only upload route may proxy small local test files; production never proxies large files.

### 5.6 Auth, ownership, credits, and limits

- **Auth:** Public tools endpoints require `Authorization: Bearer <Firebase ID token>`, verified by the existing `verifyFirebaseIdToken()` logic (shared or extracted helper). Account status/role is read server-side from Firestore when needed; client claims are ignored. Internal processor endpoints require a high-entropy `TOOLS_PROCESSOR_SERVICE_TOKEN` (constant-time comparison) and should be further restricted at the network/Cloudflare Access layer where available.
- **Ownership:** Job, upload, progress, download, and cancel operations check `job.uid === caller.uid`; admins/moderators may read via explicit staff role checks. Internal callbacks must match the active lease/attempt.
- **Credits (existing wallet model):** For signed-in users, follow the master brief: deduct daily credits first, then purchased credits, atomically on the trusted backend before processing begins. Use the existing user fields (`dailyCredits`, `dailyCap`, `purchasedCredits`), write a `credit_ledger` spend entry, and write a reversal/refund entry if the service fails. Admin/moderator Tier 10 is unlimited but still logs usage. Record `tool_activity` per existing schema and constraints (`status` in `completed|failed|refunded`, allowed fields only). Never let the browser set price, balance, wallet source, or credit grant.
- **Guest gap:** The Worker currently has no server-issued guest session or guest wallet. Until that subsystem exists, server-executed tools should either be signed-in only (clear `SIGN_IN_REQUIRED` response handled without UI redesign) or wait for guest-session implementation. This must be decided before Phase 1.
- **Per-user quotas:** enforce max active jobs, concurrent jobs, upload count/bytes per time window, and job submissions per time window. Use Firestore counters/records (not isolate memory) for production. Add coarse per-IP/risk limits only where privacy rules allow; existing `IP_HASH_SALT` can support hashed signals later.

### 5.7 Processing engines by module

Final engine choices must be verified in each phase with real sample files and license review before production.

| Module | Runtime | Candidate engine / dependencies | Notes |
| --- | --- | --- | --- |
| Image codecs | Node/TS container | `sharp` (libvips) for AVIF, TIFF, PNG, JPG, WebP, HEIC output transforms; `heic-decode@2.1.0` (ISC) + `libheif-js@1.23.7` (LGPL-3.0, WASM) in an isolated worker thread for HEIC decode | Implemented for Phase 2A. Prebuilt `sharp` is not relied on for HEVC-coded HEIC decode; no extra system libraries or Python sidecar are needed. `pillow-heif` 1.9.0 is used locally only to generate HEIC fixtures. Real Docker/Linux build remains a pre-production check — see `docs/PHASE2A_HEIC.md`. |
| Image AI / tracing | Python / browser | `rembg`/ONNX for background removal; Real-ESRGAN or equivalent ONNX model for 2×–16× upscaling; Potrace/vtracer or browser tracing/Canvas for eraser and image-to-svg | 1× enhancement is denoise/sharpen without upscaling. Enforce max output megapixels; for higher factors tile and resample honestly, never fake dimensions. Model weights are not committed; pin checksums and licensing. `background-eraser` and possibly `image-to-svg` stay browser-side. |
| PDF operations / extraction | Python container | `pypdf`/`pikepdf`, `pdfplumber`, `pdf2docx`, Ghostscript or Poppler | License review required for AGPL/commercial tools (Ghostscript, PyMuPDF, pdf2docx). PDF→DOCX is best-effort layout reconstruction and must be tested across fixtures. |
| Office / authoring | Python + system binaries | LibreOffice headless (DOCX/PPTX/XLSX→PDF), `openpyxl` for CSV↔XLSX, WeasyPrint/Chromium/reportlab for Markdown/HTML/TXT→PDF | HTML conversion must block SSRF/local file access/remote resource fetching. Fonts must be installed in the container for deterministic PDFs. |
| Video / audio / GIF | Node/TS container | FFmpeg and ffprobe with an explicitly tested codec matrix | Container build must pin codecs (H.264, VP9/AV1, AAC, MP3/LAME, Vorbis/Opus, FLAC, GIF). Validate every output with ffprobe; direct uploads are mandatory for up to 250 MB inputs. |

- Python sidecar is added when the first Python handler is implemented (Phase 2/3), not scaffolded as dead code in Phase 1.
- FFmpeg arguments are built from server-side allowlisted enums and numeric ranges. No shell string is constructed from user input, filenames, or settings.

### 5.8 Security, validation, cleanup, and observability

- **Content verification:** verify magic bytes/content at the processor after download (for example `file-type` or explicit signatures) and validate container internals for PDF/OOXML; reject mismatches with `INVALID_FILE_TYPE`. Declared MIME and extension are hints only. Enforce pixel-count, page-count, archive-entry, duration, and output-size limits to reduce decompression bombs.
- **Subprocess safety:** `spawn`/`execFile` only, `shell: false`, fixed executable paths, arguments as arrays, generated temp paths only, timeouts that kill the process tree, no network unless a handler explicitly needs an allowlisted model download (prefer offline model cache). Set container user non-root, read-only root filesystem, CPU/memory limits.
- **Temp files:** one random directory per job under a dedicated temp root, restrictive permissions, `try/finally` cleanup, plus periodic sweep of stale directories. Never use user filenames as paths.
- **Structured logs:** JSON logs with `requestId`, `jobId`, `toolId`, `attempt`, duration, bytes, safe error code, processor instance ID. Never log tokens, service-account material, signed URLs, file contents, or raw subprocess dumps. Processor emits completion/cost metrics.
- **Idempotent, safe retries:** unique idempotency key per job creation; transactional lease/claim; deterministic output object key per job/attempt; completion and refund transitions guarded by current state.
- **Cleanup:** R2 lifecycle TTL plus explicit deletion; Firestore job retention (for example 7–30 days) documented and implemented; upload sessions expire if never consumed.
- **Error responses:** stable error code, safe message, `requestId`, suggested HTTP status. No fake success when processor/storage is unavailable.

## 6. Proposed API contracts (not yet implemented)

All routes are served by the Cloudflare Worker under `VITE_API_BASE_URL`.

### 6.1 Public tools API

| Method and path | Auth | Request | Response (indicative) |
| --- | --- | --- | --- |
| `GET /api/tools` | Optional/none | — | `{ ok: true, tools: [{ toolId, module, enabled, limits, settingsSchemaVersion }] }` (no internal endpoints/limits secrets). |
| `GET /api/tools/:toolId` | Optional/none | — | Capability definition for one tool, or 404 `TOOL_NOT_FOUND`. |
| `POST /api/tools/uploads` | Bearer (guest TBD) | `{ toolId, files: [{ name, size, mime }] }` | `{ ok: true, uploads: [{ uploadId, method: 'PUT', url, headers, expiresAt }] }`; 4xx for type/count/size policy violations. |
| `POST /api/tools/jobs` | Bearer + `Idempotency-Key` | `{ toolId, uploads: [{ uploadId }], settings: {...} }` | `202 { ok: true, job: { id, toolId, status: 'queued', ... } }`; 402/409 `INSUFFICIENT_CREDITS`; 400 `INVALID_SETTINGS` / `INVALID_UPLOAD`; 409 duplicate returns existing job. |
| `GET /api/tools/jobs/:jobId` | Bearer + owner | — | `{ ok: true, job: { id, toolId, status, progress?, attempts, error?: { code, message }, output?: { name, ext, mime, size, width?, height?, duration? }, expiresAt } }`; never includes storage credentials. |
| `GET /api/tools/jobs/:jobId/download` | Bearer + owner | — | `200 { ok: true, url, filename, expiresAt }` or 302 to signed R2 GET with attachment disposition; only when `succeeded` and output is unexpired. |
| `POST /api/tools/jobs/:jobId/cancel` | Bearer + owner | — | Cancels queued jobs; processor cooperatively cancels running job if supported; refund per policy. |

### 6.2 Internal processor API

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `POST /internal/tools/claim` | Processor service token | `{ processorId, capacity }` → claim one queued job or `{ job: null }`; returns job fields, normalized settings, signed input GET URLs, signed output PUT URL, lease expiry. |
| `POST /internal/tools/jobs/:jobId/progress` | Processor service token + lease/attempt | Optional stage/progress update (throttled). |
| `POST /internal/tools/jobs/:jobId/complete` | Processor service token + lease/attempt | Output metadata (`objectKey`, size, detected MIME/ext, dimensions/duration); Worker verifies state and finalizes. |
| `POST /internal/tools/jobs/:jobId/fail` | Processor service token + lease/attempt | Safe error code/message and retryable flag; Worker decides requeue vs fail/refund. |

Internal endpoints must not be called by the SPA and must return JSON errors consistent with the public API.

## 7. Frontend integration plan (minimal UI changes)

No layout, component hierarchy, routes, tool names, or design tokens need redesign. Integration work is limited to data flow and honest states:

1. **New API client module** (for example `frontend/src/services/tools.ts`): builds on the existing API base URL helper, attaches `getIdToken()` from Firebase Auth, supports JSON job requests, direct PUT to presigned upload URLs, polling with abort/cancel, and signed download URLs. Extend `apiClient.ts` only as needed for base-URL reuse; do not change existing contracts.
2. **FileConverterWorkspace engine branch:** replace the `specBlob` / `queued` fake path in `handleRun` with upload → job create → poll → output URL flow. Map backend states onto the existing row statuses (`processing`, `done`, `error`). Keep browser image branch unchanged. Keep command/spec preview as read-only informational UI, never as output. Remove “Spec Ready” fake download behavior.
3. **Unimplemented engine tools:** any tool not yet registered/enabled returns `TOOL_NOT_AVAILABLE`; show a clear non-success message/disabled action rather than generating `spec.json`/`ffmpeg.txt`. This is required by the “no fake success” rule, not a redesign.
4. **Specialized workspaces:**
   - `ImageEnhancerWorkspace`: wire the existing Enhance button and 1×–16× selection to the real job API and display real dimensions/size/result. Keep existing preview comparison UI as illustration until output replaces it.
   - `BackgroundEraserWorkspace`: implement real local Canvas mask eraser/magic erase and PNG/WebP export; no server upload is needed.
   - `ImageToSvgWorkspace`: implement real tracing (browser or server if needed) and actual SVG download.
5. **Auth/guest state:** handle `SIGN_IN_REQUIRED` and `INSUFFICIENT_CREDITS` with existing toast/dialog patterns. If Phase 1 launches signed-in-only, do not redesign account UI; surface a concise message.
6. **DevTextWorkspace and ColorPickerWorkspace:** unchanged; stay browser-only.
7. **Deployment config:** ensure `VITE_API_BASE_URL` stays the Worker URL (`https://nyrven-api.nyrplay-app.workers.dev` in production). Frontend is live on Vercel at `https://nyrven.web.id`, but still serves the pre-tools build; redeploy after the tools Worker/processor are ready. Add only public `VITE_*` values to Vercel env and never server secrets.

## 8. Environment variables and external services (proposed)

### 8.1 Existing Worker configuration to retain

- Vars: `APP_ENV`, `ALLOWED_ORIGINS`, `FIREBASE_PROJECT_ID`, `FIREBASE_DATABASE_ID`, and existing non-tool vars.
- Secrets already configured: `FIREBASE_SERVICE_ACCOUNT_JSON`, `IMAGEKIT_*`, `OTP_HMAC_SECRET`, `GAS_*`, `BQ_*`, `GUEST_SESSION_SECRET`, `IP_HASH_SALT` (do not copy values into docs or frontend).
- Planned correction before deploying the tools release (canonical Vercel domain is now live and verified): set production `ALLOWED_ORIGINS = "https://nyrven.web.id"` (exact scheme+host, no trailing slash), remove the legacy Pages origin, optionally keep `https://nyrven.vercel.app` while it serves the frontend directly (confirmed), and keep `http://localhost:5173` only in local `.dev.vars`. Reconcile with the Cloudflare dashboard before deploying.

### 8.2 New Worker configuration for tools

| Name | Kind | Purpose |
| --- | --- | --- |
| `TOOLS_STORAGE_MODE` | Var | `r2` in production; `local` only for development/testing. |
| `TOOLS_R2_ENDPOINT` | Var | R2 S3 endpoint (or derived from account ID). |
| `TOOLS_R2_BUCKET` | Var | Private temp bucket name. |
| `TOOLS_R2_ACCESS_KEY_ID` | Secret | Scoped R2 S3 access key ID. |
| `TOOLS_R2_SECRET_ACCESS_KEY` | Secret | Scoped R2 S3 secret access key. |
| `TOOLS_PROCESSOR_SERVICE_TOKEN` | Secret | High-entropy service token for internal claim/complete endpoints. |
| `TOOLS_UPLOAD_TTL_SEC` | Var | Presigned upload lifetime (for example 300–900). |
| `TOOLS_DOWNLOAD_TTL_SEC` | Var | Presigned download lifetime (for example 300). |
| `TOOLS_JOB_TTL_HOURS` | Var | Job/output lifetime and cleanup horizon. |
| `TOOLS_PROCESSOR_LEASE_SEC` | Var | Claim lease duration before retry. |
| `TOOLS_ALLOW_GUESTS` | Var | Explicit feature flag; default `false` until guest sessions/wallet exist. |
| `TOOLS_R2` (optional binding) | R2 binding | Optional direct Worker access for cleanup/HEAD in addition to S3 API. |

### 8.3 New processor configuration

| Name | Purpose |
| --- | --- |
| `CONTROL_PLANE_URL` | Base URL of `nyrven-api` Worker. |
| `PROCESSOR_SERVICE_TOKEN` | Same value as Worker `TOOLS_PROCESSOR_SERVICE_TOKEN`. |
| `PROCESSOR_ID` | Stable instance identifier for logs/leases. |
| `PROCESSOR_CONCURRENCY` | Max concurrent jobs per container. |
| `PROCESSOR_POLL_INTERVAL_MS` | Claim polling interval. |
| `TMP_ROOT` | Temp workspace root with cleanup. |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Fixed binary paths in container (Phase 4). |
| `SOFFICE_PATH`, `GS_PATH`, Python paths | Fixed engine paths once document/Python phases land. |
| `MODEL_CACHE_DIR` | Offline model weights directory (Phase 2+). |

Processor receives no Firebase service account or R2 secret in the recommended design. If a future handler needs direct external credentials, keep them isolated to that service and document them in that phase.

### 8.4 External services to provision

1. Private Cloudflare R2 bucket with CORS and lifecycle expiry rule.
2. Scoped R2 S3 API token stored only as Worker secrets.
3. Container hosting for `services/tools-processor` (provider not chosen in repo; candidate: Cloud Run, Fly.io, Railway, or a VPS with Docker) with outbound HTTPS to the Worker.
4. Firestore access via existing service account with permission to read/write the new `tool_jobs` and existing user/credit/activity documents.
5. No new frontend secret or public variable.

## 9. Phased roadmap

Only the confirmed phase will be implemented in the next task. Each phase ends with unit tests, integration tests, real sample input/output verification, regression checks, README/env docs, and a manual-configuration list.

### Phase 1 (recommended next) — Shared tools platform + first image codec slice

**Tools to complete (6):** `png-to-avif`, `jpg-to-avif`, `avif-to-png`, `avif-to-jpg`, `tiff-to-png`, `tiff-to-jpg`.

Scope:

- Worker tools module: registry, request/settings validation, upload sessions, job lifecycle/leases/idempotency, ownership checks, structured logs, rate/concurrency limits, credit reservation/settlement for signed-in accounts (subject to confirmation), R2 SigV4 presigned URLs, internal claim/complete endpoints.
- Container processor scaffold with `sharp` image handler pipeline: decode/auto-orient, resize/fit/crop/pad, color transforms, metadata strip, quality/effort mapping, AVIF/TIFF encoding, output verification, temp cleanup, timeout, safe args.
- Frontend: new tools client, `FileConverterWorkspace` engine branch wired for these six tools; remove global fake-spec generation for unimplemented engine tools; honest errors for disabled/unavailable tools.
- Tests: registry/validation/unit tests; Worker fetch-handler integration tests with mocked Firestore/R2; processor tests with real small PNG/JPG/TIFF/AVIF fixtures verifying actual output format, dimensions, and pixel/metadata invariants; negative tests for renamed files, oversized inputs, invalid settings, unauthorized job access, idempotent retries, and ownership. Local end-to-end test with local adapter and real processor output files.
- Docs: tools backend README, env vars, running locally, deployment, manual config checklist.
- Explicitly not in Phase 1: HEIC, AI upscaling, background removal, document/PDF, video/audio, guest wallet.

### Phase 2A — HEIC conversions (implemented locally, not deployed)

**Tools completed (2):** `heic-to-jpg`, `heic-to-png`.

- Chosen engine: `heic-decode@2.1.0` (ISC) + `libheif-js@1.23.7` (LGPL-3.0 WASM) in an isolated worker thread, then Sharp transforms/encoding; strict HEIF container validation, 50 MB / 50 MP / 45 s limits, EXIF orientation handling, PNG alpha preservation and JPG background flattening.
- Real HEIC fixtures (standard, portrait, alpha, EXIF orientation 6, upstream libheif sample, truncated/corrupt/oversized/renamed) with processor unit tests and Worker↔processor E2E. See `docs/PHASE2A_HEIC.md`.
- Real Linux Docker build/run remains unverified on the build machine (Docker unavailable) and is a pre-production gate.

### Phase 2B — Remaining image tools (not started)

**Tools to complete (4):** `image-enhancer`, `background-remover`, `background-eraser`, `image-to-svg`.

- Python/ONNX image AI service or sidecar for background removal and super-resolution; real 1×–16× output enforcement and output pixel caps.
- Browser-side real logic for `background-eraser` (Canvas mask/export) and tracing for `image-to-svg` (browser WASM or server, whichever yields verified SVG output).
- Model weights handling (offline cache, checksums, no committed secrets/weights), GPU/CPU resource limits, fixture tests for each tool.

### Phase 3A — PDF operations and extraction

**Tools to complete (15):** `pdf-to-png`, `pdf-to-jpg`, `pdf-to-webp`, `pdf-to-txt`, `pdf-to-markdown`, `pdf-text-extractor`, `pdf-metadata-viewer`, `pdf-to-docx`, `pdf-merger`, `pdf-splitter`, `pdf-compressor`, `pdf-page-rotator`, `pdf-page-extractor`, `pdf-page-numbering`, `pdf-watermark`.

- Python document worker, PDF fixtures, page-range parsing, render DPI limits, document encryption/error cases, output validation (page counts, dimensions, text extraction, metadata), license review for PDF engines.

### Phase 3B — Office and authoring conversions

**Tools to complete (8):** `docx-to-pdf`, `pptx-to-pdf`, `xlsx-to-pdf`, `markdown-to-pdf`, `html-to-pdf`, `txt-to-pdf`, `csv-to-xlsx`, `xlsx-to-csv`.

- LibreOffice headless and fonts in container; sandboxed HTML→PDF with SSRF/local-file blocking; spreadsheet CSV/XLSX encoding/delimiter handling; golden output checks for page count, PDF validity, sheet/cell values.

### Phase 4A — Audio tools

**Tools to complete (13):** `mp4-to-mp3`, `mp4-to-wav`, `mkv-to-mp3`, `webm-to-mp3`, `mp3-to-wav`, `wav-to-mp3`, `m4a-to-mp3`, `flac-to-mp3`, `flac-to-wav`, `ogg-to-mp3`, `mp3-to-ogg`, `mp3-to-m4a`, `audio-compressor`.

- End-to-end direct upload → FFmpeg audio handler → signed download path exercised with real media; duration, codec, sample rate, channels, loudness/fades/trim validation via ffprobe; timeouts and size quotas.

### Phase 4B — Video and GIF tools

**Tools to complete (14):** `mp4-to-webm`, `webm-to-mp4`, `mov-to-mp4`, `mkv-to-mp4`, `avi-to-mp4`, `mp4-to-mov`, `mp4-to-gif`, `webm-to-gif`, `mov-to-gif`, `gif-to-mp4`, `gif-to-webm`, `video-compressor`, `video-trimmer`, `gif-optimizer`.

- Large direct uploads (up to 250 MB UI limit; server limits confirmed), FFmpeg codec matrix, stream-copy validation, GIF palette/filter graph allowlists, max duration/output caps, cancellation and lease cleanup, no body proxying through Worker.

### Phase 5 — Production hardening and access completion

- Guest session/wallet integration for eligible server tools if not already delivered.
- Full credits/XP/activity reconciliation review with admin refund flow; production rate limits, abuse monitoring, R2 lifecycle verification, processor autoscaling/retry drills, load tests, log dashboards/alerts, Firestore index/retention docs, end-to-end production smoke tests.
- Optional quality improvements tracked separately (remaining dev-tool parser gaps) without changing existing layout. (The multi-size favicon fix was completed independently in Phase 2A UI polish — see `docs/PHASE2A_HEIC.md`.)

## 10. Testing and acceptance gates

Every phase must pass the following before any tool is marked complete:

1. **Unit tests:** registry contract, settings normalization/rejection, upload limits, magic-byte checks, handler argument builders, output validators, credit calculation/reservation helpers, error mapping.
2. **Integration tests:** Worker routes through the fetch handler with injected fakes for Firestore/R2 (ownership, idempotency, expiry, refund/lease transitions); processor claim/complete loop; local end-to-end with real Worker dev server and processor where practical.
3. **Real sample input/output tests:** small committed fixtures with provenance; assertions on file signature, decoded metadata (dimensions, pages, duration, codec, text), and expected values. For AVIF/TIFF, verify decoded pixels/metadata, not only file existence.
4. **Negative/security tests:** extension/MIME spoofing, corrupt files, oversized inputs, decompression bombs, invalid enums, path traversal in filenames, shell metacharacters in filenames/settings, unauthorized download, cross-user job access, replay/duplicate idempotency keys, processor crash/lease expiry, timeout kill, cleanup of temp directories.
5. **Regression checks:** `frontend` typecheck/build, Worker `npm run check`, existing browser-only tools still work locally with no uploads, no UI layout regressions.
6. **Documentation:** README run commands, env var reference, manual configuration steps still required, known limits/codec requirements.

Acceptance for a tool: registered as `enabled`, real output produced by the actual production code path for valid input, output independently validated, failure paths return honest errors, and frontend shows a real downloadable result only after success.

## 11. Decisions to confirm before implementation

1. **Phase 1 scope:** approve the recommended Phase 1 (platform + six AVIF/TIFF conversions) or choose a different first slice.
2. **Auth / guest access:** preferred Phase 1 behavior for guests. The Worker has no guest session/wallet yet. Recommended: signed-in Firebase users only in Phase 1 (`TOOLS_ALLOW_GUESTS=false`), with a clear sign-in-required error, and add guest access in Phase 5 or immediately as a separate prerequisite. Alternative: implement the guest-session/wallet backend first.
3. **Credits:** confirm server-side credit reservation/deduction plus refund-on-failure for signed-in accounts is included in Phase 1. Alternative: launch Phase 1 tools as explicitly free/temporarily ungated until a credits phase lands (not recommended for production catalog consistency).
4. **Infrastructure ownership:** choose the container host for `services/tools-processor` and create the private R2 bucket/token before production verification. Local development and tests can proceed with local adapters/processes first.

## 12. Remaining manual configuration steps (after each phase is implemented)

Status 2026-12-30: the frontend domain is already live on Vercel; all tools-backend steps below remain to be done manually before Phase 1/2A tools work in production.

- Create/confirm the private R2 bucket `nyrven-tools-temp` (first inspect Cloudflare Dashboard; R2 was not enabled at the last check — CLI returned code 10042) and configure bucket CORS for `https://nyrven.web.id` (plus `https://nyrven.vercel.app` while it serves directly) with methods `GET, HEAD, PUT`, header `Content-Type`, exposed download headers, and lifecycle expiry rule under `tool-jobs/`.
- Create scoped R2 S3 API token; store `TOOLS_R2_ACCESS_KEY_ID` and `TOOLS_R2_SECRET_ACCESS_KEY` as Worker secrets; set bucket/endpoint vars.
- Set `TOOLS_PROCESSOR_SERVICE_TOKEN` in Worker secrets and processor environment (never in frontend or Vercel).
- Update `ALLOWED_ORIGINS` in `workers/api/wrangler.toml` and the Cloudflare dashboard to `https://nyrven.web.id` (remove legacy Pages origin; no trailing slash; optionally keep direct-serving `https://nyrven.vercel.app`); keep localhost dev-only; ensure `Idempotency-Key` is allowed in CORS.
- Deploy updated Worker and verify `/api/health`, `/api/tools` (eight server tools), CORS preflight from `https://nyrven.web.id`, and tools routes.
- Build/deploy the processor container image on a chosen host (Docker build/run still unverified on this machine); verify outbound HTTPS to Worker, health/logs, concurrency, real HEIC decode, and temp cleanup.
- Confirm Firestore service account permissions and add any needed composite indexes for `tool_jobs`; keep client rules denying direct `tool_jobs` access.
- Update `app_config/tools_catalog` manually for the eight server tools (`availability: "AVAILABLE"`, `processingMode: "Server"`, `creditCost: 10`, `xpReward: 5`); existing entries without `availability` resolve as `COMING_SOON`. The Worker fallback catalog is already AVAILABLE when entries are absent.
- Redeploy the current frontend build to Vercel (Phase 1/2A tools client, HEIC workspaces, repaired favicon, shared dropdown); verify `/favicon.ico` (valid ICO, 44,937 bytes), real conversions from the deployed origin, and signed download expiry.
- For later phases: install/verify container system packages (LibreOffice, Ghostscript/Poppler, fonts), test FFmpeg codec availability, and store any optional model weights outside the repo with documented license/checksum. (HEIC decode now needs no extra system packages.)
