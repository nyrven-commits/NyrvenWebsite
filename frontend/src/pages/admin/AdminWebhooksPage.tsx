import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '@/layouts/AdminShell';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import {
  DEFAULT_WEBHOOK_MONITORING,
  fetchAdminWebhookEvents,
  fetchWebhookMonitoringConfig,
  retryWebhookEventAdmin,
  saveWebhookMonitoringConfig,
} from '@/services/admin';
import type { AuthUser, WebhookEventRecord, WebhookMonitoringSettings } from '@/types/auth';

type DrawerTab = 'identity' | 'signature' | 'payload' | 'timeline';

const SIG_BADGE: Record<WebhookEventRecord['signatureStatus'], string> = {
  valid: 'border-success/40 bg-success/10 text-success',
  invalid: 'border-error/40 bg-error/10 text-error',
  missing: 'border-warning/40 bg-warning/10 text-warning',
  skipped_sandbox: 'border-spectral-purple/40 bg-spectral-purple/10 text-spectral-purple',
};

const PROC_BADGE: Record<WebhookEventRecord['processingStatus'], string> = {
  processed: 'border-success/40 bg-success/10 text-success',
  retried_ok: 'border-accent-cyan/40 bg-accent-cyan/10 text-accent-cyan',
  ignored_duplicate: 'border-light-border-strong bg-light-surface-raised text-light-text-muted dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-text-muted',
  ignored_sandbox: 'border-spectral-purple/40 bg-spectral-purple/10 text-spectral-purple',
  failed: 'border-error/40 bg-error/10 text-error',
  pending_retry: 'border-warning/40 bg-warning/10 text-warning',
};

export function AdminWebhooksPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<WebhookEventRecord[]>([]);
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [providerMode, setProviderMode] = useState<'buatqris' | 'preview'>('preview');
  const [monitoring, setMonitoring] = useState<WebhookMonitoringSettings>(DEFAULT_WEBHOOK_MONITORING);

  const [searchQuery, setSearchQuery] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('all');
  const [sigFilter, setSigFilter] = useState<'all' | WebhookEventRecord['signatureStatus']>('all');
  const [procFilter, setProcFilter] = useState<'all' | WebhookEventRecord['processingStatus']>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | '24h' | '7d'>('all');

  const [selectedEvent, setSelectedEvent] = useState<WebhookEventRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('identity');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  usePageMotion(pageRef, [loading]);

  const loadWebhooks = useCallback(async () => {
    setLoading(true);
    try {
      const [whRes, cfg] = await Promise.all([
        fetchAdminWebhookEvents(),
        fetchWebhookMonitoringConfig(),
      ]);
      setEvents(whRes.events);
      setWebhookConfigured(whRes.webhookConfigured);
      setProviderMode(whRes.providerMode);
      setMonitoring(cfg);
    } catch (err) {
      pushToast({
        title: 'Failed to load webhook event logs',
        description: err instanceof Error ? err.message : 'Ensure Admin permissions are active.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const kpis = useMemo(() => {
    let validSig = 0;
    let processed = 0;
    let failed = 0;
    let sandbox = 0;
    for (const ev of events) {
      if (ev.signatureStatus === 'valid') validSig += 1;
      if (ev.processingStatus === 'processed' || ev.processingStatus === 'retried_ok') processed += 1;
      if (ev.processingStatus === 'failed' || ev.signatureStatus === 'invalid') failed += 1;
      if (ev.processingStatus === 'ignored_sandbox') sandbox += 1;
    }
    return {
      total: events.length,
      validSig,
      processed,
      failed,
      sandbox,
    };
  }, [events]);

  const eventTypes = useMemo(() => {
    const s = new Set<string>();
    for (const e of events) s.add(e.eventType);
    return Array.from(s).sort();
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    return events.filter((ev) => {
      if (eventTypeFilter !== 'all' && ev.eventType !== eventTypeFilter) return false;
      if (sigFilter !== 'all' && ev.signatureStatus !== sigFilter) return false;
      if (procFilter !== 'all' && ev.processingStatus !== procFilter) return false;
      if (timeFilter === '24h' && now - ev.receivedAtMs > 24 * 3600 * 1000) return false;
      if (timeFilter === '7d' && now - ev.receivedAtMs > 7 * 24 * 3600 * 1000) return false;
      if (q) {
        const hay = `${ev.id} ${ev.eventType} ${ev.transactionId || ''} ${ev.invoiceId || ''} ${ev.idempotencyKey || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, searchQuery, eventTypeFilter, sigFilter, procFilter, timeFilter]);

  return (
    <AdminShell title="Webhook Event Logs">
      {({ staffRole, userProfile }) => {
        if (staffRole !== 'admin') {
          return (
            <div className="mx-auto max-w-4xl px-lg py-3xl lg:px-2xl">
              <div className="rounded-2xl border border-warning/40 bg-light-surface p-2xl dark:bg-dark-surface">
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-[28px] text-warning">security</span>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
                      STRICT ADMIN-ONLY TELEMETRY
                    </p>
                    <h1 className="font-headline text-headline-sm">Webhook Event Logs Restricted</h1>
                  </div>
                </div>
                <p className="mt-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Only Tier 10 Admin accounts can inspect BuatQris callback signatures, sanitized payloads, and retry queues.
                </p>
                <div className="mt-lg">
                  <Link
                    to="/admin"
                    className="inline-flex h-10 items-center rounded-md border border-light-border-strong px-lg font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong"
                  >
                    Return to Overview
                  </Link>
                </div>
              </div>
            </div>
          );
        }

        return (
          <AdminWebhooksBody
            pageRef={pageRef}
            staffRole={staffRole}
            userProfile={userProfile}
            loading={loading}
            loadWebhooks={loadWebhooks}
            events={filteredEvents}
            kpis={kpis}
            webhookConfigured={webhookConfigured}
            providerMode={providerMode}
            monitoring={monitoring}
            setMonitoring={setMonitoring}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            eventTypeFilter={eventTypeFilter}
            setEventTypeFilter={setEventTypeFilter}
            eventTypes={eventTypes}
            sigFilter={sigFilter}
            setSigFilter={setSigFilter}
            procFilter={procFilter}
            setProcFilter={setProcFilter}
            timeFilter={timeFilter}
            setTimeFilter={setTimeFilter}
            selectedEvent={selectedEvent}
            setSelectedEvent={setSelectedEvent}
            drawerTab={drawerTab}
            setDrawerTab={setDrawerTab}
            retryingId={retryingId}
            setRetryingId={setRetryingId}
            settingsOpen={settingsOpen}
            setSettingsOpen={setSettingsOpen}
            savingSettings={savingSettings}
            setSavingSettings={setSavingSettings}
            setEvents={setEvents}
          />
        );
      }}
    </AdminShell>
  );
}

interface BodyProps {
  pageRef: React.MutableRefObject<HTMLDivElement | null>;
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
  loading: boolean;
  loadWebhooks: () => Promise<void>;
  events: WebhookEventRecord[];
  setEvents: React.Dispatch<React.SetStateAction<WebhookEventRecord[]>>;
  kpis: { total: number; validSig: number; processed: number; failed: number; sandbox: number };
  webhookConfigured: boolean;
  providerMode: 'buatqris' | 'preview';
  monitoring: WebhookMonitoringSettings;
  setMonitoring: React.Dispatch<React.SetStateAction<WebhookMonitoringSettings>>;
  searchQuery: string;
  setSearchQuery: (s: string) => void;
  eventTypeFilter: string;
  setEventTypeFilter: (s: string) => void;
  eventTypes: string[];
  sigFilter: 'all' | WebhookEventRecord['signatureStatus'];
  setSigFilter: (s: 'all' | WebhookEventRecord['signatureStatus']) => void;
  procFilter: 'all' | WebhookEventRecord['processingStatus'];
  setProcFilter: (s: 'all' | WebhookEventRecord['processingStatus']) => void;
  timeFilter: 'all' | '24h' | '7d';
  setTimeFilter: (s: 'all' | '24h' | '7d') => void;
  selectedEvent: WebhookEventRecord | null;
  setSelectedEvent: (e: WebhookEventRecord | null) => void;
  drawerTab: DrawerTab;
  setDrawerTab: (t: DrawerTab) => void;
  retryingId: string | null;
  setRetryingId: (s: string | null) => void;
  settingsOpen: boolean;
  setSettingsOpen: (b: boolean) => void;
  savingSettings: boolean;
  setSavingSettings: (b: boolean) => void;
}

function AdminWebhooksBody(props: BodyProps) {
  const { pushToast } = useToast();
  const { loadWebhooks } = props;

  useEffect(() => {
    void loadWebhooks();
  }, [loadWebhooks]);

  const handleRetry = async (ev: WebhookEventRecord) => {
    props.setRetryingId(ev.id);
    try {
      const updated = await retryWebhookEventAdmin(
        {
          uid: props.userProfile.uid,
          name: props.userProfile.displayName,
          role: props.staffRole,
        },
        ev
      );
      props.setEvents((prev) => prev.map((item) => (item.id === ev.id ? updated : item)));
      props.setSelectedEvent(updated);
      pushToast({
        title: `Retried webhook ${ev.id}`,
        description: `Attempt #${updated.attempts} completed cleanly.`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Webhook retry blocked',
        description: err instanceof Error ? err.message : 'Unable to retry webhook delivery.',
        variant: 'error',
      });
    } finally {
      props.setRetryingId(null);
    }
  };

  const handleSaveSettings = async () => {
    props.setSavingSettings(true);
    try {
      await saveWebhookMonitoringConfig(
        { uid: props.userProfile.uid, name: props.userProfile.displayName },
        props.monitoring
      );
      props.setSettingsOpen(false);
      pushToast({ title: 'Webhook monitoring preferences saved', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Could not update monitoring settings.',
        variant: 'error',
      });
    } finally {
      props.setSavingSettings(false);
    }
  };

  const prettyPayload = useMemo(() => {
    if (!props.selectedEvent) return '{}';
    try {
      return JSON.stringify(JSON.parse(props.selectedEvent.sanitizedPayloadJson), null, 2);
    } catch {
      return props.selectedEvent.sanitizedPayloadJson;
    }
  }, [props.selectedEvent]);

  return (
    <div ref={props.pageRef} className="mx-auto flex w-full max-w-[1380px] flex-col gap-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="hero-enter-1 flex flex-wrap items-end justify-between gap-lg border-b border-light-border pb-xl dark:border-dark-border">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan">
            PAYMENTS · SIGNATURE VERIFICATION &amp; CALLBACK LOGS
          </span>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            Webhook Event Logs
          </h1>
          <p className="mt-1 max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            Real-time audit stream for incoming BuatQris callbacks with HMAC-SHA256 verification status, redacted payloads, and safe internal retries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => props.setSettingsOpen(true)}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border-strong bg-light-surface px-md font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <span className="material-symbols-outlined text-[18px]">tune</span>
            <span>Monitoring Settings</span>
          </button>
          <button
            type="button"
            onClick={() => void props.loadWebhooks()}
            disabled={props.loading}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md font-label text-label-md text-accent-cyan"
          >
            <span className={`material-symbols-outlined text-[18px] ${props.loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh Feed</span>
          </button>
        </div>
      </div>

      {/* Security & Endpoint Status Strip */}
      <section className="flex flex-wrap items-center justify-between gap-md rounded-xl border border-light-border bg-light-surface px-lg py-md dark:border-dark-border dark:bg-dark-surface">
        <div className="flex flex-wrap items-center gap-md font-mono text-[12px]">
          <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 text-accent-cyan">
            POST /api/webhooks/buatqris
          </span>
          <span className="text-light-text-secondary dark:text-dark-text-secondary">
            Mode: <strong className="text-light-on-surface dark:text-dark-primary">{props.providerMode.toUpperCase()}</strong>
          </span>
          <span
            className={
              props.webhookConfigured ? 'text-success' : 'text-warning'
            }
          >
            BQ_WEBHOOK_SECRET: {props.webhookConfigured ? 'CONFIGURED (HMAC-SHA256)' : 'NOT SET IN ENV'}
          </span>
        </div>
        <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
          Signing secrets &amp; raw bearer signatures are never exposed in logs
        </span>
      </section>

      {/* 5 KPI Cards */}
      <section className="grid grid-cols-2 gap-md lg:grid-cols-5">
        {[
          { label: 'Captured Events', value: props.kpis.total, accent: '' },
          { label: 'Valid Signatures', value: props.kpis.validSig, accent: 'text-success' },
          { label: 'Processed OK', value: props.kpis.processed, accent: 'text-accent-cyan' },
          { label: 'Failed / Invalid', value: props.kpis.failed, accent: 'text-error' },
          { label: 'Sandbox Ignored', value: props.kpis.sandbox, accent: 'text-spectral-purple' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              {item.label}
            </span>
            <p className={`mt-2 font-headline text-headline-sm tabular-nums ${item.accent}`}>
              {item.value.toLocaleString()}
            </p>
          </div>
        ))}
      </section>

      {/* Search + 4 Filters */}
      <section className="grid grid-cols-1 gap-md rounded-xl border border-light-border bg-light-surface p-md md:grid-cols-12 dark:border-dark-border dark:bg-dark-surface">
        <div className="md:col-span-4">
          <input
            type="search"
            value={props.searchQuery}
            onChange={(e) => props.setSearchQuery(e.target.value)}
            placeholder="Search event ID, TX ID, invoice, idempotency key..."
            className="h-10 w-full rounded-md border border-light-border bg-light-background px-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
          />
        </div>
        <div className="md:col-span-2">
          <select
            value={props.eventTypeFilter}
            onChange={(e) => props.setEventTypeFilter(e.target.value)}
            className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md dark:border-dark-border dark:bg-dark-background"
          >
            <option value="all">All Event Types</option>
            {props.eventTypes.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={props.sigFilter}
            onChange={(e) => props.setSigFilter(e.target.value as 'all' | WebhookEventRecord['signatureStatus'])}
            className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md dark:border-dark-border dark:bg-dark-background"
          >
            <option value="all">All Signatures</option>
            <option value="valid">Valid</option>
            <option value="invalid">Invalid</option>
            <option value="missing">Missing</option>
            <option value="skipped_sandbox">Sandbox Skipped</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={props.procFilter}
            onChange={(e) => props.setProcFilter(e.target.value as 'all' | WebhookEventRecord['processingStatus'])}
            className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md dark:border-dark-border dark:bg-dark-background"
          >
            <option value="all">All Outcomes</option>
            <option value="processed">Processed</option>
            <option value="retried_ok">Retried OK</option>
            <option value="ignored_duplicate">Duplicate Ignored</option>
            <option value="ignored_sandbox">Sandbox Ignored</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <select
            value={props.timeFilter}
            onChange={(e) => props.setTimeFilter(e.target.value as 'all' | '24h' | '7d')}
            className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md dark:border-dark-border dark:bg-dark-background"
          >
            <option value="all">All Time</option>
            <option value="24h">Last 24h</option>
            <option value="7d">Last 7 Days</option>
          </select>
        </div>
      </section>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
        <table className="w-full min-w-[860px] text-left">
          <thead>
            <tr className="border-b border-light-border font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
              <th className="px-lg py-md">Event &amp; ID</th>
              <th className="px-md py-md">TX / Invoice</th>
              <th className="px-md py-md">Signature</th>
              <th className="px-md py-md">Outcome</th>
              <th className="px-md py-md">HTTP / Attempts</th>
              <th className="px-md py-md">Received (WIB)</th>
              <th className="px-lg py-md text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {props.loading ? (
              <tr>
                <td colSpan={7} className="px-lg py-2xl text-center font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  Loading sanitized webhook telemetry...
                </td>
              </tr>
            ) : props.events.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-lg py-2xl text-center font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  No BuatQris webhook deliveries have been logged yet. Incoming requests to <code className="font-mono">/api/webhooks/buatqris</code> appear here automatically.
                </td>
              </tr>
            ) : (
              props.events.map((ev) => (
                <tr
                  key={ev.id}
                  onClick={() => {
                    props.setSelectedEvent(ev);
                    props.setDrawerTab('identity');
                  }}
                  className="cursor-pointer transition-colors hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                >
                  <td className="px-lg py-md">
                    <p className="font-mono text-mono-sm font-medium">{ev.eventType}</p>
                    <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {ev.id}
                    </p>
                  </td>
                  <td className="px-md py-md font-mono text-[12px]">
                    <p>{ev.transactionId || '—'}</p>
                    <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {ev.invoiceId || 'No external_id'}
                    </p>
                  </td>
                  <td className="px-md py-md">
                    <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${SIG_BADGE[ev.signatureStatus]}`}>
                      {ev.signatureStatus}
                    </span>
                  </td>
                  <td className="px-md py-md">
                    <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${PROC_BADGE[ev.processingStatus]}`}>
                      {ev.processingStatus}
                    </span>
                  </td>
                  <td className="px-md py-md font-mono text-[12px]">
                    HTTP {ev.httpCode} · #{ev.attempts}
                  </td>
                  <td className="px-md py-md font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    {formatWibDateTime(ev.receivedAtMs)}
                  </td>
                  <td className="px-lg py-md text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        props.setSelectedEvent(ev);
                        props.setDrawerTab('identity');
                      }}
                      className="rounded border border-light-border-strong px-sm py-1 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Event Detail 4-Tab Slide-Over Drawer */}
      {props.selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-dark-background/70 backdrop-blur-sm"
          onClick={() => props.setSelectedEvent(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Webhook Event Detail"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-start justify-between gap-md border-b border-light-border pb-lg dark:border-dark-border">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  WEBHOOK DELIVERY INSPECTOR
                </span>
                <h2 className="mt-1 font-headline text-title-lg">{props.selectedEvent.id}</h2>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  {props.selectedEvent.eventType} · HTTP {props.selectedEvent.httpCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => props.setSelectedEvent(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-light-border dark:border-dark-border"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-lg flex flex-wrap gap-xs border-b border-light-border pb-sm dark:border-dark-border">
              {(
                [
                  ['identity', 'Identity'],
                  ['signature', 'Request & Signature'],
                  ['payload', 'Sanitized Payload'],
                  ['timeline', 'Timeline & Retry'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.setDrawerTab(id)}
                  className={`rounded px-md py-1.5 font-mono text-[11px] ${
                    props.drawerTab === id
                      ? 'bg-accent-cyan/15 text-accent-cyan'
                      : 'text-light-text-secondary hover:bg-light-surface-raised dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-lg flex-1 space-y-lg">
              {props.drawerTab === 'identity' && (
                <div className="space-y-sm rounded-xl border border-light-border p-lg font-mono text-[12px] dark:border-dark-border">
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Provider</span>
                    <span>{props.selectedEvent.provider}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Transaction ID</span>
                    <span>{props.selectedEvent.transactionId || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Invoice / External ID</span>
                    <span>{props.selectedEvent.invoiceId || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Idempotency Key</span>
                    <span>{props.selectedEvent.idempotencyKey || '—'}</span>
                  </div>
                </div>
              )}

              {props.drawerTab === 'signature' && (
                <div className="space-y-md rounded-xl border border-light-border p-lg dark:border-dark-border">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      HMAC-SHA256 Check
                    </span>
                    <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${SIG_BADGE[props.selectedEvent.signatureStatus]}`}>
                      {props.selectedEvent.signatureStatus}
                    </span>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Safe Signature Fingerprint (Hashed)
                    </p>
                    <p className="mt-1 rounded bg-light-background p-sm font-mono text-[12px] dark:bg-dark-background">
                      {props.selectedEvent.signatureFingerprint || 'none'}
                    </p>
                  </div>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Raw webhook signing secrets and full HMAC headers are intentionally omitted from client logs.
                  </p>
                </div>
              )}

              {props.drawerTab === 'payload' && (
                <div className="space-y-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Redacted JSON Payload
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(prettyPayload);
                        pushToast({ title: 'Sanitized payload copied', variant: 'info' });
                      }}
                      className="font-mono text-[11px] text-accent-cyan hover:underline"
                    >
                      Copy JSON
                    </button>
                  </div>
                  <pre className="max-h-96 overflow-auto rounded-xl border border-light-border bg-light-background p-lg font-mono text-[12px] dark:border-dark-border dark:bg-dark-background">
                    {prettyPayload}
                  </pre>
                </div>
              )}

              {props.drawerTab === 'timeline' && (
                <div className="space-y-md">
                  <div className="rounded-xl border border-light-border p-lg font-mono text-[12px] dark:border-dark-border">
                    <p>Received (WIB): {formatWibDateTime(props.selectedEvent.receivedAtMs)}</p>
                    <p className="mt-1">Attempts: {props.selectedEvent.attempts}</p>
                    <p className="mt-1">Outcome: {props.selectedEvent.processingStatus}</p>
                    {props.selectedEvent.errorMessage && (
                      <p className="mt-2 text-error">Error: {props.selectedEvent.errorMessage}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={
                      props.retryingId === props.selectedEvent.id ||
                      props.selectedEvent.signatureStatus === 'invalid' ||
                      props.selectedEvent.signatureStatus === 'missing'
                    }
                    onClick={() => void handleRetry(props.selectedEvent!)}
                    className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[18px]">replay</span>
                    <span>
                      {props.retryingId === props.selectedEvent.id
                        ? 'Re-running handler...'
                        : 'Run Safe Internal Retry'}
                    </span>
                  </button>
                  {(props.selectedEvent.signatureStatus === 'invalid' ||
                    props.selectedEvent.signatureStatus === 'missing') && (
                    <p className="font-mono text-[11px] text-error">
                      Blocked: events failing HMAC signature validation cannot be reprocessed.
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Monitoring Settings Modal */}
      {props.settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-lg backdrop-blur-sm"
          onClick={() => !props.savingSettings && props.setSettingsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Webhook Monitoring Settings"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h2 className="font-headline text-title-lg">Webhook Monitoring Settings</h2>
            <div className="mt-lg space-y-md">
              <label className="flex items-center justify-between gap-md">
                <span className="font-body text-body-sm">Alert on invalid signature spikes</span>
                <input
                  type="checkbox"
                  checked={props.monitoring.alertOnSignatureFailure}
                  onChange={(e) =>
                    props.setMonitoring((m) => ({ ...m, alertOnSignatureFailure: e.target.checked }))
                  }
                />
              </label>
              <label className="flex items-center justify-between gap-md">
                <span className="font-body text-body-sm">Auto-ignore sandbox payloads</span>
                <input
                  type="checkbox"
                  checked={props.monitoring.autoIgnoreSandbox}
                  onChange={(e) =>
                    props.setMonitoring((m) => ({ ...m, autoIgnoreSandbox: e.target.checked }))
                  }
                />
              </label>
              <div>
                <label className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Consecutive Failure Threshold
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={props.monitoring.consecutiveFailThreshold}
                  onChange={(e) =>
                    props.setMonitoring((m) => ({
                      ...m,
                      consecutiveFailThreshold: Math.max(1, Number(e.target.value) || 3),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Log Retention Window (Days)
                </label>
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={props.monitoring.retentionDays}
                  onChange={(e) =>
                    props.setMonitoring((m) => ({
                      ...m,
                      retentionDays: Math.max(7, Number(e.target.value) || 90),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => props.setSettingsOpen(false)}
                className="h-10 rounded-md border border-light-border-strong px-lg font-label text-label-md dark:border-dark-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={props.savingSettings}
                onClick={() => void handleSaveSettings()}
                className="nyrven-primary-btn h-10 rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background"
              >
                {props.savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
