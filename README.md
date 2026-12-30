# NYRVEN Website

Monorepo for the NYRVEN web app (React 19 + Vite 6 SPA) and its Cloudflare Worker API.

Deployment status (2026-12-30): the production frontend is **live on Vercel** at the canonical domain `https://nyrven.web.id` (`Server: Vercel`; `https://nyrven.vercel.app` also serves directly). The live frontend is still the pre-Phase-2A build. The deployed Worker `https://nyrven-api.nyrplay-app.workers.dev` is still the pre-tools build (`/api/health` is live; `/api/tools` is 404), and R2 (`nyrven-tools-temp`), the processor host, the Worker tools deploy, and the updated frontend have **not** been deployed yet. Cloudflare Pages is legacy/preview only and is not the production frontend.

## Repository layout

| Path | What it is |
| --- | --- |
| `frontend/` | React 19 + Vite 6 SPA (Vercel, live at `https://nyrven.web.id`). Useful Tools workspaces, auth, credits UI, admin, shared UI components. |
| `workers/api/` | Cloudflare Worker API — the only public API/control plane (auth, credits, media, Phase 1 + Phase 2A tools). Deployed Worker is currently a pre-tools version. |
| `services/tools-processor/` | Containerized image processor (Node 22 + TypeScript + Sharp + `heic-decode`/`libheif-js` WASM), pull-based via internal Worker endpoints. |
| `packages/tools-contract/` | Shared tool definitions (8 server tools), `ImageSettings` validation, limits, error codes between Worker and processor. |
| `docs/` | Architecture and implementation notes: `docs/BACKEND_INTEGRATION_REPORT.md`, `docs/PHASE1_TOOLS.md`, `docs/PHASE2A_HEIC.md`. |
| `server.js` | Local preview wrapper for `frontend/dist` only (not the production backend). |

## Useful Tools implemented server-side

Eight real server conversions are implemented end to end (authenticated users only, 10 credits / 5 XP each):

- Phase 1: `png-to-avif`, `jpg-to-avif`, `avif-to-png`, `avif-to-jpg`, `tiff-to-png`, `tiff-to-jpg`
- Phase 2A (HEIC): `heic-to-jpg`, `heic-to-png` — real HEIC/HEIF validation, isolated libheif WASM decode with `heic-decode`, Sharp transforms/encoding, JPEG background flattening and PNG alpha preservation, 50 MB / 50 MP / 45 s limits.

Flow: browser → Worker upload session → direct signed upload to private R2 (local signed storage in dev) → Worker job with server-side credit reservation + idempotency → processor claim/transform/verify/complete → signed download. Other engine-profile tools return `TOOL_NOT_AVAILABLE` and never create fake downloads; browser-local tools are unchanged.

Phase 2A also includes an independent favicon repair (valid multi-resolution `/favicon.ico` + PNG 16/32/48/256 + 180×180 Apple touch icon derived from the official NYRVEN logo) and a shared portal-based NYRVEN dropdown (`NyrvenSelect`) with full keyboard/ARIA support. These frontend changes and the HEIC tools are **not yet live** on Vercel.

Documentation:
- **[docs/PHASE1_TOOLS.md](docs/PHASE1_TOOLS.md)** — shared platform API, data model, configuration checklist, Phase 1 conversion verification.
- **[docs/PHASE2A_HEIC.md](docs/PHASE2A_HEIC.md)** — HEIC engine evaluation/license, security pipeline, real fixtures/results, favicon/dropdown verification, remaining manual configuration.
- **[docs/BACKEND_INTEGRATION_REPORT.md](docs/BACKEND_INTEGRATION_REPORT.md)** — architecture background.

## Local startup (bundled server tools)

Run from the repository root in separate terminals:

```powershell
# 1. Shared contract (once, and after contract changes)
cd packages\tools-contract
npm install
npm run build

# 2. Worker API — fill workers\api\.dev.vars first (see workers\api\.dev.vars.example)
cd workers\api
npm install
npm run dev                     # http://127.0.0.1:8787

# 3. Tools processor (needs WORKER_BASE_URL + matching TOOLS_PROCESSOR_SERVICE_TOKEN)
cd services\tools-processor
npm install
$env:WORKER_BASE_URL = "http://127.0.0.1:8787"
$env:TOOLS_PROCESSOR_SERVICE_TOKEN = "<same token as Worker>"
npm run dev                     # health on http://127.0.0.1:8080

# 4. Frontend — frontend\.env.local: VITE_API_BASE_URL=http://127.0.0.1:8787 + VITE_FIREBASE_* values
cd frontend
npm install
npm run dev                     # http://localhost:5173

# 5. Optional container path (requires Docker; build context = repo root)
docker build -f services/tools-processor/Dockerfile -t nyrven-tools-processor .
docker run --rm -p 8080:8080 --env-file services/tools-processor/.env nyrven-tools-processor
```

Key local requirements:

- `workers/api/.dev.vars` must set `APP_ENV=development` (overrides `wrangler.toml`'s production default), `ALLOWED_ORIGINS=http://localhost:5173`, `TOOLS_STORAGE_MODE=local` (dev only), `TOOLS_STORE_MODE=firestore` with `FIREBASE_SERVICE_ACCOUNT_JSON` for real browser sign-ins, and `TOOLS_PROCESSOR_SERVICE_TOKEN`.
- Frontend tool pages live at `http://localhost:5173/tools/<slug>` (for example `/tools/png-to-avif` or `/tools/heic-to-jpg`).
- Processor HEIC decode needs no extra system libraries (pure npm `heic-decode@2.1.0` + `libheif-js@1.23.7`); `pillow-heif` is only needed to regenerate test fixtures.
- Production requires R2 + Firestore; local storage and memory store are rejected when `APP_ENV=production`.

## Tests

```powershell
cd packages\tools-contract && npm run build
cd workers\api && npm run typecheck && npm test && npm run check
cd services\tools-processor && npm run typecheck && npm run build && npm test
cd frontend && npm run typecheck && npm run build
```

Current local results (2026-12-30): Worker **87/87** tests pass (including real HEIC Worker↔processor E2E), processor **62/62** tests pass (including 15 HEIC tests with real fixtures), contract/Worker/processor/frontend typechecks and builds pass, Worker `wrangler deploy --dry-run` passes. Docker build/run and production deployment were not executed on this machine.

## Before any deploy

- **Updated frontend:** deploy the current `frontend/` build to Vercel so the new favicon and `/tools/heic-to-jpg`/`/tools/heic-to-png` workspaces go live at `https://nyrven.web.id`. Only public `VITE_*` values belong in Vercel env (`VITE_API_BASE_URL=https://nyrven-api.nyrplay-app.workers.dev` + Firebase/ImageKit public config); never put Worker/processor/R2 secrets in Vercel.
- **Worker config:** local `workers/api/wrangler.toml` still has the legacy `ALLOWED_ORIGINS = "https://nyrven-web.pages.dev,https://nyrven.vercel.app"`. Before deploying tools, set it to `https://nyrven.web.id` (remove legacy Pages; `https://nyrven.vercel.app` may be included since it serves directly), configure Worker secrets (`TOOLS_PROCESSOR_SERVICE_TOKEN`, `TOOLS_R2_ACCESS_KEY_ID`, `TOOLS_R2_SECRET_ACCESS_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`) and R2 vars, then deploy and verify CORS preflight — see `docs/PHASE1_TOOLS.md` section 7.
- **R2:** R2 is not enabled on the Cloudflare account yet (CLI check returned code 10042) and the private bucket `nyrven-tools-temp` has not been created. Create it with the scoped token, CORS for `https://nyrven.web.id` (+ optional direct-serving `https://nyrven.vercel.app`) and lifecycle expiry.
- **Processor host and container:** build/run `services/tools-processor/Dockerfile` on a real Docker/Linux host, set `WORKER_BASE_URL` + the shared service token, and run one real HEIC job through it before enabling production traffic.
- **Firestore catalog:** if `app_config/tools_catalog` exists, manually set the `heic-to-jpg` / `heic-to-png` entries to `availability: "AVAILABLE"`, `processingMode: "Server"`, `creditCost: 10`, `xpReward: 5` (and keep Phase 1 entries consistent). The Worker fallback catalog already returns all 8 tools as available when entries are absent; entries present without `availability` resolve as `COMING_SOON`.
- **Do not add a blanket Vercel `/api/*` rewrite:** audit found 4 auth calls and 8 payments/admin calls using relative `/api/...`; the payments/admin endpoints do not exist in the Worker (only the local preview `server.js`). See `docs/PHASE1_TOOLS.md` section 7.2.
- Do not add client Firestore rules access for `tool_jobs`, `tool_uploads`, `tool_queue`, `tool_idempotency`, or `tool_user_state`; the default-deny rules already block them.
