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

  // Tools platform variables (see wrangler.toml and docs/PHASE1_TOOLS.md)
  TOOLS_STORAGE_MODE?: string;
  TOOLS_STORE_MODE?: string;
  TOOLS_R2_ENDPOINT?: string;
  TOOLS_R2_BUCKET?: string;
  TOOLS_R2_REGION?: string;
  TOOLS_UPLOAD_TTL_SEC?: string;
  TOOLS_DOWNLOAD_TTL_SEC?: string;
  TOOLS_JOB_TTL_HOURS?: string;
  TOOLS_PROCESSOR_LEASE_SEC?: string;
  TOOLS_ALLOW_GUESTS?: string;
  TOOLS_PUBLIC_BASE_URL?: string;
  // AI tools (disabled by default; see docs/PHASE2D_2E_AI_TOOLS.md)
  TOOLS_AI_BG_REMOVAL_ENABLED?: string;
  TOOLS_AI_BG_REMOVAL_CREDIT_COST?: string;
  TOOLS_AI_BG_REMOVAL_PROVIDER_COST_USD?: string;
  TOOLS_AI_ENHANCE_ENABLED?: string;
  TOOLS_AI_ENHANCE_CREDIT_COST?: string;
  TOOLS_AI_ENHANCE_PROVIDER_COST_USD?: string;
  TOOLS_AI_RATE_LIMIT_MAX?: string;
  TOOLS_AI_RATE_LIMIT_WINDOW_SEC?: string;
  TOOLS_AI_PROVIDER_TIMEOUT_SEC?: string;
  TOOLS_AI_ENHANCE_ENDPOINT?: string;
  TOOLS_AI_ENHANCE_TILE_SIZE?: string;
  TOOLS_AI_ENHANCE_TILE_OVERLAP?: string;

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
  TOOLS_R2_ACCESS_KEY_ID?: string;
  TOOLS_R2_SECRET_ACCESS_KEY?: string;
  TOOLS_PROCESSOR_SERVICE_TOKEN?: string;
  TOOLS_LOCAL_STORAGE_SECRET?: string;
  TOOLS_AI_ENHANCE_TOKEN?: string;

  // Cloudflare Workers AI binding (`env.AI.run(...)`), used for Bria RMBG 3.0 only.
  AI?: WorkersAiBinding;
}

export interface WorkersAiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}
