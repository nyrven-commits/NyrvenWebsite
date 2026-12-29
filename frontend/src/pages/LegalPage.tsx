import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui';

export type LegalVariant = 'terms' | 'privacy' | 'license';

export interface LegalPageProps {
  variant: LegalVariant;
}

const TermsPage = lazy(() =>
  import('@/pages/legal/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const PrivacyPage = lazy(() =>
  import('@/pages/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const LicensePage = lazy(() =>
  import('@/pages/legal/LicensePage').then((m) => ({ default: m.LicensePage })),
);

function LegalFallback() {
  return (
    <div className="min-h-screen bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
      <div className="h-[68px] border-b border-light-border bg-light-background/90 dark:border-dark-border dark:bg-dark-background/90" />
      <div className="nyrven-container space-y-xl py-3xl">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-12 w-3/4 max-w-xl" />
        <Skeleton className="h-5 w-full max-w-2xl" />
        <div className="grid gap-lg pt-lg md:grid-cols-3">
          <Skeleton className="h-44 w-full rounded-md" />
          <Skeleton className="h-44 w-full rounded-md" />
          <Skeleton className="h-44 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function LegalPage({ variant }: LegalPageProps) {
  return (
    <Suspense fallback={<LegalFallback />}>
      {variant === 'terms' ? (
        <TermsPage />
      ) : variant === 'privacy' ? (
        <PrivacyPage />
      ) : (
        <LicensePage />
      )}
    </Suspense>
  );
}
