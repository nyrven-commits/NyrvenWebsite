export interface EmailTemplatePayload {
  subject: string;
  html: string;
  text: string;
}

export function buildVerificationEmailTemplate(params: {
  displayName?: string;
  otp: string;
  maskedEmail: string;
}): EmailTemplatePayload {
  const name = params.displayName?.trim() || 'Studio Member';
  return {
    subject: `[NYRVEN] Verification Code: ${params.otp}`,
    text: [
      `Hello ${name},`,
      '',
      `Your NYRVEN email verification code is: ${params.otp}`,
      `This code is bound to ${params.maskedEmail} and expires in 5 minutes (05:00).`,
      '',
      'Security policy:',
      '- Requesting a new code invalidates previous codes.',
      '- Maximum 5 verification attempts per challenge.',
      '- A strict 20-minute cooldown applies between code requests.',
      '',
      'NYRVEN — Production For Everything.',
    ].join('\n'),
    html: `
      <div style="background:#08090B;color:#F4F5F7;font-family:Inter,system-ui,sans-serif;padding:32px 20px;">
        <div style="max-width:520px;margin:0 auto;background:#111419;border:1px solid #252A32;border-radius:12px;padding:28px;">
          <p style="margin:0 0 8px;font-family:monospace;font-size:12px;letter-spacing:0.1em;color:#36D7E8;">NYRVEN STUDIO · VERIFICATION</p>
          <h1 style="margin:0 0 12px;font-size:22px;color:#F4F5F7;">Verify your email address</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#A5AAB4;">
            Hello ${name}, enter the 6-digit code below to verify <strong style="color:#F4F5F7;">${params.maskedEmail}</strong>.
          </p>
          <div style="background:#0D0F12;border:1px solid #343B46;border-radius:8px;padding:18px;text-align:center;margin-bottom:20px;">
            <span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.25em;color:#FFFFFF;">${params.otp}</span>
          </div>
          <p style="margin:0 0 8px;font-size:12px;color:#A5AAB4;">Expires in 5 minutes (05:00) · Maximum 5 attempts.</p>
          <p style="margin:0;font-size:12px;color:#737A86;">Strict 20-minute resend cooldown applies between code requests. Production For Everything.</p>
        </div>
      </div>
    `.trim(),
  };
}

export function buildRecoveryEmailTemplate(params: {
  otp: string;
}): EmailTemplatePayload {
  return {
    subject: `[NYRVEN] Password Recovery Code: ${params.otp}`,
    text: [
      'NYRVEN Account Recovery',
      '',
      `Your password reset code is: ${params.otp}`,
      'This recovery code expires in 5 minutes (05:00).',
      'A strict 20-minute cooldown applies between recovery requests.',
      '',
      'If you did not request a password reset, you can safely ignore this email.',
    ].join('\n'),
    html: `
      <div style="background:#08090B;color:#F4F5F7;font-family:Inter,system-ui,sans-serif;padding:32px 20px;">
        <div style="max-width:520px;margin:0 auto;background:#111419;border:1px solid #252A32;border-radius:12px;padding:28px;">
          <p style="margin:0 0 8px;font-family:monospace;font-size:12px;letter-spacing:0.1em;color:#36D7E8;">NYRVEN STUDIO · RECOVERY</p>
          <h1 style="margin:0 0 12px;font-size:22px;color:#F4F5F7;">Password recovery instructions</h1>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#A5AAB4;">
            Use this one-time verification code to authorize your NYRVEN password reset.
          </p>
          <div style="background:#0D0F12;border:1px solid #343B46;border-radius:8px;padding:18px;text-align:center;margin-bottom:20px;">
            <span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.25em;color:#FFFFFF;">${params.otp}</span>
          </div>
          <p style="margin:0 0 8px;font-size:12px;color:#A5AAB4;">Expires in 5 minutes (05:00) · Maximum 5 attempts.</p>
          <p style="margin:0;font-size:12px;color:#737A86;">Strict 20-minute cooldown applies between recovery requests. If this wasn't you, ignore this message.</p>
        </div>
      </div>
    `.trim(),
  };
}
