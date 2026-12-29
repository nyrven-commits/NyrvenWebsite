import type { Env } from '../types/env';
import {
  AUTH_COOLDOWN_SECONDS,
  MAX_OTP_ATTEMPTS,
  OTP_EXPIRY_SECONDS,
  constantTimeEqual,
  generateSixDigitOtp,
  hmacSha256Hex,
  markFirebaseUserEmailVerified,
  maskEmail,
  readAuthChallenge,
  resolveOtpSecret,
  sha256Hex,
  verifyFirebaseIdToken,
  writeAuthChallenge,
  type AuthChallengeRecord,
} from '../utils/authCrypto';
import {
  buildRecoveryEmailTemplate,
  buildVerificationEmailTemplate,
} from '../utils/emailTemplates';
import { errorResponse, jsonResponse, methodNotAllowedResponse } from '../utils/response';

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function getRemainingCooldownSeconds(record: AuthChallengeRecord | null, nowMs: number): number {
  if (!record) return 0;
  return Math.max(0, Math.ceil((record.cooldownUntilMs - nowMs) / 1000));
}

async function dispatchEmailViaWebhook(
  env: Env,
  toEmail: string,
  template: { subject: string; html: string; text: string }
): Promise<'gas_webhook' | 'firebase_link_fallback'> {
  if (!env.GAS_EMAIL_WEBHOOK_URL || !env.GAS_EMAIL_SECRET) {
    return 'firebase_link_fallback';
  }

  try {
    const res = await fetch(env.GAS_EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nyrven-Email-Secret': env.GAS_EMAIL_SECRET,
      },
      body: JSON.stringify({
        secret: env.GAS_EMAIL_SECRET,
        to: toEmail,
        subject: template.subject,
        html: template.html,
        text: template.text,
      }),
    });
    if (res.ok) {
      return 'gas_webhook';
    }
  } catch {
    // Fall back safely when webhook is unreachable
  }

  return 'firebase_link_fallback';
}

function cooldownExceededResponse(
  retryAfterSeconds: number,
  cooldownUntilMs: number,
  requestId: string,
  allowedOrigin: string | null
): Response {
  const mins = Math.ceil(retryAfterSeconds / 60);
  return jsonResponse(
    {
      ok: false,
      error: {
        code: 'COOLDOWN_ACTIVE',
        message: `Please wait ${mins} minute${mins === 1 ? '' : 's'} before requesting a new code.`,
      },
      retryAfterSeconds,
      nextAllowedAt: new Date(cooldownUntilMs).toISOString(),
      requestId,
    },
    429,
    requestId,
    allowedOrigin,
    { 'Retry-After': String(retryAfterSeconds) }
  );
}

export async function handleAuthRoutes(
  request: Request,
  env: Env,
  pathname: string,
  requestId: string,
  allowedOrigin: string | null
): Promise<Response | null> {
  if (pathname === '/api/auth/otp/send') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }

    const token = extractBearerToken(request);
    if (!token) {
      return errorResponse('UNAUTHORIZED', 'Missing Bearer authorization token.', 401, requestId, allowedOrigin);
    }

    let user;
    try {
      user = await verifyFirebaseIdToken(token, env);
    } catch {
      return errorResponse('UNAUTHORIZED', 'Invalid or expired authorization token.', 401, requestId, allowedOrigin);
    }

    if (!user.email) {
      return errorResponse('INVALID_USER', 'Authenticated account does not have an email address.', 400, requestId, allowedOrigin);
    }

    const nowMs = Date.now();
    const challengeId = `verify_${user.uid}`;
    const existing = await readAuthChallenge(env, challengeId);
    const remaining = getRemainingCooldownSeconds(existing, nowMs);
    if (remaining > 0 && existing) {
      return cooldownExceededResponse(remaining, existing.cooldownUntilMs, requestId, allowedOrigin);
    }

    const otp = generateSixDigitOtp();
    const secret = resolveOtpSecret(env);
    const emailNormalized = user.email.trim().toLowerCase();
    const emailHash = await sha256Hex(emailNormalized);
    const otpHash = await hmacSha256Hex(secret, `${challengeId}:${otp}`);
    const expiresAtMs = nowMs + OTP_EXPIRY_SECONDS * 1000;
    const cooldownUntilMs = nowMs + AUTH_COOLDOWN_SECONDS * 1000;

    await writeAuthChallenge(env, {
      id: challengeId,
      kind: 'verify_email',
      uid: user.uid,
      emailHash,
      otpHash,
      attempts: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      createdAtMs: nowMs,
      expiresAtMs,
      cooldownUntilMs,
    });

    const maskedEmail = maskEmail(user.email);
    const template = buildVerificationEmailTemplate({
      displayName: user.displayName,
      otp,
      maskedEmail,
    });
    const delivery = await dispatchEmailViaWebhook(env, user.email, template);

    return jsonResponse(
      {
        ok: true,
        delivery,
        maskedEmail,
        expiresAt: new Date(expiresAtMs).toISOString(),
        retryAfterSeconds: AUTH_COOLDOWN_SECONDS,
        nextAllowedAt: new Date(cooldownUntilMs).toISOString(),
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  if (pathname === '/api/auth/otp/verify') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }

    const token = extractBearerToken(request);
    if (!token) {
      return errorResponse('UNAUTHORIZED', 'Missing Bearer authorization token.', 401, requestId, allowedOrigin);
    }

    let user;
    try {
      user = await verifyFirebaseIdToken(token, env);
    } catch {
      return errorResponse('UNAUTHORIZED', 'Invalid or expired authorization token.', 401, requestId, allowedOrigin);
    }

    let body: { otp?: unknown };
    try {
      body = (await request.json()) as { otp?: unknown };
    } catch {
      return errorResponse('INVALID_JSON', 'Request body must be valid JSON.', 400, requestId, allowedOrigin);
    }

    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
    if (!/^\d{6}$/.test(otp)) {
      return errorResponse('INVALID_OTP_FORMAT', 'Verification code must be 6 digits.', 400, requestId, allowedOrigin);
    }

    const challengeId = `verify_${user.uid}`;
    const existing = await readAuthChallenge(env, challengeId);
    if (!existing) {
      return errorResponse(
        'CHALLENGE_NOT_FOUND',
        'No active verification challenge found. Request a new code or use the Firebase verification link.',
        404,
        requestId,
        allowedOrigin
      );
    }

    const nowMs = Date.now();
    if (existing.consumedAtMs) {
      return errorResponse('CHALLENGE_ALREADY_USED', 'This verification code has already been used.', 409, requestId, allowedOrigin);
    }
    if (nowMs > existing.expiresAtMs) {
      return errorResponse('OTP_EXPIRED', 'Verification code has expired. Wait for the cooldown or check your verification link.', 410, requestId, allowedOrigin);
    }
    if (existing.attempts >= existing.maxAttempts) {
      return errorResponse('TOO_MANY_ATTEMPTS', 'Maximum verification attempts exceeded for this challenge.', 429, requestId, allowedOrigin);
    }

    const secret = resolveOtpSecret(env);
    const candidateHash = await hmacSha256Hex(secret, `${challengeId}:${otp}`);
    if (!constantTimeEqual(candidateHash, existing.otpHash)) {
      await writeAuthChallenge(env, {
        ...existing,
        attempts: existing.attempts + 1,
      });
      const remainingAttempts = Math.max(0, existing.maxAttempts - (existing.attempts + 1));
      return jsonResponse(
        {
          ok: false,
          error: {
            code: 'INVALID_OTP',
            message: `Incorrect verification code. ${remainingAttempts} attempt${remainingAttempts === 1 ? '' : 's'} remaining.`,
          },
          remainingAttempts,
          requestId,
        },
        400,
        requestId,
        allowedOrigin
      );
    }

    await writeAuthChallenge(env, {
      ...existing,
      consumedAtMs: nowMs,
    });

    const syncedFirebaseAuth = await markFirebaseUserEmailVerified(env, user.uid);
    return jsonResponse(
      {
        ok: true,
        verified: true,
        syncedFirebaseAuth,
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  if (pathname === '/api/auth/otp/status') {
    if (request.method !== 'GET') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
    }

    const token = extractBearerToken(request);
    if (!token) {
      return errorResponse('UNAUTHORIZED', 'Missing Bearer authorization token.', 401, requestId, allowedOrigin);
    }

    let user;
    try {
      user = await verifyFirebaseIdToken(token, env);
    } catch {
      return errorResponse('UNAUTHORIZED', 'Invalid or expired authorization token.', 401, requestId, allowedOrigin);
    }

    const nowMs = Date.now();
    const existing = await readAuthChallenge(env, `verify_${user.uid}`);
    const retryAfterSeconds = getRemainingCooldownSeconds(existing, nowMs);

    return jsonResponse(
      {
        ok: true,
        retryAfterSeconds,
        nextAllowedAt: existing && retryAfterSeconds > 0 ? new Date(existing.cooldownUntilMs).toISOString() : null,
        hasActiveChallenge: Boolean(existing && !existing.consumedAtMs && existing.expiresAtMs > nowMs),
        expiresAt: existing && existing.expiresAtMs > nowMs ? new Date(existing.expiresAtMs).toISOString() : null,
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  if (pathname === '/api/auth/recovery/send') {
    if (request.method !== 'POST') {
      return methodNotAllowedResponse(requestId, allowedOrigin, 'POST, OPTIONS');
    }

    let body: { email?: unknown };
    try {
      body = (await request.json()) as { email?: unknown };
    } catch {
      return errorResponse('INVALID_JSON', 'Request body must be valid JSON.', 400, requestId, allowedOrigin);
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse('INVALID_EMAIL', 'Please enter a valid email address.', 400, requestId, allowedOrigin);
    }

    const nowMs = Date.now();
    const emailHash = await sha256Hex(email);
    const challengeId = `recovery_${emailHash.slice(0, 40)}`;
    const existing = await readAuthChallenge(env, challengeId);
    const remaining = getRemainingCooldownSeconds(existing, nowMs);
    if (remaining > 0 && existing) {
      return cooldownExceededResponse(remaining, existing.cooldownUntilMs, requestId, allowedOrigin);
    }

    const otp = generateSixDigitOtp();
    const secret = resolveOtpSecret(env);
    const otpHash = await hmacSha256Hex(secret, `${challengeId}:${otp}`);
    const expiresAtMs = nowMs + OTP_EXPIRY_SECONDS * 1000;
    const cooldownUntilMs = nowMs + AUTH_COOLDOWN_SECONDS * 1000;

    await writeAuthChallenge(env, {
      id: challengeId,
      kind: 'password_reset',
      emailHash,
      otpHash,
      attempts: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      createdAtMs: nowMs,
      expiresAtMs,
      cooldownUntilMs,
    });

    const template = buildRecoveryEmailTemplate({ otp });
    const delivery = await dispatchEmailViaWebhook(env, email, template);

    return jsonResponse(
      {
        ok: true,
        delivery,
        message: 'If an account matches that email address, recovery instructions have been sent.',
        expiresAt: new Date(expiresAtMs).toISOString(),
        retryAfterSeconds: AUTH_COOLDOWN_SECONDS,
        nextAllowedAt: new Date(cooldownUntilMs).toISOString(),
      },
      200,
      requestId,
      allowedOrigin
    );
  }

  return null;
}
