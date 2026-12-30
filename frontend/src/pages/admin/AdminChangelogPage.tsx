import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { CHANGELOG_ENTRIES } from '@/data/changelog';
import { formatWibDateTime } from '@/data/tiers';
import type { ChangelogCategory, ChangelogEntry } from '@/data/types';
import { AdminShell } from '@/layouts/AdminShell';
import {
  DEFAULT_DOCS_CMS,
  fetchCmsChangelog,
  fetchDocsCmsConfig,
  parseChangelogPublishingScript,
  saveCmsChangelog,
  saveDocsCmsConfig,
  seedDefaultCmsChangelog,
  toFirestoreId,
  type CmsChangelogRecord,
} from '@/services/stage3';
import type { AuthUser, CmsPublishState, DocsCmsConfigDocument } from '@/types/auth';

type TopTab = 'changelog' | 'docs_notes';
type EditorMode = 'manual' | 'script';

const SAMPLE_CHANGELOG_SCRIPT = JSON.stringify(
  {
    scriptType: 'nyrven.changelog.publishing-script',
    schemaVersion: '1.0',
    payload: {
      id: 'rel-2026-12-stage3',
      version: 'v1.4.0',
      date: 'December 2026',
      title: 'Studio Operations, Announcements & CMS Synchronization',
      category: 'Release',
      tag: 'Studio Operations',
      highlight: true,
      summary:
        'Launched live Useful Tools rate cards, Studio Announcements broadcasting, and Firestore CMS publishing workflows.',
      added: [
        'Added Useful Tools rate card configuration & Safe Credit Refund workflows.',
        'Added Projects, Mini Projects, and Changelog CMS with script import.',
      ],
      changed: [
        'Synced topbar announcements bell and public showcases with Firestore.',
      ],
      fixed: ['Normalized empty-state handling when baseline collections start fresh.'],
      notes: 'Published directly from the NYRVEN Admin Control Center.',
      relatedLinks: [
        { label: 'Documentation', to: '/docs' },
        { label: 'Changelog', to: '/changelog' },
      ],
    },
  },
  null,
  2
);

function createEmptyEntry(): ChangelogEntry {
  return {
    id: '',
    version: 'v1.0.0',
    date: 'December 2026',
    title: '',
    category: 'Release',
    tag: 'Studio Update',
    highlight: false,
    summary: '',
    changes: [],
    added: [''],
    changed: [],
    fixed: [],
    notes: '',
    relatedLinks: [],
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

export function AdminChangelogPage() {
  return (
    <AdminShell title="Docs & Changelog" activeNavId="changelog">
      {({ staffRole, userProfile }) => (
        <AdminChangelogContent staffRole={staffRole} userProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminChangelogContent({
  staffRole,
  userProfile,
}: {
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [topTab, setTopTab] = useState<TopTab>('changelog');
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<CmsChangelogRecord[]>([]);
  const [docsConfig, setDocsConfig] = useState<DocsCmsConfigDocument>(DEFAULT_DOCS_CMS);
  const [docsReason, setDocsReason] = useState('');
  const [savingDocs, setSavingDocs] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ChangelogCategory>('all');
  const [publishFilter, setPublishFilter] = useState<'all' | CmsPublishState>('all');

  // Editor modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>('manual');
  const [draft, setDraft] = useState<ChangelogEntry>(createEmptyEntry);
  const [editingOriginalState, setEditingOriginalState] = useState<CmsPublishState | null>(null);
  const [confirmPublishedOverwrite, setConfirmPublishedOverwrite] = useState(false);
  const [sortOrder, setSortOrder] = useState(10);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [scriptText, setScriptText] = useState(SAMPLE_CHANGELOG_SCRIPT);

  const scriptResult = useMemo(() => parseChangelogPublishingScript(scriptText), [scriptText]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [releases, dCfg] = await Promise.all([
        fetchCmsChangelog(true),
        fetchDocsCmsConfig(),
      ]);
      setRecords(releases);
      setDocsConfig(dCfg);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load Changelog & Docs CMS',
        description: err instanceof Error ? err.message : 'Check Firestore connection.',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const unseededCount = useMemo(() => {
    const existing = new Set(records.map((r) => r.id));
    return CHANGELOG_ENTRIES.filter((c) => !existing.has(c.id)).length;
  }, [records]);

  const stats = useMemo(
    () => ({
      total: records.length,
      published: records.filter((r) => r.publishState === 'Published').length,
      drafts: records.filter((r) => r.publishState === 'Draft').length,
      archived: records.filter((r) => r.publishState === 'Archived').length,
    }),
    [records]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (publishFilter !== 'all' && r.publishState !== publishFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.version.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q)
      );
    });
  }, [catFilter, publishFilter, records, searchQuery]);

  const handleSeedDefaults = async () => {
    if (!isAdmin) return;
    setSeeding(true);
    try {
      const count = await seedDefaultCmsChangelog(userProfile);
      pushToast({
        variant: 'success',
        title: count > 0 ? `Imported ${count} releases` : 'All releases already synced',
      });
      void loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Seed failed',
        description: err instanceof Error ? err.message : 'Unable to seed releases.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const openEditor = (rec?: CmsChangelogRecord) => {
    if (rec) {
      setDraft({
        id: rec.id,
        version: rec.version,
        date: rec.date,
        title: rec.title,
        category: rec.category,
        tag: rec.tag,
        highlight: rec.highlight,
        summary: rec.summary,
        changes: rec.changes,
        added: rec.added ?? [],
        changed: rec.changed ?? [],
        fixed: rec.fixed ?? [],
        notes: rec.notes ?? '',
        relatedLinks: rec.relatedLinks ?? [],
      });
      setEditingOriginalState(rec.publishState);
      setSortOrder(rec.sortOrder);
    } else {
      setDraft(createEmptyEntry());
      setEditingOriginalState(null);
      setSortOrder(5);
    }
    setConfirmPublishedOverwrite(false);
    setEditorMode('manual');
    setEditorOpen(true);
  };

  const applyScriptToDraft = () => {
    if (!scriptResult.valid || !scriptResult.mapped) return;
    setDraft(scriptResult.mapped);
    setEditorMode('manual');
    pushToast({
      variant: 'success',
      title: 'Changelog script applied to draft',
      description: `Review ${scriptResult.mapped.version} before publishing.`,
    });
  };

  const handleSaveRelease = async (targetState: CmsPublishState) => {
    if (!isAdmin) return;
    if (!draft.version.trim() || !draft.title.trim() || !draft.summary.trim()) {
      pushToast({ variant: 'error', title: 'Version, title, and summary are required.' });
      return;
    }
    if (
      editingOriginalState === 'Published' &&
      targetState === 'Published' &&
      !confirmPublishedOverwrite
    ) {
      pushToast({
        variant: 'warning',
        title: 'Published Update Protection',
        description: 'Check the confirmation box below before modifying an already-published release.',
      });
      return;
    }

    setSaving(true);
    try {
      const nextEntry: ChangelogEntry = {
        ...draft,
        id: toFirestoreId(draft.id || `${draft.version}-${draft.title}`, 'rel'),
      };
      await saveCmsChangelog({
        adminProfile: userProfile,
        entry: nextEntry,
        publishState: targetState,
        sortOrder,
        reason: `Changelog CMS ${targetState} save`,
      });
      pushToast({
        variant: 'success',
        title: `Saved ${nextEntry.version} (${targetState})`,
        description: targetState === 'Published' ? 'Synced live to /changelog.' : undefined,
      });
      setEditorOpen(false);
      void loadAll();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save changelog entry.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDocs = async () => {
    if (!isAdmin) return;
    setSavingDocs(true);
    try {
      const saved = await saveDocsCmsConfig({
        adminProfile: userProfile,
        nextVersion: docsConfig.version + 1,
        config: docsConfig,
        reason: docsReason.trim() || 'Updated public documentation intro & notices',
      });
      setDocsConfig(saved);
      setDocsReason('');
      pushToast({
        variant: 'success',
        title: `Documentation Notes v${saved.version} published`,
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to save Docs config',
        description: err instanceof Error ? err.message : 'Unable to save.',
      });
    } finally {
      setSavingDocs(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-end">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            Content · Releases & Guides
          </span>
          <h1 className="mt-1 font-display text-headline-lg text-dark-primary">
            Docs & Changelog Management
          </h1>
          <p className="mt-1 font-body text-body-md text-dark-text-secondary">
            Curate studio release notes with Manual Entry or JSON Publishing Script import, plus manage public Documentation notes.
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
              <span>{seeding ? 'Syncing...' : `Sync Releases (${unseededCount})`}</span>
            </button>
          )}
          {isAdmin && topTab === 'changelog' && (
            <button
              type="button"
              onClick={() => openEditor()}
              className="inline-flex items-center gap-1.5 rounded border border-accent-cyan/40 bg-accent-cyan/15 px-md py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/25"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              <span>New Release</span>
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
              Moderators can inspect changelog releases and documentation notices. Only Tier 10 Administrators can publish or edit releases.
            </p>
          </div>
        </div>
      )}

      {/* Top Tabs */}
      <div className="flex flex-wrap items-center gap-xs border-b border-dark-border pb-sm">
        <button
          type="button"
          onClick={() => setTopTab('changelog')}
          className={`inline-flex items-center gap-1.5 rounded px-md py-sm font-label text-label-md ${
            topTab === 'changelog'
              ? 'border border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan'
              : 'border border-transparent text-dark-text-secondary hover:bg-dark-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">history_edu</span>
          <span>Changelog Releases ({records.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTopTab('docs_notes')}
          className={`inline-flex items-center gap-1.5 rounded px-md py-sm font-label text-label-md ${
            topTab === 'docs_notes'
              ? 'border border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan'
              : 'border border-transparent text-dark-text-secondary hover:bg-dark-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">menu_book</span>
          <span>Documentation Notices (v{docsConfig.version})</span>
        </button>
      </div>

      {topTab === 'changelog' ? (
        <div className="space-y-lg">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
            <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
              <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                Releases Tracked
              </span>
              <p className="mt-1 font-display text-headline-md text-dark-primary tabular-nums">
                {stats.total}
              </p>
            </div>
            <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
              <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                Published
              </span>
              <p className="mt-1 font-display text-headline-md text-emerald-400 tabular-nums">
                {stats.published}
              </p>
            </div>
            <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
              <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                Drafts
              </span>
              <p className="mt-1 font-display text-headline-md text-amber-400 tabular-nums">
                {stats.drafts}
              </p>
            </div>
            <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
              <span className="font-mono text-[10px] uppercase text-dark-text-muted">
                Archived
              </span>
              <p className="mt-1 font-display text-headline-md text-dark-text-secondary tabular-nums">
                {stats.archived}
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="grid gap-md rounded-md border border-dark-border bg-dark-surface p-md md:grid-cols-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search version, title, summary..."
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as 'all' | ChangelogCategory)}
              className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
            >
              <option value="all">All Release Categories</option>
              <option value="Release">Release</option>
              <option value="Improvement">Improvement</option>
              <option value="Fix">Fix</option>
              <option value="Design">Design</option>
              <option value="Infrastructure">Infrastructure</option>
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

          {/* Release List */}
          <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
                  <th className="px-lg py-md">Version & Date</th>
                  <th className="px-md py-md">Release Title</th>
                  <th className="px-md py-md">Category</th>
                  <th className="px-md py-md">Publish State</th>
                  <th className="px-md py-md">Updated</th>
                  <th className="px-lg py-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border text-body-sm">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-dark-surface-raised/60">
                    <td className="px-lg py-md">
                      <p className="font-mono text-label-md text-accent-cyan">{rec.version}</p>
                      <p className="font-mono text-[11px] text-dark-text-muted">{rec.date}</p>
                    </td>
                    <td className="px-md py-md">
                      <p className="font-title text-label-lg text-dark-primary">{rec.title}</p>
                      <p className="line-clamp-1 text-[12px] text-dark-text-secondary">
                        {rec.summary}
                      </p>
                    </td>
                    <td className="px-md py-md font-mono text-[11px] text-dark-text-secondary">
                      {rec.category}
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
                          to="/changelog"
                          target="_blank"
                          className="rounded border border-dark-border bg-dark-background px-sm py-1 font-mono text-[11px] text-dark-text-secondary hover:text-dark-primary"
                        >
                          View Public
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
                        ? 'No changelog releases persisted yet. Click "Sync Releases" above to import studio history.'
                        : 'No releases match the active filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-lg rounded-md border border-dark-border bg-dark-surface p-xl">
          <div className="flex items-center justify-between border-b border-dark-border pb-md">
            <div>
              <h2 className="font-title text-title-lg text-dark-primary">
                Public Documentation Callout Notes
              </h2>
              <p className="text-body-sm text-dark-text-secondary">
                Configured notes sync directly to /docs studio notice callouts.
              </p>
            </div>
            <Link
              to="/docs"
              target="_blank"
              className="rounded border border-dark-border px-md py-xs font-mono text-[11px] text-accent-cyan hover:border-accent-cyan/50"
            >
              Open /docs →
            </Link>
          </div>

          <div className="space-y-md">
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                Introduction Banner Note
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={docsConfig.introBannerNote}
                onChange={(e) =>
                  setDocsConfig({ ...docsConfig, introBannerNote: e.target.value })
                }
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                Privacy & File Processing Notice
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={docsConfig.processingNotice}
                onChange={(e) =>
                  setDocsConfig({ ...docsConfig, processingNotice: e.target.value })
                }
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                Developer Support Summary Note
              </label>
              <textarea
                rows={2}
                disabled={!isAdmin}
                value={docsConfig.supportNote}
                onChange={(e) => setDocsConfig({ ...docsConfig, supportNote: e.target.value })}
                className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary disabled:opacity-60"
              />
            </div>
            {isAdmin && (
              <>
                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                    Audit Reason
                  </label>
                  <input
                    type="text"
                    value={docsReason}
                    onChange={(e) => setDocsReason(e.target.value)}
                    placeholder="e.g., Clarified browser vs server tool processing notice"
                    className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingDocs}
                    onClick={() => void handleSaveDocs()}
                    className="rounded border border-accent-cyan/40 bg-accent-cyan/20 px-lg py-sm font-label text-label-md text-accent-cyan hover:bg-accent-cyan/30 disabled:opacity-50"
                  >
                    {savingDocs ? 'Publishing...' : 'Publish Documentation Notes'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* CHANGELOG EDITOR MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-lg">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-lg border border-dark-border bg-dark-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-dark-border px-xl py-md">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  NYRVEN Changelog Publishing Console
                </span>
                <h2 className="font-title text-title-lg text-dark-primary">
                  {draft.version} — {draft.title || 'New Studio Release'}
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
                    Script Import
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
                <div className="space-y-md">
                  {editingOriginalState === 'Published' && isAdmin && (
                    <div className="rounded border border-amber-500/40 bg-amber-500/10 p-md">
                      <p className="font-title text-label-md text-amber-300">
                        Published Update Protection
                      </p>
                      <p className="mt-0.5 text-body-sm text-dark-text-secondary">
                        This release is currently live on <code className="font-mono">/changelog</code>. Confirm overwrite below before publishing edits.
                      </p>
                      <label className="mt-sm flex items-center gap-xs text-body-sm text-amber-200">
                        <input
                          type="checkbox"
                          checked={confirmPublishedOverwrite}
                          onChange={(e) => setConfirmPublishedOverwrite(e.target.checked)}
                        />
                        <span>Confirm updating an already-published release note</span>
                      </label>
                    </div>
                  )}

                  <div className="grid gap-md sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Version
                      </label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={draft.version}
                        onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Release Date Label
                      </label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={draft.date}
                        onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Category
                      </label>
                      <select
                        disabled={!isAdmin}
                        value={draft.category}
                        onChange={(e) =>
                          setDraft({ ...draft, category: e.target.value as ChangelogCategory })
                        }
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      >
                        <option value="Release">Release</option>
                        <option value="Improvement">Improvement</option>
                        <option value="Fix">Fix</option>
                        <option value="Design">Design</option>
                        <option value="Infrastructure">Infrastructure</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-md sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Release Title
                      </label>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                        Sort Order (lower = newer)
                      </label>
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={sortOrder}
                        onChange={(e) => setSortOrder(Number(e.target.value))}
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                      Summary
                    </label>
                    <textarea
                      rows={2}
                      disabled={!isAdmin}
                      value={draft.summary}
                      onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                      className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                    />
                  </div>

                  <div className="grid gap-md md:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-emerald-400">
                        Added (one per line)
                      </label>
                      <textarea
                        rows={4}
                        disabled={!isAdmin}
                        value={(draft.added ?? []).join('\n')}
                        onChange={(e) =>
                          setDraft({ ...draft, added: e.target.value.split('\n') })
                        }
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-accent-cyan">
                        Changed (one per line)
                      </label>
                      <textarea
                        rows={4}
                        disabled={!isAdmin}
                        value={(draft.changed ?? []).join('\n')}
                        onChange={(e) =>
                          setDraft({ ...draft, changed: e.target.value.split('\n') })
                        }
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-mono text-[11px] uppercase text-amber-400">
                        Fixed (one per line)
                      </label>
                      <textarea
                        rows={4}
                        disabled={!isAdmin}
                        value={(draft.fixed ?? []).join('\n')}
                        onChange={(e) =>
                          setDraft({ ...draft, fixed: e.target.value.split('\n') })
                        }
                        className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid gap-lg lg:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase text-dark-text-muted">
                        Publishing Script JSON (nyrven.changelog.publishing-script)
                      </span>
                      <button
                        type="button"
                        onClick={() => setScriptText(SAMPLE_CHANGELOG_SCRIPT)}
                        className="font-mono text-[11px] text-accent-cyan hover:underline"
                      >
                        Load Sample
                      </button>
                    </div>
                    <textarea
                      rows={15}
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
                            VALID RELEASE SCRIPT
                          </p>
                          <p className="text-dark-primary">
                            <strong>{scriptResult.mapped.version}</strong> — {scriptResult.mapped.title}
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
                        Apply Parsed Script to Release Draft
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
                  {draft.id && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveRelease('Archived')}
                      className="rounded border border-rose-500/30 bg-rose-500/10 px-md py-sm font-label text-label-md text-rose-400 disabled:opacity-50"
                    >
                      Archive Release
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveRelease('Draft')}
                    className="rounded border border-dark-border bg-dark-background px-md py-sm font-label text-label-md text-dark-primary disabled:opacity-50"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveRelease('Published')}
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

export default AdminChangelogPage;
