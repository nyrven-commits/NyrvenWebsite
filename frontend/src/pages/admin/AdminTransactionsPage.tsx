import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '@/layouts/AdminShell';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { formatIdr } from '@/data/creditPackages';
import { formatWibDateTime } from '@/data/tiers';
import {
  adminCheckProviderPurchaseStatus,
  adminCloseUnpaidPurchase,
  adminReconcilePurchaseAtomically,
  fetchAdminPurchasesJoined,
  type AdminPurchaseRow,
} from '@/services/admin';
import type { AdminAuditLog, AuthUser } from '@/types/auth';

type TxTab = 'all' | 'reconciliation' | 'history';

const STATUS_BADGE: Record<AdminPurchaseRow['status'], string> = {
  paid: 'border-success/40 bg-success/10 text-success',
  pending: 'border-warning/40 bg-warning/10 text-warning',
  expired: 'border-light-border-strong bg-light-surface-raised text-light-text-muted dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-text-muted',
  failed: 'border-error/40 bg-error/10 text-error',
};

export function AdminTransactionsPage({ defaultTab = 'all' }: { defaultTab?: TxTab }) {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { pushToast } = useToast();

  const [tab, setTab] = useState<TxTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AdminPurchaseRow[]>([]);
  const [usersById, setUsersById] = useState<Record<string, AuthUser>>({});
  const [reconciliationLogs, setReconciliationLogs] = useState<AdminAuditLog[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'expired' | 'failed'>('all');
  const [packageFilter, setPackageFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc' | 'credits_desc'>('newest');

  const [selectedRow, setSelectedRow] = useState<AdminPurchaseRow | null>(null);
  const [checkingTxId, setCheckingTxId] = useState<string | null>(null);
  const [providerCheckResult, setProviderCheckResult] = useState<{
    txId: string;
    providerMode: string;
    providerStatus: string;
    isSandbox: boolean;
    checkedAt: string;
  } | null>(null);

  // 4-step reconciliation modal state
  const [reconcileTarget, setReconcileTarget] = useState<AdminPurchaseRow | null>(null);
  const [reconcileStep, setReconcileStep] = useState<1 | 2 | 3 | 4>(1);
  const [reconcileAction, setReconcileAction] = useState<'settle_paid' | 'mark_expired' | 'mark_failed'>('settle_paid');
  const [reconcileReason, setReconcileReason] = useState('');
  const [reconcileRefCode, setReconcileRefCode] = useState('');
  const [submittingReconcile, setSubmittingReconcile] = useState(false);

  usePageMotion(pageRef, [loading, tab]);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminPurchasesJoined(300);
      setRows(data.rows);
      setUsersById(data.usersById);
      setReconciliationLogs(data.reconciliationLogs);
    } catch (err) {
      pushToast({
        title: 'Unable to load QRIS transactions',
        description: err instanceof Error ? err.message : 'Check Firestore Admin permissions.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const stats = useMemo(() => {
    let pending = 0;
    let paid = 0;
    let paidVolumeIdr = 0;
    let needsReconciliation = 0;
    for (const r of rows) {
      if (r.status === 'pending') pending += 1;
      if (r.status === 'paid') {
        paid += 1;
        paidVolumeIdr += r.totalAmountIdr ?? r.amountIdr;
      }
      if (r.reconciliationCategory !== 'clean') needsReconciliation += 1;
    }
    return {
      total: rows.length,
      pending,
      paid,
      paidVolumeIdr,
      needsReconciliation,
    };
  }, [rows]);

  const packageOptions = useMemo(() => {
    const names = new Set<string>();
    for (const r of rows) names.add(r.packageName);
    return Array.from(names).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (packageFilter !== 'all' && r.packageName !== packageFilter) return false;
      if (q) {
        const hay = `${r.id} ${r.transactionId || ''} ${r.invoiceId || ''} ${r.userDisplayName} ${r.userEmail} ${r.packageName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'amount_desc') {
      return [...list].sort((a, b) => (b.totalAmountIdr ?? b.amountIdr) - (a.totalAmountIdr ?? a.amountIdr));
    }
    if (sortBy === 'credits_desc') {
      return [...list].sort((a, b) => b.creditsAdded - a.creditsAdded);
    }
    return list;
  }, [rows, searchQuery, statusFilter, packageFilter, sortBy]);

  const reconciliationGroups = useMemo(() => {
    const catA = rows.filter((r) => r.reconciliationCategory === 'cat_a_pending_past_ttl');
    const catB = rows.filter((r) => r.reconciliationCategory === 'cat_b_expired_unsettled');
    const catC = rows.filter((r) => r.reconciliationCategory === 'cat_c_amount_check');
    return { catA, catB, catC };
  }, [rows]);

  const handleExportCsv = () => {
    const headers = [
      'id',
      'transactionId',
      'invoiceId',
      'uid',
      'userEmail',
      'packageName',
      'creditsAdded',
      'amountIdr',
      'totalAmountIdr',
      'status',
      'createdAtWib',
      'paidAtWib',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const csvRows = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          r.id,
          r.transactionId || '',
          r.invoiceId || '',
          r.uid,
          r.userEmail,
          r.packageName,
          r.creditsAdded,
          r.amountIdr,
          r.totalAmountIdr ?? r.amountIdr,
          r.status,
          formatWibDateTime(r.createdAtMs),
          r.paidAtMs ? formatWibDateTime(r.paidAtMs) : '',
        ]
          .map(escape)
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nyrven-qris-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast({ title: `Exported ${filteredRows.length} QRIS rows to CSV`, variant: 'success' });
  };

  const handleCheckProviderStatus = async (row: AdminPurchaseRow) => {
    const txId = row.transactionId || row.id;
    setCheckingTxId(row.id);
    try {
      const result = await adminCheckProviderPurchaseStatus(txId);
      setProviderCheckResult({
        txId: row.id,
        providerMode: result.providerMode,
        providerStatus: result.providerStatus,
        isSandbox: result.isSandbox,
        checkedAt: result.checkedAt,
      });
      pushToast({
        title: `Provider status: ${result.providerStatus.toUpperCase()}`,
        description: `Mode: ${result.providerMode} · ${txId}`,
        variant: result.providerStatus === 'paid' ? 'success' : 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Provider status check failed',
        description: err instanceof Error ? err.message : 'Unable to reach verification API.',
        variant: 'error',
      });
    } finally {
      setCheckingTxId(null);
    }
  };

  const openReconcileModal = (row: AdminPurchaseRow) => {
    setReconcileTarget(row);
    setReconcileStep(1);
    setReconcileAction(row.reconciliationCategory === 'cat_b_expired_unsettled' ? 'mark_expired' : 'settle_paid');
    setReconcileReason('');
    setReconcileRefCode(row.transactionId || row.id);
  };

  return (
    <AdminShell title={tab === 'reconciliation' ? 'Payment Reconciliation' : 'QRIS Transactions'}>
      {({ staffRole, userProfile }) => {
        if (staffRole !== 'admin') {
          return (
            <div className="mx-auto max-w-4xl px-lg py-3xl lg:px-2xl">
              <div className="rounded-2xl border border-warning/40 bg-light-surface p-2xl dark:bg-dark-surface">
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-[28px] text-warning">lock</span>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
                      STRICT ADMIN-ONLY FINANCIAL MODULE
                    </p>
                    <h1 className="font-headline text-headline-sm">QRIS Transactions &amp; Reconciliation Restricted</h1>
                  </div>
                </div>
                <p className="mt-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Moderator accounts are restricted from viewing raw QRIS payment orders or executing manual settlements.
                </p>
                <div className="mt-lg">
                  <Link
                    to="/admin"
                    className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border-strong px-lg font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong"
                  >
                    Back to Overview
                  </Link>
                </div>
              </div>
            </div>
          );
        }

        return (
          <AdminTransactionsBody
            pageRef={pageRef}
            staffRole={staffRole}
            userProfile={userProfile}
            tab={tab}
            setTab={setTab}
            loading={loading}
            loadData={loadData}
            stats={stats}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            packageFilter={packageFilter}
            setPackageFilter={setPackageFilter}
            packageOptions={packageOptions}
            sortBy={sortBy}
            setSortBy={setSortBy}
            filteredRows={filteredRows}
            reconciliationGroups={reconciliationGroups}
            reconciliationLogs={reconciliationLogs}
            selectedRow={selectedRow}
            setSelectedRow={setSelectedRow}
            checkingTxId={checkingTxId}
            providerCheckResult={providerCheckResult}
            handleCheckProviderStatus={handleCheckProviderStatus}
            handleExportCsv={handleExportCsv}
            openReconcileModal={openReconcileModal}
            reconcileTarget={reconcileTarget}
            setReconcileTarget={setReconcileTarget}
            reconcileStep={reconcileStep}
            setReconcileStep={setReconcileStep}
            reconcileAction={reconcileAction}
            setReconcileAction={setReconcileAction}
            reconcileReason={reconcileReason}
            setReconcileReason={setReconcileReason}
            reconcileRefCode={reconcileRefCode}
            setReconcileRefCode={setReconcileRefCode}
            submittingReconcile={submittingReconcile}
            setSubmittingReconcile={setSubmittingReconcile}
            usersById={usersById}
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
  tab: TxTab;
  setTab: (t: TxTab) => void;
  loading: boolean;
  loadData: () => Promise<void>;
  stats: {
    total: number;
    pending: number;
    paid: number;
    paidVolumeIdr: number;
    needsReconciliation: number;
  };
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  statusFilter: 'all' | 'paid' | 'pending' | 'expired' | 'failed';
  setStatusFilter: (v: 'all' | 'paid' | 'pending' | 'expired' | 'failed') => void;
  packageFilter: string;
  setPackageFilter: (v: string) => void;
  packageOptions: string[];
  sortBy: 'newest' | 'amount_desc' | 'credits_desc';
  setSortBy: (v: 'newest' | 'amount_desc' | 'credits_desc') => void;
  filteredRows: AdminPurchaseRow[];
  reconciliationGroups: {
    catA: AdminPurchaseRow[];
    catB: AdminPurchaseRow[];
    catC: AdminPurchaseRow[];
  };
  reconciliationLogs: AdminAuditLog[];
  selectedRow: AdminPurchaseRow | null;
  setSelectedRow: (r: AdminPurchaseRow | null) => void;
  checkingTxId: string | null;
  providerCheckResult: {
    txId: string;
    providerMode: string;
    providerStatus: string;
    isSandbox: boolean;
    checkedAt: string;
  } | null;
  handleCheckProviderStatus: (r: AdminPurchaseRow) => Promise<void>;
  handleExportCsv: () => void;
  openReconcileModal: (r: AdminPurchaseRow) => void;
  reconcileTarget: AdminPurchaseRow | null;
  setReconcileTarget: (r: AdminPurchaseRow | null) => void;
  reconcileStep: 1 | 2 | 3 | 4;
  setReconcileStep: (s: 1 | 2 | 3 | 4) => void;
  reconcileAction: 'settle_paid' | 'mark_expired' | 'mark_failed';
  setReconcileAction: (a: 'settle_paid' | 'mark_expired' | 'mark_failed') => void;
  reconcileReason: string;
  setReconcileReason: (s: string) => void;
  reconcileRefCode: string;
  setReconcileRefCode: (s: string) => void;
  submittingReconcile: boolean;
  setSubmittingReconcile: (b: boolean) => void;
  usersById: Record<string, AuthUser>;
}

function AdminTransactionsBody(props: BodyProps) {
  const { pushToast } = useToast();
  const { loadData } = props;

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCommitReconciliation = async () => {
    if (!props.reconcileTarget) return;
    const targetUser = props.usersById[props.reconcileTarget.uid];
    if (!targetUser) {
      pushToast({ title: 'User profile missing for this order', variant: 'error' });
      return;
    }
    props.setSubmittingReconcile(true);
    try {
      if (props.reconcileAction === 'settle_paid') {
        const verifiedStatus =
          props.providerCheckResult?.txId === props.reconcileTarget.id
            ? props.providerCheckResult.providerStatus
            : 'admin_verified';
        await adminReconcilePurchaseAtomically({
          actor: {
            uid: props.userProfile.uid,
            name: props.userProfile.displayName,
            role: props.staffRole,
          },
          purchase: props.reconcileTarget,
          targetUser,
          providerStatus: verifiedStatus,
          reason: props.reconcileReason,
          referenceCode: props.reconcileRefCode,
        });
        pushToast({
          title: 'QRIS transaction reconciled & credited',
          description: `+${props.reconcileTarget.creditsAdded.toLocaleString()} permanent CR granted atomically.`,
          variant: 'success',
        });
      } else {
        await adminCloseUnpaidPurchase({
          actor: {
            uid: props.userProfile.uid,
            name: props.userProfile.displayName,
            role: props.staffRole,
          },
          purchase: props.reconcileTarget,
          targetStatus: props.reconcileAction === 'mark_expired' ? 'expired' : 'failed',
          reason: props.reconcileReason,
        });
        pushToast({
          title: `Order closed as ${props.reconcileAction === 'mark_expired' ? 'expired' : 'failed'}`,
          variant: 'info',
        });
      }
      props.setReconcileTarget(null);
      props.setSelectedRow(null);
      await props.loadData();
    } catch (err) {
      pushToast({
        title: 'Reconciliation failed',
        description: err instanceof Error ? err.message : 'Unable to commit Firestore batch.',
        variant: 'error',
      });
    } finally {
      props.setSubmittingReconcile(false);
    }
  };

  return (
    <div ref={props.pageRef} className="mx-auto flex w-full max-w-[1380px] flex-col gap-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="hero-enter-1 flex flex-wrap items-end justify-between gap-lg border-b border-light-border pb-xl dark:border-dark-border">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan">
            PAYMENTS · BUATQRIS LEDGER &amp; RECONCILIATION
          </span>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            QRIS Transactions &amp; Payment Reconciliation
          </h1>
          <p className="mt-1 max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            Inspect live permanent-credit QRIS invoices, verify BuatQris settlement status, and resolve pending or expired orders with full atomic audit logging.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => void props.loadData()}
            disabled={props.loading}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border-strong bg-light-surface px-md font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <span className={`material-symbols-outlined text-[18px] ${props.loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={props.handleExportCsv}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md font-label text-label-md text-accent-cyan hover:bg-accent-cyan/20"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="hero-enter-2 grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Total QRIS Orders',
            value: props.stats.total.toLocaleString(),
            hint: `${props.stats.paid} settled orders`,
            accent: 'text-light-on-surface dark:text-dark-primary',
          },
          {
            label: 'Pending Invoices',
            value: props.stats.pending.toLocaleString(),
            hint: 'Awaiting QRIS confirmation',
            accent: 'text-warning',
          },
          {
            label: 'Settled Revenue (IDR)',
            value: formatIdr(props.stats.paidVolumeIdr),
            hint: 'Cumulative permanent pack volume',
            accent: 'text-success',
          },
          {
            label: 'Needs Reconciliation',
            value: props.stats.needsReconciliation.toLocaleString(),
            hint: 'Cat A / B / C verification queue',
            accent: props.stats.needsReconciliation > 0 ? 'text-error' : 'text-accent-cyan',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              {card.label}
            </span>
            <p className={`mt-2 font-headline text-headline-md tabular-nums ${card.accent}`}>
              {card.value}
            </p>
            <p className="mt-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {card.hint}
            </p>
          </div>
        ))}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-sm border-b border-light-border pb-sm dark:border-dark-border">
        {[
          { id: 'all' as const, label: `All Transactions (${props.stats.total})`, icon: 'receipt_long' },
          {
            id: 'reconciliation' as const,
            label: `Payment Reconciliation (${props.stats.needsReconciliation})`,
            icon: 'fact_check',
          },
          {
            id: 'history' as const,
            label: `Reconciliation History (${props.reconciliationLogs.length})`,
            icon: 'history',
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => props.setTab(t.id)}
            className={`inline-flex items-center gap-xs rounded-md px-md py-sm font-label text-label-md transition-colors ${
              props.tab === t.id
                ? 'border border-accent-cyan/40 bg-accent-cyan/12 text-accent-cyan'
                : 'border border-transparent text-light-text-secondary hover:bg-light-surface dark:text-dark-text-secondary dark:hover:bg-dark-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: All Transactions */}
      {props.tab === 'all' && (
        <section className="space-y-lg">
          <div className="grid grid-cols-1 gap-md rounded-xl border border-light-border bg-light-surface p-md md:grid-cols-12 dark:border-dark-border dark:bg-dark-surface">
            <div className="md:col-span-5">
              <input
                type="search"
                value={props.searchQuery}
                onChange={(e) => props.setSearchQuery(e.target.value)}
                placeholder="Search TX ID, Invoice, customer email, or package..."
                className="h-10 w-full rounded-md border border-light-border bg-light-background px-md font-body text-body-sm focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background"
              />
            </div>
            <div className="md:col-span-2">
              <select
                value={props.statusFilter}
                onChange={(e) =>
                  props.setStatusFilter(e.target.value as 'all' | 'paid' | 'pending' | 'expired' | 'failed')
                }
                className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background"
              >
                <option value="all">All Statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="expired">Expired</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <select
                value={props.packageFilter}
                onChange={(e) => props.setPackageFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background"
              >
                <option value="all">All Packages</option>
                {props.packageOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={props.sortBy}
                onChange={(e) =>
                  props.setSortBy(e.target.value as 'newest' | 'amount_desc' | 'credits_desc')
                }
                className="h-10 w-full rounded-md border border-light-border bg-light-background px-sm font-label text-label-md focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background"
              >
                <option value="newest">Newest First</option>
                <option value="amount_desc">Highest IDR</option>
                <option value="credits_desc">Most Credits</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="border-b border-light-border font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  <th className="px-lg py-md">Invoice / TX</th>
                  <th className="px-md py-md">Customer</th>
                  <th className="px-md py-md">Bundle &amp; Credits</th>
                  <th className="px-md py-md">Total IDR</th>
                  <th className="px-md py-md">Status</th>
                  <th className="px-md py-md">Created (WIB)</th>
                  <th className="px-lg py-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {props.loading ? (
                  <tr>
                    <td colSpan={7} className="px-lg py-2xl text-center font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      Loading BuatQris purchase ledger...
                    </td>
                  </tr>
                ) : props.filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-lg py-2xl text-center font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                      No QRIS transactions match the current filter criteria.
                    </td>
                  </tr>
                ) : (
                  props.filteredRows.map((row) => (
                    <tr
                      key={`${row.uid}_${row.id}`}
                      onClick={() => props.setSelectedRow(row)}
                      className="cursor-pointer transition-colors hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                    >
                      <td className="px-lg py-md">
                        <p className="font-mono text-mono-sm font-medium text-light-on-surface dark:text-dark-primary">
                          {row.transactionId || row.id}
                        </p>
                        <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          {row.invoiceId || row.referenceCode || 'QRIS'}
                        </p>
                      </td>
                      <td className="px-md py-md">
                        <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                          {row.userDisplayName}
                        </p>
                        <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          {row.userEmail}
                        </p>
                      </td>
                      <td className="px-md py-md">
                        <p className="font-label text-label-md">{row.packageName}</p>
                        <p className="font-mono text-[11px] text-accent-cyan">
                          +{row.creditsAdded.toLocaleString()} permanent CR
                        </p>
                      </td>
                      <td className="px-md py-md font-mono text-mono-sm tabular-nums">
                        {formatIdr(row.totalAmountIdr ?? row.amountIdr)}
                      </td>
                      <td className="px-md py-md">
                        <span
                          className={`inline-flex items-center rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase ${STATUS_BADGE[row.status]}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-md py-md font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                        {formatWibDateTime(row.createdAtMs)}
                      </td>
                      <td
                        className="px-lg py-md text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-xs">
                          <button
                            type="button"
                            onClick={() => props.setSelectedRow(row)}
                            className="rounded border border-light-border-strong px-sm py-1 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                          >
                            Inspect
                          </button>
                          {row.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => props.openReconcileModal(row)}
                              className="rounded border border-warning/40 bg-warning/10 px-sm py-1 font-mono text-[11px] text-warning hover:bg-warning/20"
                            >
                              Reconcile
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: Payment Reconciliation Categories A / B / C */}
      {props.tab === 'reconciliation' && (
        <section className="space-y-xl">
          <div className="rounded-xl border border-accent-cyan/30 bg-accent-cyan/5 p-lg">
            <p className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
              SAFE 4-STEP RECONCILIATION POLICY
            </p>
            <p className="mt-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Every pending settlement requires a live BuatQris status check before permanent purchased credits and XP are granted atomically. Unpaid expired orders can be safely closed without altering balances.
            </p>
          </div>

          {[
            {
              key: 'A',
              title: 'Category A · Active Pending / Unsettled QRIS Orders',
              desc: 'Orders currently pending confirmation that may have settled externally via QRIS.',
              items: props.reconciliationGroups.catA,
              badgeClass: 'border-warning/40 bg-warning/10 text-warning',
            },
            {
              key: 'B',
              title: 'Category B · Expired / Past 15m TTL Pending Orders',
              desc: 'Orders older than 15 minutes still sitting in pending state; verify provider before settling or closing as expired.',
              items: props.reconciliationGroups.catB,
              badgeClass: 'border-error/40 bg-error/10 text-error',
            },
            {
              key: 'C',
              title: 'Category C · Credit or Amount Discrepancies',
              desc: 'Paid transactions with anomalous credit or fee tallies flagged for review.',
              items: props.reconciliationGroups.catC,
              badgeClass: 'border-spectral-purple/40 bg-spectral-purple/10 text-spectral-purple',
            },
          ].map((cat) => (
            <div
              key={cat.key}
              className="rounded-xl border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-sm border-b border-light-border pb-md dark:border-dark-border">
                <div>
                  <h2 className="font-title text-title-md">{cat.title}</h2>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {cat.desc}
                  </p>
                </div>
                <span className={`rounded-sm border px-sm py-1 font-mono text-[11px] uppercase ${cat.badgeClass}`}>
                  {cat.items.length} Flagged
                </span>
              </div>

              {cat.items.length === 0 ? (
                <p className="py-xl text-center font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                  Zero discrepancies in Category {cat.key}.
                </p>
              ) : (
                <div className="mt-md divide-y divide-light-border dark:divide-dark-border">
                  {cat.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-md py-md"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-sm">
                          <span className="font-mono text-mono-sm font-semibold">
                            {item.transactionId || item.id}
                          </span>
                          <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] uppercase ${STATUS_BADGE[item.status]}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          {item.userDisplayName} ({item.userEmail}) · {item.packageName} ·{' '}
                          {formatIdr(item.totalAmountIdr ?? item.amountIdr)} ·{' '}
                          <span className="text-accent-cyan">+{item.creditsAdded.toLocaleString()} CR</span>
                        </p>
                        <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          Created {formatWibDateTime(item.createdAtMs)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-sm">
                        <button
                          type="button"
                          onClick={() => void props.handleCheckProviderStatus(item)}
                          disabled={props.checkingTxId === item.id}
                          className="rounded-md border border-light-border-strong px-md py-1.5 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                        >
                          {props.checkingTxId === item.id ? 'Checking...' : 'Check BuatQris Status'}
                        </button>
                        <button
                          type="button"
                          onClick={() => props.openReconcileModal(item)}
                          className="rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md py-1.5 font-mono text-[11px] text-accent-cyan hover:bg-accent-cyan/20"
                        >
                          Start Safe Reconciliation →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Tab 3: Reconciliation Audit History */}
      {props.tab === 'history' && (
        <section className="rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          {props.reconciliationLogs.length === 0 ? (
            <div className="p-2xl text-center font-body text-body-md text-light-text-muted dark:text-dark-text-muted">
              No manual QRIS reconciliation actions have been recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border">
              {props.reconciliationLogs.map((log) => (
                <div key={log.id} className="space-y-1 p-lg">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] uppercase text-accent-cyan">
                      {log.action}
                    </span>
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {formatWibDateTime(log.createdAtMs)}
                    </span>
                  </div>
                  <p className="font-title text-title-sm">{log.summary}</p>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Reason: {log.reason || '—'}
                  </p>
                  <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    Admin: {log.actorName} · Target: {log.targetLabel} · Ref: {log.referenceId || log.id}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Transaction Detail Side Drawer */}
      {props.selectedRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-dark-background/70 backdrop-blur-sm"
          onClick={() => props.setSelectedRow(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="QRIS Transaction Detail"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-start justify-between gap-md border-b border-light-border pb-lg dark:border-dark-border">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  QRIS ORDER INSPECTOR
                </span>
                <h2 className="mt-1 font-headline text-title-lg">
                  {props.selectedRow.transactionId || props.selectedRow.id}
                </h2>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  Doc ID: {props.selectedRow.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => props.setSelectedRow(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-light-border dark:border-dark-border"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-xl space-y-lg">
              <div className="grid grid-cols-2 gap-md rounded-xl border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                <div>
                  <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Status
                  </span>
                  <div className="mt-1">
                    <span className={`inline-flex rounded-sm border px-2 py-0.5 font-mono text-[11px] uppercase ${STATUS_BADGE[props.selectedRow.status]}`}>
                      {props.selectedRow.status}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Total Paid
                  </span>
                  <p className="mt-1 font-headline text-title-md">
                    {formatIdr(props.selectedRow.totalAmountIdr ?? props.selectedRow.amountIdr)}
                  </p>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Permanent Credits
                  </span>
                  <p className="mt-1 font-mono text-mono-sm text-accent-cyan">
                    +{props.selectedRow.creditsAdded.toLocaleString()} CR
                  </p>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    XP Grant
                  </span>
                  <p className="mt-1 font-mono text-mono-sm text-success">
                    +{props.selectedRow.xpEarned ?? Math.floor(props.selectedRow.amountIdr / 1000)} XP
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-light-border p-lg dark:border-dark-border">
                <p className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Customer Account
                </p>
                <p className="mt-1 font-title text-title-md">{props.selectedRow.userDisplayName}</p>
                <p className="font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {props.selectedRow.userEmail}
                </p>
                <p className="mt-1 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  UID: {props.selectedRow.uid} · Tier {props.selectedRow.userTier}
                </p>
              </div>

              <div className="space-y-sm rounded-xl border border-light-border p-lg font-mono text-[12px] dark:border-dark-border">
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Created (WIB)</span>
                  <span>{formatWibDateTime(props.selectedRow.createdAtMs)}</span>
                </div>
                {props.selectedRow.expiresAtMs && (
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Expires (WIB)</span>
                    <span>{formatWibDateTime(props.selectedRow.expiresAtMs)}</span>
                  </div>
                )}
                {props.selectedRow.paidAtMs && (
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Settled (WIB)</span>
                    <span className="text-success">{formatWibDateTime(props.selectedRow.paidAtMs)}</span>
                  </div>
                )}
                {props.selectedRow.reconciledBy && (
                  <div className="flex justify-between">
                    <span className="text-light-text-muted dark:text-dark-text-muted">Reconciled By</span>
                    <span className="text-accent-cyan">{props.selectedRow.reconciledBy}</span>
                  </div>
                )}
              </div>

              {props.providerCheckResult?.txId === props.selectedRow.id && (
                <div className="rounded-xl border border-accent-cyan/40 bg-accent-cyan/10 p-lg">
                  <p className="font-mono text-[10px] uppercase text-accent-cyan">
                    LATEST PROVIDER CHECK ({props.providerCheckResult.providerMode.toUpperCase()})
                  </p>
                  <p className="mt-1 font-title text-title-sm">
                    Provider Status: {props.providerCheckResult.providerStatus.toUpperCase()}
                  </p>
                  <p className="font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    Sandbox flag: {props.providerCheckResult.isSandbox ? 'YES (blocked)' : 'NO'} ·{' '}
                    {formatWibDateTime(Date.parse(props.providerCheckResult.checkedAt))}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-sm pt-md">
                <button
                  type="button"
                  onClick={() => void props.handleCheckProviderStatus(props.selectedRow!)}
                  disabled={props.checkingTxId === props.selectedRow.id}
                  className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border-strong px-lg font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong"
                >
                  <span className="material-symbols-outlined text-[18px]">sync</span>
                  <span>
                    {props.checkingTxId === props.selectedRow.id ? 'Checking BuatQris...' : 'Check BuatQris Status'}
                  </span>
                </button>
                {props.selectedRow.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => props.openReconcileModal(props.selectedRow!)}
                    className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded-md bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span className="material-symbols-outlined text-[18px]">verified</span>
                    <span>Safe 4-Step Reconciliation</span>
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Safe 4-Step Reconciliation Workflow Modal */}
      {props.reconcileTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-lg backdrop-blur-sm"
          onClick={() => !props.submittingReconcile && props.setReconcileTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Safe 4-Step QRIS Reconciliation"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  STEP {props.reconcileStep} OF 4 · ATOMIC SETTLEMENT GUARD
                </span>
                <h2 className="font-headline text-title-lg">Reconcile {props.reconcileTarget.transactionId || props.reconcileTarget.id}</h2>
              </div>
              <button
                type="button"
                disabled={props.submittingReconcile}
                onClick={() => props.setReconcileTarget(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded border border-light-border dark:border-dark-border"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-lg space-y-lg">
              {props.reconcileStep === 1 && (
                <div className="space-y-md">
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Confirm customer &amp; order metadata before checking BuatQris status:
                  </p>
                  <div className="rounded-lg border border-light-border bg-light-background-elevated p-lg font-mono text-[12px] dark:border-dark-border dark:bg-dark-background-elevated">
                    <p>Customer: {props.reconcileTarget.userDisplayName} ({props.reconcileTarget.userEmail})</p>
                    <p>Bundle: {props.reconcileTarget.packageName} (+{props.reconcileTarget.creditsAdded.toLocaleString()} CR)</p>
                    <p>Amount: {formatIdr(props.reconcileTarget.totalAmountIdr ?? props.reconcileTarget.amountIdr)}</p>
                    <p>Created: {formatWibDateTime(props.reconcileTarget.createdAtMs)}</p>
                  </div>
                </div>
              )}

              {props.reconcileStep === 2 && (
                <div className="space-y-md">
                  <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                    Query live BuatQris payment status for this transaction before selecting settlement:
                  </p>
                  <button
                    type="button"
                    onClick={() => void props.handleCheckProviderStatus(props.reconcileTarget!)}
                    disabled={props.checkingTxId === props.reconcileTarget.id}
                    className="inline-flex h-10 items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-lg font-label text-label-md text-accent-cyan"
                  >
                    <span className="material-symbols-outlined text-[18px]">sync</span>
                    <span>
                      {props.checkingTxId === props.reconcileTarget.id ? 'Checking Provider...' : 'Run Live BuatQris Check'}
                    </span>
                  </button>
                  {props.providerCheckResult?.txId === props.reconcileTarget.id && (
                    <div className="rounded-lg border border-accent-cyan/40 bg-accent-cyan/5 p-md font-mono text-[12px]">
                      Provider Status: <strong>{props.providerCheckResult.providerStatus.toUpperCase()}</strong> ({props.providerCheckResult.providerMode})
                    </div>
                  )}
                </div>
              )}

              {props.reconcileStep === 3 && (
                <div className="space-y-md">
                  <div>
                    <label className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Resolution Action
                    </label>
                    <select
                      value={props.reconcileAction}
                      onChange={(e) =>
                        props.setReconcileAction(
                          e.target.value as 'settle_paid' | 'mark_expired' | 'mark_failed'
                        )
                      }
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-label text-label-md dark:border-dark-border dark:bg-dark-background"
                    >
                      <option value="settle_paid">
                        Settle as PAID &amp; Grant +{props.reconcileTarget.creditsAdded.toLocaleString()} Permanent CR
                      </option>
                      <option value="mark_expired">Close Unpaid Order as EXPIRED (0 Credits)</option>
                      <option value="mark_failed">Close Order as FAILED (0 Credits)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Provider Reference Code
                    </label>
                    <input
                      type="text"
                      value={props.reconcileRefCode}
                      onChange={(e) => props.setReconcileRefCode(e.target.value)}
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[11px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Audit Reason (min 10 chars)
                    </label>
                    <textarea
                      rows={3}
                      value={props.reconcileReason}
                      onChange={(e) => props.setReconcileReason(e.target.value)}
                      placeholder="Document BuatQris proof, webhook mismatch, or manual bank settlement note..."
                      className="mt-1 w-full rounded-md border border-light-border bg-light-background p-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                </div>
              )}

              {props.reconcileStep === 4 && (
                <div className="space-y-md rounded-xl border border-warning/40 bg-warning/10 p-lg">
                  <p className="font-mono text-[11px] uppercase text-warning">
                    FINAL ATOMIC CONFIRMATION
                  </p>
                  <p className="font-body text-body-md">
                    {props.reconcileAction === 'settle_paid'
                      ? `This commits an atomic batch updating order status to PAID, crediting +${props.reconcileTarget.creditsAdded.toLocaleString()} permanent CR to ${props.reconcileTarget.userEmail}, sending a gold confirmation notice, and logging an immutable audit trail.`
                      : `This closes order ${props.reconcileTarget.transactionId || props.reconcileTarget.id} as ${props.reconcileAction === 'mark_expired' ? 'EXPIRED' : 'FAILED'} with zero credit balance mutation.`}
                  </p>
                  <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    Reason: {props.reconcileReason}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-xl flex items-center justify-between border-t border-light-border pt-lg dark:border-dark-border">
              <button
                type="button"
                disabled={props.submittingReconcile || props.reconcileStep === 1}
                onClick={() => props.setReconcileStep((props.reconcileStep - 1) as 1 | 2 | 3 | 4)}
                className="inline-flex h-10 items-center rounded-md border border-light-border-strong px-lg font-label text-label-md disabled:opacity-40 dark:border-dark-border-strong"
              >
                Back
              </button>
              {props.reconcileStep < 4 ? (
                <button
                  type="button"
                  disabled={props.reconcileStep === 3 && props.reconcileReason.trim().length < 10}
                  onClick={() => props.setReconcileStep((props.reconcileStep + 1) as 1 | 2 | 3 | 4)}
                  className="nyrven-primary-btn inline-flex h-10 items-center rounded-md bg-light-primary px-xl font-label text-label-md text-light-on-primary disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Continue →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={props.submittingReconcile}
                  onClick={() => void handleCommitReconciliation()}
                  className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded-md bg-accent-cyan px-xl font-label text-label-md text-dark-background"
                >
                  <span>{props.submittingReconcile ? 'Committing...' : 'Commit Atomic Batch'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
