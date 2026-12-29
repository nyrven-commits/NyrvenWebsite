/**
 * Typed Cloudflare Worker environment bindings for NYRVEN API.
 * Non-secret vars are configured in `wrangler.toml [vars]`.
 * Secrets are configured via `.dev.vars` locally or `wrangler secret put <NAME>` in production.
 */
export interface Env {
  // Non-secret runtime variables ([vars])
  APP_ENV?: string;
  ALLOWED_ORIGINS?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  BQ_API_URL?: string;
  BQ_QRIS_METHOD?: string;
  RESET_TIMEZONE?: string;
  RESET_COHORT_INTERVAL_MIN?: string;

  // Secret bindings (never expose to client or commit to repo)
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  OTP_HMAC_SECRET?: string;
  BQ_ACCOUNT_ID?: string;
  BQ_SECRET_TOKEN?: string;
  BQ_WEBHOOK_SECRET?: string;
  IMAGEKIT_PRIVATE_KEY?: string;
  IMAGEKIT_PUBLIC_KEY?: string;
  IMAGEKIT_URL_ENDPOINT?: string;
  GAS_EMAIL_WEBHOOK_URL?: string;
  GAS_EMAIL_SECRET?: string;
  GUEST_SESSION_SECRET?: string;
  IP_HASH_SALT?: string;
}
