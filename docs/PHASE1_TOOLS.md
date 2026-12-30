# NYRVEN Useful Tools — Phase 1 Implementation Notes

- Date: 2026-12-30
- Status: Phase 1 implemented and tested locally (Node/Vitest HTTP harness); **tools backend not deployed**. The frontend is live on Vercel at `https://nyrven.web.id` but still runs the pre-tools build.
- Scope: shared tools platform + six real Phase 1 server-side image conversions, integrated into the existing React + Vite frontend without a redesign
- Phase 2A addendum: two HEIC conversions (`heic-to-jpg`, `heic-to-png`) plus favicon and dropdown work are documented in **[docs/PHASE2A_HEIC.md](PHASE2A_HEIC.md)**. The shared platform below is reused by all eight server tools.

## 1. Phase 1 scope

| Tool ID | Input | Output | Server engine |
| --- | --- | --- | --- |
| `png-to-avif` | PNG | AVIF | Sharp (`heif` encoder) |
| `jpg-to-avif` | JPEG | AVIF | Sharp (`heif` encoder) |
| `avif-to-png` | AVIF | PNG | Sharp |
| `avif-to-jpg` | AVIF | JPEG | Sharp (flattened onto background colour) |
| `tiff-to-png` | TIFF | PNG | Sharp |
| `tiff-to-jpg` | TIFF | JPEG | Sharp (flattened onto background colour) |

Phase 2A adds `heic-to-jpg` and `heic-to-png` through the same registry and job flow (see `docs/PHASE2A_HEIC.md`). Guests are disabled (`TOOLS_ALLOW_GUESTS=false`); all server tool endpoints require a signed-in Firebase user. Every other engine/profile tool remains unavailable and fails honestly with `TOOL_NOT_AVAILABLE` (no fake `spec.json` / `ffmpeg.txt` downloads). Browser-local tools are unchanged.

## 2. Architecture

```
Browser (React SPA)
  │  Firebase ID token (Authorization: Bearer …)
  ▼
Cloudflare Worker `workers/api` — public API + control plane
  ├─ POST /api/tools/uploads ──► creates upload session + short-lived signed PUT URL
  ├─ POST /api/tools/jobs    ──► validates settings/upload, reserves credits in Firestore, queues job
  ├─ GET  /api/tools/jobs/:id, /cancel, /download
  ├─ Firestore REST (service account): tool_jobs, tool_uploads, tool_queue, tool_idempotency,
  │  tool_user_state, users/{uid}/credit_ledger, users/{uid}/tool_activity, app_config/tools_catalog
  └─ R2 (S3 API, aws4fetch) presigned PUT/GET — file bytes never pass through the Worker in production
          ▲
          │  internal pull API (Authorization: Bearer TOOLS_PROCESSOR_SERVICE_TOKEN)
Container `services/tools-processor` (Node 22 + TypeScript + Sharp)
  ├─ POST /internal/tools/claim                    (lease + signed input URL)
  ├─ POST /internal/tools/jobs/:id/progress
  ├─ POST /internal/tools/jobs/:id/complete        (signed output upload + metadata)
  └─ POST /internal/tools/jobs/:id/fail            (retryable or final)
```

- **Shared contract** (`packages/tools-contract`): tool definitions, limits, `ImageSettings` (16 keys), error codes, processor payload types. Build it before the Worker or processor.
- **No Redis/BullMQ**: the queue is a Firestore collection `tool_queue/{jobId}` with `availableAtMs`; claims lease a job for `TOOLS_PROCESSOR_LEASE_SEC` (default 90 s) and keep it reclaimable after lease expiry.
- **Storage modes** (`TOOLS_STORAGE_MODE`):
  - `r2` (default/production): private R2 bucket via S3 API presigned URLs; Worker never proxies bytes.
  - `local` (local dev/tests only; rejected when `APP_ENV=production`): HMAC-signed Worker routes `/api/tools/local-storage/<encodedKey>?op=put|get&exp=…&sig=…` backed by an in-memory map.
- **Store modes** (`TOOLS_STORE_MODE`): `firestore` via REST with service-account OAuth, or `memory` (non-production/tests only; rejected when `APP_ENV=production`). When unset: Firestore if `FIREBASE_SERVICE_ACCOUNT_JSON` is present, otherwise memory in non-production.
- **Errors**: consistent envelope `{ "ok": false, "error": { "code": "...", "message": "..." }, "requestId": "..." }`.

### Job lifecycle and credits

- On job creation the Worker reserves credits atomically from the user wallet (`dailyCredits` first, then `purchasedCredits`), writes a `spend_<jobId>` ledger entry (charge > 0), sets job `credit.state = reserved`, and stores an idempotency record keyed by `sha256(uid + "\n" + Idempotency-Key)`. Another account may reuse the same key string independently.
- Admin/moderator or `tier >= 10` accounts are unlimited: `charged = 0`, `walletSource = unlimited`, no ledger entry, XP still logged.
- Costs come from the authoritative server catalog (Firestore `app_config/tools_catalog` overrides, else contract defaults for all eight server tools: 10 credits / 5 XP). Catalog entries marked `COMING_SOON`/`MAINTENANCE` return `TOOL_NOT_AVAILABLE` (404/503). The fallback catalog now lists eight AVAILABLE tools (six Phase 1 + two Phase 2A HEIC).
- Retryable processor failures requeue with backoff (`min(5000, 1000 * attempts)`); the second failure (or expired/exhausted lease at claim time) finalizes the job as `failed`, refunds the full charge (mirrors frontend daily-then-purchased policy), writes `refund_<jobId>` ledger + `refunded` activity, and removes the queue doc.
- Success settles the reservation, records `completed` activity with XP, and outputs are downloadable until job expiry (`TOOLS_JOB_TTL_HOURS`, default 24 h).
- Cancelling a queued (unclaimed) job refunds the full charge and removes it from the queue; jobs already claimed return `409 JOB_NOT_CANCELLABLE`.

## 3. API summary

Public routes (`/api/tools`):

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/tools` | none | List tool catalog (server-authoritative availability/cost) |
| `GET` | `/api/tools/:toolId` | none | Tool definition |
| `POST` | `/api/tools/uploads` | Firebase ID token | Create upload session(s) → signed PUT target(s) (201) |
| `POST` | `/api/tools/jobs` | Firebase ID token + `Idempotency-Key` header (8–128 chars `[A-Za-z0-9._:-]`) | Validate upload + settings, reserve credits, enqueue job (202; replay 200 with `replayed: true`; same key + different payload 409 `IDEMPOTENCY_KEY_REUSED`) |
| `GET` | `/api/tools/jobs/:jobId` | Firebase ID token (owner only) | Job status/progress/result/error/credits |
| `POST` | `/api/tools/jobs/:jobId/cancel` | Firebase ID token (owner only) | Cancel queued job + refund |
| `GET` | `/api/tools/jobs/:jobId/download` | Firebase ID token (owner only) | Short-lived signed download link (`409 JOB_NOT_READY`, `410 JOB_OUTPUT_EXPIRED`) |

Internal processor routes (`/internal/tools`), authenticated with `Authorization: Bearer <TOOLS_PROCESSOR_SERVICE_TOKEN>`:

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/internal/tools/claim` | Lease the next due job (`{ processorId }`) |
| `POST` | `/internal/tools/jobs/:jobId/progress` | Monotonic progress 0–100 + stage |
| `POST` | `/internal/tools/jobs/:jobId/complete` | Record signed output upload, settle credits, complete |
| `POST` | `/internal/tools/jobs/:jobId/fail` | Retryable requeue or final failure + refund |

Limits: 1 file/job (`maxFiles: 1`), 50 MB input, 100 MB output, 45 s job timeout, 2 attempts, 10 active uploads/user, 3 active jobs/user, upload TTL 600 s, download TTL 300 s, lease 90 s.

The 16 image settings keys (validated strictly server-side and in `frontend/src/services/tools.ts`): `width`, `height`, `fit` (`max|crop|scale|pad`), `density` (`72|96|150|300|600`), `quality` (1–100), `colorSpace` (`srgb|grayscale|sepia|bw`), `background` (`#RRGGBB`), `compressionLevel` (`fast|balanced|max`), `rotate` (`0|90|180|270`), `flipH`, `flipV`, `autoOrient`, `sharpen`, `stripMetadata`, `progressive`, `filenameSuffix` (`[A-Za-z0-9._-]{0,40}`).

## 4. Firestore data model

| Path | Contents |
| --- | --- |
| `tool_jobs/{jobId}` | Job state, settings, input/output metadata, credit info, lease info, timestamps |
| `tool_uploads/{uploadId}` | Upload session (created/consumed, key, declared + stored size, expiry) |
| `tool_queue/{jobId}` | Queue entry with `availableAtMs` (lease expiry while claimed); deleted on terminal state |
| `tool_idempotency/{sha256(uid + "\n" + key)}` | Request fingerprint + job ID for duplicate protection |
| `tool_user_state/{uid}` | `activeUploads[]`, `activeJobs[]` quota tracking |
| `users/{uid}` | Existing wallet fields (`dailyCredits`, `purchasedCredits`, …) updated by the Worker |
| `users/{uid}/credit_ledger/spend_${jobId}` / `refund_${jobId}` | Existing ledger conventions (`createdAt` written as Firestore timestamp) |
| `users/{uid}/tool_activity/{jobId}` | Activity record (`completed` / `failed` / `refunded`, `xpEarned`) |
| `app_config/tools_catalog` | Optional admin override of catalog availability/cost |

**Security rules:** `firestore.rules` was not modified. Its default-deny catch-all blocks all client reads/writes for these collections; only the Worker (service account) touches them. Wallet/ledger/activity reads already permitted to owners remain unchanged.

## 5. Frontend integration (no redesign)

- `frontend/src/services/tools.ts` — Phase 1 tool IDs, MIME resolution, 16-key settings validation/normalisation, upload→direct PUT→job→poll→signed-download client, error descriptions. Frontend keeps its own constants (does not import the Worker contract package).
- `frontend/src/components/tools/FileConverterWorkspace.tsx`
  - The fake `spec.json` / `ffmpeg.txt` "queued" success path is removed. Unimplemented engine tools show `TOOL_NOT_AVAILABLE` and never produce downloads.
  - Phase 1 tools force single-file mode and run: sign-in check → `POST /api/tools/uploads` → direct signed PUT → `POST /api/tools/jobs` (per-item `Idempotency-Key` reused when retrying an ambiguous failure) → poll `GET /api/tools/jobs/:id` (1–1.5 s interval, 5-minute UI cap; job ID kept so pressing Convert resumes polling) → `GET …/download` signed link (`filename` honoured, remote URLs not revoked as blob URLs).
  - Queued jobs can be cancelled from the row; wallet/activity refresh via `reloadAccountData()` on creation and terminal states; sign-in prompt + link in the rail; credit cost shown from the catalog.
  - Browser-local tools keep the original `processImageInBrowser` path, batch mode, and blob downloads untouched.
- `frontend/src/pages/ToolPlaceholderPage.tsx` — header badge reads "Server Engine" for Phase 1 tools; other badges unchanged.
- `frontend/src/services/stage3.ts` — `DEFAULT_TOOL_CATALOG` marks the six Phase 1 tools (and the two Phase 2A HEIC tools) `AVAILABLE`, `processingMode: 'Server'`, 10 credits, 5 XP. A Firestore `app_config/tools_catalog` document, if present, overrides defaults; update its eight server-tool entries to `AVAILABLE` / `Server` when enabling.
- `frontend/src/services/apiClient.ts` / `frontend/src/types/ui.ts` — parses the nested `{ error: { code, message } }` envelope, exposes `getApiBaseUrl()`, maps network failures to `NETWORK_ERROR`.

## 6. Local development

Prerequisites: Node.js 20+ and npm (verified with Node 26.13.0 / npm 12.2.1), a Firebase project with Auth + Firestore, and optionally Docker Desktop/Engine for the container path. Run commands from the repository root (`Nyrven Web/`).

1. **Build the shared contract** (needed before Worker/processor):

   ```powershell
   cd packages\tools-contract
   npm install
   npm run build
   ```

2. **Configure the Worker for local dev** (`workers/api/.dev.vars`):

   ```dotenv
   APP_ENV=development
   ALLOWED_ORIGINS=http://localhost:5173
   FIREBASE_PROJECT_ID=nyrvenproject-fawnid
   FIREBASE_DATABASE_ID=(default)
   FIREBASE_SERVICE_ACCOUNT_JSON=<single-line service account JSON>
   TOOLS_STORAGE_MODE=local
   TOOLS_STORE_MODE=firestore
   TOOLS_ALLOW_GUESTS=false
   TOOLS_PROCESSOR_SERVICE_TOKEN=<long random token>
   TOOLS_LOCAL_STORAGE_SECRET=<long random token>
   ```

   - `TOOLS_STORE_MODE=firestore` with a real service account is required for real browser sign-in (profile + wallet come from Firestore). `TOOLS_STORE_MODE=memory` is only for automated tests / API smoke checks because it starts with no user profiles.
   - `TOOLS_STORAGE_MODE=local` is dev-only; switch to `TOOLS_STORAGE_MODE=r2` plus `TOOLS_R2_ENDPOINT`, `TOOLS_R2_BUCKET`, `TOOLS_R2_ACCESS_KEY_ID`, `TOOLS_R2_SECRET_ACCESS_KEY` to test against a real bucket.

3. **Start dependencies and the Worker**:

   ```powershell
   cd workers\api
   npm install
   npm run dev            # http://127.0.0.1:8787
   ```

4. **Start the processor** (new terminal). Without Docker:

   ```powershell
   cd services\tools-processor
   npm install
   $env:WORKER_BASE_URL = "http://127.0.0.1:8787"
   $env:TOOLS_PROCESSOR_SERVICE_TOKEN = "<same token as Worker>"
   npm run dev
   ```

   With Docker (build context is the repository root):

   ```powershell
   # services/tools-processor/.env must contain WORKER_BASE_URL (use http://host.docker.internal:8787
   # when the Worker runs on the host) and the same TOOLS_PROCESSOR_SERVICE_TOKEN.
   docker build -f services/tools-processor/Dockerfile -t nyrven-tools-processor .
   docker run --rm -p 8080:8080 --env-file services/tools-processor/.env nyrven-tools-processor
   # Health: http://127.0.0.1:8080/healthz and /readyz
   ```

   On Linux hosts add `--add-host=host.docker.internal:host-gateway` so the container can reach the host Worker.

5. **Start the frontend** (new terminal):

   ```powershell
   cd frontend
   npm install
   # frontend/.env.local (copy from .env.example; include existing VITE_FIREBASE_* values from .env.production)
   # VITE_API_BASE_URL=http://127.0.0.1:8787
   npm run dev            # http://localhost:5173
   ```

6. Open `http://localhost:5173/tools/png-to-avif` (or any of the eight server-tool slugs, including `/tools/heic-to-jpg` and `/tools/heic-to-png`), sign in, pick a matching source image, Convert, then Save. The processor logs claims/completions on its console; wallet/activity refresh after job creation and completion. No extra system packages are needed for HEIC decode.

## 7. Manual configuration before any production use

The frontend is now live on Vercel; the Worker tools routes, R2 bucket, processor host and updated frontend build still require the manual steps below. Nothing in the tools backend has been deployed yet.

### 7.0 Confirmed deployment status (2026-12-30)

- **Frontend hosting:** **live on Vercel** at the canonical domain `https://nyrven.web.id` (`HTTP 200`, `Server: Vercel`). `https://nyrven.vercel.app` also returns `200` directly with the same ETag/Content-Length (no redirect), so it is eligible for the CORS allowlist if kept. The live build predates the Phase 1 tools integration and Phase 2A (old broken favicon, six-tool-era frontend).
- **Canonical production frontend origin:** `https://nyrven.web.id` (domain at Exabytes, serving through Vercel).
- **Cloudflare Pages is legacy/preview only** (`https://nyrven-web.pages.dev`) and is not the production frontend. Do not migrate back to Cloudflare Pages.
- **Public API:** existing Cloudflare Worker `https://nyrven-api.nyrplay-app.workers.dev`; `/api/health` returns `{"ok":true,"service":"nyrven-api","env":"production"}`. The deployed Worker is still the pre-tools version (`/api/tools` returns 404); no new public API server is to be created.
- **R2:** not enabled on the Cloudflare account at the last check (`wrangler r2 bucket list` returned API code `10042`: "Please enable R2 through the Cloudflare Dashboard"). The private bucket `nyrven-tools-temp` does not exist yet; inspect the Cloudflare Dashboard before creating anything to avoid a duplicate.
- **Pending production config:** local `workers/api/wrangler.toml` still contains the legacy `ALLOWED_ORIGINS = "https://nyrven-web.pages.dev,https://nyrven.vercel.app"`. Update it to `https://nyrven.web.id` (optionally including direct-serving `https://nyrven.vercel.app`) and deploy only with the tools release; it must not be deployed as-is.

### 7.1 Vercel frontend deployment (live; redeploy needed for Phase 1 + Phase 2A)

1. The Vercel project is live with root directory `frontend`, Vite build `npm run build`, output `dist`, and custom domain `nyrven.web.id`.
2. Vercel environment variables (Production; optionally Preview) — **public `VITE_*` values only**, from `frontend/.env.production`:
   - `VITE_API_BASE_URL=https://nyrven-api.nyrplay-app.workers.dev`
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_FIRESTORE_DATABASE_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
   - `VITE_IMAGEKIT_PUBLIC_KEY`, `VITE_IMAGEKIT_URL_ENDPOINT`
   - **Never** put `FIREBASE_SERVICE_ACCOUNT_JSON`, `TOOLS_PROCESSOR_SERVICE_TOKEN`, `TOOLS_R2_ACCESS_KEY_ID`, `TOOLS_R2_SECRET_ACCESS_KEY`, `BQ_*`, `IMAGEKIT_PRIVATE_KEY`, `GAS_*`, or any other server secret in Vercel or any `VITE_*` variable.
3. Before enabling tools, redeploy the current `frontend/` build so the six Phase 1 workspaces, two HEIC workspaces, repaired favicon and shared dropdown go live. Verify:

   ```powershell
   curl.exe -sS -I https://nyrven.web.id/
   curl.exe -sS -I https://nyrven.web.id/favicon.ico
   ```

   Expected: `200`, `Server: Vercel`, valid HTTPS; `/favicon.ico` is `image/x-icon` (44,937 bytes) and begins with `00 00 01 00` (currently it still serves the old 1,081,406-byte ICO).
4. Do **not** add a blanket Vercel `/api/*` rewrite (see section 7.2).

### 7.2 Relative API requests audit (no blanket rewrite)

| Frontend location | Relative requests | Exists in deployed/local Worker? | Destination if unchanged on Vercel |
| --- | --- | --- | --- |
| `frontend/src/app/AuthProvider.tsx` | 4: `/api/auth/otp/status`, `/api/auth/otp/send`, `/api/auth/otp/verify`, `/api/auth/recovery/send` | **Yes** (live Worker confirms routes exist; auth required) | Vercel frontend origin → 404 unless handled; do not change auth in this deployment correction |
| `frontend/src/services/payments.ts` | 3: `/api/payments/create-qris`, `/api/payments/status/:txId`, `/api/payments/cancel/:txId` | **No** (live Worker 404; only root preview `server.js`) | Vercel frontend origin → 404; not a Worker endpoint |
| `frontend/src/services/admin.ts` | 4: `/api/admin/payments/check-status/:txId`, `/api/admin/webhooks`, `/api/admin/webhooks/:eventId/retry`, `/api/admin/pricing` | **No** (live Worker 404; only root preview `server.js`) | Vercel frontend origin → 404; not a Worker endpoint |
| `frontend/src/services/stage4.ts` | 1: `/api/admin/system-status` | **No** (live Worker 404; only root preview `server.js`) | Vercel frontend origin → 404; not a Worker endpoint |

`frontend/src/services/apiClient.ts`, `tools.ts` (including all `/api/tools/*` calls), and `imagekit.ts` already use `VITE_API_BASE_URL` and are unaffected by the relative-URL issue. A blanket `/api/*` rewrite is prohibited; endpoint-by-endpoint compatibility must be verified and payment/admin backend ownership decided separately before any targeted rewrite or client change.

### 7.3 CORS / `ALLOWED_ORIGINS` (planned; not yet applied)

- Target production value in `workers/api/wrangler.toml`: `ALLOWED_ORIGINS = "https://nyrven.web.id"` (exact scheme+host, no trailing slash). Remove the legacy `https://nyrven-web.pages.dev` origin. `https://nyrven.vercel.app` may be included since step 7.1 confirmed it serves the frontend directly (no redirect); omit it if the project is configured to redirect to the canonical domain.
- Local development keeps `ALLOWED_ORIGINS=http://localhost:5173` in `workers/api/.dev.vars` only (development-only origin, never in production).
- Worker CORS middleware allows headers `Content-Type, Authorization, X-Request-Id, Idempotency-Key`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, exposes `X-Request-Id`, and does not use credentials/wildcard origins.
- Verify preflight against the updated Worker only after deployment (currently deployed Worker is pre-tools, still reflects the legacy Pages origin, and lacks `Idempotency-Key`):

  ```powershell
  curl.exe -i -X OPTIONS "https://nyrven-api.nyrplay-app.workers.dev/api/tools/jobs" `
    -H "Origin: https://nyrven.web.id" `
    -H "Access-Control-Request-Method: POST" `
    -H "Access-Control-Request-Headers: authorization,content-type,idempotency-key"
  ```

  Expected: `204`, `Access-Control-Allow-Origin: https://nyrven.web.id`, and `Idempotency-Key` listed in `Access-Control-Allow-Headers`.

### 7.4 Cloudflare R2 (private temporary bucket — not yet enabled/created)

- Current status: R2 is **not enabled** on the Cloudflare account and `nyrven-tools-temp` has **not** been created/verified. Inspect **Cloudflare Dashboard → R2 Object Storage → Buckets** before creating it; enable R2 only with approval (may require billing setup).
- After enabling and confirming no duplicate exists, create private bucket `nyrven-tools-temp` and a scoped S3 API token (`Object Read & Write` on that bucket only).
- Planned bucket CORS (exact canonical frontend origin; no wildcard, no Pages, no localhost in production):

  ```json
  [
    {
      "AllowedOrigins": ["https://nyrven.web.id"],
      "AllowedMethods": ["GET", "HEAD", "PUT"],
      "AllowedHeaders": ["Content-Type"],
      "ExposeHeaders": ["Content-Type", "Content-Length", "Content-Disposition", "ETag"],
      "MaxAgeSeconds": 3600
    }
  ]
  ```

  Add `https://nyrven.vercel.app` to `AllowedOrigins` while it serves the frontend directly (confirmed 200, no redirect on 2026-12-30) and is kept in the Worker allowlist. Localhost is for local development only (dev uses the Worker's local signed-storage adapter, not production R2).
- Set Worker secrets `TOOLS_R2_ACCESS_KEY_ID`, `TOOLS_R2_SECRET_ACCESS_KEY`; set vars `TOOLS_R2_ENDPOINT`, `TOOLS_R2_BUCKET=nyrven-tools-temp`, optional `TOOLS_R2_REGION=auto`.
- Add a lifecycle rule deleting objects under `tool-jobs/` after ~2 days so expired temporary inputs/outputs are physically removed (the API expires access after `TOOLS_JOB_TTL_HOURS`, default 24 h, but does not run a storage GC job).

### 7.5 Worker secrets, processor host, catalog, Firestore

1. **Worker secrets**: use `wrangler secret put` for `TOOLS_PROCESSOR_SERVICE_TOKEN` (shared with the processor) and the R2 keys above; `FIREBASE_SERVICE_ACCOUNT_JSON` must be present for Firestore store mode. Keep all secrets exclusively in Cloudflare Worker Secrets / server-side processor environment.
2. **Processor hosting**: deploy the image from `services/tools-processor/Dockerfile` to a container host (Cloud Run / Fly.io / VPS / etc.) with:
   - `WORKER_BASE_URL=https://nyrven-api.nyrplay-app.workers.dev`
   - `TOOLS_PROCESSOR_SERVICE_TOKEN=<same as Worker>`
   - optional `PROCESSOR_ID`, `PROCESSOR_CONCURRENCY`, `PROCESSOR_POLL_INTERVAL_MS`, `PROCESSOR_LOG_LEVEL`.
   - Restrict `/internal/tools/*` by network/Cloudflare Access where available; the service token is still required.
3. **Catalog**: if `app_config/tools_catalog` exists in Firestore, ensure the six Phase 1 slugs **and** the two Phase 2A HEIC slugs (`heic-to-jpg`, `heic-to-png`) are `availability: "AVAILABLE"`, `processingMode: "Server"`, `creditCost: 10`, `xpReward: 5`. An existing entry without `availability` resolves as `COMING_SOON`; if the document is absent, the Worker's single source of truth is the 8-tool contract catalog (all AVAILABLE). Manual Firestore update is required and was not performed by this phase.
4. **Firestore rules**: no change required (default deny covers the new collections). Do not add client read/write access to tool jobs, uploads, queue, idempotency, or user tool state.

## 8. Tests and verification (run 2026-12-30)

| Area | Command | Result |
| --- | --- | --- |
| Contract | `cd packages/tools-contract && npm run build` | pass |
| Worker types | `cd workers/api && npm run typecheck` | pass |
| Worker tests | `cd workers/api && npm test` | **87 passed** (3 files: 41 unit, 39 API, 7 real-processor E2E — 3 Phase 1 + 4 HEIC) |
| Worker dry-run bundle | `cd workers/api && npm run check` | pass (`wrangler deploy --dry-run`; only an outdated-wrangler v3 notice) |
| Processor types/build | `cd services/tools-processor && npm run typecheck && npm run build` | pass |
| Processor tests | `cd services/tools-processor && npm test` | **62 passed** (6 files; includes 15 HEIC tests with real fixtures) |
| Frontend types/build | `cd frontend && npm run typecheck && npm run build` | pass |
| Frontend catalog regression check | temp `tsx` script against `tools.ts` / `toolPresets.ts` / `services/tools.ts` | 120 tools: 60 browser-mode profiles (30 dev-text, 30 image incl. 27 FileConverter + Color Picker + Background Eraser + Image to SVG), 58 engine, 2 hybrid; all six Phase 1 tools map to `engine` with correct accept attributes and valid default + custom 16-key settings |

Worker tests cover: credit deduction/refund (daily-first, overflow, unlimited, refund policy), 16-key settings validation, catalog overrides, transactional store preconditions/conflicts, Firestore REST encode/decode and transaction retries, local storage signing/tamper/expiry, R2 presign/HEAD/delete, CORS origin parsing, auth (missing/invalid token), ownership on every job operation, idempotency replay + cross-user key reuse + key-reuse conflict, upload quotas/expiry/consumption, active job quota, cancel/refund rules, download readiness/expiry, retry/lease expiry finalization, local upload→job→download flow, and real processor E2E through Worker routes (including four HEIC conversion E2Es and HEIC failure/refund E2Es — see `docs/PHASE2A_HEIC.md` section 2).

### Six conversion E2E verification results

Each conversion ran real Sharp fixtures (96×64) through the real processor modules against the Worker in-process and verified: output magic bytes, Sharp metadata format, full raw decode dimensions/channels, decoded dimensions, signed download bytes + filename + MIME, `spend_<jobId>` ledger entry, `completed` activity with XP 5, output queue document removed, and wallet balance decreased by 10.

| Tool | Verified output format | Dimensions | Output size | Balance (from 100) |
| --- | --- | --- | --- | --- |
| `png-to-avif` | `heif` (AVIF) | 96×64 | 1009 B | 90 |
| `jpg-to-avif` | `heif` (AVIF) | 96×64 | 984 B | 80 |
| `avif-to-png` | `png` | 96×64 | 9340 B | 70 |
| `avif-to-jpg` | `jpeg` | 96×64 | 2174 B | 60 |
| `tiff-to-png` | `png` | 96×64 | 10127 B | 50 |
| `tiff-to-jpg` | `jpeg` | 96×64 | 1989 B | 40 |

Additional E2E cases passed:
- Resize + rotate settings (`width: 48, rotate: 90`) → AVIF 48×72.
- Invalid content (JPEG bytes submitted as PNG) → job failed `INVALID_FILE_TYPE`, full daily refund, `refund_<jobId>` ledger entry, `refunded` activity with XP 0, queue cleared, download `409 JOB_NOT_READY`; a subsequent valid job succeeded and left 90 credits from 100.

### Docker status

Docker CLI/Desktop is **not installed on this machine**, so `docker build` / `docker run` for `services/tools-processor/Dockerfile` could not be executed here. The processor was exercised locally via Node/Vitest (including the Worker↔processor HTTP harness). Run the Docker build/run commands in section 6 on a machine with Docker before deploying the container.

## 9. Known limitations

- Not deployed: updated Worker tools routes, the latest Vercel frontend build (the canonical `https://nyrven.web.id` domain is live but still serves the pre-tools build), R2 bucket (`nyrven-tools-temp`; R2 not enabled on the account yet), and processor container host still need the manual configuration in section 7. Local `workers/api/wrangler.toml` still contains the legacy Pages origin pending the tools release update.
- Docker image not built/run locally (no Docker available); container build command is documented but unverified on this machine.
- Local storage mode is in-memory inside a single Worker isolate; objects disappear on restart and are not shared across isolates (dev/test only).
- Single file per job (`maxFiles: 1`); batch conversion for the eight server tools (six Phase 1 + two HEIC) is not supported.
- Only the six Phase 1 tools and two Phase 2A HEIC tools are implemented server-side; all other engine/profile tools return `TOOL_NOT_AVAILABLE`.
- Frontend uses polling (no websocket/push updates) and caps a polling session at 5 minutes; the job continues server-side and pressing Convert resumes monitoring using the stored job ID.
- No background garbage collector in the Worker for R2 objects; configure the bucket lifecycle rule (section 7).
- Presigned R2 `PUT` does not sign `Content-Type`; the processor validates the actual file signature and the Worker verifies stored size via `HEAD`.
- On Vercel, existing relative `/api/auth/*` calls and payments/admin calls do not use `VITE_API_BASE_URL`; payments/admin endpoints are not implemented in the Worker (preview Express `server.js` only). No blanket `/api/*` rewrite has been added (section 7.2).
- The frontend keeps its own copy of tool IDs/settings keys and default catalog values; update `frontend/src/services/tools.ts` and `frontend/src/services/stage3.ts` if the shared contract changes.
- `wrangler` is still on v3 (works; upgrade notice only). Real Firebase token verification in local browser testing requires the Firebase service account in `.dev.vars`.
