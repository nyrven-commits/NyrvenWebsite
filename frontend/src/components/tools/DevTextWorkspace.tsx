import { useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { buildDefaultSettingValues } from '@/data/toolPresets';
import { getSampleInputForDevTool, runDevTool, type SettingValues } from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';

interface DevTextWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
}

function SafeMarkdownBlocks({ source }: { source: string }) {
  const lines = source.split(/\r?\n/);
  return (
    <div className="space-y-2 text-body-sm text-light-on-surface dark:text-dark-on-surface">
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return (
            <h3 key={i} className="font-headline text-title-sm font-semibold">
              {line.slice(4)}
            </h3>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h2 key={i} className="font-headline text-title-md font-semibold">
              {line.slice(3)}
            </h2>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h1 key={i} className="font-display text-headline-sm font-bold">
              {line.slice(2)}
            </h1>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-accent-cyan">•</span>
              <span>{line.slice(2)}</span>
            </div>
          );
        }
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

export function DevTextWorkspace({ slug, name, profile }: DevTextWorkspaceProps) {
  const { pushToast } = useToast();
  const defaults = useMemo(() => buildDefaultSettingValues(profile.fields), [profile.fields]);
  const [settings, setSettings] = useState<SettingValues>(defaults);
  const [input, setInput] = useState<string>(() =>
    slug === 'uuid-generator' ? '' : getSampleInputForDevTool(slug),
  );
  const [secondary, setSecondary] = useState<string>(() =>
    slug === 'regex-tester'
      ? '[\\w.-]+@[\\w.-]+\\.[a-zA-Z]{2,}'
      : slug === 'text-diff-checker'
        ? 'NYRVEN — Production For Everything.\n120 standalone tools.'
        : '',
  );
  const [regenTick, setRegenTick] = useState(0);

  const result = useMemo(() => {
    void regenTick;
    return runDevTool(slug, input, settings, secondary);
  }, [slug, input, settings, secondary, regenTick]);

  const handleCopy = async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      pushToast({ title: 'Output copied to clipboard', variant: 'success' });
    } catch {
      pushToast({ title: 'Unable to access clipboard', variant: 'warning' });
    }
  };

  const handleDownload = () => {
    if (!result.output) return;
    const ext =
      slug.endsWith('-json') || slug === 'json-formatter' || slug === 'json-minifier'
        ? 'json'
        : slug.endsWith('-yaml')
          ? 'yaml'
          : slug.endsWith('-csv')
            ? 'csv'
            : slug.endsWith('-xml')
              ? 'xml'
              : slug.endsWith('-html')
                ? 'html'
                : slug.endsWith('-markdown')
                  ? 'md'
                  : slug.startsWith('svg-')
                    ? 'svg'
                    : 'txt';
    const blob = new Blob([result.output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-output.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const showColorSwatch =
    profile.specialKind === 'color-convert' &&
    !result.error &&
    (slug.endsWith('-hex')
      ? /^#[0-9a-f]{6}$/i.test(result.output.trim())
      : /^#[0-9a-f]{3,6}$/i.test(input.trim()));

  return (
    <div className="space-y-lg">
      {profile.fields.length > 0 ? (
        <AdvancedSettingsPanel
          fields={profile.fields}
          values={settings}
          defaults={defaults}
          onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onReset={() => setSettings(defaults)}
          defaultOpen={profile.fields.length <= 3}
          title="Tool Options"
        />
      ) : null}

      {slug === 'regex-tester' ? (
        <div className="flex flex-col gap-1.5 rounded-md border border-light-border bg-light-surface p-md dark:border-dark-border dark:bg-dark-surface">
          <label htmlFor="regex-pattern" className="font-mono text-[11px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
            Regular Expression Pattern
          </label>
          <input
            id="regex-pattern"
            type="text"
            value={secondary}
            onChange={(e) => setSecondary(e.target.value)}
            placeholder="e.g. [a-z0-9._%+-]+@[a-z0-9.-]+"
            className="h-10 rounded border border-light-border bg-light-background px-md font-mono text-body-sm text-light-on-surface focus:border-accent-cyan focus:outline-none dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface"
          />
        </div>
      ) : null}

      <div className={`grid gap-lg ${slug === 'uuid-generator' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
        {/* Input panel */}
        {slug !== 'uuid-generator' ? (
          <div className="flex flex-col overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <div className="flex h-11 items-center justify-between gap-sm border-b border-light-border px-md dark:border-dark-border">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-light-text-muted dark:bg-dark-text-muted" aria-hidden="true" />
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-light-text-muted dark:text-dark-text-muted">
                  {slug === 'text-diff-checker' ? 'Original Text (A)' : 'Input'}
                </span>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => setInput(getSampleInputForDevTool(slug))}
                  className="rounded border border-light-border bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-text-secondary transition-colors hover:border-light-border-strong dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
                >
                  Sample
                </button>
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="rounded border border-light-border bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
                >
                  Clear
                </button>
              </div>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
              placeholder={`Paste input for ${name}...`}
              className="min-h-[280px] w-full flex-1 resize-y bg-light-background p-md font-mono text-[13px] leading-relaxed text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-[#0B0D11] dark:text-dark-on-surface"
            />
          </div>
        ) : null}

        {/* Secondary input for Diff Checker */}
        {slug === 'text-diff-checker' ? (
          <div className="flex flex-col overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <div className="flex h-11 items-center justify-between gap-sm border-b border-light-border px-md dark:border-dark-border">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-light-text-muted dark:text-dark-text-muted">
                  Modified Text (B)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSecondary('')}
                className="rounded border border-light-border bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
              >
                Clear
              </button>
            </div>
            <textarea
              value={secondary}
              onChange={(e) => setSecondary(e.target.value)}
              spellCheck={false}
              placeholder="Paste modified text to compare..."
              className="min-h-[280px] w-full flex-1 resize-y bg-light-background p-md font-mono text-[13px] leading-relaxed text-light-on-surface placeholder:text-light-text-muted focus:outline-none dark:bg-[#0B0D11] dark:text-dark-on-surface"
            />
          </div>
        ) : null}

        {/* Output panel */}
        <div
          className={`flex flex-col overflow-hidden rounded-lg border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface ${
            slug === 'text-diff-checker' ? 'lg:col-span-2' : ''
          }`}
        >
          <div className="flex h-11 flex-wrap items-center justify-between gap-sm border-b border-light-border px-md dark:border-dark-border">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-spectral-green" aria-hidden="true" />
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-light-text-muted dark:text-dark-text-muted">
                {slug === 'markdown-previewer' ? 'Live Preview' : 'Output'}
              </span>
              {result.meta ? (
                <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
                  {result.meta}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-xs">
              {slug === 'uuid-generator' ? (
                <button
                  type="button"
                  onClick={() => setRegenTick((t) => t + 1)}
                  className="inline-flex items-center gap-1 rounded border border-accent-cyan/40 bg-accent-cyan/10 px-2.5 py-1 font-mono text-[10.5px] text-accent-cyan transition-colors hover:bg-accent-cyan/20"
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    refresh
                  </span>
                  <span>Regenerate</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleCopy}
                disabled={!result.output}
                className="inline-flex items-center gap-1 rounded border border-light-border bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-text-secondary transition-colors hover:border-light-border-strong disabled:opacity-40 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  content_copy
                </span>
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!result.output}
                className="inline-flex items-center gap-1 rounded border border-light-border bg-light-background px-2.5 py-1 font-mono text-[10.5px] text-light-text-secondary transition-colors hover:border-light-border-strong disabled:opacity-40 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  download
                </span>
                <span>Download</span>
              </button>
            </div>
          </div>

          {result.error ? (
            <div className="flex min-h-[280px] items-start gap-sm bg-spectral-red/5 p-md font-mono text-[12px] text-spectral-red">
              <span className="material-symbols-outlined mt-0.5 text-[18px]" aria-hidden="true">
                error
              </span>
              <span>{result.error}</span>
            </div>
          ) : slug === 'markdown-previewer' ? (
            <div className="min-h-[280px] bg-light-background p-md dark:bg-[#0B0D11]">
              <SafeMarkdownBlocks source={result.output} />
            </div>
          ) : (
            <div className="relative flex min-h-[280px] flex-1 flex-col bg-light-background dark:bg-[#0B0D11]">
              {showColorSwatch ? (
                <div className="flex items-center gap-md border-b border-light-border px-md py-sm dark:border-dark-border">
                  <span
                    className="h-7 w-7 rounded border border-white/15"
                    style={{
                      backgroundColor: slug.endsWith('-hex') ? result.output.trim() : input.trim(),
                    }}
                  />
                  <span className="font-mono text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                    Live color swatch preview
                  </span>
                </div>
              ) : null}
              <pre className="flex-1 overflow-auto whitespace-pre-wrap break-words p-md font-mono text-[13px] leading-relaxed text-light-on-surface dark:text-[#E4E4E7]">
                {result.output || 'Result will appear here automatically.'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
