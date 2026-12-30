import { useEffect, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import { getTierByLevel } from '@/data/tiers';
import { adminAdjustUserCredits } from '@/services/admin';
import type { AuthUser } from '@/types/auth';

type DialogStep = 'configure' | 'review' | 'confirm' | 'result';

const REASON_CATEGORIES = ['Support', 'Compensation', 'Testing', 'Billing', 'Correction'] as const;
const QUICK_AMOUNTS = [100, 250, 500, 1000, 2500];

export interface WalletCreditDialogProps {
  open: boolean;
  onClose: () => void;
  targetUser: AuthUser | null;
  actor: { uid: string; name: string; role: 'admin' | 'moderator' };
  onCommitted: (updated: AuthUser) => void;
}

export function WalletCreditDialog({
  open,
  onClose,
  targetUser,
  actor,
  onCommitted,
}: WalletCreditDialogProps) {
  const { pushToast } = useToast();
  const [step, setStep] = useState<DialogStep>('configure');
  const [wallet, setWallet] = useState<'purchased' | 'daily'>('purchased');
  const [op, setOp] = useState<'grant' | 'deduct'>('grant');
  const [amountStr, setAmountStr] = useState('500');
  const [reasonCategory, setReasonCategory] = useState<string>('Compensation');
  const [reasonText, setReasonText] = useState('');
  const [refText, setRefText] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{
    ledgerId: string;
    auditId: string;
    before: number;
    after: number;
    amount: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep('configure');
    setWallet('purchased');
    setOp('grant');
    setAmountStr('500');
    setReasonCategory('Compensation');
    setReasonText('');
    setRefText('');
    setBusy(false);
    setSubmitError(null);
    setCommitResult(null);
  }, [open, targetUser?.uid]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, busy, onClose]);

  if (!open || !targetUser) return null;

  const isUnauthorized = actor.role !== 'admin';
  const tierDef =
    targetUser.tier === 10 ? { name: 'Admin Staff' } : getTierByLevel(targetUser.tier);

  const parsedAmount = /^\d+$/.test(amountStr.trim()) ? parseInt(amountStr.trim(), 10) : 0;
  const isPurchased = wallet === 'purchased';
  const isGrant = op === 'grant';
  const currentPool = isPurchased ? targetUser.purchasedCredits : targetUser.dailyCredits;
  const dailyHeadroom = Math.max(0, targetUser.dailyCap - targetUser.dailyCredits);

  let amountErr = '';
  if (!amountStr.trim() || !/^\d+$/.test(amountStr.trim()) || parsedAmount <= 0) {
    amountErr = 'Enter a whole positive integer amount.';
  } else if (!isPurchased && isGrant && parsedAmount > dailyHeadroom) {
    amountErr = `Exceeds daily refill-to-cap headroom (${dailyHeadroom.toLocaleString()} max).`;
  } else if (!isGrant && parsedAmount > currentPool) {
    amountErr = `Cannot deduct more than available balance (${currentPool.toLocaleString()}).`;
  }

  let reasonErr = '';
  if (reasonText.trim().length < 10) {
    reasonErr = 'Enter an audit reason of at least 10 characters.';
  }

  const isValidConfigure = !amountErr && !reasonErr;
  const previewAfter = amountErr
    ? currentPool
    : Math.max(0, currentPool + (isGrant ? parsedAmount : -parsedAmount));

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(targetUser.uid).catch(() => {});
    pushToast({ title: `Copied ${targetUser.uid}`, variant: 'success' });
  };

  const handleCommit = async () => {
    if (!isValidConfigure || isUnauthorized) return;
    setBusy(true);
    setSubmitError(null);
    try {
      const res = await adminAdjustUserCredits({
        actor,
        target: targetUser,
        wallet,
        op,
        amount: parsedAmount,
        reasonCategory,
        reason: reasonText,
        referenceId: refText,
      });

      const updatedUser: AuthUser = {
        ...targetUser,
        dailyCredits: res.nextDailyCredits,
        purchasedCredits: res.nextPurchasedCredits,
        updatedAtMs: Date.now(),
      };
      onCommitted(updatedUser);
      setCommitResult({
        ledgerId: res.ledgerId,
        auditId: res.auditId,
        before: currentPool,
        after: isPurchased ? res.nextPurchasedCredits : res.nextDailyCredits,
        amount: parsedAmount,
      });
      setStep('result');
      pushToast({ title: 'Credit adjustment committed & logged.', variant: 'success' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to commit adjustment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-md backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Wallet Credit Grant & Deduct"
        onClick={(e) => e.stopPropagation()}
        className="panel-enter flex max-h-[92vh] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl border border-light-border-strong bg-light-surface shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
      >
        {/* Dialog Header */}
        <div className="flex items-start justify-between gap-md border-b border-light-border px-xl py-lg dark:border-dark-border">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
              ADMIN CREDIT ADJUSTMENT · IMMUTABLE LEDGER
            </span>
            <h2 className="mt-0.5 font-headline text-title-lg text-light-on-surface dark:text-dark-primary">
              Wallet Credit Grant / Deduct
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close credit adjustment dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-light-border hover:border-accent-cyan dark:border-dark-border"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-lg overflow-y-auto px-xl py-lg">
          {isUnauthorized ? (
            <div className="space-y-md py-lg text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-error/40 bg-error/10 text-error">
                <span className="material-symbols-outlined text-[24px]">lock</span>
              </div>
              <h3 className="font-title text-title-lg text-error">Unauthorized Role</h3>
              <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Wallet credit grants and deductions require Tier 10 Admin authorization. Moderator accounts cannot alter user credit balances.
              </p>
            </div>
          ) : (
            <>
              {/* Target User Banner */}
              <div className="flex flex-wrap items-center justify-between gap-sm rounded-xl border border-light-border bg-light-background-elevated p-md dark:border-dark-border dark:bg-dark-background-elevated">
                <div className="min-w-0">
                  <p className="truncate font-title text-title-sm text-light-on-surface dark:text-dark-primary">
                    {targetUser.displayName}
                  </p>
                  <p className="truncate font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    {targetUser.email} · T{targetUser.tier} {tierDef.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1 rounded border border-light-border px-2 py-1 font-mono text-[10px] hover:border-accent-cyan dark:border-dark-border"
                >
                  <span>{targetUser.uid.slice(0, 14)}…</span>
                  <span className="material-symbols-outlined text-[12px]">content_copy</span>
                </button>
              </div>

              {/* Stepper */}
              <div className="grid grid-cols-4 gap-xs font-mono text-[10px] uppercase">
                {(['configure', 'review', 'confirm', 'result'] as DialogStep[]).map((s, idx) => {
                  const order = ['configure', 'review', 'confirm', 'result'];
                  const currentIdx = order.indexOf(step);
                  const active = s === step;
                  const done = idx < currentIdx || (step === 'result' && s === 'result');
                  return (
                    <div
                      key={s}
                      className={`rounded border px-2 py-1 text-center ${
                        active
                          ? 'border-accent-cyan/50 bg-accent-cyan/15 text-accent-cyan'
                          : done
                            ? 'border-success/40 bg-success/10 text-success'
                            : 'border-light-border text-light-text-muted dark:border-dark-border dark:text-dark-text-muted'
                      }`}
                    >
                      0{idx + 1} · {s}
                    </div>
                  );
                })}
              </div>

              {step === 'configure' && (
                <div className="space-y-lg">
                  {/* Pool Selector */}
                  <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setWallet('purchased')}
                      className={`rounded-xl border p-md text-left transition-colors ${
                        wallet === 'purchased'
                          ? 'border-accent-cyan bg-accent-cyan/10'
                          : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase text-success">Permanent Pool</span>
                        <span className="font-mono text-[12px] font-semibold tabular-nums">
                          {targetUser.purchasedCredits.toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 font-label text-label-md">Purchased Credits</p>
                      <p className="mt-0.5 font-body text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                        Never reset at 07:00 WIB. Used for billing fixes &amp; grants.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWallet('daily')}
                      className={`rounded-xl border p-md text-left transition-colors ${
                        wallet === 'daily'
                          ? 'border-accent-cyan bg-accent-cyan/10'
                          : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase text-accent-cyan">Refill-to-Cap</span>
                        <span className="font-mono text-[12px] font-semibold tabular-nums">
                          {targetUser.dailyCredits.toLocaleString()} / {targetUser.dailyCap.toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 font-label text-label-md">Daily Credits</p>
                      <p className="mt-0.5 font-body text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                        Headroom: +{dailyHeadroom.toLocaleString()} before hitting tier cap.
                      </p>
                    </button>
                  </div>

                  {/* Operation Toggle + Amount */}
                  <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                    <div className="space-y-xs">
                      <span className="font-label text-label-md">Operation</span>
                      <div className="grid grid-cols-2 gap-xs">
                        <button
                          type="button"
                          onClick={() => setOp('grant')}
                          className={`h-10 rounded-md border font-label text-label-md ${
                            op === 'grant'
                              ? 'border-success/60 bg-success/15 text-success'
                              : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                          }`}
                        >
                          + Grant
                        </button>
                        <button
                          type="button"
                          onClick={() => setOp('deduct')}
                          className={`h-10 rounded-md border font-label text-label-md ${
                            op === 'deduct'
                              ? 'border-error/60 bg-error/15 text-error'
                              : 'border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated'
                          }`}
                        >
                          − Deduct
                        </button>
                      </div>
                    </div>

                    <div className="space-y-xs">
                      <label htmlFor="credit-adj-amount" className="font-label text-label-md">
                        Credit Amount (Integer)
                      </label>
                      <input
                        id="credit-adj-amount"
                        type="text"
                        inputMode="numeric"
                        value={amountStr}
                        onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                        className="h-10 w-full rounded-md border border-light-border-strong bg-light-background-elevated px-md font-mono text-body-md focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-xs">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountStr(String(amt))}
                        className="rounded border border-light-border bg-light-background-elevated px-sm py-1 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border dark:bg-dark-background-elevated"
                      >
                        {amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  {amountErr && <p className="font-mono text-[11px] text-error">{amountErr}</p>}

                  {/* Reason Category & Description */}
                  <div className="space-y-xs">
                    <span className="font-label text-label-md">Reason Category</span>
                    <div className="flex flex-wrap gap-xs">
                      {REASON_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setReasonCategory(cat)}
                          className={`rounded-sm border px-sm py-0.5 font-mono text-[11px] ${
                            reasonCategory === cat
                              ? 'border-accent-cyan bg-accent-cyan/15 text-accent-cyan'
                              : 'border-light-border bg-light-background-elevated text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-xs">
                    <div className="flex justify-between">
                      <label htmlFor="credit-adj-reason" className="font-label text-label-md">
                        Audit Reason (Required)
                      </label>
                      <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                        {reasonText.length} / 240
                      </span>
                    </div>
                    <textarea
                      id="credit-adj-reason"
                      rows={2}
                      maxLength={240}
                      value={reasonText}
                      onChange={(e) => setReasonText(e.target.value)}
                      placeholder="Explain why this manual wallet adjustment is authorized..."
                      className="w-full rounded-md border border-light-border-strong bg-light-background-elevated p-sm font-body text-body-sm focus:border-accent-cyan focus:outline-none dark:border-dark-border-strong dark:bg-dark-background-elevated"
                    />
                    {reasonErr && <p className="font-mono text-[11px] text-error">{reasonErr}</p>}
                  </div>

                  <div className="space-y-xs">
                    <label htmlFor="credit-adj-ref" className="font-label text-label-md">
                      Ticket / Reference ID (Optional)
                    </label>
                    <input
                      id="credit-adj-ref"
                      type="text"
                      maxLength={100}
                      value={refText}
                      onChange={(e) => setRefText(e.target.value)}
                      placeholder="e.g. SUP-2026-104 or INV-NYR..."
                      className="h-10 w-full rounded-md border border-light-border bg-light-background-elevated px-md font-mono text-[12px] focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background-elevated"
                    />
                  </div>

                  {/* Live Balance Preview */}
                  <div className="grid grid-cols-3 gap-sm rounded-xl border border-light-border-strong bg-light-background-elevated p-md text-center dark:border-dark-border-strong dark:bg-dark-background-elevated">
                    <div>
                      <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                        Before
                      </p>
                      <p className="mt-0.5 font-title text-title-md tabular-nums">
                        {currentPool.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                        Adjustment
                      </p>
                      <p
                        className={`mt-0.5 font-title text-title-md tabular-nums ${
                          isGrant ? 'text-success' : 'text-error'
                        }`}
                      >
                        {isGrant ? '+' : '−'}
                        {parsedAmount.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                        After
                      </p>
                      <p className="mt-0.5 font-title text-title-md tabular-nums text-accent-cyan">
                        {amountErr ? 'Invalid' : previewAfter.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {(step === 'review' || step === 'confirm') && (
                <div className="space-y-md">
                  {parsedAmount >= 2000 && (
                    <div className="rounded-lg border border-warning/40 bg-warning/10 p-md font-body text-body-sm text-warning">
                      High-impact adjustment detected ({parsedAmount.toLocaleString()} credits). Double-check wallet pool and audit reference before committing.
                    </div>
                  )}

                  {step === 'confirm' && (
                    <div className="rounded-lg border border-accent-cyan/40 bg-accent-cyan/10 p-md font-body text-body-sm text-accent-cyan">
                      Confirming will atomically update the user wallet, append an immutable credit ledger entry, notify the user inbox, and record an audit log entry.
                    </div>
                  )}

                  <div className="divide-y divide-light-border rounded-xl border border-light-border bg-light-background-elevated px-md dark:divide-dark-border dark:border-dark-border dark:bg-dark-background-elevated">
                    {[
                      ['Target Wallet', isPurchased ? 'Purchased Credits (Permanent)' : `Daily Credits (Cap ${targetUser.dailyCap.toLocaleString()})`],
                      ['Operation', `${isGrant ? 'Grant +' : 'Deduct −'}${parsedAmount.toLocaleString()} credits`],
                      ['Balance Change', `${currentPool.toLocaleString()} → ${previewAfter.toLocaleString()}`],
                      ['Reason', `[${reasonCategory}] ${reasonText.trim()}`],
                      ['Reference', refText.trim() || 'Auto-generated Audit ID'],
                      ['Acting Admin', `${actor.name} (ADMIN)`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex items-start justify-between gap-md py-sm text-body-sm">
                        <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                          {k}
                        </span>
                        <span className="text-right font-body text-light-on-surface dark:text-dark-on-surface">
                          {v}
                        </span>
                      </div>
                    ))}
                  </div>

                  {submitError && (
                    <div className="rounded-md border border-error/40 bg-error/10 p-md font-body text-body-sm text-error">
                      {submitError}
                    </div>
                  )}
                </div>
              )}

              {step === 'result' && commitResult && (
                <div className="space-y-md">
                  <div className="rounded-xl border border-success/40 bg-success/10 p-lg">
                    <div className="flex items-center gap-sm text-success">
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <h3 className="font-title text-title-md">Credit Adjustment Committed</h3>
                    </div>
                    <p className="mt-xs font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Wallet updated for {targetUser.displayName}. Linked ledger, user announcement, and audit trail records written atomically.
                    </p>
                  </div>

                  <div className="space-y-xs rounded-xl border border-light-border bg-light-background-elevated p-md font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated">
                    <div className="flex justify-between">
                      <span className="text-light-text-muted dark:text-dark-text-muted">Ledger Entry ID</span>
                      <span className="text-accent-cyan">{commitResult.ledgerId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-text-muted dark:text-dark-text-muted">Audit Log ID</span>
                      <span>{commitResult.auditId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-light-text-muted dark:text-dark-text-muted">Pool Transition</span>
                      <span className="text-success">
                        {commitResult.before.toLocaleString()} → {commitResult.after.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-sm border-t border-light-border px-xl py-md dark:border-dark-border">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-md border border-light-border-strong bg-light-surface-raised px-md py-sm font-label text-label-md dark:border-dark-border-strong dark:bg-dark-surface-raised"
          >
            {step === 'result' || isUnauthorized ? 'Close' : 'Cancel'}
          </button>

          {!isUnauthorized && step !== 'result' && (
            <div className="flex items-center gap-sm">
              {step !== 'configure' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStep(step === 'confirm' ? 'review' : 'configure')}
                  className="rounded-md border border-light-border px-md py-sm font-label text-label-md dark:border-dark-border"
                >
                  Back
                </button>
              )}

              {step === 'configure' && (
                <button
                  type="button"
                  disabled={!isValidConfigure}
                  onClick={() => setStep('review')}
                  className="nyrven-primary-btn rounded-md bg-light-primary px-lg py-sm font-label text-label-md text-light-on-primary disabled:cursor-not-allowed disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Review Adjustment →
                </button>
              )}

              {step === 'review' && (
                <button
                  type="button"
                  onClick={() => setStep('confirm')}
                  className="nyrven-primary-btn rounded-md bg-light-primary px-lg py-sm font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
                >
                  Continue to Confirm →
                </button>
              )}

              {step === 'confirm' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCommit}
                  className="nyrven-primary-btn rounded-md bg-accent-cyan px-lg py-sm font-label text-label-md text-dark-background disabled:opacity-50"
                >
                  {busy ? 'Committing...' : 'Confirm & Commit'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
