# Phase 2D / 2E / 2F / 2G — AI Tools (Background Removal)

Production AI remains **disabled by default**. Do not enable it until the owner has approved:

- provider billing and commercial usage terms (Cloudflare Workers AI + Bria RMBG 3.0),
- the Worker `AI` binding and secrets for the chosen provider,
- the private GPU endpoint for Image Enhancer (see `docs/PHASE2H_IMAGE_ENHANCER.md`),
- the final credit prices shown to users.

Local Color Key on the Background Remover stays offline, browser-only and free of credits.

## Configuration (Worker)

All flags are commented out in `wrangler.toml` and `.dev.vars.example` so an untouched
deployment reports the background-removal capability as `disabled`.

| Variable | Default | Notes |
| --- | --- | --- |
| `TOOLS_AI_BG_REMOVAL_ENABLED` | `false` | Must be `true` to run AI background removal. |
| `TOOLS_AI_BG_REMOVAL_CREDIT_COST` | unset | Positive integer. When unset the capability reason is `pricing_not_configured`. |
| `TOOLS_AI_BG_REMOVAL_PROVIDER_COST_USD` | `0.018` | Internal cost accounting only. |
| `TOOLS_AI_ENHANCE_ENABLED` | `false` | Must be `true` to run AI image enhancement (UI implemented in Phase 2H). |
| `TOOLS_AI_ENHANCE_CREDIT_COST` | unset | Positive integer. |
| `TOOLS_AI_ENHANCE_ENDPOINT` | unset | Private HTTPS endpoint. |
| `TOOLS_AI_ENHANCE_TOKEN` | unset | Secret bearer token for the endpoint. |
| `TOOLS_AI_RATE_LIMIT_MAX` | `10` | Requests per window per user and operation. |
| `TOOLS_AI_RATE_LIMIT_WINDOW_SEC` | `60` | Window length. |
| `TOOLS_AI_PROVIDER_TIMEOUT_SEC` | `60` | Provider call timeout. |

Background removal also needs the Cloudflare Workers AI binding `AI` (`[ai] binding = "AI"`).
Without it the capability reason is `provider_not_configured`.

## API contract

Source of truth: `packages/tools-contract/src/index.ts`. The frontend mirrors the types in
`frontend/src/services/ai.ts` because it does not depend on the workspace package.

### `GET /api/tools/ai/capabilities` (public)

Returns `AiCapabilitiesResponse`:

```json
{
  "ok": true,
  "contractVersion": 1,
  "limits": {
    "maxEdge": 4096,
    "maxPixels": 16000000,
    "maxInputBytes": 26214400,
    "maxOutputBytes": 52428800
  },
  "operations": {
    "backgroundRemoval": {
      "operation": "background-removal",
      "toolId": "background-remover",
      "available": false,
      "reason": "disabled",
      "creditCost": null,
      "model": "bria/rmbg-3.0",
      "inputMimeTypes": ["image/png", "image/jpeg", "image/webp"],
      "outputMimeTypes": ["image/png"],
      "limits": { "...": "same limits" }
    },
    "enhance": { "..." : "..." }
  }
}
```

`reason` is one of `available | disabled | pricing_not_configured | provider_not_configured`.
The frontend additionally derives `provider_unavailable` when the capability request fails and
`unsupported_input` when the selected image violates the returned limits or MIME list.

### `POST /api/tools/ai/background-removal`

- Requires a Firebase bearer token. Guests cannot call AI operations.
- Request body: raw PNG/JPEG/WebP bytes.
- Optional `Idempotency-Key` header. Retries of the same logical request reuse the same key.
- Success: `200` binary PNG with headers exposed by CORS (`AI_EXPOSED_HEADERS`):
  `X-Nyrven-Operation`, `X-Nyrven-Model`, `X-Nyrven-Input-Width`, `X-Nyrven-Input-Height`,
  `X-Nyrven-Output-Width`, `X-Nyrven-Output-Height`, `X-Nyrven-Output-Format`,
  `X-Nyrven-Credit-Cost`, `X-Nyrven-Credits-Charged`, `X-Nyrven-Wallet-Source`,
  `X-Nyrven-Credit-State`, `X-Nyrven-Operation-Id`, `X-Nyrven-Replayed`, `X-Nyrven-Tiled`,
  plus `X-Request-Id`, `Content-Type`, `Content-Length`, `Content-Disposition`,
  `Cache-Control: no-store`.
- Errors: JSON `{ ok: false, error: { code, message }, requestId }`.
  Provider failures (`AI_PROVIDER_TIMEOUT` 504, `AI_PROVIDER_FAILED` 502, `INTERNAL_ERROR` 500)
  are retryable and credits are refunded automatically. `AI_REQUEST_IN_PROGRESS` (409) means the
  same idempotency key is still running; retry with the same key.

### `POST /api/tools/ai/enhance`

Same transport rules, with query parameters `scale`, `imageType`, `outputFormat`. The frontend
client (`requestEnhance`) and the real Image Enhancer workspace are implemented in Phase 2H; see
`docs/PHASE2H_IMAGE_ENHANCER.md` for the approved model matrix, gating, consent, preflight and
output verification rules.

## Frontend behaviour

- **Engine selector**: Background Remover offers Local Color Key (default, offline, free) and
  AI Background Removal. The local workspace stays mounted when switching so its state survives.
- **Gating**: AI actions stay disabled unless the capability is `available`, the user is signed
  in, consent is recorded and the selected input passes local validation. Each unavailable reason
  has its own message; no fake output or credits are simulated.
- **Consent**: a one-time disclosure is persisted in browser storage
  (`AI_CONSENT_STORAGE_KEY`, versioned per operation) and can be withdrawn. It explains that Local
  Color Key stays local while AI sends the working PNG to the NYRVEN backend and the configured
  inference provider.
- **Idempotency**: the client fingerprints the encoded PNG (`WxH:sha256`) and reuses the previous
  key while the outcome is `unknown` or `in_progress`. A fresh key is generated only after a
  settled or failed outcome, or when the input changes. Cancelling keeps the key reusable.
- **Mask editing**: after success the returned PNG becomes the working cutout. Original pixels,
  untouched provider alpha and manual erase/restore edits are kept separately; feather and
  background replacement are derived preview/export steps. Export supports PNG/WebP.
- **Wallet**: after a successful or failed charged request the client calls `reloadAccountData`
  to read the authoritative wallet fields from `users/{uid}`.

## Testing

- Worker tests: `workers/api/test/ai.api.test.ts` and `workers/api/test/ai-enhance.api.test.ts`
  (mocked providers only; no real provider inference).
- Frontend tests: `frontend/tests/background-tools/ai.test.ts`,
  `frontend/tests/background-tools/enhance.test.ts`, and the Phase 2C `cutout.test.ts`
  regression suite.
- No real provider inference has been verified. Production AI remains disabled.
