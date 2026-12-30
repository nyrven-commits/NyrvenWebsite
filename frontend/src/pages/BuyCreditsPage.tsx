import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { PublicShell } from '@/layouts/PublicShell';
import { ScrollProgressBar } from '@/components/shared';
import {
  CREDIT_PACKAGES,
  CUSTOM_CREDIT_MAX,
  CUSTOM_CREDIT_MIN,
  CUSTOM_CREDIT_STEP,
  clampCustomCredits,
  computePurchaseXp,
  formatIdr,
  getCreditPackageById,
  type CreditPackage,
} from '@/data/creditPackages';
import { formatWibDateTime } from '@/data/tiers';
import { DEFAULT_PRICING_CONFIG, fetchPublishedPricingConfig } from '@/services/admin';
import { PaymentApiError, createQrisOrder, type QrisOrderDto } from '@/services/payments';
import type { PricingConfigDocument, PurchaseRecord } from '@/types/auth';

const ORDER_CACHE_PREFIX = 'nyrven_qris_order_';
const CUSTOM_QUICK_PRESETS = [500, 2500, 10000, 50000];

export function cacheOrderInSession(order: QrisOrderDto) {
  try {
    sessionStorage.setItem(`${ORDER_CACHE_PREFIX}${order.transactionId}`, JSON.stringify(order));
  } catch {
    // ignore storage errors
  }
}

export function BuyCreditsPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pushToast } = useToast();
  const {
    firebaseUser,
    userProfile,
    authLoading,
    purchases,
    accountDataLoading,
    createPendingPurchase,
  } = useAuth();

  usePageMotion(pageRef, [Boolean(userProfile), authLoading, accountDataLoading]);

  const queryPkg = searchParams.get('pkg');
  const queryCreditsRaw = searchParams.get('credits');

  const [pricingConfig, setPricingConfig] = useState<PricingConfigDocument>(DEFAULT_PRICING_CONFIG);

  const [selectionMode, setSelectionMode] = useState<'package' | 'custom'>(() => {
    if (queryPkg === 'custom') return 'custom';
    if (queryCreditsRaw && Number(queryCreditsRaw) > 0 && !getCreditPackageById(queryPkg)) {
      return 'custom';
    }
    return 'package';
  });

  const [selectedPkgId, setSelectedPkgId] = useState<string>(() => {
    const matched = getCreditPackageById(queryPkg);
    return matched ? matched.id : 'plus';
  });

  const [customCredits, setCustomCredits] = useState<number>(() => {
    if (queryCreditsRaw) {
      const parsed = Number(queryCreditsRaw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return clampCustomCredits(Math.ceil(parsed / 100) * 100);
      }
    }
    return 2500;
  });

  const [customInputText, setCustomInputText] = useState<string>(() => {
    if (queryCreditsRaw) {
      const parsed = Number(queryCreditsRaw);
      if (Number.isFinite(parsed) && parsed > 0) {
        return String(clampCustomCredits(Math.ceil(parsed / 100) * 100));
      }
    }
    return '2500';
  });

  const [summaryAnimKey, setSummaryAnimKey] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseRecord | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'paid' | 'pending' | 'expired'>('all');

  useEffect(() => {
    if (!confirmOpen && !selectedInvoice) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (!creatingOrder) setConfirmOpen(false);
        setSelectedInvoice(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, selectedInvoice, creatingOrder]);

  useEffect(() => {
    let mounted = true;
    fetchPublishedPricingConfig()
      .then((cfg) => {
        if (mounted) setPricingConfig(cfg);
      })
      .catch(() => null);
    return () => {
      mounted = false;
    };
  }, []);

  const livePackages = useMemo(() => {
    const enabled = pricingConfig.packages.filter((p) => p.enabled !== false);
    return enabled.length > 0 ? enabled : DEFAULT_PRICING_CONFIG.packages;
  }, [pricingConfig]);

  const liveCustom = pricingConfig.custom;
  const xpMultiplier = pricingConfig.xpPer1000Idr ?? 1;

  const isGuest = !authLoading && !firebaseUser;
  const isUnlimitedTier = Boolean(
    userProfile && (userProfile.tier >= 10 || userProfile.role === 'admin')
  );

  const selectedPackage = useMemo(
    () =>
      livePackages.find((p) => p.id === selectedPkgId) ??
      livePackages.find((p) => p.featured) ??
      livePackages[0] ??
      CREDIT_PACKAGES[2],
    [livePackages, selectedPkgId]
  );

  const customValidationError = useMemo(() => {
    if (selectionMode !== 'custom') return null;
    if (!liveCustom.enabled) return 'Custom top-up is temporarily paused by administrator.';
    const parsed = Number(customInputText.trim());
    if (!customInputText.trim() || !Number.isFinite(parsed) || !Number.isInteger(parsed)) {
      return 'Enter a whole number of permanent credits.';
    }
    if (parsed < liveCustom.minCredits || parsed > liveCustom.maxCredits) {
      return `Custom top-up must be between ${liveCustom.minCredits.toLocaleString()} and ${liveCustom.maxCredits.toLocaleString()} CR.`;
    }
    return null;
  }, [selectionMode, customInputText, liveCustom]);

  const orderPreview = useMemo(() => {
    if (selectionMode === 'package') {
      return {
        packageId: selectedPackage.id,
        packageName: selectedPackage.name,
        credits: selectedPackage.credits,
        bonusCredits: selectedPackage.bonusCredits,
        baseCredits: selectedPackage.credits - selectedPackage.bonusCredits,
        amountIdr: selectedPackage.priceIdr,
        xpEarned: Math.max(0, Math.floor((selectedPackage.priceIdr / 1000) * xpMultiplier)),
        unitLabel: selectedPackage.unitLabel,
      };
    }
    const safeCredits = Math.min(liveCustom.maxCredits, Math.max(liveCustom.minCredits, Math.round(customCredits)));
    const amountIdr = safeCredits * liveCustom.rateIdrPerCredit;
    return {
      packageId: 'custom' as const,
      packageName: `Custom (${safeCredits.toLocaleString()} CR)`,
      credits: safeCredits,
      bonusCredits: 0,
      baseCredits: safeCredits,
      amountIdr,
      xpEarned: Math.max(0, Math.floor((amountIdr / 1000) * xpMultiplier)),
      unitLabel: `Rp${liveCustom.rateIdrPerCredit.toFixed(2)} / credit`,
    };
  }, [selectionMode, selectedPackage, customCredits, liveCustom, xpMultiplier]);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((item) => {
      if (historyFilter === 'all') return true;
      if (historyFilter === 'expired') {
        return item.status === 'expired' || item.status === 'failed';
      }
      return item.status === historyFilter;
    });
  }, [purchases, historyFilter]);

  const handleSelectPackage = (pkg: Pick<CreditPackage, 'name'> & { id: string }) => {
    setSelectionMode('package');
    setSelectedPkgId(pkg.id);
    setSummaryAnimKey((k) => k + 1);
  };

  const handleSelectCustomMode = () => {
    setSelectionMode('custom');
    setSummaryAnimKey((k) => k + 1);
  };

  const handleCustomInputChange = (raw: string) => {
    setSelectionMode('custom');
    setCustomInputText(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      setCustomCredits(clampCustomCredits(parsed));
      setSummaryAnimKey((k) => k + 1);
    }
  };

  const handleCustomPreset = (amount: number) => {
    const safe = clampCustomCredits(amount);
    setSelectionMode('custom');
    setCustomCredits(safe);
    setCustomInputText(String(safe));
    setSummaryAnimKey((k) => k + 1);
  };

  const handleOpenConfirm = () => {
    if (isGuest) {
      navigate('/login?redirect=/wallet/buy');
      return;
    }
    if (selectionMode === 'custom' && customValidationError) {
      pushToast({
        title: 'Invalid custom credit amount',
        description: customValidationError,
        variant: 'error',
      });
      return;
    }
    setCreateError(null);
    setConfirmOpen(true);
  };

  const handleGenerateQris = async () => {
    if (creatingOrder || isGuest) return;
    setCreatingOrder(true);
    setCreateError(null);

    try {
      const order = await createQrisOrder({
        packageId: orderPreview.packageId,
        ...(orderPreview.packageId === 'custom' ? { credits: orderPreview.credits } : {}),
      });

      await createPendingPurchase(order);
      cacheOrderInSession(order);

      setConfirmOpen(false);
      navigate(`/wallet/checkout?tx=${encodeURIComponent(order.transactionId)}`, {
        state: { order },
      });
    } catch (err) {
      const message =
        err instanceof PaymentApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to create QRIS checkout session.';
      setCreateError(message);
    } finally {
      setCreatingOrder(false);
    }
  };

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div
        ref={pageRef}
        className="mx-auto flex w-full max-w-[1240px] flex-col gap-3xl px-lg py-3xl lg:px-2xl lg:py-4xl"
      >
        {/* Header & Live Dual Balance Strip */}
        <section className="hero-enter-1 flex flex-col gap-xl border-b border-light-border pb-2xl dark:border-dark-border lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-sm">
            <div className="flex items-center gap-md">
              <Link
                to="/wallet"
                className="inline-flex items-center gap-xs font-label text-label-md text-light-text-secondary transition-colors hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to My Wallet</span>
              </Link>
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                ·
              </span>
              <span className="font-mono text-mono-sm uppercase tracking-widest text-[#0B7F8C] dark:text-accent-cyan">
                Wallet · QRIS Top-Up
              </span>
            </div>
            <h1 className="font-headline text-display-md tracking-tight text-light-on-background dark:text-dark-primary sm:text-display-lg">
              Buy Credits
            </h1>
            <p className="max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              Purchase permanent credits via QRIS. Permanent credits never expire and run cleanly
              as backup whenever your daily allowance reaches zero.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-md">
            <div className="flex flex-col gap-xs rounded-md border border-light-border bg-light-surface px-lg py-md dark:border-dark-border dark:bg-dark-surface">
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                Daily Allowance
              </span>
              <div className="flex items-baseline gap-xs">
                <span className="font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {isUnlimitedTier
                    ? 'Unlimited'
                    : userProfile
                      ? userProfile.dailyCredits.toLocaleString()
                      : '500'}
                </span>
                {!isUnlimitedTier && (
                  <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                    / {userProfile ? userProfile.dailyCap.toLocaleString() : '500'} CR
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                {userProfile ? 'Refills 07:00 WIB' : 'One-time guest balance'}
              </span>
            </div>

            <div className="flex flex-col gap-xs rounded-md border border-[#FF9F43]/35 bg-[#FF9F43]/5 px-lg py-md dark:border-[#FF9F43]/30 dark:bg-[#FF9F43]/10">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#B26415] dark:text-[#FF9F43]">
                Purchased Reserve
              </span>
              <div className="flex items-baseline gap-xs">
                <span className="font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {userProfile ? userProfile.purchasedCredits.toLocaleString() : '0'}
                </span>
                <span className="font-mono text-mono-sm text-[#B26415] dark:text-[#FF9F43]">
                  CR
                </span>
              </div>
              <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                Never expires
              </span>
            </div>
          </div>
        </section>

        {/* Guest Auth Notice Banner */}
        {isGuest && (
          <section className="hero-enter-2 flex flex-col justify-between gap-md rounded-lg border border-accent-cyan/40 bg-accent-cyan/10 p-xl sm:flex-row sm:items-center">
            <div className="flex items-start gap-md">
              <span
                className="material-symbols-outlined mt-0.5 text-headline-sm text-[#0B7F8C] dark:text-accent-cyan"
                aria-hidden="true"
              >
                lock_person
              </span>
              <div className="flex flex-col gap-xs">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Sign in to purchase permanent credits
                </h2>
                <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  Guest sessions receive 500 starter credits once. Create a free NYRVEN account
                  to unlock permanent QRIS top-ups and 1,000+ daily refills.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-sm">
              <Link
                to="/login?redirect=/wallet/buy"
                className="nyrven-primary-btn inline-flex h-10 items-center justify-center rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="nyrven-btn inline-flex h-10 items-center justify-center rounded border border-light-border-strong bg-light-surface px-lg font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface dark:text-dark-on-surface"
              >
                Create Account
              </Link>
            </div>
          </section>
        )}

        {/* Main 2-Column Purchase Workbench */}
        <section className="hero-enter-2 grid grid-cols-1 items-start gap-2xl lg:grid-cols-12">
          {/* Left Column: Preset Bundles + Custom Amount Calculator */}
          <div className="flex flex-col gap-2xl lg:col-span-7">
            {/* Fixed Packages */}
            <div className="flex flex-col gap-lg">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-mono-sm uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                    01 · Fixed Bundles
                  </span>
                  <h2 className="font-headline text-headline-sm text-light-on-background dark:text-dark-primary">
                    Select a Permanent Credit Pack
                  </h2>
                </div>
                <span className="rounded-sm border border-light-border bg-light-surface px-sm py-xs font-mono text-mono-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">
                  QRIS Instant · +XP Included
                </span>
              </div>

              <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                {livePackages.map((pkg) => {
                  const isSelected = selectionMode === 'package' && selectedPkgId === pkg.id;
                  const xpGain = Math.max(0, Math.floor((pkg.priceIdr / 1000) * xpMultiplier));
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => handleSelectPackage(pkg)}
                      aria-pressed={isSelected}
                      className={`pkg-card relative flex flex-col justify-between gap-md rounded-lg border p-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan ${
                        isSelected
                          ? 'is-selected bg-light-surface-raised dark:bg-dark-surface-raised'
                          : 'border-light-border bg-light-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-sm">
                        <div className="flex flex-col gap-xs">
                          <div className="flex flex-wrap items-center gap-xs">
                            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                              {pkg.name}
                            </span>
                            {pkg.badge && (
                              <span
                                className={`rounded-sm px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                                  pkg.featured
                                    ? 'border border-accent-cyan/40 bg-accent-cyan/15 text-[#0B7F8C] dark:text-accent-cyan'
                                    : 'border border-[#45D483]/40 bg-[#45D483]/15 text-[#198754] dark:text-[#45D483]'
                                }`}
                              >
                                {pkg.badge}
                              </span>
                            )}
                          </div>
                          <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                            {pkg.tagline}
                          </span>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                            isSelected
                              ? 'border-accent-cyan bg-accent-cyan text-[#08090B]'
                              : 'border-light-border-strong bg-transparent dark:border-dark-border-strong'
                          }`}
                        >
                          {isSelected && (
                            <span className="material-symbols-outlined text-[14px] font-bold">
                              check
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-end justify-between border-t border-light-border pt-md dark:border-dark-border">
                        <div className="flex flex-col">
                          <span className="font-headline text-headline-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">
                            {pkg.credits.toLocaleString()}{' '}
                            <span className="font-mono text-body-sm text-accent-cyan">CR</span>
                          </span>
                          <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                            {pkg.unitLabel} · +{xpGain} XP
                          </span>
                        </div>
                        <span className="font-headline text-title-lg tabular-nums text-light-on-background dark:text-dark-primary">
                          {formatIdr(pkg.priceIdr)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Credit Amount Calculator */}
            <div
              className={`pkg-card flex flex-col gap-lg rounded-lg border p-xl ${
                selectionMode === 'custom'
                  ? 'is-selected bg-light-surface-raised dark:bg-dark-surface-raised'
                  : 'border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-md">
                <div className="flex flex-col gap-xs">
                  <div className="flex items-center gap-sm">
                    <span className="font-mono text-mono-sm uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                      02 · Custom Top-Up
                    </span>
                    <span className="rounded-sm border border-light-border bg-light-background-elevated px-sm py-0.5 font-mono text-[11px] text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary">
                      {formatIdr(liveCustom.rateIdrPerCredit)} / Credit
                    </span>
                  </div>
                  <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Custom Permanent Amount
                  </h3>
                  <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    Choose an exact amount between {liveCustom.minCredits.toLocaleString()} and{' '}
                    {liveCustom.maxCredits.toLocaleString()} CR.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!liveCustom.enabled}
                  onClick={handleSelectCustomMode}
                  aria-pressed={selectionMode === 'custom'}
                  className={`nyrven-btn inline-flex h-9 items-center gap-xs rounded border px-md font-label text-label-md disabled:opacity-40 ${
                    selectionMode === 'custom'
                      ? 'border-accent-cyan bg-accent-cyan/15 text-[#0B7F8C] dark:text-accent-cyan'
                      : 'border-light-border-strong bg-light-surface-raised text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    tune
                  </span>
                  <span>{selectionMode === 'custom' ? 'Custom Active' : 'Use Custom Amount'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-md sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-6">
                  <label
                    htmlFor="custom-credits-input"
                    className="mb-xs block font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted"
                  >
                    Credits Quantity
                  </label>
                  <div className="relative">
                    <input
                      id="custom-credits-input"
                      type="number"
                      disabled={!liveCustom.enabled}
                      min={liveCustom.minCredits}
                      max={liveCustom.maxCredits}
                      step={liveCustom.step || CUSTOM_CREDIT_STEP}
                      value={customInputText}
                      onFocus={handleSelectCustomMode}
                      onChange={(e) => handleCustomInputChange(e.target.value)}
                      className="nyrven-field-control h-11 w-full rounded border border-light-border bg-light-background px-md pr-12 font-mono text-title-md tabular-nums text-light-on-surface focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background dark:text-dark-on-surface"
                    />
                    <span className="pointer-events-none absolute right-md top-1/2 -translate-y-1/2 font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                      CR
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-xs sm:col-span-6">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Estimated Price &amp; XP
                  </span>
                  <div className="flex h-11 items-center justify-between rounded border border-light-border bg-light-background-elevated px-md dark:border-dark-border dark:bg-dark-background-elevated">
                    <span
                      key={`custom-price-${customCredits}`}
                      className="nyrven-num-pop font-headline text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface"
                    >
                      {formatIdr(customCredits * liveCustom.rateIdrPerCredit)}
                    </span>
                    <span className="font-mono text-mono-sm text-[#45D483]">
                      +{computePurchaseXp(customCredits * liveCustom.rateIdrPerCredit)} XP
                    </span>
                  </div>
                </div>
              </div>

              {customValidationError && (
                <p className="nyrven-error-msg font-body text-body-sm text-error">
                  {customValidationError}
                </p>
              )}

              <div className="flex flex-col gap-sm">
                <input
                  type="range"
                  disabled={!liveCustom.enabled}
                  aria-label="Custom credit amount slider"
                  min={liveCustom.minCredits || CUSTOM_CREDIT_MIN}
                  max={liveCustom.maxCredits || CUSTOM_CREDIT_MAX}
                  step={liveCustom.step || CUSTOM_CREDIT_STEP}
                  value={clampCustomCredits(customCredits)}
                  onChange={(e) => handleCustomPreset(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-[#36D7E8]"
                />
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <div className="flex flex-wrap items-center gap-xs">
                    {CUSTOM_QUICK_PRESETS.filter(
                      (p) => p >= liveCustom.minCredits && p <= liveCustom.maxCredits
                    ).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={!liveCustom.enabled}
                        onClick={() => handleCustomPreset(preset)}
                        className={`rounded border px-sm py-xs font-mono text-mono-sm transition-colors ${
                          selectionMode === 'custom' && customCredits === preset
                            ? 'border-accent-cyan bg-accent-cyan/15 text-[#0B7F8C] dark:text-accent-cyan'
                            : 'border-light-border bg-light-background-elevated text-light-text-secondary hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary'
                        }`}
                      >
                        {preset.toLocaleString()} CR
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    Max {liveCustom.maxCredits.toLocaleString()} CR / order
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Order Summary */}
          <aside className="flex flex-col gap-lg rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface lg:sticky lg:top-[96px] lg:col-span-5">
            <div className="flex items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-mono-sm uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                  Order Summary
                </span>
                <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {orderPreview.packageName}
                </h2>
              </div>
              <span className="rounded-sm border border-[#FF9F43]/40 bg-[#FF9F43]/10 px-sm py-xs font-mono text-[11px] uppercase tracking-wider text-[#B26415] dark:text-[#FF9F43]">
                Permanent
              </span>
            </div>

            <div className="flex flex-col gap-md font-body text-body-sm">
              <div className="flex items-center justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Base Permanent Credits
                </span>
                <span className="font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {orderPreview.baseCredits.toLocaleString()} CR
                </span>
              </div>

              {orderPreview.bonusCredits > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-light-text-secondary dark:text-dark-text-secondary">
                    Bundle Bonus
                  </span>
                  <span className="font-mono tabular-nums text-[#45D483]">
                    +{orderPreview.bonusCredits.toLocaleString()} CR
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Rank XP Reward
                </span>
                <span className="font-mono tabular-nums text-[#0B7F8C] dark:text-accent-cyan">
                  +{orderPreview.xpEarned.toLocaleString()} XP
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Payment Method
                </span>
                <span className="inline-flex items-center gap-xs font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  <span className="material-symbols-outlined text-body-md text-accent-cyan" aria-hidden="true">
                    qr_code_2
                  </span>
                  <span>QRIS</span>
                </span>
              </div>

              <div className="border-t border-light-border pt-md dark:border-dark-border">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                    Credits You Receive
                  </span>
                  <span
                    key={`sum-cr-${summaryAnimKey}`}
                    className="nyrven-num-pop font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface"
                  >
                    {orderPreview.credits.toLocaleString()} CR
                  </span>
                </div>
                <div className="mt-sm flex items-baseline justify-between">
                  <span className="font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary">
                    Estimated Subtotal
                  </span>
                  <span
                    key={`sum-idr-${summaryAnimKey}`}
                    className="nyrven-num-pop font-headline text-headline-sm tabular-nums text-light-on-background dark:text-dark-primary"
                  >
                    {formatIdr(orderPreview.amountIdr)}
                  </span>
                </div>
                <p className="mt-xs font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  Exact QRIS gateway total is finalized on the next step. Rate: {orderPreview.unitLabel}.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-sm">
              <button
                type="button"
                onClick={handleOpenConfirm}
                disabled={selectionMode === 'custom' && Boolean(customValidationError)}
                className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-sm rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary transition-colors disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {isGuest ? 'login' : 'qr_code_scanner'}
                </span>
                <span>{isGuest ? 'Sign In to Purchase' : 'Proceed to QRIS Checkout'}</span>
              </button>

              <Link
                to="/#support"
                className="inline-flex items-center justify-center gap-xs py-xs font-body text-body-sm text-light-text-muted transition-colors hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
              >
                <span>Need developer support instead?</span>
                <span className="text-accent-cyan">Go to Support</span>
              </Link>
            </div>

            <div className="rounded border border-light-border bg-light-background-elevated p-md font-mono text-[11px] leading-relaxed text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary">
              Daily credits are always consumed first before touching purchased credits. Purchased
              credits never expire.
            </div>
          </aside>
        </section>

        {/* Purchase History */}
        <section className="reveal-section flex flex-col gap-lg border-t border-light-border pt-2xl dark:border-dark-border">
          <div className="flex flex-col justify-between gap-md sm:flex-row sm:items-end">
            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                03 · Billing Ledger
              </span>
              <h2 className="font-headline text-headline-sm text-light-on-background dark:text-dark-primary">
                Purchase History
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-xs">
              {(['all', 'paid', 'pending', 'expired'] as const).map((statusKey) => (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setHistoryFilter(statusKey)}
                  className={`rounded border px-md py-xs font-mono text-mono-sm uppercase transition-colors ${
                    historyFilter === statusKey
                      ? 'border-accent-cyan bg-accent-cyan/15 text-[#0B7F8C] dark:text-accent-cyan'
                      : 'border-light-border bg-light-surface text-light-text-secondary hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary'
                  }`}
                >
                  {statusKey}
                </button>
              ))}
            </div>
          </div>

          {!firebaseUser ? (
            <div className="rounded-lg border border-light-border bg-light-surface p-2xl text-center font-body text-body-md text-light-text-secondary dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary">
              Sign in to view your QRIS invoices and permanent credit receipts.
            </div>
          ) : accountDataLoading && purchases.length === 0 ? (
            <div className="rounded-lg border border-light-border bg-light-surface p-2xl text-center font-mono text-mono-sm text-light-text-muted dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted">
              Loading purchase records...
            </div>
          ) : filteredPurchases.length === 0 ? (
            <div className="rounded-lg border border-light-border bg-light-surface p-2xl text-center dark:border-dark-border dark:bg-dark-surface">
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                No {historyFilter === 'all' ? '' : `${historyFilter} `}credit purchases found yet.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-border bg-light-background-elevated font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted">
                      <th className="px-lg py-md font-medium">Invoice / Pack</th>
                      <th className="px-lg py-md font-medium">Credits</th>
                      <th className="px-lg py-md font-medium">Amount</th>
                      <th className="px-lg py-md font-medium">Status</th>
                      <th className="px-lg py-md font-medium">Date (WIB)</th>
                      <th className="px-lg py-md text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-border font-body text-body-sm dark:divide-dark-border">
                    {filteredPurchases.map((item) => {
                      const canResume =
                        item.status === 'pending' &&
                        Boolean(item.transactionId) &&
                        (!item.expiresAtMs || item.expiresAtMs > Date.now());
                      return (
                        <tr
                          key={item.id}
                          className="transition-colors hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised"
                        >
                          <td className="px-lg py-md">
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                                {item.packageName}
                              </span>
                              <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                                {item.invoiceId || item.referenceCode || item.id}
                              </span>
                            </div>
                          </td>
                          <td className="px-lg py-md font-mono tabular-nums text-[#0B7F8C] dark:text-accent-cyan">
                            +{item.creditsAdded.toLocaleString()} CR
                          </td>
                          <td className="px-lg py-md font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
                            {formatIdr(item.totalAmountIdr ?? item.amountIdr)}
                          </td>
                          <td className="px-lg py-md">
                            <span
                              className={`inline-flex rounded-sm border px-sm py-0.5 font-mono text-[11px] uppercase ${
                                item.status === 'paid'
                                  ? 'border-[#45D483]/40 bg-[#45D483]/15 text-[#198754] dark:text-[#45D483]'
                                  : item.status === 'pending'
                                    ? 'border-[#F6D64A]/40 bg-[#F6D64A]/15 text-[#9A7A00] dark:text-[#F6D64A]'
                                    : 'border-error/40 bg-error/10 text-error'
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="px-lg py-md font-mono text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                            {formatWibDateTime(item.paidAtMs || item.createdAtMs)}
                          </td>
                          <td className="px-lg py-md text-right">
                            <div className="inline-flex items-center gap-xs">
                              {canResume && item.transactionId && (
                                <Link
                                  to={`/wallet/checkout?tx=${encodeURIComponent(item.transactionId)}`}
                                  className="rounded border border-accent-cyan/45 bg-accent-cyan/10 px-sm py-1 font-mono text-[11px] text-[#0B7F8C] hover:bg-accent-cyan/20 dark:text-accent-cyan"
                                >
                                  Resume QRIS
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedInvoice(item)}
                                className="rounded border border-light-border bg-light-background-elevated px-sm py-1 font-mono text-[11px] text-light-on-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
                              >
                                Invoice
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Confirm Purchase Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-lg backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-qris-title"
          onClick={() => !creatingOrder && setConfirmOpen(false)}
        >
          <div
            className="nyrven-modal-panel flex w-full max-w-md flex-col gap-lg rounded-lg border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-light-border pb-md dark:border-dark-border">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan">
                  Confirm Checkout
                </span>
                <h2
                  id="confirm-qris-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  Generate QRIS Invoice
                </h2>
              </div>
              <button
                type="button"
                disabled={creatingOrder}
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation dialog"
                className="rounded p-xs text-light-text-muted hover:text-light-on-surface disabled:opacity-40 dark:text-dark-text-muted dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-sm rounded border border-light-border bg-light-background-elevated p-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background-elevated">
              <div className="flex justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Selected Item
                </span>
                <span className="font-label text-light-on-surface dark:text-dark-on-surface">
                  {orderPreview.packageName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Permanent Credits
                </span>
                <span className="font-mono tabular-nums text-accent-cyan">
                  +{orderPreview.credits.toLocaleString()} CR
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  Rank Progression
                </span>
                <span className="font-mono tabular-nums text-[#45D483]">
                  +{orderPreview.xpEarned.toLocaleString()} XP
                </span>
              </div>
              <div className="flex justify-between border-t border-light-border pt-sm dark:border-dark-border">
                <span className="font-label text-light-on-surface dark:text-dark-on-surface">
                  Base Invoice Amount
                </span>
                <span className="font-headline text-title-md tabular-nums text-light-on-background dark:text-dark-primary">
                  {formatIdr(orderPreview.amountIdr)}
                </span>
              </div>
            </div>

            {createError && (
              <div className="nyrven-error-msg rounded border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
                {createError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                disabled={creatingOrder}
                onClick={() => setConfirmOpen(false)}
                className="nyrven-btn h-10 rounded border border-light-border-strong bg-light-surface-raised px-md font-label text-label-md text-light-on-surface disabled:opacity-40 dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingOrder}
                onClick={handleGenerateQris}
                className="nyrven-primary-btn inline-flex h-10 items-center justify-center gap-xs rounded bg-light-primary px-md font-label text-label-md text-light-on-primary disabled:opacity-60 dark:bg-dark-primary dark:text-dark-on-primary"
              >
                {creatingOrder ? (
                  <>
                    <span
                      className="nyrven-spinner inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>Creating...</span>
                  </>
                ) : (
                  <span>Generate QRIS</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Detail Modal */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-lg backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-detail-title"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            className="nyrven-modal-panel flex w-full max-w-md flex-col gap-lg rounded-lg border border-light-border-strong bg-light-surface p-xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-light-border pb-md dark:border-dark-border">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-[11px] uppercase tracking-widest text-light-text-muted dark:text-dark-text-muted">
                  Invoice Receipt
                </span>
                <h2
                  id="invoice-detail-title"
                  className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface"
                >
                  {selectedInvoice.invoiceId || selectedInvoice.referenceCode || selectedInvoice.id}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                aria-label="Close invoice dialog"
                className="rounded p-xs text-light-text-muted hover:text-light-on-surface dark:text-dark-text-muted dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-sm font-mono text-mono-sm">
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Order ID</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  {selectedInvoice.id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Package</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  {selectedInvoice.packageName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">
                  Credits Added
                </span>
                <span className="text-accent-cyan">
                  +{selectedInvoice.creditsAdded.toLocaleString()} CR
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Total IDR</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  {formatIdr(selectedInvoice.totalAmountIdr ?? selectedInvoice.amountIdr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Method</span>
                <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
                  {selectedInvoice.paymentMethod}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Status</span>
                <span className="uppercase text-light-on-surface dark:text-dark-on-surface">
                  {selectedInvoice.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-light-text-muted dark:text-dark-text-muted">Created</span>
                <span className="text-light-on-surface dark:text-dark-on-surface">
                  {formatWibDateTime(selectedInvoice.createdAtMs)}
                </span>
              </div>
              {selectedInvoice.paidAtMs && (
                <div className="flex justify-between">
                  <span className="text-light-text-muted dark:text-dark-text-muted">Settled</span>
                  <span className="text-[#45D483]">
                    {formatWibDateTime(selectedInvoice.paidAtMs)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedInvoice(null)}
              className="nyrven-btn h-10 w-full rounded border border-light-border-strong bg-light-surface-raised font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}
    </PublicShell>
  );
}

export default BuyCreditsPage;
