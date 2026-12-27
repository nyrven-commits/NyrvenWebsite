import type { ReactNode } from 'react';
import { useMotion } from '@/app/MotionProvider';
import { useTheme } from '@/app/ThemeProvider';
import { Button } from '@/components/ui';

export interface PublicShellProps {
  children: ReactNode;
  onOpenSearch?: () => void;
  onOpenMenu?: () => void;
  headerRight?: ReactNode;
}

const LOGO_SRC = '/assets/nyrven-logo.png';

export function PublicShell({ children, onOpenSearch, onOpenMenu, headerRight }: PublicShellProps) {
  const { theme, toggleTheme } = useTheme();
  const { reduceMotion, toggleMotion } = useMotion();

  return (
    <div className="flex min-h-screen flex-col bg-light-background text-light-on-background dark:bg-dark-background dark:text-dark-on-background">
      <header className="sticky top-0 z-30 border-b border-light-border bg-light-background/90 backdrop-blur-md dark:border-dark-border dark:bg-dark-background/90">
        <div className="nyrven-container flex h-[72px] items-center justify-between gap-md">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-sm rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
          >
            <img
              src={LOGO_SRC}
              alt="NYRVEN"
              className="h-6 w-auto object-contain dark:invert dark:brightness-200"
            />
            <span className="font-headline text-title-md tracking-tight text-light-on-background dark:text-dark-on-background">
              Nyrven
            </span>
          </a>

          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden h-10 w-full max-w-[380px] items-center justify-between gap-sm rounded border border-light-border bg-light-surface px-md text-body-sm text-light-text-muted transition-colors duration-state-change hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-muted dark:hover:border-dark-border-strong md:flex"
          >
            <span className="flex items-center gap-sm truncate">
              <span className="material-symbols-outlined text-[18px]">search</span>
              <span className="truncate">Search projects, mini projects, and tools...</span>
            </span>
            <kbd className="rounded-sm border border-light-border bg-light-surface-raised px-1.5 py-0.5 font-mono text-[11px] dark:border-dark-border dark:bg-dark-background-elevated">
              ⌘ K
            </kbd>
          </button>

          <div className="flex shrink-0 items-center gap-sm">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-on-surface hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
            >
              <span id="theme-icon" className="material-symbols-outlined text-[18px]">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleMotion}
              aria-pressed={reduceMotion}
              className={`hidden h-9 items-center gap-xs rounded border px-md font-label text-label-md sm:inline-flex ${
                reduceMotion
                  ? 'border-accent-cyan/45 bg-accent-cyan/10 text-[#0B7F8C] dark:text-accent-cyan'
                  : 'border-light-border bg-light-surface text-light-text-secondary hover:text-light-on-surface dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary dark:hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {reduceMotion ? 'motion_photos_off' : 'motion_photos_on'}
              </span>
              <span>{reduceMotion ? 'Reduced' : 'Motion'}</span>
            </button>

            {headerRight ?? (
              <Button variant="primary" size="sm">
                Sign In
              </Button>
            )}

            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded border border-light-border bg-light-surface text-light-on-surface hover:bg-light-surface-raised dark:border-dark-border dark:bg-dark-surface dark:text-dark-on-surface dark:hover:bg-dark-surface-raised"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-light-border bg-light-background-elevated dark:border-dark-border dark:bg-dark-background-elevated">
        <div className="nyrven-container grid gap-2xl py-3xl md:grid-cols-4">
          <div className="space-y-sm">
            <div className="flex items-center gap-sm">
              <img
                src={LOGO_SRC}
                alt="NYRVEN"
                className="h-5 w-auto object-contain dark:invert dark:brightness-200"
              />
              <span className="font-headline text-title-md">Nyrven</span>
            </div>
            <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Production For Everything. An independent space for software, experiments, and useful
              creations.
            </p>
          </div>

          <div className="space-y-sm">
            <p className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Navigation
            </p>
            <ul className="space-y-xs text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              <li>
                <a href="#brand" className="hover:text-light-on-background dark:hover:text-dark-primary">
                  Brand &amp; Tokens
                </a>
              </li>
              <li>
                <a href="#controls" className="hover:text-light-on-background dark:hover:text-dark-primary">
                  Controls &amp; Forms
                </a>
              </li>
              <li>
                <a href="#overlays" className="hover:text-light-on-background dark:hover:text-dark-primary">
                  Overlays &amp; States
                </a>
              </li>
              <li>
                <a href="#shells" className="hover:text-light-on-background dark:hover:text-dark-primary">
                  Layout Shells
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-sm">
            <p className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Studio
            </p>
            <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Independent Software Studio
            </p>
            <p className="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">
              Web · Windows · Android
            </p>
          </div>

          <div className="space-y-sm">
            <p className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              Connect
            </p>
            <p className="text-body-sm text-light-text-muted dark:text-dark-text-muted">
              Links configured in production phase.
            </p>
          </div>
        </div>

        <div className="border-t border-light-border dark:border-dark-border">
          <div className="nyrven-container flex flex-col items-center justify-between gap-sm py-lg text-body-sm text-light-text-muted dark:text-dark-text-muted sm:flex-row">
            <span>© NYRVEN. Foundation &amp; Design System (Phase 1).</span>
            <a href="#top" className="hover:text-light-on-background dark:hover:text-dark-primary">
              Back to top ↑
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
