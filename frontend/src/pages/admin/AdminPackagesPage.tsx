import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminShell } from '@/layouts/AdminShell';
import { usePageMotion } from '@/app/usePageMotion';
import { useToast } from '@/app/ToastProvider';
import { formatIdr } from '@/data/creditPackages';
import { formatWibDateTime } from '@/data/tiers';
import {
  DEFAULT_PRICING_CONFIG,
  fetchPricingVersions,
  fetchPublishedPricingConfig,
  publishPricingConfig,
} from '@/services/admin';
import type {
  AuthUser,
  CreditPackageConfig,
  PricingConfigDocument,
  PricingVersionRecord,
} from '@/types/auth';

type PricingTab = 'config' | 'preview' | 'diff' | 'history';

export function AdminPackagesPage() {
  const pageRef = useRef<HTMLDivElement | null>(null);
  const { pushToast } = useToast();

  const [tab, setTab] = useState<PricingTab>('config');
  const [loading, setLoading] = useState(true);
  const [publishedConfig, setPublishedConfig] = useState<PricingConfigDocument>(DEFAULT_PRICING_CONFIG);
  const [draftConfig, setDraftConfig] = useState<PricingConfigDocument>(DEFAULT_PRICING_CONFIG);
  const [versions, setVersions] = useState<PricingVersionRecord[]>([]);

  const [calcCredits, setCalcCredits] = useState(2500);
  const [previewTheme, setPreviewTheme] = useState<'dark' | 'light'>('dark');

  const [editingPkg, setEditingPkg] = useState<CreditPackageConfig | null>(null);
  const [isNewPkg, setIsNewPkg] = useState(false);

  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishSummary, setPublishSummary] = useState('');
  const [publishReason, setPublishReason] = useState('');
  const [publishing, setPublishing] = useState(false);

  usePageMotion(pageRef, [loading, tab]);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, hist] = await Promise.all([
        fetchPublishedPricingConfig(),
        fetchPricingVersions(30),
      ]);
      setPublishedConfig(cfg);
      setDraftConfig(structuredClone(cfg));
      setVersions(hist);
    } catch (err) {
      pushToast({
        title: 'Unable to load pricing configuration',
        description: err instanceof Error ? err.message : 'Check Admin permissions.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  const hasChanges = useMemo(() => {
    return (
      JSON.stringify({
        packages: publishedConfig.packages,
        custom: publishedConfig.custom,
        xpPer1000Idr: publishedConfig.xpPer1000Idr,
      }) !==
      JSON.stringify({
        packages: draftConfig.packages,
        custom: draftConfig.custom,
        xpPer1000Idr: draftConfig.xpPer1000Idr,
      })
    );
  }, [publishedConfig, draftConfig]);

  const diffItems = useMemo(() => {
    const items: string[] = [];
    if (publishedConfig.custom.rateIdrPerCredit !== draftConfig.custom.rateIdrPerCredit) {
      items.push(
        `Custom rate: ${formatIdr(publishedConfig.custom.rateIdrPerCredit)}/CR → ${formatIdr(draftConfig.custom.rateIdrPerCredit)}/CR`
      );
    }
    if (publishedConfig.custom.enabled !== draftConfig.custom.enabled) {
      items.push(
        `Custom top-up enabled: ${String(publishedConfig.custom.enabled)} → ${String(draftConfig.custom.enabled)}`
      );
    }
    if (
      publishedConfig.custom.minCredits !== draftConfig.custom.minCredits ||
      publishedConfig.custom.maxCredits !== draftConfig.custom.maxCredits
    ) {
      items.push(
        `Custom range: ${publishedConfig.custom.minCredits.toLocaleString()}–${publishedConfig.custom.maxCredits.toLocaleString()} → ${draftConfig.custom.minCredits.toLocaleString()}–${draftConfig.custom.maxCredits.toLocaleString()}`
      );
    }
    if (publishedConfig.xpPer1000Idr !== draftConfig.xpPer1000Idr) {
      items.push(`XP multiplier: ${publishedConfig.xpPer1000Idr} → ${draftConfig.xpPer1000Idr} XP per Rp1,000`);
    }
    const pubMap = new Map(publishedConfig.packages.map((p) => [p.id, p]));
    for (const d of draftConfig.packages) {
      const prev = pubMap.get(d.id);
      if (!prev) {
        items.push(`Added bundle "${d.name}" (${d.credits.toLocaleString()} CR @ ${formatIdr(d.priceIdr)})`);
      } else {
        if (prev.priceIdr !== d.priceIdr || prev.credits !== d.credits || prev.enabled !== d.enabled) {
          items.push(
            `Updated "${d.name}": ${prev.credits.toLocaleString()} CR / ${formatIdr(prev.priceIdr)} (${prev.enabled ? 'on' : 'off'}) → ${d.credits.toLocaleString()} CR / ${formatIdr(d.priceIdr)} (${d.enabled ? 'on' : 'off'})`
          );
        }
      }
    }
    return items;
  }, [publishedConfig, draftConfig]);

  return (
    <AdminShell title="Credit Packages & Pricing">
      {({ staffRole, userProfile }) => {
        if (staffRole !== 'admin') {
          return (
            <div className="mx-auto max-w-4xl px-lg py-3xl lg:px-2xl">
              <div className="rounded-2xl border border-warning/40 bg-light-surface p-2xl dark:bg-dark-surface">
                <div className="flex items-center gap-md">
                  <span className="material-symbols-outlined text-[28px] text-warning">inventory_2</span>
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
                      STRICT ADMIN-ONLY PRICING CATALOG
                    </p>
                    <h1 className="font-headline text-headline-sm">Credit Package Settings Restricted</h1>
                  </div>
                </div>
                <p className="mt-md font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
                  Only Tier 10 Admin accounts can modify permanent credit bundle pricing or custom credit IDR conversion rules.
                </p>
                <div className="mt-lg">
                  <Link
                    to="/admin"
                    className="inline-flex h-10 items-center rounded-md border border-light-border-strong px-lg font-label text-label-md hover:border-accent-cyan dark:border-dark-border-strong"
                  >
                    Return to Overview
                  </Link>
                </div>
              </div>
            </div>
          );
        }

        return (
          <AdminPackagesBody
            pageRef={pageRef}
            staffRole={staffRole}
            userProfile={userProfile}
            tab={tab}
            setTab={setTab}
            loading={loading}
            loadPricing={loadPricing}
            publishedConfig={publishedConfig}
            draftConfig={draftConfig}
            setDraftConfig={setDraftConfig}
            versions={versions}
            hasChanges={hasChanges}
            diffItems={diffItems}
            calcCredits={calcCredits}
            setCalcCredits={setCalcCredits}
            previewTheme={previewTheme}
            setPreviewTheme={setPreviewTheme}
            editingPkg={editingPkg}
            setEditingPkg={setEditingPkg}
            isNewPkg={isNewPkg}
            setIsNewPkg={setIsNewPkg}
            publishModalOpen={publishModalOpen}
            setPublishModalOpen={setPublishModalOpen}
            publishSummary={publishSummary}
            setPublishSummary={setPublishSummary}
            publishReason={publishReason}
            setPublishReason={setPublishReason}
            publishing={publishing}
            setPublishing={setPublishing}
          />
        );
      }}
    </AdminShell>
  );
}

interface BodyProps {
  pageRef: React.MutableRefObject<HTMLDivElement | null>;
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
  tab: PricingTab;
  setTab: (t: PricingTab) => void;
  loading: boolean;
  loadPricing: () => Promise<void>;
  publishedConfig: PricingConfigDocument;
  draftConfig: PricingConfigDocument;
  setDraftConfig: React.Dispatch<React.SetStateAction<PricingConfigDocument>>;
  versions: PricingVersionRecord[];
  hasChanges: boolean;
  diffItems: string[];
  calcCredits: number;
  setCalcCredits: (n: number) => void;
  previewTheme: 'dark' | 'light';
  setPreviewTheme: (t: 'dark' | 'light') => void;
  editingPkg: CreditPackageConfig | null;
  setEditingPkg: React.Dispatch<React.SetStateAction<CreditPackageConfig | null>>;
  isNewPkg: boolean;
  setIsNewPkg: (b: boolean) => void;
  publishModalOpen: boolean;
  setPublishModalOpen: (b: boolean) => void;
  publishSummary: string;
  setPublishSummary: (s: string) => void;
  publishReason: string;
  setPublishReason: (s: string) => void;
  publishing: boolean;
  setPublishing: (b: boolean) => void;
}

function AdminPackagesBody(props: BodyProps) {
  const { pushToast } = useToast();
  const { loadPricing } = props;

  useEffect(() => {
    void loadPricing();
  }, [loadPricing]);

  const activeCount = props.draftConfig.packages.filter((p) => p.enabled).length;
  const calcIdr = Math.max(0, Math.round(props.calcCredits * props.draftConfig.custom.rateIdrPerCredit));
  const calcXp = Math.max(0, Math.floor((calcIdr / 1000) * props.draftConfig.xpPer1000Idr));

  const saveDrawerPackage = () => {
    if (!props.editingPkg) return;
    const cleanId = props.editingPkg.id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleanId) {
      pushToast({ title: 'Bundle ID is required (lowercase letters/numbers)', variant: 'error' });
      return;
    }
    const perUnit = props.editingPkg.priceIdr / Math.max(1, props.editingPkg.credits);
    const computedUnitLabel =
      props.editingPkg.unitLabel.trim() || `Rp${perUnit.toFixed(2)} / credit`;

    const updatedPkg: CreditPackageConfig = {
      ...props.editingPkg,
      id: cleanId,
      unitLabel: computedUnitLabel,
    };

    props.setDraftConfig((prev) => {
      const exists = prev.packages.some((p) => p.id === cleanId);
      const nextList = exists
        ? prev.packages.map((p) => (p.id === cleanId ? updatedPkg : p))
        : [...prev.packages, updatedPkg];
      return { ...prev, packages: nextList };
    });
    props.setEditingPkg(null);
    pushToast({ title: `Updated draft bundle "${updatedPkg.name}"`, variant: 'info' });
  };

  const handlePublish = async () => {
    props.setPublishing(true);
    try {
      const nextVersion = Math.max(1, props.publishedConfig.version + 1);
      const summary =
        props.publishSummary.trim() ||
        props.diffItems[0] ||
        `Published pricing catalog v${nextVersion}`;
      await publishPricingConfig({
        actor: {
          uid: props.userProfile.uid,
          name: props.userProfile.displayName,
          role: props.staffRole,
        },
        nextConfig: {
          ...props.draftConfig,
          version: nextVersion,
        },
        summary,
        reason: props.publishReason,
      });
      props.setPublishModalOpen(false);
      props.setPublishSummary('');
      props.setPublishReason('');
      await props.loadPricing();
      pushToast({
        title: `Published Pricing Catalog v${nextVersion}`,
        description: 'Live on Buy Credits & QRIS checkout endpoints immediately.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Publish failed',
        description: err instanceof Error ? err.message : 'Unable to publish pricing configuration.',
        variant: 'error',
      });
    } finally {
      props.setPublishing(false);
    }
  };

  return (
    <div ref={props.pageRef} className="mx-auto flex w-full max-w-[1380px] flex-col gap-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="hero-enter-1 flex flex-wrap items-end justify-between gap-lg border-b border-light-border pb-xl dark:border-dark-border">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-accent-cyan">
            CREDITS · BUNDLES &amp; FORWARD-ONLY PRICING
          </span>
          <h1 className="mt-1 font-headline text-headline-lg text-light-on-background dark:text-dark-primary">
            Credit Packages &amp; Custom Pricing Settings
          </h1>
          <p className="mt-1 max-w-2xl font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
            Configure permanent credit packs and custom conversion bounds synced directly with <code className="font-mono">/wallet/buy</code> and BuatQris checkout.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          {props.hasChanges && (
            <button
              type="button"
              onClick={() => props.setDraftConfig(structuredClone(props.publishedConfig))}
              className="inline-flex h-10 items-center rounded-md border border-light-border-strong px-md font-label text-label-md dark:border-dark-border-strong"
            >
              Discard Draft
            </button>
          )}
          <button
            type="button"
            disabled={!props.hasChanges}
            onClick={() => {
              props.setPublishSummary(props.diffItems[0] || `Publish pricing v${props.publishedConfig.version + 1}`);
              props.setPublishModalOpen(true);
            }}
            className="nyrven-primary-btn inline-flex h-10 items-center gap-xs rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-[18px]">publish</span>
            <span>Publish Changes (v{props.publishedConfig.version + 1})</span>
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <section className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Active Bundles',
            value: `${activeCount} / ${props.draftConfig.packages.length}`,
            hint: 'Permanent purchased credit packs',
          },
          {
            label: 'Custom Conversion Rate',
            value: `${formatIdr(props.draftConfig.custom.rateIdrPerCredit)} / CR`,
            hint: `${props.draftConfig.custom.minCredits.toLocaleString()}–${props.draftConfig.custom.maxCredits.toLocaleString()} CR`,
          },
          {
            label: 'XP Reward Ratio',
            value: `${props.draftConfig.xpPer1000Idr} XP / Rp1,000`,
            hint: 'Applied to settled QRIS purchases',
          },
          {
            label: 'Published Version',
            value: `v${props.publishedConfig.version}`,
            hint: props.hasChanges ? 'Unpublished draft edits pending' : 'In sync with production',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface"
          >
            <span className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
              {card.label}
            </span>
            <p className="mt-2 font-headline text-headline-sm tabular-nums">{card.value}</p>
            <p className="mt-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              {card.hint}
            </p>
          </div>
        ))}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-sm border-b border-light-border pb-sm dark:border-dark-border">
        {[
          { id: 'config' as const, label: 'Preset & Custom Pricing', icon: 'tune' },
          { id: 'preview' as const, label: 'Customer Preview', icon: 'visibility' },
          { id: 'diff' as const, label: `Before / After Review (${props.diffItems.length})`, icon: 'difference' },
          { id: 'history' as const, label: `Version History (${props.versions.length})`, icon: 'history' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => props.setTab(t.id)}
            className={`inline-flex items-center gap-xs rounded-md px-md py-sm font-label text-label-md transition-colors ${
              props.tab === t.id
                ? 'border border-accent-cyan/40 bg-accent-cyan/12 text-accent-cyan'
                : 'border border-transparent text-light-text-secondary hover:bg-light-surface dark:text-dark-text-secondary dark:hover:bg-dark-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab 1: Preset & Custom Pricing */}
      {props.tab === 'config' && (
        <div className="grid grid-cols-1 gap-xl lg:grid-cols-12">
          <div className="space-y-lg lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg">Permanent Credit Bundles</h2>
              <button
                type="button"
                onClick={() => {
                  props.setIsNewPkg(true);
                  props.setEditingPkg({
                    id: `pack_${Date.now().toString(36).slice(-4)}`,
                    name: 'Studio Bundle',
                    credits: 2000,
                    bonusCredits: 0,
                    priceIdr: 10000,
                    tagline: 'Permanent non-expiring tool credits.',
                    unitLabel: 'Rp5.00 / credit',
                    enabled: true,
                    featured: false,
                    badge: '',
                  });
                }}
                className="inline-flex h-9 items-center gap-xs rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-md font-label text-label-md text-accent-cyan"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Add Bundle</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
              {props.draftConfig.packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className={`flex flex-col justify-between gap-md rounded-xl border p-lg ${
                    pkg.enabled
                      ? 'border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface'
                      : 'border-dashed border-light-border bg-light-background-elevated opacity-65 dark:border-dark-border dark:bg-dark-background-elevated'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-title text-title-md">{pkg.name}</span>
                      <span className="rounded-sm border border-light-border px-1.5 py-0.5 font-mono text-[10px] uppercase dark:border-dark-border">
                        {pkg.enabled ? 'ENABLED' : 'HIDDEN'}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      {pkg.tagline}
                    </p>
                  </div>
                  <div className="flex items-end justify-between border-t border-light-border pt-md dark:border-dark-border">
                    <div>
                      <p className="font-headline text-title-lg text-accent-cyan">
                        {pkg.credits.toLocaleString()} CR
                      </p>
                      <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                        {formatIdr(pkg.priceIdr)} · {pkg.unitLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        props.setIsNewPkg(false);
                        props.setEditingPkg({ ...pkg });
                      }}
                      className="rounded border border-light-border-strong px-sm py-1 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Rate & Live Calculator */}
          <div className="space-y-lg lg:col-span-5">
            <div className="rounded-xl border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
              <h2 className="font-headline text-title-lg">Custom Credit Pricing &amp; XP</h2>
              <div className="mt-md space-y-md">
                <label className="flex items-center justify-between">
                  <span className="font-label text-label-md">Enable Custom Amount Calculator</span>
                  <input
                    type="checkbox"
                    checked={props.draftConfig.custom.enabled}
                    onChange={(e) =>
                      props.setDraftConfig((d) => ({
                        ...d,
                        custom: { ...d.custom, enabled: e.target.checked },
                      }))
                    }
                  />
                </label>

                <div className="grid grid-cols-2 gap-md">
                  <div>
                    <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      IDR Per Credit
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={props.draftConfig.custom.rateIdrPerCredit}
                      onChange={(e) =>
                        props.setDraftConfig((d) => ({
                          ...d,
                          custom: {
                            ...d.custom,
                            rateIdrPerCredit: Math.max(1, Math.round(Number(e.target.value) || 5)),
                          },
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      XP per Rp1,000
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={props.draftConfig.xpPer1000Idr}
                      onChange={(e) =>
                        props.setDraftConfig((d) => ({
                          ...d,
                          xpPer1000Idr: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Min Credits
                    </label>
                    <input
                      type="number"
                      min={100}
                      value={props.draftConfig.custom.minCredits}
                      onChange={(e) =>
                        props.setDraftConfig((d) => ({
                          ...d,
                          custom: {
                            ...d.custom,
                            minCredits: Math.max(100, Math.round(Number(e.target.value) || 500)),
                          },
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                  <div>
                    <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Max Credits
                    </label>
                    <input
                      type="number"
                      min={500}
                      value={props.draftConfig.custom.maxCredits}
                      onChange={(e) =>
                        props.setDraftConfig((d) => ({
                          ...d,
                          custom: {
                            ...d.custom,
                            maxCredits: Math.max(
                              d.custom.minCredits,
                              Math.round(Number(e.target.value) || 200000)
                            ),
                          },
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Live Simulator */}
            <div className="rounded-xl border border-accent-cyan/30 bg-accent-cyan/5 p-xl">
              <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                LIVE CUSTOM CALCULATOR PREVIEW
              </span>
              <div className="mt-md space-y-sm">
                <label className="font-label text-label-md">
                  Simulated Order Credits: {props.calcCredits.toLocaleString()} CR
                </label>
                <input
                  type="range"
                  min={props.draftConfig.custom.minCredits}
                  max={Math.min(100000, props.draftConfig.custom.maxCredits)}
                  step={props.draftConfig.custom.step}
                  value={props.calcCredits}
                  onChange={(e) => props.setCalcCredits(Number(e.target.value))}
                  className="w-full accent-accent-cyan"
                />
                <div className="grid grid-cols-2 gap-md pt-sm font-mono text-[12px]">
                  <div className="rounded border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                    <span className="text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      QRIS Total (Pre-fee)
                    </span>
                    <p className="mt-1 font-headline text-title-md">{formatIdr(calcIdr)}</p>
                  </div>
                  <div className="rounded border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
                    <span className="text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                      Rank XP Awarded
                    </span>
                    <p className="mt-1 font-headline text-title-md text-success">+{calcXp} XP</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Customer Preview */}
      {props.tab === 'preview' && (
        <section className="space-y-md">
          <div className="flex items-center justify-between">
            <p className="font-body text-body-md text-light-text-secondary dark:text-dark-text-secondary">
              Preview how enabled bundles appear on <code className="font-mono">/wallet/buy</code>.
            </p>
            <div className="inline-flex rounded-md border border-light-border p-0.5 dark:border-dark-border">
              {(['dark', 'light'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => props.setPreviewTheme(mode)}
                  className={`rounded px-md py-1 font-mono text-[11px] uppercase ${
                    props.previewTheme === mode ? 'bg-accent-cyan text-dark-background' : ''
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`rounded-2xl border p-2xl ${
              props.previewTheme === 'dark'
                ? 'border-dark-border bg-dark-background text-dark-primary'
                : 'border-light-border bg-light-background text-light-on-background'
            }`}
          >
            <div className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4">
              {props.draftConfig.packages
                .filter((p) => p.enabled)
                .map((pkg) => (
                  <div
                    key={pkg.id}
                    className={`rounded-lg border p-lg ${
                      props.previewTheme === 'dark'
                        ? 'border-dark-border bg-dark-surface text-dark-on-surface'
                        : 'border-light-border bg-light-surface text-light-on-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-xs">
                      <span className="font-title text-title-md">{pkg.name}</span>
                      {pkg.badge && (
                        <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent-cyan">
                          {pkg.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-headline text-headline-sm text-accent-cyan">
                      {pkg.credits.toLocaleString()} CR
                    </p>
                    <p className="mt-1 font-mono text-mono-sm">{formatIdr(pkg.priceIdr)}</p>
                  </div>
                ))}
            </div>
          </div>
        </section>
      )}

      {/* Tab 3: Before / After Diff */}
      {props.tab === 'diff' && (
        <section className="space-y-lg">
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-lg">
            <p className="font-mono text-[11px] uppercase tracking-wider text-warning">
              FORWARD-ONLY PRICING POLICY
            </p>
            <p className="mt-1 font-body text-body-sm">
              Publishing updates applies strictly to newly generated QRIS checkouts. Settled orders and in-flight invoices retain their snapshot amount and credit totals.
            </p>
          </div>
          <div className="rounded-xl border border-light-border bg-light-surface p-xl dark:border-dark-border dark:bg-dark-surface">
            <h2 className="font-title text-title-md">Draft Diff Summary</h2>
            {props.diffItems.length === 0 ? (
              <p className="mt-md font-body text-body-sm text-light-text-muted dark:text-dark-text-muted">
                No pending differences between draft and published v{props.publishedConfig.version}.
              </p>
            ) : (
              <ul className="mt-md space-y-sm font-mono text-[12px]">
                {props.diffItems.map((line) => (
                  <li
                    key={line}
                    className="rounded border border-accent-cyan/30 bg-accent-cyan/5 px-md py-sm text-accent-cyan"
                  >
                    • {line}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Tab 4: Version History */}
      {props.tab === 'history' && (
        <section className="rounded-xl border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
          {props.versions.length === 0 ? (
            <div className="p-2xl text-center font-body text-body-md text-light-text-muted dark:text-dark-text-muted">
              No historical pricing revisions published yet (running default v1 catalog).
            </div>
          ) : (
            <div className="divide-y divide-light-border dark:divide-dark-border">
              {props.versions.map((ver) => (
                <div key={ver.id} className="flex flex-wrap items-center justify-between gap-md p-lg">
                  <div className="space-y-1">
                    <div className="flex items-center gap-sm">
                      <span className="rounded-sm border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
                        v{ver.version}
                      </span>
                      <span className="font-title text-title-sm">{ver.summary}</span>
                    </div>
                    <p className="font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                      Reason: {ver.reason}
                    </p>
                    <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      Published by {ver.actorName} · {formatWibDateTime(ver.createdAtMs)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      props.setDraftConfig({
                        ...structuredClone(ver.config),
                        version: props.publishedConfig.version,
                      });
                      props.setTab('diff');
                      pushToast({ title: `Loaded v${ver.version} into draft for review`, variant: 'info' });
                    }}
                    className="rounded border border-light-border-strong px-md py-1.5 font-mono text-[11px] hover:border-accent-cyan dark:border-dark-border-strong"
                  >
                    Load into Draft
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Edit Package Drawer */}
      {props.editingPkg && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-dark-background/70 backdrop-blur-sm"
          onClick={() => props.setEditingPkg(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Edit Credit Package"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h2 className="font-headline text-title-lg">
              {props.isNewPkg ? 'Create Credit Bundle' : `Edit ${props.editingPkg.name}`}
            </h2>
            <div className="mt-lg space-y-md">
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Package ID
                </label>
                <input
                  type="text"
                  disabled={!props.isNewPkg}
                  value={props.editingPkg.id}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, id: e.target.value } : p))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm disabled:opacity-60 dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Display Name
                </label>
                <input
                  type="text"
                  value={props.editingPkg.name}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, name: e.target.value } : p))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div className="grid grid-cols-2 gap-md">
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Total Credits
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={props.editingPkg.credits}
                    onChange={(e) =>
                      props.setEditingPkg((p) =>
                        p ? { ...p, credits: Math.max(100, Number(e.target.value) || 100) } : p
                      )
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                    Included Bonus CR
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={props.editingPkg.bonusCredits}
                    onChange={(e) =>
                      props.setEditingPkg((p) =>
                        p ? { ...p, bonusCredits: Math.max(0, Number(e.target.value) || 0) } : p
                      )
                    }
                    className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                  />
                </div>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Price (IDR)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={500}
                  value={props.editingPkg.priceIdr}
                  onChange={(e) =>
                    props.setEditingPkg((p) =>
                      p ? { ...p, priceIdr: Math.max(1000, Number(e.target.value) || 1000) } : p
                    )
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Tagline
                </label>
                <input
                  type="text"
                  value={props.editingPkg.tagline}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, tagline: e.target.value } : p))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Badge Label (optional)
                </label>
                <input
                  type="text"
                  value={props.editingPkg.badge || ''}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, badge: e.target.value } : p))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-mono text-mono-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <label className="flex items-center justify-between pt-sm">
                <span className="font-label text-label-md">Visible on Storefront</span>
                <input
                  type="checkbox"
                  checked={props.editingPkg.enabled}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, enabled: e.target.checked } : p))
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span className="font-label text-label-md">Featured Highlight</span>
                <input
                  type="checkbox"
                  checked={Boolean(props.editingPkg.featured)}
                  onChange={(e) =>
                    props.setEditingPkg((p) => (p ? { ...p, featured: e.target.checked } : p))
                  }
                />
              </label>
            </div>
            <div className="mt-xl flex justify-end gap-sm border-t border-light-border pt-lg dark:border-dark-border">
              <button
                type="button"
                onClick={() => props.setEditingPkg(null)}
                className="h-10 rounded-md border border-light-border-strong px-lg font-label text-label-md dark:border-dark-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDrawerPackage}
                className="nyrven-primary-btn h-10 rounded-md bg-accent-cyan px-lg font-label text-label-md text-dark-background"
              >
                Apply to Draft
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {props.publishModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-background/80 p-lg backdrop-blur-sm"
          onClick={() => !props.publishing && props.setPublishModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Publish Pricing Configuration"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-light-border-strong bg-light-surface p-2xl shadow-2xl dark:border-dark-border-strong dark:bg-dark-surface"
          >
            <h2 className="font-headline text-title-lg">
              Publish Pricing Catalog v{props.publishedConfig.version + 1}
            </h2>
            <p className="mt-1 font-body text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
              Changes immediately update <code className="font-mono">/wallet/buy</code> and QRIS checkout creation. Existing settled purchases remain untouched.
            </p>
            <div className="mt-lg space-y-md">
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Version Summary
                </label>
                <input
                  type="text"
                  value={props.publishSummary}
                  onChange={(e) => props.setPublishSummary(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-light-border bg-light-background px-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted">
                  Audit Changelog Reason (min 5 chars)
                </label>
                <textarea
                  rows={3}
                  value={props.publishReason}
                  onChange={(e) => props.setPublishReason(e.target.value)}
                  placeholder="Describe why bundle pricing or conversion limits changed..."
                  className="mt-1 w-full rounded-md border border-light-border bg-light-background p-md font-body text-body-sm dark:border-dark-border dark:bg-dark-background"
                />
              </div>
            </div>
            <div className="mt-xl flex justify-end gap-sm">
              <button
                type="button"
                disabled={props.publishing}
                onClick={() => props.setPublishModalOpen(false)}
                className="h-10 rounded-md border border-light-border-strong px-lg font-label text-label-md dark:border-dark-border-strong"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={props.publishing || props.publishReason.trim().length < 5}
                onClick={() => void handlePublish()}
                className="nyrven-primary-btn h-10 rounded-md bg-accent-cyan px-xl font-label text-label-md text-dark-background disabled:opacity-40"
              >
                {props.publishing ? 'Publishing...' : 'Confirm & Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
