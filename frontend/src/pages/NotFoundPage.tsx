import { Link } from 'react-router-dom';
import { PublicShell } from '@/layouts';

export function NotFoundPage() {
  return (
    <PublicShell>
      <div className="nyrven-container flex min-h-[60vh] flex-col items-center justify-center gap-lg py-4xl text-center">
        <p className="font-mono text-[12px] uppercase tracking-widest text-accent-cyan">
          Error 404
        </p>
        <h1 className="font-display text-display-lg-mobile md:text-display-xl">Page not found</h1>
        <p className="max-w-md text-body-md text-light-text-secondary dark:text-dark-text-secondary">
          The route you requested does not exist on NYRVEN. Return home or browse the
          documentation.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-sm">
          <Link
            to="/"
            className="nyrven-btn nyrven-primary-btn inline-flex items-center gap-2 rounded-sm px-xl py-sm font-label text-label-md"
          >
            <span className="material-symbols-outlined text-[16px]">home</span>
            <span>Back to Home</span>
          </Link>
          <Link
            to="/docs"
            className="nyrven-btn inline-flex items-center gap-2 rounded-sm border border-light-border bg-light-surface px-xl py-sm font-label text-label-md dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="material-symbols-outlined text-[16px]">menu_book</span>
            <span>Read Docs</span>
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
