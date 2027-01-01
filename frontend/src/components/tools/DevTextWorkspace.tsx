import { useMemo, useState } from 'react';
import { useToast } from '@/app/ToastProvider';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { buildDefaultSettingValues } from '@/data/toolPresets';
import { getSampleInputForDevTool, runDevTool, type SettingValues } from '@/utils/toolProcessors';
import { AdvancedSettingsPanel } from './AdvancedSettingsPanel';
import { ToolSection, ToolWorkspaceLayout } from './ToolWorkspaceLayout';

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

function outputExtensionForSlug(slug: string): string {
  if (slug.endsWith('-json') || slug === 'json-formatter' || slug === 'json-minifier') return 'json';
  if (slug.endsWith('-yaml')) return 'yaml';
  if (slug.endsWith('-csv')) return 'csv';
  if (slug.endsWith('-xml')) return 'xml';
  if (slug.endsWith('-html')) return 'html';
  if (slug.endsWith('-markdown')) return 'md';
  if (slug.startsWith('svg-')) return 'svg';
  return 'txt';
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

  const isUuid = slug === 'uuid-generator';
  const isDiff = slug === 'text-diff-checker';
  const isRegex = slug === 'regex-tester';
  const isMarkdownPreview = slug === 'markdown-previewer';
  const hasControlsRail = profile.fields.length > 0 || isRegex || isUuid;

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
    const ext = outputExtensionForSlug(slug);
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

  const inputLineCount = input ? input.split(/\r?\n/).length : 0;
  const outputLineCount = result.output ? result.output.split(/\r?\n/).length : 0;

  const editorWorkspace = (
    <div className="flex min-w-0 flex-col gap-lg">
      {/* Input editors */}
      {!isUuid && (
        <div className={`grid min-w-0 gap-lg ${isDiff ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
          <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
            <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-sm border-b border-light-border px-md py-1.5 dark:border-dark-border">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-light-text-muted dark:bg-dark-text-muted" aria-hidden="true" />
                <span className="font-label text-[12px] font-medium text-light-on-background dark:text-dark-primary">
                  {isDiff ? 'Original text (A)' : 'Input'}
                </span>
                <span className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                  {inputLineCount} {inputLineCount === 1 ? 'line' : 'lines'}
                </span>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => setInput(getSampleInputForDevTool(slug))}
                  className="rounded-sm border border-light-border bg-light-background px-2.5 py-1 font-label text-[11px] text-light-text-secondary transition-colors hover:border-light-border-strong hover:text-light-on-background dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary dark:hover:border-dark-border-strong dark:hover:text-dark-on-background"
                >
                  Sample
                </button>
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="rounded-sm border border-light-border bg-light-background px-2.5 py-1 font-label text-[11px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
                >
                  Clear
                </button>
              </div>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              spellCheck={false}
              aria-label={isDiff ? 'Original text' : 'Input'}
              placeholder={`Paste input for ${name}...`}
              className="min-h-[260px] w-full flex-1 resize-y bg-light-background p-md font-mono text-[13px] leading-relaxed text-light-on-surface placeholder:text-light-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-cyan/40 dark:bg-[#0B0D11] dark:text-dark-on-surface"
            />
          </section>

          {isDiff && (
            <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
              <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-sm border-b border-light-border px-md py-1.5 dark:border-dark-border">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
                  <span className="font-label text-[12px] font-medium text-light-on-background dark:text-dark-primary">
                    Modified text (B)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSecondary('')}
                  className="rounded-sm border border-light-border bg-light-background px-2.5 py-1 font-label text-[11px] text-light-text-muted transition-colors hover:border-spectral-red/50 hover:text-spectral-red dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-muted"
                >
                  Clear
                </button>
              </div>
              <textarea
                value={secondary}
                onChange={(e) => setSecondary(e.target.value)}
                spellCheck={false}
                aria-label="Modified text"
                placeholder="Paste modified text to compare..."
                className="min-h-[260px] w-full flex-1 resize-y bg-light-background p-md font-mono text-[13px] leading-relaxed text-light-on-surface placeholder:text-light-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-cyan/40 dark:bg-[#0B0D11] dark:text-dark-on-surface"
              />
            </section>
          )}
        </div>
      )}

      {/* Output / live preview */}
      <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-light-border bg-light-surface dark:border-dark-border dark:bg-dark-surface">
        <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-sm border-b border-light-border px-md py-1.5 dark:border-dark-border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-spectral-green" aria-hidden="true" />
            <span className="font-label text-[12px] font-medium text-light-on-background dark:text-dark-primary">
              {isMarkdownPreview ? 'Live preview' : 'Output'}
            </span>
            {result.meta ? (
              <span className="rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-mono text-[10px] text-accent-cyan">
                {result.meta}
              </span>
            ) : result.output ? (
              <span className="font-mono text-[10.5px] text-light-text-muted dark:text-dark-text-muted">
                {outputLineCount} {outputLineCount === 1 ? 'line' : 'lines'}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-xs">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!result.output}
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-light-border bg-light-background px-2.5 font-label text-[11px] text-light-text-secondary transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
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
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-light-border bg-light-background px-2.5 font-label text-[11px] text-light-text-secondary transition-colors hover:border-accent-cyan/60 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                download
              </span>
              <span>Download</span>
            </button>
          </div>
        </div>

        {result.error ? (
          <div
            role="alert"
            className="flex min-h-[220px] items-start gap-sm bg-spectral-red/5 p-md text-[12.5px] text-spectral-red"
          >
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[18px]" aria-hidden="true">
              error
            </span>
            <span className="min-w-0 break-words font-mono">{result.error}</span>
          </div>
        ) : isMarkdownPreview ? (
          <div className="min-h-[260px] bg-light-background p-lg dark:bg-[#0B0D11]">
            <SafeMarkdownBlocks source={result.output} />
          </div>
        ) : (
          <div className="relative flex min-h-[260px] flex-1 flex-col bg-light-background dark:bg-[#0B0D11]">
            {showColorSwatch && (
              <div className="flex items-center gap-md border-b border-light-border px-md py-sm dark:border-dark-border">
                <span
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0 rounded-sm border border-black/10 dark:border-white/15"
                  style={{
                    backgroundColor: slug.endsWith('-hex') ? result.output.trim() : input.trim(),
                  }}
                />
                <span className="font-body text-[12px] text-light-text-secondary dark:text-dark-text-secondary">
                  Color swatch preview
                </span>
              </div>
            )}
            <pre className="flex-1 overflow-auto whitespace-pre-wrap break-words p-md font-mono text-[13px] leading-relaxed text-light-on-surface dark:text-[#E4E4E7]">
              {result.output || 'Result will appear here automatically.'}
            </pre>
          </div>
        )}
      </section>
    </div>
  );

  if (!hasControlsRail) {
    const inputChars = input.length;
    const outputChars = result.output.length;
    const actionRail = (
      <div className="flex min-w-0 flex-col gap-lg">
        <ToolSection
          title="Run & output"
          description="Actions apply to the generated result."
          action={
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-accent-cyan/35 bg-accent-cyan/10 px-2 py-0.5 font-label text-[10px] uppercase tracking-wider text-accent-cyan">
              <span className="h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />
              Live
            </span>
          }
        >
          <button
            type="button"
            onClick={handleCopy}
            disabled={!result.output}
            className="nyrven-primary-btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-lg font-label text-[13.5px] font-medium text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              content_copy
            </span>
            <span>Copy output</span>
          </button>

          <div className="grid grid-cols-2 gap-xs">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!result.output}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan disabled:cursor-not-allowed disabled:opacity-40 dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                download
              </span>
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={() => setInput(getSampleInputForDevTool(slug))}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-sm border border-light-border bg-light-surface px-2.5 font-label text-[11.5px] text-light-text-secondary transition-colors hover:border-accent-cyan/50 hover:text-accent-cyan dark:border-dark-border dark:bg-dark-surface dark:text-dark-text-secondary"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                restart_alt
              </span>
              <span>Sample</span>
            </button>
          </div>

          <div className="divide-y divide-light-border font-mono text-[11px] dark:divide-dark-border">
            <div className="flex items-center justify-between gap-sm py-2">
              <span className="text-light-text-muted dark:text-dark-text-muted">Input</span>
              <span className="tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {inputChars} chars · {inputLineCount} {inputLineCount === 1 ? 'line' : 'lines'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-2">
              <span className="text-light-text-muted dark:text-dark-text-muted">Output</span>
              <span className="tabular-nums text-accent-cyan">
                {outputChars} chars · {outputLineCount} {outputLineCount === 1 ? 'line' : 'lines'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-sm py-2">
              <span className="text-light-text-muted dark:text-dark-text-muted">Status</span>
              <span className={result.error ? 'text-spectral-red' : 'text-spectral-green'}>
                {result.error ? 'Error' : 'Parsed'}
              </span>
            </div>
          </div>
        </ToolSection>

        <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
          <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
            shield
          </span>
          <span>Runs locally in your browser. Input text is never uploaded.</span>
        </div>
      </div>
    );

    return <ToolWorkspaceLayout controls={actionRail} workspace={editorWorkspace} stickyControls />;
  }

  const controls = (
    <div className="flex min-w-0 flex-col gap-lg">
      {isRegex && (
        <ToolSection title="Pattern" description="JavaScript regular expression to match against the input.">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="regex-pattern"
              className="font-label text-[12px] font-medium text-light-text-secondary dark:text-dark-text-secondary"
            >
              Regular expression
            </label>
            <input
              id="regex-pattern"
              type="text"
              spellCheck={false}
              value={secondary}
              onChange={(e) => setSecondary(e.target.value)}
              placeholder="[a-z0-9._%+-]+@[a-z0-9.-]+"
              className="h-10 w-full rounded-sm border border-light-border bg-light-background px-md font-mono text-[13px] text-light-on-surface placeholder:text-light-text-muted transition-colors hover:border-light-border-strong focus:border-accent-cyan focus:outline-none focus:ring-2 focus:ring-accent-cyan/20 dark:border-dark-border dark:bg-dark-background-elevated dark:text-dark-on-surface dark:hover:border-dark-border-strong"
            />
          </div>
        </ToolSection>
      )}

      {isUuid && (
        <ToolSection title="Generate" description="Create a fresh batch of identifiers with the options below.">
          <button
            type="button"
            onClick={() => setRegenTick((t) => t + 1)}
            className="nyrven-primary-btn inline-flex h-10 w-full items-center justify-center gap-2 rounded-sm bg-light-primary px-md font-label text-[13px] font-medium text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              refresh
            </span>
            <span>Regenerate UUIDs</span>
          </button>
        </ToolSection>
      )}

      {profile.fields.length > 0 && (
        <AdvancedSettingsPanel
          fields={profile.fields}
          values={settings}
          defaults={defaults}
          onChange={(k, v) => setSettings((prev) => ({ ...prev, [k]: v }))}
          onReset={() => setSettings(defaults)}
          defaultOpen
          compact
          title="Tool options"
        />
      )}

      <div className="flex items-start gap-2 rounded-md border border-light-border bg-light-background/60 px-md py-2.5 text-[11.5px] leading-snug text-light-text-muted dark:border-dark-border dark:bg-dark-background/40 dark:text-dark-text-muted">
        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[15px] text-accent-cyan" aria-hidden="true">
          shield
        </span>
        <span>Runs locally in your browser. Input text is never uploaded.</span>
      </div>
    </div>
  );

  return <ToolWorkspaceLayout controls={controls} workspace={editorWorkspace} stickyControls />;
}
