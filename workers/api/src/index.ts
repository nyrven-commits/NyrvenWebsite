import { handlePreflight, resolveCorsOrigin } from './middleware/cors';
import { handleAuthRoutes } from './routes/auth';
import { handleMediaRoutes } from './routes/media';
import type { Env } from './types/env';
import {
  getRequestId,
  internalErrorResponse,
  jsonResponse,
  methodNotAllowedResponse,
  notFoundResponse,
} from './utils/response';

/**
 * NYRVEN API — Cloudflare Workers Module (Phase 1 Scaffold)
 *
 * Phase 1 exposes ONLY `GET /api/health`, strict CORS driven by `ALLOWED_ORIGINS`,
 * and safe JSON 404/405/500 responses with `requestId`.
 *
 * Later phases will attach:
 * - Firebase Auth ID token verification (Web Crypto / REST — no Node `firebase-admin`)
 * - Firestore authoritative data & immutable credit ledger endpoints
 * - ImageKit upload auth:
 *     - `/avatar` for transformed profile avatars
 *     - `/reportbug` for Report Bug screenshots (MUST use `isPrivateFile: true`
 *       and serve via Worker-signed URLs for authorized Admins only)
 * - BuatQris webhook verification & idempotent payment reconciliation
 * - Google Apps Script Web App email/OTP dispatch via Worker secrets
 */
export default {
  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const requestId = getRequestId(request);
    const { allowedOrigin } = resolveCorsOrigin(request, env);

    try {
      const preflight = handlePreflight(request, env, requestId);
      if (preflight) {
        return preflight;
      }

      const url = new URL(request.url);
      const pathname =
        url.pathname.length > 1 && url.pathname.endsWith('/')
          ? url.pathname.slice(0, -1)
          : url.pathname;

      if (pathname === '/api/health') {
        if (request.method !== 'GET') {
          return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
        }

        return jsonResponse(
          {
            ok: true,
            service: 'nyrven-api',
            env: env.APP_ENV || 'development',
            timestamp: new Date().toISOString(),
          },
          200,
          requestId,
          allowedOrigin
        );
      }

      if (pathname.startsWith('/api/auth/')) {
        const authResponse = await handleAuthRoutes(
          request,
          env,
          pathname,
          requestId,
          allowedOrigin
        );
        if (authResponse) {
          return authResponse;
        }
      }

      if (pathname.startsWith('/api/media/')) {
        const mediaResponse = await handleMediaRoutes(
          request,
          env,
          pathname,
          requestId,
          allowedOrigin
        );
        if (mediaResponse) {
          return mediaResponse;
        }
      }

      return notFoundResponse(requestId, allowedOrigin);
    } catch {
      return internalErrorResponse(requestId, allowedOrigin);
    }
  },

  // Placeholder for future scheduled daily reset cohort triggers (Credits/Reset phase).
  // Remember: Cloudflare Cron Triggers always execute in UTC.
  // Reference: 00:00 UTC = 07:00 WIB (Asia/Jakarta, UTC+7).
  //
  // async scheduled(
  //   _event: ScheduledEvent,
  //   _env: Env,
  //   _ctx: ExecutionContext
  // ): Promise<void> {
  //   // Convert UTC scheduledTime to Asia/Jakarta (WIB) cohort bucket before processing.
  // },
} satisfies ExportedHandler<Env>;
