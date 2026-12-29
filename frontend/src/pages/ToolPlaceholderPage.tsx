import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Card, EmptyState } from '@/components/ui';
import { PublicShell } from '@/layouts';
import { DEFAULT_TOOL_CATALOG, fetchToolCatalogConfig } from '@/services/stage3';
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

  if (!tool && !loaded) {
    return (
      <PublicShell>
        <div className="nyrven-container py-4xl font-mono text-body-sm text-light-text-muted dark:text-dark-text-muted">
          Loading tool rate card...
        </div>
      </PublicShell>
    );
  }

  if (!tool) {
    return (
      <PublicShell>
        <div className="nyrven-container py-4xl">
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

  const related = tools.filter((t) => t.category === tool.category && t.slug !== tool.slug).slice(
    0,
    3,
  );

  return (
    <PublicShell>
      <div className="nyrven-container space-y-3xl py-3xl">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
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

        <header className="max-w-2xl space-y-md border-b border-light-border pb-3xl dark:border-dark-border">
          <div className="flex flex-wrap items-center gap-sm">
            <Badge variant="neutral">{tool.category}</Badge>
            <Badge variant="cyan">
              {tool.availability.replace('_', ' ')} · {tool.processingMode}
            </Badge>
            <Badge variant="neutral">
              {tool.creditCost > 0 ? `${tool.creditCost} credits / run` : 'Free Utility'}
            </Badge>
          </div>
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <span className="material-symbols-outlined text-[26px] text-accent-cyan">{tool.icon}</span>
          </div>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg">{tool.name}</h1>
          <p className="text-body-lg text-light-text-secondary dark:text-dark-text-secondary">
            {tool.description}
          </p>
        </header>

        <Card className="space-y-md p-2xl">
          <div className="flex items-start gap-sm">
            <span className="material-symbols-outlined mt-0.5 text-[22px] text-accent-cyan">
              {tool.availability === 'MAINTENANCE' ? 'engineering' : 'construction'}
            </span>
            <div className="space-y-xs">
              <h2 className="font-headline text-title-md">
                {tool.availability === 'MAINTENANCE'
                  ? 'Tool temporarily paused for maintenance'
                  : tool.availability === 'AVAILABLE'
                    ? `${tool.workspaceType} · Ready (${tool.creditCost} credits)`
                    : 'Interactive workspace arrives in Phase 5'}
              </h2>
              <p className="text-body-sm leading-relaxed text-light-text-secondary dark:text-dark-text-secondary">
                {tool.processingNote}
              </p>
              <p className="text-body-sm text-light-text-muted dark:text-dark-text-muted">
                Rate Card: {tool.creditCost} credits · XP Reward: +{tool.xpReward} XP · Engine: {tool.processingMode}
              </p>
            </div>
          </div>
        </Card>

        {related.length > 0 ? (
          <section className="space-y-md border-t border-light-border pt-2xl dark:border-dark-border">
            <h2 className="font-display text-headline-md">Related Tools</h2>
            <div className="grid gap-md md:grid-cols-3">
              {related.map((item) => (
                <Link
                  key={item.slug}
                  to={`/tools/${item.slug}`}
                  className="flex flex-col gap-xs rounded-md border border-light-border bg-light-surface p-lg transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-surface dark:hover:border-dark-border-strong"
                >
                  <span className="material-symbols-outlined text-[20px] text-light-text-secondary dark:text-dark-text-secondary">
                    {item.icon}
                  </span>
                  <span className="font-headline text-title-md">{item.name}</span>
                  <span className="text-body-sm text-light-text-secondary dark:text-dark-text-secondary">
                    {item.description}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </PublicShell>
  );
}
