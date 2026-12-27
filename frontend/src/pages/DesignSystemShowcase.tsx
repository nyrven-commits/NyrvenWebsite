import { useState } from 'react';
import { useMotion } from '@/app/MotionProvider';
import { useTheme } from '@/app/ThemeProvider';
import { useToast } from '@/app/ToastProvider';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardSkeleton,
  DataTableShell,
  Dialog,
  Drawer,
  EmptyState,
  ErrorState,
  Input,
  Popover,
  RestrictedState,
  Select,
  Textarea,
} from '@/components/ui';
import { AdminShell, AuthSplitShell, PublicShell } from '@/layouts';
import { ApiClientError, checkApiHealth } from '@/services/apiClient';

const LOGO_SRC = '/assets/nyrven-logo.png';

const COLOR_GROUPS = [
  {
    name: 'Dark Surfaces & Text',
    swatches: [
      { label: 'Background', hex: '#08090B' },
      { label: 'Elevated', hex: '#0D0F12' },
      { label: 'Surface', hex: '#111419' },
      { label: 'Raised', hex: '#171B21' },
      { label: 'Border', hex: '#252A32' },
      { label: 'Strong', hex: '#343B46' },
      { label: 'Text', hex: '#F4F5F7' },
      { label: 'Secondary', hex: '#A5AAB4' },
      { label: 'Muted', hex: '#7E8692' },
    ],
  },
  {
    name: 'Light Surfaces & Text',
    swatches: [
      { label: 'Background', hex: '#F5F6F8' },
      { label: 'Elevated', hex: '#ECEEF2' },
      { label: 'Surface', hex: '#FFFFFF' },
      { label: 'Raised', hex: '#F8F9FB' },
      { label: 'Border', hex: '#E0E3E8' },
      { label: 'Strong', hex: '#C5CBD4' },
      { label: 'Text', hex: '#15171B' },
      { label: 'Secondary', hex: '#5F6672' },
      { label: 'Muted', hex: '#6B7280' },
    ],
  },
  {
    name: 'Spectral & Semantic',
    swatches: [
      { label: 'Cyan', hex: '#36D7E8' },
      { label: 'Blue', hex: '#4F8CFF' },
      { label: 'Purple', hex: '#9B6BFF' },
      { label: 'Magenta', hex: '#F05AD5' },
      { label: 'Red / Error', hex: '#FF4D6D' },
      { label: 'Orange', hex: '#FF9F43' },
      { label: 'Yellow / Warn', hex: '#F6D64A' },
      { label: 'Green / OK', hex: '#45D483' },
    ],
  },
];

const SELECT_OPTIONS = [
  { value: 'dark-editorial', label: 'Dark Editorial', description: 'Default studio surface' },
  { value: 'light-editorial', label: 'Light Editorial', description: 'High-contrast daylight surface' },
  { value: 'reduced-motion', label: 'Reduced Motion', description: 'Minimal decorative transitions' },
];

export function DesignSystemShowcase() {
  const { theme, toggleTheme } = useTheme();
  const { reduceMotion, toggleMotion } = useMotion();
  const { pushToast } = useToast();

  const [selectValue, setSelectValue] = useState('dark-editorial');
  const [textValue, setTextValue] = useState('');
  const [bioValue, setBioValue] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminNav, setAdminNav] = useState('overview');
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthMessage, setHealthMessage] = useState<string | null>(null);

  const handleHealthCheck = async () => {
    setHealthLoading(true);
    setHealthMessage(null);
    try {
      const result = await checkApiHealth();
      setHealthMessage(`OK — ${result.service} (${result.env}) @ ${result.timestamp}`);
      pushToast({
        variant: 'success',
        title: 'Worker API healthy',
        description: `${result.service} responded successfully.`,
      });
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? `${error.code}: ${error.message}${error.requestId ? ` [${error.requestId}]` : ''}`
          : 'Unable to reach API endpoint.';
      setHealthMessage(message);
      pushToast({
        variant: 'warning',
        title: 'API check returned notice',
        description: message,
      });
    } finally {
      setHealthLoading(false);
    }
  };

  return (
    <PublicShell onOpenMenu={() => setMenuOpen(true)} onOpenSearch={() => setDialogOpen(true)}>
      <div className="nyrven-container space-y-4xl py-3xl">
        {/* Intro */}
        <section className="space-y-lg border-b border-light-border pb-3xl dark:border-dark-border">
          <div className="flex flex-wrap items-center gap-sm">
            <Badge variant="cyan">Phase 1</Badge>
            <Badge variant="neutral">Foundation &amp; Design System</Badge>
          </div>
          <h1 className="font-display text-display-lg-mobile text-light-on-background dark:text-dark-on-background md:text-display-xl">
            Production For Everything.
          </h1>
          <p className="max-w-2xl text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
            Visual verification surface for NYRVEN tokens, typography, theme transitions, Reduce
            Motion, Camera Focus Reticle, rainbow border buttons, UI primitives, and layout shells.
          </p>
          <div className="flex flex-wrap items-center gap-sm">
            <Button variant="primary" onClick={toggleTheme}>
              Toggle Theme ({theme})
            </Button>
            <Button variant="secondary" onClick={toggleMotion}>
              {reduceMotion ? 'Enable Motion' : 'Reduce Motion'}
            </Button>
            <Button variant="secondary" loading={healthLoading} onClick={handleHealthCheck}>
              Check Worker /api/health
            </Button>
          </div>
          {healthMessage ? (
            <p className="font-mono text-mono-sm text-light-text-secondary dark:text-dark-text-secondary">
              {healthMessage}
            </p>
          ) : null}
        </section>

        {/* Brand Mark Check */}
        <section id="brand" className="space-y-lg">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
              Asset Verification
            </p>
            <h2 className="mt-xs font-display text-headline-lg-mobile md:text-headline-lg">
              Brand Mark Contrast Check
            </h2>
            <p className="mt-xs max-w-2xl text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Side-by-side comparison of the supplied dual-tone RGBA PNG (2560×1440, 5.4 MB) rendered
              as-is vs inverted on Dark and Light surfaces.
            </p>
          </div>

          <div className="grid gap-lg md:grid-cols-2">
            <div className="rounded-md border border-[#252A32] bg-[#08090B] p-xl text-[#F4F5F7]">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#7E8692]">
                Dark Surface (#08090B)
              </p>
              <div className="mt-lg grid grid-cols-2 gap-lg">
                <div className="flex flex-col items-center gap-sm rounded border border-[#252A32] bg-[#111419] p-lg">
                  <img src={LOGO_SRC} alt="NYRVEN original on dark" className="h-12 w-auto object-contain" />
                  <span className="font-mono text-[11px] text-[#A5AAB4]">Original</span>
                </div>
                <div className="flex flex-col items-center gap-sm rounded border border-[#252A32] bg-[#111419] p-lg">
                  <img
                    src={LOGO_SRC}
                    alt="NYRVEN inverted on dark"
                    className="h-12 w-auto object-contain invert brightness-200"
                  />
                  <span className="font-mono text-[11px] text-[#A5AAB4]">invert brightness-200</span>
                </div>
              </div>
            </div>

            <div className="rounded-md border border-[#E0E3E8] bg-[#F5F6F8] p-xl text-[#15171B]">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">
                Light Surface (#F5F6F8)
              </p>
              <div className="mt-lg grid grid-cols-2 gap-lg">
                <div className="flex flex-col items-center gap-sm rounded border border-[#E0E3E8] bg-[#FFFFFF] p-lg">
                  <img src={LOGO_SRC} alt="NYRVEN original on light" className="h-12 w-auto object-contain" />
                  <span className="font-mono text-[11px] text-[#5F6672]">Original</span>
                </div>
                <div className="flex flex-col items-center gap-sm rounded border border-[#E0E3E8] bg-[#FFFFFF] p-lg">
                  <img
                    src={LOGO_SRC}
                    alt="NYRVEN inverted on light"
                    className="h-12 w-auto object-contain invert"
                  />
                  <span className="font-mono text-[11px] text-[#5F6672]">invert</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Color Tokens */}
        <section className="space-y-lg">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg">Color Tokens</h2>
          <div className="grid gap-lg lg:grid-cols-3">
            {COLOR_GROUPS.map((group) => (
              <Card key={group.name}>
                <CardHeader>
                  <CardTitle className="text-title-md">{group.name}</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-3 gap-sm">
                  {group.swatches.map((swatch) => (
                    <div key={swatch.label} className="space-y-xs">
                      <div
                        className="h-10 rounded-sm border border-light-border dark:border-dark-border"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <p className="truncate font-label text-[11px]">{swatch.label}</p>
                      <p className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                        {swatch.hex}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Typography */}
        <section className="space-y-lg">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg">Typography</h2>
          <Card>
            <CardContent className="space-y-lg pt-xl">
              <div>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  DISPLAY XL · Space Grotesk 700
                </p>
                <p className="font-display text-display-lg-mobile md:text-display-lg">
                  Independent Software Studio
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  HEADLINE MD · Space Grotesk 600
                </p>
                <p className="font-headline text-headline-md">
                  Selected Projects &amp; Useful Utilities
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  BODY MD · Inter 400
                </p>
                <p className="max-w-2xl text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Monochrome editorial surfaces paired with restrained spectral accents for clear
                  visual hierarchy across desktop and mobile viewports.
                </p>
              </div>
              <div>
                <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  MONO SM · JetBrains Mono 500
                </p>
                <p className="font-mono text-mono-sm text-accent-cyan">
                  GET /api/health · Asia/Jakarta (WIB)
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Buttons, Badges & Controls */}
        <section id="controls" className="space-y-lg">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg">
            Buttons, Badges &amp; Form Controls
          </h2>

          <div className="grid gap-lg lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons &amp; Badges</CardTitle>
                <CardDescription>
                  Hover Primary or Secondary buttons to verify the spinning rainbow outline.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-lg">
                <div className="flex flex-wrap gap-sm">
                  <Button variant="primary">Primary Action</Button>
                  <Button variant="secondary">Secondary Action</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="danger">Danger</Button>
                  <Button variant="secondary" loading>
                    Loading
                  </Button>
                </div>

                <div className="flex flex-wrap gap-xs pt-sm">
                  <Badge variant="neutral">Neutral</Badge>
                  <Badge variant="cyan">Active</Badge>
                  <Badge variant="magenta">Accent</Badge>
                  <Badge variant="purple">Role</Badge>
                  <Badge variant="success">Verified</Badge>
                  <Badge variant="warning">Pending</Badge>
                  <Badge variant="error">Failed</Badge>
                  <Badge variant="gold">Purchase</Badge>
                </div>

                <div
                  data-cursor-ignore
                  className="rounded-sm border border-dashed border-light-border bg-light-surface-raised p-md text-body-sm text-light-text-secondary dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
                >
                  <span className="font-mono text-[11px] uppercase text-accent-cyan">
                    [data-cursor-ignore]
                  </span>{' '}
                  — Hovering elements in this box intentionally disables reticle lock-on.{' '}
                  <button type="button" className="underline">
                    Unlocked button
                  </button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Form Controls</CardTitle>
                <CardDescription>Custom NYRVEN input, textarea, and accessible dropdown.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-md">
                <Input
                  label="Label"
                  placeholder="Enter text..."
                  value={textValue}
                  onChange={(e) => setTextValue(e.target.value)}
                  hint="Neutral helper text below the input."
                />
                <Select
                  label="Theme / Preset"
                  options={SELECT_OPTIONS}
                  value={selectValue}
                  onChange={setSelectValue}
                />
                <Textarea
                  label="Notes"
                  placeholder="Write a concise description..."
                  value={bioValue}
                  onChange={(e) => setBioValue(e.target.value)}
                  maxLength={160}
                  showCount
                />
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Overlays & Toasts */}
        <section id="overlays" className="space-y-lg">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg">
            Overlays &amp; Feedback
          </h2>

          <Card>
            <CardContent className="flex flex-wrap items-center gap-sm pt-xl">
              <Button variant="primary" onClick={() => setDialogOpen(true)}>
                Open Dialog
              </Button>
              <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
                Open Drawer
              </Button>
              <Popover
                trigger={({ toggle }) => (
                  <Button variant="secondary" onClick={toggle}>
                    Open Popover
                  </Button>
                )}
              >
                {({ close }) => (
                  <div className="space-y-sm">
                    <p className="font-headline text-title-md">Custom Popover</p>
                    <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Uses click-outside dismissal, Escape key handling, and entrance animation.
                    </p>
                    <Button variant="ghost" size="sm" onClick={close}>
                      Close
                    </Button>
                  </div>
                )}
              </Popover>

              <div className="h-6 w-px bg-light-border dark:bg-dark-border" />

              <Button
                size="sm"
                onClick={() =>
                  pushToast({ variant: 'success', title: 'Saved', description: 'Action completed.' })
                }
              >
                Success Toast
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  pushToast({ variant: 'error', title: 'Error', description: 'Something failed.' })
                }
              >
                Error Toast
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  pushToast({ variant: 'warning', title: 'Warning', description: 'Check input.' })
                }
              >
                Warning Toast
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  pushToast({ variant: 'info', title: 'Notice', description: 'Informational toast.' })
                }
              >
                Info Toast
              </Button>
            </CardContent>
          </Card>

          <div className="grid gap-lg md:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton />
            <EmptyState
              title="Empty State"
              description="No items match the current view or filter."
            />
            <ErrorState
              title="Error State"
              description="Could not load data. Please try again."
            />
            <RestrictedState
              title="Restricted State"
              description="Additional verification or permission is required."
            />
          </div>

          <DataTableShell
            title="DataTableShell"
            subtitle="Reusable table wrapper with toolbar, horizontal scroll, and footer slots."
            toolbar={<Badge variant="neutral">Phase 1 Structure</Badge>}
            footer={<span>Footer pagination slot</span>}
          >
            <table className="w-full min-w-[540px] border-collapse text-left text-body-sm">
              <thead>
                <tr className="border-b border-light-border font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:border-dark-border dark:text-dark-text-muted">
                  <th className="px-xl py-md">Component</th>
                  <th className="px-xl py-md">Category</th>
                  <th className="px-xl py-md">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                <tr>
                  <td className="px-xl py-md font-medium">ReticleCursor</td>
                  <td className="px-xl py-md text-light-text-secondary dark:text-dark-text-secondary">
                    Interaction
                  </td>
                  <td className="px-xl py-md">
                    <Badge variant="success">Ready</Badge>
                  </td>
                </tr>
                <tr>
                  <td className="px-xl py-md font-medium">apiClient.ts</td>
                  <td className="px-xl py-md text-light-text-secondary dark:text-dark-text-secondary">
                    Worker Transport
                  </td>
                  <td className="px-xl py-md">
                    <Badge variant="cyan">Skeleton</Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </DataTableShell>
        </section>

        {/* Layout Shell Stubs */}
        <section id="shells" className="space-y-2xl">
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg">
            Layout Shell Stubs
          </h2>

          <AuthSplitShell
            headline="A space to build, explore, and create."
            description="Split editorial layout shell reserved for authentication and account status routes."
          >
            <div className="space-y-md">
              <p className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
                AuthSplitShell
              </p>
              <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                Auth forms and Firebase wiring are intentionally deferred to Phase 3.
              </p>
              <Button variant="primary" className="w-full" disabled>
                Placeholder Action
              </Button>
            </div>
          </AuthSplitShell>

          <AdminShell
            title="Shell Preview"
            activeNavId={adminNav}
            onSelectNav={setAdminNav}
          >
            <EmptyState
              icon="dashboard"
              title={`Section: ${adminNav}`}
              description="AdminShell collapsible sidebar chrome is ready. Admin verification and modules are deferred to Phase 6."
            />
          </AdminShell>
        </section>
      </div>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="NYRVEN Dialog"
        description="Accessible modal container with Escape key dismissal and backdrop blur."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setDialogOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
          Dialogs share identical surface, border, and typography tokens in Dark and Light themes.
        </p>
      </Dialog>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        subtitle="Slide-over panel"
        title="NYRVEN Drawer"
        footer={
          <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
            Close Drawer
          </Button>
        }
      >
        <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
          Reusable drawer primitive for site navigation, announcement details, and admin moderation.
        </p>
      </Drawer>

      <Drawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        subtitle="Navigation"
        title="NYRVEN"
      >
        <nav className="flex flex-col gap-xs">
          {[
            { href: '#brand', label: 'Brand Mark Check' },
            { href: '#controls', label: 'Buttons & Forms' },
            { href: '#overlays', label: 'Overlays & Feedback' },
            { href: '#shells', label: 'Layout Shells' },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between rounded-sm border border-transparent px-md py-sm text-body-md hover:border-light-border hover:bg-light-surface-raised dark:hover:border-dark-border dark:hover:bg-dark-surface-raised"
            >
              <span>{link.label}</span>
              <span className="material-symbols-outlined text-[16px] text-light-text-muted">
                arrow_forward
              </span>
            </a>
          ))}
        </nav>
      </Drawer>
    </PublicShell>
  );
}
