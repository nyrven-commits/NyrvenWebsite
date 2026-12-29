import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '@/layouts/AdminShell';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { formatWibDateTime } from '@/data/tiers';
import {
  DEFAULT_RESET_WINDOW_CONFIG,
  assignCohortIndex,
  buildResetCohorts,
  executeCohortDailyReset,
  fetchAdminUsers,
  fetchDailyResetConfig,
  fetchDailyResetCycles,
  getWibDateKey,
  saveDailyResetConfig,
  type CohortBucket,
} from '@/services/admin';
import type { AuthUser, DailyResetCycleRecord, DailyResetWindowConfig } from '@/types/auth';

type ResetTab = 'queue' | 'detail' | 'failed' | 'history';

export function AdminDailyResetsPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { pushToast } = useToast();

  const [tab, setTab] = useState<ResetTab>('queue');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [cycles, setCycles] = useState<DailyResetCycleRecord[]>([]);
  const [config, setConfig] = useState<DailyResetWindowConfig>(DEFAULT_RESET_WINDOW_CONFIG);
  const [selectedCohortId, setSelectedCohortId] = useState<string>('Cohort-A');
  const [runningCohortId, setRunningCohortId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);

  usePageMotion(pageRef, [loading, tab]);

  const loadResetState = useCallback(async () => {
    setLoading(true);
    try {
      const [userRows, cycleRows, cfg] = await Promise.all([
        fetchAdminUsers(300),
        fetchDailyResetCycles(40),
        fetchDailyResetConfig(),
      ]);
      setUsers(userRows);
      setCycles(cycleRows);
      setConfig(cfg);
    } catch (err) {
      pushToast({
        title: 'Unable to load daily reset queue',
        description: err instanceof Error ? err.message : 'Check Firestore Admin access.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const cohorts = useMemo(() => buildResetCohorts(users, config), [users, config]);

  const activeCohort = useMemo(
    () => cohorts.find((c) => c.cohortId === selectedCohortId) ?? cohorts[0],
    [cohorts, selectedCohortId]
  );

  const summary = useMemo(() => {
    let eligibleTotal = 0;
    let atCapTotal = 0;
    let unlimitedTotal = 0;
    let pendingCreditsTotal = 0;
    for (const c of cohorts) {
      eligibleTotal += c.eligibleToRefill.length;
      atCapTotal += c.alreadyAtCapCount;
      unlimitedTotal += c.unlimitedExcludedCount;
      pendingCreditsTotal += c.totalCreditsPending;
    }
    return {
      registeredCount: users.length,
      eligibleTotal,
      atCapTotal,
      unlimitedTotal,
      pendingCreditsTotal,
      cyclesCount: cycles.length,
    };
  }, [cohorts, users.length, cycles.length]);

  const failedCycles = useMemo(
    () => cycles.filter((c) => c.status === 'failed' || c.status === 'partial'),
    [cycles]
  );

  const lookupResult = useMemo(() => {
    const q = lookupInput.trim().toLowerCase();
    if (!q) return null;
    if (q.startsWith('guest') || q.includes('anon')) {
      return {
        kind: 'guest' as const,
        message: 'Guest sessions use a one-time 500 CR browser balance and are permanently excluded from 07:00 WIB refills.',
      };
    }
    const found = users.find(
      (u) => u.uid.toLowerCase() === q || u.email.toLowerCase() === q || u.displayName.toLowerCase().includes(q)
    );
    if (!found) {
      return {
        kind: 'not_found' as const,
        message: 'No registered account matched in the current directory (or identifier belongs to an excluded guest session).',
      };
    }
    const cohortIdx = assignCohortIndex(found.uid, config.cohortCount);
    const cohort = cohorts[cohortIdx];
    return {
      kind: 'user' as const,
      user: found,
      cohortLabel: cohort?.cohortId || 'Cohort-A',
      cohortWindow: cohort?.windowLabel || '07:00–07:04 WIB',
      refillNeeded: Math.max(0, found.dailyCap - found.dailyCredits),
    };
  }, [lookupInput, users, config.cohortCount, cohorts]);

  return (
    <AdminShell title="Daily Reset Monitor">
      {({ staffRole, userProfile }) => {
        if (staffRole !== 'admin') {
          return (
            <div className="mx-auto max-w-4xl px-lg py-3xl lg:px-2xl">
              <div className="rounded-2xl border border-warning/40 bg-light-surface p-2xl dark:bg-dark-surface">
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-[28px] text-warning">restart_alt</span>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
                      STRICT ADMIN-ONLY CREDIT INFRASTRUCTURE
                    </p>
                    <h1 className="font-headline text-headline-sm">Daily Reset Queue Restricted</h1>
                  </div>
                </div>
                <p className="mt-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Only Tier 10 Admin accounts can monitor cohorts or execute batch WIB 07:00 refill-to-cap cycles.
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
          <AdminDailyResetsBody
            pageRef={pageRef}
            staffRole={staffRole}
            userProfile={userProfile}
            tab={tab}
            setTab={setTab}
            loading={loading}
            loadResetState={loadResetState}
            summary={summary}
            cohorts={cohorts}
            activeCohort={activeCohort}
            selectedCohortId={selectedCohortId}
            setSelectedCohortId={setSelectedCohortId}
            runningCohortId={runningCohortId}
            setRunningCohortId={setRunningCohortId}
            lookupInput={lookupInput}
            setLookupInput={setLookupInput}
            lookupResult={lookupResult}
            cycles={cycles}
            failedCycles={failedCycles}
            config={config}
            setConfig={setConfig}
            configOpen={configOpen}
            setConfigOpen={setConfigOpen}
            savingCfg={savingCfg}
            setSavingCfg={setSavingCfg}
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
  tab: ResetTab;
  setTab: (t: ResetTab) => void;
  loading: boolean;
  loadResetState: () => Promise<void>;
  summary: {
    registeredCount: number;
    eligibleTotal: number;
    atCapTotal: number;
    unlimitedTotal: number;
    pendingCreditsTotal: number;
    cyclesCount: number;
  };
  cohorts: CohortBucket[];
  activeCohort?: CohortBucket;
  selectedCohortId: string;
  setSelectedCohortId: (id: string) => void;
  runningCohortId: string | null;
  setRunningCohortId: (id: string | null) => void;
  lookupInput: string;
  setLookupInput: (s: string) => void;
  lookupResult:
    | { kind: 'guest'; message: string }
    | { kind: 'not_found'; message: string }
    | {
        kind: 'user';
        user: AuthUser;
        cohortLabel: string;
        cohortWindow: string;
        refillNeeded: number;
      }
    | null;
  cycles: DailyResetCycleRecord[];
  failedCycles: DailyResetCycleRecord[];
  config: DailyResetWindowConfig;
  setConfig: React.Dispatch<React.SetStateAction<DailyResetWindowConfig>>;
  configOpen: boolean;
  setConfigOpen: (b: boolean) => void;
  savingCfg: boolean;
  setSavingCfg: (b: boolean) => void;
}

function AdminDailyResetsBody(props: BodyProps) {
  const { pushToast } = useToast();
  const { loadResetState } = props;

  useEffect(() => {
    void loadResetState();
  }, [loadResetState]);

  const handleRunCohort = async (bucket: CohortBucket) => {
    props.setRunningCohortId(bucket.cohortId);
    try {
      const cycle = await executeCohortDailyReset({
        actor: {
          uid: props.userProfile.uid,
          name: props.userProfile.displayName,
          role: props.staffRole,
        },
        bucket,
      });
      await props.loadResetState();
      pushToast({
        title: `${cycle.cohortId} refill-to-cap completed`,
        description: `Refilled ${cycle.accountsRefilled} accounts (+${cycle.totalCreditsRestored.toLocaleString()} CR restored).`,
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Cohort reset execution failed',
        description: err instanceof Error ? err.message : 'Unable to commit refill batch.',
        variant: 'error',
      });
    } finally {
      props.setRunningCohortId(null);
    }
  };

  const handleSaveConfig = async () => {
    props.setSavingCfg(true);
    try {
      await saveDailyResetConfig(
        { uid: props.userProfile.uid, name: props.userProfile.displayName },
        props.config
      );
      props.setConfigOpen(false);
      pushToast({ title: 'Daily reset schedule saved', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Unable to save schedule config',
        description: err instanceof Error ? err.message : 'Firestore write error.',
        variant: 'error',
      });
    } finally {
      props.setSavingCfg(false);
    }
  };

  return (
    <div ref={props.pageRef} className="mx-auto flex w-full max-w-[1380px] flex-col gap-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="hero-enter-1 flex flex-wrap items-end justify-between gap-lg border-b border-light-border pb-xl dark:border-dark-border">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan">
            CREDITS · WIB 07:00 REFILL-TO-CAP QUEUE MONITOR
          </span>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            Daily Reset Queue &amp; Cohort Monitor
          </h1>
          <p className="mt-1 max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            Strictly enforces <code className="font-mono">refill = max(0, dailyCap - dailyCredits)</code> at{' '}
            {String(props.config.resetHourWib).padStart(2, '0')}:
            {String(props.config.resetMinuteWib).padStart(2, '0')} WIB across {props.config.cohortCount} deterministic cohorts while excluding Guest sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <span className="rounded-md border border-light-border bg-light-surface px-md py-sm font-mono text-[12px] dark:border-dark-border dark:bg-dark-surface">
            WIB Date: {getWibDateKey()}
          </span>
          <button
            type="button"
            onClick={() => props.setConfigOpen(true)}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-light-border-strong bg-light-surface px-md font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <span className="material-symbols-outlined text-[18px]">settings</span>
            <span>Window Config</span>
          </button>
          <button
            type="button"
            onClick={() => void props.loadResetState()}
            disabled={props.loading}
            className="inline-flex h-10 items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md font-label text-label-md text-accent-cyan"
          >
            <span className={`material-symbols-outlined text-[18px] ${props.loading ? 'animate-spin' : ''}`}>
              refresh
            </span>
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <section className="grid grid-cols-2 gap-md lg:grid-cols-6">
        {[
          { label: 'Registered Accounts', value: props.summary.registeredCount.toLocaleString(), accent: '' },
          { label: 'Needs Refill', value: props.summary.eligibleTotal.toLocaleString(), accent: 'text-warning' },
          { label: 'Already at Cap', value: props.summary.atCapTotal.toLocaleString(), accent: 'text-success' },
          { label: 'Pending Restore', value: `${props.summary.pendingCreditsTotal.toLocaleString()} CR`, accent: 'text-accent-cyan' },
          { label: 'Tier 10 Excluded', value: props.summary.unlimitedTotal.toLocaleString(), accent: 'text-spectral-purple' },
          { label: 'Logged Cycles', value: props.summary.cyclesCount.toLocaleString(), accent: '' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              {item.label}
            </span>
            <p className={`mt-2 font-headline text-headline-sm tabular-nums ${item.accent}`}>
              {item.value}
            </p>
          </div>
        ))}
      </section>

      {/* Guest Exclusion & Cohort Eligibility Lookup */}
      <section className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface">
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
              ELIGIBILITY &amp; GUEST EXCLUSION CHECK
            </p>
            <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Verify an account’s assigned reset cohort, cap headroom, or confirm guest non-enrollment.
            </p>
          </div>
          <input
            type="search"
            value={props.lookupInput}
            onChange={(e) => props.setLookupInput(e.target.value)}
            placeholder="Check UID, email, or type 'guest'..."
            className="h-10 w-full max-w-sm rounded-md border border-light-border bg-light-background px-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
          />
        </div>
        {props.lookupResult && (
          <div className="mt-md rounded-lg border border-accent-cyan/30 bg-accent-cyan/5 p-md font-mono text-[12px]">
            {props.lookupResult.kind === 'user' ? (
              <span>
                <strong>{props.lookupResult.user.displayName}</strong> ({props.lookupResult.user.email}) →{' '}
                <strong>{props.lookupResult.cohortLabel}</strong> ({props.lookupResult.cohortWindow}) · Daily:{' '}
                {props.lookupResult.user.dailyCredits.toLocaleString()} /{' '}
                {props.lookupResult.user.dailyCap.toLocaleString()} CR · Refill due:{' '}
                <span className="text-accent-cyan">+{props.lookupResult.refillNeeded.toLocaleString()} CR</span>
              </span>
            ) : (
              <span>{props.lookupResult.message}</span>
            )}
          </div>
        )}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-sm border-b border-light-border pb-sm dark:border-dark-border">
        {[
          { id: 'queue' as const, label: `Cohort Queue (${props.cohorts.length})`, icon: 'view_kanban' },
          { id: 'detail' as const, label: `Cohort Detail (${props.activeCohort?.cohortId || ''})`, icon: 'group' },
          { id: 'failed' as const, label: `Failed / Partial (${props.failedCycles.length})`, icon: 'error_outline' },
          { id: 'history' as const, label: `Reset History (${props.cycles.length})`, icon: 'history' },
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

      {/* Tab 1: Cohort Queue */}
      {props.tab === 'queue' && (
        <div className="grid grid-cols-1 gap-md md:grid-cols-2 xl:grid-cols-3">
          {props.cohorts.map((bucket) => {
            const isRunning = props.runningCohortId === bucket.cohortId;
            return (
              <div
                key={bucket.cohortId}
                className="flex flex-col justify-between gap-lg rounded-xl border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-headline text-title-lg">{bucket.label}</span>
                    <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[11px] text-accent-cyan">
                      {bucket.windowLabel}
                    </span>
                  </div>
                  <div className="mt-md grid grid-cols-2 gap-sm font-mono text-[12px]">
                    <div className="rounded border border-light-border p-sm dark:border-dark-border">
                      <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">Needs Refill</span>
                      <p className="font-headline text-title-md text-warning">{bucket.eligibleToRefill.length}</p>
                    </div>
                    <div className="rounded border border-light-border p-sm dark:border-dark-border">
                      <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">At Cap</span>
                      <p className="font-headline text-title-md text-success">{bucket.alreadyAtCapCount}</p>
                    </div>
                  </div>
                  <p className="mt-sm font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    Credits to restore: <strong className="text-accent-cyan">+{bucket.totalCreditsPending.toLocaleString()} CR</strong> · {bucket.users.length} total users
                  </p>
                </div>

                <div className="flex items-center justify-between gap-sm border-t border-light-border pt-md dark:border-dark-border">
                  <button
                    type="button"
                    onClick={() => {
                      props.setSelectedCohortId(bucket.cohortId);
                      props.setTab('detail');
                    }}
                    className="rounded-md border border-light-border-strong px-md py-1.5 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                  >
                    Inspect Users
                  </button>
                  <button
                    type="button"
                    disabled={isRunning || bucket.eligibleToRefill.length === 0}
                    onClick={() => void handleRunCohort(bucket)}
                    className="nyrven-primary-btn rounded-md bg-accent-cyan px-md py-1.5 font-mono text-[11px] font-semibold text-dark-background disabled:opacity-40"
                  >
                    {isRunning ? 'Executing...' : 'Run Refill-to-Cap'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Cohort Detail */}
      {props.tab === 'detail' && props.activeCohort && (
        <section className="space-y-md">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex items-center gap-sm">
              <select
                value={props.activeCohort.cohortId}
                onChange={(e) => props.setSelectedCohortId(e.target.value)}
                className="h-10 rounded-md border border-light-border bg-light-surface px-md font-label text-label-md dark:border-dark-border dark:bg-dark-surface"
              >
                {props.cohorts.map((c) => (
                  <option key={c.cohortId} value={c.cohortId}>
                    {c.label} ({c.windowLabel})
                  </option>
                ))}
              </select>
              <span className="font-mono text-[12px] text-light-text-muted dark:text-dark-text-muted">
                {props.activeCohort.eligibleToRefill.length} eligible · +{props.activeCohort.totalCreditsPending.toLocaleString()} CR pending
              </span>
            </div>
            <button
              type="button"
              disabled={props.runningCohortId === props.activeCohort.cohortId || props.activeCohort.eligibleToRefill.length === 0}
              onClick={() => void handleRunCohort(props.activeCohort!)}
              className="nyrven-primary-btn h-10 rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background disabled:opacity-40"
            >
              Execute {props.activeCohort.label} Refill
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <table className="w-full min-w-[780px] text-left">
              <thead>
                <tr className="border-b border-light-border font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  <th className="px-lg py-md">Account</th>
                  <th className="px-md py-md">Tier</th>
                  <th className="px-md py-md">Daily Balance</th>
                  <th className="px-md py-md">Daily Cap</th>
                  <th className="px-md py-md">Refill Due</th>
                  <th className="px-lg py-md">Eligibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {props.activeCohort.users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-lg py-2xl text-center font-body text-body-md text-light-text-muted dark:text-dark-text-muted">
                      No accounts hashed into this cohort.
                    </td>
                  </tr>
                ) : (
                  props.activeCohort.users.map((u) => {
                    const isUnlimited = u.tier >= 10 || u.role === 'admin';
                    const refillDue = isUnlimited || u.status === 'banned' ? 0 : Math.max(0, u.dailyCap - u.dailyCredits);
                    return (
                      <tr key={u.uid}>
                        <td className="px-lg py-md">
                          <p className="font-title text-title-sm">{u.displayName}</p>
                          <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {u.email}
                          </p>
                        </td>
                        <td className="px-md py-md font-mono text-[12px]">Tier {u.tier}</td>
                        <td className="px-md py-md font-mono text-[12px] tabular-nums">
                          {isUnlimited ? 'Unlimited' : u.dailyCredits.toLocaleString()}
                        </td>
                        <td className="px-md py-md font-mono text-[12px] tabular-nums">
                          {isUnlimited ? 'Unlimited' : u.dailyCap.toLocaleString()}
                        </td>
                        <td className="px-md py-md font-mono text-[12px] text-accent-cyan tabular-nums">
                          {refillDue > 0 ? `+${refillDue.toLocaleString()} CR` : '0 CR'}
                        </td>
                        <td className="px-lg py-md">
                          {isUnlimited ? (
                            <span className="rounded-sm border border-spectral-purple/40 bg-spectral-purple/10 px-2 py-0.5 font-mono text-[10px] uppercase text-spectral-purple">
                              Excluded · Tier 10
                            </span>
                          ) : u.status === 'banned' ? (
                            <span className="rounded-sm border border-error/40 bg-error/10 px-2 py-0.5 font-mono text-[10px] uppercase text-error">
                              Skipped · Banned
                            </span>
                          ) : refillDue > 0 ? (
                            <span className="rounded-sm border border-warning/40 bg-warning/10 px-2 py-0.5 font-mono text-[10px] uppercase text-warning">
                              Queued
                            </span>
                          ) : (
                            <span className="rounded-sm border border-success/40 bg-success/10 px-2 py-0.5 font-mono text-[10px] uppercase text-success">
                              At Cap
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 3: Failed / Partial Cycles */}
      {props.tab === 'failed' && (
        <section className="rounded-xl border border-light-border bg-light-surface p-2xl text-center dark:border-dark-border dark:bg-dark-surface">
          {props.failedCycles.length === 0 ? (
            <div className="space-y-2">
              <span className="material-symbols-outlined text-[32px] text-success">check_circle</span>
              <p className="font-title text-title-md">All Executed Reset Cycles Succeeded</p>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                No partial or failed cohort refill batches exist in Firestore history.
              </p>
            </div>
          ) : (
            <div className="space-y-md text-left">
              {props.failedCycles.map((c) => (
                <div key={c.id} className="rounded-lg border border-error/40 bg-error/5 p-md">
                  <p className="font-mono text-mono-sm font-semibold">
                    {c.cohortId} · {c.cycleDateWib} ({c.status})
                  </p>
                  <p className="font-body text-body-sm">{c.notes}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Reset Cycle History */}
      {props.tab === 'history' && (
        <section className="rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          {props.cycles.length === 0 ? (
            <div className="p-2xl text-center font-body text-body-md text-light-text-muted dark:text-dark-text-muted">
              No cohort reset cycles have been logged yet. Run any cohort batch above to record a cycle snapshot.
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border">
              {props.cycles.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-md p-lg">
                  <div className="space-y-1">
                    <div className="flex items-center gap-sm">
                      <span className="rounded-sm border border-success/40 bg-success/10 px-2 py-0.5 font-mono text-[10px] uppercase text-success">
                        {c.status}
                      </span>
                      <span className="font-title text-title-sm">
                        {c.cohortId} ({c.cohortWindow}) · {c.cycleDateWib}
                      </span>
                    </div>
                    <p className="font-mono text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                      Refilled: <strong>{c.accountsRefilled}</strong> / {c.eligibleAccounts} eligible · At Cap:{' '}
                      {c.alreadyAtCap} · Restored: <span className="text-accent-cyan">+{c.totalCreditsRestored.toLocaleString()} CR</span> · {c.durationMs}ms
                    </p>
                    <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      Executed by {c.executedByName} · {formatWibDateTime(c.createdAtMs)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Window Config Modal */}
      {props.configOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-lg backdrop-blur-sm"
          onClick={() => !props.savingCfg && props.setConfigOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reset Window Configuration"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h2 className="font-headline text-title-lg">WIB Reset Window Configuration</h2>
            <div className="mt-lg space-y-md">
              <div className="grid grid-cols-2 gap-md">
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Hour (WIB 0-23)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={props.config.resetHourWib}
                    onChange={(e) =>
                      props.setConfig((c) => ({
                        ...c,
                        resetHourWib: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Minute (0-59)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={props.config.resetMinuteWib}
                    onChange={(e) =>
                      props.setConfig((c) => ({
                        ...c,
                        resetMinuteWib: Math.min(59, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Cohort Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={props.config.cohortCount}
                    onChange={(e) =>
                      props.setConfig((c) => ({
                        ...c,
                        cohortCount: Math.min(8, Math.max(1, Number(e.target.value) || 5)),
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Spread (Minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={60}
                    value={props.config.cohortSpreadMinutes}
                    onChange={(e) =>
                      props.setConfig((c) => ({
                        ...c,
                        cohortSpreadMinutes: Math.min(60, Math.max(5, Number(e.target.value) || 20)),
                      }))
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between pt-sm">
                <span className="font-body text-body-sm">Exclude Guest 500-credit sessions</span>
                <input
                  type="checkbox"
                  checked={props.config.autoExcludeGuests}
                  onChange={(e) =>
                    props.setConfig((c) => ({ ...c, autoExcludeGuests: e.target.checked }))
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="font-body text-body-sm">Exclude Tier 10 Unlimited staff</span>
                <input
                  type="checkbox"
                  checked={props.config.autoExcludeUnlimited}
                  onChange={(e) =>
                    props.setConfig((c) => ({ ...c, autoExcludeUnlimited: e.target.checked }))
                  }
                />
              </label>
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => props.setConfigOpen(false)}
                className="h-10 rounded-md border border-light-border-strong px-lg font-label text-label-md dark:border-dark-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={props.savingCfg}
                onClick={() => void handleSaveConfig()}
                className="nyrven-primary-btn h-10 rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background"
              >
                {props.savingCfg ? 'Saving...' : 'Save Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
