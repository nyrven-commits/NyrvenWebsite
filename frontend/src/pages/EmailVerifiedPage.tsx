import { Link } from 'react-router-dom';
import { maskEmailAddress, useAuth } from '@/app/AuthProvider';
import { AuthPixelCanvas } from '@/components/shared';
import { AuthSplitShell } from '@/layouts/AuthSplitShell';
import { PublicShell } from '@/layouts/PublicShell';

export function EmailVerifiedPage() {
  const { firebaseUser, userProfile } = useAuth();
  const rawEmail = firebaseUser?.email || userProfile?.email || 'member@nyrven.id';
  const tier = userProfile?.tier ?? 1;
  const dailyCap = userProfile?.dailyCap ?? 1000;

  return (
    <PublicShell>
      <AuthPixelCanvas>
        <AuthSplitShell
          eyebrow="Independent Software Studio"
          headline="A space to build, explore, and create."
          description="Your NYRVEN account connects your tools, projects, activity, and personal progress in one place."
          cardHeader={
            <div className="flex flex-col gap-md">
              <div className="flex items-center justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-md border border-success/30 bg-success/10 text-success">
                  <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                    verified
                  </span>
                </div>
                <span className="rounded-sm border border-success/30 bg-success/10 px-sm py-0.5 font-mono text-label-sm uppercase tracking-wider text-success">
                  VERIFIED
                </span>
              </div>
              <div className="flex flex-col gap-xs">
                <h2 className="font-display text-[26px] font-bold leading-[1.15] tracking-[-0.025em] text-light-on-surface dark:text-dark-primary sm:text-[30px]">
                  Email verified successfully.
                </h2>
                <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Your NYRVEN account is ready. Continue to your account and explore what&apos;s available.
                </p>
              </div>
            </div>
          }
        >
          <div className="nyrven-grid-bg flex flex-wrap items-center justify-between gap-md rounded-md border border-light-border bg-light-background-elevated p-lg dark:border-dark-border dark:bg-dark-background-elevated">
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                Verified Email
              </span>
              <span className="font-mono text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {maskEmailAddress(rawEmail)}
              </span>
            </div>
            <div className="flex flex-col items-start gap-0.5 sm:items-end">
              <span className="font-mono text-label-sm uppercase text-light-text-muted dark:text-dark-text-muted">
                Account Tier
              </span>
              <span className="font-mono text-body-sm text-accent-cyan">
                Tier {tier} · {dailyCap.toLocaleString()} CR/day
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-sm">
            <Link
              to="/"
              className="nyrven-primary-btn flex h-11 w-full items-center justify-center gap-sm rounded-md bg-light-primary px-xl font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
            >
              <span>Continue to NYRVEN</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
            <Link
              to="/"
              className="nyrven-btn flex h-11 w-full items-center justify-center rounded-md border border-light-border bg-light-surface-raised px-xl font-label text-label-md text-light-on-surface hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface-raised dark:text-dark-on-surface dark:hover:border-dark-border-strong"
            >
              Back to Home
            </Link>
          </div>
        </AuthSplitShell>
      </AuthPixelCanvas>
    </PublicShell>
  );
}
