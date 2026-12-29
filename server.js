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
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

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
if (!previewProjectId && fs.existsSync(FIREBASE_CONFIG_PATH)) {
  try {
    const parsedCfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
    previewProjectId = parsedCfg.projectId || '';
  } catch {
    previewProjectId = '';
  }
}

const previewOtpSecret =
  process.env.OTP_HMAC_SECRET ||
  process.env.GUEST_SESSION_SECRET ||
  `${previewProjectId || 'nyrven'}-preview-otp-secret`;

const previewChallengeStore = new Map();
let previewJwksCache = null;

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

async function fetchPreviewJwks() {
  const now = Date.now();
  if (previewJwksCache && previewJwksCache.expiresAtMs > now) {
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
    if (previewProjectId) {
      if (claims.aud !== previewProjectId) return null;
      if (claims.iss !== `https://securetoken.google.com/${previewProjectId}`) return null;
    }
    const keys = await fetchPreviewJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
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

app.use(express.json({ limit: '64kb' }));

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
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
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

// 1. Preserved Design Reference Library routes (explicitly scoped).
const sendLibrary = (_req, res) => {
  res.sendFile(LEGACY_LIBRARY_HTML);
};
app.get('/library', sendLibrary);
app.get('/refs-library', sendLibrary);
app.use('/refs', express.static(REFS_DIR));
app.get('/health', (_req, res) => res.json({ status: 'ok', mode: 'preview-wrapper' }));

// Legacy shortcut redirect: /home -> /
app.get('/home', (_req, res) => res.redirect(302, '/'));

// 2. Serve built React SPA assets FIRST so Vite's /assets/* chunks always take priority.
app.use(express.static(FRONTEND_DIST_DIR, { index: false }));

// Fallback ONLY for legacy reference-viewer assets not present in frontend/dist/assets.
app.use('/assets', express.static(LEGACY_PUBLIC_ASSETS_DIR));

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
