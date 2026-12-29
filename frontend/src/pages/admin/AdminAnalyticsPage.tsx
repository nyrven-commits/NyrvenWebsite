import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import {
  downloadCsvFile,
  fetchAnalyticsData,
  type AnalyticsRangeKey,
  type LiveAnalyticsSummary,
} from '@/services/stage4';

type MetricTab = 'gross' | 'fees' | 'net' | 'completed' | 'pending' | 'refunds';

function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export function AdminAnalyticsPage() {
  return (
    <AdminShell title="Analytics & Reports">
      {({ staffRole }) => <AdminAnalyticsInner isAdmin={staffRole === 'admin'} />}
    </AdminShell>
  );
}

function AdminAnalyticsInner({ isAdmin }: { isAdmin: boolean }) {
  const { pushToast } = useToast();
  const [rangeKey, setRangeKey] = useState<AnalyticsRangeKey>('30d');
  const [metricTab, setMetricTab] = useState<MetricTab>('gross');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<LiveAnalyticsSummary | null>(null);
  const [sortDesc, setSortDesc] = useState(true);

  const loadAnalytics = useCallback(
    async (nextRange: AnalyticsRangeKey) => {
      setLoading(true);
      try {
        const res = await fetchAnalyticsData(nextRange);
        setData(res);
      } catch (err) {
        pushToast({
          variant: 'error',
          title: 'Failed to load analytics',
          description: err instanceof Error ? err.message : 'Try again shortly.',
        });
      } finally {
        setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadAnalytics(rangeKey);
  }, [rangeKey, loadAnalytics]);

  const seriesValues = useMemo(() => {
    if (!data) return [];
    return data.buckets.map((b) => {
      switch (metricTab) {
        case 'gross':
          return b.grossPaidIdr;
        case 'fees':
          return b.feeIdr;
        case 'net':
          return b.netIdr;
        case 'completed':
          return b.completedOrders;
        case 'pending':
          return b.pendingOrders;
        case 'refunds':
          return b.refundCredits;
      }
    });
  }, [data, metricTab]);

  const maxSeries = Math.max(1, ...seriesValues);
  const maxNewUsers = Math.max(1, ...(data?.buckets.map((b) => b.newUsers) ?? [1]));
  const maxActiveUsers = Math.max(1, ...(data?.buckets.map((b) => b.activeUsers) ?? [1]));
  const maxConsumption = Math.max(
    1,
    ...(data?.buckets.map((b) => b.dailyCreditsConsumed + b.purchasedCreditsConsumed) ?? [1])
  );

  const sortedBuckets = useMemo(() => {
    if (!data) return [];
    return sortDesc ? [...data.buckets].reverse() : [...data.buckets];
  }, [data, sortDesc]);

  const chartPoints = useMemo(() => {
    if (seriesValues.length === 0) return '';
    const w = 800;
    const h = 180;
    const padX = 24;
    const padY = 18;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;
    return seriesValues
      .map((v, i) => {
        const x =
          seriesValues.length === 1 ? w / 2 : padX + (i / (seriesValues.length - 1)) * innerW;
        const y = padY + innerH - (v / maxSeries) * innerH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [seriesValues, maxSeries]);

  const areaPoints = useMemo(() => {
    if (!chartPoints || seriesValues.length === 0) return '';
    const w = 800;
    const padX = 24;
    const baseY = 162;
    return `${padX},${baseY} ${chartPoints} ${w - padX},${baseY}`;
  }, [chartPoints, seriesValues.length]);

  const handleExportCsv = () => {
    if (!data) return;
    downloadCsvFile(
      `nyrven-analytics-${data.rangeKey}.csv`,
      [
        'Interval',
        'Gross Paid IDR',
        'Provider Fees IDR',
        'Net Revenue IDR',
        'Completed Orders',
        'Pending Orders',
        'Failed/Expired Orders',
        'Credits Sold',
        'Daily Credits Consumed',
        'Purchased Credits Consumed',
        'Refund Credits',
        'New Users',
        'Active Users',
      ],
      sortedBuckets.map((b) => [
        b.label,
        b.grossPaidIdr,
        b.feeIdr,
        b.netIdr,
        b.completedOrders,
        b.pendingOrders,
        b.failedOrders,
        b.creditsSold,
        b.dailyCreditsConsumed,
        b.purchasedCreditsConsumed,
        b.refundCredits,
        b.newUsers,
        b.activeUsers,
      ])
    );
    pushToast({ variant: 'success', title: 'CSV report exported' });
  };

  const dailyPct =
    data && data.creditsConsumedTotal > 0
      ? Math.round((data.creditsConsumedDaily / data.creditsConsumedTotal) * 100)
      : 0;
  const purchasedPct = data && data.creditsConsumedTotal > 0 ? 100 - dailyPct : 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent-cyan">
            Live Firestore Aggregation · {isAdmin ? 'Admin Scope' : 'Moderator Read-Only'}
          </p>
          <h1 className="mt-xs font-headline text-headline-md text-dark-primary">
            Analytics & Reports
          </h1>
          <p className="mt-xs max-w-2xl text-body-sm text-dark-secondary">
            Track settled QRIS volume, user activity, tool executions, and daily vs purchased credit consumption separately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void loadAnalytics(rangeKey)}
            className="inline-flex items-center gap-xs rounded border border-dark-border bg-dark-surface px-md py-sm text-label-md text-dark-primary hover:border-dark-border-strong"
          >
            <span className="material-symbols-outlined text-[16px]">refresh</span>
            Refresh
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!data}
              className="inline-flex items-center gap-xs rounded bg-dark-primary px-md py-sm text-label-md font-medium text-dark-background hover:opacity-90 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              Download CSV
            </button>
          )}
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex flex-wrap items-center gap-xs">
        {(
          [
            { key: '24h', label: '24 Hours' },
            { key: '7d', label: '7 Days' },
            { key: '30d', label: '30 Days' },
            { key: '90d', label: '90 Days' },
            { key: 'all', label: 'All Time' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setRangeKey(item.key)}
            className={`rounded-md px-md py-xs text-label-md transition-colors ${
              rangeKey === item.key
                ? 'border border-accent-cyan/60 bg-accent-cyan/10 text-accent-cyan'
                : 'border border-dark-border bg-dark-surface text-dark-secondary hover:text-dark-primary'
            }`}
          >
            {item.label}
          </button>
        ))}
        <span className="ml-sm text-[12px] text-dark-muted">
          Monetary (IDR), order counts, and credit quantities (cr) are kept distinct.
        </span>
      </div>

      {/* Primary Chart */}
      <div className="rounded-xl border border-dark-border bg-dark-surface p-xl">
        <div className="flex flex-col gap-md sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-headline text-title-lg text-dark-primary">Revenue & Activity Trend</h2>
            <p className="mt-xs text-body-xs text-dark-secondary">
              {metricTab === 'gross' && 'Settled QRIS gross paid volume (IDR).'}
              {metricTab === 'fees' &&
                (data?.feesTracked
                  ? 'Recorded provider fees (IDR).'
                  : 'Provider fees are zero or not yet recorded on orders.')}
              {metricTab === 'net' && 'Gross paid minus recorded provider fees (IDR).'}
              {metricTab === 'completed' && 'Verified & fulfilled QRIS orders.'}
              {metricTab === 'pending' && 'Awaiting QRIS confirmation.'}
              {metricTab === 'refunds' && 'Credits returned via refunds (cr).'}
            </p>
          </div>
          <p className="font-headline text-headline-md tabular-nums text-dark-primary">
            {loading || !data
              ? '—'
              : metricTab === 'gross'
                ? formatIdr(data.totalPaidIdr)
                : metricTab === 'fees'
                  ? formatIdr(data.totalFeesIdr)
                  : metricTab === 'net'
                    ? formatIdr(data.netRevenueIdr)
                    : metricTab === 'completed'
                      ? `${data.completedOrders} orders`
                      : metricTab === 'pending'
                        ? `${data.pendingOrders} pending`
                        : `${data.refundsTotalCredits.toLocaleString()} cr`}
          </p>
        </div>

        <div className="mt-lg flex flex-wrap gap-xs">
          {(
            [
              { id: 'gross', label: 'Gross Paid' },
              { id: 'fees', label: 'Provider Fees' },
              { id: 'net', label: 'Net Revenue' },
              { id: 'completed', label: 'Completed Orders' },
              { id: 'pending', label: 'Pending Orders' },
              { id: 'refunds', label: 'Refunds (cr)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMetricTab(t.id)}
              className={`rounded-md px-sm py-1 text-label-sm transition-colors ${
                metricTab === t.id
                  ? 'border border-accent-cyan/50 bg-accent-cyan/10 text-accent-cyan'
                  : 'border border-dark-border text-dark-secondary hover:text-dark-primary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-lg">
          {loading ? (
            <div className="flex h-[180px] items-center justify-center text-body-sm text-dark-muted">
              Aggregating live Firestore records...
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 800 185" className="h-[190px] w-full min-w-[520px]">
                <defs>
                  <linearGradient id="nyrvenAnalyticsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#36D7E8" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#36D7E8" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <line x1="24" y1="162" x2="776" y2="162" stroke="#252A32" strokeWidth="1" />
                <line x1="24" y1="90" x2="776" y2="90" stroke="#252A32" strokeWidth="1" strokeDasharray="3 4" />
                <line x1="24" y1="18" x2="776" y2="18" stroke="#252A32" strokeWidth="1" strokeDasharray="3 4" />
                {areaPoints && <polygon points={areaPoints} fill="url(#nyrvenAnalyticsFill)" />}
                {chartPoints && (
                  <polyline
                    fill="none"
                    stroke="#36D7E8"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={chartPoints}
                  />
                )}
              </svg>
              <div className="mt-xs flex justify-between px-sm font-mono text-[10px] text-dark-muted">
                {data?.buckets.map((b) => (
                  <span key={b.key}>{b.label}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Payment & Credit Summary KPIs */}
      <div className="space-y-md">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-title-lg text-dark-primary">Payment & Credit Summary</h2>
          <span className="font-mono text-[11px] text-dark-muted">
            {data?.totalRegisteredUsers ?? 0} total accounts
          </span>
        </div>

        <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
            <p className="font-mono text-[11px] uppercase text-dark-muted">Total Paid · IDR</p>
            <p className="mt-sm font-headline text-headline-sm tabular-nums text-accent-cyan">
              {loading || !data ? '—' : formatIdr(data.totalPaidIdr)}
            </p>
            <p className="mt-xs text-body-xs text-dark-secondary">Gross settled QRIS volume</p>
          </div>

          <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
            <p className="font-mono text-[11px] uppercase text-dark-muted">Completed Orders</p>
            <p className="mt-sm font-headline text-headline-sm tabular-nums text-success">
              {loading || !data ? '—' : data.completedOrders}
            </p>
            <p className="mt-xs text-body-xs text-dark-secondary">
              Avg {data ? formatIdr(data.avgOrderValueIdr) : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
            <p className="font-mono text-[11px] uppercase text-dark-muted">Credits Sold</p>
            <p className="mt-sm font-headline text-headline-sm tabular-nums text-accent-purple">
              {loading || !data ? '—' : `${data.creditsSold.toLocaleString()} cr`}
            </p>
            <p className="mt-xs text-body-xs text-dark-secondary">Permanent purchased balance</p>
          </div>

          <div className="rounded-xl border border-dark-border bg-dark-surface p-lg">
            <p className="font-mono text-[11px] uppercase text-dark-muted">Credits Consumed</p>
            <p className="mt-sm font-headline text-headline-sm tabular-nums text-dark-primary">
              {loading || !data ? '—' : `${data.creditsConsumedTotal.toLocaleString()} cr`}
            </p>
            <p className="mt-xs text-body-xs text-dark-secondary">
              Daily {dailyPct}% · Purchased {purchasedPct}%
            </p>
          </div>
        </div>
      </div>

      {/* User Growth & Active Users */}
      <div className="grid gap-lg lg:grid-cols-2">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-xl">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-headline text-title-md text-dark-primary">User Growth</h3>
              <p className="text-body-xs text-dark-secondary">New registered accounts in period</p>
            </div>
            <span className="font-headline text-headline-sm tabular-nums text-accent-cyan">
              +{data?.newUsersInRange ?? 0}
            </span>
          </div>
          <div className="mt-lg flex h-[130px] items-end gap-sm">
            {data?.buckets.map((b) => (
              <div key={b.key} className="flex flex-1 flex-col items-center gap-xs">
                <div
                  className="w-full rounded-t bg-accent-cyan/75 transition-all"
                  style={{ height: `${Math.max(4, Math.round((b.newUsers / maxNewUsers) * 100))}%` }}
                  title={`${b.label}: ${b.newUsers} new users`}
                />
                <span className="truncate font-mono text-[9px] text-dark-muted">{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-dark-border bg-dark-surface p-xl">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-headline text-title-md text-dark-primary">Active Users</h3>
              <p className="text-body-xs text-dark-secondary">Distinct accounts with purchases, tool runs, or ledger entries</p>
            </div>
            <span className="font-headline text-headline-sm tabular-nums text-success">
              {data?.activeUsersInRange ?? 0}
            </span>
          </div>
          <div className="mt-lg flex h-[130px] items-end gap-sm">
            {data?.buckets.map((b) => (
              <div key={b.key} className="flex flex-1 flex-col items-center gap-xs">
                <div
                  className="w-full rounded-t bg-success/75 transition-all"
                  style={{
                    height: `${Math.max(4, Math.round((b.activeUsers / maxActiveUsers) * 100))}%`,
                  }}
                  title={`${b.label}: ${b.activeUsers} active users`}
                />
                <span className="truncate font-mono text-[9px] text-dark-muted">{b.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tool Usage & Credit Consumption */}
      <div className="grid gap-lg lg:grid-cols-2">
        <div className="rounded-xl border border-dark-border bg-dark-surface p-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-title-md text-dark-primary">Tool Usage</h3>
            <Link to="/admin/tools" className="text-label-sm text-accent-cyan hover:underline">
              Tools Console →
            </Link>
          </div>
          {!data || data.toolUsage.length === 0 ? (
            <p className="mt-xl text-center text-body-sm text-dark-muted">
              No recorded tool executions in this period yet.
            </p>
          ) : (
            <div className="mt-lg space-y-md">
              {data.toolUsage.slice(0, 6).map((row) => {
                const maxRuns = data.toolUsage[0].totalRuns || 1;
                return (
                  <div key={row.toolId}>
                    <div className="flex items-center justify-between text-body-xs">
                      <span className="font-medium text-dark-primary">{row.toolName}</span>
                      <span className="font-mono text-dark-secondary">
                        {row.totalRuns} runs · {row.creditsUsed.toLocaleString()} cr
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded bg-dark-background">
                      <div
                        className="h-full rounded bg-accent-cyan"
                        style={{ width: `${Math.max(4, Math.round((row.totalRuns / maxRuns) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-dark-border bg-dark-surface p-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-headline text-title-md text-dark-primary">Credit Consumption</h3>
            <span className="font-mono text-[11px] text-dark-muted">Daily vs Purchased</span>
          </div>
          <div className="mt-lg flex h-[140px] items-end gap-sm">
            {data?.buckets.map((b) => {
              const total = b.dailyCreditsConsumed + b.purchasedCreditsConsumed;
              const hPct = total === 0 ? 4 : Math.max(8, Math.round((total / maxConsumption) * 100));
              const dShare = total === 0 ? 50 : Math.round((b.dailyCreditsConsumed / total) * 100);
              return (
                <div key={b.key} className="flex flex-1 flex-col items-center gap-xs">
                  <div
                    className="flex w-full flex-col justify-end overflow-hidden rounded-t bg-dark-background"
                    style={{ height: `${hPct}%` }}
                    title={`${b.label}: Daily ${b.dailyCreditsConsumed} cr · Purchased ${b.purchasedCreditsConsumed} cr`}
                  >
                    <div className="w-full bg-accent-cyan/80" style={{ height: `${dShare}%` }} />
                    <div className="w-full bg-warning/80" style={{ height: `${100 - dShare}%` }} />
                  </div>
                  <span className="truncate font-mono text-[9px] text-dark-muted">{b.label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-md flex items-center gap-lg text-[12px] text-dark-secondary">
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-accent-cyan" />
              Daily ({data?.creditsConsumedDaily.toLocaleString() ?? 0} cr)
            </span>
            <span>
              <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-warning" />
              Purchased ({data?.creditsConsumedPurchased.toLocaleString() ?? 0} cr)
            </span>
          </div>
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="rounded-xl border border-dark-border bg-dark-surface">
        <div className="flex items-center justify-between border-b border-dark-border px-lg py-md">
          <div>
            <h3 className="font-headline text-title-md text-dark-primary">Reporting Breakdown</h3>
            <p className="text-body-xs text-dark-muted">Aggregated intervals — no PII or raw webhook payloads</p>
          </div>
          <button
            type="button"
            onClick={() => setSortDesc((v) => !v)}
            className="rounded border border-dark-border px-sm py-1 font-mono text-[11px] text-dark-secondary hover:text-dark-primary"
          >
            Sort: {sortDesc ? 'Newest First' : 'Oldest First'}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left">
            <thead>
              <tr className="border-b border-dark-border font-mono text-[11px] uppercase text-dark-muted">
                <th className="px-lg py-sm">Interval</th>
                <th className="px-md py-sm text-right">Gross Paid</th>
                <th className="px-md py-sm text-right">Fees</th>
                <th className="px-md py-sm text-right">Completed</th>
                <th className="px-md py-sm text-right">Pending</th>
                <th className="px-md py-sm text-right">Credits Sold</th>
                <th className="px-lg py-sm text-right">Consumed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-border font-mono text-[12px] tabular-nums">
              {sortedBuckets.map((b) => (
                <tr key={b.key} className="hover:bg-dark-surface-raised/50">
                  <td className="px-lg py-sm text-dark-primary">{b.label}</td>
                  <td className="px-md py-sm text-right text-dark-primary">{formatIdr(b.grossPaidIdr)}</td>
                  <td className="px-md py-sm text-right text-dark-secondary">{formatIdr(b.feeIdr)}</td>
                  <td className="px-md py-sm text-right text-success">{b.completedOrders}</td>
                  <td className="px-md py-sm text-right text-warning">{b.pendingOrders}</td>
                  <td className="px-md py-sm text-right text-accent-purple">
                    {b.creditsSold.toLocaleString()} cr
                  </td>
                  <td className="px-lg py-sm text-right text-accent-cyan">
                    {(b.dailyCreditsConsumed + b.purchasedCreditsConsumed).toLocaleString()} cr
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Related Workspaces */}
      <div className="grid gap-md sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'QRIS Transactions', sub: 'Orders & Reconciliation', to: '/admin/qris', icon: 'qr_code_2' },
          { label: 'Tools & Pricing', sub: 'Runs & Safe Refunds', to: '/admin/tools', icon: 'build' },
          { label: 'User Management', sub: 'Accounts & Credits', to: '/admin/users', icon: 'group' },
          { label: 'Credit Packages', sub: 'Rates & Bundles', to: '/admin/packages', icon: 'inventory_2' },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-center justify-between rounded-xl border border-dark-border bg-dark-surface p-md transition-colors hover:border-accent-cyan/50 hover:bg-dark-surface-raised"
          >
            <div>
              <p className="font-medium text-dark-primary">{item.label}</p>
              <p className="text-[12px] text-dark-muted">{item.sub}</p>
            </div>
            <span className="material-symbols-outlined text-[20px] text-accent-cyan">{item.icon}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
