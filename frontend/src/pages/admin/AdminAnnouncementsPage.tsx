import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { formatIdr } from '@/data/creditPackages';
import { formatWibDateTime } from '@/data/tiers';
import { AdminShell } from '@/layouts/AdminShell';
import {
  fetchStudioAnnouncements,
  fetchSystemEventsMonitor,
  sanitizePlainText,
  saveAndBroadcastAnnouncement,
} from '@/services/stage3';
import type {
  AnnouncementAudience,
  AnnouncementSeverity,
  AuthUser,
  CmsPublishState,
  DailyResetCycleRecord,
  PurchaseRecord,
  StudioAnnouncementRecord,
  UserAnnouncement,
} from '@/types/auth';

type AnnTab = 'list' | 'compose' | 'system_events';

function SeverityBadge({ severity }: { severity: AnnouncementSeverity }) {
  const styles: Record<AnnouncementSeverity, string> = {
    info: 'border-accent-cyan/30 bg-accent-cyan/10 text-accent-cyan',
    success: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
    warning: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
    critical: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
  };
  return (
    <span className={`inline-flex rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${styles[severity]}`}>
      {severity}
    </span>
  );
}

function PublishStateBadge({ state }: { state: CmsPublishState }) {
  if (state === 'Published') {
    return (
      <span className="inline-flex rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
        PUBLISHED
      </span>
    );
  }
  if (state === 'Archived') {
    return (
      <span className="inline-flex rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[10px] text-dark-text-muted">
        ARCHIVED
      </span>
    );
  }
  return (
    <span className="inline-flex rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-400">
      DRAFT
    </span>
  );
}

export function AdminAnnouncementsPage() {
  return (
    <AdminShell title="Announcements" activeNavId="announcements">
      {({ staffRole, userProfile }) => (
        <AdminAnnouncementsContent staffRole={staffRole} userProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminAnnouncementsContent({
  staffRole,
  userProfile,
}: {
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [activeTab, setActiveTab] = useState<AnnTab>('list');
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<StudioAnnouncementRecord[]>([]);
  const [systemEvents, setSystemEvents] = useState<{
    resetCycles: DailyResetCycleRecord[];
    purchases: PurchaseRecord[];
    inboxAlerts: UserAnnouncement[];
  }>({ resetCycles: [], purchases: [], inboxAlerts: [] });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | CmsPublishState>('all');
  const [audienceFilter, setAudienceFilter] = useState<'all' | AnnouncementAudience>('all');

  // Composer state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [severity, setSeverity] = useState<AnnouncementSeverity>('info');
  const [priority, setPriority] = useState<'gold' | 'info' | 'account'>('info');
  const [audience, setAudience] = useState<AnnouncementAudience>('all_registered');
  const [tierMin, setTierMin] = useState(1);
  const [tierMax, setTierMax] = useState(9);
  const [targetUid, setTargetUid] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaHref, setCtaHref] = useState('');
  const [deliverToInboxes, setDeliverToInboxes] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [anns, sys] = await Promise.all([
        fetchStudioAnnouncements(),
        fetchSystemEventsMonitor(),
      ]);
      setItems(anns);
      setSystemEvents(sys);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load announcements',
        description: err instanceof Error ? err.message : 'Check Firestore connection.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const stats = useMemo(() => {
    const published = items.filter((i) => i.publishState === 'Published').length;
    const drafts = items.filter((i) => i.publishState === 'Draft').length;
    const totalDeliveries = items.reduce((s, i) => s + i.deliveryCount, 0);
    return {
      total: items.length,
      published,
      drafts,
      totalDeliveries,
      goldNotices: systemEvents.purchases.filter((p) => p.status === 'paid').length,
    };
  }, [items, systemEvents.purchases]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (stateFilter !== 'all' && item.publishState !== stateFilter) return false;
      if (audienceFilter !== 'all' && item.audience !== audienceFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [audienceFilter, items, searchQuery, stateFilter]);

  const resetComposer = () => {
    setEditingId(undefined);
    setTitle('');
    setMessage('');
    setSeverity('info');
    setPriority('info');
    setAudience('all_registered');
    setTierMin(1);
    setTierMax(9);
    setTargetUid('');
    setBadgeLabel('');
    setCtaLabel('');
    setCtaHref('');
    setDeliverToInboxes(true);
  };

  const loadIntoComposer = (item: StudioAnnouncementRecord) => {
    setEditingId(item.id);
    setTitle(item.title);
    setMessage(item.message);
    setSeverity(item.severity);
    setPriority(item.priority);
    setAudience(item.audience);
    setTierMin(item.tierMin ?? 1);
    setTierMax(item.tierMax ?? 9);
    setTargetUid(item.targetUid ?? '');
    setBadgeLabel(item.badgeLabel ?? '');
    setCtaLabel(item.ctaLabel ?? '');
    setCtaHref(item.ctaHref ?? '');
    setDeliverToInboxes(true);
    setActiveTab('compose');
  };

  const appendSafeFormatToken = (token: string) => {
    setMessage((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${token}`);
  };

  const handleSave = async (targetState: CmsPublishState) => {
    if (!isAdmin) return;
    if (!title.trim() || !message.trim()) {
      pushToast({ variant: 'error', title: 'Title and message body are required.' });
      return;
    }
    if (audience === 'specific_user' && !targetUid.trim()) {
      pushToast({ variant: 'error', title: 'Enter target user UID or email address.' });
      return;
    }
    setSaving(true);
    try {
      const res = await saveAndBroadcastAnnouncement({
        adminProfile: userProfile,
        id: editingId,
        title,
        message,
        severity,
        priority,
        audience,
        tierMin,
        tierMax,
        targetUid: targetUid.trim() || undefined,
        badgeLabel: badgeLabel.trim() || undefined,
        ctaLabel: ctaLabel.trim() || undefined,
        ctaHref: ctaHref.trim() || undefined,
        publishState: targetState,
        deliverToInboxes: targetState === 'Published' && deliverToInboxes,
      });
      pushToast({
        variant: 'success',
        title:
          targetState === 'Published'
            ? 'Studio announcement published'
            : `Saved announcement as ${targetState}`,
        description:
          res.deliveredCount > 0
            ? `Delivered to ${res.deliveredCount} registered user inbox(es).`
            : 'Updated studio_announcements registry.',
      });
      resetComposer();
      setActiveTab('list');
      void loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save announcement.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (item: StudioAnnouncementRecord) => {
    if (!isAdmin) return;
    try {
      await saveAndBroadcastAnnouncement({
        adminProfile: userProfile,
        id: item.id,
        title: item.title,
        message: item.message,
        severity: item.severity,
        priority: item.priority,
        audience: item.audience,
        tierMin: item.tierMin,
        tierMax: item.tierMax,
        targetUid: item.targetUid,
        badgeLabel: item.badgeLabel,
        ctaLabel: item.ctaLabel,
        ctaHref: item.ctaHref,
        publishState: 'Archived',
        deliverToInboxes: false,
      });
      pushToast({ variant: 'success', title: `Archived "${item.title}"` });
      void loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Archive failed',
        description: err instanceof Error ? err.message : 'Unable to archive.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-end">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            Operations · Stage 3
          </span>
          <h1 className="mt-1 font-display text-headline-lg text-dark-primary">
            Announcements & System Broadcasts
          </h1>
          <p className="mt-1 font-body text-body-md text-dark-text-secondary">
            Broadcast global studio notices, tier-targeted alerts, and monitor automated Gold purchase & 07:00 WIB daily refill events.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded border border-dark-border bg-dark-surface px-md py-sm font-label text-label-md text-dark-text-secondary hover:text-dark-primary disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            <span>Refresh</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                resetComposer();
                setActiveTab('compose');
              }}
              className="inline-flex items-center gap-1.5 rounded border border-accent-cyan/40 bg-accent-cyan/15 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/25"
            >
              <span className="material-symbols-outlined text-[16px]">campaign</span>
              <span>New Announcement</span>
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="flex items-start gap-md rounded-md border border-amber-500/30 bg-amber-500/10 p-md">
          <span className="material-symbols-outlined mt-0.5 text-[18px] text-amber-400">
            visibility
          </span>
          <div>
            <p className="font-title text-label-lg text-amber-300">
              Moderator Read-Only Inspection Scope
            </p>
            <p className="font-body text-body-sm text-dark-text-secondary">
              Moderators can audit published studio announcements and immutable system event logs. Only Tier 10 Administrators can compose, broadcast, or archive announcements.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Studio Notices
          </span>
          <p className="mt-1 font-display text-headline-md text-dark-primary tabular-nums">
            {stats.total}
          </p>
          <span className="font-mono text-[11px] text-emerald-400">{stats.published} published</span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Drafts Queued
          </span>
          <p className="mt-1 font-display text-headline-md text-amber-400 tabular-nums">
            {stats.drafts}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">Awaiting release</span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Inbox Deliveries
          </span>
          <p className="mt-1 font-display text-headline-md text-accent-cyan tabular-nums">
            {stats.totalDeliveries.toLocaleString('en-US')}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            Bell & profile synced
          </span>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Gold Purchase Events
          </span>
          <p className="mt-1 font-display text-headline-md text-amber-300 tabular-nums">
            {stats.goldNotices}
          </p>
          <span className="font-mono text-[11px] text-dark-text-muted">
            Auto-triggered on QRIS settlement
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-xs border-b border-dark-border pb-sm">
        {(
          [
            { id: 'list', label: `All Announcements (${items.length})`, icon: 'list_alt' },
            {
              id: 'compose',
              label: editingId ? 'Edit Announcement' : 'Create Announcement',
              icon: 'edit_note',
            },
            { id: 'system_events', label: 'System Events Monitor', icon: 'bolt' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded px-md py-sm font-label text-label-md transition-colors ${
              activeTab === tab.id
                ? 'border border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan'
                : 'border border-transparent text-dark-text-secondary hover:bg-dark-surface hover:text-dark-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: ANNOUNCEMENT DIRECTORY */}
      {activeTab === 'list' && (
        <div className="space-y-lg">
          <div className="grid gap-md rounded-md border border-dark-border bg-dark-surface p-md md:grid-cols-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, body, ID..."
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-text-muted focus:border-accent-cyan focus:outline-none"
            />
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as 'all' | CmsPublishState)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
            >
              <option value="all">All Publish States</option>
              <option value="Published">Published</option>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
            </select>
            <select
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value as 'all' | AnnouncementAudience)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
            >
              <option value="all">All Audience Scopes</option>
              <option value="public_and_registered">Public & Registered Bell</option>
              <option value="all_registered">All Registered Accounts</option>
              <option value="tier_range">Rank Tier Range</option>
              <option value="specific_user">Specific User</option>
            </select>
          </div>

          <div className="space-y-md">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-md border p-lg transition-colors ${
                  item.priority === 'gold'
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-dark-border bg-dark-surface'
                }`}
              >
                <div className="flex flex-col justify-between gap-md md:flex-row md:items-start">
                  <div className="space-y-xs">
                    <div className="flex flex-wrap items-center gap-xs">
                      <PublishStateBadge state={item.publishState} />
                      <SeverityBadge severity={item.severity} />
                      {item.priority === 'gold' && (
                        <span className="rounded border border-amber-400/40 bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                          GOLD PRIORITY
                        </span>
                      )}
                      <span className="rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[10px] text-dark-text-secondary">
                        {item.audience}
                        {item.audience === 'tier_range' ? ` (T${item.tierMin}-T${item.tierMax})` : ''}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-dark-primary">{item.title}</h3>
                    <p className="whitespace-pre-line font-body text-body-sm text-dark-text-secondary">
                      {item.message}
                    </p>
                    <p className="font-mono text-[11px] text-dark-text-muted">
                      ID: {item.id} · By {item.authorName} · Updated {formatWibDateTime(item.updatedAtMs)} ·{' '}
                      {item.deliveryCount} inbox deliveries
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-xs">
                    <button
                      type="button"
                      onClick={() => loadIntoComposer(item)}
                      className="rounded border border-dark-border bg-dark-background px-md py-xs font-label text-label-sm text-dark-primary hover:border-accent-cyan/50 hover:text-accent-cyan"
                    >
                      {isAdmin ? 'Edit' : 'Inspect'}
                    </button>
                    {isAdmin && item.publishState !== 'Archived' && (
                      <button
                        type="button"
                        onClick={() => void handleArchive(item)}
                        className="rounded border border-dark-border bg-dark-background px-md py-xs font-label text-label-sm text-dark-text-muted hover:border-rose-500/40 hover:text-rose-400"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {filteredItems.length === 0 && (
              <div className="rounded-md border border-dark-border bg-dark-surface p-3xl text-center text-dark-text-muted">
                No studio announcements match the active filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CREATE / EDIT COMPOSER */}
      {activeTab === 'compose' && (
        <div className="grid gap-xl lg:grid-cols-12">
          <div className="space-y-lg rounded-md border border-dark-border bg-dark-surface p-xl lg:col-span-7">
            <div className="flex items-center justify-between border-b border-dark-border pb-md">
              <h2 className="font-title text-title-lg text-dark-primary">
                {editingId ? `Editing ${editingId}` : 'Compose Studio Announcement'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetComposer}
                  className="font-mono text-[11px] text-accent-cyan hover:underline"
                >
                  Clear / New Draft
                </button>
              )}
            </div>

            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                Title (Plain Text)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Scheduled Maintenance Window for Media Tools"
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="font-mono text-[11px] uppercase text-dark-text-muted">
                  Message Body (HTML/Scripts Automatically Stripped)
                </label>
                {isAdmin && (
                  <div className="flex items-center gap-xs">
                    <button
                      type="button"
                      onClick={() => appendSafeFormatToken('- Bullet item')}
                      className="rounded border border-dark-border px-2 py-0.5 font-mono text-[10px] text-dark-text-secondary hover:text-dark-primary"
                    >
                      + Bullet
                    </button>
                    <button
                      type="button"
                      onClick={() => appendSafeFormatToken('[Notice] Key detail')}
                      className="rounded border border-dark-border px-2 py-0.5 font-mono text-[10px] text-dark-text-secondary hover:text-dark-primary"
                    >
                      + Tag
                    </button>
                  </div>
                )}
              </div>
              <textarea
                rows={5}
                disabled={!isAdmin}
                maxLength={1200}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a clear studio update, credit policy notice, or maintenance schedule..."
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
              />
            </div>

            <div className="grid gap-md sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Severity
                </label>
                <select
                  disabled={!isAdmin}
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as AnnouncementSeverity)}
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                >
                  <option value="info">Info</option>
                  <option value="success">Success</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Inbox Style
                </label>
                <select
                  disabled={!isAdmin}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'gold' | 'info' | 'account')}
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                >
                  <option value="info">Standard Studio Notice</option>
                  <option value="account">Account Priority Notice</option>
                  <option value="gold">Gold Priority Highlight</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Audience
                </label>
                <select
                  disabled={!isAdmin}
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                >
                  <option value="public_and_registered">Public + Registered Bell</option>
                  <option value="all_registered">All Registered Accounts</option>
                  <option value="tier_range">Rank Tier Cohort</option>
                  <option value="specific_user">Specific User (UID/Email)</option>
                </select>
              </div>
            </div>

            {audience === 'tier_range' && (
              <div className="grid gap-md sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Min Tier (1-10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    disabled={!isAdmin}
                    value={tierMin}
                    onChange={(e) => setTierMin(Number(e.target.value))}
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Max Tier (1-10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    disabled={!isAdmin}
                    value={tierMax}
                    onChange={(e) => setTierMax(Number(e.target.value))}
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                  />
                </div>
              </div>
            )}

            {audience === 'specific_user' && (
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Target Account UID or Email
                </label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  placeholder="Enter exact registered UID or email..."
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                />
              </div>
            )}

            <div className="grid gap-md sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  Optional Badge Label
                </label>
                <input
                  type="text"
                  maxLength={40}
                  disabled={!isAdmin}
                  value={badgeLabel}
                  onChange={(e) => setBadgeLabel(e.target.value)}
                  placeholder="STUDIO UPDATE"
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  maxLength={40}
                  disabled={!isAdmin}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="View Changelog"
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                  CTA Path
                </label>
                <input
                  type="text"
                  maxLength={200}
                  disabled={!isAdmin}
                  value={ctaHref}
                  onChange={(e) => setCtaHref(e.target.value)}
                  placeholder="/changelog"
                  className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                />
              </div>
            </div>

            {isAdmin && (
              <>
                <label className="flex items-center gap-sm rounded border border-dark-border bg-dark-background p-md text-body-sm text-dark-text-secondary">
                  <input
                    type="checkbox"
                    checked={deliverToInboxes}
                    onChange={(e) => setDeliverToInboxes(e.target.checked)}
                  />
                  <span>
                    Fan-out notification to matching active registered user inboxes (top-bar bell & Profile)
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-sm border-t border-dark-border pt-md">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('Draft')}
                    className="rounded border border-dark-border bg-dark-background px-lg py-sm font-label text-label-md text-dark-primary hover:border-dark-border-strong disabled:opacity-50"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('Published')}
                    className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-lg py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/30 disabled:opacity-50"
                  >
                    {saving ? 'Broadcasting...' : 'Publish Announcement'}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Live Preview */}
          <div className="space-y-lg lg:col-span-5">
            <div className="rounded-md border border-dark-border bg-dark-surface p-xl">
              <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                Live Sanitized Preview
              </span>
              <div
                className={`mt-md rounded-md border p-lg ${
                  priority === 'gold'
                    ? 'border-amber-500/50 bg-amber-500/10'
                    : 'border-dark-border bg-dark-background-elevated'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <SeverityBadge severity={severity} />
                  {badgeLabel && (
                    <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                      {sanitizePlainText(badgeLabel, 40)}
                    </span>
                  )}
                </div>
                <h3 className="mt-sm font-title text-title-md text-dark-primary">
                  {sanitizePlainText(title, 140) || 'Announcement title preview'}
                </h3>
                <p className="mt-xs whitespace-pre-line font-body text-body-sm text-dark-text-secondary">
                  {sanitizePlainText(message, 1200) ||
                    'Your sanitized plain-text broadcast content will appear here without raw HTML or unsafe scripts.'}
                </p>
                {ctaLabel && (
                  <p className="mt-md font-label text-label-md text-accent-cyan">
                    {sanitizePlainText(ctaLabel, 40)} → {sanitizePlainText(ctaHref || '/docs', 200)}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-md border border-dark-border bg-dark-surface p-xl">
              <h3 className="font-title text-label-lg text-dark-primary">
                Gold Priority Notice Policy
              </h3>
              <p className="mt-1 font-body text-body-sm text-dark-text-secondary">
                Purchased credits confirmation notices are permanently highlighted in gold in the customer&apos;s personal Announcement inbox upon QRIS settlement. Keep manual studio broadcasts clear, concise, and verified before publishing.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: IMMUTABLE SYSTEM EVENTS */}
      {activeTab === 'system_events' && (
        <div className="grid gap-xl lg:grid-cols-2">
          <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
            <h2 className="font-title text-title-md text-dark-primary">
              Recent 07:00 WIB Reset Cycles
            </h2>
            <div className="mt-md space-y-sm">
              {systemEvents.resetCycles.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded border border-dark-border bg-dark-background p-md text-body-sm"
                >
                  <div>
                    <p className="font-mono text-[12px] text-dark-primary">
                      {c.cycleDateWib} · {c.cohortId}
                    </p>
                    <p className="text-[12px] text-dark-text-muted">
                      Refilled {c.accountsRefilled} accounts (+{c.totalCreditsRestored.toLocaleString('en-US')} cr)
                    </p>
                  </div>
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] uppercase text-emerald-400">
                    {c.status}
                  </span>
                </div>
              ))}
              {systemEvents.resetCycles.length === 0 && (
                <p className="py-lg text-center text-body-sm text-dark-text-muted">
                  No daily reset cycles logged yet.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
            <h2 className="font-title text-title-md text-dark-primary">
              Recent Gold Purchase & Inbox Events
            </h2>
            <div className="mt-md space-y-sm">
              {systemEvents.purchases.slice(0, 8).map((p) => (
                <div
                  key={`${p.uid}_${p.id}`}
                  className="flex items-center justify-between rounded border border-amber-500/30 bg-amber-500/5 p-md text-body-sm"
                >
                  <div>
                    <p className="font-title text-label-md text-amber-300">
                      {p.packageName} (+{p.creditsAdded.toLocaleString('en-US')} cr)
                    </p>
                    <p className="font-mono text-[11px] text-dark-text-muted">
                      UID {p.uid.slice(0, 10)} · {formatIdr(p.amountIdr)} · {p.status.toUpperCase()}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-dark-text-muted">
                    {formatWibDateTime(p.createdAtMs)}
                  </span>
                </div>
              ))}
              {systemEvents.purchases.length === 0 && (
                <p className="py-lg text-center text-body-sm text-dark-text-muted">
                  No QRIS or admin purchase records yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminAnnouncementsPage;
