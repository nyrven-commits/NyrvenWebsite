import { createApp } from './app';
import type { Env } from './types/env';

/**
 * NYRVEN API — Cloudflare Workers public control plane.
 *
 * Routes:
 * - `GET /api/health`
 * - `/api/auth/*` (OTP, recovery)
 * - `/api/media/*` (ImageKit upload signing and private downloads)
 * - `/api/tools/*` (tools platform public API + dev-only signed local storage)
 * - `/internal/tools/*` (service-token authenticated processor callbacks)
 */
const app = createApp();

export default app satisfies ExportedHandler<Env>;
