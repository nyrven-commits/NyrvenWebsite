# NYRVEN — Production For Everything
## Master UI/UX Design Brief & Implementation Handoff

> **Credit clarification:** Registered daily credits use refill-to-cap (not additive grants); guests receive one non-refilling 500-credit starter balance. See Sections 19 and 27.
>
> **Scope extension:** This master brief also includes the account system, announcements, refill-to-cap daily credits and permanent purchased credits, nine public tiers plus Admin/Moderator Tier 10, Buy Credits, BuatQris payment integration, and the expanded Admin Control Center. See Sections 18–28.


> **Purpose of this document:** Use this as the master design brief in Google Stitch to create the complete visual system, page layouts, responsive screens, and clickable UI prototype. After the design is approved, use the same document together with the Stitch output as the implementation specification in Google AI Studio.
>
> **Project approach:** Design first in Stitch. Build the real application afterward. Do not treat Stitch's generated HTML/CSS as the final production implementation.

---

# 1. Product Overview

## 1.1 Product identity

- **Brand:** NYRVEN
- **Main title:** Production For Everything.
- **Product type:** Personal software studio, developer portfolio, project archive, mini-project showcase, and browser-based useful-tools collection.
- **Primary purpose:** Present the developer's work, skills, experiments, and useful utilities in one polished digital home.
- **Secondary purpose:** Let visitors explore projects, open their individual detail pages, visit independently hosted project domains, use mini projects, discover useful tools, read documentation, and support the developer.

NYRVEN should not look like a generic developer portfolio template, a SaaS dashboard, or an agency website. It should feel like an independent digital studio: technical, thoughtful, creative, experimental, and carefully designed.

The brand is intentionally broad. It can contain software engineering projects, desktop applications, Android applications, web apps, creative experiments, media utilities, and small tools without making the identity feel inconsistent.

## 1.2 Brand statement

**Production For Everything.**

Suggested supporting line:

> A space for building, experimenting, and turning ideas into useful things.

Alternative short copy for small surfaces:

> Software, experiments, and tools built with curiosity.

Do not make every section repeat the main tagline. Give each section its own concise purpose.

## 1.3 Primary audiences

1. People exploring the developer's software and creative work.
2. Developers or technical visitors interested in implementation, tools, and experiments.
3. People looking for small utilities that solve practical tasks.
4. Potential collaborators, clients, or supporters.

## 1.4 Main user journeys

- Visitor lands on Home → understands NYRVEN → explores projects → opens project detail → visits the project's own domain.
- Visitor lands on Home → opens Mini Projects → scans a compact list → opens a mini-project detail or destination.
- Visitor lands on Home → searches for a tool → filters the Useful Tools catalogue → opens a tool workspace.
- Visitor opens Read Docs → reads the README-style introduction and documentation.
- Visitor opens Support Me → goes to the Developer Support section → chooses QRIS, Sociabuzz, or PayPal.
- Visitor opens the topbar menu → navigates to Home sections or secondary pages.
- Visitor uses global search → searches Projects, Mini Projects, and Useful Tools in one place.

---

# 2. What Stitch Should and Should Not Do

## 2.1 Use Stitch for

- High-fidelity visual design of the Home page and secondary pages.
- Desktop, tablet, and mobile layouts.
- Layout hierarchy, spacing, typography, colors, card systems, and component styling.
- Visual states for hover, focus, active, loading, empty, error, and success.
- Drawer, search overlay, dialogs, dropdowns, toasts, and popovers as visual designs.
- Clickable prototypes that connect the screens generated in Stitch.
- A consistent visual design system across all screens.

## 2.2 Do not expect Stitch to finish

- Real project, mini-project, or tools search logic.
- Database, API, file processing, authentication, payment, analytics, or backend behavior.
- Real file conversion, image enhancement, compression, PDF processing, or media encoding.
- A production-grade Framer Motion implementation.
- The custom camera-reticle cursor and its pointer tracking behavior.
- Accurate infinite marquee timing, edge masks, and all micro-interactions.
- Fully validated accessibility, keyboard behavior, browser compatibility, and performance.
- Real QR payment content or verified payment destinations.

Design the appearance and states in Stitch. Implement the behavior in the coding stage.

## 2.3 Stitch workflow constraints to remember

Stitch has evolved into an AI-native design canvas with prompt-based design, reference inputs, iteration, design exploration, responsive generation, and prototype/handoff options. Its current capabilities and quotas may change. Google describes its newer workflow as collaborative, agent-assisted design; recent hands-on testing also reports clickable prototypes, design exports, and handoff routes.

However:

- A prototype can only navigate correctly to screens and states that have actually been created and connected.
- A button pointing to a missing screen will not magically become a complete product flow.
- Large design-system changes can introduce visual drift. Establish the design system at the start instead of repeatedly replacing it.
- Imported websites or references may be interpreted rather than reproduced exactly.
- Generated code and project briefs need review; do not assume they are production-ready.
- Stitch is best used here to settle information architecture, visual direction, page composition, and important UI states.

Useful references:
- [Google: Introducing “vibe design” with Stitch](https://blog.google/innovation-and-ai/models-and-research/google-labs/stitch-ai-ui-design/)
- [Google: Real-time design updates in Stitch](https://blog.google/innovation-and-ai/models-and-research/google-labs/stitch-updates/)
- [LogRocket: Google Stitch hands-on review, December 2026](https://blog.logrocket.com/ux-design/google-stitch-hands-on-review/)

---

# 3. Overall Art Direction

## 3.1 Design keywords

- Dark editorial technology
- Independent digital studio
- Minimal but expressive
- Futuristic without looking like a spaceship dashboard
- Precise typography
- Quiet technical details
- Monochrome foundation with controlled spectral accents
- Strong hierarchy and generous spacing
- Useful, readable, and confident

## 3.2 Visual direction

Use a premium, restrained dark interface as the default. The visual identity should feel like an editorial technology portfolio mixed with a personal software studio.

Avoid:
- Generic purple-blue SaaS gradients across every section.
- Excessive glassmorphism.
- Every card having a different glow.
- Huge quantities of floating particles.
- Rainbow colors across large surfaces.
- Tiny body text and crowded dashboards.
- Overly rounded cards everywhere.
- Decorative animation that competes with content.

Rainbow color is a signature accent, not the whole color system. Use it mainly for pixel decorations, selected transitions, and a few special interaction states.

## 3.3 Color tokens

### Dark theme (default)

| Token | Suggested value | Use |
|---|---:|---|
| Background | `#08090B` | Main page background |
| Background elevated | `#0D0F12` | Secondary section backgrounds |
| Surface | `#111419` | Cards and panels |
| Surface raised | `#171B21` | Hovered cards, menus, dialogs |
| Border | `#252A32` | Subtle outlines and dividers |
| Border strong | `#343B46` | Focused or emphasized borders |
| Text primary | `#F4F5F7` | Headings and primary copy |
| Text secondary | `#A5AAB4` | Descriptions and metadata |
| Text muted | `#737A86` | Timestamps and quiet labels |
| White | `#FFFFFF` | Logo marks, high-contrast text |
| Accent magenta | `#FF2F9D` | Occasional active accent |
| Accent cyan | `#36D7E8` | Occasional technical accent |
| Accent purple | `#8B65FF` | Occasional pixel accent |

### Light theme

| Token | Suggested value | Use |
|---|---:|---|
| Background | `#F5F6F8` | Main page background |
| Background elevated | `#ECEEF2` | Alternate section backgrounds |
| Surface | `#FFFFFF` | Cards and panels |
| Surface raised | `#F8F9FB` | Hovered cards and menus |
| Border | `#E0E3E8` | Subtle outlines |
| Text primary | `#15171B` | Headings and main copy |
| Text secondary | `#5F6672` | Body copy |
| Text muted | `#818894` | Metadata |

The light theme must be a designed theme, not simply an inverted dark theme. Keep the same component structure, contrast, spacing, and brand personality.

## 3.4 Rainbow accent rules

Use a controlled spectral palette:

- Red: `#FF4D6D`
- Orange: `#FF9F43`
- Yellow: `#F6D64A`
- Green: `#45D483`
- Cyan: `#36D7E8`
- Blue: `#4F8CFF`
- Purple: `#9B6BFF`
- Magenta: `#F05AD5`

Use rainbow accents for:
- Pixel-art geometric background objects.
- Brief heading transition effects.
- Animated gradient button borders on hover.
- Small progress endpoints or selected indicators.

Do not use a full-screen rainbow gradient or rainbow body text in stable states.

## 3.5 Typography

Preferred feel: modern grotesk sans-serif for UI and headings; monospace for terminal content, technical metadata, version numbers, and small system labels.

Suggested fonts for implementation stage:
- Primary: Geist Sans, Inter, or a similar neutral modern sans-serif.
- Monospace: Geist Mono, IBM Plex Mono, or JetBrains Mono.

Typography hierarchy:
- Hero heading: very large, bold, tight tracking.
- Section heading: 32–48px desktop, responsive down on mobile.
- Card title: 18–22px.
- Body: 15–17px with comfortable line height.
- Metadata: 11–13px; never use tiny metadata for essential information.

Keep text readable. Avoid compressing content merely to fit an arbitrary card height.

## 3.6 Shape language

- Main cards: 12–18px radius.
- Inputs: 10–12px radius.
- Pills: fully rounded only for compact tags/statuses.
- Dialogs: 16–20px radius.
- Dividers: thin and low contrast.
- Buttons: medium radius, not excessively pill-shaped.

## 3.7 Global layout grid

Use one shared content container across the whole website.

Suggested desktop container:
- Max width: 1200–1280px.
- Centered with `margin-inline: auto`.
- Horizontal padding: 32px on wide desktop.
- Tablet padding: 24px.
- Mobile padding: 18–20px.

Every major section must align to the same left and right content boundaries:
- Topbar content.
- Hero content.
- Powered By marquee.
- README terminal.
- Projects.
- Mini Projects.
- Useful Tools.
- Skills and tech stack.
- Support section.
- Footer content.

Do not assign unrelated arbitrary left/right margins to individual sections.

---

# 4. Global Application Shell

## 4.1 Topbar

Create a clean, sticky topbar with a subtle bottom border and a dark translucent surface.

Desktop structure, left to right:

1. NYRVEN logo mark.
2. Text label `Nyrven`.
3. Global search field.
4. Credits balance pill/button.
5. Announcement/notification bell with unread indicator.
6. Theme toggle (Dark / Light).
7. Animation toggle (Reduce Motion / Motion On).
8. Authentication control: `SIGN IN` when logged out; the user's profile photo/avatar when logged in.
9. Menu button at the far right.

### Topbar behavior and appearance

- Height around 68–76px on desktop.
- Logo and brand label are vertically centered.
- Search is the most prominent control in the middle.
- Search placeholder: `Search projects, mini projects, and tools...`
- Include a keyboard hint such as `Ctrl K` / `⌘ K` inside the search field.
- Show a compact `Credits` balance pill with a small credit/coin icon. The balance is always visible to guests and signed-in users.
- Guest state: show the remaining one-time guest balance, for example `500 credits` or the actual remaining amount. Do not imply that guest credits refill daily.
- Signed-in state: show the user's currently spendable total, with a wallet popover or click-through that clearly separates `Daily credits` from `Purchased credits`, shows the next refill time in WIB, and offers `Buy Credits`. Never combine the two balances in storage or refill calculations; only the compact topbar summary may show their spendable total.
- Tier 10 Admin/Moderator accounts with unlimited tool access should display `Unlimited` or an infinity indicator instead of a misleading numeric balance.
- Clicking the Credits pill opens a custom-designed wallet popover or navigates to the Wallet/Buy Credits experience. Do not use a browser-default tooltip or popover.
- Logged-out state: show a clearly visible `SIGN IN` button. It opens the custom Login screen and provides a route to Register.
- Logged-in state: replace `SIGN IN` entirely with the user's profile photo/avatar. Do not show both controls at once. If no photo exists, use a designed initials avatar as fallback.
- Clicking the profile photo opens a custom account menu containing: Profile, Wallet / Buy Credits, Announcements, Account Settings, and Sign Out. Include the user's rank badge and role in the menu where space permits.
- The notification bell opens the custom Announcement Center dropdown. Successful purchase notices use the gold priority treatment described in the Announcement section.
- Theme control uses a sun/moon icon and a custom tooltip.
- Animation control uses a motion/reduced-motion icon and a clear active state.
- Menu button opens the site drawer; keep it separate from the account/profile menu.
- Use a subtle sticky backdrop; avoid heavy blur if it harms readability.
- All controls must have custom NYRVEN styling; never fall back to browser-default buttons, menus, or popovers.

### Topbar state matrix

| State | Credits control | Authentication control |
|---|---|---|
| Guest / logged out | Remaining guest credits (one-time allowance) | `SIGN IN` button |
| Registered user | Spendable total; popover shows daily + purchased breakdown | Profile photo/avatar |
| Admin / Moderator | `Unlimited` indicator where unlimited access applies | Profile photo/avatar with role-aware menu |

When a guest signs in or registers, follow the authoritative guest-to-account rule in the Credit section: initialize the registered Tier 1 daily cap without stacking leftover guest credits on top.

### Mobile topbar

- Show logo + Nyrven on the left.
- Keep search as a compact icon/button that opens a full-width search overlay.
- Keep the Credits balance visible as a compact pill or wallet icon with balance accessible on tap.
- Show `SIGN IN` in the logged-out state; after login replace it with a tappable profile photo/avatar.
- Notification, theme, motion, and menu controls may move into a compact utility area or custom drawer when space is limited.
- Menu button remains easy to reach and separate from the profile/account menu.
- Never squeeze all desktop controls into a tiny mobile row.

## 4.2 Global search overlay

Search scope:
- Projects.
- Mini Projects.
- Useful Tools.

Visual design:
- Centered command-palette dialog on desktop.
- Near-full-screen sheet on mobile.
- Dark surface with clear border and backdrop dimming.
- Search input at the top.
- Group results by type with small labels: `Projects`, `Mini Projects`, `Useful Tools`.
- Each result shows icon/logo, title, short description, and optional category/status.
- Empty state: `No results found` with suggestions to try a different keyword.
- Initial state may show popular tools or recently added projects.

Interactions:
- Open from topbar search or Ctrl/⌘ + K.
- Escape closes.
- Arrow keys move through results; Enter opens selected result.
- Clicking outside closes.
- Search must not submit when the visitor is still typing.
- Highlight matching text where practical.

## 4.3 Theme toggle

Create Dark and Light themes using the same design tokens and component styles.

Design the control as a compact icon toggle or segmented switch. Show a custom tooltip with the current mode. In the implementation stage, persist the choice locally and respect the operating-system preference on the first visit.

## 4.4 Reduce Motion toggle

Provide a visible control named `Motion` / `Reduce Motion` or an accessible equivalent.

- Motion On: full designed motion system.
- Reduce Motion: disable or greatly reduce decorative loops, parallax, glitch, scroll reveal, and cursor rotation.
- Preserve essential state transitions and visual feedback.
- Persist the visitor's preference in the implementation stage.
- The setting must also respect `prefers-reduced-motion`.

## 4.5 Menu drawer

The drawer opens from the right on desktop and can become a full-height sheet on mobile.

Drawer header:
- NYRVEN logo and name.
- Close button.
- Small label such as `NAVIGATION`.

Navigation groups:

**Home sections**
- Home
- README
- Projects
- Mini Projects
- Useful Tools
- Skills
- Windows & Android
- Tech Stack
- Developer Support

**Pages**
- About
- FAQ
- Report Bug
- Terms of Service
- License
- Changelog

Drawer footer:
- Social shortcuts.
- Current theme and motion status if useful.
- Small `Production For Everything` signature.

Use clear separators between the Home section links and secondary pages.

---

# 5. Home Page — Section Order and Content

The Home page should be one coherent long-form page. The section order below is intentional: identity first, then documentation, work, utilities, skills, platform focus, and support.

## 5.1 Hero section

### Purpose

Establish the NYRVEN identity immediately and explain that this is a personal software studio with a broad creative and technical scope.

### Desktop composition

- Two-column layout inside the shared page container.
- Left column: date/location, oversized heading, tagline, primary actions.
- Right column: a distinctive NYRVEN visual — an identity card, developer artifact, abstract software object, or carefully designed visual composition.
- Keep the hero vertically balanced. The right visual should align with the complete left text block, not only the heading.

### Hero content

Small date/location line:
- `SUNDAY, DECEMBER 27, 2026 — INDONESIA` as design placeholder only.
- In production, use current local date and a configurable location label. Do not hardcode a stale date.

Main heading:

`Production For`

Second line rotates through:
- Everything
- Imagination
- Innovation
- Creation
- Possibilities

Use identical typography for the static first line and the rotating word. The rotating word must never look like a subtitle.

Suggested hero description:

> A personal space for software, experiments, and useful creations — built through curiosity, logic, and a little bit of obsession with making things work.

Primary buttons:
- `Read Docs` — navigates to the README / documentation section or Docs page.
- `Support Me` — scrolls to Developer Support.

Optional small metadata:
- `Independent Software Studio`
- `Web · Desktop · Android · Creative Tools`

### Hero visual

Create a memorable graphic that belongs to NYRVEN. It may be a developer ID card, a floating software artifact, a layered app window, or an abstract identity object. Avoid event-badge wording such as “Host an Event”.

Do not force the old hanging ID card if a better composition is found. The new design may improve on the previous version.

### Hero interactions and animation references

Implementation stage, using Framer Motion:
- Sequential reveal of date, heading, description, buttons, then hero visual.
- Reveal durations around 250–450ms.
- Small translateY only; avoid expensive blur filters.
- Keep the page interactive during entrance.
- Rainbow pixel background remains behind all content.
- Pixel decorations are subtle and must not overlap important text.
- Reduced Motion disables or minimizes all decorative motion.

#### Rotating word timing

Per word: 3000ms total.
- 500ms entrance.
- 2000ms stable display in solid white `#FFFFFF`.
- 500ms exit.

Only during entrance and exit may a moving rainbow gradient and a restrained 80–120ms glitch appear. During the stable 2000ms period, the text must be plain solid white with no leftover chromatic shadows, pseudo-elements, or transparent text fill.

Keep the heading layout stable for the longest word, `Possibilities`.

## 5.2 Powered By marquee

### Purpose

Show the tools, platforms, and infrastructure used in the creator's workflow. This is an acknowledgement of tools used, not a claim of sponsorship or official partnership.

Label:

`POWERED BY`

Platforms to include:
- Vercel
- Globant
- NYRVEN
- ChatGPT
- Gemini
- Claude
- OpenCode
- NVIDIA NIM
- Cloudflare
- Firebase

Use each platform's recognizable official mark where available, followed horizontally by its name:

`[Logo] [Platform Name]`

Never place a logo above its text.

Visual design:
- Static label on the left.
- Thin vertical divider after the label.
- Continuous marquee viewport on the right.
- Monochrome white logos and names.
- Consistent perceived logo size, with each logo preserving its original proportions.
- No cards or colored backgrounds around each logo.
- Subtle edge fade at the left and right boundaries of the marquee viewport.

Animation reference:
- A seamless duplicated track moves continuously to the left.
- Constant linear speed; no pause on hover.
- No visible jump, reset, or empty gap.
- Logos fade progressively as they approach the left divider and fade in as they enter from the right.
- The fixed label and divider are not affected by the fade mask.

Cursor behavior:
- The marquee region is excluded from the custom lock-on cursor target system.
- The pointer must remain usable; do not disable pointer events globally.

Do not imply formal sponsorship unless the relationship is confirmed. `Powered By` is an attribution to tools/platforms used.

## 5.3 README terminal section

### Purpose

Introduce NYRVEN in a memorable way and provide a compact documentation-style overview directly on Home.

### Layout

- One large terminal/editor window, aligned to the shared container.
- Dark raised surface with thin border and a subtle shadow.
- Mac-style three traffic-light dots in the upper-left: red, yellow, green.
- Header label: `README.md — NYRVEN` or `nyrven://readme`.
- Monospace content with readable line spacing.
- Optional small copy button in the top-right.

### Suggested README content

```md
# NYRVEN

Production For Everything.

A personal software studio for building software,
exploring ideas, and creating useful digital tools.

## What lives here?
- Selected software projects
- Mini projects and experiments
- Useful browser-based tools
- Technical notes and documentation
- Creative and cross-platform work

## Focus
Software Engineering · Logic & Systems · Creative Technology

## Platforms
Web · Windows · Android

## Philosophy
Build with curiosity. Solve real problems.
Keep experimenting. Make useful things.
```

Replace or personalize the copy later. Do not invent employment history, clients, certifications, or credentials.

### Interactions

- Copy README content.
- Small terminal-like caret or prompt decoration is allowed.
- Do not simulate a fake interactive shell if there are no actual terminal commands.
- On mobile, allow horizontal code scrolling only for code lines; the whole page must not overflow.

## 5.4 About / Introduction section

### Purpose

Explain the creator's way of thinking and working, not simply list technologies.

Suggested title:

`Built from curiosity. Shaped by logic.`

Suggested copy:

> I enjoy turning ideas into working software, exploring how systems fit together, and building tools that make everyday tasks simpler. My interests move between software engineering, cross-platform development, automation, and creative production.

Supporting points:
- Problem solving and logical thinking.
- Building useful software from an idea.
- Exploring Windows, Android, and web experiences.
- Combining engineering with visual and creative work.

Use one editorial text column paired with a modest visual or technical detail. Keep it personal but not overly autobiographical.

## 5.5 Selected Projects section

### Purpose

Showcase substantial projects and sub-projects. Each project may be hosted on its own domain, even if the site itself is hosted separately.

Suggested section title:

`Selected Projects`

Suggested subtitle:

`A collection of things built, developed, and brought into the world.`

### Layout

- Desktop: a refined two-column card grid, with an optional featured project spanning two columns.
- Tablet: two columns where space permits.
- Mobile: one column.
- Cards should have a consistent structure and generous internal spacing.
- Use project logo or project-specific mark, title, description, version, status, and a clear detail action.

### Project card content

Required fields:
- Project logo.
- Project title.
- Short description.
- Version, e.g. `v1.2.0`.
- Status: `ACTIVE` or `ENDED`.

Status meaning:
- `ACTIVE`: the project is still maintained or monitored by the developer.
- `ENDED`: active monitoring/maintenance has stopped. It does not necessarily mean the app is offline.

Card actions:
- `View Details` opens the project's detail page on the NYRVEN site.
- Project detail page contains `Visit Project` linking to the project's actual external domain.

Do not send the visitor directly to an external domain from the Home card. The required flow is Home card → internal detail page → Visit Project external link.

### Project card visual style

- Dark or light surface according to theme.
- Logo at the top-left or within a compact identity row.
- Status badge near the title or metadata.
- Clear title and description hierarchy.
- Version in subdued monospace metadata.
- Subtle border and hover lift.
- A small arrow/chevron to suggest navigation.
- Optional project preview image, but avoid large thumbnails if they reduce scanability.

### Project detail page template

Every project card opens an **internal NYRVEN project detail page first**. Do not send visitors directly to the external project domain from the Home card. The detail page should give visitors enough context to understand the project before deciding to open it.

Use a reusable project detail template containing:

**Above the fold**
- Breadcrumb: `Home / Projects / [Project Name]`.
- Project logo or identity mark.
- Full project title.
- A clear, complete project overview (not just the short card description).
- Status badge: `ACTIVE` or `ENDED`.
- Current version.
- Category and platform tags where relevant.
- Primary CTA: `Visit Project` or `Go to Project`.
- Secondary action: `Back to Projects`.

**Project information sections**
- **Overview:** what the project is, who it is for, and what problem or need it addresses.
- **Purpose / Problem:** why the project was created and the use case it serves.
- **Functions & Features:** a scannable list of the project's main functions, with a short explanation of what each function does.
- **How It Works:** a concise user-flow or usage explanation when useful.
- **Screenshots / Preview:** a gallery, product preview, video, or interface images. If no media exists, use a designed placeholder rather than inventing screenshots.
- **Platforms & Requirements:** supported platform, operating system, browser, device, or prerequisites, only when known.
- **Technology Stack:** languages, frameworks, services, and tools that are actually used. Do not infer or fabricate technologies.
- **Version & Updates:** current version, release date if known, and a short changelog or development history.
- **Limitations / Notes:** known requirements, limitations, or important usage notes.
- **Related Projects:** optional links to relevant NYRVEN projects or mini projects.

**External destination behavior**
- The primary `Visit Project` button opens the exact `externalUrl` configured for that project.
- Open external destinations in a new tab where appropriate, using safe link attributes.
- If a project has no public URL yet, show a clear `Unavailable` or `Coming Soon` state and do not render a broken CTA.
- Keep the internal detail page available even when the external project is temporarily offline.

The page should be content-led and editorial, not a dashboard. Use a strong title/identity area, a readable long-form content column, and an optional sticky project summary or metadata panel on wide screens. On mobile, stack all content into one readable column.

External links should open safely in a new tab where appropriate.

## 5.6 Mini Projects section

### Purpose

Show smaller projects, prototypes, experiments, and focused utilities that do not need the larger Selected Projects presentation.

Suggested title:

`Mini Projects`

Suggested subtitle:

`Small ideas, quick experiments, and focused builds.`

### Layout

- One-column vertical list, not a multi-column card grid.
- Each row is a long horizontal card on desktop.
- On mobile, the row naturally stacks into a compact card while preserving hierarchy.
- Clear divider or border between entries.

### Mini project row content

Required:
- Title.
- Short description.
- Status: `ACTIVE` or `ENDED`.

Optional:
- Small icon or project mark.
- Category.
- Date or last updated.
- `Open` / `View` action.

Status meaning is identical to Selected Projects. Do not add version numbers unless they are useful and available.

### Interaction

- The row/card's primary navigation opens an **internal Mini Project detail page first**, not the external URL directly.
- Hover shows a subtle surface change and arrow movement.
- Lock-on cursor may frame the whole row, not every individual word inside it.
- The detail page contains the full explanation and a clear destination button.

### Mini Project detail page template

Mini Projects also receive individual internal detail pages. Their pages can be shorter and lighter than major Project pages, but they must still explain what the mini project does before the visitor leaves NYRVEN.

Required content:
- Breadcrumb: `Home / Mini Projects / [Mini Project Name]`.
- Mini project title.
- Full description explaining the idea, purpose, and intended user.
- Status badge: `ACTIVE` or `ENDED`.
- Category and platform tags when relevant.
- **What It Does:** a clear explanation of the mini project's main purpose.
- **Functions:** a concise list of its main functions or capabilities.
- **How to Use:** short steps or a simple usage flow when relevant.
- Preview, screenshots, or a representative visual when available.
- Requirements, supported platforms, and limitations when known.
- Technology or implementation notes only when accurate and useful.
- Optional last-updated date or development note.
- Primary CTA: `Open Mini Project` or `Visit Mini Project` linking to its configured URL.
- Secondary navigation back to Mini Projects.

If the mini project is an embedded experience that can safely run inside NYRVEN, the detail page may include an embedded preview or interactive demo. Keep the full destination CTA visible as well. Do not embed a project that blocks framing, requires separate authentication, or is not designed for embedding.

For `ENDED` entries, keep the detail page readable and explain that active monitoring has ended. The destination CTA may remain available if the URL is still valid; do not imply that an ended project is offline unless that is confirmed.

## 5.7 Useful Tools section

### Purpose

A practical collection of 35+ browser-based utilities, inspired by the breadth and discoverability of CloudConvert, but with NYRVEN's own visual identity.

Suggested title:

`Useful Tools`

Suggested subtitle:

`Small utilities for everyday digital work.`

The tool catalogue must be searchable and categorized.

### Layout

- A prominent search field at the top of the section.
- Category filter chips or a compact category sidebar on desktop.
- Category dropdown or horizontally scrollable chips on mobile.
- Tool cards in a responsive grid: 3 columns on wide desktop, 2 on tablet, 1 or 2 on mobile depending on readability.
- Each tool card contains icon, title, and one-sentence description.
- Do not show 35 tools all at once without categorization. Use category grouping, filters, and search.
- Show a result count, e.g. `41 tools`.
- Include a clear empty-search state.

### Tool card appearance

- Minimal elevated surface.
- Monochrome or restrained line icon.
- Title with strong hierarchy.
- Short description in secondary text.
- Subtle arrow or `Open Tool` cue.
- Hover: slight border contrast and subtle lift, not a huge glow.
- Loading: custom shimmer skeleton matching the card's shape.

### Suggested starter catalogue — 41 tools

This is a proposed roadmap/catalogue. Do not imply that every tool is already functional. In the real application, only mark tools as available when the implementation exists and has been tested. Tools that require heavy processing or external engines may be marked `Coming Soon` until supported.

#### A. Image Tools

1. **Image Converter** — Convert between supported image formats such as PNG, JPG, and WebP.
2. **Image Compressor** — Reduce image file size with adjustable quality.
3. **Image Resizer** — Resize by dimensions or percentage.
4. **Image Cropper** — Crop images using preset or custom ratios.
5. **Image Rotator** — Rotate and flip images.
6. **Image to PDF** — Combine images into a PDF document.
7. **Image Enhancer** — Improve image clarity; AI upscaling requires a suitable processing model/service.
8. **Background Remover** — Remove image backgrounds; requires a supported segmentation model/service.
9. **Color Palette Extractor** — Extract dominant colors from an image.
10. **Favicon Generator** — Generate favicon assets from an image.

#### B. Document & PDF Tools

11. **PDF Merger** — Combine multiple PDF files.
12. **PDF Splitter** — Extract selected pages or ranges.
13. **PDF Compressor** — Reduce PDF file size where feasible.
14. **PDF to Images** — Export PDF pages as images.
15. **PDF Page Rotator** — Rotate selected PDF pages.
16. **PDF Watermark** — Add a text or image watermark.
17. **DOCX to PDF** — Convert Word documents to PDF; may require server-side conversion.
18. **PPTX to PDF** — Convert presentations to PDF; may require server-side conversion.
19. **XLSX to PDF** — Convert spreadsheets to PDF; may require server-side conversion.
20. **Markdown to PDF** — Render Markdown into a downloadable PDF.
21. **PDF Text Extractor** — Extract selectable text from PDF files; scanned-document OCR is a separate capability.

#### C. Video & Audio Tools

22. **Video Converter** — Convert between supported video formats.
23. **Video Compressor** — Reduce video file size with output settings.
24. **Video Trimmer** — Trim a selected segment of a video.
25. **Video to GIF** — Create a GIF from a video segment.
26. **Audio Converter** — Convert supported audio formats.
27. **Audio Compressor** — Reduce audio file size or bitrate.
28. **Extract Audio** — Extract an audio track from a video.
29. **GIF Optimizer** — Reduce GIF file size and optimize dimensions/frame settings.

#### D. Developer & Text Tools

30. **JSON Formatter** — Format and validate JSON.
31. **JSON to YAML** — Convert JSON to YAML.
32. **Base64 Encoder / Decoder** — Encode or decode Base64 text.
33. **URL Encoder / Decoder** — Encode or decode URL components.
34. **UUID Generator** — Generate UUID values.
35. **Timestamp Converter** — Convert Unix timestamps to readable dates and vice versa.
36. **Text Diff Checker** — Compare two text inputs and highlight differences.
37. **Markdown Previewer** — Write Markdown and preview the rendered result.
38. **HTML Entity Encoder / Decoder** — Encode or decode HTML entities.
39. **Color Converter** — Convert HEX, RGB, and HSL values.
40. **SVG Optimizer / Formatter** — Format or optimize SVG markup.
41. **Regex Tester** — Test regular expressions against sample text.

### Tool catalogue behavior

- Global search and section search should return matching tools.
- Category filtering must work with search simultaneously.
- Search should match title, description, category, supported formats, and relevant keywords.
- Every tool card opens its own tool workspace route or dedicated tool page.
- The workspace design must adapt to the actual type and workflow of the selected tool. Do **not** force all 35+ tools into one identical upload-and-convert layout.
- Each workspace should provide only the controls and panels that make sense for that particular operation.
- Include file-size limits, format support, privacy notes, processing feedback, and errors where relevant.
- For browser-local processing, explain that files stay in the browser when that is true.
- For server processing, explain the upload and retention policy clearly. Never claim local-only processing if files are actually uploaded.
- Avoid implying format support that has not been implemented.

### Tool-specific workspace design system

Use one shared application shell (breadcrumb, title, short description, category, availability badge, help/FAQ link, and consistent action styling), but let the main workspace layout change according to the tool's job.

**A. Image workspace pattern**
- Large drag-and-drop upload zone with file picker.
- Show image thumbnail/preview, filename, dimensions, and file size after selection.
- Show the relevant controls for the selected tool: output format, quality, width/height, aspect ratio, crop handles, rotation, background options, or enhancement strength.
- Provide before/after comparison for enhancement, compression, crop, and background-removal tools where meaningful.
- Show output preview, resulting dimensions/file size, and a clear download action.
- Do not show irrelevant controls. For example, a Color Palette Extractor should emphasize the extracted swatches and copy/export controls, not a generic conversion panel.

**B. Document & PDF workspace pattern**
- Multi-file upload or file queue where the operation requires it.
- Show filename, page count, file size, and file order when available.
- Provide operation-specific controls: merge order, page ranges, page rotation, watermark text/position, compression level, export format, or Markdown editor settings.
- Include a page or document preview when supported.
- For multi-file tasks, make ordering and removal/reordering clear.
- Show a result summary and download action after processing.
- For formats that require server-side conversion, make the upload and processing state explicit.

**C. Video & Audio workspace pattern**
- Media upload area with a playback preview when supported.
- Show duration, dimensions or audio properties, and file size when available.
- Use a timeline or start/end time controls for trimming and video-to-GIF tasks.
- Provide relevant output controls such as codec/container, resolution, frame rate, bitrate, audio quality, or GIF dimensions only when the selected tool supports them.
- Show estimated output settings and clear processing progress.
- Provide a result preview and download action when processing finishes.
- Make it clear when a tool needs browser codec support, WebAssembly, a server worker, or an external processing engine.

**D. Developer & Text workspace pattern**
- Prefer a text-first workbench rather than a file-upload interface.
- Use one editor for input and a second panel for output, preview, or validation results where appropriate.
- Provide syntax-aware formatting, validation messages, line numbers, or diff highlighting when relevant.
- Include clear actions such as Format, Convert, Validate, Generate, Compare, Copy, Download, and Reset according to the tool.
- For JSON/YAML, show structured output and validation errors.
- For Text Diff Checker, show side-by-side or inline differences.
- For Markdown Previewer, show editor and rendered preview.
- For UUID Generator, show generated values with copy/regenerate controls rather than an editor.
- Do not force irrelevant upload panels onto text utilities.

**E. Tool-specific layout examples**
- Image Converter: upload → image preview → output format selector → convert → download.
- Image Enhancer: upload → before/after preview → enhancement options → process → download.
- PDF Merger: multi-file queue → reorder files → merge → result summary → download.
- PDF Splitter: PDF preview/page selector → page range options → split → output files.
- Video Trimmer: video preview → timeline/start-end selection → export settings → process → download.
- Audio Converter: audio file details/player → output format/quality → convert → download.
- JSON Formatter: input editor → format/validate → formatted output → copy/download.
- Text Diff Checker: two text inputs → compare → highlighted differences.

### Consistent states across all tool workspaces

Every workspace must design these states, even if not all are visible at once:
- Empty / ready state.
- Drag-over state when file upload is supported.
- File selected or input populated state.
- Invalid input / unsupported format state.
- Processing state with contextual progress or shimmer.
- Success state with preview/result summary.
- Error state with a useful explanation and recovery action.
- Reset / clear state.

Use contextual loading skeletons and shimmer shapes that match the actual workspace layout. Do not use one generic skeleton for every tool.

### Tool processing architecture note for AI Studio

Many image and text tools can be implemented client-side. Large PDF/media conversions may require WebAssembly, a browser codec, a server worker, or an external conversion engine. Design the UI consistently but implement each tool according to its real technical requirements. Do not make fake conversion buttons.

## 5.8 Skills / Capabilities section

### Purpose

Present the creator's areas of work in a structured visual way.

Suggested title:

`What I Work With`

Suggested subtitle:

`A mix of engineering, systems thinking, and creative production.`

Show these seven capabilities exactly:

1. **Software Engineer** — Designing and building software experiences.
2. **LogicFlow Consultant** — Helping structure workflows, processes, and logical systems. Keep the description honest and avoid implying formal certification.
3. **Video Editing** — Editing and assembling video content.
4. **3D Animation** — Creating 3D scenes, motion, and visual sequences.
5. **Photo Editing** — Editing and refining visual assets.
6. **Modification Apps** — Modifying and customizing application experiences.
7. **Graphic Designer** — Creating visual communication and design assets.

Design:
- 7 capability cards or one editorial grid.
- Use consistent line icons or restrained abstract visuals.
- Each card has title and one-sentence explanation.
- Avoid fake skill percentages or progress bars.
- Do not rank abilities unless actual evidence is supplied.

## 5.9 Windows & Android section

### Purpose

Highlight the creator's interest in building software for Windows and Android.

Suggested title:

`Across Windows & Android`

Suggested copy:

> From desktop workflows to mobile experiences, I enjoy building software that fits the devices people use every day.

Visual direction:
- A Windows desktop/laptop mockup on one side.
- An Android phone mockup on the other.
- A subtle connecting line, data path, or shared visual system between them.
- Use realistic but generic UI placeholders, not fake claims about an existing synchronized product.
- Add small platform labels: `WINDOWS` and `ANDROID`.

This section is about the platforms the creator builds for. Do not imply that all applications sync between Windows and Android unless a particular project actually does.

## 5.10 Programming Languages & Technology Stack

### Purpose

Show the languages and tools the creator actually uses.

Suggested title:

`The Stack Behind the Work`

Suggested copy:

> Different problems call for different tools. The stack evolves with each project, shaped by the requirements rather than a fixed preference.

Design:
- A neat grid or horizontal groups of technology names/logos.
- Group by Languages, Frameworks, Platforms, and Tools only when there are enough confirmed entries.
- Monochrome logos or muted neutral marks.
- Keep each item compact and aligned.
- Avoid proficiency bars, fake ratings, or a wall of 40 logos.

Important content rule:
- Populate this section with languages and technologies the creator confirms they actually use.
- Suggested editable placeholders may include JavaScript/TypeScript, Python, PHP, Dart, HTML, CSS, SQL, Flutter, Laravel, React, Next.js, and Git, but do not display all of them as confirmed skills until verified.
- The list should be data-driven so the creator can add/remove items later.

## 5.11 Developer Support section

### Purpose

Give visitors a friendly way to support ongoing independent development.

Suggested title:

`Support Independent Development`

Suggested copy:

> If something here has been useful to you, your support helps keep experiments moving and useful tools maintained.

Payment methods to display:
- QRIS
- Sociabuzz
- PayPal

### Design

- Three balanced support cards.
- Each card shows service logo/name, short explanation, and a QR image area.
- QR images are placeholders during the design stage.
- Do not invent payment identifiers, payment links, QR content, or account names.
- Add a small caption: `Scan to support` when actual QR assets are provided.
- Provide an accessible text alternative for each QR.
- QR should have enough clear space and sufficient contrast.

The final QR data and images will be supplied later by the developer.

## 5.12 Closing CTA (optional, recommended)

A compact section before the footer:

Title:

`Have an idea worth building?`

Description:

> Open to thoughtful collaborations, useful ideas, and interesting problems.

Actions:
- `Get in Touch`
- `Explore Projects`

Do not make unsupported availability or employment claims.

---

# 6. Secondary Pages

All secondary pages must reuse the same topbar, footer, design tokens, content container, and interaction styles.

## 6.1 About

Purpose: A longer introduction to the creator and the NYRVEN philosophy.

Suggested structure:
1. Page intro: `About NYRVEN`.
2. Short personal/studio introduction.
3. Areas of interest: Software Engineering, logic/workflow design, creative production, cross-platform software.
4. Working philosophy: understand the problem, design the flow, build, test, refine.
5. Windows & Android focus.
6. Links to Projects, Useful Tools, and Contact.

Use editable placeholders for any personal details that have not been provided. Do not invent a biography, employment history, education, awards, or client list.

## 6.2 FAQ

Use accordion items with custom styling.

Suggested questions:
- What is NYRVEN?
- Are the projects available to use?
- Why do projects have Active and Ended statuses?
- Are Useful Tools free to use?
- Are uploaded files processed locally or on a server?
- Can I suggest a new tool?
- How can I report a bug?
- How can I support development?

Answers should be editable and must reflect actual product behavior once implemented.

## 6.3 Report Bug

Create a polished bug-report form.

Fields:
- Name (optional).
- Email (optional, only if a reply is desired).
- Affected page/tool (select).
- Issue type (select: Visual, Interaction, Performance, Tool Processing, Other).
- Description (required).
- Steps to reproduce (optional).
- Browser/device info (optional or auto-collected with clear consent).
- Screenshot attachment (optional, with file limits explained).

States:
- Default form.
- Validation error.
- Submitting.
- Success confirmation.
- Submission failure.

Do not pretend that a report was sent unless a real backend is connected. In Stitch, design the states only.

## 6.4 Terms of Service

Create a readable legal-information layout with:
- Page title.
- Effective date placeholder.
- Table of contents or sticky section navigation on desktop.
- Clear heading hierarchy.
- Last updated label.

The content must be reviewed and finalized by the owner before publication. Do not invent legal guarantees.

## 6.5 License

Describe the licensing terms for the website's code, content, project assets, and tools. Keep placeholders until the owner chooses the actual license. Do not assume all projects share the same license.

## 6.6 Changelog

Timeline or grouped release list.

Each entry:
- Version or release label.
- Date.
- Summary.
- Added / Changed / Fixed groups.
- Optional tag.

Design empty state for a fresh project with no published entries.

## 6.7 Documentation / Read Docs

Read Docs should open the README/documentation experience. It may be a dedicated Docs page or scroll to the README terminal section on Home, but the chosen behavior must be consistent.

Suggested documentation navigation:
- Introduction
- Projects
- Mini Projects
- Useful Tools
- Status Labels
- Privacy and File Processing
- Support
- Changelog

Keep the README terminal on Home as the visual introduction. The full Docs page may use a more readable documentation layout.

## 6.8 Project detail page

Use the full reusable detail page template described in Section 5.5. A visitor must be able to understand the project before opening its independent domain.

Required page flow:
1. Project identity: logo, title, summary, status, version, category, and platform.
2. Full overview: background, purpose, and problem being solved.
3. Functions and features: what users can actually do with the project.
4. How it works: short usage steps or workflow, when relevant.
5. Preview gallery: real screenshots or media if available.
6. Technical information: platforms, requirements, technology stack, and limitations when known.
7. Updates: version and concise changelog/development notes.
8. Clear `Visit Project` button linking to the project's external URL.

The `Visit Project` button is the primary external navigation. The Home card must open this internal detail page first.

## 6.9 Mini Project detail page

Create a separate detail screen/template for Mini Projects, using the same NYRVEN visual system but a lighter information density than major project pages.

Required page flow:
1. Breadcrumb: `Home / Mini Projects / [Title]`.
2. Title, full description, status, and category/platform metadata.
3. Purpose: why the mini project exists and what it helps with.
4. Functions: the main capabilities explained in concise bullets or feature rows.
5. How to use: short usage instructions when needed.
6. Preview, screenshot, or embedded demo if available and technically appropriate.
7. Requirements, limitations, and technology notes when relevant and accurate.
8. Clear `Open Mini Project` / `Visit Mini Project` button pointing to the configured destination URL.
9. Back to Mini Projects navigation.

For an ended mini project, show `ENDED` accurately. The destination may remain accessible if its URL is still valid; do not automatically disable it.

## 6.10 Useful Tool workspace pages

Every Useful Tool gets a dedicated route or page state, but its actual workspace layout must be selected based on the tool's function.

Use the shared tool workspace shell and the tool-specific patterns in Section 5.7:
- Image tools use image upload, preview, image-specific controls, before/after comparison where useful, and output download.
- Document/PDF tools use document queues, page controls, merge/split/order settings, document previews, and output download where applicable.
- Video/audio tools use media preview/player, timeline or time controls where relevant, codec/quality settings, processing progress, and output download.
- Developer/text tools use editors, validators, diff panels, live previews, structured output, and copy/download actions rather than generic upload panels.

The workspace must only display options that the specific tool supports. Include empty, ready, invalid, processing, success, and error states as appropriate, plus accurate file/privacy/processing information.

---

# 7. Reusable UI Components

Create a consistent component library. The following components should share the same tokens, border language, spacing, and interaction style.

## 7.1 Buttons

Variants:
- Primary: bright/high-contrast surface with dark text.
- Secondary: transparent or subtle surface with border.
- Ghost: no background until hover.
- Destructive: clear warning styling for destructive actions.

Primary hover treatment:
- Background changes to `#141414` in dark theme.
- Text remains readable.
- A thin animated rainbow gradient stroke appears around the button.
- Rainbow border moves smoothly; it must not fill the entire button.
- On pointer leave, return to the normal primary style (white surface with dark text in dark theme).
- Keep the effect subtle and restrained.

Do not add the rainbow stroke to every card and input. Reserve it for important buttons and selected states.

## 7.2 Cards

Card types:
- Project card.
- Mini-project row/card.
- Useful tool card.
- Skill card.
- Support card.
- FAQ item.

Common behavior:
- Slight border contrast on hover.
- Small lift or subtle surface change.
- No exaggerated scale.
- Consistent radius and internal padding.
- Keyboard focus state visible.

## 7.3 Custom Camera Focus Reticle Cursor

Design reference:
- Tiny solid white dot at the actual mouse location.
- Four minimal L-shaped white corner brackets.
- No dashed circle, orbit ring, glow, or decorative extra lines.
- The dot remains stationary in the center.
- The four brackets rotate around the dot in idle state.

Hover behavior:
- On eligible text, buttons, cards, images, and navigation elements, the dot fades out.
- The four brackets move to the corners of the target element's bounding box.
- Keep a small gap around the target; do not pull or magnetically move the actual pointer.
- Frame transition is gentle, with no excessive spring or overshoot.
- When leaving the target, brackets return to the cursor and idle rotation resumes.

Target behavior:
- Include interactive elements and selected readable text blocks.
- Avoid selecting huge wrappers such as the entire `section` or `main`.
- Prefer one sensible text block target rather than individual words.
- The Powered By marquee uses a `data-cursor-ignore` region and does not lock the frame.

Implementation note for AI Studio:
- Native cursor replacement must have immediate pointer tracking; do not put spring/lerp on the pointer coordinates.
- Animate only the frame transition and idle rotation.
- Use `pointer-events: none` for the visual cursor layer.
- Only enable on fine-pointer devices; preserve native cursor on touch devices.
- Respect reduced-motion settings.

## 7.4 Shimmer loading system

Use contextual skeletons, not one generic spinner everywhere.

- Project cards: image/logo placeholder shimmer + title/description lines.
- Mini-project rows: small icon block + text lines.
- Tool cards: icon block + title/description lines.
- Search: skeleton result rows.
- Project detail: image and text skeleton layout.
- Tool workspace: upload area and controls skeleton.

Shimmer should be low contrast, slow, and stop when content is ready. Respect Reduce Motion.

## 7.5 Toast notifications

Do not use browser-default alerts or unstyled notification components.

Custom toast design:
- Small floating surface near the lower-right on desktop; near the bottom on mobile.
- Icon, short title, one-line detail, optional close button.
- Variants: Success, Error, Warning, Info.
- Subtle slide/fade entrance and exit.
- Auto-dismiss only when appropriate; errors may remain longer.
- Multiple toasts stack with clear spacing.

## 7.6 Dialogs and modals

- Custom dark/light surface matching the theme.
- Clear title and description.
- Strong primary action and quieter secondary action.
- Backdrop dimming; avoid extreme blur.
- Close button in a predictable location.
- Escape closes where safe.
- Focus should stay inside while open and return to the trigger when closed.
- On mobile, use a full-width bottom sheet for suitable dialogs.

## 7.7 Dropdowns and select menus

- Custom surface, border, shadow, and selected state.
- Clear hover and keyboard focus.
- No native default-looking select where a custom menu is intended.
- Menus must not be clipped by overflow containers.

## 7.8 Tooltips and popovers

- Small, readable, high-contrast surface.
- Short text only.
- Delay hover appearance slightly to prevent visual noise.
- Support keyboard focus.

## 7.9 Empty, error, and success states

Every major interactive area needs designed states:
- Search with no results.
- Project list empty.
- Mini-project list empty.
- Tool unavailable / coming soon.
- Tool processing failed.
- File type unsupported.
- File too large.
- Upload/processing success.
- Report submitted successfully.
- Network or server error.

Keep these messages useful and specific. Do not use generic “Something went wrong” if a clearer explanation is possible.

---

# 8. Motion & Interaction System — Framer Motion

The production implementation should use **Framer Motion (Motion for React)** for meaningful component and page transitions. CSS keyframes are preferred for simple continuous effects such as the Powered By marquee and lightweight shimmer.

## 8.1 Motion principles

- Motion should explain hierarchy and state, not decorate everything.
- Prefer opacity and transform.
- Avoid large blur filters and layout-triggering animation properties.
- Avoid every element animating at once.
- Keep transitions short and intentional.
- No excessive bounce, wobble, or overshoot.
- Respect Reduce Motion globally.

## 8.2 Entrance sequence

For the initial Home entrance, use a short sequential sequence:
1. Date/location.
2. Hero heading first line.
3. Rotating word line.
4. Description.
5. Read Docs button.
6. Support Me button.
7. Hero visual.

Approximate total: 1.4–2.0 seconds. The page remains interactive while elements appear. Do not make users wait for decorative animations.

Below-the-fold sections should reveal when they approach the viewport, not all animate on initial page load.

## 8.3 Section reveal

- Reveal each section once when it enters view.
- Small opacity + translateY.
- Stagger only a small set of related cards.
- Avoid long delays on every item.
- Disable or simplify reveal with Reduce Motion.

## 8.4 Hover interactions

- Cards: slight lift and border contrast.
- Links: subtle underline/arrow shift.
- Buttons: theme-aware surface change and special animated rainbow stroke on primary hover.
- Project preview: optional image scale up to a very small amount.
- Avoid making the whole page move when the pointer moves.

## 8.5 Page transitions

Use restrained fade transitions between secondary pages. Do not run an expensive full-screen animation on every route change.

## 8.6 Splash screen

Create a NYRVEN-branded splash screen that visually matches the site's identity.

Visual:
- Deep black background.
- Original NYRVEN logo centered.
- Sparse rainbow pixel shapes and geometric fragments.
- Subtle technical grid/HUD details.
- `Production For Everything` brand line.
- A minimal loading indicator.

Animation:
1. Background appears.
2. Logo fades/scales in.
3. A few pixel elements appear.
4. Brand line appears.
5. Loading indicator runs while the application becomes ready.
6. Splash exits with a clean fade, revealing Home.

Rules:
- Use the real logo asset, never redraw it with text.
- Keep the splash lightweight.
- Do not create a fake progress percentage if actual readiness cannot be measured.
- Prefer an indeterminate progress shimmer/bar if there is no reliable percentage.
- Avoid long minimum display times. If the app is already ready, get out of the way quickly.
- Do not replay the splash on every internal navigation unless intentionally designed.
- Reduce Motion must simplify or skip the decorative animation.

---

# 9. Responsive Design

Design at least these breakpoints:

- Wide desktop: 1440px and above.
- Standard desktop/laptop: 1280px.
- Tablet: 768–1024px.
- Mobile: 390px and 360px.

## 9.1 Desktop

- Full topbar with centered search.
- Two-column hero.
- Project cards in two columns, optionally one featured card.
- Mini Projects in one long vertical list.
- Useful Tools with category filter and a multi-column grid.
- Skills in a balanced grid.
- Windows/Android visual side-by-side.
- Support methods in three columns.

## 9.2 Tablet

- Preserve hierarchy but reduce spacing.
- Hero may remain two-column only when text and visual both remain comfortable; otherwise stack.
- Project cards may remain two columns where width permits.
- Tool cards use two columns.
- Drawer and search remain easy to operate.

## 9.3 Mobile

- Compact topbar with search and menu access.
- Hero stacks into one column.
- Heading scales with `clamp()` and does not overflow.
- Hero visual moves below or near the text without competing with the heading.
- Project cards one column.
- Mini-project rows become stacked compact cards.
- Tool catalogue one or two columns depending on card width.
- Category filter may scroll horizontally.
- Support cards stack vertically.
- Footer columns become stacked groups.
- Touch targets should be comfortably sized.
- No horizontal page overflow.

Do not merely shrink the desktop page. Recompose sections for mobile.

---

# 10. Footer

The footer should feel like the final signature of the studio, not a generic list of links.

Content:

### Brand column
- NYRVEN logo.
- `Nyrven` wordmark.
- Short description:

  > An independent space for software, experiments, and useful creations.

### Navigation column
- Home
- Projects
- Mini Projects
- Useful Tools
- About
- Docs

### Developer column
- `Developer` label.
- Editable developer name placeholder: `[Your Name]`.
- Short role line such as `Software Engineering & Creative Technology`.

### Social / Contact column
- Instagram
- Discord
- Website
- Email

Use actual profile URLs and email only after the owner supplies them. Do not invent addresses or handles.

### Bottom row
- `© [Current Year] NYRVEN. All rights reserved.`
- Links to Terms of Service and License.
- Optional back-to-top action.

---

# 11. Content and Data Model Suggestions

Keep content data-driven so new projects and tools can be added without redesigning the interface.

## 11.1 Project data

```ts
 type ProjectStatus = "active" | "ended";

 type Project = {
   slug: string;
   title: string;
   description: string; // Short card description
   fullDescription: string; // Full internal detail-page overview
   logo: string;
   version: string;
   status: ProjectStatus;
   category?: string;
   platform?: string[];
   previewImages?: string[];
   externalUrl?: string; // Optional until a public destination exists
   purpose?: string;
   functions?: { title: string; description: string }[];
   howItWorks?: string[];
   requirements?: string[];
   limitations?: string[];
   overview?: string;
   features?: string[];
   technologies?: string[];
   changelog?: { version?: string; date?: string; notes: string[] }[];
   updatedAt?: string;
 };
```

## 11.2 Mini-project data

```ts
 type MiniProject = {
   slug: string;
   title: string;
   description: string; // Short list-row description
   fullDescription: string; // Full internal detail-page description
   status: "active" | "ended";
   icon?: string;
   category?: string;
   platform?: string[];
   url?: string; // Optional destination URL
   purpose?: string;
   functions?: { title: string; description: string }[];
   howToUse?: string[];
   previewImages?: string[];
   requirements?: string[];
   limitations?: string[];
   technologies?: string[];
   updatedAt?: string;
 };
```

## 11.3 Useful tool data

```ts
 type UsefulToolCategory = "image" | "document" | "media" | "developer";
 type ToolAvailability = "available" | "coming-soon";
 type ToolProcessing = "browser" | "server" | "external";
 type ToolWorkspaceType = "image" | "document" | "video-audio" | "text-code" | "generator";

 type UsefulTool = {
   slug: string;
   title: string;
   description: string;
   category: UsefulToolCategory;
   icon: string;
   route: string;
   availability: ToolAvailability;
   processing: ToolProcessing;
   workspaceType: ToolWorkspaceType;
   keywords?: string[];
   supportedFormats?: string[];
   maxFileSizeMb?: number;
   inputTypes?: string[];
   outputTypes?: string[];
   optionsSchema?: Record<string, unknown>;
   privacyNote?: string;
   limitations?: string[];
 };
```

`workspaceType` determines the main UI pattern. For example, a JSON Formatter uses `text-code`, an Image Enhancer uses `image`, a PDF Merger uses `document`, and a Video Trimmer uses `video-audio`. The tool's configuration controls which specific inputs and settings appear. Do not render every possible field for every tool.

## 11.4 Skill data

```ts
 type Skill = {
   title: string;
   description: string;
   icon: string;
 };
```

## 11.5 Status semantics

- `Active`: actively maintained or monitored by the developer.
- `Ended`: no longer actively monitored or maintained by the developer.

Do not equate `Ended` with offline, deleted, or unusable unless that is separately true.

---

# 12. Stitch Deliverables and Generation Plan

Do not ask Stitch to cram the whole product into one giant screen. Generate the design as a connected set of screens that share one design system.

## 12.1 First deliverable: establish the design system

Generate and approve:
- Color palette for dark and light mode.
- Typography scale.
- Shared content container.
- Topbar and drawer style.
- Buttons, status badges, cards, inputs, tabs, tooltips, dialogs, and toast style.
- Icon style.
- Border, radius, spacing, and shadow system.

Do this before generating every page. Avoid changing the design system halfway through unless there is a clear reason.

## 12.2 Screen 1: Home — desktop

Must include the complete long-form Home page in the correct order:
1. Topbar.
2. Hero.
3. Powered By marquee.
4. README terminal.
5. About / Introduction.
6. Selected Projects.
7. Mini Projects.
8. Useful Tools with search and category filters.
9. Skills / Capabilities.
10. Windows & Android.
11. Technology Stack.
12. Developer Support.
13. Closing CTA.
14. Footer.

The screen should be a long webpage, not a dashboard with a sidebar.

## 12.3 Screen 2: Home — mobile

Generate a mobile-adapted version of the same Home design. Preserve identity and content, but recompose the layout.

## 12.4 Screen 3: Drawer open

Show the full drawer with Home anchors and secondary pages.

## 12.5 Screen 4: Search open

Show global search, grouped results for Projects, Mini Projects, and Useful Tools, plus a no-results state.

## 12.6 Screen 5: Project detail

Create a full project detail screen with logo, title, complete overview, purpose/problem, functions and features, how it works, screenshots/preview, platform/requirements, technology stack, version/updates, limitations, and a prominent `Visit Project` external CTA. Show the internal page first; do not link the Home card directly to the external domain.

## 12.7 Screen 6: Mini Project detail

Create a separate Mini Project detail screen with title, full description, status, purpose, functions, usage steps, preview/demo when available, requirements/limitations, and a prominent `Open Mini Project` / `Visit Mini Project` destination CTA. Keep the page lighter than a major Project detail but informative enough to explain the mini project before leaving NYRVEN.

## 12.8 Screen 7: Useful Tools catalogue

Show search, category filters, result count, tool cards, and empty search state.

## 12.9 Screen 8: Tool workspace

Create representative workspace screens for at least one tool from each major category: Image Converter (image), PDF Merger (document), Video Trimmer (video/audio), and JSON Formatter (developer/text). Each screen must use a layout appropriate to its task rather than reusing a generic upload form. Include relevant empty, input, processing, success, and error states.

## 12.10 Screen 9: About

Long-form but visually concise introduction page.

## 12.11 Screen 10: FAQ

Accordion layout with custom open/closed states.

## 12.12 Screen 11: Report Bug

Form layout with validation and success states.

## 12.13 Screen 12: Docs / README

Documentation layout, with the terminal-inspired visual language retained as a smaller motif.

## 12.14 Screen 13: Terms, License, Changelog

Create consistent secondary-page templates. These may be separate screens or a well-structured set of page frames.

## 12.15 Screen 14: Support section

Show QRIS, Sociabuzz, and PayPal support cards using clearly marked QR placeholders.

## 12.16 Important Stitch instruction

Create enough screens for the main navigation and the major user journeys to be clickable in Play mode. Do not leave primary buttons pointing to missing screens. The prototype only needs to demonstrate the visual flow; real search, conversion, payment, and form submission logic will be implemented later.

---

# 13. Starter Prompt for Google Stitch

Use this as the first main prompt. After Stitch generates the first pass, refine one screen or selected component at a time.

```text
Design a high-fidelity responsive personal software studio website called NYRVEN.

Brand title: “Production For Everything.”

This is not a generic developer portfolio and not a SaaS dashboard. It is an independent digital studio showcasing software projects, mini projects, useful browser tools, technical interests, creative capabilities, and developer support.

VISUAL DIRECTION:
Create a premium dark editorial technology aesthetic. Use a near-black background, clean white typography, muted gray secondary text, thin low-contrast borders, precise spacing, and restrained rainbow pixel-art accents. The design should feel modern, experimental, technical, and creative without looking crowded or overly cyberpunk.

Use rainbow colors only as controlled accents in small pixel decorations, brief transition concepts, and selected interaction details. Do not use full-screen rainbow gradients.

LAYOUT SYSTEM:
Use one consistent centered max-width content container across the topbar, hero, every section, and footer. Align all left and right boundaries precisely. Use generous spacing and a clear typography hierarchy.

TOPBAR:
Show the NYRVEN logo and name on the left, a prominent global search field in the middle, a visible Credits balance control, an announcement/notification bell, Dark/Light theme toggle, Reduce Motion toggle, an authentication control, and a menu button. When logged out, show a clear `SIGN IN` button. When logged in, replace `SIGN IN` with the user's profile photo/avatar; clicking it opens the custom account menu (Profile, Wallet/Buy Credits, Announcements, Settings, Sign Out). The Credits control remains visible in both states; for signed-in users its wallet popover separates daily and purchased balances and shows the next refill time. Guests see their remaining one-time guest credits. Tier 10 Admin/Moderator accounts with unlimited access show an Unlimited indicator. The search covers Projects, Mini Projects, and Useful Tools. On mobile, compact or relocate controls without hiding the Credits balance or the logged-in/logged-out identity state. See Section 4.1 for the complete state matrix and interaction details.

HERO:
Create a strong two-column hero. On the left show a date/location label, a large two-line heading “Production For” and a rotating-word placeholder beneath it, a concise description, and two buttons: “Read Docs” and “Support Me”. On the right create a distinctive NYRVEN identity visual or software artifact. Avoid event-host language.

POWERED BY:
A static “POWERED BY” label and vertical divider on the left. To its right, show a continuous horizontal logo marquee. Each platform item must be [logo on the left] [platform name on the right]. Include Vercel, Globant, NYRVEN, ChatGPT, Gemini, Claude, OpenCode, NVIDIA NIM, Cloudflare, and Firebase. Use monochrome white logos. Show a subtle fade at the marquee edges.

HOME SECTIONS IN THIS ORDER:
1. README terminal window with three macOS-style traffic-light dots and readable README content.
2. About / Introduction.
3. Selected Projects using polished project cards. Each includes logo, title, description, version, and Active/Ended status.
4. Mini Projects as a single-column vertical list. Each row includes title, description, and Active/Ended status.
5. Useful Tools with a prominent search field, category filters, result count, and a responsive grid of tool cards. Include 35+ proposed tools across Image, Document/PDF, Video/Audio, and Developer/Text categories. Each card has an icon, title, and one-sentence description.
6. Skills / Capabilities showing Software Engineer, LogicFlow Consultant, Video Editing, 3D Animation, Photo Editing, Modification Apps, and Graphic Designer.
7. Windows & Android visual section showing desktop and mobile software focus.
8. Technology Stack section with editable programming-language and framework placeholders.
9. Developer Support with three support cards: QRIS, Sociabuzz, PayPal. Use QR placeholders, not invented payment data.
10. Closing CTA.
11. Footer with logo, short description, developer attribution, Instagram, Discord, Website, Email, Terms, License, and copyright.

DRAWER:
Include Home section anchors plus About, FAQ, Report Bug, Terms of Service, License, and Changelog.

ADDITIONAL SCREENS:
Create a full Project detail page and a separate Mini Project detail page. Both must explain the item before the visitor leaves NYRVEN through its destination button. Project details should include overview, purpose, functions/features, usage flow, previews, technical information, version/updates, and Visit Project. Mini Project details should include full description, purpose, functions, how to use, preview, relevant requirements/limitations, and Open Mini Project / Visit Mini Project.

Create the Useful Tools catalogue and representative tool workspaces for Image, Document/PDF, Video/Audio, and Developer/Text categories. Each workspace must have a layout that fits its tool type; do not reuse one generic upload form for every tool.

Also create About, FAQ, Report Bug, Docs, Terms, License, Changelog, and the opened drawer and search overlays. Make the main navigation and key user journeys connect in the clickable prototype.

COMPONENT STYLE:
Create custom buttons, cards, status pills, search overlays, dialogs, dropdowns, toasts, tooltips, accordions, empty states, error states, and shimmer skeletons. Avoid browser-default-looking controls. The primary button hover concept uses a dark surface with a thin animated rainbow outline; keep it subtle.

RESPONSIVE DESIGN:
Generate desktop and mobile layouts as the same product. Recompose the mobile layout rather than merely shrinking the desktop screen. Avoid horizontal overflow.

IMPORTANT:
This is the visual design and prototype stage. Show the intended appearance and states of animations and interactions, but do not attempt to implement actual backend logic, real file conversion, payment processing, or working search functionality. Use consistent mock content and clear placeholders where real information will be supplied later.
```

---

# 14. AI Studio Implementation Handoff

After the Stitch design is approved, bring the following into Google AI Studio:

1. The approved Stitch screens and design references.
2. This complete Markdown brief.
3. Exported project/design documentation from Stitch if available.
4. Logo and real project assets.
5. Confirmed project data, profile links, and technology list.
6. Real QR assets only when ready.

AI Studio should then:

- Inspect the generated design and project structure.
- Build a reusable React/Next.js component architecture.
- Implement the visual design with responsive CSS/Tailwind.
- Use Framer Motion for intentional component transitions and page interactions.
- Use CSS animations for the marquee and simple shimmer effects.
- Implement real global search across Projects, Mini Projects, and Tools.
- Implement theme and Reduce Motion persistence.
- Implement custom cursor behavior with immediate pointer tracking.
- Implement the custom drawer, dialogs, toasts, dropdowns, and form states.
- Build project detail routes with full descriptions, purpose, functions/features, usage guidance, previews, technical notes, and external Visit Project links.
- Build Mini Project detail routes with full descriptions, functions, usage guidance, and external Open / Visit Mini Project links.
- Build the Useful Tools catalogue and tool-specific workspaces that adapt to image, document/PDF, video/audio, and developer/text workflows.
- Connect real processing engines only after the tool UI and requirements are established.
- Keep tool availability labels honest: Available only when working and tested; otherwise Coming Soon.
- Add accessibility, performance, validation, and responsive testing.

Do not ask AI Studio to build all 41 tools fully in one pass. First build the shared UI and catalogue. Then implement tool categories in small batches, testing file handling and output correctness for each tool.

## 14.1 Suggested implementation phases

### Phase A — Foundation
- App shell and shared container.
- Design tokens and Dark/Light theme.
- Topbar, search overlay, drawer, footer.
- Global custom UI primitives.

### Phase B — Home visual system
- Hero and rotating heading.
- Splash screen.
- Powered By marquee.
- README terminal.
- About, skills, Windows/Android, stack, support.

### Phase C — Content browsing
- Projects data and card grid.
- Full Project detail pages with internal-first navigation and external Visit Project CTAs.
- Mini Projects single-column list.
- Mini Project detail pages with purpose, functions, usage notes, and destination CTAs.
- Search integration across Projects, Mini Projects, and Useful Tools.

### Phase D — Useful Tools
- Tool catalogue, categories, search, empty/loading states.
- Shared workspace shell plus distinct image, document/PDF, video/audio, and developer/text workspace patterns.
- Configure each tool so it only displays relevant inputs, options, previews, and outputs.
- Implement and test the highest-priority tools first.
- Add remaining tools progressively.

### Phase E — Secondary pages
- About, FAQ, Report Bug, Docs, Terms, License, Changelog.

### Phase F — Quality
- Accessibility and keyboard testing.
- Responsive testing.
- Performance and animation audit.
- Error handling and loading states.
- SEO metadata and social preview.
- Production deployment checks.

---

# 15. Quality Checklist / Acceptance Criteria

## Visual consistency
- [ ] All pages use the same color and typography tokens.
- [ ] All main sections align to the same content container.
- [ ] Dark and Light themes both look intentionally designed.
- [ ] Rainbow accents remain controlled and do not overwhelm content.
- [ ] No section looks like a generic default component library.

## Home page
- [ ] Hero clearly identifies NYRVEN and its purpose.
- [ ] Read Docs and Support Me are visible and meaningful.
- [ ] Powered By label remains static and marquee scrolls seamlessly.
- [ ] Logo/name order is horizontal: logo left, platform name right.
- [ ] README has three macOS-style lights and readable content.
- [ ] Selected Projects cards show logo, title, description, version, and status.
- [ ] Every Project card opens an internal detail page before its external project URL.
- [ ] Project detail pages explain overview, purpose, functions, features, usage, previews, requirements, and updates where information exists.
- [ ] Mini Projects use a single-column vertical list.
- [ ] Every Mini Project opens an internal detail page before its destination URL.
- [ ] Mini Project detail pages explain purpose, functions, usage, and relevant requirements before the destination CTA.
- [ ] Useful Tools has search, categories, count, and 35+ catalogue entries.
- [ ] Useful Tool workspaces adapt to image, document/PDF, video/audio, and developer/text workflows instead of sharing one forced layout.
- [ ] Each tool only displays controls supported by that specific operation.
- [ ] Skills show all seven specified capabilities.
- [ ] Windows & Android section is clear and visually distinctive.
- [ ] Tech stack only shows confirmed technologies.
- [ ] QRIS, Sociabuzz, and PayPal have designed QR placeholders.
- [ ] Footer includes brand, description, developer, socials, contact, and copyright.

## Interactions
- [ ] Guest topbar visibly shows remaining one-time guest credits and a `SIGN IN` button.
- [ ] Authenticated topbar replaces `SIGN IN` with the user's profile photo/avatar; it does not show both simultaneously.
- [ ] Credits control remains visible for guest, registered, and privileged accounts, with the correct state and wallet breakdown.
- [ ] Profile avatar opens a custom account menu; announcement bell opens the custom Announcement Center.
- [ ] Drawer includes all Home section links and secondary pages.
- [ ] Search covers Projects, Mini Projects, and Useful Tools.
- [ ] Project and Mini Project cards navigate to internal detail pages before external URLs.
- [ ] Detail page destination buttons use the correct configured URL and provide a safe unavailable state when no URL exists.
- [ ] Theme toggle works.
- [ ] Reduce Motion toggle works and persists.
- [ ] Custom cursor tracks the pointer without intentional lag.
- [ ] Cursor frame can lock onto appropriate targets without moving the actual pointer.
- [ ] Marquee is excluded from cursor lock-on.
- [ ] Primary button hover uses dark surface and a moving rainbow outline.
- [ ] Toasts, dialogs, dropdowns, tooltips, and popovers use custom styling.
- [ ] Loading skeletons use contextual shimmer designs.

## Performance and accessibility
- [ ] Entrance animations are sequential and lightweight.
- [ ] Below-the-fold sections reveal only when needed.
- [ ] Reduce Motion disables decorative continuous animations.
- [ ] Keyboard navigation and visible focus work.
- [ ] Mobile has no horizontal page overflow.
- [ ] Images reserve dimensions to reduce layout shift.
- [ ] Heavy tools do not block the entire page.
- [ ] Errors and unsupported formats have clear messages.

## Content integrity
- [ ] Active/Ended definitions are accurate.
- [ ] External project URLs are correct.
- [ ] No fake sponsorship claims.
- [ ] No fabricated social links, emails, QR codes, version numbers, or technology skills.
- [ ] Coming Soon tools are not presented as working tools.
- [ ] File privacy statements match actual processing behavior.

---

# 16. Editable Information Still Needed Before Production

The design can be created with placeholders, but these details should be supplied before publishing:

- Developer display name.
- Actual Instagram URL.
- Discord invite/profile URL.
- Personal website URL, if separate.
- Contact email.
- Project names, logos, descriptions, versions, statuses, and external domains.
- Mini-project names, descriptions, and statuses.
- Confirmed programming languages and technologies.
- Real QRIS image/data.
- Sociabuzz destination and QR asset.
- PayPal destination and QR asset.
- Actual support/contact copy.
- Legal text and chosen licenses.
- Tool processing limits, file retention rules, and server requirements.

Do not let Stitch invent these details. Use neutral placeholders until the owner supplies them.

---

# 17. Final Design Principle

NYRVEN should feel like a carefully curated personal software studio, not a crowded collection of widgets.

The experience should communicate three things quickly:

1. **What NYRVEN is:** a space for software, experiments, creative production, and useful tools.
2. **What visitors can do:** explore projects, discover mini builds, and use practical utilities.
3. **Why they should stay:** the work is thoughtfully presented, the tools are genuinely useful, and the studio keeps evolving.

Prioritize hierarchy, spacing, clarity, and consistency over adding more effects. Use motion to guide attention. Use rainbow accents sparingly. Make every section feel like it belongs to the same product.

**The final result should feel like NYRVEN has its own digital world — distinctive, useful, and ready to grow.**

---

# 18. Accounts, Authentication, and User Profile

This section extends the original brief with the account system, user-facing profile, announcements, wallet, credits, ranking, and payment experience. These are part of the product design, not just backend notes. Stitch should show their complete visual states; AI Studio should implement the real security and business logic.

## 18.1 Guest-first account model

Visitors must be able to use eligible Useful Tools without creating an account.

- Guest sessions receive **one initial allowance of 500 credits**. This is a one-time guest allowance, not a daily refill.
- Guest credits do not refill at 07:00 WIB. When the 500-credit guest allowance is exhausted, the visitor must sign in or register to continue receiving the registered-account daily refill benefit.
- Guest sessions do not receive account announcement/reset notifications and do not gain persistent rank progress.
- Use a server-issued anonymous session identifier backed by a server-side record, plus a signed first-party cookie and durable browser storage. Do not rely on localStorage alone as the source of truth.
- Use IP-derived signals and limited device/browser risk signals only as supporting anti-abuse evidence. Store minimized/hashed signals where appropriate, disclose this processing in the Privacy Policy, and apply a retention period.
- Do not promise perfect recognition across every browser/device: IP addresses can change or be shared, and browsers isolate storage. Treat cross-browser matching as risk-based best effort, not guaranteed identity. Do not block solely because multiple visitors share an IP address.
- Encourage registration through a clear, non-blocking prompt: registered Tier 1 accounts have a **1,000-credit daily balance cap with refill-to-cap at their scheduled reset**, retain purchase history across devices, receive announcements, and build rank progress.
- Do not block the current tool operation simply to show a registration prompt.
- When a guest registers, link the anonymous session to the authenticated account only after secure ownership verification. Migrate eligible activity where appropriate; never merge balances solely because two sessions share an IP address.

### Guest identity and anti-abuse boundaries

The intended guest rule is **one 500-credit starter allowance, not 500 credits per browser visit**. A visitor must not be able to receive a fresh allowance simply by refreshing the page.

Implementation guidance:
- Create a random, opaque guest ID on the server and persist it using a signed, secure, first-party cookie; keep a matching server-side guest wallet/usage record. Use browser storage only as a recovery hint, never as the authoritative balance.
- Add coarse risk signals such as a keyed hash of the IP address, request velocity, and limited browser/device characteristics. Do not store raw IP/device fingerprints in general user-facing data.
- IP/device signals can help detect repeated guest-credit abuse across browser changes, but they cannot guarantee that two browsers belong to the same person/device. IPs can change, and many legitimate users share public, campus, office, or carrier-grade NAT addresses. Use risk scoring, rate limits, and a challenge such as CAPTCHA for suspicious patterns rather than automatically denying every shared-IP visitor.
- Do not use invasive or covert fingerprinting. Disclose the anti-abuse signals, purpose, and retention period in the Privacy Policy; restrict access and minimize retention.
- If a visitor clears all site storage or uses another browser, the server may only correlate the session probabilistically using available risk signals. **Reliable cross-browser continuity requires signing in** (or a separately consented, supported device credential). Do not promise perfect recognition from IP alone.
- When a guest allowance is exhausted, show a clear login/register prompt explaining that registered accounts receive daily refill-to-cap, rank progression, announcement history, and cross-device wallet access. Do not automatically replenish guest credit.
- Guest purchase/top-up should require authentication so purchased balances, receipts, and payment disputes have a durable owner.

## 18.2 Authentication screens

Create custom-designed screens and states for:

1. Login.
2. Register.
3. Six-digit email OTP verification.
4. Resend OTP / expired OTP.
5. Forgot password.
6. Reset password.
7. Account verification success.
8. Suspended / banned account notice.

Login fields:
- Email.
- Password.
- Show/hide password control.
- Remember session option where supported.
- Forgot password link.
- Login button.
- Link to Register.

Register fields:
- Display name.
- Email.
- Password.
- Confirm password.
- Agreement checkbox for Terms and Privacy Policy.
- Register button.
- Link to Login.

OTP screen:
- Six separate, visually connected digit inputs.
- Auto-advance when a digit is typed.
- Backspace moves to the previous field when appropriate.
- Paste of a six-digit code fills all fields.
- Visible expiry countdown, resend cooldown, and masked destination email.
- Clear invalid, expired, rate-limited, and success states.
- Do not reveal whether an arbitrary email address already has an account in public error messages.

Suggested security defaults for implementation (owner-configurable):
- OTP valid for 5 minutes.
- Resend cooldown of 60 seconds.
- Maximum 5 verification attempts per OTP challenge.
- Invalidate previous OTP when a new code is issued.
- Rate-limit by account and source-risk signals.
- Store only a secure hash of the OTP, never the plaintext code.
- Use a cryptographically secure random generator.
- Do not log OTP values.

These are proposed defaults, not claims about Firebase's built-in email-verification behavior. A six-digit OTP flow needs a trusted server-side verification implementation.

## 18.3 Custom email OTP template

Create a branded HTML email template for NYRVEN with:
- Dark background and a restrained white/gray content surface.
- NYRVEN logo at the top.
- Title: `Verify your NYRVEN account`.
- Large six-digit OTP block with good letter spacing.
- Expiry notice: `This code expires in 5 minutes.`
- A note telling the user not to share the code.
- A fallback line for users who did not request the code.
- Footer with NYRVEN name and support/contact placeholder.
- Responsive table-based email layout and a plain-text alternative.

Google Apps Script may be used as an email delivery helper if desired:
- Store mail provider credentials / deployment secrets in Script Properties or a trusted server configuration, never in frontend JavaScript.
- Expose only a protected server-to-server request to send the OTP email.
- Do not let the browser call a publicly writable Apps Script endpoint to choose the recipient/code without server authorization.
- The backend creates and stores the OTP challenge; the mailer only delivers the supplied message.
- Avoid logging OTP values in Apps Script execution logs.
- Configure sender name as `NYRVEN` and use an owner-controlled sender address.

## 18.4 User profile page

Create a logged-in user profile with these areas:

- Profile overview: avatar, display name, email verification state, member since, role, and rank badge.
- Rank progress: current tier, XP, progress to next tier, and next-tier benefits.
- Credit summary: daily credits remaining, purchased credits remaining, next daily reset time, and recent changes.
- Usage summary: tool operations, successful jobs, and recent activity.
- Announcements / activity history.
- Purchase history and transaction details.
- Account settings: profile edit, password/security, sessions, and sign out.
- Account support: report a problem and contact/support links.

Do not expose internal risk scores, raw IP addresses, private moderation notes, or security signals to the user.

## 18.5 User notification / announcement center

Create a dedicated `Announcements` page and a compact notification dropdown in the topbar/profile area.

Visual priorities:
- **Successful credit purchases** use a gold/accent treatment, a small purchase icon, and high priority. They must appear above ordinary reset notices when newly received.
- Daily credit reset notices use a neutral/white treatment with a refresh/calendar icon.
- Rank promotions use a distinctive tier-color treatment.
- Admin credit adjustments and account status changes use clear, appropriately labeled activity notices.
- Tool completion notices may appear only where useful; avoid flooding the announcement center with every minor interaction.

Each announcement row includes:
- Event icon and event type.
- Short title.
- Human-readable details.
- Exact timestamp in WIB (`Asia/Jakarta`).
- Read/unread state.
- Optional link to Wallet, Purchase History, Profile, or relevant Tool operation.

Examples:
- `Daily credits refilled` — `800 credits were added. Your Tier 3 daily balance is now 1,250 / 1,250.`
- `Credits purchased` — `5,500 purchased credits have been added to your wallet.`
- `Rank upgraded` — `You reached Tier 4 — Maker.`
- `Credits adjusted` — `An administrator added 500 credits to your purchased balance.`

### Reset notification retention and pagination

- Only registered users receive daily refill announcements. Guest sessions never refill at 07:00 WIB and do not create reset announcements.
- Retain at most the **100 most recent daily-reset announcement records per user**. Older reset records may be removed/archived from this feed when the cap is exceeded.
- Successful purchase announcements are permanent transaction-linked records and must never be deleted by daily-reset cleanup.
- Other permanent account/financial records must be retained according to the audit/retention policy, not the reset-notice cap.
- Display reset notices and permanent purchase notices in one chronological feed, with new successful purchase notices visually prioritized (gold treatment and top-priority placement until read). Filtering by `All`, `Credit Resets`, `Purchases`, and `Account Activity` is recommended.
- Interpret the count rule as **up to 100 reset notices plus permanent purchase notices**. For example, 100 retained reset notices plus 1 purchase notice may result in 101 visible records. Paginate older purchase history using a cursor; never discard purchase history to satisfy the reset cap.
- Provide `Mark as read`, `Mark all as read`, and filter controls. Do not allow users to delete immutable payment/audit records.
- A successful registered refill creates an announcement containing: previous daily balance, tier cap, refill amount actually added, resulting daily balance, and exact WIB time. Example: `Daily credits refilled` — `800 credits added (200 → 1,000 / 1,000).`
- If the account is already at its cap, the system may still record the successful scheduled check with `0 credits added`; display it as an informational neutral notice so the user can see that the scheduled refill ran without accumulating extra credits.


---

# 19. Daily Credits, Usage Pricing, and Rank Progression

## 19.1 Wallet balance model

Keep two balances separate:

1. **Daily credits** — a capped balance that is topped up to the user's tier allowance at the assigned daily reset slot. The reset does NOT add the full allowance on top of the remaining balance. Existing unused daily credits carry forward, but the balance never accumulates above the current tier cap.
2. **Purchased credits** — added after verified payment or authorized admin grant; they are separate from daily credits, do not expire through the daily reset, and remain available until spent or adjusted through an audited action.

Suggested initial allowances and caps:
- Guest: **500 one-time credits** per recognized guest session/risk identity. No daily reset, no refill at 07:00 WIB, no reset announcement, and no persistent rank progress. Once depleted, prompt the visitor to sign in/register.
- Registered Tier 1: **1,000 daily balance cap**. At the scheduled reset, refill only the missing amount needed to reach 1,000.
- Higher registered tiers: higher daily balance caps as shown in the tier table. The reset tops the current balance up to the tier cap; it never adds the full cap on top of the existing balance.
- Admin / Moderator special role: unlimited tool allowance, displayed as `UNLIMITED`; still log tool usage and resource consumption for monitoring.

### Refill-to-cap examples (Tier 1, 1,000-credit cap)

| Balance immediately before reset | Credits refilled | Balance after reset |
|---:|---:|---:|
| 0 | 1,000 | 1,000 |
| 200 | 800 | 1,000 |
| 750 | 250 | 1,000 |
| 1,000 | 0 | 1,000 |

For a higher tier, use that tier's configured cap. Example: Tier 3 cap = 1,250; a remaining balance of 300 receives 950, ending at 1,250. This is a refill to the cap, not a daily grant that stacks.

When a tool operation costs credits:
- Deduct daily credits first.
- If the daily balance is insufficient, deduct the remaining amount from purchased credits.
- If combined available balances are insufficient, show a custom low-credit dialog with the exact shortfall and links to Buy Credits or wait for the next reset.
- Deduction must happen on the trusted backend in an atomic transaction before processing begins, or using a safe reservation/settlement workflow.
- Refund reserved credits if processing fails for a reason attributable to the service; write a ledger reversal rather than editing/deleting the original transaction.
- Never let the browser set its own cost, balance, tier allowance, or payment credit grant.

## 19.2 Daily refill schedule — 07:00 WIB, staggered

Registered daily balances are refilled toward their current tier cap according to `Asia/Jakarta` time, beginning at 07:00 WIB. Do not process every registered account at exactly 07:00. Guest balances are excluded because guest credits are one-time and do not refill.

Use a stable, deterministic cohort assignment:
- Divide registered accounts into reset cohorts.
- Each cohort is scheduled at a 5-minute interval, beginning at 07:00 WIB.
- Example: Cohort A at 07:00, B at 07:05, C at 07:10, D at 07:15, and so on.
- Assign each account to a cohort using a stable server-side hash of its account ID, so the user's reset slot remains predictable and does not change randomly each day.
- Make reset window/cohort count configurable by an administrator. Do not assume one account per five-minute interval; process a batch of accounts per slot to scale.
- Show the user's next reset time on Wallet/Profile, for example `Next refresh: 07:10 WIB`.
- On successful refill, calculate `refill_amount = max(0, tier_daily_cap - current_daily_balance)`. Add only `refill_amount`; do not add the full tier allowance to the existing balance.
- Example: Tier 1 cap 1,000 and remaining 200 means refill 800, resulting in 1,000. If the remaining balance is already 1,000, refill 0 and keep 1,000. If the user has 0, refill 1,000.
- The daily balance must never exceed the current tier cap. If an allowance is reduced below the user's current daily balance, clamp to the new cap through a clearly logged adjustment; never silently remove credits.
- Record every scheduled refill check in an idempotent per-user/per-day ledger event with `balance_before`, `tier_cap`, `refill_amount`, and `balance_after`, so retries cannot refill twice.
- Create the reset/refill announcement only after the operation succeeds. Show the exact amount actually added; if the user was already at cap, show `0 credits added — your daily balance was already full`.
- If a user's tier changes before the reset slot, use the tier active at the moment the reset is committed.
- Guest sessions are not reset/refilled, receive no reset announcements, and do not enter the registered-user reset queue. Their initial 500-credit allowance remains depleted once spent unless they authenticate and transition to a registered account.

The staggered schedule is a queue/batching strategy, not a promise that every account is processed exactly at 07:00. Its purpose is to smooth load while giving each user a predictable five-minute cohort time. Each account's refill event records the exact scheduled/processed WIB timestamp and the amount added.

## 19.3 Nine public tiers plus special Tier 10

Create nine public progression tiers. Tier 10 is a reserved system role for Admin / Moderator and is not earned through normal XP.

Suggested initial tier names, colors, XP thresholds, and daily credits:

| Level | Tier | Accent color | Cumulative XP | Daily balance cap |
|---:|---|---|---:|---:|
| 1 | Starter | Slate / gray | 0 | 1,000 |
| 2 | Explorer | Teal | 100 | 1,100 |
| 3 | Builder | Blue | 300 | 1,250 |
| 4 | Maker | Cyan | 700 | 1,500 |
| 5 | Developer | Green | 1,500 | 1,800 |
| 6 | Engineer | Violet | 3,000 | 2,200 |
| 7 | Architect | Purple | 5,500 | 2,700 |
| 8 | Innovator | Magenta | 9,000 | 3,300 |
| 9 | Pioneer | Gold | 15,000 | 4,000 |
| 10 | Admin / Moderator | Special neutral / gold system badge | Assigned by role | Unlimited |

These are proposed launch values. Make tier names, colors, XP thresholds, and daily allowances editable in Admin Settings. Do not hardcode them into UI components.

Tier display:
- Show badge, level number, tier name, XP progress, and next reward.
- Use the tier's accent color sparingly for badge/border/progress, not the entire page.
- Tier 10 displays `ADMIN` or `MODERATOR` according to the actual role, with `UNLIMITED CREDITS` where applicable.
- If a user loses a moderator/admin role, restore the appropriate public tier based on their XP; do not delete their earned XP.

## 19.4 Rank XP earning rules

Rank progress should reward genuine use while keeping normal tool usage as a small contribution.

Suggested defaults:
- Successful simple tool operation: +1 XP.
- Successful medium-complexity operation: +2 XP.
- Successful intensive operation: +3 XP.
- Failed, cancelled, or abandoned operation: 0 XP.
- Tool XP is granted only once per completed operation ID.
- Apply a configurable daily XP cap for tool usage (suggested 20 XP/day) and diminishing returns for repetitive farming of the same action.

Successful credit purchase progression:
- Award a modest purchase XP based on the confirmed paid amount, suggested **1 XP per Rp1,000 actually paid**, rounded down.
- Example: Rp25,000 successful purchase = +25 XP; Rp45,000 = +45 XP.
- Only grant XP after a verified, non-test `payment.success` event.
- Use transaction ID idempotency so webhook retries never award XP twice.
- Do not award purchase XP for pending, expired, failed, or sandbox transactions.
- Display purchase XP as a separate line in the announcement and rank history.

Admin credit grants/adjustments do not automatically generate rank XP. If admins need to make a moderation exception, record a separate audited XP adjustment.

## 19.5 Tool usage pricing and quality / effort levels

Each Useful Tool must have its own server-side pricing table. The charge depends on actual processing options and resource intensity, not an arbitrary frontend value.

For Image Upscaler / Enhance Image, use this initial reference supplied by the owner:
- 8× enhancement: reference price of 1,000 credits per completed operation.
- 16× enhancement: reference price of 2,000 credits per completed operation, subject to final owner confirmation before production. This is intentionally a high-effort option: a Tier 1 user with a 1,000-credit daily cap may need purchased credits or a higher tier to run it.
- Intermediate or additional scales (2×, 4×, 6×, 10×, 12×, 14×) must have an editable pricing row in Admin Settings.
- The price shown before execution must state whether it is per operation and the exact debit split between daily and purchased balances.
- Do not infer that a 2,000-credit wallet balance covers multiple 16× runs. Configure the actual per-operation rate explicitly in the admin rate card and obtain owner confirmation before enabling production billing.

For other tools:
- Set tool-specific rates based on file size, output quality, resolution, duration, page count, complexity, and compute cost where relevant.
- Show the exact credit cost before the user starts processing.
- Show a clear cost breakdown when multiple options affect price.
- Provide a friendly confirmation for unusually expensive operations.
- Do not charge for simply opening a tool, previewing settings, or cancelling before processing starts.
- Use reservation/settlement and refund rules to handle failure consistently.

## 19.6 Buy Credits page

Create a polished wallet top-up page with preset packs and a custom amount calculator.

Initial pricing:

| Package | Credits | Price | Offer |
|---|---:|---:|---|
| Starter | 500 | Rp2,500 | Minimum purchase |
| Basic | 1,000 | Rp5,000 | Standard rate |
| Plus | 5,500 | Rp25,000 | Bundle bonus |
| Pro | 10,000 | Rp45,000 | Bundle bonus |
| Custom | User-defined | Rp5 per credit | No discount |

Rules:
- Minimum custom purchase: 500 credits / Rp2,500.
- Custom packs have no discount or bonus.
- Bundle discounts apply only to explicit preset packages.
- Prices, package credits, enabled/disabled status, and labels are editable from Admin Settings.
- Display purchased credits as permanent wallet balance, separate from daily credits.
- Show a transparent summary: package, base amount, provider fees if charged to buyer, total amount, and credits to be received.
- Do not promise that provider fees are zero. Use the actual `total_amount` returned by the payment provider where available.
- Include Purchase History and transaction status: Pending, Paid, Expired, Failed, Refunded/Adjusted (where supported by the platform's actual process).

## 19.7 Credit purchase announcements

On a verified successful purchase:
- Add the purchased credits to the permanent wallet balance exactly once.
- Add the purchase XP exactly once.
- Create a gold-highlighted announcement and a permanent transaction ledger entry.
- Display the package, amount paid, credits received, transaction reference, and timestamp.
- Place the announcement above ordinary reset notices while unread / newly received.
- Never remove purchase history during daily reset cleanup.

---

# 20. User Ranking, Activity, and Announcements Screens for Stitch

Stitch should create these additional screens and states:

## 20.1 User Profile / Account Overview

- Avatar and display name.
- Verified email indicator.
- Role badge and tier badge.
- XP progress bar and next-tier threshold.
- Daily credits and purchased credits displayed as separate wallet cards.
- Next reset time in WIB.
- Recent announcements.
- Usage summary and recent tool activity.
- Profile settings and security entry points.

## 20.2 Announcements Center

- Page title: `Announcements`.
- Unread count.
- Filter tabs: `All`, `Credit Resets`, `Purchases`, `Rank`, `Account`.
- Gold purchase notices at the top when unread/new.
- Neutral reset notices with exact amount refreshed and reset time.
- Rank-up notice with old tier → new tier.
- Empty, loading, unread, and paginated states.
- Show an example of 100 retained reset announcements plus permanent purchase announcements beyond that count.

## 20.3 Wallet / Credit Usage

- Daily credit balance.
- Purchased credit balance.
- Tier allowance.
- Next reset countdown/time.
- Recent credit ledger.
- Tool cost preview.
- Buy Credits CTA.
- Empty and low-credit states.

## 20.4 Buy Credits / Checkout

- Preset package cards.
- Custom credits calculator with live Rupiah total.
- Selected package summary.
- QRIS payment state with QR image placeholder, transaction ID, expiry timer, total amount, and `Check payment` fallback action.
- Pending / success / expired / failed states.
- Success screen showing credits received and rank XP earned.
- Clear distinction between purchased credits (permanent) and daily credits (reset).

---

# 21. Expanded Admin Control Center — Accounts, Roles, Wallets, Payments, and Announcements

The admin panel must control the account, credit, rank, payment, and notification systems, in addition to content management.

## Admin Access Verification — Required Before Entering the Admin Control Center

Admin Access Verification is a mandatory access gate between the user's normal authenticated session and the Admin Control Center. A user must complete this flow before entering the Admin Overview or any protected admin route.

The required sequence is:

`Check Email → Check Status → Verification → Result`

### 1. Check Email

- Use the email address belonging to the currently authenticated account; do not ask the user to enter an arbitrary email address.
- Display the email in a masked format for privacy.
- Confirm that the account has a verified email address before continuing.
- The verification challenge must be delivered only to the verified email associated with that authenticated account.
- If the user has no active authenticated session, redirect to the existing NYRVEN Login flow and return to Admin Access Verification after successful sign-in.

### 2. Check Status

Perform this check on the trusted backend before issuing an admin verification challenge:

- Confirm that the authenticated account has an eligible server-assigned Admin or Moderator role.
- Confirm that the account is active and is not Suspended or Banned.
- Confirm that the account has the required permission to access the Admin Control Center.
- Keep Moderator access restricted to the modules and actions granted by its actual permissions; do not treat every Moderator as a full Admin.
- Roles, account status, and permissions must come from authoritative backend data, never from frontend state, editable profile fields, or client-provided role claims.

If the account is not eligible, show an Access Denied result and do not issue an admin verification challenge or create an admin session.

### 3. Verification

After the email and account-status checks pass, require a fresh email verification challenge before granting admin access.

- Send a new six-digit, one-time verification code to the masked, verified account email.
- Bind the challenge to the authenticated user, current authentication session, and the specific admin-access verification request.
- Do not reuse a registration, login, or password-recovery OTP challenge.
- Use the existing configurable OTP security defaults unless the owner explicitly changes them: 5-minute expiry, 60-second resend cooldown, and a maximum of 5 verification attempts per challenge.
- Invalidate the challenge after successful use, expiry, replacement by a newly issued code, or the configured attempt limit.
- Store only a secure hash of the OTP on the server. Never expose or log the plaintext code.
- Apply server-side rate limits and prevent replay or reuse of a successful verification challenge.
- Provide clear Invalid Code, Expired Code, Resend Cooldown, Too Many Attempts, Delivery Failure, and Network / Server Error states.

### 4. Result

Show a distinct result state after verification:

**Verification Success**
- Confirm that admin access has been granted.
- Create a server-controlled, session-bound admin access grant.
- Redirect the user to the Admin Overview or the originally requested authorized admin route.
- Continue enforcing role and permission checks on every protected admin page and sensitive action; successful entry verification does not grant permissions beyond the account's assigned role.

**Verification Failed / Expired**
- Do not grant admin access.
- Keep the user outside all protected admin routes.
- Allow retry or a new verification challenge when policy permits.

**Access Denied**
- Use this state for an ineligible role, suspended/banned account, missing permission, or other authorization failure.
- Provide a safe route back to the public NYRVEN site or normal account area.
- Do not reveal internal security rules, sensitive account details, or privileged role information unnecessarily.

### Access and routing requirements

- Admin Access Verification is a required gate before the Admin Control Center, not a replacement for normal NYRVEN login.
- Direct navigation to `/admin` or any protected admin route must not bypass verification.
- An authenticated but ineligible user must receive Access Denied, not an admin verification challenge.
- Expired or revoked admin access grants must return the user to verification before protected access resumes.
- Sign-out, account changes, role revocation, suspension, or ban must invalidate the applicable admin access grant.
- Enforce authorization on the backend for every admin API and action, even when the user has passed the access gate.

### Required Admin Verification prototype states

Design and connect the following states in Stitch Play mode:

1. Check Email — checking current authenticated email.
2. Check Email — verified email confirmed and masked destination displayed.
3. Check Email — email not verified / unavailable.
4. Check Status — checking role, account status, and permissions.
5. Check Status — eligible Admin.
6. Check Status — eligible Moderator with permission-limited access.
7. Check Status — unauthorized role / insufficient permission.
8. Check Status — suspended or banned account.
9. Verification — six-digit OTP entry, expiry countdown, and resend cooldown.
10. Verification — invalid code.
11. Verification — expired code.
12. Verification — too many attempts / rate limited.
13. Verification — delivery or network failure.
14. Result — verification success and Continue to Admin.
15. Result — verification failed / access denied.
16. Session expired or revoked — return to Admin Access Verification.

Use the existing NYRVEN design system, shared desktop content alignment, typography, buttons, status states, motion rules, and Reduce Motion behavior. This is a dedicated pre-admin access flow; do not redesign the normal Login or Register screens.

## 21.1 Admin navigation additions

Add these modules to the existing Admin Control Center:
- User Management.
- Roles & Permissions.
- Wallets & Credit Adjustments.
- Credit Pricing / Tool Rate Cards.
- Rank & Tier Settings.
- Announcements Management.
- Daily Reset Queue / Reset Monitor.
- Payment Packages.
- QRIS Transactions.
- Payment Webhook Logs.
- Payment Reconciliation.
- Email / OTP Delivery Logs (never display OTP contents).
- Risk & Abuse Review.
- Audit Logs.

## 21.2 User Management table

Columns:
- Avatar / display name.
- Email and verification status.
- User ID.
- Role.
- Tier / rank.
- Daily credits remaining.
- Purchased credits remaining.
- XP.
- Account status: Active, Suspended, Banned.
- Last active.
- Joined date.
- Actions.

Table behavior:
- Sort by columns.
- Search by name, email, or user ID.
- Filter by role, tier, status, join date, and recent activity.
- Paginate server-side.
- Select rows for safe bulk actions where appropriate.
- Use confirmation dialogs for ban, unban, suspend, role changes, and wallet adjustments.
- Do not expose raw IP addresses in ordinary tables.

## 21.3 User detail / moderation drawer

Show:
- Profile details.
- Account status and verification.
- Role and permission summary.
- Rank, XP history, and tier progression.
- Daily wallet and purchased wallet separately.
- Credit ledger and purchase history.
- Tool usage history.
- Announcement history.
- Risk signals in a restricted admin-only panel.
- Internal moderation notes, restricted to authorized roles.

Admin actions:
- Ban / unban.
- Suspend / restore.
- Change role among available roles.
- Grant or deduct purchased credits with a reason.
- Adjust daily credits with an expiry/reset rule and a reason.
- Adjust XP with a reason and audit entry.
- Trigger a manual reset only through a protected, idempotent operation.

Role editing should be flexible but protected:
- Roles are server-authoritative, never user-editable from profile settings.
- Only authorized Admin/Owner roles can change a user's role.
- Prevent accidental removal/demotion of the last owner/super-admin account.
- Record old role, new role, actor, timestamp, and reason in immutable audit logs.
- Moderator permissions should be configurable but default to moderation/report handling, not payment secrets or role administration.

## 21.4 Wallet adjustment workflow

Admin grant/deduct dialog:
- Select wallet: Purchased Credits or Daily Credits.
- Amount.
- Reason (required).
- Optional reference/ticket.
- Preview before/after balance.
- Confirmation.
- Result toast and ledger record.

Never silently overwrite a balance. Use immutable credit ledger entries and calculate balances from trusted transactions or a transactionally maintained balance with a matching ledger.

## 21.5 Admin credit / pricing controls

- Edit daily credit allowance per tier.
- Edit guest daily allowance.
- Edit reset cohort window and interval (default 5 minutes).
- View upcoming reset cohorts and counts.
- Retry failed reset jobs safely.
- Edit tool rate cards and quality/effort multipliers.
- Edit preset credit packages and custom minimum/price.
- Enable/disable a package or a tool option.
- Preview a user's cost before publishing a pricing change.
- Version pricing changes and record who changed them.

## 21.6 Admin rank settings

- Edit tier names, colors, XP thresholds, daily allowances, and badge styles.
- Edit XP awards for simple/medium/intensive successful tool operations.
- Edit purchase XP ratio.
- Configure daily tool XP cap and repetitive-action diminishing returns.
- Preview user progression under the proposed settings.
- Never automatically rewrite historical XP entries when thresholds change; recalculate displayed tier from the current config while preserving the ledger.

## 21.7 Announcements administration

- View announcement delivery status and cohort reset events.
- Publish a global announcement with title, body, severity, and optional expiry.
- Target all users, selected tiers, selected roles, or selected users.
- Preview dark/light appearance and mobile layout.
- Keep purchase and credit-ledger notices system-generated and immutable; admins must not edit transaction facts.
- Failed/queued announcement delivery must be retryable without duplicating the reset or credit award.

## 21.8 Admin analytics and revenue chart

Use the requested **smooth mountain / area chart**:
- Smooth curved line, restrained gradient fill below the curve, dark/light theme support.
- No sharp angular line joins.
- Time filters: 24 hours, 7 days, 30 days, 90 days, custom range.
- Metric switcher: Gross paid, provider fees, net revenue (only if reliably known), completed payments, pending payments, refunds/adjustments.
- Distinguish payment amount from provider fee and credits issued.
- Do not call gross payment volume “profit”.
- Hover tooltip shows exact timestamp, amount, and transaction count.
- Include summary cards: total paid, completed orders, average order value, pending orders, failed/expired orders, credits sold, and credits consumed.
- Add user growth, active users, tool usage, and credit consumption charts.

## 21.9 Sorting and list behavior

All data tables and admin lists must support:
- Sort ascending/descending on meaningful columns.
- Search.
- Filters.
- Pagination.
- Clear filters.
- Loading skeletons.
- Empty state.
- Error state.
- Mobile responsive row/card fallback.
- Bulk action only when safe and meaningful.

---

## 21.10 Project & Mini Project Publishing Script

Add a **Publishing Script** feature directly inside the Admin Projects and Admin Mini Projects create/edit workflows. Its purpose is to let the owner ask ChatGPT to prepare a structured publishing script for a project, then import that script into the admin form instead of manually entering every field.

### Entry points and workflow

- The `New Project` and `New Mini Project` forms must each provide two modes: `Manual Entry` and `Script Import`.
- In `Script Import`, provide `Copy ChatGPT Prompt`, `Paste Script`, and optional `.json` file-import actions. The copied prompt must identify whether the requested script is for a Project or a Mini Project and include the matching NYRVEN schema and content rules.
- The owner can give ChatGPT the available project information and ask it to return a valid NYRVEN Publishing Script. The admin panel does not need a direct ChatGPT API connection for this workflow; it must support copying the prompt and importing ChatGPT's resulting script.
- Provide a readable script editor with syntax highlighting, plus `Validate Script` and `Preview Import` actions.
- After validation, show a field-mapping preview that makes it clear which values will populate which admin fields. Show missing required information, invalid values, unsupported fields, and warnings before applying anything.
- `Apply to Form` populates the matching Project or Mini Project fields. The imported content becomes a **Draft** by default; importing a script must never publish content automatically.
- The owner can switch back to `Manual Entry` and edit every populated field before saving. Normal permission checks, required-field validation, save, publish, and archive workflows remain in force.
- When importing into an existing draft or editing an existing entry, require the owner to select the target and confirm the update. Show a before/after change preview; never silently overwrite an existing record or a published page.
- Missing or unconfirmed information must remain blank or be marked as needing input. ChatGPT must not invent project capabilities, release dates, versions, technology, requirements, screenshots, URLs, or other facts.

### Publishing Script data format

- Use a versioned, structured JSON data format with a recognizable format identifier, `schema_version`, `content_type` (`project` or `mini_project`), and a `content` object.
- The Project schema must map to the Project detail fields already defined in this brief: title, slug, short description, full overview, status, version, category, platforms, external URL, purpose/problem, features, how-it-works steps, preview/media references, requirements, technology stack, release date when known, changelog, limitations/notes, and related projects.
- The Mini Project schema must map to its existing detail fields: title, slug, full description, status, category, platforms, purpose, what it does, functions, how-to-use steps, preview/media references, requirements, limitations, technology notes, last-updated date when known, destination URL, and optional embedded-demo URL when appropriate.
- Use predictable arrays and objects for repeatable items such as features, steps, previews, changelog entries, and technology labels. The importer must map each item to the corresponding repeatable form controls.
- Unknown or unavailable values must be represented with empty strings, `null`, or empty arrays according to the schema. The generated script must not fill gaps with guesses.
- Media references may point to an already uploaded asset or a valid external media URL. The script must not embed large binary files or base64 image payloads; new media must use the existing asset upload controls.
- Validate schema version, content type, field types, required values, allowed status values (`ACTIVE` / `ENDED`), and URL format. Report errors against the relevant field and allow the owner to correct the script before import.

### Security and publishing rules

- Treat the Publishing Script strictly as structured content data, not executable code. Parse JSON with a safe parser; never use `eval`, execute imported JavaScript, run shell commands, or interpret arbitrary HTML from a script.
- Sanitize text and validate URLs before saving or rendering imported content. Reject executable payloads, unsafe URL schemes, and unsupported data rather than attempting to run them.
- Keep authorization server-side. Only admins with the relevant content-management permission may import, create, update, publish, or archive Projects and Mini Projects.
- Record script import, validation, draft creation/update, and publish actions in the admin audit log with actor, target content ID, timestamp, and action result.

### Required UI states

- Empty script editor with a copy-prompt action.
- Script pasted / file selected.
- Validating and validation-success states.
- Invalid JSON, unsupported schema version, wrong content type, missing-field, and unsafe-value errors.
- Field-mapping and public-page preview before import.
- Draft populated from script, manual editing, update confirmation, and import failure states.

## 21.11 Changelog Publishing & Editing Script

Add a **Changelog Publishing Script** workflow directly inside the Admin Changelog create/edit experience. The owner must be able to create a new release entry or prepare edits to an existing release using a structured script generated with ChatGPT, instead of manually entering every changelog field.

### Entry points and workflow

- Add an `Admin Changelog` management screen with a release list and create/edit actions.
- Both `New Release` and `Edit Release` forms must provide two modes: `Manual Entry` and `Script Import`.
- In `Script Import`, provide `Copy ChatGPT Prompt`, `Paste Script`, and optional `.json` file-import actions.
- The copied prompt must identify the requested content type as a NYRVEN Changelog Release and include the exact schema, release-field definitions, and content rules from this section.
- The owner can provide ChatGPT with verified notes about a release and ask it to produce a valid NYRVEN Changelog Publishing Script. A direct ChatGPT API connection is not required; the workflow must work through copying the prompt and importing ChatGPT's resulting script.
- Provide a readable JSON editor with syntax highlighting and `Validate Script` and `Preview Import` actions.
- After validation, show a field-mapping preview for version, release title, release date, summary, optional tag, Added, Changed, Fixed, and related references. Clearly identify missing required information, invalid values, unsupported fields, and warnings.
- `Apply to Form` populates the matching Changelog fields. Imported content becomes a **Draft** by default. Importing a script must never publish a release automatically.
- The owner can switch to `Manual Entry` and edit all populated values before saving, previewing, publishing, or archiving the release.
- When editing an existing release, require the owner to select the target release and confirm the update. Show a before/after comparison of changed fields. Never silently overwrite a published release or another existing record.
- Preserve the original release date and version unless the owner explicitly changes them and confirms the update.
- ChatGPT must not invent version numbers, release dates, features, fixes, project names, URLs, or technical claims. Unknown details must remain empty or be marked as needing owner input.

### Changelog Publishing Script data format

- Use a versioned structured JSON format with a recognizable format identifier, `schema_version`, `content_type` set to `changelog_release`, and a `content` object.
- The `content` object must support:
  - `version`: release version or label.
  - `title`: release title, if supplied.
  - `date`: release date in the configured date format.
  - `summary`: concise release overview.
  - `tag`: optional configured release tag.
  - `added`: array of new features or additions.
  - `changed`: array of modifications or improvements.
  - `fixed`: array of bug fixes or corrections.
  - `related_items`: optional references to existing NYRVEN Projects, Mini Projects, or Useful Tools.
  - `release_notes`: optional additional notes.
- Each entry in `added`, `changed`, and `fixed` should be a structured object containing a short `title` and a clear `description`. Optional references may identify a related internal item using its existing ID or slug; do not create destination URLs from guesses.
- Validate schema version, content type, field types, date format, allowed tag values, and required fields. The release version/label, release date, and summary are required before publication.
- Unknown or unavailable values must be represented with `null`, empty strings, or empty arrays according to the schema. Do not fill missing details with guesses.
- Reject unknown fields when they cannot be safely mapped, and show a readable validation warning instead of silently discarding content.

### Security, editing, and publishing rules

- Treat a Changelog Publishing Script strictly as structured content data, not executable code.
- Parse JSON with a safe parser. Never use `eval`, execute imported JavaScript, run shell commands, or interpret arbitrary HTML from a script.
- Sanitize text and validate internal references before saving or rendering imported release content.
- Keep authorization server-side. Only admins with the relevant changelog/content-management permission may import, create, update, publish, or archive release entries.
- Do not let the Script Import workflow bypass normal validation, review, or publish permissions.
- Record script import, validation, draft creation/update, publish, edit, and archive actions in the admin audit log with actor, target release ID, timestamp, and action result.
- Preserve a clear release history. Editing a published entry must require explicit confirmation and create an auditable revision record; do not silently replace the previous published content.

### Required UI states

- Changelog release list with search, sorting, filters, and pagination.
- Empty release list state.
- Manual Entry form.
- Empty script editor with a Copy ChatGPT Prompt action.
- Script pasted or JSON file selected.
- Validating and validation-success states.
- Invalid JSON, unsupported schema version, wrong content type, missing-field, invalid-date, unsupported-tag, and unsafe-value errors.
- Field-mapping preview and release preview before import.
- Draft populated from script.
- Manual editing after import.
- Existing release selection and before/after update confirmation.
- Save draft, publish, archive, and import failure states.

---

# 22. Payment Integration — BuatQris API (Node.js Backend)

This section records the BuatQris integration information supplied by the owner. Use it as the implementation reference, but verify endpoint behavior and webhook requirements against the merchant dashboard documentation before production launch.

## 22.1 Credential handling

BuatQris authentication uses:
- `Account ID`.
- `Secret Token`.

Store them as server environment variables, for example:
- `BQ_ACCOUNT_ID`.
- `BQ_SECRET_TOKEN`.

Never place Account ID + Secret Token together in browser JavaScript, Stitch prototypes, public environment variables, mobile apps, or client bundles. Only the trusted backend may call BuatQris directly.

Suggested server config:
- `BQ_API_URL=https://api.buatqris.site`.
- `BQ_ACCOUNT_ID=...`.
- `BQ_SECRET_TOKEN=...`.
- `BQ_CALLBACK_URL=https://your-domain.example/api/webhooks/buatqris`.
- `BQ_QRIS_METHOD=qris_two` (configurable).
- `BQ_FEE_BY=user` (or `buyer`, configurable).

Do not put real credentials in this Markdown file or source control.

## 22.2 Create QRIS transaction

Method:
- HTTP `POST`.
- URL: `https://api.buatqris.site`.
- Header: `Content-Type: application/x-www-form-urlencoded`.

Form fields supplied by the owner:
- `action=api_create_qris` (required).
- `account_id` (required).
- `secret_token` (required).
- `amount` (required, Rupiah transaction amount).
- `description` (optional, e.g. `NYRVEN credit order #INV-1024`).
- `qris_method` (optional; default `qris_two`).
- `callback_url` (optional; transaction-specific webhook URL).
- `fee_by` (optional; `user` default or `buyer`).
- `test=1` (optional sandbox mode).

Supported QRIS methods per supplied notes:
- `qris_two` (default).
- `qris_three`.
- `qris_one`.
- `qris_four`.
- `qris_five`.

If a selected standard method is inactive, the provider may route to another active method. `qris_five` is the exception and is never automatically redirected. The provider dashboard may change method availability, so expose enabled methods only after server-side configuration/verification.

`qris_five` / Qriskamu special requirements from the supplied guide:
- The owner's QRIS must be uploaded and Qriskamu activated in the merchant dashboard.
- Sufficient provider balance is required for service fee/unique code deductions.
- The Creatqris app must be running on the owner's phone for automatic confirmation.
- Do not select this method by default unless the owner has explicitly configured and tested it.

Fee behavior supplied:
- `fee_by=user`: fee is deducted from the merchant/provider balance.
- `fee_by=buyer`: fee is charged to the buyer.

Show the buyer the actual payable `total_amount` returned by the provider when available, not merely the base order amount.

## 22.3 Expected create response and QR presentation

The supplied success response includes fields such as:
- `success`.
- `data.transaction_id`.
- `data.qr_url`.
- `data.qris_image` (base64 data URL fallback).
- `data.payment_url`.
- `data.amount`.
- `data.total_amount`.
- `data.status` (e.g. `pending`).

Preferred presentation:
1. Render `qr_url` in an image element.
2. If the QR image fails to load and `qris_image` exists, use the base64 fallback.
3. Offer `payment_url` as an optional `Open payment page` action.
4. Display transaction ID, amount, total amount, status, and expiry only when the provider returns reliable expiry data.
5. Do not invent a payment countdown duration if the API does not provide one.

## 22.4 Recommended Node.js backend proxy

Create the QRIS transaction from the server only. The client sends a selected package ID or custom credit amount; the server validates the package and calculates the amount/credit grant from its own configuration. Do not trust `amount`, `credits`, or package discount fields supplied by the browser.

Example Express-style implementation skeleton (adapt to the actual database, auth middleware, and error handling):

```js
app.post("/api/payments/create-qris", requireUserOrGuestSession, async (req, res) => {
  try {
    // Resolve package from server-side config. Never accept arbitrary credits/price.
    const order = await createPendingCreditOrderFromValidatedRequest(req);

    const form = new URLSearchParams({
      action: "api_create_qris",
      account_id: process.env.BQ_ACCOUNT_ID,
      secret_token: process.env.BQ_SECRET_TOKEN,
      amount: String(order.amountIdr),
      description: `NYRVEN credit order ${order.orderCode}`,
      qris_method: process.env.BQ_QRIS_METHOD || "qris_two",
      fee_by: process.env.BQ_FEE_BY || "user",
      callback_url: process.env.BQ_CALLBACK_URL,
    });

    const response = await fetch("https://api.buatqris.site", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });

    const payload = await response.json();
    if (!response.ok || !payload?.success || !payload?.data?.transaction_id) {
      await markCreditOrderCreationFailed(order.id, payload);
      return res.status(502).json({ error: "QRIS transaction could not be created" });
    }

    await attachProviderTransaction(order.id, payload.data);

    // Return only display-safe payment information. Never return account_id or secret_token.
    return res.json({
      orderCode: order.orderCode,
      transactionId: payload.data.transaction_id,
      qrUrl: payload.data.qr_url || null,
      qrisImage: payload.data.qris_image || null,
      paymentUrl: payload.data.payment_url || null,
      amount: payload.data.amount,
      totalAmount: payload.data.total_amount,
      status: payload.data.status,
      creditsToReceive: order.creditsToGrant,
    });
  } catch (error) {
    // Log a safe error reference; do not log secrets or full payment credentials.
    return res.status(500).json({ error: "Unable to create payment", requestId: req.id });
  }
});
```

This is a structural example, not a drop-in production implementation. Add schema validation, authentication/session ownership checks, request timeouts, provider error parsing, transaction persistence, rate limiting, and monitoring.

## 22.5 Payment status check

Supplied request:
- `action=api_check_status`.
- `account_id`.
- `secret_token`.
- `transaction_id`.

Expected status values supplied:
- `pending`.
- `success`.
- `expired`.
- `failed`.

Supplied rate limits:
- `api_check_status`: once per 20 seconds per account + transaction.
- `api_create_qris`: 60 transactions per minute per account.

Use webhooks as the primary status signal. Use `api_check_status` as a fallback or a user-triggered reconciliation action, never poll more frequently than the provider's 20-second limit. Respect HTTP 429 `retry_after` and back off.

## 22.6 Webhook callback and signature validation

Supplied webhook header:
- `X-BuatQris-Signature: sha256=<hex>`.
- HMAC-SHA256 signature over the raw request body.

Supplied event names:
- `payment.success`.
- `payment.expired`.
- `payment.failed`.
- `withdrawal.pending`.
- `withdrawal.approved`.
- `withdrawal.rejected`.

Payment callback example fields supplied:
- `event`.
- `transaction_id`.
- `status`.
- `amount`.
- `total_amount`.
- `credit_amount`.
- `admin_fee`.
- `fee_by`.
- `qris_method`.
- `is_test`.
- `paid_at`.

Implementation requirements:
- Capture the exact raw request bytes before JSON parsing.
- Calculate HMAC-SHA256 with the correct secret specified by the current merchant guide.
- Compare signatures using a constant-time comparison.
- Reject invalid signatures with HTTP 401/403.
- Validate event name, transaction ID, expected order amount, order ownership, and environment.
- Use an idempotency key based on provider transaction ID + event type (and event ID if provided).
- Apply payment-success updates and purchased-credit ledger addition in one database transaction.
- If webhook retries arrive, return success without adding credits twice.
- Do not grant credits for `payment.expired`, `payment.failed`, unknown events, or test events in production.
- Match callback transaction to a previously created pending NYRVEN order. Do not accept an arbitrary transaction ID to credit an arbitrary account.
- Store sanitized webhook metadata and processing result for reconciliation; do not store secrets.
- Return HTTP 200 promptly after durable processing or enqueueing; make retries safe.

The guide's PHP HMAC illustration shows a `SECRET`, but the exact signing key must be confirmed in the current BuatQris merchant documentation. Do not assume or hardcode a key name without verification.

## 22.7 Credit fulfillment rules

- The server-side pending order stores user/session ID, selected package, expected Rupiah amount, exact credit grant, purchase XP rule, and order code before calling the provider.
- On verified `payment.success`, locate the pending order by provider transaction ID.
- Check the amount and currency/fee details against the order and provider response.
- Grant the exact configured package/custom credit quantity stored in the order, not an amount calculated from untrusted frontend data.
- Treat provider `credit_amount` as a provider field whose meaning must be confirmed; do not automatically use it as NYRVEN app credits.
- Mark payment paid and add purchased credits in the same atomic transaction.
- Create permanent purchase announcement and rank XP award exactly once.
- If a duplicate success callback arrives, do not re-grant credits or XP.
- Sandbox transactions (`is_test=true` or `test=1`) must never create real purchased credits or real revenue metrics.
- Keep pending/expired/failed orders visible in the user's history with clear states.

## 22.8 QRIS checkout visual states

Design these Stitch screens/states:
- Package selected.
- QRIS transaction creation pending.
- QR code ready.
- Waiting for payment.
- User opened provider payment page.
- Payment success.
- Payment expired.
- Payment failed.
- Status check rate-limited / retry available.
- Network interruption while preserving transaction reference.

The success state shows credits added, new purchased balance, purchase XP, and a link to Wallet / Announcements.

---

# 23. Privacy, Anti-Abuse, and Credit Integrity

The owner wants connection IP / device signals to reduce credit abuse, especially for guest access. Implement this carefully and transparently.

## 23.1 Guest abuse controls

- Use server-issued anonymous session IDs and signed cookies.
- Apply per-session quotas and rate limits.
- Use source IP as one risk signal, not the sole user identity.
- Use coarse device/browser signals only where lawful and disclosed; avoid invasive fingerprinting.
- Do not attempt to extract a user's private LAN IP address from browser scripts.
- Do not assume that every account sharing an IP belongs to one person; families, schools, offices, mobile carriers, and public Wi-Fi share IPs.
- Use a risk score combining session age, request rate, abuse patterns, and other proportionate signals.
- Avoid automatic permanent bans based only on a shared IP or a single device signal.
- Allow legitimate users to sign in to preserve account balances and reduce guest friction.

## 23.2 Data minimization

- Prefer a keyed/hash representation for IP risk correlation where practical; restrict access to any raw network metadata needed for security operations.
- Set a short, documented retention period for raw IP/security telemetry.
- Restrict risk review to authorized moderators/admins.
- Do not expose IP or fingerprint details in the public user profile.
- Disclose relevant security telemetry in the Privacy Policy.
- Provide a human review path for mistaken restrictions.

## 23.3 Credit ledger integrity

- Every credit grant, debit, reset, refund, admin adjustment, purchase, and reversal must create an immutable ledger record.
- Use integer credit units only.
- Use atomic database transactions for balance changes.
- Use idempotency keys for payment, reset, and tool job events.
- Never trust balance values sent by the client.
- Never delete financial ledger records to make a balance appear correct; create a compensating entry instead.
- Log actor, target user, amount, wallet type, reason, source event, timestamp, and before/after balance snapshot where appropriate.

---

# 24. New Stitch Deliverables and Screens

Add the following to the original Stitch deliverables list. These must share the same NYRVEN design system and include desktop and mobile variants where appropriate.

## 24.1 Authentication and user screens

15. Login screen.
16. Register screen.
17. Six-digit OTP verification screen.
18. OTP invalid / expired / resend states.
19. Forgot Password and Reset Password.
20. User Profile / Account Overview.
21. Announcements Center with reset and gold purchase announcements.
22. Wallet / Credit Usage.
23. Buy Credits package selection.
24. Custom Credit Calculator.
25. QRIS Checkout with QR, transaction status, and success/failure/expired states.
26. Purchase History.
27. Rank / Tier progression details.

## 24.2 Admin screens

28. Admin Access Verification — required pre-panel flow: Check Email → Check Status → Verification → Result.
29. Admin Overview with smooth mountain revenue chart.
30. Admin Projects CRUD list and create/edit forms.
31. Admin Mini Projects CRUD list and create/edit forms.
32. Admin Useful Tools catalogue and pricing configuration.
33. Admin User Management table.
34. User Detail / Moderation drawer.
35. Role and Permission editor.
36. Wallet / Credit grant-deduct dialog.
37. Daily Reset Queue / Cohort Monitor.
38. Rank & Tier configuration.
39. Announcement management and delivery status.
40. Credit package / custom pricing settings.
41. QRIS transactions and payment reconciliation.
42. Webhook event log.
43. Tool operation monitoring.
44. Analytics and reports.
45. Audit log viewer.
46. Admin system settings.
47. Admin Changelog Management list and release create/edit forms.

For screens 30 and 31, include both `Manual Entry` and `Script Import` modes. Design the script editor, copy-prompt action, JSON validation feedback, field-mapping preview, draft-population state, manual correction state, and safe update confirmation as part of the Project and Mini Project create/edit experiences. These are integrated form modes, not a separate top-level admin module.

For screen 47, include Changelog release CRUD and both `Manual Entry` and `Script Import` modes. Design the copyable ChatGPT prompt, JSON editor, validation feedback, field-mapping preview, release preview, draft-population state, manual correction state, existing-release selection, before/after update confirmation, and publish/archive actions. The script workflow is integrated into the Changelog create/edit forms, not a separate top-level admin module.

Stitch should use realistic mock data, but all monetary amounts, QR images, transaction IDs, users, and charts must be clearly prototype data until connected to real services.

---

# 25. Updated AI Studio Implementation Phases

The existing implementation phases should be extended as follows.

## Phase G — Authentication and accounts
- Firebase Authentication integration.
- Guest anonymous sessions.
- Account linking / upgrade from guest where ownership can be verified.
- Custom six-digit email OTP verification backend.
- Branded OTP email template and secure mail delivery.
- User profile and security settings.
- Server-side roles and permissions.

## Phase H — Wallet, credits, and ranking
- Daily and purchased wallets.
- Staggered 07:00 WIB reset cohorts at five-minute intervals.
- Idempotent reset scheduler and reset announcement records.
- Announcement center and reset retention rules.
- Tool-specific credit price tables.
- Credit reservation, deduction, refund, and immutable ledger.
- Nine public tiers and special Admin/Moderator Tier 10.
- XP awards for successful tools and verified purchases.
- Tier-based daily allowance configuration.

## Phase I — Payments
- Server-only BuatQris API integration.
- Environment-based Account ID and Secret Token.
- QRIS create transaction endpoint.
- QR rendering from `qr_url`, base64 fallback, and `payment_url` option.
- Raw-body HMAC webhook verification.
- Idempotent payment success fulfillment.
- Payment status reconciliation respecting rate limits.
- Purchase announcement and permanent transaction history.
- Sandbox test mode separated from production balances/revenue.

## Phase J — Admin Control Center
- Project and Mini Project Publishing Script import workflow, including versioned JSON schema, prompt/template copying for ChatGPT, safe parsing, validation, field mapping, preview, and draft creation/update.
- Changelog Publishing Script import workflow for creating and editing release entries, including versioned JSON schema, prompt/template copying for ChatGPT, safe parsing, validation, field mapping, release preview, draft creation/update, and auditable revisions to published entries.
- User management and moderation actions.
- Role editor and permission boundaries.
- Credit wallet adjustments.
- Tool pricing and package settings.
- Tier / XP / daily allowance settings.
- Reset cohort monitor.
- Announcement administration.
- Payment reconciliation and webhook logs.
- Smooth mountain revenue chart and analytics.
- Sorting, searching, filtering, pagination, and audit logs across admin lists.

## Phase K — Security and production readiness
- Firebase Security Rules review.
- Server-side authorization on every admin action.
- App Check where supported.
- Rate limiting and abuse detection.
- Privacy disclosures and telemetry retention.
- Payment webhook verification and replay protection.
- Idempotent reset and payment processing.
- Credit ledger reconciliation.
- Error monitoring, backups, and restore tests.
- End-to-end testing for guest, registered, moderator, and admin journeys.

Do not attempt to implement all tools, payments, auth, and admin workflows in a single AI Studio generation. Build the UI and shared data model first, then deliver each phase incrementally with tests.

---

# 26. Additional Acceptance Criteria — Accounts, Credits, Payments, Admin

## Account and announcement behavior
- [ ] Guest can use eligible tools without login.
- [ ] Guest receives a one-time 500-credit starter balance that does not refill; exhausted guests are prompted to sign in/register.
- [ ] Registered user starts with the configured Tier 1 daily allowance.
- [ ] Registered users receive refill announcements that show the actual added amount; guests do not.
- [ ] Refill formula is max(0, tier_daily_cap - current_daily_balance), so 200/1,000 becomes 1,000/1,000 after adding 800, while a full 1,000 balance receives 0.
- [ ] Guest anti-abuse uses a server-side anonymous ID and privacy-conscious risk signals; IP alone never blocks a shared network.
- [ ] Reset cohorts are spread at five-minute intervals beginning 07:00 WIB.
- [ ] Each account keeps a stable reset cohort.
- [ ] Reset jobs cannot grant the same daily allowance twice.
- [ ] Up to 100 daily-reset announcements are retained per user.
- [ ] Purchase announcements remain permanent and are not deleted by reset cleanup.
- [ ] Purchase announcements receive gold priority treatment.
- [ ] Announcement timestamps display in Asia/Jakarta time.

## Wallet and rank
- [ ] Daily and purchased credits are separate balances.
- [ ] Registered daily credits refill only to the tier cap; unused balance carries forward without stacking above the cap, while purchased credits remain permanent.
- [ ] Daily credits are consumed before purchased credits.
- [ ] All usage prices are visible before processing.
- [ ] Failed eligible operations receive a ledger-based refund.
- [ ] Nine public tiers have editable names, colors, XP thresholds, and daily credits.
- [ ] Tier 10 is reserved for Admin/Moderator and shows unlimited allowance.
- [ ] Tool XP is granted only on successful, idempotent completion.
- [ ] Purchase XP is granted only after verified live payment.
- [ ] Admin adjustments require a reason and create audit/ledger entries.
- [ ] Tool prices and tier allowances are configurable by authorized admins.

## BuatQris payment
- [ ] Account ID and Secret Token are server-only environment variables.
- [ ] Frontend never receives or stores Secret Token.
- [ ] QRIS creation uses the supplied POST form contract.
- [ ] QR display supports `qr_url` and base64 fallback.
- [ ] `payment_url` can be opened as an alternate checkout page.
- [ ] Provider `total_amount` is shown when returned.
- [ ] Webhook signature is verified against the raw body.
- [ ] Payment success is processed idempotently.
- [ ] Credits are granted from the server-side pending order, not client values.
- [ ] Test payments never issue real credits or count as revenue.
- [ ] Status polling respects provider rate limits and prefers webhooks.

## Admin Control Center
- [ ] Admin can create/edit/publish/archive Projects and Mini Projects.
- [ ] Project and Mini Project create/edit forms include a Script Import mode with a copyable ChatGPT prompt/template, versioned JSON import, validation, field-mapping preview, and draft-first application.
- [ ] Admin can create, edit, publish, and archive Changelog release entries.
- [ ] Changelog create/edit forms include Manual Entry and Script Import modes with a copyable ChatGPT prompt, versioned JSON import, validation, field-mapping preview, release preview, and draft-first application.
- [ ] Editing an existing or published Changelog release requires explicit target selection, before/after comparison, confirmation, and an auditable revision record.
- [ ] Project, Mini Project, and Changelog scripts are treated as structured data only, are never executed, and cannot silently overwrite or publish existing content.
- [ ] Admin forms include every field required by the internal detail pages.
- [ ] Admin can manage user status and roles with permission checks.
- [ ] Admin can grant/deduct credits with an audit reason.
- [ ] Admin can edit tiers, XP awards, prices, and reset schedule.
- [ ] Admin can inspect payment and webhook status.
- [ ] Admin can view smooth revenue and usage analytics.
- [ ] Tables support sorting, search, filters, and pagination.
- [ ] Sensitive account and payment secrets are never shown in admin UI.

---

# 27. Credit Refill and Guest Allowance Clarification (Authoritative Rule)

This section resolves the daily-credit interpretation and supersedes any earlier wording that described the daily allowance as a fresh additive grant or said unused daily credits expire at reset.

## Registered accounts: refill to cap, never stack

- Each public tier defines a **maximum daily-credit balance**, not an amount to add every morning.
- At the account's scheduled reset cohort, refill only the missing amount: `refill = max(0, tier_cap - current_daily_balance)`.
- After a normal successful refill, balance equals the tier cap. It must never become `current_balance + tier_cap`.
- Tier 1 example: cap 1,000; balance 200 → add 800 → new balance 1,000. Balance 1,000 → add 0 → remains 1,000. Balance 0 → add 1,000 → new balance 1,000.
- Higher tier example: cap 1,250; balance 300 → add 950 → new balance 1,250.
- Remaining daily credits stay available and count toward the next day's cap. They do not accumulate above the cap. Purchased credits remain a separate permanent balance and are not part of daily refill math.
- Announcements must report the actual refill amount, not the tier cap as if that whole amount had been newly granted.

## Guest accounts: one-time 500-credit starter balance

- A guest receives 500 starter credits once per recognized guest identity. This is **not** a daily allowance and is not refilled at 07:00 WIB.
- On first successful registration from a guest session, initialize the registered account with its Tier 1 daily cap of 1,000 credits. Do not add the guest remainder on top of the registered cap; the user receives the registered allowance, not 1,000 plus leftover guest credits.
- Guest activity does not generate daily-reset announcements or rank XP.
- Once guest credits are exhausted, the guest must sign in/register to receive registered-account refill-to-cap benefits.
- Guest records should not enter daily reset queues or generate announcement documents. Use a configurable retention/cleanup policy for inactive guest records and retain only the minimum anti-abuse data needed.
- Prevent easy repeat allocation with a server-owned anonymous guest ID, signed first-party cookie, server-side wallet record, and privacy-conscious risk signals. IP and device/browser signals are supporting abuse indicators, not absolute identity proof. Shared IPs and browser isolation make perfect cross-browser/device recognition impossible to guarantee without authentication or a supported, consented device credential.
- Never promise that switching browsers can always be identified. Use risk-based throttling/challenges and explain the approach in the Privacy Policy; do not block solely on shared IP.

## Daily refill example for announcement UI

For a Tier 1 account with a 1,000-credit cap:
- Previous balance: 200
- Refill credited: 800
- New balance: 1,000 / 1,000
- Announcement: `Daily credits refilled — 800 credits added. Your balance is now 1,000 / 1,000.`

For an account already at cap:
- Previous balance: 1,000
- Refill credited: 0
- New balance: 1,000 / 1,000
- Announcement: `Daily balance checked — you were already at your 1,000-credit cap. No additional credits were needed.`

# 28. Additional Owner Decisions Before Production

The following items are intentionally configurable or marked for confirmation:

1. **16× Image Enhance pricing:** the supplied example says 2,000 credits but also suggests that amount could cover three 16× operations. Confirm whether 2,000 credits is the cost per operation or a multi-use bundle.
2. **Reset window length:** default five-minute cohorts starting 07:00 WIB; choose how many cohort slots the system should spread across (for example, 60 minutes = 12 slots).
3. **BuatQris method:** default to `qris_two` unless the merchant dashboard confirms another preferred/active method. Do not use `qris_five` until its special requirements are tested.
4. **Fee policy:** choose `fee_by=user` or `fee_by=buyer` after reviewing the actual merchant fee behavior and checkout display.
5. **Email sender:** confirm the verified sender email/domain and whether Google Apps Script or another trusted mail service will deliver the OTP email.
6. **Admin owner account:** designate the initial owner/super-admin and recovery process before enabling role management.
7. **Privacy policy:** disclose guest session, IP-derived security signals, file-processing behavior, and data retention before production.

Do not invent real credentials, QR images, callback secrets, user identities, support accounts, or legal terms in the prototype.

---

# 29. Backend API Hosting — Cloudflare Workers (Authoritative Runtime Decision)

This section adds one infrastructure decision to the existing NYRVEN brief. It does not change the product scope, UI/UX, business rules, authentication provider, payment provider, credit rules, admin permissions, or any other existing requirement.

## 29.1 Required backend runtime

- **Cloudflare Workers is the required server-side runtime and API hosting platform for NYRVEN.**
- All application-owned backend/API endpoints must be implemented and served through Cloudflare Workers.
- The frontend generated in Google AI Studio must call the deployed Worker API over HTTPS. Do not put privileged business logic or provider credentials in browser code.
- Use the Cloudflare Workers module `fetch(request, env, ctx)` handler for incoming HTTP API requests. A router/library may be selected during implementation, but do not introduce a separate Express server or another production API host.
- Keep the frontend application and Worker API as clearly separated parts of the project so they can be developed, tested, configured, and deployed independently.
- Google AI Studio's own server-side runtime, if generated by its Build environment, must not silently replace Cloudflare Workers as NYRVEN's production API host. Treat any generated Node.js server code as a local prototype or migration reference only; move the required production API behavior into the Worker project.

## 29.2 Responsibilities handled by the Worker API

Use Cloudflare Workers for trusted server-side API operations across the existing NYRVEN scope, including:

- Guest-session issuance and validation, and registered-session/authentication-token verification.
- Custom email OTP challenge creation, verification, expiry, resend limits, and protected delivery requests.
- Server-authoritative role, account-status, permission, and Admin Access Verification checks.
- Wallet reads and mutations, daily/purchased credit accounting, credit reservations, deductions, refunds, immutable ledger writes, XP/rank updates, and idempotency checks.
- Daily reset cohort dispatch and related announcement records, preserving the existing 07:00 WIB schedule, five-minute cohort intervals, and currently unresolved cohort-window length.
- All BuatQris requests, payment status reconciliation, webhook receipt, raw-body signature verification, and idempotent payment fulfillment.
- Tool-operation authorization, server-side pricing, job coordination, usage recording, and access to external processing services where a tool requires server-side processing.
- Project, Mini Project, Changelog, and other authorized Admin Control Center APIs, including publishing/import workflows, audit events, and moderation actions.
- Report Bug submission and other existing application-owned API operations.

These responsibilities do not authorize changing any of the existing business rules. Continue to follow the relevant sections of this brief as the source of truth for each workflow.

## 29.3 Secrets, configuration, and provider credentials

- Store sensitive values as Cloudflare Worker Secrets, accessed through the Worker's `env` bindings.
- Store only non-sensitive configuration as ordinary Worker environment variables.
- BuatQris Account ID, Secret Token, webhook-signing material, mail-provider credentials, private service keys, and other privileged tokens must remain server-side and must never be exposed to the frontend, public build variables, Stitch exports, or client bundles.
- Keep development, staging, and production configuration separated. Never use production credentials or production payment fulfillment in a prototype or test environment.
- Do not commit secret values to source control or include real credentials in this brief.

## 29.4 Persistence and scheduled work

- Cloudflare Workers is the API runtime, **not a replacement for a persistent database**. Keep the data-storage provider/architecture as a separate explicit implementation decision; do not silently assume that Workers itself stores durable application records or introduce a database migration as part of this runtime change.
- All existing persistence requirements remain in force, including account ownership, wallet balances, immutable credit ledger records, payment orders, webhook event records, changelog revisions, admin audit logs, and idempotency records.
- Use a suitable Cloudflare-supported binding or external persistent data service only after its role and schema are explicitly defined. Do not store critical account, wallet, or payment state only in memory.
- Cloudflare Workers scheduled handlers / Cron Triggers may be used to dispatch periodic backend jobs. Cron schedules run in UTC, so convert and verify times explicitly against the existing `Asia/Jakarta` / WIB business schedule. Preserve the current five-minute cohort behavior and do not choose the unresolved total reset window/cohort count without owner confirmation.

## 29.5 API security and operational requirements

- Validate request method, content type, payload schema, field lengths, and allowed values at the Worker boundary.
- Authenticate sessions and authorize every protected operation on the server. Never trust role, permission, price, credit amount, wallet balance, payment status, or target ownership supplied by the client.
- Apply endpoint-appropriate rate limits, abuse controls, origin/CORS policy, and safe error responses.
- Verify payment webhooks against the exact raw request body before parsing or mutating payment state; retain the existing HMAC-SHA256 and idempotency requirements in Section 22.
- Use request IDs and sanitized operational logs. Never log OTP codes, secret values, private keys, or unnecessary sensitive user content.
- Handle retries safely and make payment, credit, reset, and tool-job state transitions idempotent.
- Add health/diagnostic endpoints only when they do not expose secrets or internal implementation details.
- Test Worker routes locally and in a non-production environment before deployment. Deploy and manage the Worker with Cloudflare's supported tooling (for example, Wrangler or the Cloudflare dashboard).

## 29.6 Compatibility with existing sections

- This is an additive infrastructure decision only. All existing product requirements, UI screens, visual design, data fields, business rules, provider contracts, and implementation phases remain unchanged.
- The Express-style code sample in Section 22.4 is retained as a **conceptual reference for the QRIS request and response flow only**. Do not deploy it as an Express/Node.js production server. Implement the same server-side validation, BuatQris request, safe response mapping, persistence, and error handling in a Cloudflare Worker API route.
- Preserve Firebase Authentication as the authentication provider specified in the existing brief. Cloudflare Workers hosts NYRVEN's trusted application APIs; it does not replace Firebase Authentication.
- Do not change the payment provider, database decision, frontend framework, routes, page designs, credits, pricing, reset logic, role model, or any other existing decision because of this section.

