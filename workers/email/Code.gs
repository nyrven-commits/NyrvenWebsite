/**
 * NYRVEN — Production For Everything.
 * Google Apps Script Email Sender Webhook (Code.gs)
 *
 * Compatible with:
 * - Preview server: server.js (POST /api/auth/otp/send, /api/auth/recovery/send)
 * - Production Worker: workers/api/src/routes/auth.ts
 *
 * SETUP (Script Properties):
 * 1. Open Google Apps Script -> Project Settings -> Script Properties.
 * 2. Add property:
 *    - GAS_EMAIL_SECRET   = <your strong random secret, match with server env>
 *    - SENDER_NAME        = NYRVEN
 *    - REPLY_TO_EMAIL     = nyrven.project@gmail.com  (optional)
 *    - STUDIO_URL         = https://nyrven.site       (optional)
 * 3. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web app URL into GAS_EMAIL_WEBHOOK_URL.
 */

var CONFIG = {
  DEFAULT_SENDER_NAME: 'NYRVEN',
  DEFAULT_STUDIO_URL: 'https://nyrven.site',
  DEFAULT_REPLY_TO: 'nyrven.project@gmail.com',
  DEFAULT_COOLDOWN_MINUTES: 20,
  DEFAULT_EXPIRY_MINUTES: 5,
};

function getScriptProp_(key, fallback) {
  var value = PropertiesService.getScriptProperties().getProperty(key);
  return value && String(value).trim() ? String(value).trim() : fallback;
}

function constantTimeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  var len = Math.max(a.length, b.length);
  var mismatch = a.length === b.length ? 0 : 1;
  for (var i = 0; i < len; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    mismatch |= ca ^ cb;
  }
  return mismatch === 0;
}

function escapeHtml_(input) {
  return String(input == null ? '' : input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function isValidEmail_(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function sanitizeSafeUrl_(url) {
  var raw = String(url || '').trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(raw)) return raw;
  return '';
}

function extractOtpFromContent_(subject, text, html) {
  var sources = [String(text || ''), String(subject || ''), String(html || '')];
  for (var i = 0; i < sources.length; i++) {
    var m = sources[i].match(/\b(\d{6})\b/);
    if (m && m[1]) return m[1];
  }
  return '';
}

function formatWibNow_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', "dd MMM yyyy, HH:mm 'WIB'");
}

/**
 * Health check endpoint (open Web App URL in browser to verify deployment)
 */
function doGet() {
  var hasSecret = Boolean(getScriptProp_('GAS_EMAIL_SECRET', ''));
  return jsonResponse_({
    ok: true,
    service: 'nyrven-email-sender',
    secretConfigured: hasSecret,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Main webhook endpoint invoked by NYRVEN backend
 * Accepts JSON:
 * {
 *   secret: string,
 *   to: string,
 *   subject: string,
 *   text?: string,
 *   html?: string,
 *   // Optional structured hints:
 *   type?: 'verify_email' | 'reset_password' | 'announcement' | 'general',
 *   otp?: string,
 *   name?: string,
 *   expiresMinutes?: number,
 *   cooldownMinutes?: number,
 *   actionUrl?: string,
 *   actionLabel?: string,
 *   badge?: string
 * }
 */
function doPost(e) {
  try {
    var expectedSecret = getScriptProp_('GAS_EMAIL_SECRET', '');
    if (!expectedSecret) {
      return jsonResponse_({
        ok: false,
        error: {
          code: 'SECRET_NOT_CONFIGURED',
          message: 'Set GAS_EMAIL_SECRET in Apps Script Project Settings > Script Properties.',
        },
      });
    }

    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({
        ok: false,
        error: { code: 'EMPTY_BODY', message: 'Request body is required.' },
      });
    }

    var body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (_err) {
      return jsonResponse_({
        ok: false,
        error: { code: 'INVALID_JSON', message: 'Body must be valid JSON.' },
      });
    }

    var providedSecret = String(body.secret || '');
    if (!constantTimeEquals_(providedSecret, expectedSecret)) {
      return jsonResponse_({
        ok: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid webhook secret.' },
      });
    }

    var toEmail = String(body.to || '').trim().toLowerCase();
    if (!isValidEmail_(toEmail)) {
      return jsonResponse_({
        ok: false,
        error: { code: 'INVALID_RECIPIENT', message: 'Valid recipient email is required.' },
      });
    }

    var subject = String(body.subject || '[NYRVEN] Account Notification').trim().slice(0, 180);
    var plainText = String(body.text || '').trim();
    var rawHtml = String(body.html || '').trim();

    var isRecovery = /recovery|reset/i.test(String(body.type || '') + ' ' + subject);
    var isVerify = /verify|verification|otp/i.test(String(body.type || '') + ' ' + subject);

    var otpCode = /^\d{6}$/.test(String(body.otp || '').trim())
      ? String(body.otp).trim()
      : (isRecovery || isVerify ? extractOtpFromContent_(subject, plainText, rawHtml) : '');

    var badge = body.badge
      ? String(body.badge).trim()
      : isRecovery
        ? 'PASSWORD RECOVERY'
        : isVerify
          ? 'EMAIL VERIFICATION'
          : 'STUDIO NOTIFICATION';

    var heading = isRecovery
      ? 'Reset your NYRVEN password'
      : isVerify
        ? 'Verify your email address'
        : subject.replace(/^\[NYRVEN\]\s*/i, '');

    var introMessage = plainText
      ? plainText
      : isRecovery
        ? 'We received a request to reset the password for your NYRVEN account. Use the verification code below to continue.'
        : isVerify
          ? 'Use the 6-digit verification code below to confirm your email address and activate your NYRVEN account.'
          : 'Here is an update from NYRVEN.';

    var htmlBody = renderNyrvenEmailHtml_({
      badge: badge,
      heading: heading,
      recipientName: String(body.name || '').trim(),
      recipientEmail: toEmail,
      message: introMessage,
      otp: otpCode,
      expiresMinutes: Number(body.expiresMinutes) || CONFIG.DEFAULT_EXPIRY_MINUTES,
      cooldownMinutes: Number(body.cooldownMinutes) || CONFIG.DEFAULT_COOLDOWN_MINUTES,
      actionUrl: sanitizeSafeUrl_(body.actionUrl),
      actionLabel: String(body.actionLabel || 'Open NYRVEN').trim(),
      accentColor: isRecovery ? '#FF9F43' : isVerify ? '#36D7E8' : '#8B65FF',
      isSecurityEmail: Boolean(otpCode || isRecovery || isVerify),
      fallbackHtml: !otpCode && rawHtml && !plainText ? rawHtml : '',
    });

    var textFallback = plainText || (
      heading + '\n\n' +
      introMessage +
      (otpCode ? '\n\nCode: ' + otpCode + '\nExpires in ' + CONFIG.DEFAULT_EXPIRY_MINUTES + ' minutes.' : '') +
      '\n\n— NYRVEN Studio'
    );

    var senderName = getScriptProp_('SENDER_NAME', CONFIG.DEFAULT_SENDER_NAME);
    var replyTo = getScriptProp_('REPLY_TO_EMAIL', CONFIG.DEFAULT_REPLY_TO);

    var mailOptions = {
      to: toEmail,
      subject: subject,
      body: textFallback,
      htmlBody: htmlBody,
      name: senderName,
    };
    if (isValidEmail_(replyTo)) {
      mailOptions.replyTo = replyTo;
    }

    MailApp.sendEmail(mailOptions);

    return jsonResponse_({
      ok: true,
      delivered: true,
      to: toEmail,
      template: otpCode ? 'otp_card' : 'studio_notice',
      sentAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: {
        code: 'SEND_FAILED',
        message: err && err.message ? String(err.message) : 'Unexpected email dispatch error.',
      },
    });
  }
}

/**
 * Renders the NYRVEN dark editorial HTML email template
 * Table-based with inline CSS for Gmail, Apple Mail, and Outlook compatibility.
 */
function renderNyrvenEmailHtml_(opts) {
  var studioUrl = sanitizeSafeUrl_(getScriptProp_('STUDIO_URL', CONFIG.DEFAULT_STUDIO_URL)) || CONFIG.DEFAULT_STUDIO_URL;
  var badge = escapeHtml_(opts.badge || 'NYRVEN');
  var heading = escapeHtml_(opts.heading || 'Notification');
  var greeting = opts.recipientName ? 'Hi ' + escapeHtml_(opts.recipientName) + ',' : 'Hello,';
  var messageHtml = escapeHtml_(opts.message || '').replace(/\n/g, '<br/>');
  var accent = /^#[0-9a-fA-F]{6}$/.test(opts.accentColor || '') ? opts.accentColor : '#36D7E8';
  var timestampWib = escapeHtml_(formatWibNow_());
  var recipientEmail = escapeHtml_(opts.recipientEmail || '');

  var otpBlock = '';
  if (opts.otp && /^\d{6}$/.test(opts.otp)) {
    var spacedOtp = opts.otp.split('').join('&nbsp;&nbsp;');
    otpBlock = ''
      + '<tr><td style="padding: 8px 0 24px 0;">'
      + '  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0D0F12;border:1px solid #252A32;border-radius:12px;">'
      + '    <tr>'
      + '      <td align="center" style="padding:26px 16px 14px 16px;">'
      + '        <div style="font-family:\'Courier New\',Courier,monospace;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#737A86;margin-bottom:10px;">ONE-TIME VERIFICATION CODE</div>'
      + '        <div style="font-family:\'Courier New\',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:4px;color:#FFFFFF;line-height:1.2;">' + spacedOtp + '</div>'
      + '      </td>'
      + '    </tr>'
      + '    <tr>'
      + '      <td align="center" style="padding:0 16px 20px 16px;">'
      + '        <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#A5AAB4;line-height:1.5;">'
      + '          Expires in <strong style="color:' + accent + ';">' + escapeHtml_(opts.expiresMinutes) + ' minutes</strong>'
      + '          &nbsp;&middot;&nbsp;'
      + '          Resend available every <strong style="color:#F4F5F7;">' + escapeHtml_(opts.cooldownMinutes) + ' minutes</strong>'
      + '        </div>'
      + '      </td>'
      + '    </tr>'
      + '  </table>'
      + '</td></tr>';
  }

  var ctaBlock = '';
  if (opts.actionUrl) {
    ctaBlock = ''
      + '<tr><td align="left" style="padding:4px 0 24px 0;">'
      + '  <a href="' + escapeHtml_(opts.actionUrl) + '" target="_blank" style="display:inline-block;background-color:#F4F5F7;color:#08090B;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:700;padding:12px 24px;border-radius:8px;letter-spacing:0.2px;">'
      + escapeHtml_(opts.actionLabel || 'Open NYRVEN') + ' &rarr;'
      + '  </a>'
      + '</td></tr>';
  }

  var securityNote = '';
  if (opts.isSecurityEmail) {
    securityNote = ''
      + '<tr><td style="padding:0 0 8px 0;">'
      + '  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0D0F12;border:1px solid #252A32;border-radius:10px;">'
      + '    <tr>'
      + '      <td style="padding:14px 16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#A5AAB4;">'
      + '        <strong style="color:#F4F5F7;">Security notice:</strong> Never share this code with anyone. NYRVEN staff will never ask for your verification code or password. If you did not request this email, you can safely ignore it.'
      + '      </td>'
      + '    </tr>'
      + '  </table>'
      + '</td></tr>';
  }

  var mainContent = opts.fallbackHtml
    ? '<tr><td style="padding:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#A5AAB4;">' + opts.fallbackHtml + '</td></tr>'
    : '<tr><td style="padding:0 0 18px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#A5AAB4;">'
      + '<span style="color:#F4F5F7;">' + greeting + '</span><br/><br/>'
      + messageHtml
      + '</td></tr>';

  return '<!DOCTYPE html>'
    + '<html lang="en">'
    + '<head>'
    + '<meta charset="UTF-8" />'
    + '<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
    + '<meta name="color-scheme" content="dark" />'
    + '<meta name="supported-color-schemes" content="dark" />'
    + '<title>' + heading + ' — NYRVEN</title>'
    + '</head>'
    + '<body style="margin:0;padding:0;background-color:#08090B;-webkit-font-smoothing:antialiased;">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#08090B;padding:32px 16px;">'
    + '  <tr><td align="center">'
    + '    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#111419;border:1px solid #252A32;border-radius:16px;overflow:hidden;">'
    // Signature subtle rainbow spectral accent strip
    + '      <tr><td style="height:3px;line-height:3px;font-size:0;background:linear-gradient(90deg,#FF4D6D 0%,#FF9F43 18%,#F6D64A 35%,#45D483 52%,#36D7E8 68%,#4F8CFF 82%,#9B6BFF 92%,#F05AD5 100%);">&nbsp;</td></tr>'
    // Header
    + '      <tr><td style="padding:28px 32px 20px 32px;border-bottom:1px solid #252A32;">'
    + '        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
    + '          <tr>'
    + '            <td style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:800;letter-spacing:1.2px;color:#FFFFFF;">'
    + '              <a href="' + escapeHtml_(studioUrl) + '" target="_blank" style="color:#FFFFFF;text-decoration:none;">NYRVEN</a>'
    + '              <span style="display:block;font-family:\'Courier New\',Courier,monospace;font-size:10px;font-weight:400;letter-spacing:1.6px;color:#737A86;margin-top:4px;text-transform:uppercase;">Production For Everything.</span>'
    + '            </td>'
    + '            <td align="right" valign="top">'
    + '              <span style="font-family:\'Courier New\',Courier,monospace;font-size:10px;font-weight:700;letter-spacing:1.4px;color:' + accent + ';text-transform:uppercase;">' + badge + '</span>'
    + '            </td>'
    + '          </tr>'
    + '        </table>'
    + '      </td></tr>'
    // Body
    + '      <tr><td style="padding:28px 32px 24px 32px;">'
    + '        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
    + '          <tr><td style="padding:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:700;letter-spacing:-0.3px;line-height:1.3;color:#F4F5F7;">' + heading + '</td></tr>'
    +            mainContent
    +            otpBlock
    +            ctaBlock
    +            securityNote
    + '        </table>'
    + '      </td></tr>'
    // Footer
    + '      <tr><td style="padding:18px 32px 24px 32px;border-top:1px solid #252A32;background-color:#0D0F12;">'
    + '        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">'
    + '          <tr>'
    + '            <td style="font-family:\'Courier New\',Courier,monospace;font-size:11px;line-height:1.6;color:#737A86;">'
    + '              Sent to ' + (recipientEmail || 'your account') + ' &middot; ' + timestampWib + '<br/>'
    + '              &copy; ' + new Date().getFullYear() + ' NYRVEN Studio &middot; Independent Digital Studio'
    + '            </td>'
    + '          </tr>'
    + '        </table>'
    + '      </td></tr>'
    + '    </table>'
    + '  </td></tr>'
    + '</table>'
    + '</body>'
    + '</html>';
}

/**
 * Manual test helper: run this inside Apps Script editor to preview
 * the NYRVEN HTML email design in your own Gmail inbox.
 */
function testSendEmail() {
  var target = Session.getActiveUser().getEmail();
  if (!target) {
    throw new Error('Could not resolve active user email. Replace target with your test email.');
  }
  var otp = '482915';
  var html = renderNyrvenEmailHtml_({
    badge: 'EMAIL VERIFICATION',
    heading: 'Verify your email address',
    recipientName: 'Creator',
    recipientEmail: target,
    message: 'Use the 6-digit verification code below to confirm your email address and activate your NYRVEN account.',
    otp: otp,
    expiresMinutes: 5,
    cooldownMinutes: 20,
    actionUrl: getScriptProp_('STUDIO_URL', CONFIG.DEFAULT_STUDIO_URL),
    actionLabel: 'Open NYRVEN Studio',
    accentColor: '#36D7E8',
    isSecurityEmail: true,
    fallbackHtml: '',
  });
  MailApp.sendEmail({
    to: target,
    subject: '[NYRVEN] Verification Code: ' + otp,
    body: 'Your NYRVEN verification code is ' + otp + '. Expires in 5 minutes.',
    htmlBody: html,
    name: getScriptProp_('SENDER_NAME', CONFIG.DEFAULT_SENDER_NAME),
  });
  Logger.log('Test email sent to: ' + target);
}
