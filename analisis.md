# NYRVEN — Initial Project Discovery & Technical Architecture Analysis

> Project tagline: **"Production For Everything."**
> Source repository: `nyrven-commits/NyrvenWebsite`
> Analysis type: Read-only discovery (no application source code generated or restructured).

---

## CRITICAL NOTICE: Missing Authoritative Documents

Three requested source documents do **not** exist in the repository:

- `docs/NYRVEN_MASTER_BRIEF.md` — **Missing** (no `docs/` directory is present in the repository).
- `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` — **Missing**.
- `refs/README.md` — **Missing**.

All findings below are grounded strictly in the **actual repository files** (`refs/manifest.json`, all 45 `refs/**/code.html` files, inspected `screen.png` screenshots, `struktur_folder.md`, `sort_nyrven_refs.py`, `Path_Structure_Trees_Generator.py`, and `README.md`). No missing Master Brief content or business rules have been fabricated. Any detail not explicitly verifiable from the Stitch references is marked **Requires Owner Confirmation**, **Not Configured**, or **Not Available**.

---

## A. Project Understanding

**NYRVEN** (*"Production For Everything."*) is an independent personal software studio and digital product platform combining:

1. **Public studio showcase**: Home landing page, About, FAQ, Documentation, Changelog, Legal pages (Terms of Service, Privacy Policy, License), and Report a Bug.
2. **Software catalogue**: Selected Projects (desktop/web/Android apps with detail pages) and Mini Projects (lightweight experiments/utilities with detail pages).
3. **Useful Tools catalogue**: Browser-based utilities organized by category (Image, Document & PDF, Video & Audio, Developer & Text) with credit-based execution pricing. *(Only the Home catalogue cards exist in `refs/`; individual tool execution workspaces are not exported.)*
4. **Account & Authentication system**: Sign In (email/password + Google), Create Account, Verify Email (OTP), Email Verified, Forgot/Reset Password, Account Status (suspended), and Account Banned.
5. **User Workspace, Wallet, Credits, Payments & Rank**: Profile (with announcements and activity), My Wallet (dual balance: **Daily Credits** refill-to-cap + permanent **Purchased Credits**, consumed Daily first), Buy Credits (preset bundles + custom amount), QRIS Checkout, and Rank & Progression (9 public XP tiers + separate Level 10 system roles for Admin/Moderator).
6. **Admin Control Center**: Mandatory multi-step **Admin Access Verification** gate (email check → status/role eligibility → OTP verification → result) protecting an extensive operational suite covering Overview, Analytics & Reports, Projects, Mini Projects, Useful Tools & Pricing, Changelog, Announcements, User Management, User Detail/Moderation Drawer, Role & Permission Editor, Rank & Tier Configuration, Credit Package & Custom Pricing Settings, Daily Reset Queue & Cohort Monitor, Wallet Credit Grant/Deduct Dialog, QRIS Transactions & Reconciliation, Webhook Event Log, Tool Operation Monitoring, Audit Log Viewer, and System Settings.

Because `docs/NYRVEN_MASTER_BRIEF.md` and `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` are absent, authoritative rationale, final security thresholds, exact Section 29 Worker deployment details, and approved production business rules **cannot be verified until those documents are supplied**.

---

## B. Repository Inventory

**Actual Root Structure** (excluding `node_modules/`, `.git/`, `.aistudio/`):

| Path | Origin / Purpose |
| --- | --- |
| `refs/` | Exported Google Stitch UI references (**45** page directories across 4 top-level categories: `public` = 11, `user` = 13, `admin` = 20, `system` = 1) |
| `refs/manifest.json` | Complete machine-readable index of all 45 pages (generated `2026-12-27T09:52:56.336028+00:00`) |
| `README.md` | Contains only `# NyrvenWebsite` (1 line) |
| `struktur_folder.md` | Auto-generated directory snapshot of the original Windows source folder (`D:\PROJECT SOFTWARE\NYRVEN PROJECT\Nyrven Web`) prior to organizing `refs/` |
| `sort_nyrven_refs.py` | Python script that organized flat `nyrven_*_desktop/` folders into `refs/{public,user,admin,system}/...` and generated `refs/manifest.json` (and intended to generate `refs/README.md`) |
| `Path_Structure_Trees_Generator.py` | Python script that generated `struktur_folder.md` |
| `.gitignore` | Git ignore file |
| `package.json`, `bun.lock`, `metadata.json`, `index.html`, `server.js` | **Added during the prior AI Studio import-migration step** solely to boot a local static design-reference viewer on port 3000 (`server.js` is an Express viewer with legacy `*Desktop.html` redirects — **not** NYRVEN's production backend) |

**Missing Expected Resources:**

- `docs/NYRVEN_MASTER_BRIEF.md` — **Not Available**
- `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` — **Not Available**
- `refs/README.md` — **Not Available**
- Any production frontend source (`frontend/` or `src/`), Worker backend (`workers/`), `wrangler.toml`, `.env.example`, or database schema — **Not Available**

**Supporting Image Assets:**

- All **25** `images/image_1.png` files across `public/`, `user/`, and `admin/access/` are **byte-identical** (`393,653 bytes` each) — the NYRVEN brand mark.
- **0** `images/` files exist inside the other 19 `admin/` directories or inside `system/splash_screen/`.
- Every `refs/**/code.html` also embeds 1–3 inline `data:image/` base64 assets (e.g., ID card graphics, previews, brand imagery).
- All 45 manifest entries have valid `code.html` and `screen.png` files on disk (`0` missing manifest targets, `0` unindexed `code.html` directories).

---

## C. Stitch Page Inventory (45 Pages)

All 45 directories contain `code.html` and `screen.png`. Legacy internal links in `code.html` point to flat relative filenames (e.g., `../home-desktop/HomeDesktop.html`). Many screens also contain embedded `PROTOTYPE STATE` / `PLAY MODE INSPECTOR` bars used purely to preview UI states during design review — these must be stripped from production UI.

### 1. Public Website (9 pages)

| Page ID | Path under `refs/` | `images/image_1.png` | Role & Key Regions |
| --- | --- | --- | --- |
| `home` | `public/home/` | Yes | Primary visual reference (`1,299 KB`). Hero (*"Production For Everything"* + interactive 3D lanyard ID card + date/location), Powered By strip, README/tabbed code terminal block, About summary, Selected Projects grid, Mini Projects list, Useful Tools filterable catalogue (`42` tools label in screenshot), What I Work With capabilities grid, Across Windows & Android showcase, Stack Behind the Work filterable matrix, Support Independent Development (`QRIS`, `SociaBuzz`, `PayPal` placeholder slots), CTA, footer. |
| `about` | `public/pages/about/` | Yes | Studio story (*Turning Ideas Into Working Systems*), Areas of Interest, How Ideas Become Reality, Across Windows & Android, Explore NYRVEN CTA. |
| `faq` | `public/pages/faq/` | Yes | Searchable accordion FAQ grouped into General, Projects, Useful Tools, Accounts & Credits, Privacy & Processing; empty search state. |
| `documentation` | `public/documentation/` | Yes | Docs layout with Welcome, Explore Projects, Discover Mini Projects, Useful Tools, Understanding Status Labels, Privacy & File Processing, Support NYRVEN, Changelog links. |
| `changelog` | `public/content/changelog/` | Yes | Public release timeline (*"What's Changing"*), latest highlight, filter/empty/no-match states, link to Report Bug. |
| `terms_of_service` | `public/legal/terms_of_service/` | Yes | Structured legal document with sticky *On This Page* TOC (Introduction, Definitions, Eligibility & Accounts, Projects/Mini Projects, Useful Tools & Processing, etc.). |
| `privacy_policy` | `public/legal/privacy_policy/` | Yes | Structured privacy policy with *On This Page* TOC (Introduction, Data Collected, Use of Info, Cookies & Sessions, Guest Sessions & Abuse Prevention, etc.). |
| `license` | `public/legal/license/` | Yes | NYRVEN EULA & Copyright Protection, licensing by category, License Information Registry, full EULA text, redistribution notice. |
| `report_bug` | `public/support/report_bug/` | Yes | Bug submission form (Reporter Information, Where & What, What Happened, Diagnostics & Screenshot upload), success & failure states. |

### 2. Projects and Mini Projects (2 pages)

| Page ID | Path under `refs/` | `images/image_1.png` | Role & Key Regions |
| --- | --- | --- | --- |
| `project_detail` | `public/projects/project_detail/` | Yes | Representative project detail (`Nyrven Studio Core`): showcase header, overview/purpose, problems addressed, features & functionality, tech stack, installation & usage. |
| `mini_project_detail` | `public/mini_projects/mini_project_detail/` | Yes | Representative mini project detail (`Pixel Grid Snippets`): why it exists, how to use, related More Mini Projects grid. |

### 3. Useful Tools (0 dedicated workspace pages)

- **Catalogue only**: Rendered as a section inside `public/home/` (filterable by category + search, showing cards such as Image Converter, Image Compressor, Image Resizer, Image Cropper, Image Rotator, Image to PDF, Image Enhancer, Background Remover, Color Palette Extractor).
- **Missing**: No standalone Stitch `code.html` / `screen.png` workspace references exist for individual tool execution flows.

### 4. Authentication and Account (8 pages)

| Page ID | Path under `refs/` | `images/image_1.png` | Role & Key Regions |
| --- | --- | --- | --- |
| `sign_in` | `user/auth/sign_in/` | Yes | Split editorial auth shell: workspace summary left, sign-in card right (email, password w/ toggle, remember me, Forgot password, Google OAuth button, Create Account link). Prototype state bar previews Default, Invalid Creds, Loading, Success, Temp Failure, Suspended, Banned. |
| `create_account` | `user/auth/create_account/` | Yes | Registration form in split auth shell with links to Terms, Privacy Policy, Sign In, and Verify Email. |
| `verify_email` | `user/auth/verify_email/` | Yes | Email OTP verification step; links to Verify Success, Sign In, Create Account. |
| `email_verified` | `user/auth/email_verified/` | Yes | Confirmation screen after successful email verification; links back to Home. |
| `forgot_password` | `user/auth/forgot_password/` | Yes | Password reset request form; links to Reset Password and Sign In. |
| `reset_password` | `user/auth/reset_password/` | Yes | New password form; links to Forgot Password and Sign In. |
| `account_status` | `user/account/account_status/` | Yes | Restricted/temporarily suspended account status screen with links to Home, Sign In, Report Bug, Terms. |
| `account_banned` | `user/account/account_banned/` | Yes | Permanently banned account screen with policy/support links. |

### 5. User Profile, Wallet, Credits, Payments, and Rank (5 pages)

| Page ID | Path under `refs/` | `images/image_1.png` | Role & Key Regions |
| --- | --- | --- | --- |
| `profile` | `user/profile/profile/` | Yes | Account overview (`Alya Rahman` sample): identity card w/ edit profile & bio, Your Progress (XP bar), Credit Overview (Daily vs Purchased), Your Activity stats, Recent Announcements, Recent Tool Activity, Recent Purchases, Account & Security menu, Need Help card. Includes 10-state prototype bar. |
| `my_wallet` | `user/wallet/my_wallet/` | Yes | Dual-balance dashboard: Spendable Total, Daily Credits (refill-to-cap countdown + cohort), Purchased Credits (permanent), Credit Usage Summary bar chart (7/30/90/All), Tool Cost Preview pre-flight calculator, filterable Recent Credit Ledger. Includes 9-state prototype bar. |
| `buy_credits` | `user/wallet/buy_credits/` | Yes | Preset Credit Packages (Starter, Basic, Plus, Pro) + Custom Credits calculator, sticky Purchase Summary panel, Purchase History invoice table, Guest Sign-In Required state. |
| `qris_checkout` | `user/payments/qris_checkout/` | Yes | Scan-to-Pay QRIS view with countdown timer, download PNG action, *"I've Completed Payment"* check, order breakdown, supported Indonesian e-wallets/banks note. Includes 8-state checkout bar (Preparing, Ready, Waiting, Success, Expired, Failed, Rate Limited, Network Interruption). |
| `rank_progression` | `user/progression/rank_progression/` | Yes | Active tier banner, progress bar to next level, 9-tier Public Progression Ladder (Starter → Pioneer), Tier Benefits capacity comparison + Refill-to-Cap explainer, How to Earn XP (tool ops + verified purchases), filterable XP Activity ledger, separate Level 10 Special System Roles section (Admin/Moderator). |

### 6. Admin Control Center (20 pages)

**Access Gate (1 page — uses public/user shell, not admin sidebar shell):**

- `access_verification` (`admin/access/access_verification/`, `images/image_1.png` present) — 4-stage mandatory gate: **1. Check Email → 2. Check Status → 3. Verification (OTP) → 4. Result**. Prototype inspector covers 16 states (checking, unverified, eligible admin/moderator, unauthorized, suspended/banned, OTP input, invalid/expired, rate-limited, delivery failure, success, denied, session expired).

**Admin Sidebar Shell (19 pages — no `images/` subfolder):**

*Dashboard (2)*

- `control_center_overview` (`admin/dashboard/control_center_overview/`) — Primary admin landing hub: date-range KPIs (Total Paid, Completed Orders, AOV, Pending Orders), Financial & Credit Accounting (separated Gross/Fees/Net/Refunds/Credits Sold/Consumed), Revenue Analytics area chart, User & Active counts, Top Tool Usage, Credit Consumption (Daily vs Purchased), Daily Reset Queue snapshot, QRIS Payments summary, Webhook Health, Tool Operation Monitoring, Recent Admin Activity, Attention & System Status. Includes 10-state Play Mode Inspector.
- `analytics_reports` (`admin/dashboard/analytics_reports/`) — Detailed Revenue Analytics, Payment & Credit Summary, User Analytics, Tool Usage, restricted & empty states.

*Content Management (4)*

- `projects_management` (`admin/content/projects_management/`) — CRUD management, editor drawer/sections (Identity, Overview & Purpose, How It Works), status publishing, session-expired/permission/empty/error states. Links to `project_detail`.
- `mini_projects_management` (`admin/content/mini_projects_management/`) — CRUD management (Identity, Purpose, Functions), links to `mini_project_detail`.
- `changelog_management` (`admin/content/changelog_management/`) — Release entry CRUD, script prompt helper, public preview, links to `audit_log_viewer`.
- `announcement_management` (`admin/content/announcement_management/`) — Event-triggered & broadcast announcements (Daily Reset, Successful Purchase, Rank Progression, Account Activity, Maintenance Notice) + delivery status & confirm modal.

*Users & Access (4)*

- `user_management` (`admin/users/user_management/`) — Paginated user directory with KPI cards, multi-filter (role, tier, status, email verified, joined, activity), bulk selection/status confirm dialogs, suspend/ban confirmation, CSV export, privacy guard notice. Opens `user_detail_moderation_drawer`.
- `user_detail_moderation_drawer` (`admin/users/user_detail_moderation_drawer/`) — Slide-over drawer reference (overlaid on User Management) for inspecting and moderating a specific user (query param `?user=...`).
- `role_permission_editor` (`admin/users/role_permission_editor/`) — Role metadata, custom role creation, permission matrix, governance summary, assigned members, *Simulated Admin Sidebar* preview, recent role changes.
- `rank_tier_configuration` (`admin/users/rank_tier_configuration/`) — Fixed 9 public progression tiers, separate Special System Tier (Level 10), XP rules (successful ops, daily XP cap, diminishing returns, verified purchase XP).

*Credits & Rank Operations (3)*

- `credit_package_custom_pricing_settings` (`admin/credits/credit_package_custom_pricing_settings/`) — Preset packages, custom purchase config, customer Buy Credits preview, before/after diff, version history, pricing audit log.
- `daily_reset_queue_cohort_monitor` (`admin/credits/daily_reset_queue_cohort_monitor/`) — Staggered cohort queue monitor, failed/incomplete reset jobs, immutable historical reset cycles.
- `wallet_credit_grant_deduct_dialog` (`admin/credits/wallet_credit_grant_deduct_dialog/`) — Dialog reference (overlaid on User Management) for audited manual credit grants/deductions.

*Payments (2)*

- `qris_transactions_payment_reconciliation` (`admin/payments/qris_transactions_payment_reconciliation/`) — All Transactions table, Payment Reconciliation workflow, Reconciliation History, order detail views.
- `webhook_event_log` (`admin/payments/webhook_event_log/`) — Incoming webhook event table with redacted signing keys/payloads, retry/failure tracking, restricted state.

*Tools (2)*

- `useful_tools_pricing` (`admin/tools/useful_tools_pricing/`) — Tool catalogue config, credit pricing, workspace pattern/schema, processing method, configuration audit history.
- `tool_operation_monitoring` (`admin/tools/tool_operation_monitoring/`) — Live/recent tool job processing queue, statuses, failures, restricted state.

*System (2)*

- `audit_log_viewer` (`admin/system/audit_log_viewer/`) — Immutable audit activity overview, filters, custom date range, event detail drawer (e.g., Credit Package Updated), restricted state.
- `system_settings` (`admin/system/system_settings/`) — General config, Authentication & OTP settings (e.g., OTP expiry), Email Delivery, confirmation modal; links across Admin modules.

**Admin Workflow Dependencies & Permission Boundaries:**

- All 19 Admin Control Center views sit behind `access_verification`.
- `user_detail_moderation_drawer` and `wallet_credit_grant_deduct_dialog` are **overlay components/dialogs** launched from `user_management` (not standalone primary sidebar routes).
- Every admin view explicitly encodes three access states: *Session Expired*, *Permission Denied / Restricted*, and *Authorized* (with *Admin* vs *Moderator* reduced-scope variants).
- Privileged mutations (credit adjustments, role edits, pricing edits, suspensions/bans, system settings, announcement publishes) link directly to `audit_log_viewer`.

**Admin Sidebar Links Missing Dedicated Stitch Pages:**

- **Risk & Abuse Review** (visible in sidebar of `control_center_overview` and `user_management`).
- **Email / OTP Delivery Logs** (visible in sidebar of `control_center_overview`).

### 7. System and Shared UI (1 page)

| Page ID | Path under `refs/` | `images/image_1.png` | Role & Key Regions |
| --- | --- | --- | --- |
| `splash_screen` | `system/splash_screen/` | **Missing** | Full-screen dark grid boot screen (`SYS.BOOT // NYRVEN.STUDIO`, `REV 2026.12`, `"Production For Everything."`, loading progress bar, `ENV: PRODUCTION_FOR_EVERYTHING`, `IDN · 07:00 WIB`). Logo image is **broken** in `screen.png` because no image file is present in its folder. |

---

## D. Design System (Extracted from `refs/`)

All **45** `code.html` files share an **identical** `5,052`-character Tailwind config, Google Fonts, and interaction language.

### Color Tokens

- **Dark Theme (default, `class="dark"`):**
  - Background: `#08090B` | Elevated: `#0D0F12` | Surface: `#111419` | Surface Raised: `#171B21`
  - Primary: `#FFFFFF` (on `#08090B`) | Secondary: `#171B21` (on `#F4F5F7`)
  - Borders: `#252A32` | Strong Border: `#343B46`
  - Text: `#F4F5F7` | Secondary: `#A5AAB4` | Muted: `#7E8692`
- **Light Theme:**
  - Background: `#F5F6F8` | Elevated: `#ECEEF2` | Surface: `#FFFFFF` | Surface Raised: `#F8F9FB`
  - Primary: `#15171B` (on `#FFFFFF`) | Secondary: `#ECEEF2`
  - Borders: `#E0E3E8` | Strong Border: `#C5CBD4`
  - Text: `#15171B` | Secondary: `#5F6672` | Muted: `#6B7280`
- **Accents & Spectral Palette:**
  - Cyan `#36D7E8`, Magenta `#FF2F9D`, Purple `#8B65FF`
  - Spectral: Red `#FF4D6D`, Orange `#FF9F43`, Yellow `#F6D64A`, Green `#45D483`, Cyan `#36D7E8`, Blue `#4F8CFF`, Purple `#9B6BFF`, Magenta `#F05AD5`
  - Semantic: Success `#45D483`, Warning `#F6D64A`, Error `#FF4D6D` (all with `#08090B` foreground)

### Typography & Fonts

- **Display / Headline:** `"Space Grotesk"` (600, 700)
  - `display-xl`: `64px / 68px`, `-1.5px`, 700 (mobile `32px / 36px`)
  - `display-lg`: `48px / 52px`, `-1px`, 700 (mobile `30px / 34px`)
  - `headline-lg`: `36px / 42px`, `-0.75px`, 600 (mobile `26px / 32px`)
  - `headline-md`: `24px / 30px`, `-0.3px`, 600
- **Body / UI / Labels:** `"Inter"` (400, 500, 600) — `title-lg` 20px, `title-md` 16px, `body-lg` 17px, `body-md` 15px, `body-sm` 13px, `label-lg` 14px, `label-md` 12px, `label-sm` 12px
- **Monospace / Telemetry / IDs / Timestamps:** `"JetBrains Mono"` (400, 500) — `mono-md` 14px, `mono-sm` 12px
- **Icons:** `Material Symbols Outlined` (`wght,FILL@100..700,0..1`)

### Spacing, Radii & Layout Conventions

- **Spacing tokens:** `xs` 4px, `sm` 8px, `md` 12px, `lg` 16px, `xl` 24px, `2xl` 32px, `3xl` 48px, `4xl` 64px, `5xl` 96px
- **Border Radius:** `sm` 6px, `DEFAULT` 10px, `md` 12px, `lg` 16px, `xl` 20px, `full` 9999px
- **Container widths:** Public & User desktop shell uses `max-w-[1240px]` centered container. Admin shell uses full-width layout with fixed/collapsible left sidebar + scrollable main workspace + top utility header.
- **Reusable Page Shells:**
  1. **Public / User Shell:** Sticky topbar (NYRVEN mark, `⌘ K` search input, theme toggle, Motion toggle, credit balance chip, notification bell, avatar/account menu or Sign In, menu drawer button) + main content + 4-column footer.
  2. **Split Auth Shell:** Two-column layout (editorial brand context left, focused auth card right) with minimal header/footer.
  3. **Admin Control Center Shell:** Top bar (back button, NYRVEN mark, `ADMIN CONTROL CENTER` badge, active role pill, notifications, theme, motion, account menu) + grouped left sidebar (`OVERVIEW`, `CONTENT MANAGEMENT`, `USERS & ACCESS`, `CREDITS & RANK`, `ENGAGEMENT`, `PAYMENTS`, `MONITORING`, `SYSTEM`, collapsible footer gate badge).
  4. **System Splash Shell:** Full-viewport dark grid canvas with monospace corner telemetry.

### Signature Interactive Patterns

- **Rainbow Gradient Border Button (`.nyrven-btn`, `.nyrven-primary-btn`):** Conic-gradient spinning rainbow border (`#36D7E8 → #4F8CFF → #9B6BFF → #F05AD5 → #FF4D6D → #FF9F43 → #F6D64A → #45D483`) using CSS `@property --nyrven-angle` (`2.4s linear infinite`) on hover, darkening button surface to `#141414` with scale `0.96` on press.
- **Camera Focus Reticle Cursor (`.nyrven-reticle-cursor`):** Fixed `pointer-events: none` reticle (`z-index: 60`) that tracks pointer and locks onto interactive targets (hiding `.reticle-dot` when `.is-locked`), plus subtle `.card-reticle-corner` indicators on the 3D lanyard card. Automatically disabled on coarse pointers (`@media (pointer: coarse)`) and when `html.reduce-motion` is active.
- **Dark / Light Theme Transition:** Toggled via `html.dark` class with an `800ms cubic-bezier(0.22, 1, 0.36, 1)` color/border/bg transition and rotating theme icon; bypassed under `html.reduce-motion`.
- **Reduce Motion Behavior (`html.reduce-motion`):** Disables smooth scrolling, button border spin animation, custom reticle cursor, popover transitions, and theme color transitions.
- **Scroll Entrance System:** `.reveal-section` / `.reveal-stagger` (`nyrvenRevealUp`, 420–480ms, 55ms child stagger).
- **Dialogs, Drawers, Popovers & Toasts:** `.nyrven-popover` with `data-open="true|false"` spring entrance, slide-over drawers (navigation menu, user moderation), centered confirmation dialogs, and toast notifications.
- **Consistent UI States:** Every module specifies populated, loading (skeleton), empty, no-search-match, error/network failure, rate-limited, restricted/permission-denied, and session-expired views.
- **Known Visual Defect in Export:** In several dark-mode `screen.png` captures (`sign_in`, `my_wallet`, `buy_credits`, `qris_checkout`, `profile`, `rank_progression`, `access_verification`, `user_management`), the `images/image_1.png` logo appears nearly invisible because the static PNG export did not apply the dark inversion filter cleanly in screenshots (the HTML applies `dark:invert dark:brightness-200`). Verify the actual transparent PNG logo asset for both themes before shipping.

---

## E. Proposed Route Map

*Proposed hierarchy derived from `refs/` and internal hrefs — final URL conventions require owner confirmation:*

- **System:** `/` (splash/gate or direct to Home — *requires owner confirmation on splash frequency*)
- **Public:**
  - `/` (Home), `/about`, `/faq`, `/docs`, `/changelog`, `/report-bug`
  - `/terms`, `/privacy`, `/license`
  - `/projects/:slug`, `/mini-projects/:slug`
  - `/tools` & `/tools/:toolSlug` *(workspaces missing from `refs/`)*
- **Auth & Account:**
  - `/login`, `/register`, `/verify-email`, `/email-verified`, `/forgot-password`, `/reset-password`
  - `/account/status`, `/account/banned`
- **Authenticated User:**
  - `/profile` (with `#recent-announcements` section or `/announcements`)
  - `/wallet`, `/credits/buy`, `/checkout/qris/:orderId`, `/rank`
- **Admin Control Center** *(all gated behind `/admin/verify`)*:
  - `/admin/verify`
  - `/admin` (Overview), `/admin/analytics`
  - `/admin/projects`, `/admin/mini-projects`, `/admin/tools`, `/admin/changelog`, `/admin/announcements`
  - `/admin/users` (hosts `user_detail_moderation_drawer` & `wallet_credit_grant_deduct_dialog` overlays), `/admin/roles`, `/admin/risk` *(page missing in `refs/`)*
  - `/admin/pricing`, `/admin/ranks`, `/admin/resets`
  - `/admin/payments`, `/admin/webhooks`
  - `/admin/tool-runs`, `/admin/audit`, `/admin/delivery-logs` *(page missing in `refs/`)*, `/admin/settings`

---

## F. Frontend Architecture (Preferred: React + TypeScript/TSX + Tailwind CSS)

1. **Why this stack fits NYRVEN:**
   - All 45 Stitch screens already use **exact Tailwind CSS utility classes and semantic tokens**, so porting the config directly into Tailwind CSS preserves visual fidelity with minimal translation loss.
   - Repeated chrome (topbar, footer, `⌘ K` search, theme/motion toggles, reticle cursor, rainbow buttons, modals/drawers, admin sidebar, state banners) maps cleanly to reusable React + TSX components.
2. **Additional Library Evaluation (minimal, only where justified):**
   - **Client router** (e.g., `react-router-dom`): Necessary because NYRVEN has 40+ distinct routes, nested layouts (Public/User vs Split Auth vs Admin), route params (`:slug`, `:orderId`), and protected route guards (`auth`, `verified`, `admin-verified`, `permission`).
   - **No Next.js required**: The backend is mandated to be **Cloudflare Workers** (separate API), so a static/SPA React + Vite build keeps frontend and Worker API cleanly decoupled and avoids unused SSR complexity.
   - **Charting library** (optional, e.g., Recharts/lightweight SVG): Only for `my_wallet` usage bars and `control_center_overview` / `analytics_reports` charts; simple SVG charts can also match the exact Stitch visuals without bloat.
   - **Schema validation** (e.g., Zod, shared types/schemas between frontend and Worker): Optional, helpful for consistent form & request validation.
   - **Firebase JS SDK**: Needed solely on the client for Firebase Authentication sign-in/session tokens sent via `Authorization: Bearer <idToken>` to the Cloudflare Worker.
3. **Recommended Organization (`frontend/src/`):**
   - `app/` — Router, auth/theme/motion/reticle providers, error boundaries
   - `layouts/` — `PublicShell`, `AuthSplitShell`, `AdminShell`, `SplashShell`
   - `components/ui/` — `NyrvenButton`, `Card`, `Badge`, `Table`, `Dialog`, `Drawer`, `Popover`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`, `RestrictedState`, `ReticleCursor`
   - `components/shared/` — `Topbar`, `GlobalSearchModal`, `Footer`, `ThemeToggle`, `MotionToggle`, `CreditPill`, `AnnouncementsPopover`
   - `features/` — Domain modules (`auth`, `wallet`, `payments`, `rank`, `projects`, `tools`, `admin/*`) containing typed API hooks, forms, and sub-components
   - `pages/` — Thin route-level compositions assembling layouts + feature modules
   - `services/` — Typed HTTPS API client pointing at the Cloudflare Worker base URL (`VITE_API_BASE_URL`) + Firebase client auth bootstrap
   - `styles/` — Global Tailwind CSS + ported NYRVEN design tokens, `.nyrven-btn`, `.nyrven-reticle-cursor`, theme transition, and `reduce-motion` rules
   - `types/` — Shared DTOs and UI state types
4. **State & Accessibility Strategy:**
   - **Local/UI state**: Theme (`dark`/`light`), Reduce Motion preference (persisted in `localStorage`, defaulting to `prefers-reduced-motion`), drawer/dialog/search modal visibility.
   - **Server state**: Auth/session, wallet balances, ledger, purchases, rank, announcements, admin telemetry — always fetched from Cloudflare Workers, never trusted from client cache.
   - **Accessibility**: Keyboard navigation (`⌘ K`, Escape to close modals/drawers, focus traps), `aria-current="page"`, semantic headings, `prefers-reduced-motion` parity, contrast checking in Light Mode, pointer-coarse disabling of reticle cursor.
   - **Responsive Strategy**: Preserve approved desktop layout (`max-w-[1240px]` and fixed admin sidebar) first, then add clean responsive breakpoints for tablet/mobile (collapsible sidebars, stacked auth split, horizontal-scroll data tables).

---

## G. Cloudflare Workers Architecture (Mandatory Production Backend)

**Strict Separation:**

- **Production API Host:** **Cloudflare Workers** (TypeScript, module syntax `export default { async fetch(request, env, ctx) }`).
- **Environment Configuration:** Non-secret values in `wrangler.toml` `[vars]` (allowed CORS origins, environment name, reset/cohort config flags, Firebase project ID); private credentials in **Worker Secrets** (`wrangler secret put`) — never committed or exposed to browser code.
- **Explicit Restriction:** The temporary Express `server.js` added during the GitHub import migration **is strictly a local preview wrapper for viewing `refs/`** and **must not** become NYRVEN's production backend. No Express/Cloud Run backend replacement is proposed.
- **Database Boundary:** Cloudflare Workers is compute, not a database. **Persistent storage provider is NOT selected here** and remains an explicit owner decision.

### Proposed Worker API Domain Inventory

*(Proposed design — exact routes, schemas, and thresholds require the missing Master Brief & owner confirmation.)*

| # | Domain | Responsibilities & Client Operations | Validation, Auth & Permissions | Persistence & External Deps | Idempotency / Rate Limits |
| --- | --- | --- | --- | --- | --- |
| 1 | **Guest Sessions** | Issue/refresh anonymous session, track trial allowance (if enabled) | Signed token/cookie, origin & anti-abuse checks | Session store | Strict IP/fingerprint rate limit; prevent trial farming |
| 2 | **Auth & Email OTP** | Verify Firebase ID token, issue/check Email OTP, password-reset orchestration | Verify Firebase JWT sig/expiry/aud; OTP TTL & single-use | Firebase Auth + email provider + OTP store | OTP send cooldown, max attempts, brute-force lock |
| 3 | **User Profile** | Read/update profile, bio, avatar, display-name cooldown, session list | Authenticated user (`owner === uid`), sanitize fields | User records + media storage | Cooldown on display-name edits; upload size/MIME limits |
| 4 | **Announcements** | Fetch user/public announcements, mark read | Authenticated for user-scoped; public for global | Announcements + read-receipts | Paginated reads |
| 5 | **Wallet & Credits** | Read Daily + Purchased balances, credit ledger, pre-flight cost estimate | Authenticated user; **all debits/refunds server-authoritative** (Daily → Purchased) | Atomic ledger + balance records | Atomic transactions, idempotency keys on debits/refunds |
| 6 | **XP & Rank** | Fetch rank ladder, XP history, progression progress; award XP server-side | Authenticated; never accept client-submitted XP | XP events + tier config | Daily cap, diminishing returns, dedup by source ref |
| 7 | **Buy Credits** | List active packages, calculate server-side custom quote | Public read / Auth required to create order; recompute price server-side | Package/pricing config + orders | Reject tampered client totals |
| 8 | **BuatQris Transactions** | Create QRIS invoice, poll/verify status, handle expiry | Auth owner only; enforce active order state machine | Orders + **BuatQris API** (secret key) | Rate-limit invoice creation |
| 9 | **Payment Webhooks** | Receive BuatQris callbacks, verify signature, settle order, grant credits & XP | **Verify provider HMAC/signature**, reject forged/expired events; never leak secrets | Webhook event log + atomic order settlement | **Strict idempotency** by provider event/order ID |
| 10 | **Useful Tools & Ops** | Submit tool jobs, check status, fetch outputs, deduct/refund credits | Auth or eligible Guest; validate file type/size; credit check before execute | Job queue/records + external/Worker tool processors + object storage | Idempotent job ID; refund once on hard failure; per-user concurrency caps |
| 11 | **Projects** | Public list/detail of published Projects | Public read; draft/archived hidden | Projects records + assets | Cacheable public reads |
| 12 | **Mini Projects** | Public list/detail of published Mini Projects | Public read; draft/archived hidden | Mini Projects records + assets | Cacheable public reads |
| 13 | **Changelog** | Public timeline of published releases | Public read | Changelog records | Cacheable public reads |
| 14 | **Report Bug** | Submit bug report + optional screenshot attachment | Public/Auth; strict input & file sanitization | Reports store + attachment storage | Rate limit + captcha/abuse check |
| 15 | **Admin Access Verification** | 4-stage gate: confirm verified email, check role eligibility, send/verify OTP, issue short-lived admin session | Authenticated + verified email + active non-banned account + admin/mod role | Admin session store + OTP + email provider | Strict OTP TTL, attempt cap, resend cooldown |
| 16 | **Admin Dashboard & Analytics** | Overview KPIs, revenue breakdown, active users, tool usage, queue health | Admin session + `analytics.read` (or scoped mod view) | Read models / aggregated queries | Date-range bounds, server-side aggregation |
| 17 | **Admin User Mgmt & Moderation** | Search/filter directory, inspect drawer, suspend/ban/unsuspend, export CSV | Admin session + `users.read` / `users.moderate`; redact sensitive fields | Users + moderation logs | Reason required; audit every mutation |
| 18 | **Admin Roles & Permissions** | List/create/edit custom roles, permission matrices, assign members | Admin session + high-privilege `roles.manage` | Roles + bindings | Prevent self-lockout / removing last super-admin |
| 19 | **Admin Publishing & Config** | CRUD for Projects, Mini Projects, Tools/Pricing, Credit Packages, Ranks, Changelog, Announcements, System Settings, Daily Reset monitor, Manual Credit Grant/Deduct | Admin session + granular per-module permission | Respective config/content tables | Optimistic versioning/diff check, atomic updates |
| 20 | **Audit Logs** | Read-only immutable log viewer, filter by actor/action/date | Admin session + `audit.read`; **append-only**, no delete/edit API | Immutable audit log store | Redact tokens, OTPs, keys, raw payloads |

### Proposed Backend Structure (`workers/api/`)

- `src/index.ts` — Module `fetch(request, env, ctx)` router entry + CORS + security headers + error boundary
- `src/middleware/` — Firebase JWT verifier, admin verified-session guard, RBAC permission guard, rate limiter
- `src/routes/` — Thin route handlers grouped by the 20 domains
- `src/services/` — Domain logic (credits ledger, rank/XP engine, BuatQris client, webhook processor, email sender, daily reset cohort runner)
- `src/validators/` — Strict request/response schema validation
- `src/types/` — `Env` bindings interface + domain DTOs
- `wrangler.toml` — Non-secret bindings, cron triggers (if daily resets run via Worker Cron), compatibility flags

---

## H. Integration Map

```text
[React + TSX + Tailwind SPA]
   │
   ├── (1) Client Auth ──────────────► [Firebase Authentication]
   │                                         │ (ID Token / JWT)
   │                                         ▼
   └── (2) HTTPS API + Bearer JWT ───► [Cloudflare Workers API (TS)]
                                             ├── Verify Firebase JWT (public JWKS)
                                             ├── RBAC + Admin OTP Session Gate
                                             ├── Business Logic (Credits, XP, Orders, Moderation)
                                             ├──► [Persistent DB — UNDECIDED / Owner Choice]
                                             ├──► [Object Storage — UNDECIDED (avatars, screenshots, tool files)]
                                             ├──► [Email/OTP Provider — UNDECIDED]
                                             ├──► [BuatQris API] (Secrets in Worker)
                                             │         ▲
                                             │         └── Signed Webhook Callback ──► Worker Webhook Route
                                             └──► [Useful Tool Processors — UNDECIDED (in-Worker / external)]
```

**Hard Security Boundaries:**

- Browser never holds BuatQris credentials, email provider keys, Firebase Admin credentials, or signing secrets.
- Browser never calculates authoritative credit debits, package totals, XP grants, or admin privileges.
- All privileged mutations produce immutable audit records.

---

## I. Unresolved Decisions, Conflicts & Missing Items

1. **Missing Authoritative Docs (Blocker):**
   - `docs/NYRVEN_MASTER_BRIEF.md` — **Not Available**
   - `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` — **Not Available**
   - `refs/README.md` — **Not Available**
2. **Cross-Screen Conflicts Found in `refs/` (Requires Owner Confirmation):**
   - **Daily Credit Cap per Tier:** `rank_progression` shows L1 Starter = `1,000 CR/day`, L2 Explorer = `1,100 CR/day`, L3 Builder = `1,250 CR/day`; `profile` and `my_wallet` show **Tier 2 Explorer = `1,000 CR/day`** (and `profile` lists Tier 3 Builder = `1,500 CR/day`). `user_management` sample rows show values like `180–500`.
   - **Daily Reset Time & Cohort Windows:** `profile`, `splash_screen`, and `control_center_overview` reference **`07:00 WIB` (5-min cohorts)**; `my_wallet` and `rank_progression` reference **`07:10 WIB` (`Cohort B (+10m)`)**; `daily_reset_queue_cohort_monitor` references **`Cohort C · 07:10 WIB`**. Exact reset time, cohort count, and staggered interval require owner confirmation.
   - **QRIS Fee Policy:** `buy_credits` and `qris_checkout` show **`Rp0 (Absorbed)`**; `control_center_overview` displays **`0.7% QRIS`** (`Rp 129.150` fee).
   - **Credit Package Pricing:** `buy_credits` lists Starter `500 CR = Rp2,500`, Basic `1,000 CR = Rp5,000`, Plus `5,500 CR = Rp25,000`, Pro `10,000 CR = Rp45,000` (`Rp5/CR`); `profile` sample history shows `Studio Pack · 2,000 CR = Rp79,000` and `Starter Top-Up · 500 CR = Rp25,000`; `control_center_overview` shows `Pro Pack (1,500 CR) = Rp149,000`.
   - **Tool & Purchase XP Rules:** `rank_progression` shows `1 XP / Rp1,000` and `20 XP/day` cap (`+1/+2/+3` per op), explicitly tagged *configurable/proposed*.
   - **Guest Allowance:** `my_wallet` and `sign_in` show `500 CR One-Time Trial Allowance` — confirm exact rule and anti-abuse policy.
3. **Missing Design References & Assets:**
   - `splash_screen` logo asset (`images/image_1.png` missing → broken image).
   - **Dark-mode logo PNG rendering**: Confirm master light/dark brand logo assets so dark mode isn't dim/invisible.
   - **Support Independent Development slots** on Home: real `QRIS`, `SociaBuzz`, and `PayPal` QR images and URLs (**Not Available**).
   - **Individual Useful Tools workspaces** (only catalogue cards exist on Home).
   - **Admin screens referenced in sidebar but not exported**: `Risk & Abuse Review` and `Email / OTP Delivery Logs`.
   - **Final copy/content**: Real project catalog, mini-projects, tool list (`42` vs displayed sample), official social links, legal review, privacy retention periods.
4. **Technical / Infrastructure Choices (Not Configured):**
   - **Database provider** & persistent storage architecture (**Requires Owner Confirmation**).
   - **Object storage** for uploaded files/avatars/bug screenshots/tool I/O.
   - **Email / OTP delivery provider** & sender domain.
   - **Firebase project configuration** & authorized domains.
   - **BuatQris merchant credentials**, webhook URL, and signing secret.
   - **Tool processing runtime** (browser-side WASM/Canvas vs Worker vs external API).
   - **Frontend hosting** (e.g., Cloudflare Pages) & **Cloudflare Workers** custom domain/route mapping.
   - **Admin OTP policy** (TTL, resend cooldown, lockout, admin session duration) & **privacy retention periods**.
   - **Splash Screen behavior** (first visit only, every load, or disabled).
   - **Prototype-only bars**: Confirm stripping all `PROTOTYPE STATE` / `PLAY MODE INSPECTOR` bars in production.

---

## J. Phased Implementation Plan (Proposed)

1. **Phase 0 — Documentation & Decisions Lock**
   - Upload `docs/NYRVEN_MASTER_BRIEF.md`, `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md`, and missing brand assets (`splash_screen` logo, verified dark/light mark, donation QR assets).
   - Resolve all Section I business rules (tiers/caps, reset schedule, QRIS fee policy, package pricing, XP rules, DB/storage/email choices).
2. **Phase 1 — Foundation & Design System**
   - Establish clean `frontend/` (React + TypeScript/TSX + Tailwind CSS) and `workers/api/` (Cloudflare Workers TypeScript) layout.
   - Port exact design tokens, typography, theme switcher, Reduce Motion, rainbow buttons, reticle cursor, and reusable UI primitives (`Button`, `Card`, `Modal`, `Drawer`, `Toast`, `Table`, `States`).
3. **Phase 2 — Public Website Shell & Content Pages**
   - Build `PublicShell`, Home (matching approved reference), About, FAQ, Documentation, Changelog, Legal pages, Report Bug, Project/Mini Project detail views, and Splash Screen.
4. **Phase 3 — Cloudflare Workers Core API & Auth**
   - Implement Worker router, CORS/security headers, Firebase JWT verification, Email OTP flow, Auth/Account pages (`sign_in`, `create_account`, `verify_email`, `email_verified`, `forgot/reset_password`, `account_status`, `account_banned`), and Guest sessions.
5. **Phase 4 — Profile, Wallet, Credits, Rank & BuatQris**
   - Implement DB-backed ledger (Daily → Purchased atomic debits), Rank/XP engine, `profile`, `my_wallet`, `buy_credits`, `qris_checkout`, BuatQris API integration, and signed idempotent webhooks.
6. **Phase 5 — Useful Tools Workspaces**
   - Design and implement representative tool workspaces (since no Stitch workspace refs exist), credit pre-flight + atomic debit/refund, and operation logging.
7. **Phase 6 — Admin Access Verification & Control Center**
   - Build the 4-stage `/admin/verify` gate and short-lived verified admin session.
   - Implement Admin Control Center modules incrementally: Overview/Analytics → Users/Moderation/Roles → Content/Announcements/Changelog → Credits/Packages/Reset Queue/Ranks → Payments/Webhooks/Tools → Audit Logs/Settings (+ design & build `Risk & Abuse Review` and `Email / OTP Delivery Logs`).
8. **Phase 7 — Hardening & Launch Verification**
   - Remove all prototype inspector bars, audit secrets/CORS/rate-limits/RBAC/idempotency, test Dark & Light themes + Reduce Motion + accessibility, deploy Worker API + static frontend.

---

## K. Readiness Assessment

- **Design/Visual Readiness: High (≈85%)** — All 45 Stitch HTML/PNG references are intact, consistent, and share one exact token/typography/interaction system. Only `splash_screen` logo, light/dark logo verification, donation QR slots, individual Useful Tool workspaces, and two admin sidebar screens (`Risk & Abuse Review`, `Email / OTP Delivery Logs`) are missing.
- **Product & Business-Rule Readiness: Blocked** — Because `docs/NYRVEN_MASTER_BRIEF.md` and `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` are **not present in the repository**, and the Stitch prototypes contain **conflicting sample rules** (tier credit caps, `07:00` vs `07:10 WIB` resets, `Rp0` vs `0.7%` QRIS fees, package pricing), production implementation should **not** begin until those authoritative documents are provided and the owner confirms the unresolved infrastructure choices (especially the persistent database, email/OTP provider, object storage, and BuatQris/Firebase configs).
- **Recommended First Action:** Provide `docs/NYRVEN_MASTER_BRIEF.md` (and `docs/NYRVEN_OBROLAN_1-8_GABUNGAN.md` if available), confirm the open business-rule & infrastructure decisions in Section I, and explicitly approve moving into Phase 1.
