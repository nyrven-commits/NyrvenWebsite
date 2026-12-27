/**
 * Runtime HTML patches for the NYRVEN live preview served by `server.js`.
 * Keeps the original exported files under `/refs` untouched while applying
 * owner-requested visual and UX fixes to `/splash` and `/home`.
 */

const HOME_INJECTED_STYLES = `
<style id="nyrven-preview-fixes">
  /* ---------------------------------------------------------------
   * 1. Lightweight GPU-composited Dark / Light Theme Transition
   *    Uses View Transitions API (2 compositor textures, zero per-
   *    element repaint, zero filter animation on images).
   * --------------------------------------------------------------- */
  ::view-transition-old(root),
  ::view-transition-new(root) {
    animation: none;
    mix-blend-mode: normal;
  }
  ::view-transition-old(root) {
    z-index: 1;
  }
  ::view-transition-new(root) {
    z-index: 9999;
  }
  html.theme-vt-fallback,
  html.theme-vt-fallback body {
    transition:
      background-color 220ms cubic-bezier(0.22, 1, 0.36, 1),
      color 220ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  #theme-icon {
    transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  html.theme-icon-spin #theme-icon {
    transform: rotate(180deg) scale(0.88);
  }
  html.reduce-motion #theme-icon,
  html.reduce-motion.theme-vt-fallback,
  html.reduce-motion.theme-vt-fallback body {
    transition: none !important;
  }

  /* ---------------------------------------------------------------
   * 2. Hero Rotating Word — Master Brief §5.1 (Locked Spec)
   *    3000ms total per word:
   *      500ms  entrance  (rainbow gradient + restrained ~100ms glitch)
   *      2000ms stable    (solid #FFFFFF dark / #15171B light, clean)
   *      500ms  exit      (rainbow gradient + restrained ~100ms glitch)
   *    Layout-stable slot reserves space for longest word ("Possibilities").
   * --------------------------------------------------------------- */
  .nyrven-word-slot {
    display: inline-grid;
    align-items: start;
    justify-items: start;
    position: relative;
    vertical-align: top;
    line-height: inherit;
    padding-block: 0.04em;
    margin-block: -0.04em;
  }
  .nyrven-word-sizer,
  .nyrven-word-text {
    grid-area: 1 / 1;
    white-space: nowrap;
  }
  .nyrven-word-sizer {
    visibility: hidden;
    pointer-events: none;
    user-select: none;
  }
  .nyrven-word-text {
    position: relative;
    display: inline-block;
    color: #15171B;
    will-change: transform, opacity;
  }
  html.dark .nyrven-word-text {
    color: #FFFFFF;
  }

  /* Stable state: pure solid ink, zero chromatic shadows or pseudo-elements */
  .nyrven-word-text[data-phase="stable"] {
    background: none;
    -webkit-text-fill-color: currentColor;
    text-shadow: none;
    transform: none;
    opacity: 1;
    will-change: auto;
  }
  .nyrven-word-text::before,
  .nyrven-word-text::after {
    content: none;
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
  }

  @keyframes nyrven-word-rainbow {
    0% { background-position: 0% 50%; }
    100% { background-position: 200% 50%; }
  }

  @keyframes nyrven-word-enter {
    0% {
      opacity: 0.35;
      transform: translate3d(-6px, 0, 0) skewX(-6deg);
      filter: brightness(1.15);
    }
    12% {
      opacity: 1;
      transform: translate3d(4px, -1px, 0) skewX(3deg);
    }
    24% {
      opacity: 0.92;
      transform: translate3d(-3px, 1px, 0) skewX(-2deg);
    }
    36% {
      opacity: 1;
      transform: translate3d(2px, 0, 0) skewX(0deg);
    }
    100% {
      opacity: 1;
      transform: translate3d(0, 0, 0) skewX(0deg);
      filter: none;
    }
  }

  @keyframes nyrven-word-exit {
    0% {
      opacity: 1;
      transform: translate3d(0, 0, 0) skewX(0deg);
    }
    64% {
      opacity: 1;
      transform: translate3d(-2px, 0, 0) skewX(0deg);
    }
    76% {
      opacity: 0.85;
      transform: translate3d(4px, -1px, 0) skewX(4deg);
    }
    88% {
      opacity: 0.55;
      transform: translate3d(-5px, 1px, 0) skewX(-5deg);
    }
    100% {
      opacity: 0.25;
      transform: translate3d(6px, 0, 0) skewX(6deg);
    }
  }

  @keyframes nyrven-glitch-slice-a {
    0% { opacity: 0.85; transform: translate3d(-4px, -1px, 0); clip-path: inset(12% 0 56% 0); }
    35% { opacity: 0.9; transform: translate3d(5px, 1px, 0); clip-path: inset(52% 0 18% 0); }
    70% { opacity: 0.65; transform: translate3d(-2px, 0, 0); clip-path: inset(28% 0 42% 0); }
    100% { opacity: 0; transform: translate3d(0, 0, 0); clip-path: inset(0 0 100% 0); }
  }

  @keyframes nyrven-glitch-slice-b {
    0% { opacity: 0.8; transform: translate3d(4px, 1px, 0); clip-path: inset(60% 0 12% 0); }
    35% { opacity: 0.85; transform: translate3d(-4px, -1px, 0); clip-path: inset(18% 0 54% 0); }
    70% { opacity: 0.6; transform: translate3d(2px, 0, 0); clip-path: inset(46% 0 24% 0); }
    100% { opacity: 0; transform: translate3d(0, 0, 0); clip-path: inset(100% 0 0 0); }
  }

  .nyrven-word-text[data-phase="enter"],
  .nyrven-word-text[data-phase="exit"] {
    background-image: linear-gradient(
      90deg,
      #36D7E8,
      #4F8CFF,
      #9B6BFF,
      #F05AD5,
      #FF4D6D,
      #FF9F43,
      #F6D64A,
      #45D483,
      #36D7E8
    );
    background-size: 200% 100%;
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .nyrven-word-text[data-phase="enter"] {
    animation:
      nyrven-word-enter 500ms cubic-bezier(0.22, 1, 0.36, 1) forwards,
      nyrven-word-rainbow 500ms linear forwards;
  }
  .nyrven-word-text[data-phase="exit"] {
    animation:
      nyrven-word-exit 500ms cubic-bezier(0.4, 0, 1, 1) forwards,
      nyrven-word-rainbow 500ms linear reverse forwards;
  }

  /* Restrained ~110ms chromatic glitch strictly during enter & exit */
  .nyrven-word-text[data-phase="enter"]::before,
  .nyrven-word-text[data-phase="enter"]::after,
  .nyrven-word-text[data-phase="exit"]::before,
  .nyrven-word-text[data-phase="exit"]::after {
    content: attr(data-word);
    -webkit-text-fill-color: initial;
  }
  .nyrven-word-text[data-phase="enter"]::before {
    color: #36D7E8;
    animation: nyrven-glitch-slice-a 120ms steps(2, end) 0ms 1 both;
  }
  .nyrven-word-text[data-phase="enter"]::after {
    color: #FF2F9D;
    animation: nyrven-glitch-slice-b 120ms steps(2, end) 0ms 1 both;
  }
  .nyrven-word-text[data-phase="exit"]::before {
    color: #36D7E8;
    animation: nyrven-glitch-slice-a 115ms steps(2, end) 380ms 1 both;
  }
  .nyrven-word-text[data-phase="exit"]::after {
    color: #FF2F9D;
    animation: nyrven-glitch-slice-b 115ms steps(2, end) 380ms 1 both;
  }

  /* Respect Reduce Motion everywhere */
  html.reduce-motion .nyrven-word-text,
  html.reduce-motion .nyrven-word-text::before,
  html.reduce-motion .nyrven-word-text::after {
    animation: none !important;
    background: none !important;
    -webkit-text-fill-color: currentColor !important;
    transform: none !important;
    filter: none !important;
    opacity: 1 !important;
  }
  html.reduce-motion .nyrven-word-text::before,
  html.reduce-motion .nyrven-word-text::after {
    content: none !important;
  }
  @media (prefers-reduced-motion: reduce) {
    .nyrven-word-text,
    .nyrven-word-text::before,
    .nyrven-word-text::after {
      animation: none !important;
      background: none !important;
      -webkit-text-fill-color: currentColor !important;
      transform: none !important;
      filter: none !important;
      opacity: 1 !important;
    }
    .nyrven-word-text::before,
    .nyrven-word-text::after {
      content: none !important;
    }
  }
  /* ---------------------------------------------------------------
   * 3. Custom Reticle Cursor (replaces native OS cursor on desktop)
   *    Outer 4-corner frame continuously rotates 360deg around center
   *    dot in exactly 6000ms (6s linear infinite) when unlocked.
   *    Stops & aligns to 0deg when locked onto interactive bounds.
   * --------------------------------------------------------------- */
  @keyframes nyrven-reticle-orbit-6s {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  @media (pointer: fine) {
    html.nyrven-custom-cursor:not(.reduce-motion),
    html.nyrven-custom-cursor:not(.reduce-motion) * {
      cursor: none !important;
    }
  }
  .nyrven-reticle-cursor {
    z-index: 99990 !important;
    transition: opacity 140ms ease-out !important;
    will-change: transform, width, height;
  }
  .nyrven-reticle-cursor .nyrven-reticle-frame {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform-origin: center center;
    animation: nyrven-reticle-orbit-6s 6000ms linear infinite;
    will-change: transform;
  }
  .nyrven-reticle-cursor.is-locked .nyrven-reticle-frame {
    animation: none;
    transform: rotate(0deg);
  }
  html.reduce-motion .nyrven-reticle-cursor .nyrven-reticle-frame {
    animation: none !important;
  }
  @media (prefers-reduced-motion: reduce) {
    .nyrven-reticle-cursor .nyrven-reticle-frame {
      animation: none !important;
    }
  }
</style>
`;

const HOME_SPLASH_HANDOFF_STYLES = `
<style id="nyrven-splash-handoff-css">
  /* Solid dark backdrop on frame 0 when arriving from Splash to eliminate white/unstyled flash */
  html.from-splash {
    background-color: #08090B !important;
  }
  html.from-splash body {
    background-color: #08090B !important;
    opacity: 0;
    transition: opacity 640ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity;
  }
  html.from-splash.splash-hero-in body {
    opacity: 1;
  }
  html.from-splash #hero-section .max-w-\\[1240px\\] {
    transform: translate3d(0, 14px, 0) scale(0.992);
    transition: transform 760ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
  }
  html.from-splash.splash-hero-in #hero-section .max-w-\\[1240px\\] {
    transform: translate3d(0, 0, 0) scale(1);
  }
  @media (prefers-reduced-motion: reduce) {
    html.from-splash body {
      transition: opacity 180ms ease-out;
    }
    html.from-splash #hero-section .max-w-\\[1240px\\] {
      transform: none !important;
      transition: none !important;
    }
  }
</style>
`;

const HOME_SPLASH_HANDOFF_HEAD_SCRIPT = `
<script id="nyrven-splash-handoff-head">
  (function () {
    try {
      if (window.sessionStorage.getItem('nyrven_from_splash') === '1') {
        window.sessionStorage.removeItem('nyrven_from_splash');
        document.documentElement.classList.add('from-splash');
        window.addEventListener('DOMContentLoaded', function () {
          var revealed = false;
          function revealHome() {
            if (revealed) return;
            revealed = true;
            requestAnimationFrame(function () {
              requestAnimationFrame(function () {
                document.documentElement.classList.add('splash-hero-in');
                window.setTimeout(function () {
                  document.documentElement.classList.remove('from-splash', 'splash-hero-in');
                }, 820);
              });
            });
          }

          if (document.fonts && document.fonts.ready) {
            Promise.race([
              document.fonts.ready,
              new Promise(function (resolve) { window.setTimeout(resolve, 260); })
            ]).then(revealHome);
          } else {
            window.setTimeout(revealHome, 80);
          }
          // Safety fallback so Home never stays invisible
          window.setTimeout(revealHome, 500);
        });
      }
    } catch (e) {}
  })();
</script>
`;

const SPLASH_INJECTED_STYLES = `
<style id="nyrven-splash-fixes">
  html, body {
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: #08090B;
  }

  main {
    min-height: 100vh !important;
    min-height: 100dvh !important;
    background: #08090B;
    cursor: pointer;
    opacity: 0;
    transition: opacity 480ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity;
  }
  body.splash-ready main {
    opacity: 1;
  }

  /* Smooth staggered entrance for centered brand mark, copy, and progress bar */
  main .relative.z-10 > * {
    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(0.975);
    transition:
      opacity 640ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: opacity, transform;
  }
  main .relative.z-10 > *:nth-child(1) {
    transform: translate3d(0, 12px, 0) scale(0.93);
    transition-delay: 60ms;
  }
  main .relative.z-10 > *:nth-child(2) {
    transition-delay: 170ms;
  }
  main .relative.z-10 > *:nth-child(3) {
    transition-delay: 260ms;
  }

  /* Corner HUD marks & floating rainbow pixels glide in gently */
  main > div:not(.relative) {
    opacity: 0;
    transition: opacity 720ms cubic-bezier(0.22, 1, 0.36, 1) 180ms;
  }

  body.splash-ready main .relative.z-10 > *,
  body.splash-ready main > div:not(.relative) {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }

  /* Subtle floating idle glow behind logo card */
  main .relative.z-10 > *:nth-child(1) {
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.02), 0 24px 64px -24px rgba(54, 215, 232, 0.16);
  }

  /* Smooth synchronized exit: elements drift up & dissolve while backdrop stays solid #08090B */
  body.splash-leaving main .relative.z-10 > * {
    opacity: 0;
    transform: translate3d(0, -10px, 0) scale(0.985);
    transition:
      opacity 460ms cubic-bezier(0.4, 0, 0.2, 1),
      transform 520ms cubic-bezier(0.4, 0, 0.2, 1);
    transition-delay: 0ms !important;
  }
  body.splash-leaving main .relative.z-10 > *:nth-child(3) {
    transition-duration: 340ms;
  }
  body.splash-leaving main .relative.z-10 > *:nth-child(2) {
    transition-delay: 40ms !important;
  }
  body.splash-leaving main .relative.z-10 > *:nth-child(1) {
    transition-delay: 80ms !important;
    transform: translate3d(0, -12px, 0) scale(1.03);
  }
  body.splash-leaving main > div:not(.relative),
  body.splash-leaving .splash-skip-hint {
    opacity: 0 !important;
    transition: opacity 320ms cubic-bezier(0.4, 0, 0.2, 1) !important;
    transition-delay: 0ms !important;
  }

  /* Progress bar glides smoothly from 0% -> 100% synced with splash hold time */
  .splash-bar {
    animation: none !important;
    width: 100% !important;
    transform-origin: left center;
    transform: scaleX(0);
    transition: transform var(--splash-hold-ms, 2000ms) cubic-bezier(0.22, 1, 0.36, 1) 180ms;
    will-change: transform;
  }
  body.splash-ready .splash-bar {
    transform: scaleX(1);
  }
  body.splash-leaving .splash-bar {
    transition-duration: 180ms;
    transition-delay: 0ms;
    transform: scaleX(1);
  }

  .splash-skip-hint {
    position: fixed;
    left: 50%;
    bottom: 28px;
    transform: translateX(-50%);
    z-index: 30;
    border: 0;
    background: transparent;
    color: rgba(165, 170, 180, 0.72);
    font-family: "JetBrains Mono", monospace;
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    cursor: pointer;
    padding: 6px 12px;
    opacity: 0;
    transition: opacity 520ms cubic-bezier(0.22, 1, 0.36, 1) 420ms, color 160ms ease-out;
  }
  body.splash-ready .splash-skip-hint {
    opacity: 1;
  }
  .splash-skip-hint:hover {
    color: #F4F5F7;
  }

  @media (prefers-reduced-motion: reduce) {
    main,
    main .relative.z-10 > *,
    main > div:not(.relative),
    .splash-skip-hint {
      transform: none !important;
      transition: opacity 200ms ease-out !important;
      transition-delay: 0ms !important;
    }
    .splash-bar {
      transform: scaleX(1) !important;
      transition: none !important;
    }
  }
</style>
`;

const SPLASH_INJECTED_SCRIPT = `
<script id="nyrven-splash-redirect">
  (function () {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const HOLD_MS = prefersReduced ? 650 : 2150;
    const EXIT_MS = prefersReduced ? 200 : 540;
    const TARGET = '/home';
    let navigated = false;
    let timer = null;

    document.documentElement.style.setProperty('--splash-hold-ms', Math.max(400, HOLD_MS - 300) + 'ms');

    // Warm up /home in browser cache while splash animates so handoff is instant
    const prefetch = document.createElement('link');
    prefetch.rel = 'prefetch';
    prefetch.href = TARGET;
    prefetch.as = 'document';
    document.head.appendChild(prefetch);

    // Trigger smooth staggered entrance on next painted frame
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.body.classList.add('splash-ready');
      });
    });

    function goHome() {
      if (navigated) return;
      navigated = true;
      clearTimeout(timer);
      try {
        window.sessionStorage.setItem('nyrven_from_splash', '1');
      } catch (e) {}
      document.body.classList.add('splash-leaving');
      window.setTimeout(() => {
        window.location.replace(TARGET);
      }, EXIT_MS);
    }

    const hint = document.createElement('button');
    hint.type = 'button';
    hint.className = 'splash-skip-hint';
    hint.textContent = 'Click anywhere to skip';
    hint.addEventListener('click', (e) => {
      e.stopPropagation();
      goHome();
    });
    document.body.appendChild(hint);

    document.addEventListener('click', goHome);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        goHome();
      }
    });

    timer = window.setTimeout(goHome, HOLD_MS);
  })();
</script>
`;

export function patchHomeHtml(rawHtml) {
  let html = rawHtml;

  // Resolve relative assets (images/image_1.png, etc.) cleanly from /home
  if (!html.includes('<base ')) {
    html = html.replace(
      '<head>',
      `<head>\n  <base href="/refs/public/home/">\n${HOME_SPLASH_HANDOFF_STYLES}\n${HOME_SPLASH_HANDOFF_HEAD_SCRIPT}`
    );
  }

  // 1. Replace heavy 800ms per-element filter transition with lightweight View Transitions API CSS
  const heavyThemeBlockRe =
    /\/\*\s*Smooth Lightweight 800ms Dark \/ Light Theme Transition\s*\*\/[\s\S]*?html\.reduce-motion #theme-icon\s*\{\s*transition:\s*none\s*!important;\s*\}/;
  if (heavyThemeBlockRe.test(html)) {
    html = html.replace(
      heavyThemeBlockRe,
      '/* Theme transition handled by #nyrven-preview-fixes (GPU View Transitions API) */'
    );
  }

  // Inject our clean preview fix styles right before </head>
  html = html.replace('</head>', `${HOME_INJECTED_STYLES}\n</head>`);

  // 2. Fix broken lanyard strap logos (../../uploads/nyrven-logo-85457a.png -> images/image_1.png)
  //    plus a native SVG feColorMatrix filter so the mark renders crisp white in all browsers.
  const strapGradTarget = '</linearGradient>\n              </defs>';
  const strapFilterDef = `</linearGradient>
                <filter id="strap-logo-white" color-interpolation-filters="sRGB">
                  <feColorMatrix type="matrix" values="-1.25 0 0 0 1.25  0 -1.25 0 0 1.25  0 0 -1.25 0 1.25  0 0 0 1 0"></feColorMatrix>
                </filter>
              </defs>`;
  if (html.includes(strapGradTarget)) {
    html = html.replace(strapGradTarget, strapFilterDef);
  } else {
    // Fallback matching flexible whitespace
    html = html.replace(
      /(<linearGradient id="strap-fabric-grad"[\s\S]*?<\/linearGradient>)(\s*<\/defs>)/,
      `$1\n                <filter id="strap-logo-white" color-interpolation-filters="sRGB">\n                  <feColorMatrix type="matrix" values="-1.25 0 0 0 1.25  0 -1.25 0 0 1.25  0 0 -1.25 0 1.25  0 0 0 1 0"></feColorMatrix>\n                </filter>$2`
    );
  }

  html = html.replace(
    /<image href="\.\.\/\.\.\/uploads\/nyrven-logo-85457a\.png" x="-14" y="-8" width="28" height="16" opacity="([^"]+)" style="filter:\s*invert\(1\) brightness\(2\);"><\/image>/g,
    '<image href="images/image_1.png" x="-16" y="-9" width="32" height="18" preserveAspectRatio="xMidYMid meet" opacity="$1" filter="url(#strap-logo-white)"></image>'
  );

  // 3. Upgrade Hero rotating word markup to layout-stable slot reserving "Possibilities"
  html = html.replace(
    '<span id="rotating-word" class="block text-light-on-background dark:text-[#FFFFFF] min-w-[12ch]">Everything</span>',
    `<span class="nyrven-word-slot" aria-live="polite" aria-atomic="true"><span class="nyrven-word-sizer" aria-hidden="true">Possibilities</span><span id="rotating-word" data-word="Everything" data-phase="stable" class="nyrven-word-text">Everything</span></span>`
  );

  // 4. Replace Theme Toggle JS with smooth, lightweight GPU View Transitions API circular reveal
  const themeJsRe =
    /\/\/\s*1\.\s*Theme Toggle[\s\S]*?themeIcon\.textContent\s*=\s*isDark\s*\?\s*'light_mode'\s*:\s*'dark_mode';\s*\}\);/;
  const newThemeJs = `// 1. Theme Toggle (Lightweight GPU View Transitions API circular reveal)
      const themeBtn = document.getElementById('theme-toggle-btn');
      const themeIcon = document.getElementById('theme-icon');
      let themeIconTimer = null;
      let themeFallbackTimer = null;
      let isThemeTransitioning = false;

      themeBtn?.addEventListener('click', (event) => {
        const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const skipAnim = reduceMotion || prefersReduced;

        const applyNextTheme = () => {
          const isDark = root.classList.toggle('dark');
          if (themeIcon) {
            themeIcon.textContent = isDark ? 'light_mode' : 'dark_mode';
          }
        };

        if (skipAnim) {
          applyNextTheme();
          return;
        }

        root.classList.add('theme-icon-spin');
        clearTimeout(themeIconTimer);
        themeIconTimer = setTimeout(() => root.classList.remove('theme-icon-spin'), 290);

        if (typeof document.startViewTransition === 'function' && !isThemeTransitioning) {
          isThemeTransitioning = true;
          const rect = themeBtn.getBoundingClientRect();
          const x = event.clientX > 0 ? event.clientX : rect.left + rect.width / 2;
          const y = event.clientY > 0 ? event.clientY : rect.top + rect.height / 2;
          const endRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
          );

          const transition = document.startViewTransition(applyNextTheme);
          transition.ready
            .then(() => {
              document.documentElement.animate(
                {
                  clipPath: [
                    \`circle(0px at \${x}px \${y}px)\`,
                    \`circle(\${endRadius}px at \${x}px \${y}px)\`
                  ]
                },
                {
                  duration: 380,
                  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                  pseudoElement: '::view-transition-new(root)'
                }
              );
            })
            .catch(() => {});
          transition.finished.finally(() => {
            isThemeTransitioning = false;
          });
          return;
        }

        root.classList.add('theme-vt-fallback');
        clearTimeout(themeFallbackTimer);
        themeFallbackTimer = setTimeout(() => root.classList.remove('theme-vt-fallback'), 240);
        applyNextTheme();
      });`;
  if (themeJsRe.test(html)) {
    html = html.replace(themeJsRe, newThemeJs);
  }

  // 5. Replace instant Hero rotating word switch with locked Master Brief §5.1 cycle
  const rotatingJsRe =
    /\/\/\s*3\.\s*Rotating Hero Word[\s\S]*?\},\s*3000\);/;
  const newRotatingJs = `// 3. Rotating Hero Word (Master Brief §5.1: 500ms enter / 2000ms solid stable / 500ms exit)
      const words = ['Everything', 'Imagination', 'Innovation', 'Creation', 'Possibilities'];
      const rotatingEl = document.getElementById('rotating-word');
      let wordIdx = 0;
      let wordTimer = null;

      function scheduleWordCycle(delayMs, fn) {
        clearTimeout(wordTimer);
        wordTimer = window.setTimeout(fn, delayMs);
      }

      function setRotatingWord(word, phase) {
        if (!rotatingEl) return;
        rotatingEl.textContent = word;
        rotatingEl.setAttribute('data-word', word);
        rotatingEl.setAttribute('data-phase', phase);
      }

      function isWordMotionReduced() {
        return reduceMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      }

      function runStablePhase() {
        if (!rotatingEl) return;
        setRotatingWord(words[wordIdx], 'stable');
        scheduleWordCycle(2000, runExitPhase);
      }

      function runExitPhase() {
        if (!rotatingEl) return;
        if (document.hidden) {
          scheduleWordCycle(600, runExitPhase);
          return;
        }
        if (isWordMotionReduced()) {
          wordIdx = (wordIdx + 1) % words.length;
          setRotatingWord(words[wordIdx], 'stable');
          scheduleWordCycle(3000, runExitPhase);
          return;
        }
        setRotatingWord(words[wordIdx], 'exit');
        scheduleWordCycle(500, runEnterPhase);
      }

      function runEnterPhase() {
        if (!rotatingEl) return;
        wordIdx = (wordIdx + 1) % words.length;
        if (isWordMotionReduced()) {
          setRotatingWord(words[wordIdx], 'stable');
          scheduleWordCycle(3000, runExitPhase);
          return;
        }
        // Reset animation cleanly before starting next word entrance
        rotatingEl.setAttribute('data-phase', 'stable');
        rotatingEl.textContent = words[wordIdx];
        rotatingEl.setAttribute('data-word', words[wordIdx]);
        void rotatingEl.offsetWidth;
        rotatingEl.setAttribute('data-phase', 'enter');
        scheduleWordCycle(500, runStablePhase);
      }

      if (rotatingEl) {
        setRotatingWord(words[0], 'stable');
        scheduleWordCycle(2000, runExitPhase);
      }`;
  if (rotatingJsRe.test(html)) {
    html = html.replace(rotatingJsRe, newRotatingJs);
  }

  // Ensure initial Reduce Motion immediately flattens rotating word phase too
  html = html.replace(
    'if (reduceMotion) revealAllImmediate();',
    "if (reduceMotion) { revealAllImmediate(); rotatingEl?.setAttribute('data-phase', 'stable'); }"
  );

  // 6. Upgrade Camera Focus Reticle Cursor:
  //    - Wrap 4 L-shaped corners in `.nyrven-reticle-frame` so ONLY the frame orbits
  //      360deg around the center dot every 6000ms (6s linear infinite).
  //    - Replace native OS cursor (`cursor: none !important`) on fine pointers when
  //      Reduce Motion is off, and track unlocked pointer 1:1 with zero lag.
  html = html.replace(
    `<div id="nyrven-cursor" aria-hidden="true" class="nyrven-reticle-cursor flex items-center justify-center" style="width: 24px; height: 24px;">
    <span class="reticle-dot w-1.5 h-1.5 rounded-full bg-light-on-surface dark:bg-white shadow-[0_0_6px_rgba(0,0,0,0.45)] dark:shadow-[0_0_6px_rgba(0,0,0,0.8)]"></span>
    <span class="absolute top-0 left-0 w-2 h-2 border-t border-l border-light-on-surface/85 dark:border-white/90"></span>
    <span class="absolute top-0 right-0 w-2 h-2 border-t border-r border-light-on-surface/85 dark:border-white/90"></span>
    <span class="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-light-on-surface/85 dark:border-white/90"></span>
    <span class="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-light-on-surface/85 dark:border-white/90"></span>
  </div>`,
    `<div id="nyrven-cursor" aria-hidden="true" class="nyrven-reticle-cursor flex items-center justify-center" style="width: 26px; height: 26px;">
    <span class="reticle-dot w-1.5 h-1.5 rounded-full bg-light-on-surface dark:bg-white shadow-[0_0_6px_rgba(0,0,0,0.45)] dark:shadow-[0_0_6px_rgba(0,0,0,0.85)]"></span>
    <div class="nyrven-reticle-frame" aria-hidden="true">
      <span class="absolute top-0 left-0 w-2 h-2 border-t border-l border-light-on-surface/90 dark:border-white/90"></span>
      <span class="absolute top-0 right-0 w-2 h-2 border-t border-r border-light-on-surface/90 dark:border-white/90"></span>
      <span class="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-light-on-surface/90 dark:border-white/90"></span>
      <span class="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-light-on-surface/90 dark:border-white/90"></span>
    </div>
  </div>`
  );

  const reticleJsRe =
    /\/\/\s*13\.\s*CAMERA FOCUS RETICLE CURSOR[\s\S]*?(?=\n\s*\/\/\s*14\.\s*SKILLS EXPAND)/;
  const newReticleJs = `// 13. CAMERA FOCUS RETICLE CURSOR (Replaces OS cursor + 6000ms 360deg orbit)
      const reticle = document.getElementById('nyrven-cursor');
      const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
      const prefersReducedCursor = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reticle && finePointer && !prefersReducedCursor) {
        const IDLE_SIZE = 26;
        let curX = -100, curY = -100;
        let targetX = -100, targetY = -100;
        let curW = IDLE_SIZE, curH = IDLE_SIZE;
        let targetW = IDLE_SIZE, targetH = IDLE_SIZE;
        let lockedEl = null;
        let visible = false;

        const syncCursorClass = () => {
          root.classList.toggle('nyrven-custom-cursor', !reduceMotion);
        };
        syncCursorClass();
        motionBtn?.addEventListener('click', syncCursorClass);

        const INTERACTIVE_SEL = 'a, button, [role="button"], .nyrven-btn, .nyrven-primary-btn, .nyrven-interactive-card, [data-component-variant="interactive"]';

        document.addEventListener('pointermove', (e) => {
          if (e.pointerType !== 'mouse' || reduceMotion) {
            if (visible) {
              visible = false;
              reticle.classList.remove('is-visible');
            }
            return;
          }
          if (!visible) {
            visible = true;
            curX = e.clientX;
            curY = e.clientY;
            reticle.classList.add('is-visible');
          }
          const el = e.target instanceof Element ? e.target.closest(INTERACTIVE_SEL) : null;
          if (el && el.id !== 'lanyard-card' && !el.closest('[data-cursor-ignore]')) {
            lockedEl = el;
            const r = el.getBoundingClientRect();
            const pad = 6;
            targetX = r.left + r.width * 0.5;
            targetY = r.top + r.height * 0.5;
            targetW = Math.max(20, r.width + pad * 2);
            targetH = Math.max(20, r.height + pad * 2);
            reticle.classList.add('is-locked');
          } else {
            lockedEl = null;
            targetX = e.clientX;
            targetY = e.clientY;
            targetW = IDLE_SIZE;
            targetH = IDLE_SIZE;
            reticle.classList.remove('is-locked');
          }
        }, { passive: true });

        document.addEventListener('pointerleave', () => {
          visible = false;
          reticle.classList.remove('is-visible');
        });
        window.addEventListener('blur', () => {
          visible = false;
          reticle.classList.remove('is-visible');
        });

        function tickReticle() {
          if (lockedEl && document.body.contains(lockedEl)) {
            const r = lockedEl.getBoundingClientRect();
            const pad = 6;
            targetX = r.left + r.width * 0.5;
            targetY = r.top + r.height * 0.5;
            targetW = Math.max(20, r.width + pad * 2);
            targetH = Math.max(20, r.height + pad * 2);
            curX += (targetX - curX) * 0.28;
            curY += (targetY - curY) * 0.28;
            curW += (targetW - curW) * 0.26;
            curH += (targetH - curH) * 0.26;
          } else {
            // Instant 1:1 tracking when replacing native OS cursor
            curX = targetX;
            curY = targetY;
            curW += (targetW - curW) * 0.34;
            curH += (targetH - curH) * 0.34;
          }

          reticle.style.width = \`\${curW.toFixed(1)}px\`;
          reticle.style.height = \`\${curH.toFixed(1)}px\`;
          reticle.style.transform = \`translate3d(\${(curX - curW * 0.5).toFixed(1)}px, \${(curY - curH * 0.5).toFixed(1)}px, 0)\`;
          requestAnimationFrame(tickReticle);
        }
        requestAnimationFrame(tickReticle);
      }`;
  if (reticleJsRe.test(html)) {
    html = html.replace(reticleJsRe, newReticleJs);
  }

  // 7. Wire owner-provided Support Developer QR codes from /public/assets/aistudio/
  //    - QRIS & PayPal have dark QR modules -> render on crisp white card (#FFFFFF)
  //    - SociaBuzz has white QR modules on transparent bg -> render on dark card (#0B0C0F)
  const SUPPORT_QRS = {
    QRIS: {
      src: '/assets/aistudio/QRIS-NYRVEN%2CFAWNID%2CMakanan.png',
      alt: 'QRIS payment QR code',
      file: 'NYRVEN-QRIS.png',
      bgClass: 'bg-white p-2 border-black/10 dark:border-white/15',
      darkBg: false,
    },
    SociaBuzz: {
      src: '/assets/aistudio/qr-sociabuzz-com-2048px.png',
      alt: 'SociaBuzz support QR code',
      file: 'NYRVEN-SociaBuzz-QR.png',
      bgClass: 'bg-[#0B0C0F] p-2.5 border-black/15 dark:border-white/15',
      darkBg: true,
    },
    PayPal: {
      src: '/assets/aistudio/QR-GET-PAID-PAYPAL.png',
      alt: 'PayPal payment QR code',
      file: 'NYRVEN-PayPal-QR.png',
      bgClass: 'bg-white p-2 border-black/10 dark:border-white/15',
      darkBg: false,
    },
  };

  html = html.replace(
    `<div class="w-44 h-44 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center justify-center gap-sm p-lg shrink-0" role="img" aria-label="QRIS QR code placeholder">
            <span class="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">qr_code_2</span>
            <span data-design-text-token="mono-sm" class="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">QRIS ASSET SLOT</span>
          </div>`,
    `<div class="w-44 h-44 rounded-md ${SUPPORT_QRS.QRIS.bgClass} border flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            <img src="${SUPPORT_QRS.QRIS.src}" alt="${SUPPORT_QRS.QRIS.alt}" loading="lazy" decoding="async" class="w-full h-full object-contain rounded-sm">
          </div>`
  );

  html = html.replace(
    `<div class="w-44 h-44 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center justify-center gap-sm p-lg shrink-0" role="img" aria-label="SociaBuzz QR code placeholder">
            <span class="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">qr_code_2</span>
            <span data-design-text-token="mono-sm" class="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">SOCIABUZZ SLOT</span>
          </div>`,
    `<div class="w-44 h-44 rounded-md ${SUPPORT_QRS.SociaBuzz.bgClass} border flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            <img src="${SUPPORT_QRS.SociaBuzz.src}" alt="${SUPPORT_QRS.SociaBuzz.alt}" loading="lazy" decoding="async" class="w-full h-full object-contain rounded-sm">
          </div>`
  );

  html = html.replace(
    `<div class="w-44 h-44 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center justify-center gap-sm p-lg shrink-0" role="img" aria-label="PayPal QR code placeholder">
            <span class="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">qr_code_2</span>
            <span data-design-text-token="mono-sm" class="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">PAYPAL SLOT</span>
          </div>`,
    `<div class="w-44 h-44 rounded-md ${SUPPORT_QRS.PayPal.bgClass} border flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            <img src="${SUPPORT_QRS.PayPal.src}" alt="${SUPPORT_QRS.PayPal.alt}" loading="lazy" decoding="async" class="w-full h-full object-contain rounded-sm">
          </div>`
  );

  // Replace Support Modal QR placeholder & bottom button with scannable 240x240 QR + real download
  html = html.replace(
    `<div class="w-44 h-44 rounded-md bg-light-background-elevated dark:bg-dark-background-elevated border border-dashed border-light-border-strong dark:border-dark-border-strong flex flex-col items-center justify-center gap-sm p-lg">
        <span class="material-symbols-outlined text-display-lg text-light-text-muted dark:text-dark-text-muted" aria-hidden="true">qr_code_2</span>
        <span id="support-modal-slot" class="font-mono text-mono-sm text-light-text-muted dark:text-dark-text-muted">ASSET SLOT</span>
      </div>
      <button type="button" id="copy-support-link-btn" class="nyrven-primary-btn w-full px-xl py-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
        Copy Support Link
      </button>`,
    `<div id="support-modal-qr-wrap" class="w-60 h-60 rounded-md bg-white p-2.5 border border-black/10 dark:border-white/15 flex items-center justify-center overflow-hidden shadow-md">
        <img id="support-modal-qr-img" src="${SUPPORT_QRS.QRIS.src}" alt="Support QR code" class="w-full h-full object-contain rounded-sm">
      </div>
      <a id="download-support-qr-btn" href="${SUPPORT_QRS.QRIS.src}" download="${SUPPORT_QRS.QRIS.file}" class="nyrven-primary-btn w-full inline-flex items-center justify-center gap-xs px-xl py-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg">
        <span class="material-symbols-outlined text-title-md" aria-hidden="true">download</span>
        <span id="download-support-qr-label">Download QR Code</span>
      </a>`
  );

  const supportJsRe =
    /\/\/\s*17\.\s*DEVELOPER SUPPORT DETAIL MODAL[\s\S]*?(?=\n\s*\}\)\(\);)/;
  const newSupportJs = `// 17. DEVELOPER SUPPORT DETAIL MODAL (Real QR codes + Download)
      const SUPPORT_QR_MAP = ${JSON.stringify(SUPPORT_QRS)};
      let currentSupportMethod = 'QRIS';
      document.querySelectorAll('.support-modal-trigger').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!supportModal) return;
          currentSupportMethod = btn.dataset.supportMethod || 'QRIS';
          const qr = SUPPORT_QR_MAP[currentSupportMethod] || SUPPORT_QR_MAP.QRIS;
          document.getElementById('support-modal-title').textContent = currentSupportMethod;
          document.getElementById('support-modal-region').textContent = btn.dataset.supportRegion || '';
          document.getElementById('support-modal-desc').textContent = btn.dataset.supportDesc || '';

          const qrWrap = document.getElementById('support-modal-qr-wrap');
          const qrImg = document.getElementById('support-modal-qr-img');
          const dlBtn = document.getElementById('download-support-qr-btn');
          const dlLabel = document.getElementById('download-support-qr-label');
          if (qrWrap) {
            qrWrap.className = 'w-60 h-60 rounded-md border flex items-center justify-center overflow-hidden shadow-md ' + (qr.darkBg ? 'bg-[#0B0C0F] p-3 border-white/15' : 'bg-white p-2.5 border-black/10 dark:border-white/15');
          }
          if (qrImg) {
            qrImg.src = qr.src;
            qrImg.alt = qr.alt;
          }
          if (dlBtn) {
            dlBtn.href = qr.src;
            dlBtn.download = qr.file;
          }
          if (dlLabel) {
            dlLabel.textContent = 'Download ' + currentSupportMethod + ' QR';
          }
          supportModal.removeAttribute('hidden');
        });
      });
      document.getElementById('close-support-modal')?.addEventListener('click', () => supportModal?.setAttribute('hidden', ''));
      supportModal?.addEventListener('click', (e) => { if (e.target === supportModal) supportModal.setAttribute('hidden', ''); });
      document.getElementById('download-support-qr-btn')?.addEventListener('click', () => {
        showToast(currentSupportMethod + ' QR download started');
      });`;
  if (supportJsRe.test(html)) {
    html = html.replace(supportJsRe, newSupportJs);
  }

  return html;
}

export function patchSplashHtml(rawHtml) {
  let html = rawHtml;
  if (!html.includes('<base ')) {
    html = html.replace('<head>', '<head>\n  <base href="/refs/system/splash_screen/">');
  }
  html = html.replace('</head>', `${SPLASH_INJECTED_STYLES}\n</head>`);
  html = html.replace('</body>', `${SPLASH_INJECTED_SCRIPT}\n</body>`);
  return html;
}
