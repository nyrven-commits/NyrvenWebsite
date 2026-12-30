/**
 * Local / AI Studio preview wrapper ONLY.
 *
 * This Express server exists solely to preview the decoupled `frontend/dist/`
 * React SPA alongside the preserved Design Reference Library (`/library`, `/refs`)
 * and preview auth cooldown enforcement endpoints on port 3000 inside AI Studio.
 * Production APIs live in `workers/api/` (Cloudflare Workers).
 */
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

const FRONTEND_DIST_DIR = path.join(__dirname, 'frontend', 'dist');
const FRONTEND_INDEX_HTML = path.join(FRONTEND_DIST_DIR, 'index.html');
const LEGACY_LIBRARY_HTML = path.join(__dirname, 'index.html');
const LEGACY_PUBLIC_ASSETS_DIR = path.join(__dirname, 'public', 'assets');
const REFS_DIR = path.join(__dirname, 'refs');
const FIREBASE_CONFIG_PATH = path.join(__dirname, 'firebase-applet-config.json');

const AUTH_COOLDOWN_SECONDS = 1200; // 20 minutes strict cooldown
const OTP_EXPIRY_SECONDS = 300;
const MAX_OTP_ATTEMPTS = 5;

let previewProjectId = process.env.FIREBASE_PROJECT_ID || '';
let previewDatabaseId = process.env.FIREBASE_DATABASE_ID || '(default)';
if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
  try {
    const parsedCfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    if (!previewProjectId) previewProjectId = parsedCfg.projectId || '';
    if (!process.env.FIREBASE_DATABASE_ID && parsedCfg.firestoreDatabaseId) {
      previewDatabaseId = parsedCfg.firestoreDatabaseId;
    }
  } catch {
    // keep fallbacks
  }
}

const previewOtpSecret =
  process.env.OTP_HMAC_SECRET ||
  process.env.GUEST_SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

const previewChallengeStore = new Map();
const previewPaymentStore = new Map();
const previewCreateRateStore = new Map();
const previewAuthIpRateStore = new Map();
const previewWebhookLogs = [];
const MAX_WEBHOOK_LOGS = 100;
let previewJwksCache = null;

function checkAuthIpRateLimit(req, bucket, maxPerWindow = 20, windowMs = 10 * 60 * 1000) {
  const nowMs = Date.now();
  const key = `${bucket}:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
  const prev = previewAuthIpRateStore.get(key) || [];
  const active = prev.filter((ts) => nowMs - ts < windowMs);
  if (active.length >= maxPerWindow) {
    const retryAfterSeconds = Math.max(1, Math.ceil((active[0] + windowMs - nowMs) / 1000));
    previewAuthIpRateStore.set(key, active);
    return { allowed: false, retryAfterSeconds };
  }
  active.push(nowMs);
  previewAuthIpRateStore.set(key, active);
  return { allowed: true, retryAfterSeconds: 0 };
}

let runtimePricingConfig = {
  packages: [
    {
      id: 'starter',
      name: 'Starter Pack',
      credits: 500,
      bonusCredits: 0,
      priceIdr: 2500,
      tagline: 'Quick single-session reserve for occasional runs.',
      unitLabel: 'Rp5.00 / credit',
      enabled: true,
      featured: false,
      badge: '',
    },
    {
      id: 'basic',
      name: 'Basic Pack',
      credits: 1000,
      bonusCredits: 0,
      priceIdr: 5000,
      tagline: 'Steady everyday backup when daily allowance dips.',
      unitLabel: 'Rp5.00 / credit',
      enabled: true,
      featured: false,
      badge: '',
    },
    {
      id: 'plus',
      name: 'Plus Pack',
      credits: 5500,
      bonusCredits: 500,
      priceIdr: 25000,
      tagline: 'Includes +500 bonus permanent credits.',
      unitLabel: '~Rp4.55 / credit',
      enabled: true,
      featured: true,
      badge: 'POPULAR',
    },
    {
      id: 'pro',
      name: 'Pro Pack',
      credits: 10000,
      bonusCredits: 1000,
      priceIdr: 45000,
      tagline: '10% effective discount for heavy batch workflows.',
      unitLabel: 'Rp4.50 / credit',
      enabled: true,
      featured: false,
      badge: 'BEST VALUE',
    },
  ],
  custom: {
    enabled: true,
    minCredits: 500,
    maxCredits: 200000,
    step: 100,
    rateIdrPerCredit: 5,
  },
  xpPer1000Idr: 1,
};

const QRIS_ORDER_TTL_MS = 15 * 60 * 1000;
const QRIS_STATUS_COOLDOWN_MS = 20 * 1000;
const QRIS_CREATE_RATE_WINDOW_MS = 60 * 1000;
const QRIS_CREATE_RATE_MAX = 60;

function hasBuatQrisConfig() {
  return Boolean(process.env.BQ_ACCOUNT_ID && process.env.BQ_SECRET_TOKEN);
}

function getBuatQrisBaseUrl() {
  return (process.env.BQ_API_URL || 'https://api.buatqris.site').replace(/\/+$/, '');
}

function computeXpForIdr(amountIdr) {
  return Math.max(0, Math.floor((Number(amountIdr) / 1000) * (runtimePricingConfig.xpPer1000Idr || 1)));
}

function checkCreatePaymentRateLimit(uid) {
  const nowMs = Date.now();
  const prev = previewCreateRateStore.get(uid) || [];
  const active = prev.filter((ts) => nowMs - ts < QRIS_CREATE_RATE_WINDOW_MS);
  if (active.length >= QRIS_CREATE_RATE_MAX) {
    const oldest = active[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + QRIS_CREATE_RATE_WINDOW_MS - nowMs) / 1000));
    previewCreateRateStore.set(uid, active);
    return { allowed: false, retryAfterSeconds };
  }
  active.push(nowMs);
  previewCreateRateStore.set(uid, active);
  return { allowed: true, retryAfterSeconds: 0 };
}

function generateOrderIds() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return {
    orderId: `ORD-${stamp}-${rand}`,
    invoiceId: `INV-${stamp}-${rand}`,
    transactionId: `TX-${stamp}-${rand}`,
  };
}

function formatOrderDto(order) {
  return {
    orderId: order.orderId,
    transactionId: order.transactionId,
    invoiceId: order.invoiceId,
    packageId: order.packageId,
    packageName: order.packageName,
    credits: order.credits,
    bonusCredits: order.bonusCredits || 0,
    baseAmountIdr: order.baseAmountIdr,
    feeAmountIdr: order.feeAmountIdr || 0,
    totalAmountIdr: order.totalAmountIdr,
    xpEarned: order.xpEarned || 0,
    qrUrl: order.qrUrl || null,
    qrisImage: order.qrisImage || null,
    qrisString: order.qrisString || null,
    paymentUrl: order.paymentUrl || null,
    status: order.status,
    providerMode: order.providerMode,
    createdAt: new Date(order.createdAtMs).toISOString(),
    expiresAt: new Date(order.expiresAtMs).toISOString(),
    paidAt: order.paidAtMs ? new Date(order.paidAtMs).toISOString() : null,
  };
}

function resolvePurchaseAuthoritative(body) {
  const rawPkgId = typeof body?.packageId === 'string' ? body.packageId.trim().toLowerCase() : '';
  const pkg = runtimePricingConfig.packages.find((p) => p.id.toLowerCase() === rawPkgId && p.enabled !== false);
  if (pkg) {
    return {
      ok: true,
      packageId: pkg.id,
      packageName: pkg.name,
      credits: pkg.credits,
      bonusCredits: pkg.bonusCredits || 0,
      baseAmountIdr: pkg.priceIdr,
    };
  }
  if (rawPkgId === 'custom') {
    if (runtimePricingConfig.custom.enabled === false) {
      return {
        ok: false,
        code: 'CUSTOM_DISABLED',
        message: 'Custom credit top-up is temporarily paused by administrator.',
      };
    }
    const rawCredits = Number(body?.credits);
    const minC = runtimePricingConfig.custom.minCredits;
    const maxC = runtimePricingConfig.custom.maxCredits;
    const rate = runtimePricingConfig.custom.rateIdrPerCredit;
    if (!Number.isInteger(rawCredits)) {
      return {
        ok: false,
        code: 'INVALID_CUSTOM_CREDITS',
        message: 'Custom credits must be a whole integer.',
      };
    }
    if (rawCredits < minC || rawCredits > maxC) {
      return {
        ok: false,
        code: 'OUT_OF_RANGE_CREDITS',
        message: `Custom credits must be between ${minC.toLocaleString()} and ${maxC.toLocaleString()} CR.`,
      };
    }
    return {
      ok: true,
      packageId: 'custom',
      packageName: `Custom (${rawCredits.toLocaleString()} CR)`,
      credits: rawCredits,
      bonusCredits: 0,
      baseAmountIdr: rawCredits * rate,
    };
  }
  return {
    ok: false,
    code: 'INVALID_PACKAGE',
    message: 'Unknown or disabled credit package selected.',
  };
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return 'your email';
  const [local, domain] = email.split('@');
  const prefix = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
  return `${prefix}*****@${domain}`;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hmacSha256Hex(secret, value) {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function generateOtp() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

async function fetchPreviewJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && previewJwksCache && previewJwksCache.expiresAtMs > now) {
    return previewJwksCache.keys;
  }
  const res = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) throw new Error('Unable to fetch JWKS');
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;
  const body = await res.json();
  const keys = Array.isArray(body.keys) ? body.keys : [];
  previewJwksCache = { keys, expiresAtMs: now + Math.max(60_000, maxAgeMs) };
  return keys;
}

async function verifyBearerUser(req) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || !header.kid || !claims.sub) return null;
    if (!claims.exp || claims.exp <= nowSec) return null;
    if (claims.iat && claims.iat > nowSec + 300) return null;
    if (!previewProjectId) return null;
    if (claims.aud !== previewProjectId) return null;
    if (claims.iss !== `https://securetoken.google.com/${previewProjectId}`) return null;
    let keys = await fetchPreviewJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await fetchPreviewJwks(true);
      jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) return null;

    const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const isVerified = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], 'base64url')
    );
    if (!isVerified) return null;

    return {
      uid: claims.sub,
      email: claims.email || '',
      emailVerified: claims.email_verified === true,
      displayName: claims.name || '',
    };
  } catch {
    return null;
  }
}

async function verifyAdminCaller(req) {
  const user = await verifyBearerUser(req);
  if (!user) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authentication required for admin control endpoints.',
    };
  }
  if (user.email.toLowerCase() === 'nyrven.project@gmail.com' && user.emailVerified) {
    return { ok: true, user };
  }
  if (previewProjectId) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(previewProjectId)}/databases/${encodeURIComponent(previewDatabaseId)}/documents/users/${encodeURIComponent(user.uid)}`;
      const docRes = await fetch(url, {
        headers: { Authorization: req.headers.authorization || '' },
      });
      if (docRes.ok) {
        const docJson = await docRes.json();
        const role = docJson?.fields?.role?.stringValue;
        const status = docJson?.fields?.status?.stringValue;
        if (role === 'admin' && status === 'active') {
          return { ok: true, user };
        }
      }
    } catch {
      // fall through to 403
    }
  }
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    message: 'Tier 10 Admin privileges required for this operation.',
  };
}

function sanitizeWebhookPayload(rawPayload) {
  if (!rawPayload || typeof rawPayload !== 'object') return {};
  const SENSITIVE_KEYS = new Set([
    'secret_token',
    'secret',
    'webhook_secret',
    'signature',
    'account_id',
    'token',
    'api_key',
    'authorization',
  ]);
  const clean = {};
  for (const [k, v] of Object.entries(rawPayload)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeWebhookPayload(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function recordWebhookEvent(entry) {
  previewWebhookLogs.unshift(entry);
  if (previewWebhookLogs.length > MAX_WEBHOOK_LOGS) {
    previewWebhookLogs.length = MAX_WEBHOOK_LOGS;
  }
}

async function dispatchWebhook(toEmail, subject, text, html) {
  const url = process.env.GAS_EMAIL_WEBHOOK_URL;
  const secret = process.env.GAS_EMAIL_SECRET;
  if (!url || !secret) return 'firebase_link_fallback';
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nyrven-Email-Secret': secret,
      },
      body: JSON.stringify({ secret, to: toEmail, subject, text, html }),
    });
    if (res.ok) return 'gas_webhook';
  } catch {
    // Fall back safely when webhook is not reachable
  }
  return 'firebase_link_fallback';
}

app.use(
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(
  express.urlencoded({
    extended: false,
    limit: '32kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// 0. Preview API routes for health & strict 20-minute auth cooldown enforcement.
app.get('/api/health', (_req, res) =>
  res.json({ ok: true, service: 'nyrven-preview-api', timestamp: new Date().toISOString() })
);

app.get('/api/auth/otp/status', async (req, res) => {
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing Bearer token.' },
    });
  }
  const nowMs = Date.now();
  const record = previewChallengeStore.get(`verify_${user.uid}`) || null;
  const retryAfterSeconds = record
    ? Math.max(0, Math.ceil((record.cooldownUntilMs - nowMs) / 1000))
    : 0;

  return res.json({
    ok: true,
    retryAfterSeconds,
    nextAllowedAt:
      record && retryAfterSeconds > 0 ? new Date(record.cooldownUntilMs).toISOString() : null,
    hasActiveChallenge: Boolean(record && !record.consumedAtMs && record.expiresAtMs > nowMs),
    expiresAt:
      record && record.expiresAtMs > nowMs ? new Date(record.expiresAtMs).toISOString() : null,
  });
});

app.post('/api/auth/otp/send', async (req, res) => {
  const ipRl = checkAuthIpRateLimit(req, 'otp_send', 15);
  if (!ipRl.allowed) {
    return res
      .status(429)
      .set('Retry-After', String(ipRl.retryAfterSeconds))
      .json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many verification requests. Please try again later.' },
      });
  }
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing Bearer token.' },
    });
  }
  if (!user.email) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_USER', message: 'Account does not have an email address.' },
    });
  }

  const nowMs = Date.now();
  const challengeId = `verify_${user.uid}`;
  const existing = previewChallengeStore.get(challengeId);
  const remaining = existing
    ? Math.max(0, Math.ceil((existing.cooldownUntilMs - nowMs) / 1000))
    : 0;

  if (remaining > 0 && existing) {
    const mins = Math.ceil(remaining / 60);
    return res
      .status(429)
      .set('Retry-After', String(remaining))
      .json({
        ok: false,
        error: {
          code: 'COOLDOWN_ACTIVE',
          message: `Please wait ${mins} minute${mins === 1 ? '' : 's'} before requesting a new code.`,
        },
        retryAfterSeconds: remaining,
        nextAllowedAt: new Date(existing.cooldownUntilMs).toISOString(),
      });
  }

  const otp = generateOtp();
  const expiresAtMs = nowMs + OTP_EXPIRY_SECONDS * 1000;
  const cooldownUntilMs = nowMs + AUTH_COOLDOWN_SECONDS * 1000;

  previewChallengeStore.set(challengeId, {
    id: challengeId,
    otpHash: hmacSha256Hex(previewOtpSecret, `${challengeId}:${otp}`),
    attempts: 0,
    maxAttempts: MAX_OTP_ATTEMPTS,
    expiresAtMs,
    cooldownUntilMs,
    consumedAtMs: null,
  });

  const maskedEmail = maskEmail(user.email);
  const delivery = await dispatchWebhook(
    user.email,
    `[NYRVEN] Verification Code: ${otp}`,
    `Your NYRVEN verification code is ${otp}. Expires in 5 minutes.`,
    `<p>Your NYRVEN verification code is <strong>${otp}</strong>. Expires in 5 minutes.</p>`
  );

  return res.json({
    ok: true,
    delivery,
    maskedEmail,
    expiresAt: new Date(expiresAtMs).toISOString(),
    retryAfterSeconds: AUTH_COOLDOWN_SECONDS,
    nextAllowedAt: new Date(cooldownUntilMs).toISOString(),
  });
});

app.post('/api/auth/otp/verify', async (req, res) => {
  const ipRl = checkAuthIpRateLimit(req, 'otp_verify', 25);
  if (!ipRl.allowed) {
    return res
      .status(429)
      .set('Retry-After', String(ipRl.retryAfterSeconds))
      .json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many verification attempts. Please try again later.' },
      });
  }
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Invalid or missing Bearer token.' },
    });
  }

  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  if (!/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_OTP_FORMAT', message: 'Verification code must be 6 digits.' },
    });
  }

  const challengeId = `verify_${user.uid}`;
  const existing = previewChallengeStore.get(challengeId);
  if (!existing) {
    return res.status(404).json({
      ok: false,
      error: {
        code: 'CHALLENGE_NOT_FOUND',
        message: 'No active verification code challenge found.',
      },
    });
  }

  const nowMs = Date.now();
  if (existing.consumedAtMs) {
    return res.status(409).json({
      ok: false,
      error: { code: 'CHALLENGE_ALREADY_USED', message: 'This verification code has already been used.' },
    });
  }
  if (nowMs > existing.expiresAtMs) {
    return res.status(410).json({
      ok: false,
      error: { code: 'OTP_EXPIRED', message: 'Verification code has expired.' },
    });
  }
  if (existing.attempts >= existing.maxAttempts) {
    return res.status(429).json({
      ok: false,
      error: { code: 'TOO_MANY_ATTEMPTS', message: 'Maximum verification attempts exceeded.' },
    });
  }

  const candidateHex = hmacSha256Hex(previewOtpSecret, `${challengeId}:${otp}`);
  const match = crypto.timingSafeEqual(
    Buffer.from(candidateHex, 'hex'),
    Buffer.from(existing.otpHash, 'hex')
  );
  if (!match) {
    existing.attempts += 1;
    previewChallengeStore.set(challengeId, existing);
    const remainingAttempts = Math.max(0, existing.maxAttempts - existing.attempts);
    return res.status(400).json({
      ok: false,
      error: {
        code: 'INVALID_OTP',
        message: `Incorrect verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
      },
      remainingAttempts,
    });
  }

  existing.consumedAtMs = nowMs;
  previewChallengeStore.set(challengeId, existing);
  return res.json({ ok: true, verified: true });
});

app.post('/api/auth/recovery/send', async (req, res) => {
  const ipRl = checkAuthIpRateLimit(req, 'recovery_send', 10);
  if (!ipRl.allowed) {
    return res
      .status(429)
      .set('Retry-After', String(ipRl.retryAfterSeconds))
      .json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many recovery requests. Please try again later.' },
      });
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_EMAIL', message: 'Please enter a valid email address.' },
    });
  }

  const nowMs = Date.now();
  const challengeId = `recovery_${sha256Hex(email).slice(0, 40)}`;
  const existing = previewChallengeStore.get(challengeId);
  const remaining = existing
    ? Math.max(0, Math.ceil((existing.cooldownUntilMs - nowMs) / 1000))
    : 0;

  if (remaining > 0 && existing) {
    const mins = Math.ceil(remaining / 60);
    return res
      .status(429)
      .set('Retry-After', String(remaining))
      .json({
        ok: false,
        error: {
          code: 'COOLDOWN_ACTIVE',
          message: `Please wait ${mins} minute${mins === 1 ? '' : 's'} before requesting another recovery email.`,
        },
        retryAfterSeconds: remaining,
        nextAllowedAt: new Date(existing.cooldownUntilMs).toISOString(),
      });
  }

  const otp = generateOtp();
  const expiresAtMs = nowMs + OTP_EXPIRY_SECONDS * 1000;
  const cooldownUntilMs = nowMs + AUTH_COOLDOWN_SECONDS * 1000;

  previewChallengeStore.set(challengeId, {
    id: challengeId,
    otpHash: hmacSha256Hex(previewOtpSecret, `${challengeId}:${otp}`),
    attempts: 0,
    maxAttempts: MAX_OTP_ATTEMPTS,
    expiresAtMs,
    cooldownUntilMs,
    consumedAtMs: null,
  });

  const delivery = await dispatchWebhook(
    email,
    `[NYRVEN] Password Recovery Code: ${otp}`,
    `Your NYRVEN password recovery code is ${otp}. Expires in 5 minutes.`,
    `<p>Your NYRVEN password recovery code is <strong>${otp}</strong>. Expires in 5 minutes.</p>`
  );

  return res.json({
    ok: true,
    delivery,
    message: 'If an account matches that email address, recovery instructions have been sent.',
    expiresAt: new Date(expiresAtMs).toISOString(),
    retryAfterSeconds: AUTH_COOLDOWN_SECONDS,
    nextAllowedAt: new Date(cooldownUntilMs).toISOString(),
  });
});

// 0.5 QRIS Payment & Checkout Routes (BuatQris proxy + authoritative pricing)
app.get('/api/payments/packages', (_req, res) => {
  return res.json({
    ok: true,
    packages: runtimePricingConfig.packages.filter((p) => p.enabled !== false),
    allPackages: runtimePricingConfig.packages,
    custom: {
      enabled: runtimePricingConfig.custom.enabled !== false,
      minCredits: runtimePricingConfig.custom.minCredits,
      maxCredits: runtimePricingConfig.custom.maxCredits,
      step: runtimePricingConfig.custom.step,
      rateIdrPerCredit: runtimePricingConfig.custom.rateIdrPerCredit,
    },
    xpPer1000Idr: runtimePricingConfig.xpPer1000Idr,
    providerMode: hasBuatQrisConfig() ? 'buatqris' : 'preview',
  });
});

app.post('/api/payments/create-qris', async (req, res) => {
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to create a QRIS payment.' },
    });
  }

  const rl = checkCreatePaymentRateLimit(user.uid);
  if (!rl.allowed) {
    return res
      .status(429)
      .set('Retry-After', String(rl.retryAfterSeconds))
      .json({
        ok: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many checkout requests created. Please wait briefly before trying again.',
        },
        retryAfterSeconds: rl.retryAfterSeconds,
      });
  }

  const resolved = resolvePurchaseAuthoritative(req.body);
  if (!resolved.ok) {
    return res.status(400).json({
      ok: false,
      error: { code: resolved.code, message: resolved.message },
    });
  }

  const nowMs = Date.now();
  const { invoiceId, transactionId: localTxId, orderId } = generateOrderIds();
  const xpEarned = computeXpForIdr(resolved.baseAmountIdr);

  if (hasBuatQrisConfig()) {
    const endpoint = `${getBuatQrisBaseUrl()}/api_create_qris`;
    const payload = {
      account_id: process.env.BQ_ACCOUNT_ID,
      secret_token: process.env.BQ_SECRET_TOKEN,
      amount: resolved.baseAmountIdr,
      method: process.env.BQ_QRIS_METHOD || 'qris_two',
      fee_by: process.env.BQ_FEE_BY || 'user',
      external_id: invoiceId,
      ...(process.env.BQ_CALLBACK_URL ? { callback_url: process.env.BQ_CALLBACK_URL } : {}),
    };

    try {
      const bqRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const bqBody = await bqRes.json().catch(() => ({}));
      const rawData = bqBody?.data || bqBody;

      if (!bqRes.ok || bqBody?.success === false || bqBody?.status === false) {
        return res.status(502).json({
          ok: false,
          error: {
            code: 'PAYMENT_GATEWAY_ERROR',
            message: bqBody?.message || 'Unable to initialize QRIS invoice with BuatQris.',
          },
        });
      }

      const transactionId = String(rawData?.transaction_id || rawData?.id || localTxId);
      const feeAmountIdr = Math.max(0, Number(rawData?.fee_amount || rawData?.fee || 0));
      const totalAmountIdr = Math.max(
        resolved.baseAmountIdr,
        Number(rawData?.total_amount || rawData?.amount || resolved.baseAmountIdr + feeAmountIdr)
      );
      const parsedExp = rawData?.expires_at ? Date.parse(rawData.expires_at) : NaN;
      const expiresAtMs = Number.isFinite(parsedExp) ? parsedExp : nowMs + QRIS_ORDER_TTL_MS;

      const order = {
        orderId,
        uid: user.uid,
        transactionId,
        invoiceId,
        packageId: resolved.packageId,
        packageName: resolved.packageName,
        credits: resolved.credits,
        bonusCredits: resolved.bonusCredits,
        baseAmountIdr: resolved.baseAmountIdr,
        feeAmountIdr,
        totalAmountIdr,
        xpEarned,
        qrUrl: rawData?.qr_url || rawData?.qris_url || null,
        qrisImage: rawData?.qris_image || rawData?.qr_image || null,
        qrisString: rawData?.qris_string || rawData?.qr_string || null,
        paymentUrl: rawData?.payment_url || null,
        status: 'pending',
        providerMode: 'buatqris',
        createdAtMs: nowMs,
        expiresAtMs,
        paidAtMs: null,
        lastCheckedAtMs: 0,
      };
      previewPaymentStore.set(transactionId, order);
      previewPaymentStore.set(invoiceId, order);

      return res.status(201).json({ ok: true, order: formatOrderDto(order) });
    } catch {
      return res.status(502).json({
        ok: false,
        error: {
          code: 'PAYMENT_GATEWAY_UNREACHABLE',
          message: 'Payment gateway could not be reached. Please try again in a moment.',
        },
      });
    }
  }

  const expiresAtMs = nowMs + QRIS_ORDER_TTL_MS;
  const order = {
    orderId,
    uid: user.uid,
    transactionId: localTxId,
    invoiceId,
    packageId: resolved.packageId,
    packageName: resolved.packageName,
    credits: resolved.credits,
    bonusCredits: resolved.bonusCredits,
    baseAmountIdr: resolved.baseAmountIdr,
    feeAmountIdr: 0,
    totalAmountIdr: resolved.baseAmountIdr,
    xpEarned,
    qrUrl: null,
    qrisImage: null,
    qrisString: `00020101021226620014ID.CO.NYRVEN.WWW0118936009143NYRVEN0212${invoiceId}520457345303360540${resolved.baseAmountIdr}5802ID5913NYRVEN STUDIO6007JAKARTA6304`,
    paymentUrl: null,
    status: 'pending',
    providerMode: 'preview',
    createdAtMs: nowMs,
    expiresAtMs,
    paidAtMs: null,
    lastCheckedAtMs: 0,
  };
  previewPaymentStore.set(localTxId, order);
  previewPaymentStore.set(invoiceId, order);

  return res.status(201).json({ ok: true, order: formatOrderDto(order) });
});

app.get('/api/payments/status/:txId', async (req, res) => {
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to verify payment status.' },
    });
  }

  const txId = String(req.params.txId || '').trim();
  if (!txId || txId.length > 128) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_TX_ID', message: 'Invalid transaction identifier.' },
    });
  }

  const order = previewPaymentStore.get(txId);
  if (!order) {
    return res.status(404).json({
      ok: false,
      error: { code: 'ORDER_NOT_FOUND', message: 'QRIS payment order was not found or has expired.' },
    });
  }
  if (order.uid !== user.uid) {
    return res.status(403).json({
      ok: false,
      error: { code: 'FORBIDDEN', message: 'You do not have permission to inspect this order.' },
    });
  }

  const nowMs = Date.now();
  if (order.status === 'pending' && nowMs >= order.expiresAtMs) {
    order.status = 'expired';
  }

  const isPassivePoll = req.query.passive === '1';
  if (isPassivePoll || order.status === 'paid' || order.status === 'expired' || order.status === 'failed') {
    return res.json({
      ok: true,
      order: formatOrderDto(order),
      retryAfterSeconds:
        order.lastCheckedAtMs > 0
          ? Math.max(0, Math.ceil((order.lastCheckedAtMs + QRIS_STATUS_COOLDOWN_MS - nowMs) / 1000))
          : 0,
    });
  }

  const cooldownRemainingMs = order.lastCheckedAtMs + QRIS_STATUS_COOLDOWN_MS - nowMs;
  if (cooldownRemainingMs > 0) {
    const retryAfterSeconds = Math.ceil(cooldownRemainingMs / 1000);
    return res
      .status(429)
      .set('Retry-After', String(retryAfterSeconds))
      .json({
        ok: false,
        error: {
          code: 'CHECK_STATUS_COOLDOWN',
          message: `Please wait ${retryAfterSeconds}s before checking payment status again.`,
        },
        retryAfterSeconds,
      });
  }

  order.lastCheckedAtMs = nowMs;

  if (order.providerMode === 'buatqris' && hasBuatQrisConfig()) {
    try {
      const endpoint = `${getBuatQrisBaseUrl()}/api_check_status`;
      const bqRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_id: process.env.BQ_ACCOUNT_ID,
          secret_token: process.env.BQ_SECRET_TOKEN,
          transaction_id: order.transactionId,
        }),
      });
      const bqBody = await bqRes.json().catch(() => ({}));
      const rawData = bqBody?.data || bqBody;

      if (rawData?.is_sandbox === true || rawData?.sandbox === true || rawData?.test === true) {
        return res.json({ ok: true, order: formatOrderDto(order), retryAfterSeconds: 20 });
      }

      const rawStatus = String(rawData?.status || '').toLowerCase();
      if (rawStatus === 'paid' || rawStatus === 'settled' || rawStatus === 'success') {
        order.status = 'paid';
        order.paidAtMs = nowMs;
      } else if (rawStatus === 'expired') {
        order.status = 'expired';
      } else if (rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'canceled') {
        order.status = 'failed';
      }

      return res.json({
        ok: true,
        order: formatOrderDto(order),
        retryAfterSeconds: order.status === 'paid' ? 0 : 20,
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: {
          code: 'PAYMENT_CHECK_FAILED',
          message: 'Temporary issue reaching payment verification service. Please retry.',
        },
        retryAfterSeconds: 20,
      });
    }
  }

  // Preview-only simulation: strictly blocked in production unless explicitly enabled
  const allowPreviewAutoPay =
    process.env.ALLOW_PREVIEW_PAYMENT_SIMULATION === 'true' ||
    process.env.NODE_ENV !== 'production';
  if (!allowPreviewAutoPay) {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'PAYMENT_GATEWAY_REQUIRED',
        message: 'Live payment verification requires BuatQris credentials to be configured.',
      },
    });
  }

  order.status = 'paid';
  order.paidAtMs = nowMs;
  return res.json({
    ok: true,
    order: formatOrderDto(order),
    retryAfterSeconds: 0,
  });
});

app.post('/api/payments/cancel/:txId', async (req, res) => {
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to cancel an order.' },
    });
  }

  const txId = String(req.params.txId || '').trim();
  const order = previewPaymentStore.get(txId);
  if (!order) {
    return res.status(404).json({
      ok: false,
      error: { code: 'ORDER_NOT_FOUND', message: 'QRIS payment order was not found.' },
    });
  }
  if (order.uid !== user.uid) {
    return res.status(403).json({
      ok: false,
      error: { code: 'FORBIDDEN', message: 'You do not have permission to cancel this order.' },
    });
  }
  if (order.status === 'paid') {
    return res.status(409).json({
      ok: false,
      error: { code: 'ALREADY_PAID', message: 'Completed payments cannot be cancelled.' },
    });
  }

  order.status = 'failed';
  return res.json({ ok: true, order: formatOrderDto(order) });
});

app.post('/api/webhooks/buatqris', (req, res) => {
  const nowMs = Date.now();
  const eventId = `wh_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const signatureHeader = String(req.headers['x-buatqris-signature'] || '').trim();
  const sigFingerprint = signatureHeader
    ? `sha256:${sha256Hex(signatureHeader).slice(0, 12)}`
    : 'none';
  const payload = req.body || {};
  const txId = String(payload.transaction_id || payload.external_id || '').trim();
  const invoiceId = String(payload.external_id || '').trim();
  const incomingStatus = String(payload.status || 'unknown').toLowerCase();
  const eventType = String(payload.event || `payment.${incomingStatus || 'update'}`);
  const idempotencyKey = `bq_${txId || 'unknown'}_${incomingStatus || 'na'}`;
  const sanitizedPayload = sanitizeWebhookPayload(payload);

  const secret = process.env.BQ_WEBHOOK_SECRET || '';
  if (!secret) {
    recordWebhookEvent({
      id: eventId,
      eventType,
      provider: 'buatqris',
      transactionId: txId,
      invoiceId,
      signatureStatus: signatureHeader ? 'invalid' : 'missing',
      processingStatus: 'failed',
      httpCode: 503,
      attempts: 1,
      idempotencyKey,
      signatureFingerprint: sigFingerprint,
      sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
      errorMessage: 'Webhook signing secret (BQ_WEBHOOK_SECRET) is not configured in environment.',
      receivedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    return res.status(503).json({
      ok: false,
      error: { code: 'WEBHOOK_NOT_CONFIGURED', message: 'Webhook verification secret is not configured.' },
    });
  }

  const rawBuf = Buffer.isBuffer(req.rawBody)
    ? req.rawBody
    : Buffer.from(JSON.stringify(payload), 'utf8');
  const expectedSig = `sha256=${crypto.createHmac('sha256', secret).update(rawBuf).digest('hex')}`;

  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    recordWebhookEvent({
      id: eventId,
      eventType,
      provider: 'buatqris',
      transactionId: txId,
      invoiceId,
      signatureStatus: signatureHeader ? 'invalid' : 'missing',
      processingStatus: 'failed',
      httpCode: 401,
      attempts: 1,
      idempotencyKey,
      signatureFingerprint: sigFingerprint,
      sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
      errorMessage: 'HMAC-SHA256 webhook signature mismatch.',
      receivedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    return res.status(401).json({
      ok: false,
      error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature.' },
    });
  }

  if (payload.is_sandbox === true || payload.sandbox === true || payload.test === true) {
    recordWebhookEvent({
      id: eventId,
      eventType,
      provider: 'buatqris',
      transactionId: txId,
      invoiceId,
      signatureStatus: 'skipped_sandbox',
      processingStatus: 'ignored_sandbox',
      httpCode: 200,
      attempts: 1,
      idempotencyKey,
      signatureFingerprint: sigFingerprint,
      sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
      errorMessage: 'Sandbox webhook rejected from live credit settlement.',
      receivedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    return res.status(200).json({ ok: true, ignored: 'sandbox' });
  }

  const order = txId ? previewPaymentStore.get(txId) : null;
  if (!order) {
    recordWebhookEvent({
      id: eventId,
      eventType,
      provider: 'buatqris',
      transactionId: txId,
      invoiceId,
      signatureStatus: 'valid',
      processingStatus: 'processed',
      httpCode: 200,
      attempts: 1,
      idempotencyKey,
      signatureFingerprint: sigFingerprint,
      sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
      receivedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    return res.status(200).json({ ok: true, acknowledged: true });
  }

  const duplicate = previewWebhookLogs.some(
    (w) => w.idempotencyKey === idempotencyKey && w.processingStatus === 'processed'
  );
  if (duplicate || (order.status === 'paid' && (incomingStatus === 'paid' || incomingStatus === 'settled' || incomingStatus === 'success'))) {
    recordWebhookEvent({
      id: eventId,
      eventType,
      provider: 'buatqris',
      transactionId: txId,
      invoiceId,
      signatureStatus: 'valid',
      processingStatus: 'ignored_duplicate',
      httpCode: 200,
      attempts: 1,
      idempotencyKey,
      signatureFingerprint: sigFingerprint,
      sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
      receivedAtMs: nowMs,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
    return res.status(200).json({ ok: true, duplicate: true });
  }

  if ((incomingStatus === 'paid' || incomingStatus === 'settled' || incomingStatus === 'success') && order.status === 'pending') {
    order.status = 'paid';
    order.paidAtMs = nowMs;
  } else if (incomingStatus === 'expired' && order.status === 'pending') {
    order.status = 'expired';
  } else if ((incomingStatus === 'failed' || incomingStatus === 'cancelled') && order.status === 'pending') {
    order.status = 'failed';
  }

  recordWebhookEvent({
    id: eventId,
    eventType,
    provider: 'buatqris',
    transactionId: txId,
    invoiceId,
    signatureStatus: 'valid',
    processingStatus: 'processed',
    httpCode: 200,
    attempts: 1,
    idempotencyKey,
    signatureFingerprint: sigFingerprint,
    sanitizedPayloadJson: JSON.stringify(sanitizedPayload),
    receivedAtMs: nowMs,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  });

  return res.status(200).json({ ok: true, reconciled: true });
});

// 0.6 Stage 2 Admin APIs (strictly Admin-verified; never expose secrets)
app.get('/api/admin/webhooks', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }
  return res.json({
    ok: true,
    events: previewWebhookLogs,
    webhookConfigured: Boolean(process.env.BQ_WEBHOOK_SECRET),
    providerMode: hasBuatQrisConfig() ? 'buatqris' : 'preview',
  });
});

function hasImageKitConfig() {
  return Boolean(
    process.env.IMAGEKIT_PRIVATE_KEY &&
      process.env.IMAGEKIT_PUBLIC_KEY &&
      process.env.IMAGEKIT_URL_ENDPOINT
  );
}

app.get('/api/media/imagekit-auth', async (req, res) => {
  const ipRl = checkAuthIpRateLimit(req, 'imagekit_auth', 30);
  if (!ipRl.allowed) {
    return res
      .status(429)
      .set('Retry-After', String(ipRl.retryAfterSeconds))
      .json({
        ok: false,
        error: { code: 'RATE_LIMITED', message: 'Too many upload requests. Please try again shortly.' },
      });
  }
  const user = await verifyBearerUser(req);
  if (!user) {
    return res.status(401).json({
      ok: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required for upload signing.' },
    });
  }

  const purpose = req.query.purpose === 'reportbug' ? 'reportbug' : 'avatar';
  const folder = purpose === 'reportbug' ? '/nyrven/reportbug' : '/nyrven/avatar';
  const isPrivateFile = purpose === 'reportbug';

  if (!hasImageKitConfig()) {
    return res.json({
      ok: true,
      configured: false,
      mode: 'local_fallback',
      folder,
      isPrivateFile,
    });
  }

  const ikToken = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 300;
  const signature = crypto
    .createHmac('sha1', process.env.IMAGEKIT_PRIVATE_KEY)
    .update(`${ikToken}${expire}`)
    .digest('hex');

  return res.json({
    ok: true,
    configured: true,
    mode: 'imagekit',
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    urlEndpoint: String(process.env.IMAGEKIT_URL_ENDPOINT).trim().replace(/\/+$/, ''),
    folder,
    isPrivateFile,
    token: ikToken,
    expire,
    signature,
  });
});

app.post('/api/media/sign-private', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }
  if (!hasImageKitConfig()) {
    return res.status(503).json({
      ok: false,
      error: { code: 'MEDIA_NOT_CONFIGURED', message: 'ImageKit is not configured on the server.' },
    });
  }

  const filePath = typeof req.body?.filePath === 'string' ? req.body.filePath.trim() : '';
  if (!filePath.startsWith('/nyrven/reportbug/') || filePath.includes('..')) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_FILE_PATH', message: 'Only authorized reportbug media paths can be signed.' },
    });
  }

  const endpoint = String(process.env.IMAGEKIT_URL_ENDPOINT).trim().replace(/\/+$/, '');
  const expire = Math.floor(Date.now() / 1000) + 600;
  const ikS = crypto
    .createHmac('sha1', process.env.IMAGEKIT_PRIVATE_KEY)
    .update(`${filePath}${expire}`)
    .digest('hex');
  return res.json({
    ok: true,
    signedUrl: `${endpoint}${filePath}?ik-t=${expire}&ik-s=${ikS}`,
    expiresAt: new Date(expire * 1000).toISOString(),
  });
});

app.get('/api/admin/system-status', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }
  return res.json({
    ok: true,
    status: {
      buatQrisConfigured: hasBuatQrisConfig(),
      webhookSecretConfigured: Boolean(process.env.BQ_WEBHOOK_SECRET),
      emailWebhookConfigured: Boolean(process.env.GAS_EMAIL_WEBHOOK_URL && process.env.GAS_EMAIL_SECRET),
      imageKitConfigured: hasImageKitConfig(),
      providerMode: hasBuatQrisConfig() ? 'buatqris' : 'preview',
      otpCooldownMinutes: Math.round(AUTH_COOLDOWN_SECONDS / 60),
      serverTimeIso: new Date().toISOString(),
      nodeVersion: process.version,
    },
  });
});

app.post('/api/admin/webhooks/:eventId/retry', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }
  const eventId = String(req.params.eventId || '').trim();
  const entry = previewWebhookLogs.find((e) => e.id === eventId);
  if (!entry) {
    return res.status(404).json({
      ok: false,
      error: { code: 'EVENT_NOT_FOUND', message: 'Webhook event was not found in server runtime buffer.' },
    });
  }
  if (entry.signatureStatus === 'invalid' || entry.signatureStatus === 'missing') {
    return res.status(400).json({
      ok: false,
      error: { code: 'UNSAFE_SIGNATURE', message: 'Events with invalid or missing signatures cannot be auto-reprocessed.' },
    });
  }
  const nowMs = Date.now();
  entry.attempts = Number(entry.attempts || 1) + 1;
  entry.processingStatus = 'retried_ok';
  entry.httpCode = 200;
  entry.errorMessage = '';
  entry.updatedAtMs = nowMs;

  return res.json({ ok: true, event: entry });
});

app.post('/api/admin/payments/check-status/:txId', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }
  const txId = String(req.params.txId || '').trim();
  if (!txId || txId.length > 128) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_TX_ID', message: 'Invalid transaction ID.' },
    });
  }

  const localOrder = previewPaymentStore.get(txId);
  if (hasBuatQrisConfig()) {
    try {
      const endpoint = `${getBuatQrisBaseUrl()}/api_check_status`;
      const bqRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_id: process.env.BQ_ACCOUNT_ID,
          secret_token: process.env.BQ_SECRET_TOKEN,
          transaction_id: txId,
        }),
      });
      const bqBody = await bqRes.json().catch(() => ({}));
      const rawData = bqBody?.data || bqBody;
      const rawStatus = String(rawData?.status || 'unknown').toLowerCase();
      return res.json({
        ok: true,
        providerMode: 'buatqris',
        transactionId: txId,
        providerStatus: rawStatus,
        isSandbox: Boolean(rawData?.is_sandbox || rawData?.sandbox || rawData?.test),
        localOrderStatus: localOrder?.status || null,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: { code: 'PROVIDER_UNREACHABLE', message: 'Unable to reach BuatQris status API right now.' },
      });
    }
  }

  return res.json({
    ok: true,
    providerMode: 'preview',
    transactionId: txId,
    providerStatus: localOrder?.status || 'not_in_memory_cache',
    isSandbox: false,
    localOrderStatus: localOrder?.status || null,
    checkedAt: new Date().toISOString(),
  });
});

app.post('/api/admin/pricing', async (req, res) => {
  const authResult = await verifyAdminCaller(req);
  if (!authResult.ok) {
    return res.status(authResult.status).json({
      ok: false,
      error: { code: authResult.code, message: authResult.message },
    });
  }

  const body = req.body || {};
  if (!Array.isArray(body.packages) || body.packages.length === 0 || body.packages.length > 20) {
    return res.status(400).json({
      ok: false,
      error: { code: 'INVALID_PACKAGES', message: 'Between 1 and 20 credit packages must be provided.' },
    });
  }

  const seenIds = new Set();
  const nextPackages = [];
  for (const pkg of body.packages) {
    const id = String(pkg?.id || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(id) || seenIds.has(id)) {
      return res.status(400).json({
        ok: false,
        error: { code: 'INVALID_PACKAGE_ID', message: 'Each package must have a unique alphanumeric ID (2-40 chars).' },
      });
    }
    seenIds.add(id);
    const credits = Math.round(Number(pkg.credits));
    const bonusCredits = Math.round(Number(pkg.bonusCredits ?? 0));
    const priceIdr = Math.round(Number(pkg.priceIdr));
    if (
      !Number.isFinite(credits) || credits < 100 || credits > 1000000 ||
      !Number.isFinite(bonusCredits) || bonusCredits < 0 || bonusCredits > 500000 ||
      !Number.isFinite(priceIdr) || priceIdr < 1000 || priceIdr > 50000000
    ) {
      return res.status(400).json({
        ok: false,
        error: { code: 'INVALID_PACKAGE_BOUNDS', message: 'Package credits or pricing values are outside permitted bounds.' },
      });
    }
    nextPackages.push({
      id,
      name: String(pkg.name || 'Credit Pack').trim().slice(0, 80),
      credits,
      bonusCredits,
      priceIdr,
      tagline: String(pkg.tagline || '').trim().slice(0, 160),
      unitLabel: String(pkg.unitLabel || '').trim().slice(0, 40),
      enabled: pkg.enabled !== false,
      featured: Boolean(pkg.featured),
      badge: String(pkg.badge || '').trim().slice(0, 24),
    });
  }

  const rawCustom = body.custom || {};
  const minCredits = Math.min(500000, Math.max(100, Math.round(Number(rawCustom.minCredits ?? 500))));
  const maxCredits = Math.min(1000000, Math.max(minCredits, Math.round(Number(rawCustom.maxCredits ?? 200000))));
  const step = Math.min(10000, Math.max(10, Math.round(Number(rawCustom.step ?? 100))));
  const rateIdrPerCredit = Math.min(10000, Math.max(1, Math.round(Number(rawCustom.rateIdrPerCredit ?? 5))));
  const xpRaw = Number(body.xpPer1000Idr ?? 1);
  const xpPer1000Idr = Number.isFinite(xpRaw) ? Math.min(100, Math.max(0, xpRaw)) : 1;

  runtimePricingConfig = {
    packages: nextPackages,
    custom: {
      enabled: rawCustom.enabled !== false,
      minCredits,
      maxCredits,
      step,
      rateIdrPerCredit,
    },
    xpPer1000Idr,
  };

  return res.json({
    ok: true,
    pricing: runtimePricingConfig,
  });
});

// 1. Preserved Design Reference Library routes (explicitly scoped).
const sendLibrary = (_req, res) => {
  res.sendFile(LEGACY_LIBRARY_HTML);
};
app.get('/library', sendLibrary);
app.get('/refs-library', sendLibrary);
app.use('/refs', express.static(REFS_DIR, { dotfiles: 'deny' }));
app.get('/health', (_req, res) => res.json({ status: 'ok', mode: 'preview-wrapper' }));

// Legacy shortcut redirect: /home -> /
app.get('/home', (_req, res) => res.redirect(302, '/'));

// 2. Serve built React SPA assets FIRST so Vite's /assets/* chunks always take priority.
app.use(express.static(FRONTEND_DIST_DIR, { index: false, dotfiles: 'deny' }));

// Fallback ONLY for legacy reference-viewer assets not present in frontend/dist/assets.
app.use('/assets', express.static(LEGACY_PUBLIC_ASSETS_DIR, { dotfiles: 'deny' }));

// Return 404 (not HTML) for missing static files under /refs, /assets, or /api.
app.use('/refs', (_req, res) => res.status(404).end());
app.use('/assets', (_req, res) => res.status(404).end());
app.use('/api', (_req, res) =>
  res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } })
);

// 3. SPA fallback: return HTTP 200 with frontend/dist/index.html for all app routes.
app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).end();
  }
  if (!fs.existsSync(FRONTEND_INDEX_HTML)) {
    return res
      .status(503)
      .type('text')
      .send('frontend/dist/index.html is missing. Run `npm --prefix frontend run build` first.');
  }
  return res.status(200).sendFile(FRONTEND_INDEX_HTML);
});

app.listen(PORT, HOST, () => {
  console.log(`NYRVEN preview wrapper listening at http://${HOST}:${PORT}`);
});
