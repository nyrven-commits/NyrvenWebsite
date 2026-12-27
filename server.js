import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Map legacy Google Stitch relative filenames (e.g. ../home-desktop/HomeDesktop.html)
// to their organized paths under /refs without modifying the original reference files.
const PAGE_ROUTES = {
  'AboutDesktop.html': '/refs/public/pages/about/code.html',
  'AccountBannedDesktop.html': '/refs/user/account/account_banned/code.html',
  'AccountStatusDesktop.html': '/refs/user/account/account_status/code.html',
  'AdminAnalyticsDesktop.html': '/refs/admin/dashboard/analytics_reports/code.html',
  'AdminAnnouncementsDesktop.html': '/refs/admin/content/announcement_management/code.html',
  'AdminAuditDesktop.html': '/refs/admin/system/audit_log_viewer/code.html',
  'AdminChangelogDesktop.html': '/refs/admin/content/changelog_management/code.html',
  'AdminMiniProjectsDesktop.html': '/refs/admin/content/mini_projects_management/code.html',
  'AdminOverviewDesktop.html': '/refs/admin/dashboard/control_center_overview/code.html',
  'AdminPricingDesktop.html': '/refs/admin/credits/credit_package_custom_pricing_settings/code.html',
  'AdminProjectsDesktop.html': '/refs/admin/content/projects_management/code.html',
  'AdminRanksDesktop.html': '/refs/admin/users/rank_tier_configuration/code.html',
  'AdminResetsDesktop.html': '/refs/admin/credits/daily_reset_queue_cohort_monitor/code.html',
  'AdminRolesDesktop.html': '/refs/admin/users/role_permission_editor/code.html',
  'AdminSettingsDesktop.html': '/refs/admin/system/system_settings/code.html',
  'AdminToolRunsDesktop.html': '/refs/admin/tools/tool_operation_monitoring/code.html',
  'AdminToolsDesktop.html': '/refs/admin/tools/useful_tools_pricing/code.html',
  'AdminTransactionsDesktop.html': '/refs/admin/payments/qris_transactions_payment_reconciliation/code.html',
  'AdminUserDrawerDesktop.html': '/refs/admin/users/user_detail_moderation_drawer/code.html',
  'AdminUsersDesktop.html': '/refs/admin/users/user_management/code.html',
  'AdminVerifyDesktop.html': '/refs/admin/access/access_verification/code.html',
  'AdminWalletDialogDesktop.html': '/refs/admin/credits/wallet_credit_grant_deduct_dialog/code.html',
  'AdminWebhooksDesktop.html': '/refs/admin/payments/webhook_event_log/code.html',
  'BuyCreditsDesktop.html': '/refs/user/wallet/buy_credits/code.html',
  'ChangelogDesktop.html': '/refs/public/content/changelog/code.html',
  'DocsDesktop.html': '/refs/public/documentation/code.html',
  'FaqDesktop.html': '/refs/public/pages/faq/code.html',
  'ForgotPasswordDesktop.html': '/refs/user/auth/forgot_password/code.html',
  'HomeDesktop.html': '/refs/public/home/code.html',
  'LicenseDesktop.html': '/refs/public/legal/license/code.html',
  'LoginDesktop.html': '/refs/user/auth/sign_in/code.html',
  'MiniProjectDetailDesktop.html': '/refs/public/mini_projects/mini_project_detail/code.html',
  'PrivacyPolicyDesktop.html': '/refs/public/legal/privacy_policy/code.html',
  'ProfileDesktop.html': '/refs/user/profile/profile/code.html',
  'ProjectDetailDesktop.html': '/refs/public/projects/project_detail/code.html',
  'QrisCheckoutDesktop.html': '/refs/user/payments/qris_checkout/code.html',
  'RankDesktop.html': '/refs/user/progression/rank_progression/code.html',
  'RegisterDesktop.html': '/refs/user/auth/create_account/code.html',
  'ReportBugDesktop.html': '/refs/public/support/report_bug/code.html',
  'ResetPasswordDesktop.html': '/refs/user/auth/reset_password/code.html',
  'TermsDesktop.html': '/refs/public/legal/terms_of_service/code.html',
  'VerifyEmailDesktop.html': '/refs/user/auth/verify_email/code.html',
  'VerifySuccessDesktop.html': '/refs/user/auth/email_verified/code.html',
  'WalletDesktop.html': '/refs/user/wallet/my_wallet/code.html',
};

// Redirect legacy prototype links while preserving query strings.
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  const baseName = path.posix.basename(req.path);
  const target = PAGE_ROUTES[baseName];
  if (target) {
    const queryIndex = req.originalUrl.indexOf('?');
    const search = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    return res.redirect(302, target + search);
  }
  next();
});

// Serve the reference directory and images directly at /refs.
app.use('/refs', express.static(path.join(__dirname, 'refs')));

// Direct convenience routes.
app.get('/home', (_req, res) => res.redirect(302, '/refs/public/home/code.html'));
app.get('/admin', (_req, res) => res.redirect(302, '/refs/admin/dashboard/control_center_overview/code.html'));
app.get('/splash', (_req, res) => res.redirect(302, '/refs/system/splash_screen/code.html'));

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Root entry serves the NYRVEN reference index.
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((_req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`NYRVEN server listening at http://${HOST}:${PORT}`);
});
