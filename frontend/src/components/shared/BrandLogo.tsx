import { useEffect, useState } from 'react';
import { useTheme } from '@/app/ThemeProvider';

/**
 * Dual-theme brand mark component (replaces CSS `dark:invert` workarounds).
 *
 * When dedicated optimized light/dark files are uploaded to `frontend/public/assets/`
 * (PNG, WebP, or SVG), set `HAS_DEDICATED_THEME_ASSETS = true` and adjust paths below.
 * Until then, cleanly falls back to `/assets/nyrven-logo.png` without triggering 404s.
 */
const HAS_DEDICATED_THEME_ASSETS = false;

export const BRAND_LOGO_ASSETS = {
  dark: '/assets/nyrven-logo-dark.png',
  light: '/assets/nyrven-logo-light.png',
  fallback: '/assets/nyrven-logo.png',
} as const;

export interface BrandLogoProps {
  variant?: 'auto' | 'dark' | 'light';
  alt?: string;
  className?: string;
}

export function BrandLogo({ variant = 'auto', alt = 'NYRVEN', className = 'h-6 w-auto object-contain' }: BrandLogoProps) {
  const { theme } = useTheme();
  const effectiveVariant = variant === 'auto' ? theme : variant;
  const preferredSrc = HAS_DEDICATED_THEME_ASSETS
    ? BRAND_LOGO_ASSETS[effectiveVariant]
    : BRAND_LOGO_ASSETS.fallback;

  const [src, setSrc] = useState<string>(preferredSrc);

  useEffect(() => {
    setSrc(preferredSrc);
  }, [preferredSrc]);

  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onError={() => {
        if (src !== BRAND_LOGO_ASSETS.fallback) {
          setSrc(BRAND_LOGO_ASSETS.fallback);
        }
      }}
      className={className}
    />
  );
}
