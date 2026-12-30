import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import { fetchAdminAuditLogs } from '@/services/admin';
import {
  DEFAULT_SYSTEM_SETTINGS,
  fetchSystemIntegrationStatus,
  fetchSystemSettings,
  saveSystemSettings,
} from '@/services/stage4';
import type {
  AdminAuditLog,
  AuthUser,
  SystemIntegrationStatus,
  SystemSettingsData,
  SystemSettingsDocument,
} from '@/types/auth';

type SettingsCategory =
  | 'general'
  | 'auth'
  | 'email'
  | 'payments'
  | 'security'
  | 'policies'
  | 'history';

const CATEGORIES: { id: SettingsCategory; label: string; icon: string }[] = [
  { id: 'general', label: 'General', icon: 'tune' },
  { id: 'auth', label: 'Authentication & OTP', icon: 'password' },
  { id: 'email', label: 'Email Delivery', icon: 'mail' },
  { id: 'payments', label: 'Payment Integration', icon: 'qr_code_2' },
  { id: 'security', label: 'Security & Privacy', icon: 'shield' },
  { id: 'policies', label: 'Operational Policies', icon: 'gavel' },
  { id: 'history', label: 'Configuration History', icon: 'history' },
];

export function AdminSettingsPage() {
  return (
    <AdminShell title="System Settings">
      {({ staffRole, userProfile }) => (
        <AdminSettingsInner isAdmin={staffRole === 'admin'} adminProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminSettingsInner({
  isAdmin,
  adminProfile,
}: {
  isAdmin: boolean;
  adminProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const [category, setCategory] = useState<SettingsCategory>('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [savedDoc, setSavedDoc] = useState<SystemSettingsDocument>({
    version: 1,
    settings: DEFAULT_SYSTEM_SETTINGS,
  });
  const [draft, setDraft] = useState<SystemSettingsData>(DEFAULT_SYSTEM_SETTINGS);
  const [integrationStatus, setIntegrationStatus] = useState<SystemIntegrationStatus | null>(null);
  const [historyLogs, setHistoryLogs] = useState<AdminAuditLog[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, status, logs] = await Promise.all([
        fetchSystemSettings(),
        fetchSystemIntegrationStatus(),
        fetchAdminAuditLogs(100).catch(() => []),
      ]);
      setSavedDoc(cfg);
      setDraft({ ...cfg.settings });
      setIntegrationStatus(status);
      setHistoryLogs(logs.filter((l) => l.action === 'SYSTEM_SETTINGS_UPDATE'));
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load system settings',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (isAdmin) {
      void loadAll();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadAll]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedDoc.settings),
    [draft, savedDoc.settings]
  );

  const pendingIntegrationsCount = useMemo(() => {
    if (!integrationStatus) return 0;
    let count = 0;
    if (!integrationStatus.buatQrisConfigured) count += 1;
    if (!integrationStatus.webhookSecretConfigured) count += 1;
    if (!integrationStatus.emailWebhookConfigured) count += 1;
    return count;
  }, [integrationStatus]);

  const updateField = <K extends keyof SystemSettingsData>(key: K, value: SystemSettingsData[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handlePublish = async () => {
    if (!reason.trim()) {
      pushToast({ variant: 'error', title: 'Audit reason is required' });
      return;
    }
    setSaving(true);
    try {
      const updated = await saveSystemSettings({
        adminProfile,
        nextVersion: savedDoc.version + 1,
        settings: draft,
        reason: reason.trim(),
      });
      setSavedDoc(updated);
      setDraft({ ...updated.settings });
      setConfirmOpen(false);
      setReason('');
      pushToast({ variant: 'success', title: `System settings v${updated.version} saved` });
      const logs = await fetchAdminAuditLogs(100).catch(() => []);
      setHistoryLogs(logs.filter((l) => l.action === 'SYSTEM_SETTINGS_UPDATE'));
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-[1440px] px-lg py-2xl lg:px-2xl">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-2xl text-center">
          <span className="material-symbols-outlined text-[36px] text-warning">shield_lock</span>
          <h1 className="mt-md font-headline text-headline-sm text-dark-primary">
            Admin Access Required
          </h1>
          <p className="mx-auto mt-xs max-w-md text-body-sm text-dark-secondary">
            Global platform configuration and integration readiness checks require Tier 10 Admin privileges.
          </p>
          <Link
            to="/admin"
            className="mt-lg inline-flex items-center rounded border border-dark-border-strong bg-dark-surface-raised px-md py-sm text-label-md text-dark-primary"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-cyan">
            System Configuration · v{savedDoc.version}
          </p>
          <h1 className="mt-xs font-headline text-headline-md text-dark-primary">
            System Settings
          </h1>
          <p className="mt-xs text-body-sm text-dark-secondary">
            Manage global studio parameters, operational policies, and read-only server integration readiness.
            {savedDoc.updatedAtMs
              ? ` Updated ${formatWibDateTime(savedDoc.updatedAtMs)}.`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-xs rounded border border-dark-border bg-dark-surface px-md py-sm text-label-md text-dark-primary hover:border-dark-border-strong"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
          {isDirty && (
            <button
              type="button"
              onClick={() => setDraft({ ...savedDoc.settings })}
              className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary hover:text-dark-primary"
            >
              Discard Draft
            </button>
          )}
          <button
            type="button"
            disabled={!isDirty}
            onClick={() => setConfirmOpen(true)}
            className="rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background hover:opacity-90 disabled:opacity-40"
          >
            Review & Save
          </button>
        </div>
      </div>

      {/* Status Strip */}
      <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Configuration</p>
          <p className="mt-sm font-headline text-headline-sm text-success">Active</p>
          <p className="mt-xs text-body-xs text-dark-secondary">Synced with Firestore app_config</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Payment Mode</p>
          <p className="mt-sm font-headline text-headline-sm text-accent-cyan">
            {integrationStatus?.providerMode === 'buatqris' ? 'BuatQris Live' : 'Preview Mode'}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Server-side env secrets only</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Pending Env Vars</p>
          <p className="mt-sm font-headline text-headline-sm tabular-nums text-warning">
            {loading ? '—' : `${pendingIntegrationsCount} Items`}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">Configured outside client UI</p>
        </div>
        <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
          <p className="font-mono text-[11px] uppercase text-dark-muted">Maintenance Mode</p>
          <p
            className={`mt-sm font-headline text-headline-sm ${
              draft.maintenanceMode ? 'text-warning' : 'text-dark-primary'
            }`}
          >
            {draft.maintenanceMode ? 'Enabled' : 'Off'}
          </p>
          <p className="mt-xs text-body-xs text-dark-secondary">
            Guest starter: {draft.guestStarterCredits} cr
          </p>
        </div>
      </div>

      {/* Category Sidebar + Detail Panel */}
      <div className="grid gap-xl lg:grid-cols-[260px_1fr]">
        <aside className="rounded-xl border border-dark-border bg-dark-surface p-sm">
          <p className="px-sm py-xs font-mono text-[10px] uppercase tracking-wider text-dark-muted">
            Categories ({CATEGORIES.length})
          </p>
          <nav className="mt-xs space-y-1">
            {CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                className={`flex w-full items-center gap-sm rounded-md px-sm py-sm text-left text-body-sm transition-colors ${
                  category === item.id
                    ? 'border border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                    : 'border border-transparent text-dark-secondary hover:bg-dark-surface-raised hover:text-dark-primary'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="rounded-xl border border-dark-border bg-dark-surface p-xl">
          {category === 'general' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">General Configuration</h2>
                <p className="text-body-xs text-dark-muted">Studio identity and regional WIB defaults.</p>
              </div>
              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Studio Name
                  </label>
                  <input
                    type="text"
                    value={draft.studioName}
                    onChange={(e) => updateField('studioName', e.target.value)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Support Email
                  </label>
                  <input
                    type="email"
                    value={draft.supportEmail}
                    onChange={(e) => updateField('supportEmail', e.target.value)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Brand Tagline
                  </label>
                  <input
                    type="text"
                    value={draft.studioTagline}
                    onChange={(e) => updateField('studioTagline', e.target.value)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Timezone
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${draft.timezone} · ${draft.displayTimezone}`}
                    className="w-full rounded-md border border-dark-border bg-dark-background/50 px-md py-sm font-mono text-body-xs text-dark-secondary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Guest Starter Balance (Non-refilling)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={draft.guestStarterCredits}
                    onChange={(e) => updateField('guestStarterCredits', Number(e.target.value) || 0)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {category === 'auth' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Authentication & OTP</h2>
                <p className="text-body-xs text-dark-muted">
                  Account registration rules and 20-minute resend cooldown policy.
                </p>
              </div>
              <div className="grid gap-md sm:grid-cols-3">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    OTP Cooldown (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={draft.otpCooldownMinutes}
                    onChange={(e) => updateField('otpCooldownMinutes', Number(e.target.value) || 20)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    OTP Expiry (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={draft.otpExpiryMinutes}
                    onChange={(e) => updateField('otpExpiryMinutes', Number(e.target.value) || 5)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Max OTP Attempts
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={10}
                    value={draft.maxOtpAttempts}
                    onChange={(e) => updateField('maxOtpAttempts', Number(e.target.value) || 5)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
              </div>
              <div className="space-y-sm">
                <label className="flex items-center justify-between rounded-lg border border-dark-border bg-dark-background p-md">
                  <div>
                    <p className="font-medium text-dark-primary">Allow New Registrations</p>
                    <p className="text-body-xs text-dark-muted">Toggle public account sign-up availability.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.registrationEnabled}
                    onChange={(e) => updateField('registrationEnabled', e.target.checked)}
                    className="h-4 w-4 accent-[#36D7E8]"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-dark-border bg-dark-background p-md">
                  <div>
                    <p className="font-medium text-dark-primary">Require Verified Email for Tools</p>
                    <p className="text-body-xs text-dark-muted">Gate tool executions behind verified account email.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.requireVerifiedEmailForTools}
                    onChange={(e) => updateField('requireVerifiedEmailForTools', e.target.checked)}
                    className="h-4 w-4 accent-[#36D7E8]"
                  />
                </label>
              </div>
            </div>
          )}

          {category === 'email' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Email Delivery</h2>
                <p className="text-body-xs text-dark-muted">
                  Read-only server environment check. Webhook secrets are managed strictly via server env vars.
                </p>
              </div>
              <div className="divide-y divide-dark-border rounded-lg border border-dark-border bg-dark-background">
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">Custom Email Webhook (GAS_EMAIL_WEBHOOK_URL)</span>
                  <span
                    className={`font-mono text-[12px] ${
                      integrationStatus?.emailWebhookConfigured ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {integrationStatus?.emailWebhookConfigured ? 'Configured' : 'Fallback Active'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">ImageKit Media Storage (IMAGEKIT_*)</span>
                  <span
                    className={`font-mono text-[12px] ${
                      integrationStatus?.imageKitConfigured ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {integrationStatus?.imageKitConfigured ? 'Configured' : 'Local Fallback'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">Server Runtime Cooldown</span>
                  <span className="font-mono text-[12px] text-accent-cyan">
                    {integrationStatus?.otpCooldownMinutes ?? 20} minutes
                  </span>
                </div>
              </div>
              <p className="text-body-xs text-dark-muted">
                When the optional email webhook is not set, OTP and recovery routes automatically use Firebase email link fallback without exposing any credentials to the browser.
              </p>
            </div>
          )}

          {category === 'payments' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Payment Integration (BuatQris)</h2>
                <p className="text-body-xs text-dark-muted">
                  Read-only readiness check. API keys and webhook signing secrets never appear in the browser.
                </p>
              </div>
              <div className="divide-y divide-dark-border rounded-lg border border-dark-border bg-dark-background">
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">Gateway Mode</span>
                  <span className="font-mono text-[12px] text-accent-cyan">
                    {integrationStatus?.providerMode === 'buatqris' ? 'Live BuatQris' : 'Preview Mode'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">BuatQris Account Credentials</span>
                  <span
                    className={`font-mono text-[12px] ${
                      integrationStatus?.buatQrisConfigured ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {integrationStatus?.buatQrisConfigured ? 'Configured' : 'Not Configured'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-md">
                  <span className="text-dark-primary">HMAC Webhook Signing Secret</span>
                  <span
                    className={`font-mono text-[12px] ${
                      integrationStatus?.webhookSecretConfigured ? 'text-success' : 'text-warning'
                    }`}
                  >
                    {integrationStatus?.webhookSecretConfigured ? 'Configured' : 'Not Configured'}
                  </span>
                </div>
              </div>
              <label className="flex items-center justify-between rounded-lg border border-dark-border bg-dark-background p-md">
                <div>
                  <p className="font-medium text-dark-primary">Exclude Sandbox Orders from Reports</p>
                  <p className="text-body-xs text-dark-muted">Prevent test callbacks from settling live balances.</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.sandboxOrdersExcluded}
                  onChange={(e) => updateField('sandboxOrdersExcluded', e.target.checked)}
                  className="h-4 w-4 accent-[#36D7E8]"
                />
              </label>
            </div>
          )}

          {category === 'security' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Security & Privacy</h2>
                <p className="text-body-xs text-dark-muted">
                  Maintenance controls, immutable audit policy, and runtime safety guards.
                </p>
              </div>
              <label className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning/5 p-md">
                <div>
                  <p className="font-medium text-dark-primary">Maintenance Mode</p>
                  <p className="text-body-xs text-dark-muted">
                    Display studio maintenance notice to visitors during critical upgrades.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.maintenanceMode}
                  onChange={(e) => updateField('maintenanceMode', e.target.checked)}
                  className="h-4 w-4 accent-[#F6D64A]"
                />
              </label>
              <div>
                <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                  Maintenance Notice Message
                </label>
                <textarea
                  rows={2}
                  value={draft.maintenanceMessage}
                  onChange={(e) => updateField('maintenanceMessage', e.target.value)}
                  className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                />
              </div>
              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Audit Retention (days)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={draft.auditRetentionDays}
                    onChange={(e) => updateField('auditRetentionDays', Number(e.target.value) || 365)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Node Runtime
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={integrationStatus?.nodeVersion ?? 'Active'}
                    className="w-full rounded-md border border-dark-border bg-dark-background/50 px-md py-sm font-mono text-body-xs text-dark-secondary"
                  />
                </div>
              </div>
            </div>
          )}

          {category === 'policies' && (
            <div className="space-y-lg">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Operational Policies</h2>
                <p className="text-body-xs text-dark-muted">
                  Daily credit refill-to-cap schedule, cooldowns, and refund window limits.
                </p>
              </div>
              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Daily Refill Hour (WIB)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={draft.dailyResetHourWib}
                    onChange={(e) => updateField('dailyResetHourWib', Number(e.target.value) || 7)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Display Name Cooldown (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={draft.displayNameCooldownDays}
                    onChange={(e) =>
                      updateField('displayNameCooldownDays', Number(e.target.value) || 14)
                    }
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                    Tool Refund Window (hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={draft.refundWindowHours}
                    onChange={(e) => updateField('refundWindowHours', Number(e.target.value) || 72)}
                    className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {category === 'history' && (
            <div className="space-y-md">
              <div>
                <h2 className="font-headline text-title-lg text-dark-primary">Configuration History</h2>
                <p className="text-body-xs text-dark-muted">Immutable settings change trail.</p>
              </div>
              {historyLogs.length === 0 ? (
                <p className="py-xl text-center text-body-sm text-dark-muted">
                  No system settings revisions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-dark-border rounded-lg border border-dark-border bg-dark-background">
                  {historyLogs.map((log) => (
                    <div key={log.id} className="flex flex-col gap-xs p-md sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium text-dark-primary">{log.summary}</p>
                        <p className="text-body-xs text-dark-secondary">
                          {log.actorName} {log.reason ? `· ${log.reason}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-dark-muted">
                        {formatWibDateTime(log.createdAtMs)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Save Confirm Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-md">
          <div className="w-full max-w-md rounded-xl border border-dark-border-strong bg-dark-surface p-xl">
            <h2 className="font-headline text-title-lg text-dark-primary">
              Save System Settings v{savedDoc.version + 1}
            </h2>
            <p className="mt-xs text-body-sm text-dark-secondary">
              Settings are persisted in Firestore app_config and logged to the immutable audit trail.
            </p>
            <div className="mt-lg">
              <label className="mb-xs block font-mono text-[11px] uppercase text-dark-muted">
                Reason for Change
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe why system settings are being updated..."
                className="w-full rounded-md border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-muted focus:border-accent-cyan focus:outline-none"
              />
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
                className="rounded border border-dark-border px-md py-sm text-label-md text-dark-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handlePublish()}
                className="rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
