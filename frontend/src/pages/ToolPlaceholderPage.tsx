import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BackgroundEraserWorkspace,
  BackgroundRemoverWorkspace,
  ColorPickerWorkspace,
  DevTextWorkspace,
  FileConverterWorkspace,
  ImageEnhancerWorkspace,
  ImageToSvgWorkspace,
} from '@/components/tools';
import { Badge, EmptyState } from '@/components/ui';
import { getToolWorkspaceProfile } from '@/data/toolPresets';
import { PublicShell } from '@/layouts';
import { DEFAULT_TOOL_CATALOG, fetchToolCatalogConfig } from '@/services/stage3';
import { isServerToolId } from '@/services/tools';
import type { ToolCatalogEntry } from '@/types/auth';

export function ToolPlaceholderPage() {
  const { toolSlug } = useParams<{ toolSlug: string }>();
  const [tools, setTools] = useState<ToolCatalogEntry[]>(DEFAULT_TOOL_CATALOG);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchToolCatalogConfig()
      .then((cfg) => {
        if (active && cfg.tools.length > 0) setTools(cfg.tools);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const tool = toolSlug ? tools.find((t) => t.slug === toolSlug) : undefined;
  const isServerTool = tool ? isServerToolId(tool.slug) : false;

  const profile = useMemo(() => {
    if (!tool) return null;
    return getToolWorkspaceProfile(tool.slug, tool.name, tool.category);
  }, [tool]);

  // Quick sibling switchers (e.g. PNG to JPG -> PNG to WebP / PNG to ICO / PNG to AVIF)
  const siblings = useMemo(() => {
    if (!tool || !profile?.sourceFormat) return [];
    const prefix = `${profile.sourceFormat.toLowerCase()}-to-`;
    return tools
      .filter((t) => t.slug.startsWith(prefix) && t.slug !== tool.slug)
      .slice(0, 6);
  }, [tools, tool, profile?.sourceFormat]);

  const related = useMemo(() => {
    if (!tool) return [];
    const siblingSet = new Set(siblings.map((s) => s.slug));
    return tools
      .filter((t) => t.category === tool.category && t.slug !== tool.slug && !siblingSet.has(t.slug))
      .slice(0, 6);
  }, [tools, tool, siblings]);

  if (!tool && !loaded) {
    return (
      <PublicShell>
        <div className="nyrven-container py-2xl font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
          Loading tool workspace...
        </div>
      </PublicShell>
    );
  }

  if (!tool || !profile) {
    return (
      <PublicShell>
        <div className="nyrven-container py-3xl">
          <EmptyState
            icon="build_circle"
            title="Tool not found"
            description="This utility slug is not listed in the current NYRVEN catalog."
            action={
              <Link
                to="/#tools"
                className="nyrven-btn inline-flex items-center gap-2 rounded-sm border border-light-border bg-light-surface px-lg py-sm font-label text-label-md dark:border-dark-border dark:bg-dark-surface"
              >
                <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                <span>Browse Useful Tools</span>
              </Link>
            }
          />
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <div className="nyrven-container space-y-xl py-xl lg:py-2xl">
        {/* Compact Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted"
        >
          <Link to="/" className="hover:text-light-on-background dark:hover:text-dark-on-background">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link to="/#tools" className="hover:text-light-on-background dark:hover:text-dark-on-background">
            Useful Tools
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-light-on-background dark:text-dark-on-background">{tool.name}</span>
        </nav>

        {/* Minimalist Compact Header */}
        <header className="flex flex-col gap-md rounded-lg border border-light-border bg-light-surface p-lg dark:border-dark-border dark:bg-dark-surface md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-md">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-light-border-strong bg-light-background dark:border-dark-border-strong dark:bg-dark-background-elevated">
              <span className="material-symbols-outlined text-[24px] text-accent-cyan" aria-hidden="true">
                {tool.icon}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-sm">
                <h1 className="font-display text-headline-md tracking-tight text-light-on-background dark:text-dark-primary">
                  {tool.name}
                </h1>
                {profile.sourceFormat && profile.targetFormat ? (
                  <span className="inline-flex items-center gap-1 rounded border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-accent-cyan">
                    <span>{profile.sourceFormat}</span>
                    <span aria-hidden="true">→</span>
                    <span>{profile.targetFormat}</span>
                  </span>
                ) : profile.formatHint ? (
                  <span className="inline-flex items-center gap-1 rounded border border-accent-cyan/40 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-accent-cyan">
                    <span>{profile.formatHint}</span>
                  </span>
                ) : null}
              </div>
              <p className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                {tool.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-xs md:justify-end">
            <Badge variant="neutral">{tool.category}</Badge>
            <Badge variant={profile.mode === 'browser' ? 'cyan' : 'neutral'}>
              {profile.mode === 'browser'
                ? 'Live In-Browser'
                : isServerTool
                  ? 'Server Engine'
                  : 'Engine Profile'}
            </Badge>
            <Badge variant="neutral">
              {profile.mode === 'browser'
                ? 'No credits'
                : tool.creditCost > 0
                  ? `${tool.creditCost} credits`
                  : 'Free'}
            </Badge>
          </div>
        </header>

        {/* Maintenance notice if toggled by Admin */}
        {tool.availability === 'MAINTENANCE' ? (
          <div className="flex items-center gap-sm rounded-md border border-spectral-orange/40 bg-spectral-orange/10 px-lg py-md text-body-sm text-spectral-orange">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              engineering
            </span>
            <span>This tool is temporarily paused for maintenance. Settings remain viewable below.</span>
          </div>
        ) : null}

        {/* Sibling Quick Switcher (same source format) */}
        {siblings.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.14em] text-light-text-muted dark:text-dark-text-muted">
              Switch output:
            </span>
            {siblings.map((item) => (
              <Link
                key={item.slug}
                to={`/tools/${item.slug}`}
                className="rounded border border-light-border bg-light-surface px-2.5 py-1 font-mono text-[11px] text-light-text-secondary transition-colors hover:border-accent-cyan/60 hover:bg-accent-cyan/[0.06] hover:text-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
              >
                {item.name}
              </Link>
            ))}
          </div>
        ) : null}

        {/* Active Tool Workspace */}
        {profile.family === 'dev-text' ? (
          <DevTextWorkspace slug={tool.slug} name={tool.name} profile={profile} />
        ) : profile.specialKind === 'color-picker' ? (
          <ColorPickerWorkspace profile={profile} />
        ) : profile.specialKind === 'bg-eraser' ? (
          <BackgroundEraserWorkspace profile={profile} availability={tool.availability} />
        ) : profile.specialKind === 'bg-remover' ? (
          <BackgroundRemoverWorkspace profile={profile} availability={tool.availability} />
        ) : profile.specialKind === 'enhancer' ? (
          <ImageEnhancerWorkspace
            slug={tool.slug}
            name={tool.name}
            profile={profile}
            availability={tool.availability}
          />
        ) : profile.specialKind === 'image-to-svg' ? (
          <ImageToSvgWorkspace
            slug={tool.slug}
            name={tool.name}
            profile={profile}
            availability={tool.availability}
          />
        ) : (
          <FileConverterWorkspace
            slug={tool.slug}
            name={tool.name}
            profile={profile}
            availability={tool.availability}
            creditCost={tool.creditCost}
          />
        )}

        {/* Compact Related Tools Grid */}
        {related.length > 0 ? (
          <section className="space-y-md border-t border-light-border pt-xl dark:border-dark-border">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-title-md text-light-on-background dark:text-dark-primary">
                More {tool.category} tools
              </h2>
              <Link
                to="/#tools"
                className="font-mono text-[11px] text-light-text-muted hover:text-accent-cyan dark:text-dark-text-muted"
              >
                View all →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.slug}
                  to={`/tools/${item.slug}`}
                  className="flex items-start gap-sm rounded-md border border-light-border bg-light-surface p-md transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
                >
                  <span className="material-symbols-outlined mt-0.5 text-[18px] text-accent-cyan" aria-hidden="true">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-label text-label-md text-light-on-background dark:text-dark-primary">
                      {item.name}
                    </div>
                    <div className="line-clamp-1 font-body text-[12px] text-light-text-muted dark:text-dark-text-muted">
                      {item.description}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </PublicShell>
  );
}
