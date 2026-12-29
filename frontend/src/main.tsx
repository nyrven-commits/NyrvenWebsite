import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';

const PRESERVE_RELOAD_PATHS = ['/verify-email', '/email-verified', '/reset-password', '/wallet/checkout'];

function forceScrollTopInstant() {
  try {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
}

if (typeof window !== 'undefined') {
  try {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const navEntries = window.performance?.getEntriesByType?.('navigation') as
      | PerformanceNavigationTiming[]
      | undefined;
    const isReload =
      navEntries?.[0]?.type === 'reload' ||
      (window.performance as unknown as { navigation?: { type?: number } })?.navigation?.type === 1;

    const currentPath = window.location.pathname;
    const shouldPreserve = PRESERVE_RELOAD_PATHS.some((p) => currentPath.startsWith(p));

    if (!shouldPreserve) {
      if (isReload && (currentPath !== '/' || window.location.hash !== '')) {
        window.history.replaceState(null, '', '/');
      } else if (currentPath === '/' && window.location.hash !== '') {
        window.history.replaceState(null, '', '/');
      }
      forceScrollTopInstant();
    }
  } catch {
    // Ignore history/performance access errors in restricted frames
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
