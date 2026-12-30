import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/app/AuthProvider';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { PublicShell } from '@/layouts/PublicShell';
import { ScrollProgressBar } from '@/components/shared';
import { formatIdr } from '@/data/creditPackages';
import { formatWibDateTime, getTierByLevel } from '@/data/tiers';
import {
  PaymentApiError,
  cancelQrisOrder,
  checkQrisStatus,
  type QrisOrderDto,
} from '@/services/payments';
import { cacheOrderInSession } from '@/pages/BuyCreditsPage';

const ORDER_CACHE_PREFIX = 'nyrven_qris_order_';
const QR_SIZE = 25;

function readCachedOrder(txId: string | null): QrisOrderDto | null {
  if (!txId) return null;
  try {
    const raw = sessionStorage.getItem(`${ORDER_CACHE_PREFIX}${txId}`);
    if (!raw) return null;
    return JSON.parse(raw) as QrisOrderDto;
  } catch {
    return null;
  }
}

function buildDeterministicQrMatrix(seed: string): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: QR_SIZE }, () =>
    Array.from({ length: QR_SIZE }, () => false)
  );
  const reserved: boolean[][] = Array.from({ length: QR_SIZE }, () =>
    Array.from({ length: QR_SIZE }, () => false)
  );

  const placeFinder = (startRow: number, startCol: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = startRow + r;
        const cc = startCol + c;
        if (rr < 0 || rr >= QR_SIZE || cc < 0 || cc >= QR_SIZE) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          matrix[rr][cc] = false;
        } else if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          matrix[rr][cc] = true;
        } else {
          matrix[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, QR_SIZE - 7);
  placeFinder(QR_SIZE - 7, 0);

  // Alignment pattern near bottom-right (16..20)
  for (let r = 16; r <= 20; r += 1) {
    for (let c = 16; c <= 20; c += 1) {
      reserved[r][c] = true;
      matrix[r][c] = r === 16 || r === 20 || c === 16 || c === 20 || (r === 18 && c === 18);
    }
  }

  // Timing strips
  for (let i = 8; i < QR_SIZE - 8; i += 1) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    matrix[6][i] = i % 2 === 0;
    matrix[i][6] = i % 2 === 0;
  }

  // Seeded pseudo-random deterministic fill
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }

  for (let r = 0; r < QR_SIZE; r += 1) {
    for (let c = 0; c < QR_SIZE; c += 1) {
      if (reserved[r][c]) continue;
      h ^= (r * 31 + c * 17 + 7) & 0xff;
      h = Math.imul(h, 16777619) >>> 0;
      matrix[r][c] = (h & 3) !== 0 && ((h >>> 4) & 1) === 1;
    }
  }

  return matrix;
}

function formatTimerMmSs(msRemaining: number): string {
  const secs = Math.max(0, Math.floor(msRemaining / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QrisCheckoutPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const qrImgRef = useRef<HTMLImageElement | null>(null);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { pushToast } = useToast();
  const {
    firebaseUser,
    userProfile,
    authLoading,
    purchases,
    updatePendingPurchaseStatus,
    settleVerifiedPurchase,
  } = useAuth();

  const txParam = searchParams.get('tx');
  const routeOrder = (location.state as { order?: QrisOrderDto } | null)?.order || null;

  const [order, setOrder] = useState<QrisOrderDto | null>(() => {
    if (routeOrder && (!txParam || routeOrder.transactionId === txParam)) {
      cacheOrderInSession(routeOrder);
      return routeOrder;
    }
    return readCachedOrder(txParam);
  });

  const [initializing, setInitializing] = useState<boolean>(() => Boolean(txParam && !order));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [qrSourceIndex, setQrSourceIndex] = useState<number>(0);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    order ? Math.max(0, Date.parse(order.expiresAt) - Date.now()) : 0
  );

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [checkCooldownSeconds, setCheckCooldownSeconds] = useState(0);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [settlementInfo, setSettlementInfo] = useState<{
    creditsAdded: number;
    xpEarned: number;
    newPurchasedCredits: number;
    newTier: number;
    settledAtMs: number;
  } | null>(null);

  usePageMotion(pageRef, [Boolean(order), Boolean(settlementInfo), authLoading, initializing]);

  // Fallback reconstruct from Firestore purchases if user refreshes without session cache
  useEffect(() => {
    if (order || !txParam || purchases.length === 0) return;
    const matched = purchases.find(
      (p) => p.transactionId === txParam || p.id === txParam || p.invoiceId === txParam
    );
    if (!matched) return;
    const fallbackOrder: QrisOrderDto = {
      orderId: matched.id,
      transactionId: matched.transactionId || txParam,
      invoiceId: matched.invoiceId || matched.referenceCode || matched.id,
      packageId: 'custom',
      packageName: matched.packageName,
      credits: matched.creditsAdded,
      bonusCredits: 0,
      baseAmountIdr: matched.amountIdr,
      feeAmountIdr: matched.feeAmountIdr ?? 0,
      totalAmountIdr: matched.totalAmountIdr ?? matched.amountIdr,
      xpEarned: matched.xpEarned ?? Math.floor(matched.amountIdr / 1000),
      qrUrl: null,
      qrisImage: null,
      qrisString: matched.transactionId || txParam,
      paymentUrl: null,
      status: matched.status,
      providerMode: 'preview',
      createdAt: new Date(matched.createdAtMs).toISOString(),
      expiresAt: new Date(matched.expiresAtMs ?? matched.createdAtMs + 15 * 60 * 1000).toISOString(),
      paidAt: matched.paidAtMs ? new Date(matched.paidAtMs).toISOString() : null,
    };
    setOrder(fallbackOrder);
    cacheOrderInSession(fallbackOrder);
  }, [order, purchases, txParam]);

  // Passive server sync on mount / reload when signed in
  useEffect(() => {
    if (authLoading || !firebaseUser || !txParam) {
      if (!authLoading) setInitializing(false);
      return;
    }

    let active = true;
    setLoadError(null);
    checkQrisStatus(txParam, { passive: true })
      .then(async ({ order: serverOrder, retryAfterSeconds }) => {
        if (!active) return;
        setOrder(serverOrder);
        cacheOrderInSession(serverOrder);
        if (retryAfterSeconds > 0) {
          setCheckCooldownSeconds(retryAfterSeconds);
        }
        if (serverOrder.status === 'paid' && !settlementInfo) {
          const settled = await settleVerifiedPurchase(serverOrder);
          if (!active) return;
          setSettlementInfo({
            creditsAdded: settled.creditsAdded,
            xpEarned: settled.xpEarned,
            newPurchasedCredits: settled.newPurchasedCredits,
            newTier: settled.newTier,
            settledAtMs: serverOrder.paidAt ? Date.parse(serverOrder.paidAt) : Date.now(),
          });
        } else if (serverOrder.status === 'expired' || serverOrder.status === 'failed') {
          await updatePendingPurchaseStatus(serverOrder.orderId, serverOrder.status);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (!order) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to locate this QRIS checkout order.'
          );
        }
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
    // Run only once tx/auth state stabilizes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, firebaseUser?.uid, txParam]);

  // Live 15-minute expiry countdown timer
  useEffect(() => {
    if (!order || order.status !== 'pending') {
      setRemainingMs(0);
      return undefined;
    }

    const expiryMs = Date.parse(order.expiresAt);
    const tick = () => {
      const diff = Math.max(0, expiryMs - Date.now());
      setRemainingMs(diff);
      if (diff <= 0) {
        setOrder((prev) => (prev && prev.status === 'pending' ? { ...prev, status: 'expired' } : prev));
        void updatePendingPurchaseStatus(order.orderId, 'expired');
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [order, updatePendingPurchaseStatus]);

  // 20-second check cooldown timer
  useEffect(() => {
    if (checkCooldownSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCheckCooldownSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [checkCooldownSeconds]);

  const qrMatrix = useMemo(
    () => buildDeterministicQrMatrix(order?.qrisString || order?.transactionId || 'NYRVEN-QRIS'),
    [order?.qrisString, order?.transactionId]
  );

  const qrCandidates = useMemo(() => {
    const list: string[] = [];
    if (order?.qrUrl) list.push(order.qrUrl);
    if (order?.qrisImage && order.qrisImage !== order.qrUrl) list.push(order.qrisImage);
    return list;
  }, [order?.qrUrl, order?.qrisImage]);

  const activeQrImageSrc = qrCandidates[qrSourceIndex] || null;

  const handleVerifyPayment = useCallback(async () => {
    if (!order || verifying || checkCooldownSeconds > 0 || order.status !== 'pending') return;
    setVerifying(true);
    setVerifyError(null);

    try {
      const { order: updatedOrder, retryAfterSeconds } = await checkQrisStatus(order.transactionId);
      setOrder(updatedOrder);
      cacheOrderInSession(updatedOrder);

      if (updatedOrder.status === 'paid') {
        const settled = await settleVerifiedPurchase(updatedOrder);
        setSettlementInfo({
          creditsAdded: settled.creditsAdded,
          xpEarned: settled.xpEarned,
          newPurchasedCredits: settled.newPurchasedCredits,
          newTier: settled.newTier,
          settledAtMs: updatedOrder.paidAt ? Date.parse(updatedOrder.paidAt) : Date.now(),
        });
        pushToast({
          title: 'Payment confirmed',
          description: `+${settled.creditsAdded.toLocaleString()} permanent credits added to your wallet.`,
          variant: 'success',
        });
      } else if (updatedOrder.status === 'expired' || updatedOrder.status === 'failed') {
        await updatePendingPurchaseStatus(updatedOrder.orderId, updatedOrder.status);
      } else {
        setCheckCooldownSeconds(retryAfterSeconds > 0 ? retryAfterSeconds : 20);
        pushToast({
          title: 'Payment still pending',
          description: 'We have not received settlement confirmation yet. Try again after paying.',
          variant: 'info',
        });
      }
    } catch (err) {
      if (err instanceof PaymentApiError) {
        if (err.status === 429) {
          const waitSecs = err.retryAfterSeconds || 20;
          setCheckCooldownSeconds(waitSecs);
          setVerifyError(`Rate limit active. Please wait ${waitSecs}s before checking again.`);
        } else {
          setVerifyError(err.message);
        }
      } else {
        setVerifyError(err instanceof Error ? err.message : 'Unable to verify payment status.');
      }
    } finally {
      setVerifying(false);
    }
  }, [
    order,
    verifying,
    checkCooldownSeconds,
    settleVerifiedPurchase,
    pushToast,
    updatePendingPurchaseStatus,
  ]);

  const handleConfirmCancel = async () => {
    if (!order || cancelling) return;
    setCancelling(true);
    try {
      const cancelled = await cancelQrisOrder(order.transactionId);
      setOrder(cancelled);
      cacheOrderInSession(cancelled);
      await updatePendingPurchaseStatus(order.orderId, 'failed');
      setCancelConfirmOpen(false);
      pushToast({
        title: 'Order cancelled',
        description: `Invoice ${order.invoiceId} was cancelled.`,
        variant: 'info',
      });
    } catch (err) {
      pushToast({
        title: 'Could not cancel order',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadPng = () => {
    if (!order) return;
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 780;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dark studio receipt background
    ctx.fillStyle = '#0D0F12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#252A32';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    // Header
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('NYRVEN STUDIO · QRIS', 48, 72);
    ctx.fillStyle = '#36D7E8';
    ctx.font = '16px monospace';
    ctx.fillText(order.invoiceId, 48, 102);

    // White QR card
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(110, 132, 420, 420);

    let drewRemote = false;
    if (activeQrImageSrc && qrImgRef.current && qrImgRef.current.complete) {
      try {
        ctx.drawImage(qrImgRef.current, 130, 152, 380, 380);
        drewRemote = true;
      } catch {
        drewRemote = false;
      }
    }

    if (!drewRemote) {
      const cell = Math.floor(360 / QR_SIZE);
      const offset = 140;
      ctx.fillStyle = '#08090B';
      for (let r = 0; r < QR_SIZE; r += 1) {
        for (let c = 0; c < QR_SIZE; c += 1) {
          if (qrMatrix[r][c]) {
            ctx.fillRect(offset + c * cell, offset + 12 + r * cell, cell, cell);
          }
        }
      }
    }

    // Footer metadata
    ctx.fillStyle = '#A5AAB4';
    ctx.font = '16px monospace';
    ctx.fillText(`Package: ${order.packageName} (+${order.credits.toLocaleString()} CR)`, 48, 606);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`Total: ${formatIdr(order.totalAmountIdr)}`, 48, 650);
    ctx.fillStyle = '#737A86';
    ctx.font = '14px monospace';
    ctx.fillText(`TX: ${order.transactionId}`, 48, 690);
    ctx.fillText('Pay with any Indonesian QRIS e-wallet or mobile banking app', 48, 720);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `NYRVEN-QRIS-${order.invoiceId}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isLowTime = order?.status === 'pending' && remainingMs > 0 && remainingMs <= 120_000;
  const currentStatus = settlementInfo ? 'paid' : order?.status || 'pending';
  const tierDef = getTierByLevel(settlementInfo?.newTier ?? userProfile?.tier ?? 1);

  return (
    <PublicShell>
      <ScrollProgressBar />
      <div
        ref={pageRef}
        className="mx-auto flex w-full max-w-[1240px] flex-col gap-2xl px-lg py-3xl lg:px-2xl lg:py-4xl"
      >
        {/* Top Breadcrumb + Title + Status Pill */}
        <section className="hero-enter-1 flex flex-col justify-between gap-lg border-b border-light-border pb-xl dark:border-dark-border sm:flex-row sm:items-end">
          <div className="flex flex-col gap-sm">
            <div className="flex items-center gap-md">
              <Link
                to="/wallet/buy"
                className="inline-flex items-center gap-xs font-label text-label-md text-light-text-secondary transition-colors hover:text-light-on-surface dark:text-dark-text-secondary dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back to Buy Credits</span>
              </Link>
              <span className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                ·
              </span>
              <span className="font-mono text-mono-sm uppercase tracking-widest text-[#0B7F8C] dark:text-accent-cyan">
                Payment · QRIS Checkout
              </span>
            </div>
            <h1 className="font-headline text-display-md tracking-tight text-light-on-background dark:text-dark-primary">
              {currentStatus === 'paid' ? 'Payment Confirmed' : 'Complete QRIS Payment'}
            </h1>
          </div>

          {order && (
            <span
              className={`inline-flex items-center gap-xs self-start rounded border px-md py-xs font-mono text-mono-sm uppercase tracking-wider sm:self-auto ${
                currentStatus === 'paid'
                  ? 'border-[#45D483]/45 bg-[#45D483]/15 text-[#198754] dark:text-[#45D483]'
                  : currentStatus === 'pending'
                    ? verifying
                      ? 'border-accent-cyan/45 bg-accent-cyan/15 text-[#0B7F8C] dark:text-accent-cyan'
                      : 'border-[#F6D64A]/45 bg-[#F6D64A]/15 text-[#9A7A00] dark:text-[#F6D64A]'
                    : 'border-error/45 bg-error/10 text-error'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  currentStatus === 'paid'
                    ? 'bg-[#45D483]'
                    : currentStatus === 'pending'
                      ? 'bg-[#F6D64A]'
                      : 'bg-error'
                }`}
                aria-hidden="true"
              />
              <span>
                {currentStatus === 'paid'
                  ? 'Paid · Settled'
                  : currentStatus === 'pending'
                    ? verifying
                      ? 'Verifying...'
                      : 'Awaiting Payment'
                    : currentStatus === 'expired'
                      ? 'QRIS Expired'
                      : 'Payment Failed'}
              </span>
            </span>
          )}
        </section>

        {/* Auth Lock State */}
        {!authLoading && !firebaseUser && (
          <section className="hero-enter-2 flex flex-col items-center gap-md rounded-lg border border-light-border bg-light-surface p-3xl text-center dark:border-dark-border dark:bg-dark-surface">
            <span className="material-symbols-outlined text-display-md text-accent-cyan" aria-hidden="true">
              lock
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Sign in required for checkout verification
            </h2>
            <p className="max-w-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              QRIS invoices are bound to your authenticated NYRVEN account. Sign in to resume or
              verify your checkout.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent(`/wallet/checkout${txParam ? `?tx=${txParam}` : ''}`)}`}
              className="nyrven-primary-btn inline-flex h-10 items-center justify-center rounded bg-light-primary px-xl font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
            >
              Sign In to Continue
            </Link>
          </section>
        )}

        {/* Loading Skeleton */}
        {initializing && firebaseUser && (
          <section className="grid grid-cols-1 gap-2xl lg:grid-cols-12">
            <div className="flex h-[420px] flex-col items-center justify-center gap-md rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface lg:col-span-6">
              <span
                className="nyrven-spinner inline-block h-8 w-8 rounded-full border-2 border-accent-cyan border-t-transparent"
                aria-hidden="true"
              />
              <p className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
                Preparing QRIS Checkout...
              </p>
            </div>
            <div className="flex h-[420px] flex-col gap-md rounded-lg border border-light-border bg-light-surface p-2xl dark:border-dark-border dark:bg-dark-surface lg:col-span-6">
              <div className="h-6 w-1/2 animate-pulse rounded bg-light-border dark:bg-dark-border" />
              <div className="h-12 w-full animate-pulse rounded bg-light-border dark:bg-dark-border" />
              <div className="h-32 w-full animate-pulse rounded bg-light-border dark:bg-dark-border" />
            </div>
          </section>
        )}

        {/* Missing / Not Found Order State */}
        {!initializing && firebaseUser && (!order || loadError) && !settlementInfo && (
          <section className="hero-enter-2 flex flex-col items-center gap-md rounded-lg border border-light-border bg-light-surface p-3xl text-center dark:border-dark-border dark:bg-dark-surface">
            <span className="material-symbols-outlined text-display-md text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">
              receipt_long
            </span>
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {loadError || 'No active QRIS order selected'}
            </h2>
            <p className="max-w-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              Select a permanent credit bundle or custom amount on Buy Credits to generate a new
              QRIS invoice.
            </p>
            <Link
              to="/wallet/buy"
              className="nyrven-primary-btn inline-flex h-10 items-center justify-center rounded bg-light-primary px-xl font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
            >
              Go to Buy Credits
            </Link>
          </section>
        )}

        {/* Payment Success View */}
        {order && currentStatus === 'paid' && (
          <section className="hero-enter-2 mx-auto flex w-full max-w-2xl flex-col items-center gap-xl rounded-lg border border-[#45D483]/45 bg-light-surface p-2xl text-center shadow-xl dark:bg-dark-surface sm:p-3xl">
            <div className="qris-success-badge-pop flex h-20 w-20 items-center justify-center rounded-full border border-[#45D483]/40 bg-[#45D483]/15 text-[#45D483]">
              <span className="material-symbols-outlined text-[42px]" aria-hidden="true">
                check_circle
              </span>
            </div>

            <div className="flex flex-col gap-xs">
              <span className="font-mono text-mono-sm uppercase tracking-widest text-[#45D483]">
                Settled via QRIS
              </span>
              <h2 className="font-headline text-headline-md text-light-on-background dark:text-dark-primary">
                +{(settlementInfo?.creditsAdded ?? order.credits).toLocaleString()} Permanent Credits
                Added
              </h2>
              <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                Your {order.packageName} purchase ({order.invoiceId}) is now verified and active in
                your Purchased Credits balance.
              </p>
            </div>

            <div className="grid w-full grid-cols-1 gap-md rounded-lg border border-light-border bg-light-background-elevated p-lg text-left dark:border-dark-border dark:bg-dark-background-elevated sm:grid-cols-3">
              <div className="flex flex-col gap-xs">
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Purchased Balance
                </span>
                <span className="font-headline text-title-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  {(
                    settlementInfo?.newPurchasedCredits ??
                    userProfile?.purchasedCredits ??
                    order.credits
                  ).toLocaleString()}{' '}
                  CR
                </span>
                <span className="font-mono text-[11px] text-[#45D483]">Never expires</span>
              </div>

              <div className="flex flex-col gap-xs">
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Rank Progression
                </span>
                <span className="font-headline text-title-lg tabular-nums text-accent-cyan">
                  +{(settlementInfo?.xpEarned ?? order.xpEarned).toLocaleString()} XP
                </span>
                <span className="font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                  Tier {tierDef.level} · {tierDef.name}
                </span>
              </div>

              <div className="flex flex-col gap-xs">
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                  Settled At
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                  {formatWibDateTime(
                    settlementInfo?.settledAtMs ??
                      (order.paidAt ? Date.parse(order.paidAt) : Date.now())
                  )}
                </span>
                <span className="font-mono text-[11px] text-[#F6D64A]">
                  Gold notice added to bell
                </span>
              </div>
            </div>

            <div className="flex w-full flex-col gap-sm sm:flex-row sm:justify-center">
              <Link
                to="/wallet"
                className="nyrven-primary-btn inline-flex h-11 items-center justify-center gap-xs rounded bg-light-primary px-xl font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  account_balance_wallet
                </span>
                <span>Return to My Wallet</span>
              </Link>
              <Link
                to="/profile#recent-announcements"
                className="nyrven-btn inline-flex h-11 items-center justify-center gap-xs rounded border border-[#F6D64A]/45 bg-[#F6D64A]/10 px-xl font-label text-label-md text-[#9A7A00] dark:text-[#F6D64A]"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  notifications_active
                </span>
                <span>View Announcements</span>
              </Link>
              <Link
                to="/wallet/buy"
                className="nyrven-btn inline-flex h-11 items-center justify-center rounded border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
              >
                Buy More
              </Link>
            </div>
          </section>
        )}

        {/* Active Two-Column QRIS Checkout Panel */}
        {!initializing && firebaseUser && order && currentStatus !== 'paid' && (
          <section className="hero-enter-2 grid grid-cols-1 items-start gap-2xl lg:grid-cols-12">
            {/* Left 6 cols: QRIS Stage */}
            <div className="flex flex-col items-center gap-lg rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface sm:p-2xl lg:col-span-6">
              <div className="flex w-full items-center justify-between border-b border-light-border pb-md dark:border-dark-border">
                <div className="flex flex-col">
                  <span className="font-headline text-title-md tracking-tight text-light-on-surface dark:text-dark-on-surface">
                    NYRVEN STUDIO
                  </span>
                  <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    QRIS National Standard · {order.transactionId}
                  </span>
                </div>
                <span className="rounded border border-light-border-strong bg-light-background-elevated px-sm py-1 font-mono text-[11px] font-semibold tracking-wider text-light-on-surface dark:border-dark-border-strong dark:bg-dark-background-elevated dark:text-dark-on-surface">
                  QRIS
                </span>
              </div>

              {/* High-contrast white QR stage */}
              <div className="relative flex w-full max-w-[300px] items-center justify-center overflow-hidden rounded-lg border border-light-border bg-white p-lg shadow-inner dark:border-dark-border">
                {activeQrImageSrc ? (
                  <img
                    ref={qrImgRef}
                    src={activeQrImageSrc}
                    alt={`QRIS Code for ${order.invoiceId}`}
                    crossOrigin="anonymous"
                    onError={() => setQrSourceIndex((idx) => idx + 1)}
                    className="aspect-square w-full object-contain"
                  />
                ) : (
                  <svg
                    viewBox={`0 0 ${QR_SIZE} ${QR_SIZE}`}
                    role="img"
                    aria-label={`QRIS Payment Matrix for ${order.invoiceId}`}
                    className="aspect-square w-full"
                    shapeRendering="crispEdges"
                  >
                    <rect width={QR_SIZE} height={QR_SIZE} fill="#FFFFFF" />
                    {qrMatrix.map((row, rIdx) =>
                      row.map((filled, cIdx) =>
                        filled ? (
                          <rect
                            key={`${rIdx}-${cIdx}`}
                            x={cIdx}
                            y={rIdx}
                            width={1}
                            height={1}
                            fill="#08090B"
                          />
                        ) : null
                      )
                    )}
                  </svg>
                )}

                {currentStatus === 'pending' && (
                  <div
                    aria-hidden="true"
                    className="qris-scan-line pointer-events-none absolute inset-x-3 h-0.5 bg-gradient-to-r from-transparent via-[#36D7E8] to-transparent shadow-[0_0_12px_rgba(54,215,232,0.85)]"
                  />
                )}

                {(currentStatus === 'expired' || currentStatus === 'failed') && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-sm bg-[#08090B]/90 p-lg text-center text-white backdrop-blur-[2px]">
                    <span className="material-symbols-outlined text-[40px] text-error" aria-hidden="true">
                      {currentStatus === 'expired' ? 'timer_off' : 'cancel'}
                    </span>
                    <span className="font-headline text-title-md">
                      {currentStatus === 'expired' ? 'QRIS Invoice Expired' : 'Order Cancelled'}
                    </span>
                    <Link
                      to="/wallet/buy"
                      className="nyrven-primary-btn mt-xs inline-flex h-9 items-center justify-center rounded bg-white px-md font-label text-label-md text-[#08090B]"
                    >
                      Create New Order
                    </Link>
                  </div>
                )}
              </div>

              <div className="flex w-full flex-wrap items-center justify-center gap-sm">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={currentStatus !== 'pending'}
                  className="nyrven-btn inline-flex h-10 items-center justify-center gap-xs rounded border border-light-border-strong bg-light-surface-raised px-lg font-label text-label-md text-light-on-surface disabled:opacity-45 dark:border-dark-border-strong dark:bg-dark-surface-raised dark:text-dark-on-surface"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    download
                  </span>
                  <span>Download QRIS (PNG)</span>
                </button>

                {order.paymentUrl && currentStatus === 'pending' && (
                  <a
                    href={order.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="nyrven-btn inline-flex h-10 items-center justify-center gap-xs rounded border border-accent-cyan/45 bg-accent-cyan/10 px-lg font-label text-label-md text-[#0B7F8C] dark:text-accent-cyan"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Open payment page</span>
                  </a>
                )}
              </div>

              <p className="text-center font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                Supports GoPay, OVO, DANA, ShopeePay, LinkAja &amp; all Indonesian QRIS banking apps.
              </p>
            </div>

            {/* Right 6 cols: Countdown, Invoice Summary, Verification CTA & Instructions */}
            <div className="flex flex-col gap-lg lg:col-span-6">
              {/* Countdown Card */}
              <div className="flex items-center justify-between rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <div className="flex flex-col gap-xs">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Payment Window
                  </span>
                  <span className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {currentStatus === 'pending'
                      ? 'Complete QRIS transfer before timer expires'
                      : 'This payment window has closed'}
                  </span>
                </div>
                <span
                  className={`font-headline text-headline-md tabular-nums ${
                    currentStatus !== 'pending'
                      ? 'text-error'
                      : isLowTime
                        ? 'text-[#FF9F43]'
                        : 'text-light-on-background dark:text-dark-primary'
                  }`}
                >
                  {currentStatus === 'pending' ? formatTimerMmSs(remainingMs) : '00:00'}
                </span>
              </div>

              {/* Invoice Summary Card */}
              <div className="flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <div className="flex items-center justify-between border-b border-light-border pb-sm dark:border-dark-border">
                  <span className="font-mono text-mono-sm uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    Invoice Details
                  </span>
                  <span className="font-mono text-mono-sm text-accent-cyan">{order.invoiceId}</span>
                </div>

                <div className="flex flex-col gap-sm font-body text-body-sm">
                  <div className="flex justify-between">
                    <span className="text-light-text-secondary dark:text-dark-text-secondary">
                      Package
                    </span>
                    <span className="font-label text-light-on-surface dark:text-dark-on-surface">
                      {order.packageName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-secondary dark:text-dark-text-secondary">
                      Permanent Credits
                    </span>
                    <span className="font-mono tabular-nums text-accent-cyan">
                      +{order.credits.toLocaleString()} CR
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-secondary dark:text-dark-text-secondary">
                      Base Amount
                    </span>
                    <span className="font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatIdr(order.baseAmountIdr)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-secondary dark:text-dark-text-secondary">
                      QRIS Fee
                    </span>
                    <span className="font-mono tabular-nums text-light-on-surface dark:text-dark-on-surface">
                      {formatIdr(order.feeAmountIdr)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-light-text-secondary dark:text-dark-text-secondary">
                      Rank XP Reward
                    </span>
                    <span className="font-mono tabular-nums text-[#45D483]">
                      +{order.xpEarned.toLocaleString()} XP
                    </span>
                  </div>
                  <div className="mt-xs flex items-baseline justify-between border-t border-light-border pt-md dark:border-dark-border">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      Total Due
                    </span>
                    <span className="font-headline text-headline-sm tabular-nums text-light-on-background dark:text-dark-primary">
                      {formatIdr(order.totalAmountIdr)}
                    </span>
                  </div>
                </div>

                {verifyError && (
                  <div className="nyrven-error-msg flex items-center justify-between gap-sm rounded border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
                    <span>{verifyError}</span>
                    {checkCooldownSeconds === 0 && currentStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={handleVerifyPayment}
                        className="shrink-0 font-mono text-mono-sm underline"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                {currentStatus === 'pending' ? (
                  <div className="flex flex-col gap-sm pt-xs">
                    <button
                      type="button"
                      disabled={verifying || checkCooldownSeconds > 0}
                      onClick={handleVerifyPayment}
                      className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-sm rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary disabled:cursor-not-allowed disabled:opacity-60 dark:bg-dark-primary dark:text-dark-on-primary"
                    >
                      {verifying ? (
                        <>
                          <span
                            className="nyrven-spinner inline-block h-4 w-4 rounded-full border-2 border-current border-t-transparent"
                            aria-hidden="true"
                          />
                          <span>Checking Payment Status...</span>
                        </>
                      ) : checkCooldownSeconds > 0 ? (
                        <>
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            schedule
                          </span>
                          <span>Wait {checkCooldownSeconds}s before re-checking</span>
                        </>
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            verified
                          </span>
                          <span>I&apos;ve Completed Payment</span>
                        </>
                      )}
                    </button>

                    {!cancelConfirmOpen ? (
                      <button
                        type="button"
                        onClick={() => setCancelConfirmOpen(true)}
                        className="nyrven-btn h-10 w-full rounded border border-light-border bg-light-background-elevated font-label text-label-md text-light-text-secondary hover:border-error/40 hover:text-error dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
                      >
                        Cancel Order
                      </button>
                    ) : (
                      <div className="flex items-center justify-between gap-sm rounded border border-error/40 bg-error/10 p-sm">
                        <span className="font-body text-body-sm text-error">
                          Cancel this QRIS invoice?
                        </span>
                        <div className="flex items-center gap-xs">
                          <button
                            type="button"
                            disabled={cancelling}
                            onClick={() => setCancelConfirmOpen(false)}
                            className="rounded border border-light-border bg-light-surface px-sm py-1 font-label text-label-sm text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface"
                          >
                            Keep Waiting
                          </button>
                          <button
                            type="button"
                            disabled={cancelling}
                            onClick={handleConfirmCancel}
                            className="rounded bg-error px-sm py-1 font-label text-label-sm text-white disabled:opacity-60"
                          >
                            {cancelling ? 'Cancelling...' : 'Yes, Cancel'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <Link
                    to="/wallet/buy"
                    className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-xs rounded bg-light-primary px-lg font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                  >
                    <span>Start New Purchase</span>
                  </Link>
                )}
              </div>

              {/* 3-Step Payment Guide */}
              <div className="rounded-lg border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
                <h2 className="mb-md font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  How to pay with QRIS
                </h2>
                <ol className="flex flex-col gap-sm font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                  <li className="flex items-start gap-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent-cyan/40 bg-accent-cyan/10 font-mono text-[11px] text-[#0B7F8C] dark:text-accent-cyan">
                      1
                    </span>
                    <span>
                      Open your preferred Indonesian banking app or e-wallet and select Scan QRIS.
                    </span>
                  </li>
                  <li className="flex items-start gap-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent-cyan/40 bg-accent-cyan/10 font-mono text-[11px] text-[#0B7F8C] dark:text-accent-cyan">
                      2
                    </span>
                    <span>
                      Scan the code on the left (or upload the saved PNG) and confirm the exact
                      Rp total.
                    </span>
                  </li>
                  <li className="flex items-start gap-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-accent-cyan/40 bg-accent-cyan/10 font-mono text-[11px] text-[#0B7F8C] dark:text-accent-cyan">
                      3
                    </span>
                    <span>
                      Tap <strong>I&apos;ve Completed Payment</strong> above to verify and credit
                      your permanent balance immediately.
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </section>
        )}
      </div>
    </PublicShell>
  );
}

export default QrisCheckoutPage;
