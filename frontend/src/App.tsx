import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { MotionProvider, useMotion } from '@/app/MotionProvider';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ToastProvider } from '@/app/ToastProvider';
import { ErrorBoundary, SplashScreen, type SplashPhase } from '@/components/shared';
import { ReticleCursor, Skeleton } from '@/components/ui';

import { AuthProvider } from '@/app/AuthProvider';

const HomePage = lazy(() =>
  import('@/pages/HomePage').then((m) => ({ default: m.HomePage })),
);
const ProjectDetailPage = lazy(() =>
  import('@/pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })),
);
const MiniProjectDetailPage = lazy(() =>
  import('@/pages/MiniProjectDetailPage').then((m) => ({ default: m.MiniProjectDetailPage })),
);
const AboutPage = lazy(() =>
  import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);
const FaqPage = lazy(() =>
  import('@/pages/FaqPage').then((m) => ({ default: m.FaqPage })),
);
const DocsPage = lazy(() =>
  import('@/pages/DocsPage').then((m) => ({ default: m.DocsPage })),
);
const ChangelogPage = lazy(() =>
  import('@/pages/ChangelogPage').then((m) => ({ default: m.ChangelogPage })),
);
const LegalPage = lazy(() =>
  import('@/pages/LegalPage').then((m) => ({ default: m.LegalPage })),
);
const ReportBugPage = lazy(() =>
  import('@/pages/ReportBugPage').then((m) => ({ default: m.ReportBugPage })),
);
const ToolPlaceholderPage = lazy(() =>
  import('@/pages/ToolPlaceholderPage').then((m) => ({ default: m.ToolPlaceholderPage })),
);
const SignInPage = lazy(() =>
  import('@/pages/SignInPage').then((m) => ({ default: m.SignInPage })),
);
const CreateAccountPage = lazy(() =>
  import('@/pages/CreateAccountPage').then((m) => ({ default: m.CreateAccountPage })),
);
const VerifyEmailPage = lazy(() =>
  import('@/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);
const EmailVerifiedPage = lazy(() =>
  import('@/pages/EmailVerifiedPage').then((m) => ({ default: m.EmailVerifiedPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('@/pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const WalletPage = lazy(() => import('@/pages/WalletPage'));
const BuyCreditsPage = lazy(() => import('@/pages/BuyCreditsPage'));
const QrisCheckoutPage = lazy(() => import('@/pages/QrisCheckoutPage'));
const AdminAccessPage = lazy(() => import('@/pages/admin/AdminAccessPage'));
const AdminOverviewPage = lazy(() => import('@/pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'));
const AdminTransactionsPage = lazy(() =>
  import('@/pages/admin/AdminTransactionsPage').then((m) => ({ default: m.AdminTransactionsPage }))
);
const AdminWebhooksPage = lazy(() =>
  import('@/pages/admin/AdminWebhooksPage').then((m) => ({ default: m.AdminWebhooksPage }))
);
const AdminPackagesPage = lazy(() =>
  import('@/pages/admin/AdminPackagesPage').then((m) => ({ default: m.AdminPackagesPage }))
);
const AdminDailyResetsPage = lazy(() =>
  import('@/pages/admin/AdminDailyResetsPage').then((m) => ({ default: m.AdminDailyResetsPage }))
);
const AdminToolsPage = lazy(() =>
  import('@/pages/admin/AdminToolsPage').then((m) => ({ default: m.AdminToolsPage }))
);
const AdminAnnouncementsPage = lazy(() =>
  import('@/pages/admin/AdminAnnouncementsPage').then((m) => ({
    default: m.AdminAnnouncementsPage,
  }))
);
const AdminProjectsCmsPage = lazy(() =>
  import('@/pages/admin/AdminProjectsCmsPage').then((m) => ({ default: m.AdminProjectsCmsPage }))
);
const AdminMiniProjectsCmsPage = lazy(() =>
  import('@/pages/admin/AdminMiniProjectsCmsPage').then((m) => ({
    default: m.AdminMiniProjectsCmsPage,
  }))
);
const AdminChangelogPage = lazy(() =>
  import('@/pages/admin/AdminChangelogPage').then((m) => ({ default: m.AdminChangelogPage }))
);
const AdminRolesPage = lazy(() =>
  import('@/pages/admin/AdminRolesPage').then((m) => ({ default: m.AdminRolesPage }))
);
const AdminAnalyticsPage = lazy(() =>
  import('@/pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('@/pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminTiersPage = lazy(() =>
  import('@/pages/admin/AdminTiersPage').then((m) => ({ default: m.AdminTiersPage }))
);
const AdminSettingsPage = lazy(() =>
  import('@/pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);
const AdminStagedRoute = lazy(() =>
  import('@/layouts/AdminShell').then((m) => ({
    default: function StagedWrapper() {
      const { section } = useParams<{ section: string }>();
      return <m.AdminStagedModulePage sectionId={section || ''} />;
    },
  })),
);
const DesignSystemShowcase = lazy(() =>
  import('@/pages/DesignSystemShowcase').then((m) => ({ default: m.DesignSystemShowcase })),
);
const NotFoundPage = lazy(() =>
  import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

function scrollToTopInstant() {
  try {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
}

function ScrollManager({ splashPhase }: { splashPhase: SplashPhase }) {
  const { pathname, hash, key } = useLocation();
  const { reduceMotion } = useMotion();

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const onPageShow = () => {
      if (!window.location.hash || window.location.pathname === '/') {
        scrollToTopInstant();
      }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  // Keep viewport strictly at top while SplashScreen is playing and as it hands off.
  useEffect(() => {
    if (splashPhase === 'active' || splashPhase === 'leaving') {
      scrollToTopInstant();
      const raf = window.requestAnimationFrame(scrollToTopInstant);
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [splashPhase]);

  useEffect(() => {
    // Ignore any stale initial URL hash on '/' during fresh load/reload (before in-app navigation).
    if (pathname === '/' && (splashPhase !== 'done' || key === 'default') && hash) {
      window.history.replaceState(null, '', '/');
      scrollToTopInstant();
      return undefined;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduceMotion || prefersReduced ? 'auto' : 'smooth';

    if (!hash) {
      scrollToTopInstant();
      const raf = window.requestAnimationFrame(scrollToTopInstant);
      const t = window.setTimeout(scrollToTopInstant, 60);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(t);
      };
    }

    if (splashPhase !== 'done') {
      return undefined;
    }

    const targetId = decodeURIComponent(hash.slice(1));
    let cancelled = false;
    let observer: MutationObserver | null = null;
    let fallbackTimer: number | null = null;

    const tryScroll = (): boolean => {
      if (cancelled) return false;
      const el = document.getElementById(targetId);
      if (el) {
        // Defer one frame so lazy-loaded layout settles before scrolling.
        window.requestAnimationFrame(() => {
          if (!cancelled) {
            el.scrollIntoView({ behavior, block: 'start' });
          }
        });
        return true;
      }
      return false;
    };

    if (tryScroll()) {
      return () => {
        cancelled = true;
      };
    }

    // Target may live inside a React.lazy route chunk that has not mounted yet.
    observer = new MutationObserver(() => {
      if (tryScroll()) {
        observer?.disconnect();
        observer = null;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    fallbackTimer = window.setTimeout(() => {
      observer?.disconnect();
      observer = null;
    }, 3000);

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    };
  }, [pathname, hash, key, reduceMotion, splashPhase]);

  return null;
}

function PageFallback() {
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

function AppShell() {
  const { reduceMotion } = useMotion();
  const [splashPhase, setSplashPhase] = useState<SplashPhase>('active');

  const appRevealClass =
    splashPhase === 'done' || reduceMotion
      ? ''
      : splashPhase === 'active'
        ? 'opacity-0 scale-[0.992]'
        : 'opacity-100 scale-100 transition-[opacity,transform] duration-[540ms] ease-[cubic-bezier(0.22,1,0.36,1)]';

  return (
    <BrowserRouter>
      <AuthProvider>
        <ReticleCursor />
        <SplashScreen onPhaseChange={setSplashPhase} />
        <ScrollManager splashPhase={splashPhase} />
        <div className={appRevealClass}>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/projects/:slug" element={<ProjectDetailPage />} />
              <Route path="/mini-projects/:slug" element={<MiniProjectDetailPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="/docs" element={<DocsPage />} />
              <Route path="/changelog" element={<ChangelogPage />} />
              <Route path="/terms" element={<LegalPage variant="terms" />} />
              <Route path="/privacy" element={<LegalPage variant="privacy" />} />
              <Route path="/license" element={<LegalPage variant="license" />} />
              <Route path="/report-bug" element={<ReportBugPage />} />
              <Route path="/tools/:toolSlug" element={<ToolPlaceholderPage />} />
              <Route path="/login" element={<SignInPage />} />
              <Route path="/register" element={<CreateAccountPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/email-verified" element={<EmailVerifiedPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/wallet" element={<WalletPage />} />
              <Route path="/wallet/buy" element={<BuyCreditsPage />} />
              <Route path="/wallet/checkout" element={<QrisCheckoutPage />} />
              <Route path="/admin/access" element={<AdminAccessPage />} />
              <Route path="/admin" element={<AdminOverviewPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/qris" element={<AdminTransactionsPage defaultTab="all" />} />
              <Route
                path="/admin/reconciliation"
                element={<AdminTransactionsPage defaultTab="reconciliation" />}
              />
              <Route path="/admin/webhooks" element={<AdminWebhooksPage />} />
              <Route path="/admin/packages" element={<AdminPackagesPage />} />
              <Route path="/admin/daily-resets" element={<AdminDailyResetsPage />} />
              <Route path="/admin/tools" element={<AdminToolsPage />} />
              <Route path="/admin/announcements" element={<AdminAnnouncementsPage />} />
              <Route path="/admin/projects" element={<AdminProjectsCmsPage />} />
              <Route path="/admin/mini-projects" element={<AdminMiniProjectsCmsPage />} />
              <Route path="/admin/changelog" element={<AdminChangelogPage />} />
              <Route path="/admin/roles" element={<AdminRolesPage />} />
              <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
              <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
              <Route path="/admin/tiers" element={<AdminTiersPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
              <Route path="/admin/:section" element={<AdminStagedRoute />} />
              <Route path="/dev/design-system" element={<DesignSystemShowcase />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionProvider>
        <ToastProvider>
          <ErrorBoundary>
            <AppShell />
          </ErrorBoundary>
        </ToastProvider>
      </MotionProvider>
    </ThemeProvider>
  );
}
