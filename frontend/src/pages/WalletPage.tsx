import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { PublicShell } from '@/layouts/PublicShell';
import { ScrollProgressBar } from '@/components/shared';
import {
  GUEST_STARTER_CREDITS,
  formatCountdownHms,
  formatWibDateTime,
  getSecondsUntilNextWibReset,
  getTierByLevel,
} from '@/data/tiers';
import type { CreditLedgerEntry, CreditLedgerType, CreditWalletSource } from '@/types/auth';

type UsagePeriod = '7d' | '30d' | '90d' | 'all';
type LedgerDateFilter = 'all' | 'today' | '7d' | '30d';

const TOOL_BASE_COST: Record<'enhancer' | 'vectorizer' | 'stems' | 'batch', number> = {
  enhancer: 40,
  vectorizer: 40,
  stems: 60,
  batch: 70,
};

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function getWibDayStartMs(ms: number): number {
  const shifted = ms + WIB_OFFSET_MS;
  const dayIndex = Math.floor(shifted / DAY_MS);
  return dayIndex * DAY_MS - WIB_OFFSET_MS;
}

function formatWibDayShort(ms: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
  }).format(new Date(ms));
}

function formatWibDateShort(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
  }).format(new Date(ms));
}

function formatWibMonthShort(ms: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    month: 'short',
  }).format(new Date(ms));
}

function getLedgerDebitSplit(entry: CreditLedgerEntry): { dailyUsed: number; purchasedUsed: number } {
  if (entry.type !== 'spend') return { dailyUsed: 0, purchasedUsed: 0 };
  const absTotal = Math.abs(entry.amountDelta);
  const dailyUsed =
    typeof entry.dailyDelta === 'number'
      ? Math.abs(entry.dailyDelta)
      : entry.walletSource === 'daily'
        ? absTotal
        : 0;
  const purchasedUsed =
    typeof entry.purchasedDelta === 'number'
      ? Math.abs(entry.purchasedDelta)
      : entry.walletSource === 'purchased'
        ? absTotal
        : Math.max(0, absTotal - dailyUsed);
  return { dailyUsed, purchasedUsed };
}

function formatLedgerTypeLabel(type: CreditLedgerType): string {
  switch (type) {
    case 'spend':
      return 'DEBIT';
    case 'purchase':
      return 'TOP-UP';
    case 'refill':
      return 'RESET';
    case 'refund':
      return 'REFUND';
    default:
      return 'ADJUST';
  }
}

function formatLedgerSourceLabel(source: CreditWalletSource): string {
  switch (source) {
    case 'daily':
      return 'Daily';
    case 'purchased':
      return 'Purchased';
    case 'mixed':
      return 'Mixed';
    default:
      return 'System';
  }
}

function formatLedgerBalanceAfter(entry: CreditLedgerEntry): string {
  const hasDaily = typeof entry.balanceAfterDaily === 'number';
  const hasPurchased = typeof entry.balanceAfterPurchased === 'number';
  if (hasDaily && hasPurchased) {
    return `${entry.balanceAfterDaily!.toLocaleString()} Daily · ${entry.balanceAfterPurchased!.toLocaleString()} Purchased`;
  }
  if (hasDaily) return `${entry.balanceAfterDaily!.toLocaleString()} Daily`;
  if (hasPurchased) return `${entry.balanceAfterPurchased!.toLocaleString()} Purchased`;
  return 'Synced';
}

export function WalletPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const {
    firebaseUser,
    userProfile,
    authLoading,
    ledger,
    activities,
    accountDataLoading,
    accountDataError,
    reloadAccountData,
  } = useAuth();

  usePageMotion(pageRef, [Boolean(userProfile), authLoading, accountDataLoading]);

  const [countdownSeconds, setCountdownSeconds] = useState<number>(() =>
    getSecondsUntilNextWibReset()
  );
  const [usagePeriod, setUsagePeriod] = useState<UsagePeriod>('7d');
  const [toolSlug, setToolSlug] = useState<'enhancer' | 'vectorizer' | 'stems' | 'batch'>('enhancer');
  const [opMultiplier, setOpMultiplier] = useState<number>(1);
  const [qualityMultiplier, setQualityMultiplier] = useState<number>(1);
  const [costAnimKey, setCostAnimKey] = useState<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | CreditLedgerType>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | CreditWalletSource>('all');
  const [dateFilter, setDateFilter] = useState<LedgerDateFilter>('all');
  const [ledgerLimit, setLedgerLimit] = useState<number>(6);

  const [selectedTx, setSelectedTx] = useState<CreditLedgerEntry | null>(null);
  const [insufficientModalCost, setInsufficientModalCost] = useState<number | null>(null);
  const [showResetInfo, setShowResetInfo] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdownSeconds(getSecondsUntilNextWibReset());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedTx && insufficientModalCost === null) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTx(null);
        setInsufficientModalCost(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTx, insufficientModalCost]);

  const isGuest = !authLoading && !firebaseUser;
  const isAdminUnlimited = Boolean(
    userProfile && (userProfile.tier >= 10 || userProfile.role === 'admin')
  );
  const tierInfo = getTierByLevel(userProfile?.tier ?? 1);

  const dailyBalance = isGuest ? GUEST_STARTER_CREDITS : (userProfile?.dailyCredits ?? 0);
  const dailyCap = isGuest
    ? GUEST_STARTER_CREDITS
    : (userProfile?.dailyCap && userProfile.dailyCap > 0
        ? userProfile.dailyCap
        : tierInfo.dailyCap);
  const purchasedBalance = isGuest ? 0 : (userProfile?.purchasedCredits ?? 0);
  const spendableTotal = dailyBalance + purchasedBalance;
  const dailyPercent = isAdminUnlimited
    ? 100
    : dailyCap > 0
      ? Math.min(100, Math.round((dailyBalance / dailyCap) * 100))
      : 0;
  const isLowDaily = !isAdminUnlimited && !isGuest && dailyPercent <= 15;

  const estimatedCost = useMemo(
    () => Math.round(TOOL_BASE_COST[toolSlug] * opMultiplier * qualityMultiplier),
    [toolSlug, opMultiplier, qualityMultiplier]
  );

  const previewSplit = useMemo(() => {
    if (isAdminUnlimited) {
      return { fromDaily: 0, fromPurchased: 0, shortfall: 0 };
    }
    const fromDaily = Math.min(dailyBalance, estimatedCost);
    const remaining = estimatedCost - fromDaily;
    const fromPurchased = Math.min(purchasedBalance, remaining);
    const shortfall = Math.max(0, estimatedCost - (fromDaily + fromPurchased));
    return { fromDaily, fromPurchased, shortfall };
  }, [isAdminUnlimited, dailyBalance, purchasedBalance, estimatedCost]);

  const usageSummary = useMemo(() => {
    const now = Date.now();
    const periodDays =
      usagePeriod === '7d' ? 7 : usagePeriod === '30d' ? 30 : usagePeriod === '90d' ? 90 : null;
    const cutoff = periodDays !== null ? now - periodDays * DAY_MS : 0;

    const periodLedger = ledger.filter((item) => item.createdAtMs >= cutoff);
    const periodActivities = activities.filter((act) => act.createdAtMs >= cutoff);

    let consumed = 0;
    let dailyUsed = 0;
    let purchasedUsed = 0;
    let refunded = 0;
    let debitTxCount = 0;

    for (const entry of periodLedger) {
      if (entry.type === 'spend') {
        const split = getLedgerDebitSplit(entry);
        const total = Math.abs(entry.amountDelta);
        consumed += total;
        dailyUsed += split.dailyUsed;
        purchasedUsed += split.purchasedUsed;
        debitTxCount += 1;
      } else if (entry.type === 'refund') {
        refunded += Math.abs(entry.amountDelta);
      }
    }

    const totalOps = periodActivities.length > 0 ? periodActivities.length : debitTxCount;
    const successOps =
      periodActivities.length > 0
        ? periodActivities.filter((a) => a.status === 'completed').length
        : debitTxCount;

    const todayStart = getWibDayStartMs(now);
    let bars: Array<{ label: string; daily: number; purchased: number }> = [];

    if (usagePeriod === '7d') {
      bars = Array.from({ length: 7 }, (_, idx) => {
        const start = todayStart - (6 - idx) * DAY_MS;
        const end = start + DAY_MS;
        let d = 0;
        let p = 0;
        for (const entry of periodLedger) {
          if (entry.type === 'spend' && entry.createdAtMs >= start && entry.createdAtMs < end) {
            const split = getLedgerDebitSplit(entry);
            d += split.dailyUsed;
            p += split.purchasedUsed;
          }
        }
        return { label: formatWibDayShort(start), daily: d, purchased: p };
      });
    } else if (usagePeriod === '30d') {
      const bucketMs = Math.ceil((30 * DAY_MS) / 7);
      bars = Array.from({ length: 7 }, (_, idx) => {
        const start = now - (7 - idx) * bucketMs;
        const end = start + bucketMs;
        let d = 0;
        let p = 0;
        for (const entry of periodLedger) {
          if (entry.type === 'spend' && entry.createdAtMs >= start && entry.createdAtMs < end) {
            const split = getLedgerDebitSplit(entry);
            d += split.dailyUsed;
            p += split.purchasedUsed;
          }
        }
        return { label: idx === 6 ? 'Now' : `W${idx + 1}`, daily: d, purchased: p };
      });
    } else if (usagePeriod === '90d') {
      const bucketMs = Math.ceil((90 * DAY_MS) / 7);
      bars = Array.from({ length: 7 }, (_, idx) => {
        const start = now - (7 - idx) * bucketMs;
        const end = start + bucketMs;
        let d = 0;
        let p = 0;
        for (const entry of periodLedger) {
          if (entry.type === 'spend' && entry.createdAtMs >= start && entry.createdAtMs < end) {
            const split = getLedgerDebitSplit(entry);
            d += split.dailyUsed;
            p += split.purchasedUsed;
          }
        }
        return { label: formatWibDateShort(end - DAY_MS), daily: d, purchased: p };
      });
    } else {
      const debitEntries = periodLedger.filter((e) => e.type === 'spend');
      const earliest =
        debitEntries.length > 0
          ? Math.min(...debitEntries.map((e) => e.createdAtMs))
          : now - 180 * DAY_MS;
      const span = Math.max(7 * DAY_MS, now - earliest);
      const bucketMs = span / 7;
      bars = Array.from({ length: 7 }, (_, idx) => {
        const start = earliest + idx * bucketMs;
        const end = idx === 6 ? now + 1 : start + bucketMs;
        let d = 0;
        let p = 0;
        for (const entry of debitEntries) {
          if (entry.createdAtMs >= start && entry.createdAtMs < end) {
            const split = getLedgerDebitSplit(entry);
            d += split.dailyUsed;
            p += split.purchasedUsed;
          }
        }
        return { label: idx === 6 ? 'Now' : formatWibMonthShort(start), daily: d, purchased: p };
      });
    }

    const maxBarTotal = Math.max(1, ...bars.map((b) => b.daily + b.purchased));
    const periodLabel =
      usagePeriod === '7d'
        ? 'Daily Consumption · Last 7 Days'
        : usagePeriod === '30d'
          ? 'Rolling Consumption · Last 30 Days'
          : usagePeriod === '90d'
            ? 'Bi-Weekly Consumption · Last 90 Days'
            : 'Lifetime Usage · All Time';

    return {
      periodLabel,
      consumed,
      totalOps,
      dailyUsed,
      purchasedUsed,
      successOps,
      refunded,
      bars,
      maxBarTotal,
    };
  }, [ledger, activities, usagePeriod]);

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const todayStart = getWibDayStartMs(now);

    return ledger.filter((item) => {
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.subtitle || '').toLowerCase().includes(q) &&
        !item.id.toLowerCase().includes(q) &&
        !(item.referenceId || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && item.walletSource !== sourceFilter) return false;
      if (dateFilter === 'today' && item.createdAtMs < todayStart) return false;
      if (dateFilter === '7d' && item.createdAtMs < now - 7 * DAY_MS) return false;
      if (dateFilter === '30d' && item.createdAtMs < now - 30 * DAY_MS) return false;
      return true;
    });
  }, [ledger, searchQuery, typeFilter, sourceFilter, dateFilter]);

  const visibleLedger = useMemo(
    () => filteredLedger.slice(0, ledgerLimit),
    [filteredLedger, ledgerLimit]
  );

  const handleBuyCredits = (shortfallCredits?: number) => {
    if (typeof shortfallCredits === 'number' && shortfallCredits > 0) {
      navigate(`/wallet/buy?credits=${Math.max(500, shortfallCredits)}`);
      return;
    }
    navigate('/wallet/buy');
  };

  const handlePreviewDeduction = () => {
    if (!isAdminUnlimited && previewSplit.shortfall > 0) {
      setShowResetInfo(false);
      setInsufficientModalCost(estimatedCost);
      return;
    }
    pushToast({
      title: isAdminUnlimited
        ? 'Unlimited Studio Access'
        : `Preview OK: ${estimatedCost.toLocaleString()} CR`,
      description: isAdminUnlimited
        ? 'Tier 10 Admin accounts bypass tool credit deductions.'
        : `${previewSplit.fromDaily.toLocaleString()} Daily + ${previewSplit.fromPurchased.toLocaleString()} Purchased. No credits deducted.`,
      variant: 'info',
    });
  };

  const isLoadingView =
    authLoading || (Boolean(firebaseUser) && accountDataLoading && ledger.length === 0 && !userProfile);

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div
        ref={pageRef}
        className="mx-auto flex max-w-[1240px] flex-col gap-3xl px-lg py-3xl lg:px-2xl"
      >
        {/* Page Header */}
        <section className="hero-enter-1 flex flex-col gap-md border-b border-light-border pb-xl dark:border-dark-border">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-xs font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted"
          >
            <Link to="/" className="hover:text-light-on-surface dark:hover:text-dark-on-surface">
              Home
            </Link>
            <span>/</span>
            <span className="text-light-on-surface dark:text-dark-on-surface">Wallet</span>
          </nav>

          <div className="flex flex-col justify-between gap-xl md:flex-row md:items-end">
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                CREDIT MANAGEMENT
              </span>
              <h1 className="font-display text-display-md text-light-on-background dark:text-dark-primary sm:text-display-lg">
                My Wallet
              </h1>
              <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Track your daily tier allowance, permanent purchased credits, spending history, and exact tool costs.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-sm">
              <Link
                to="/profile"
                className="nyrven-btn inline-flex h-11 items-center gap-xs rounded border border-light-border-strong bg-light-surface px-lg font-label text-label-lg text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  person
                </span>
                <span>Profile</span>
              </Link>
              <button
                type="button"
                onClick={() => handleBuyCredits()}
                className="nyrven-primary-btn inline-flex h-11 items-center gap-xs rounded bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add_circle
                </span>
                <span>Buy Credits</span>
              </button>
            </div>
          </div>
        </section>

        {/* Loading Skeleton */}
        {isLoadingView ? (
          <section aria-label="Loading Wallet" className="flex flex-col gap-2xl">
            <div className="grid grid-cols-1 gap-xl md:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="flex h-44 animate-pulse flex-col justify-between rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface"
                >
                  <div className="h-3 w-28 rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
                  <div className="h-10 w-40 rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
                  <div className="h-3 w-full rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
                </div>
              ))}
            </div>
            <div className="flex h-72 animate-pulse flex-col gap-md rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface">
              <div className="h-5 w-48 rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
              <div className="h-12 w-full rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
              <div className="h-12 w-full rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
              <div className="h-12 w-full rounded bg-light-surface-raised dark:bg-dark-surface-raised" />
            </div>
          </section>
        ) : (
          <>
            {/* Network Error Banner */}
            {accountDataError && (
              <section
                role="alert"
                className="flex flex-col items-start justify-between gap-xl rounded-lg border border-error/40 bg-light-surface p-2xl dark:bg-dark-surface sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-md">
                  <span
                    className="material-symbols-outlined shrink-0 text-headline-md text-error"
                    aria-hidden="true"
                  >
                    cloud_off
                  </span>
                  <div className="flex flex-col gap-xs">
                    <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Unable to load wallet balances
                    </h2>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {accountDataError ||
                        'A temporary network interruption prevented syncing your credit ledger. No credits were modified.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void reloadAccountData()}
                  className="nyrven-primary-btn h-10 shrink-0 rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Retry Sync
                </button>
              </section>
            )}

            {/* Main Wallet Sections */}
            <div className="hero-enter-2 flex flex-col gap-3xl">
              {/* 3. WALLET OVERVIEW (Total + Daily + Purchased) */}
              <section
                aria-label="Wallet Overview"
                className="reveal-stagger grid grid-cols-1 items-stretch gap-xl md:grid-cols-3"
              >
                {/* Total Spendable Credits */}
                <div className="nyrven-card-hover flex flex-col justify-between gap-lg rounded-lg border border-light-border-strong bg-light-surface p-2xl dark:border-dark-border-strong dark:bg-dark-surface">
                  <div className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        Spendable Total
                      </span>
                      <span
                        className={`shrink-0 rounded-sm border px-sm py-0.5 font-mono text-label-sm ${
                          isAdminUnlimited
                            ? 'border-accent-purple/40 bg-accent-purple/10 text-accent-purple'
                            : isGuest
                              ? 'border-warning/40 bg-warning/10 text-warning'
                              : 'border-light-border bg-light-surface-raised text-accent-cyan dark:border-dark-border dark:bg-dark-surface-raised'
                        }`}
                      >
                        {isAdminUnlimited
                          ? 'TIER 10 · ADMIN'
                          : isGuest
                            ? 'GUEST TRIAL'
                            : `TIER ${tierInfo.level} · ${tierInfo.name.toUpperCase()}`}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-sm pt-xs">
                      <span className="font-display text-display-md tabular-nums text-light-on-surface dark:text-dark-primary sm:text-display-lg">
                        {isAdminUnlimited ? 'UNLIMITED' : spendableTotal.toLocaleString()}
                      </span>
                      {!isAdminUnlimited && (
                        <span className="font-mono text-label-md text-light-text-muted dark:text-dark-text-muted">
                          CR
                        </span>
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {isAdminUnlimited
                        ? 'Studio Admin bypasses credit debits across all NYRVEN tools.'
                        : isGuest
                          ? 'Guest session includes a 500 CR trial allowance with no daily refill.'
                          : `Combined Daily (${dailyBalance.toLocaleString()}) + Purchased (${purchasedBalance.toLocaleString()}). Tools debit Daily credits first.`}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-sm border-t border-light-border pt-md dark:border-dark-border">
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      Debit Order
                    </span>
                    <span className="font-mono text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Daily → Purchased
                    </span>
                  </div>
                </div>

                {/* Daily Credits Card */}
                <div className="nyrven-card-hover flex flex-col justify-between gap-lg rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface">
                  <div className="flex flex-col gap-sm">
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        Daily Credits
                      </span>
                      <span
                        className={`shrink-0 rounded-sm border px-sm py-0.5 font-mono text-label-sm ${
                          isGuest
                            ? 'border-warning/30 bg-warning/10 text-warning'
                            : isAdminUnlimited
                              ? 'border-accent-purple/30 bg-accent-purple/10 text-accent-purple'
                              : 'border-accent-cyan/30 bg-accent-cyan/10 text-accent-cyan'
                        }`}
                      >
                        {isGuest
                          ? 'NO REFILL'
                          : isAdminUnlimited
                            ? 'UNLIMITED'
                            : 'REFILLS 07:00 WIB'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-xs pt-xs">
                      <span className="font-display text-headline-lg tabular-nums text-light-on-surface dark:text-dark-primary">
                        {isAdminUnlimited ? '∞' : dailyBalance.toLocaleString()}
                      </span>
                      <span className="font-mono text-body-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
                        {isAdminUnlimited ? 'Unlimited' : `/ ${dailyCap.toLocaleString()} Credits`}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-light-background-elevated dark:bg-dark-background-elevated">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isLowDaily ? 'bg-warning' : 'bg-accent-cyan'
                        }`}
                        style={{ width: `${dailyPercent}%` }}
                      />
                    </div>
                  </div>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {isGuest
                      ? 'One-time starter allowance for guest visitors. Sign in to unlock daily refills.'
                      : 'Refills to your tier cap once every 24h. Unused daily credits do not stack.'}
                  </p>
                </div>

                {/* Purchased Credits Card */}
                <div className="nyrven-card-hover flex flex-col justify-between gap-lg rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface">
                  <div className="flex flex-col gap-sm">
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        Purchased Credits
                      </span>
                      <span className="shrink-0 rounded-sm border border-success/30 bg-success/10 px-sm py-0.5 font-mono text-label-sm text-success">
                        Permanent Balance
                      </span>
                    </div>
                    <div className="flex items-baseline gap-xs pt-xs">
                      <span className="font-display text-headline-lg tabular-nums text-light-on-surface dark:text-dark-primary">
                        {purchasedBalance.toLocaleString()}
                      </span>
                      <span className="font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
                        Credits
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      No daily expiration or refill cap. Preserved until Daily Credits reach zero.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-sm border-t border-light-border pt-md dark:border-dark-border">
                    <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                      Top-up via QRIS
                    </span>
                    <button
                      type="button"
                      onClick={() => handleBuyCredits()}
                      className="inline-flex items-center gap-xs font-mono text-label-sm text-accent-cyan hover:underline"
                    >
                      <span>Add Credits</span>
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                </div>
              </section>

              {/* 4. TIER ALLOWANCE & DAILY RESET */}
              <section
                id="tier-reset-panel"
                aria-label="Tier Allowance and Daily Reset"
                className="reveal-section nyrven-card-hover rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface"
              >
                {isAdminUnlimited ? (
                  <div className="flex flex-col justify-between gap-xl sm:flex-row sm:items-center">
                    <div className="flex items-center gap-lg">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-accent-purple/40 bg-accent-purple/15 text-accent-purple">
                        <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                          all_inclusive
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-label-sm uppercase tracking-wider text-accent-purple">
                          TIER 10 · STUDIO ADMIN
                        </span>
                        <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                          UNLIMITED Credit Allowance Active
                        </h2>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Daily cap enforcement and tool credit debits are bypassed for Studio Admin operations. Purchased balance remains preserved.
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 self-start rounded-sm border border-accent-purple/40 bg-accent-purple/15 px-md py-xs font-mono text-label-sm text-accent-purple sm:self-center">
                      UNLIMITED
                    </span>
                  </div>
                ) : isGuest ? (
                  <div className="flex flex-col justify-between gap-xl lg:flex-row lg:items-center">
                    <div className="flex items-center gap-lg">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-warning/40 bg-warning/15 text-warning">
                        <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                          person_outline
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-label-sm uppercase tracking-wider text-warning">
                          GUEST SESSION · NO DAILY REFILL
                        </span>
                        <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                          500 CR One-Time Trial Allowance
                        </h2>
                        <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                          Guest sessions do not receive daily resets or permanent credit top-ups. Sign in to unlock daily refills and QRIS purchases.
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-sm">
                      <Link
                        to="/login"
                        className="nyrven-btn inline-flex h-10 items-center rounded border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                      >
                        Sign In
                      </Link>
                      <Link
                        to="/register"
                        className="nyrven-primary-btn inline-flex h-10 items-center rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                      >
                        Create Account
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 items-center gap-2xl lg:grid-cols-12">
                    <div className="flex flex-col gap-xs lg:col-span-5">
                      <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                        NEXT DAILY REFRESH 07:00 WIB
                      </span>
                      <div className="flex flex-wrap items-baseline gap-md">
                        <span className="font-display text-headline-lg tabular-nums text-light-on-surface dark:text-dark-primary">
                          {formatCountdownHms(countdownSeconds)}
                        </span>
                        <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                          UTC+7 · Asia/Jakarta
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Daily resets run in staggered 5-minute cohorts starting at 07:00 WIB to keep queue latency low.
                      </p>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated lg:col-span-4">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        Refill-to-Cap Rule
                      </span>
                      <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        At 07:00 WIB, your Daily balance tops back up to{' '}
                        <strong className="text-light-on-surface dark:text-dark-on-surface">
                          {dailyCap.toLocaleString()} CR
                        </strong>
                        . Purchased credits remain untouched.
                      </span>
                    </div>
                    <div className="flex flex-col items-start gap-sm lg:col-span-3 lg:items-end">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Rank Allowance
                      </span>
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        Tier {tierInfo.level} · {dailyCap.toLocaleString()} CR/day
                      </span>
                      <Link
                        to="/profile#rank-progression"
                        className="font-mono text-label-sm text-accent-cyan hover:underline"
                      >
                        View Rank Progression →
                      </Link>
                    </div>
                  </div>
                )}
              </section>

              {/* 5. CREDIT USAGE SUMMARY + TOOL COST PREVIEW */}
              <section className="reveal-section grid grid-cols-1 items-start gap-2xl lg:grid-cols-12">
                {/* Credit Usage Summary (7 cols on lg) */}
                <div className="nyrven-card-hover flex flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface lg:col-span-7">
                  <div className="flex flex-col justify-between gap-md sm:flex-row sm:items-center">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Credit Usage Summary
                      </h2>
                      <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                        Spending trend and debit breakdown across NYRVEN tools.
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1 rounded border border-light-border bg-light-background-elevated p-1 dark:border-dark-border dark:bg-dark-background-elevated">
                      {(
                        [
                          { id: '7d', label: '7 Days' },
                          { id: '30d', label: '30 Days' },
                          { id: '90d', label: '90 Days' },
                          { id: 'all', label: 'All Time' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setUsagePeriod(opt.id)}
                          className={`rounded-sm px-sm py-1 font-mono text-label-sm transition-colors ${
                            usagePeriod === opt.id
                              ? 'bg-light-surface text-accent-cyan dark:bg-dark-surface'
                              : 'text-light-text-secondary hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:text-dark-on-surface'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact Spending Trend Chart */}
                  <div className="flex flex-col gap-md rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <span className="font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                        {usageSummary.periodLabel}
                      </span>
                      <div className="flex items-center gap-md font-mono text-label-sm">
                        <span className="flex items-center gap-xs text-light-text-secondary dark:text-dark-text-secondary">
                          <span className="h-2 w-2 rounded-sm bg-accent-cyan" />
                          Daily
                        </span>
                        <span className="flex items-center gap-xs text-light-text-secondary dark:text-dark-text-secondary">
                          <span className="h-2 w-2 rounded-sm bg-accent-purple" />
                          Purchased
                        </span>
                      </div>
                    </div>
                    <div className="grid h-32 grid-cols-7 items-end gap-sm pt-sm">
                      {usageSummary.bars.map((bar, idx) => {
                        const totalBar = bar.daily + bar.purchased;
                        const dailyHeight =
                          totalBar > 0 ? Math.round((bar.daily / usageSummary.maxBarTotal) * 100) : 0;
                        const purchasedHeight =
                          totalBar > 0
                            ? Math.round((bar.purchased / usageSummary.maxBarTotal) * 100)
                            : 0;
                        return (
                          <div
                            key={`${usagePeriod}-${idx}`}
                            className="usage-bar-col flex h-full flex-col items-center justify-end gap-xs"
                            title={`${bar.label}: ${totalBar.toLocaleString()} CR (${bar.daily.toLocaleString()} Daily · ${bar.purchased.toLocaleString()} Purchased)`}
                          >
                            <div
                              className="usage-bar-stack flex h-24 w-full max-w-[32px] flex-col justify-end overflow-hidden rounded-sm border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface"
                              style={{ animationDelay: `${idx * 45}ms` }}
                            >
                              {purchasedHeight > 0 && (
                                <div
                                  className="w-full bg-accent-purple"
                                  style={{ height: `${Math.max(6, purchasedHeight)}%` }}
                                />
                              )}
                              {dailyHeight > 0 && (
                                <div
                                  className="w-full bg-accent-cyan"
                                  style={{ height: `${Math.max(6, dailyHeight)}%` }}
                                />
                              )}
                            </div>
                            <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                              {bar.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 6 Usage Metrics */}
                  <div className="grid grid-cols-2 gap-md sm:grid-cols-3">
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Credits Consumed
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {usageSummary.consumed.toLocaleString()} CR
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Tool Operations
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {usageSummary.totalOps.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Daily Used
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-accent-cyan">
                        {usageSummary.dailyUsed.toLocaleString()} CR
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Purchased Used
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-accent-purple">
                        {usageSummary.purchasedUsed.toLocaleString()} CR
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Successful Ops
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-success">
                        {usageSummary.successOps.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                      <span className="font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                        Refunded Credits
                      </span>
                      <span className="font-display text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                        {usageSummary.refunded.toLocaleString()} CR
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tool Cost Preview (5 cols on lg) */}
                <div className="nyrven-card-hover flex flex-col gap-lg rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface lg:col-span-5">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-label-sm uppercase tracking-wider text-accent-cyan">
                      Pre-Flight Calculator
                    </span>
                    <h2 className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface">
                      Tool Cost Preview
                    </h2>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Check exact credit cost and debit order before running a tool. No credits are deducted here.
                    </p>
                  </div>

                  <div className="flex flex-col gap-md">
                    <div className="flex flex-col gap-xs">
                      <label
                        htmlFor="preview-tool-select"
                        className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                      >
                        Tool
                      </label>
                      <select
                        id="preview-tool-select"
                        value={toolSlug}
                        onChange={(e) => {
                          setToolSlug(
                            e.target.value as 'enhancer' | 'vectorizer' | 'stems' | 'batch'
                          );
                          setCostAnimKey((k) => k + 1);
                        }}
                        className="h-10 rounded border border-light-border-strong bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-on-surface"
                      >
                        <option value="enhancer">Image Enhancer</option>
                        <option value="vectorizer">SVG Vectorizer</option>
                        <option value="stems">Audio Stem Splitter</option>
                        <option value="batch">Batch Asset Optimizer</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                      <div className="flex flex-col gap-xs">
                        <label
                          htmlFor="preview-op-select"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Operation
                        </label>
                        <select
                          id="preview-op-select"
                          value={opMultiplier}
                          onChange={(e) => {
                            setOpMultiplier(Number(e.target.value));
                            setCostAnimKey((k) => k + 1);
                          }}
                          className="h-10 rounded border border-light-border-strong bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-on-surface"
                        >
                          <option value={1}>Single Pass (1x)</option>
                          <option value={2}>Dual Pass (2x)</option>
                          <option value={5}>Batch Queue (5x)</option>
                        </select>
                      </div>
                      <div className="flex flex-col gap-xs">
                        <label
                          htmlFor="preview-quality-select"
                          className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                        >
                          Quality
                        </label>
                        <select
                          id="preview-quality-select"
                          value={qualityMultiplier}
                          onChange={(e) => {
                            setQualityMultiplier(Number(e.target.value));
                            setCostAnimKey((k) => k + 1);
                          }}
                          className="h-10 rounded border border-light-border-strong bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-on-surface"
                        >
                          <option value={1}>Standard</option>
                          <option value={1.5}>High Detail</option>
                          <option value={3}>Ultra 4K</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Debit Breakdown */}
                  <div className="flex flex-col gap-sm rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                        Estimated Cost
                      </span>
                      <span
                        key={costAnimKey}
                        className="nyrven-num-pop font-display text-title-lg tabular-nums text-light-on-surface dark:text-dark-primary"
                      >
                        {estimatedCost.toLocaleString()} CR
                      </span>
                    </div>
                    <div className="flex flex-col gap-xs border-t border-light-border pt-sm dark:border-dark-border">
                      <div className="flex items-center justify-between font-mono text-label-sm">
                        <span className="text-light-text-muted dark:text-dark-text-muted">
                          1. From Daily Credits
                        </span>
                        <span className="tabular-nums text-accent-cyan">
                          {isAdminUnlimited
                            ? '0 CR (Unlimited)'
                            : `${previewSplit.fromDaily > 0 ? '-' : ''}${previewSplit.fromDaily.toLocaleString()} CR`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-label-sm">
                        <span className="text-light-text-muted dark:text-dark-text-muted">
                          2. From Purchased Credits
                        </span>
                        <span className="tabular-nums text-accent-purple">
                          {isAdminUnlimited
                            ? '0 CR'
                            : `${previewSplit.fromPurchased > 0 ? '-' : ''}${previewSplit.fromPurchased.toLocaleString()} CR`}
                        </span>
                      </div>
                    </div>
                    {!isAdminUnlimited && previewSplit.shortfall > 0 && (
                      <div className="mt-xs flex items-center justify-between rounded border border-error/40 bg-error/10 p-sm font-mono text-label-sm text-error">
                        <span>Insufficient balance</span>
                        <span className="tabular-nums">
                          Short by {previewSplit.shortfall.toLocaleString()} CR
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handlePreviewDeduction}
                    className="nyrven-primary-btn h-10 w-full rounded bg-light-primary px-md font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    Preview Deduction
                  </button>
                </div>
              </section>

              {/* 6. RECENT CREDIT LEDGER */}
              <section
                id="credit-ledger"
                aria-labelledby="heading-ledger"
                className="reveal-section nyrven-card-hover flex flex-col gap-xl rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface"
              >
                <div className="flex flex-col justify-between gap-sm sm:flex-row sm:items-center">
                  <div className="flex flex-col gap-0.5">
                    <h2
                      id="heading-ledger"
                      className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface"
                    >
                      Recent Credit Ledger
                    </h2>
                    <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Click any transaction row to inspect full debit, reference, and wallet source details.
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-label-sm tabular-nums text-light-text-muted dark:text-dark-text-muted">
                    {filteredLedger.length === 0
                      ? ledger.length === 0
                        ? '0 entries'
                        : '0 matching entries'
                      : `Showing ${visibleLedger.length} of ${filteredLedger.length}`}
                  </span>
                </div>

                {/* Search & Filters */}
                <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-12">
                  <div className="relative flex items-center sm:col-span-2 lg:col-span-5">
                    <span
                      className="material-symbols-outlined absolute left-3 text-title-md text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setLedgerLimit(6);
                      }}
                      placeholder="Search tool, bundle, or reference ID..."
                      className="h-10 w-full rounded border border-light-border bg-light-background-elevated pl-10 pr-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <select
                      aria-label="Filter by type"
                      value={typeFilter}
                      onChange={(e) => {
                        setTypeFilter(e.target.value as 'all' | CreditLedgerType);
                        setLedgerLimit(6);
                      }}
                      className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                    >
                      <option value="all">All Types</option>
                      <option value="spend">Tool Debit</option>
                      <option value="purchase">Top-Up</option>
                      <option value="refill">Daily Reset</option>
                      <option value="refund">Refund</option>
                      <option value="adjustment">Adjustment</option>
                    </select>
                  </div>
                  <div className="lg:col-span-3">
                    <select
                      aria-label="Filter by wallet source"
                      value={sourceFilter}
                      onChange={(e) => {
                        setSourceFilter(e.target.value as 'all' | CreditWalletSource);
                        setLedgerLimit(6);
                      }}
                      className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                    >
                      <option value="all">All Wallet Sources</option>
                      <option value="daily">Daily Credits</option>
                      <option value="purchased">Purchased Credits</option>
                      <option value="mixed">Daily + Purchased</option>
                      <option value="system">System</option>
                    </select>
                  </div>
                  <div className="lg:col-span-2">
                    <select
                      aria-label="Filter by date"
                      value={dateFilter}
                      onChange={(e) => {
                        setDateFilter(e.target.value as LedgerDateFilter);
                        setLedgerLimit(6);
                      }}
                      className="h-10 w-full rounded border border-light-border bg-light-background-elevated px-md font-body text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Today</option>
                      <option value="7d">Last 7 Days</option>
                      <option value="30d">Last 30 Days</option>
                    </select>
                  </div>
                </div>

                {/* Ledger Table / Empty State */}
                {filteredLedger.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-sm rounded-md border border-dashed border-light-border-strong bg-light-background-elevated p-3xl text-center dark:border-dark-border-strong dark:bg-dark-background-elevated">
                    <span
                      className="material-symbols-outlined text-headline-lg text-light-text-muted dark:text-dark-text-muted"
                      aria-hidden="true"
                    >
                      receipt_long
                    </span>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      No credit activity found
                    </h3>
                    <p className="max-w-md font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {isGuest
                        ? 'Sign in to record and inspect your daily tier refills, tool debits, and QRIS credit purchases.'
                        : 'Tool debits, daily tier refills, and QRIS credit purchases will appear here once recorded.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-md border border-light-border dark:border-dark-border">
                    {/* Desktop Header */}
                    <div className="hidden grid-cols-12 gap-md border-b border-light-border bg-light-background-elevated px-lg py-sm font-mono text-label-sm uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted md:grid">
                      <div className="col-span-4">Activity / Reference</div>
                      <div className="col-span-2">Type</div>
                      <div className="col-span-2">Source</div>
                      <div className="col-span-2">Timestamp</div>
                      <div className="col-span-2 text-right">Amount</div>
                    </div>
                    <div className="divide-y divide-light-border dark:divide-dark-border">
                      {visibleLedger.map((item) => {
                        const isPos = item.amountDelta > 0;
                        const badgeColor =
                          item.type === 'purchase'
                            ? 'border-success/30 bg-success/10 text-success'
                            : item.type === 'refill'
                              ? 'border-accent-cyan/30 bg-accent-cyan/10 text-accent-cyan'
                              : item.type === 'refund'
                                ? 'border-warning/30 bg-warning/10 text-warning'
                                : 'border-light-border bg-light-background-elevated text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary';

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedTx(item)}
                            className="flex w-full flex-col gap-sm px-lg py-md text-left transition-colors hover:bg-light-background-elevated dark:hover:bg-dark-background-elevated md:grid md:grid-cols-12 md:items-center md:gap-md"
                          >
                            <div className="flex min-w-0 flex-col gap-0.5 md:col-span-4">
                              <span className="truncate font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                                {item.title}
                              </span>
                              <span className="truncate font-mono text-label-sm text-light-text-muted dark:text-dark-text-muted">
                                {item.subtitle ||
                                  (item.referenceId ? `${item.id} · ${item.referenceId}` : item.id)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-sm md:contents">
                              <div className="flex items-center gap-sm md:contents">
                                <div className="md:col-span-2">
                                  <span
                                    className={`inline-block rounded-sm border px-sm py-0.5 font-mono text-label-sm uppercase ${badgeColor}`}
                                  >
                                    {formatLedgerTypeLabel(item.type)}
                                  </span>
                                </div>
                                <div className="font-mono text-label-sm text-light-text-secondary dark:text-dark-text-secondary md:col-span-2">
                                  {formatLedgerSourceLabel(item.walletSource)}
                                </div>
                              </div>

                              <div className="font-mono text-label-sm tabular-nums text-light-text-muted dark:text-dark-text-muted md:col-span-2">
                                {formatWibDateTime(item.createdAtMs)}
                              </div>

                              <div
                                className={`text-right font-mono text-label-lg font-medium tabular-nums md:col-span-2 ${
                                  isPos
                                    ? 'text-success'
                                    : 'text-light-on-surface dark:text-dark-on-surface'
                                }`}
                              >
                                {isPos ? '+' : ''}
                                {item.amountDelta.toLocaleString()} CR
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {filteredLedger.length > visibleLedger.length && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setLedgerLimit((prev) => prev + 6)}
                      className="nyrven-btn h-10 rounded border border-light-border-strong bg-light-surface-raised px-xl font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                    >
                      Load More Activity
                    </button>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>

      {/* TRANSACTION DETAILS MODAL */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-2xl backdrop-blur-md"
          onClick={() => setSelectedTx(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tx-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-lg border border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <div className="flex items-start justify-between gap-md border-b border-light-border px-2xl py-lg dark:border-dark-border">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-label-sm text-accent-cyan">
                  {selectedTx.id} · {formatLedgerTypeLabel(selectedTx.type)}
                </span>
                <h3
                  id="tx-modal-title"
                  className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  {selectedTx.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelectedTx(null)}
                className="nyrven-btn flex h-8 w-8 items-center justify-center rounded border border-light-border bg-light-surface-raised text-light-text-muted dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-text-muted"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-md p-2xl">
              <div className="flex flex-col gap-sm rounded-md border border-light-border bg-light-background-elevated p-lg font-mono text-label-sm dark:border-dark-border dark:bg-dark-background-elevated">
                <div className="flex justify-between gap-md">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Amount</span>
                  <span
                    className={`font-medium tabular-nums ${
                      selectedTx.amountDelta > 0
                        ? 'text-success'
                        : 'text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    {selectedTx.amountDelta > 0 ? '+' : ''}
                    {selectedTx.amountDelta.toLocaleString()} CR
                  </span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-light-text-muted dark:text-dark-text-muted">
                    Wallet Source
                  </span>
                  <span className="text-light-on-surface dark:text-dark-on-surface">
                    {formatLedgerSourceLabel(selectedTx.walletSource)}
                  </span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Reference</span>
                  <span className="text-light-on-surface dark:text-dark-on-surface">
                    {selectedTx.referenceId || selectedTx.id}
                  </span>
                </div>
                <div className="flex justify-between gap-md">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Timestamp</span>
                  <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {formatWibDateTime(selectedTx.createdAtMs)}
                  </span>
                </div>
                <div className="flex justify-between gap-md border-t border-light-border pt-sm dark:border-dark-border">
                  <span className="text-light-text-muted dark:text-dark-text-muted">
                    Balance After
                  </span>
                  <span className="text-right text-light-on-surface dark:text-dark-on-surface">
                    {formatLedgerBalanceAfter(selectedTx)}
                  </span>
                </div>
              </div>
              {selectedTx.note && (
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  {selectedTx.note}
                </p>
              )}
            </div>

            <div className="flex justify-end border-t border-light-border bg-light-background-elevated px-2xl py-lg dark:border-dark-border dark:bg-dark-background-elevated">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="nyrven-primary-btn h-10 rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSUFFICIENT CREDITS MODAL */}
      {insufficientModalCost !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-2xl backdrop-blur-md"
          onClick={() => setInsufficientModalCost(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="insuff-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-lg border border-error/50 bg-light-surface shadow-2xl dark:bg-dark-surface"
          >
            <div className="flex items-start justify-between gap-md border-b border-light-border px-2xl py-lg dark:border-dark-border">
              <div className="flex items-center gap-sm">
                <span className="material-symbols-outlined text-title-lg text-error" aria-hidden="true">
                  error_outline
                </span>
                <h3
                  id="insuff-title"
                  className="font-display text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Not Enough Credits
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setInsufficientModalCost(null)}
                className="nyrven-btn flex h-8 w-8 items-center justify-center rounded border border-light-border bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface-raised"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-lg p-2xl">
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                This operation requires more credits than your combined Daily and Purchased balance.
              </p>
              <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-background-elevated p-md font-mono text-label-sm dark:border-dark-border dark:bg-dark-background-elevated">
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">
                    Required Cost
                  </span>
                  <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {insufficientModalCost.toLocaleString()} CR
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">
                    Your Spendable Balance
                  </span>
                  <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    {spendableTotal.toLocaleString()} CR
                  </span>
                </div>
                <div className="flex justify-between border-t border-light-border pt-xs text-error dark:border-dark-border">
                  <span>Exact Shortfall</span>
                  <span className="tabular-nums">
                    -{Math.max(0, insufficientModalCost - spendableTotal).toLocaleString()} CR
                  </span>
                </div>
              </div>

              {showResetInfo && (
                <div className="rounded-md border border-accent-cyan/30 bg-accent-cyan/10 p-md font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                  {isGuest ? (
                    <span>
                      Guest sessions do not refill daily. Sign in to unlock daily refills at{' '}
                      <strong>07:00 WIB</strong>.
                    </span>
                  ) : (
                    <span>
                      Next daily reset at <strong>07:00 WIB</strong> (in{' '}
                      <strong className="font-mono tabular-nums">
                        {formatCountdownHms(countdownSeconds)}
                      </strong>
                      ) will refill your Daily balance up to{' '}
                      <strong>{dailyCap.toLocaleString()} CR</strong>.
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-sm">
                <button
                  type="button"
                  onClick={() => {
                    const shortfall = Math.max(0, insufficientModalCost - spendableTotal);
                    setInsufficientModalCost(null);
                    handleBuyCredits(shortfall);
                  }}
                  className="nyrven-primary-btn flex h-10 items-center justify-center rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Buy Credits
                </button>
                <div className="grid grid-cols-2 gap-sm">
                  <button
                    type="button"
                    onClick={() => setShowResetInfo((prev) => !prev)}
                    className="nyrven-btn h-10 rounded border border-light-border bg-light-surface-raised px-md font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    Wait for Daily Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setInsufficientModalCost(null)}
                    className="nyrven-btn h-10 rounded border border-light-border bg-light-surface-raised px-md font-label text-label-md text-light-on-surface dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </PublicShell>
  );
}

export default WalletPage;
