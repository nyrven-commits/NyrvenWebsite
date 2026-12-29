import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '@/layouts/AdminShell';
import { PUBLIC_TIERS, formatCountdownHms, formatWibDateTime, getSecondsUntilNextWibReset } from '@/data/tiers';
import { fetchAdminOverviewBundle, type AdminOverviewBundle } from '@/services/admin';

type DateRangeKey = '24h' | '7d' | '30d' | '90d' | 'custom';
type ChartMetricKey = 'revenue' | 'orders' | 'credits_sold' | 'registrations' | 'tool_runs' | 'credit_spend';

const DAY_MS = 24 * 60 * 60 * 1000;

function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX.toFixed(2)} ${p0.y.toFixed(2)}, ${midX.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}

export default function AdminOverviewPage() {
  return (
    <AdminShell title="Control Center Overview">
      {({ staffRole }) => <OverviewWorkspace staffRole={staffRole} />}
    </AdminShell>
  );
}

function OverviewWorkspace({ staffRole }: { staffRole: 'admin' | 'moderator' }) {
  const [rangeKey, setRangeKey] = useState<DateRangeKey>('30d');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date(Date.now() - 14 * DAY_MS);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [metricTab, setMetricTab] = useState<ChartMetricKey>(
    staffRole === 'admin' ? 'revenue' : 'registrations'
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bundle, setBundle] = useState<AdminOverviewBundle | null>(null);
  const [resetSeconds, setResetSeconds] = useState(() => getSecondsUntilNextWibReset());

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchAdminOverviewBundle(staffRole);
      setBundle(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load Control Center telemetry from Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, [staffRole]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (staffRole === 'moderator' && (metricTab === 'revenue' || metricTab === 'orders' || metricTab === 'credits_sold')) {
      setMetricTab('registrations');
    }
  }, [staffRole, metricTab]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setResetSeconds(getSecondsUntilNextWibReset());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const windowBounds = useMemo(() => {
    const now = Date.now();
    if (rangeKey === '24h') return { startMs: now - DAY_MS, endMs: now, buckets: 12 };
    if (rangeKey === '7d') return { startMs: now - 7 * DAY_MS, endMs: now, buckets: 7 };
    if (rangeKey === '30d') return { startMs: now - 30 * DAY_MS, endMs: now, buckets: 10 };
    if (rangeKey === '90d') return { startMs: now - 90 * DAY_MS, endMs: now, buckets: 12 };
    const startParsed = Date.parse(`${customStart}T00:00:00+07:00`);
    const endParsed = Date.parse(`${customEnd}T23:59:59+07:00`);
    const startMs = Number.isFinite(startParsed) ? startParsed : now - 14 * DAY_MS;
    const endMs = Number.isFinite(endParsed) && endParsed > startMs ? endParsed : now;
    return { startMs, endMs, buckets: 10 };
  }, [rangeKey, customStart, customEnd]);

  const metrics = useMemo(() => {
    const users = bundle?.users ?? [];
    const purchases = bundle?.purchases ?? [];
    const ledger = bundle?.ledgerEntries ?? [];
    const activities = bundle?.activities ?? [];
    const auditLogs = bundle?.auditLogs ?? [];

    const { startMs, endMs } = windowBounds;
    const inWindow = (ms: number | undefined) =>
      typeof ms === 'number' && ms >= startMs && ms <= endMs;

    const paidPurchases = purchases.filter((p) => p.status === 'paid' && inWindow(p.paidAtMs ?? p.createdAtMs));
    const pendingPurchases = purchases.filter((p) => p.status === 'pending');
    const expiredOrFailedPurchases = purchases.filter((p) => (p.status === 'expired' || p.status === 'failed') && inWindow(p.createdAtMs));

    const grossRevenueIdr = paidPurchases.reduce((sum, p) => sum + (p.totalAmountIdr ?? p.amountIdr ?? 0), 0);
    const totalCreditsSold = paidPurchases.reduce((sum, p) => sum + (p.creditsAdded || 0), 0);

    const activeUsers = users.filter((u) => u.status === 'active').length;
    const verifiedUsers = users.filter((u) => u.emailVerified).length;
    const suspendedUsers = users.filter((u) => u.status === 'suspended').length;
    const bannedUsers = users.filter((u) => u.status === 'banned').length;
    const newSignupsInWindow = users.filter((u) => inWindow(u.createdAtMs)).length;

    const totalDailyCreditsInCirculation = users.reduce((s, u) => s + (u.dailyCredits || 0), 0);
    const totalDailyCap = users.reduce((s, u) => s + (u.dailyCap || 0), 0);
    const totalPurchasedPool = users.reduce((s, u) => s + (u.purchasedCredits || 0), 0);
    const refillEligibleCount = users.filter(
      (u) => u.status === 'active' && u.tier !== 10 && u.dailyCredits < u.dailyCap
    ).length;

    const windowActivities = activities.filter((a) => inWindow(a.createdAtMs));
    const completedRuns = windowActivities.filter((a) => a.status === 'completed').length;
    const totalSpendCredits = ledger
      .filter((l) => l.type === 'spend' && inWindow(l.createdAtMs))
      .reduce((s, l) => s + Math.abs(l.amountDelta), 0);

    const tierBreakdown = [
      ...PUBLIC_TIERS.map((t) => ({
        label: `T${t.level} ${t.name}`,
        count: users.filter((u) => u.tier === t.level).length,
        barCls: t.barCls,
      })),
      {
        label: 'T10 Staff',
        count: users.filter((u) => u.tier === 10).length,
        barCls: 'bg-accent-cyan',
      },
    ];

    const toolGroupMap = new Map<string, { name: string; count: number; credits: number }>();
    for (const act of windowActivities) {
      const existing = toolGroupMap.get(act.toolName) ?? { name: act.toolName, count: 0, credits: 0 };
      existing.count += 1;
      existing.credits += act.creditsUsed || 0;
      toolGroupMap.set(act.toolName, existing);
    }
    const topTools = Array.from(toolGroupMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      users,
      auditLogs,
      paidPurchases,
      pendingPurchases,
      expiredOrFailedPurchases,
      grossRevenueIdr,
      totalCreditsSold,
      activeUsers,
      verifiedUsers,
      suspendedUsers,
      bannedUsers,
      newSignupsInWindow,
      totalDailyCreditsInCirculation,
      totalDailyCap,
      totalPurchasedPool,
      refillEligibleCount,
      windowActivities,
      completedRuns,
      totalSpendCredits,
      tierBreakdown,
      topTools,
      ledgerInWindowCount: ledger.filter((l) => inWindow(l.createdAtMs)).length,
    };
  }, [bundle, windowBounds]);

  const chartData = useMemo(() => {
    const { startMs, endMs, buckets } = windowBounds;
    const span = Math.max(1, endMs - startMs);
    const step = span / buckets;

    const points = Array.from({ length: buckets }, (_, i) => {
      const bStart = startMs + i * step;
      const bEnd = i === buckets - 1 ? endMs + 1 : startMs + (i + 1) * step;
      const midDate = new Date((bStart + bEnd) / 2);
      const label =
        rangeKey === '24h'
          ? midDate.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
          : midDate.toLocaleDateString('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short' });

      let value = 0;
      if (metricTab === 'revenue') {
        value = (bundle?.purchases ?? [])
          .filter((p) => p.status === 'paid' && (p.paidAtMs ?? p.createdAtMs) >= bStart && (p.paidAtMs ?? p.createdAtMs) < bEnd)
          .reduce((s, p) => s + (p.totalAmountIdr ?? p.amountIdr ?? 0), 0);
      } else if (metricTab === 'orders') {
        value = (bundle?.purchases ?? []).filter(
          (p) => p.status === 'paid' && (p.paidAtMs ?? p.createdAtMs) >= bStart && (p.paidAtMs ?? p.createdAtMs) < bEnd
        ).length;
      } else if (metricTab === 'credits_sold') {
        value = (bundle?.purchases ?? [])
          .filter((p) => p.status === 'paid' && (p.paidAtMs ?? p.createdAtMs) >= bStart && (p.paidAtMs ?? p.createdAtMs) < bEnd)
          .reduce((s, p) => s + (p.creditsAdded || 0), 0);
      } else if (metricTab === 'registrations') {
        value = (bundle?.users ?? []).filter(
          (u) => typeof u.createdAtMs === 'number' && u.createdAtMs >= bStart && u.createdAtMs < bEnd
        ).length;
      } else if (metricTab === 'tool_runs') {
        value = (bundle?.activities ?? []).filter(
          (a) => a.createdAtMs >= bStart && a.createdAtMs < bEnd
        ).length;
      } else if (metricTab === 'credit_spend') {
        value = (bundle?.ledgerEntries ?? [])
          .filter((l) => l.type === 'spend' && l.createdAtMs >= bStart && l.createdAtMs < bEnd)
          .reduce((s, l) => s + Math.abs(l.amountDelta), 0);
      }

      return { label, value };
    });

    const maxVal = Math.max(1, ...points.map((p) => p.value));
    const width = 760;
    const height = 220;
    const padX = 28;
    const padY = 24;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = points.map((p, i) => ({
      ...p,
      x: padX + (i / Math.max(1, points.length - 1)) * innerW,
      y: padY + innerH - (p.value / maxVal) * innerH,
    }));

    const linePath = buildSmoothPath(coords);
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(height - padY).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(height - padY).toFixed(2)} Z`
        : '';

    return { points, coords, linePath, areaPath, maxVal, width, height, padY };
  }, [bundle, windowBounds, metricTab, rangeKey]);

  const metricTabs: Array<{ key: ChartMetricKey; label: string; adminOnly?: boolean; fmt: (v: number) => string }> = [
    { key: 'revenue', label: 'QRIS Revenue', adminOnly: true, fmt: formatIdr },
    { key: 'orders', label: 'Paid Orders', adminOnly: true, fmt: (v) => `${v} orders` },
    { key: 'credits_sold', label: 'Credits Sold', adminOnly: true, fmt: (v) => `${v.toLocaleString()} cr` },
    { key: 'registrations', label: 'New Users', fmt: (v) => `${v} users` },
    { key: 'tool_runs', label: 'Tool Runs', fmt: (v) => `${v} runs` },
    { key: 'credit_spend', label: 'Credits Spent', fmt: (v) => `${v.toLocaleString()} cr` },
  ];

  const activeMetricTab = metricTabs.find((m) => m.key === metricTab) ?? metricTabs[3];

  return (
    <div className="mx-auto max-w-[1320px] space-y-xl px-lg py-xl lg:px-2xl lg:py-2xl">
      {/* Header + Date Filters */}
      <div className="flex flex-col gap-md lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-xs font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            <span>CONTROL CENTER · STAGE 1 LIVE</span>
            <span>·</span>
            <span>ASIA/JAKARTA (WIB)</span>
          </div>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            Studio Overview
          </h1>
          <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
            Live Firestore directory, wallet pools, tool telemetry, and staff audit trail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <div className="inline-flex flex-wrap rounded-md border border-light-border bg-light-surface p-1 dark:border-dark-border dark:bg-dark-surface">
            {(['24h', '7d', '30d', '90d', 'custom'] as DateRangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRangeKey(key)}
                className={`rounded px-sm py-1 font-mono text-[11px] uppercase transition-colors ${
                  rangeKey === key
                    ? 'bg-accent-cyan text-dark-background font-semibold'
                    : 'text-light-text-secondary hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:text-dark-primary'
                }`}
              >
                {key}
              </button>
            ))}
          </div>

          {rangeKey === 'custom' && (
            <div className="flex items-center gap-xs rounded-md border border-light-border bg-light-surface px-sm py-1 dark:border-dark-border dark:bg-dark-surface">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Start date"
                className="bg-transparent font-mono text-[11px] focus:outline-none"
              />
              <span className="font-mono text-[11px] text-light-text-muted">→</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="End date"
                className="bg-transparent font-mono text-[11px] focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex h-9 items-center gap-xs rounded-md border border-light-border bg-light-surface px-md font-label text-label-md hover:border-accent-cyan disabled:opacity-50 dark:border-dark-border dark:bg-dark-surface"
          >
            <span className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh</span>
          </button>

          <Link
            to="/admin/users"
            className="nyrven-primary-btn inline-flex h-9 items-center gap-xs rounded-md bg-light-primary px-md font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[16px]">group</span>
            <span>User Management</span>
          </Link>
        </div>
      </div>

      {/* Moderator Restricted Notice */}
      {staffRole === 'moderator' && (
        <div className="flex items-start gap-md rounded-xl border border-spectral-purple/40 bg-spectral-purple/10 p-md">
          <span className="material-symbols-outlined text-[20px] text-spectral-purple">
            shield_person
          </span>
          <div className="space-y-0.5">
            <p className="font-label text-label-md text-spectral-purple">
              Moderator Restricted Scope Active
            </p>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Financial revenue, QRIS orders, manual daily resets, XP/role edits, and permanent credit grants remain restricted to Tier 10 Admin accounts.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-md rounded-xl border border-error/40 bg-error/10 p-md text-error">
          <div className="flex items-center gap-sm font-body text-body-sm">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="rounded border border-error/50 px-sm py-1 font-mono text-[11px] hover:bg-error/10"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4">
        {staffRole === 'admin' ? (
          <>
            <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                <span>Gross QRIS Revenue</span>
                <span className="material-symbols-outlined text-[18px] text-accent-cyan">payments</span>
              </div>
              <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
                {loading ? '—' : formatIdr(metrics.grossRevenueIdr)}
              </p>
              <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                {metrics.paidPurchases.length} settled order{metrics.paidPurchases.length === 1 ? '' : 's'} in range
              </p>
            </div>

            <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                <span>Permanent Credits Sold</span>
                <span className="material-symbols-outlined text-[18px] text-success">toll</span>
              </div>
              <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
                {loading ? '—' : metrics.totalCreditsSold.toLocaleString()}
              </p>
              <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                {metrics.pendingPurchases.length} pending checkout{metrics.pendingPurchases.length === 1 ? '' : 's'}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                <span>Active Accounts</span>
                <span className="material-symbols-outlined text-[18px] text-success">verified_user</span>
              </div>
              <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
                {loading ? '—' : metrics.activeUsers.toLocaleString()}
              </p>
              <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                {metrics.verifiedUsers} email verified
              </p>
            </div>

            <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                <span>Moderation Queue</span>
                <span className="material-symbols-outlined text-[18px] text-warning">gavel</span>
              </div>
              <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
                {loading ? '—' : (metrics.suspendedUsers + metrics.bannedUsers).toLocaleString()}
              </p>
              <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                {metrics.suspendedUsers} suspended · {metrics.bannedUsers} banned
              </p>
            </div>
          </>
        )}

        <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
            <span>Registered Accounts</span>
            <span className="material-symbols-outlined text-[18px] text-accent-cyan">group</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
            {loading ? '—' : metrics.users.length.toLocaleString()}
          </p>
          <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
            +{metrics.newSignupsInWindow} joined in selected window
          </p>
        </div>

        <div className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="flex items-center justify-between font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
            <span>Tool Activity &amp; Spend</span>
            <span className="material-symbols-outlined text-[18px] text-spectral-purple">build</span>
          </div>
          <p className="mt-sm font-headline text-headline-md tabular-nums text-light-on-surface dark:text-dark-primary">
            {loading ? '—' : `${metrics.windowActivities.length.toLocaleString()} runs`}
          </p>
          <p className="mt-xs font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
            {metrics.totalSpendCredits.toLocaleString()} credits consumed
          </p>
        </div>
      </div>

      {/* Interactive Mountain Chart */}
      <section className="rounded-xl border border-light-border-strong bg-light-surface p-xl dark:border-dark-border-strong dark:bg-dark-surface">
        <div className="flex flex-col gap-md border-b border-light-border pb-md sm:flex-row sm:items-center sm:justify-between dark:border-dark-border">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              REAL FIRESTORE TELEMETRY
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-primary">
              {activeMetricTab.label} Trend
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {metricTabs
              .filter((t) => staffRole === 'admin' || !t.adminOnly)
              .map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setMetricTab(tab.key)}
                  className={`rounded-md border px-sm py-1 font-mono text-[11px] transition-colors ${
                    metricTab === tab.key
                      ? 'border-accent-cyan/50 bg-accent-cyan/15 text-accent-cyan'
                      : 'border-light-border bg-light-background-elevated text-light-text-secondary hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </div>
        </div>

        <div className="relative mt-lg">
          <svg
            viewBox={`0 0 ${chartData.width} ${chartData.height}`}
            className="h-60 w-full overflow-visible"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="nyrven-admin-area" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#36D7E8" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#36D7E8" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = chartData.padY + ratio * (chartData.height - chartData.padY * 2);
              return (
                <line
                  key={ratio}
                  x1={28}
                  x2={chartData.width - 28}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  className="text-light-border dark:text-dark-border"
                  strokeDasharray="3 4"
                />
              );
            })}

            {chartData.areaPath && <path d={chartData.areaPath} fill="url(#nyrven-admin-area)" />}
            {chartData.linePath && (
              <path
                d={chartData.linePath}
                fill="none"
                stroke="#36D7E8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}

            {/* Hover crosshair */}
            {hoverIdx !== null && chartData.coords[hoverIdx] && (
              <line
                x1={chartData.coords[hoverIdx].x}
                x2={chartData.coords[hoverIdx].x}
                y1={chartData.padY}
                y2={chartData.height - chartData.padY}
                stroke="#36D7E8"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

            {chartData.coords.map((pt, idx) => (
              <g key={pt.label + idx}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIdx === idx ? 5.5 : 3.2}
                  className="fill-accent-cyan stroke-light-surface dark:stroke-dark-surface"
                  strokeWidth="2"
                />
                <rect
                  x={pt.x - 24}
                  y={0}
                  width={48}
                  height={chartData.height}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            ))}
          </svg>

          {/* X Axis Labels */}
          <div className="mt-xs flex justify-between px-4 font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
            {chartData.points.map((pt, i) => (
              <span key={pt.label + i} className={i % 2 === 1 && chartData.points.length > 8 ? 'hidden sm:inline' : ''}>
                {pt.label}
              </span>
            ))}
          </div>

          {hoverIdx !== null && chartData.coords[hoverIdx] && (
            <div className="mt-sm inline-flex items-center gap-md rounded-md border border-accent-cyan/40 bg-light-background-elevated px-md py-xs font-mono text-[12px] dark:bg-dark-background-elevated">
              <span className="text-light-text-muted dark:text-dark-text-muted">
                {chartData.coords[hoverIdx].label}
              </span>
              <span className="font-semibold text-accent-cyan">
                {activeMetricTab.fmt(chartData.coords[hoverIdx].value)}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 4-Panel Breakdown Grid */}
      <div className="grid grid-cols-1 gap-lg lg:grid-cols-2">
        {/* Panel 1: Rank Tiers */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="mb-md flex items-center justify-between">
            <h3 className="font-title text-title-md">Users by Rank Tier</h3>
            <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
              {metrics.users.length} total
            </span>
          </div>
          <div className="space-y-2.5">
            {metrics.tierBreakdown
              .filter((row) => row.count > 0 || row.label.startsWith('T1 ') || row.label === 'T10 Staff')
              .map((row) => {
                const pct = metrics.users.length ? Math.round((row.count / metrics.users.length) * 100) : 0;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>{row.label}</span>
                      <span className="tabular-nums text-light-text-secondary dark:text-dark-text-secondary">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-light-background-elevated dark:bg-dark-background-elevated">
                      <div className={`h-full ${row.barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </section>

        {/* Panel 2: Account Health Mix */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="mb-md flex items-center justify-between">
            <h3 className="font-title text-title-md">Directory Health &amp; Verification</h3>
            <Link to="/admin/users" className="font-mono text-[11px] text-accent-cyan hover:underline">
              Directory →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-sm">
            {[
              { label: 'Active', val: metrics.activeUsers, cls: 'text-success border-success/30 bg-success/10' },
              { label: 'Email Verified', val: metrics.verifiedUsers, cls: 'text-accent-cyan border-accent-cyan/30 bg-accent-cyan/10' },
              { label: 'Suspended', val: metrics.suspendedUsers, cls: 'text-warning border-warning/30 bg-warning/10' },
              { label: 'Banned', val: metrics.bannedUsers, cls: 'text-error border-error/30 bg-error/10' },
            ].map((item) => (
              <div key={item.label} className={`rounded-lg border p-md ${item.cls}`}>
                <p className="font-mono text-[10px] uppercase">{item.label}</p>
                <p className="mt-1 font-headline text-headline-sm tabular-nums">{item.val}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Panel 3: Credit Pool Accounting */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="mb-md flex items-center justify-between">
            <h3 className="font-title text-title-md">Wallet Pool Accounting</h3>
            <span className="font-mono text-[11px] text-accent-cyan">STRICTLY SEPARATED</span>
          </div>
          <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
            <div className="rounded-lg border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
              <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                Daily Credits Active Pool
              </p>
              <p className="mt-1 font-headline text-title-lg tabular-nums text-accent-cyan">
                {metrics.totalDailyCreditsInCirculation.toLocaleString()}
              </p>
              <p className="font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                Combined tier caps: {metrics.totalDailyCap.toLocaleString()}
              </p>
            </div>
            <div className="rounded-lg border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
              <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                Permanent Purchased Pool
              </p>
              <p className="mt-1 font-headline text-title-lg tabular-nums text-success">
                {metrics.totalPurchasedPool.toLocaleString()}
              </p>
              <p className="font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                Never reset at 07:00 WIB
              </p>
            </div>
          </div>
        </section>

        {/* Panel 4: Top Useful Tools Activity */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <div className="mb-md flex items-center justify-between">
            <h3 className="font-title text-title-md">Tool Activity Breakdown</h3>
            <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
              {metrics.completedRuns} completed
            </span>
          </div>
          {metrics.topTools.length === 0 ? (
            <div className="rounded-lg border border-dashed border-light-border p-lg text-center font-body text-body-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
              No tool executions recorded inside this time range yet.
            </div>
          ) : (
            <div className="space-y-xs">
              {metrics.topTools.map((tool) => (
                <div
                  key={tool.name}
                  className="flex items-center justify-between rounded-md border border-light-border bg-light-background-elevated px-md py-sm dark:border-dark-border dark:bg-dark-background-elevated"
                >
                  <span className="font-label text-label-md">{tool.name}</span>
                  <span className="font-mono text-[11px] tabular-nums text-accent-cyan">
                    {tool.count} runs · {tool.credits.toLocaleString()} cr
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Operational Row */}
      <div className="grid grid-cols-1 gap-lg xl:grid-cols-3">
        {/* Daily Reset Queue Card */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
          <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
            07:00 WIB REFILL-TO-CAP
          </span>
          <h3 className="mt-1 font-title text-title-md">Daily Reset Queue</h3>
          <p className="mt-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
            Next scheduled global refill countdown:
          </p>
          <p className="mt-sm font-mono text-headline-sm tabular-nums text-light-on-surface dark:text-dark-primary">
            {formatCountdownHms(resetSeconds)}
          </p>
          <div className="mt-md flex items-center justify-between border-t border-light-border pt-md font-mono text-[11px] dark:border-dark-border">
            <span className="text-light-text-muted dark:text-dark-text-muted">Accounts below cap</span>
            <span className="text-accent-cyan">{metrics.refillEligibleCount} accounts</span>
          </div>
        </section>

        {/* Recent Audit Trail */}
        <section className="rounded-xl border border-light-border bg-light-surface p-lg xl:col-span-2 dark:border-dark-border dark:bg-dark-surface">
          <div className="mb-md flex items-center justify-between">
            <div>
              <h3 className="font-title text-title-md">Recent Staff Audit Activity</h3>
              <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                Immutable /admin_audit_logs records
              </p>
            </div>
            <Link to="/admin/audit-logs" className="font-mono text-[11px] text-accent-cyan hover:underline">
              Full Audit Viewer (Stage 4) →
            </Link>
          </div>
          {metrics.auditLogs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-light-border p-lg text-center font-body text-body-sm text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
              No administrative actions recorded yet. Any moderation, XP, reset, or credit adjustment will appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border">
              {metrics.auditLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex flex-col gap-1 py-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-xs">
                      <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-1.5 py-0.5 font-mono text-[10px] text-accent-cyan">
                        {log.action}
                      </span>
                      <span className="truncate font-label text-label-md">{log.summary}</span>
                    </div>
                    <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      Actor: {log.actorName} ({log.actorRole}) · Target: {log.targetLabel}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-md">
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {formatWibDateTime(log.createdAtMs)}
                    </span>
                    <Link
                      to={`/admin/users?user=${encodeURIComponent(log.targetUid)}`}
                      className="font-mono text-[11px] text-accent-cyan hover:underline"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
