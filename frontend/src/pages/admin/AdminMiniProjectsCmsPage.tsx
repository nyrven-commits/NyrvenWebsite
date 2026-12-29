import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { MINI_PROJECTS } from '@/data/miniProjects';
import { formatWibDateTime } from '@/data/tiers';
import type { MiniProjectItem, WorkStatus } from '@/data/types';
import { AdminShell } from '@/layouts/AdminShell';
import {
  fetchCmsMiniProjects,
  parseMiniProjectPublishingScript,
  saveCmsMiniProject,
  seedDefaultCmsMiniProjects,
  toFirestoreId,
  type CmsMiniProjectRecord,
} from '@/services/stage3';
import type { AuthUser, CmsPublishState } from '@/types/auth';

type EditorMode = 'manual' | 'script';
type ManualTab = 'identity' | 'why' | 'usage' | 'status';

const SAMPLE_MINI_SCRIPT = JSON.stringify(
  {
    scriptType: 'nyrven.mini-project.publishing-script',
    schemaVersion: '1.0',
    payload: {
      slug: 'token-contrast-checker',
      name: 'Token Contrast Checker',
      tag: 'Design Utility',
      status: 'ACTIVE',
      summary: 'Compact WCAG contrast inspector tailored for NYRVEN dark and light design tokens.',
      whyItExists:
        'Surface readability breaks quietly when subtle gray tokens drift. This compact lab tests foreground/background pairs rapidly.',
      howToUse: [
        'Pick a NYRVEN surface and foreground token.',
        'Check AA and AAA contrast ratios directly.',
      ],
      stack: ['React', 'TypeScript', 'Color Math'],
      icon: 'contrast',
      updatedAt: 'Dec 2026',
      externalUrl: null,
    },
  },
  null,
  2
);

function createEmptyMini(): MiniProjectItem {
  return {
    slug: '',
    name: '',
    tag: 'Experiment',
    status: 'ACTIVE',
    summary: '',
    whyItExists: '',
    howToUse: [''],
    stack: ['TypeScript', 'React'],
    externalUrl: null,
    icon: 'science',
    updatedAt: 'Dec 2026',
  };
}

function PublishBadge({ state }: { state: CmsPublishState }) {
  if (state === 'Published') {
    return (
      <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
        PUBLISHED
      </span>
    );
  }
  if (state === 'Archived') {
    return (
      <span className="rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[10px] text-dark-text-muted">
        ARCHIVED
      </span>
    );
  }
  return (
    <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-400">
      DRAFT
    </span>
  );
}

export function AdminMiniProjectsCmsPage() {
  return (
    <AdminShell title="Mini Projects CMS" activeNavId="mini-projects">
      {({ staffRole, userProfile }) => (
        <AdminMiniProjectsCmsContent staffRole={staffRole} userProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminMiniProjectsCmsContent({
  staffRole,
  userProfile,
}: {
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<CmsMiniProjectRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkStatus>('all');
  const [publishFilter, setPublishFilter] = useState<'all' | CmsPublishState>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>('manual');
  const [manualTab, setManualTab] = useState<ManualTab>('identity');
  const [draft, setDraft] = useState<MiniProjectItem>(createEmptyMini);
  const [sortOrder, setSortOrder] = useState(100);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [scriptText, setScriptText] = useState(SAMPLE_MINI_SCRIPT);

  const scriptResult = useMemo(() => parseMiniProjectPublishingScript(scriptText), [scriptText]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchCmsMiniProjects(true);
      setRecords(list);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load Mini Projects CMS',
        description: err instanceof Error ? err.message : 'Check Firestore connection.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const unseededCount = useMemo(() => {
    const existing = new Set(records.map((r) => r.slug));
    return MINI_PROJECTS.filter((m) => !existing.has(m.slug)).length;
  }, [records]);

  const stats = useMemo(
    () => ({
      total: records.length,
      published: records.filter((r) => r.publishState === 'Published').length,
      drafts: records.filter((r) => r.publishState === 'Draft').length,
      ended: records.filter((r) => r.status === 'ENDED' || r.publishState === 'Archived').length,
    }),
    [records]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (publishFilter !== 'all' && r.publishState !== publishFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.tag.toLowerCase().includes(q)
      );
    });
  }, [publishFilter, records, searchQuery, statusFilter]);

  const handleSeedDefaults = async () => {
    if (!isAdmin) return;
    setSeeding(true);
    try {
      const count = await seedDefaultCmsMiniProjects(userProfile);
      pushToast({
        variant: 'success',
        title: count > 0 ? `Imported ${count} mini projects` : 'All mini projects already synced',
      });
      void loadRecords();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Seed failed',
        description: err instanceof Error ? err.message : 'Unable to seed mini projects.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const openEditor = (rec?: CmsMiniProjectRecord) => {
    if (rec) {
      setDraft({
        slug: rec.slug,
        name: rec.name,
        tag: rec.tag,
        status: rec.status,
        summary: rec.summary,
        whyItExists: rec.whyItExists,
        howToUse: rec.howToUse.length > 0 ? rec.howToUse : [''],
        stack: rec.stack.length > 0 ? rec.stack : ['TypeScript'],
        externalUrl: rec.externalUrl,
        icon: rec.icon,
        updatedAt: rec.updatedAt,
      });
      setSortOrder(rec.sortOrder);
    } else {
      setDraft(createEmptyMini());
      setSortOrder((records.length + 1) * 10);
    }
    setEditorMode('manual');
    setManualTab('identity');
    setEditorOpen(true);
  };

  const applyScriptToDraft = () => {
    if (!scriptResult.valid || !scriptResult.mapped) return;
    setDraft(scriptResult.mapped);
    setEditorMode('manual');
    setManualTab('identity');
    pushToast({
      variant: 'success',
      title: 'Mini Project script applied to draft',
      description: `Review fields for "${scriptResult.mapped.name}" before saving.`,
    });
  };

  const handleSave = async (publishState: CmsPublishState, forceEnded = false) => {
    if (!isAdmin) return;
    if (!draft.name.trim() || !draft.summary.trim()) {
      pushToast({ variant: 'error', title: 'Mini Project name and summary are required.' });
      return;
    }
    setSaving(true);
    try {
      const nextMini: MiniProjectItem = {
        ...draft,
        slug: toFirestoreId(draft.slug || draft.name, 'mini'),
        status: forceEnded ? 'ENDED' : draft.status,
      };
      await saveCmsMiniProject({
        adminProfile: userProfile,
        mini: nextMini,
        publishState,
        sortOrder,
        reason: `Mini Projects CMS ${publishState} save`,
      });
      pushToast({
        variant: 'success',
        title: `Saved "${nextMini.name}" (${publishState})`,
      });
      setEditorOpen(false);
      void loadRecords();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to persist mini project.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-end">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            Content · Section 11.2 Compact Schema
          </span>
          <h1 className="mt-1 font-display text-headline-lg text-dark-primary">
            Mini Projects CMS
          </h1>
          <p className="mt-1 font-body text-body-md text-dark-text-secondary">
            Manage small builds and studio experiments using the Section 11.2 compact schema (version labels intentionally omitted).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          {isAdmin && unseededCount > 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDefaults()}
              className="inline-flex items-center gap-1.5 rounded border border-dark-border bg-dark-surface px-md py-sm font-label text-label-md text-dark-text-secondary hover:border-accent-cyan/40 hover:text-accent-cyan"
            >
              <span className="material-symbols-outlined text-[16px]">cloud_sync</span>
              <span>{seeding ? 'Syncing...' : `Sync Baseline (${unseededCount})`}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => openEditor()}
              className="inline-flex items-center gap-1.5 rounded border border-accent-cyan/40 bg-accent-cyan/15 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/25"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>New Mini Project</span>
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="flex items-start gap-md rounded-md border border-amber-500/30 bg-amber-500/10 p-md">
          <span className="material-symbols-outlined mt-0.5 text-[18px] text-amber-400">
            visibility
          </span>
          <div>
            <p className="font-title text-label-lg text-amber-300">Moderator Read-Only Scope</p>
            <p className="font-body text-body-sm text-dark-text-secondary">
              Moderators can inspect mini projects and script outputs. Only Tier 10 Administrators can publish or archive mini projects.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Mini Projects
          </span>
          <p className="mt-1 font-display text-headline-md text-dark-primary tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Published
          </span>
          <p className="mt-1 font-display text-headline-md text-emerald-400 tabular-nums">
            {stats.published}
          </p>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Drafts
          </span>
          <p className="mt-1 font-display text-headline-md text-amber-400 tabular-nums">
            {stats.drafts}
          </p>
        </div>
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Ended / Archived
          </span>
          <p className="mt-1 font-display text-headline-md text-dark-text-secondary tabular-nums">
            {stats.ended}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-md rounded-md border border-dark-border bg-dark-surface p-md md:grid-cols-3">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search mini project name, tag, slug..."
          className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-text-muted"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkStatus)}
          className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
        >
          <option value="all">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="BETA">BETA</option>
          <option value="ENDED">ENDED</option>
          <option value="ARCHIVED">ARCHIVED</option>
          <option value="CONCEPT">CONCEPT</option>
        </select>
        <select
          value={publishFilter}
          onChange={(e) => setPublishFilter(e.target.value as 'all' | CmsPublishState)}
          className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
        >
          <option value="all">All Publish States</option>
          <option value="Published">Published</option>
          <option value="Draft">Draft</option>
          <option value="Archived">Archived</option>
        </select>
      </div>

      {/* Compact Section 11.2 Table (NO Version column) */}
      <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
              <th className="px-lg py-md">Mini Project & Slug</th>
              <th className="px-md py-md">Tag</th>
              <th className="px-md py-md">Status</th>
              <th className="px-md py-md">Publish State</th>
              <th className="px-md py-md">Updated</th>
              <th className="px-lg py-md text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-border text-body-sm">
            {filtered.map((rec) => (
              <tr key={rec.slug} className="hover:bg-dark-surface-raised/60">
                <td className="px-lg py-md">
                  <div className="flex items-center gap-md">
                    <span className="material-symbols-outlined text-[20px] text-accent-cyan">
                      {rec.icon}
                    </span>
                    <div>
                      <p className="font-title text-label-lg text-dark-primary">{rec.name}</p>
                      <p className="font-mono text-[11px] text-dark-text-muted">/{rec.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="px-md py-md font-mono text-[12px] text-dark-text-secondary">
                  {rec.tag}
                </td>
                <td className="px-md py-md">
                  <span className="rounded border border-dark-border bg-dark-background px-2 py-0.5 font-mono text-[10px] text-dark-primary">
                    {rec.status}
                  </span>
                </td>
                <td className="px-md py-md">
                  <PublishBadge state={rec.publishState} />
                </td>
                <td className="px-md py-md font-mono text-[11px] text-dark-text-muted">
                  {formatWibDateTime(rec.updatedAtMs)}
                </td>
                <td className="px-lg py-md text-right">
                  <div className="inline-flex items-center gap-xs">
                    <Link
                      to={`/mini-projects/${rec.slug}`}
                      target="_blank"
                      className="rounded border border-dark-border bg-dark-background px-sm py-1 font-mono text-[11px] text-dark-text-secondary hover:text-dark-primary"
                    >
                      Preview
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditor(rec)}
                      className="rounded border border-dark-border bg-dark-background px-sm py-1 font-label text-label-sm text-dark-primary hover:border-accent-cyan/50 hover:text-accent-cyan"
                    >
                      {isAdmin ? 'Edit' : 'Inspect'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-lg py-3xl text-center text-dark-text-muted">
                  {records.length === 0
                    ? 'No mini projects synced yet. Click "Sync Baseline" above to import the studio mini projects.'
                    : 'No mini projects match the current filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* EDITOR MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-lg">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-lg border border-dark-border bg-dark-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-dark-border px-xl py-md">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  NYRVEN Mini Project Schema 11.2 (No Version)
                </span>
                <h2 className="font-title text-title-lg text-dark-primary">
                  {draft.name || 'New Mini Project'}
                </h2>
              </div>
              <div className="flex items-center gap-sm">
                <div className="flex rounded border border-dark-border bg-dark-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setEditorMode('manual')}
                    className={`rounded px-md py-1 font-mono text-[11px] ${
                      editorMode === 'manual' ? 'bg-accent-cyan/20 text-accent-cyan' : 'text-dark-text-muted'
                    }`}
                  >
                    Manual Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('script')}
                    className={`rounded px-md py-1 font-mono text-[11px] ${
                      editorMode === 'script' ? 'bg-accent-cyan/20 text-accent-cyan' : 'text-dark-text-muted'
                    }`}
                  >
                    JSON Script Import
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded p-1 text-dark-text-muted hover:text-dark-primary"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-xl">
              {editorMode === 'manual' ? (
                <div className="space-y-lg">
                  <div className="flex flex-wrap gap-xs border-b border-dark-border pb-sm">
                    {(
                      [
                        { id: 'identity', label: '1. Identity & Tag' },
                        { id: 'why', label: '2. Why It Exists' },
                        { id: 'usage', label: '3. How To Use' },
                        { id: 'status', label: '4. Stack & Status' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setManualTab(t.id)}
                        className={`rounded px-md py-1.5 font-label text-label-sm ${
                          manualTab === t.id
                            ? 'bg-accent-cyan/15 text-accent-cyan'
                            : 'text-dark-text-secondary hover:bg-dark-background'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {manualTab === 'identity' && (
                    <div className="space-y-md">
                      <div className="grid gap-md sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            Name
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.name}
                            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            Slug
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.slug}
                            onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                          />
                        </div>
                      </div>
                      <div className="grid gap-md sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            Tag
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.tag}
                            onChange={(e) => setDraft({ ...draft, tag: e.target.value })}
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            Material Icon
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.icon}
                            onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Short Summary
                        </label>
                        <textarea
                          rows={2}
                          disabled={!isAdmin}
                          value={draft.summary}
                          onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                        />
                      </div>
                    </div>
                  )}

                  {manualTab === 'why' && (
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Why It Exists
                      </label>
                      <textarea
                        rows={5}
                        disabled={!isAdmin}
                        value={draft.whyItExists}
                        onChange={(e) => setDraft({ ...draft, whyItExists: e.target.value })}
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                  )}

                  {manualTab === 'usage' && (
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        How To Use Steps (one per line)
                      </label>
                      <textarea
                        rows={5}
                        disabled={!isAdmin}
                        value={draft.howToUse.join('\n')}
                        onChange={(e) =>
                          setDraft({ ...draft, howToUse: e.target.value.split('\n') })
                        }
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                  )}

                  {manualTab === 'status' && (
                    <div className="grid gap-md sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Lifecycle Status
                        </label>
                        <select
                          disabled={!isAdmin}
                          value={draft.status}
                          onChange={(e) =>
                            setDraft({ ...draft, status: e.target.value as WorkStatus })
                          }
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                        >
                          <option value="ACTIVE">ACTIVE</option>
                          <option value="BETA">BETA</option>
                          <option value="ENDED">ENDED</option>
                          <option value="ARCHIVED">ARCHIVED</option>
                          <option value="CONCEPT">CONCEPT</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Sort Order
                        </label>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={sortOrder}
                          onChange={(e) => setSortOrder(Number(e.target.value))}
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Stack (comma separated)
                        </label>
                        <input
                          type="text"
                          disabled={!isAdmin}
                          value={draft.stack.join(', ')}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              stack: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          External Destination URL (optional)
                        </label>
                        <input
                          type="url"
                          disabled={!isAdmin}
                          value={draft.externalUrl ?? ''}
                          onChange={(e) =>
                            setDraft({ ...draft, externalUrl: e.target.value || null })
                          }
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-lg lg:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase text-dark-text-muted">
                        Publishing Script JSON (nyrven.mini-project.publishing-script)
                      </span>
                      <button
                        type="button"
                        onClick={() => setScriptText(SAMPLE_MINI_SCRIPT)}
                        className="font-mono text-[11px] text-accent-cyan hover:underline"
                      >
                        Load Sample
                      </button>
                    </div>
                    <textarea
                      rows={14}
                      value={scriptText}
                      onChange={(e) => setScriptText(e.target.value)}
                      className="w-full rounded border border-dark-border bg-dark-background p-md font-mono text-[12px] text-dark-primary"
                    />
                  </div>
                  <div className="space-y-md">
                    <div className="rounded border border-dark-border bg-dark-background p-md">
                      <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                        Validation Status
                      </span>
                      {scriptResult.valid && scriptResult.mapped ? (
                        <div className="mt-2 space-y-xs text-body-sm">
                          <p className="font-mono text-[12px] text-emerald-400">
                            VALID COMPACT SCHEMA
                          </p>
                          <p className="text-dark-primary">
                            <strong>{scriptResult.mapped.name}</strong> · {scriptResult.mapped.tag}
                          </p>
                          <p className="text-dark-text-secondary">{scriptResult.mapped.summary}</p>
                        </div>
                      ) : (
                        <div className="mt-2 space-y-xs text-[12px] text-rose-400">
                          {scriptResult.errors.map((err, i) => (
                            <p key={i}>• {err}</p>
                          ))}
                        </div>
                      )}
                      {scriptResult.warnings.length > 0 && (
                        <div className="mt-2 space-y-xs text-[12px] text-amber-400">
                          {scriptResult.warnings.map((w, i) => (
                            <p key={i}>! {w}</p>
                          ))}
                        </div>
                      )}
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={!scriptResult.valid}
                        onClick={applyScriptToDraft}
                        className="w-full rounded border border-accent-cyan/40 bg-accent-cyan/20 py-sm font-label text-label-md text-accent-cyan disabled:opacity-40"
                      >
                        Apply Parsed Script to Draft
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-sm border-t border-dark-border px-xl py-md">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded border border-dark-border px-md py-sm font-label text-label-md text-dark-text-secondary"
              >
                Close
              </button>
              {isAdmin && (
                <div className="flex flex-wrap items-center gap-sm">
                  {draft.slug && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('Archived', true)}
                      className="rounded border border-rose-500/30 bg-rose-500/10 px-md py-sm font-label text-label-md text-rose-400 disabled:opacity-50"
                    >
                      Mark ENDED & Archive
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('Draft')}
                    className="rounded border border-dark-border bg-dark-background px-md py-sm font-label text-label-md text-dark-primary disabled:opacity-50"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('Published')}
                    className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-lg py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/30 disabled:opacity-50"
                  >
                    {saving ? 'Publishing...' : 'Publish Live'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminMiniProjectsCmsPage;
