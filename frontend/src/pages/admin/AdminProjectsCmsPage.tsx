import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '@/app/ToastProvider';
import { PROJECTS } from '@/data/projects';
import { formatWibDateTime } from '@/data/tiers';
import type { ProjectItem, WorkStatus } from '@/data/types';
import { AdminShell } from '@/layouts/AdminShell';
import {
  fetchCmsProjects,
  parseProjectPublishingScript,
  saveCmsProject,
  seedDefaultCmsProjects,
  toFirestoreId,
  type CmsProjectRecord,
} from '@/services/stage3';
import type { AuthUser, CmsPublishState } from '@/types/auth';

type EditorMode = 'manual' | 'script';
type ManualTab = 'identity' | 'overview' | 'features' | 'publish';

const SAMPLE_PROJECT_SCRIPT = JSON.stringify(
  {
    scriptType: 'nyrven.project.publishing-script',
    schemaVersion: '1.0',
    payload: {
      slug: 'nyrven-cli-bridge',
      name: 'NYRVEN CLI Bridge',
      version: 'v1.0.0',
      status: 'ACTIVE',
      category: 'Developer Tooling',
      summary: 'Lightweight CLI companion for syncing local workspace presets and templates.',
      overview:
        'Connects terminal automation scripts cleanly with NYRVEN studio asset standards.',
      problems: ['Manual preset copying across workstations'],
      features: ['Deterministic config hashing', 'Zero-dependency binary runner'],
      stack: ['TypeScript', 'Node.js', 'CLI'],
      usageSteps: [
        { title: 'Install package', command: 'npm i -g nyrven-bridge', note: 'Installs global binary.' },
      ],
      platforms: ['Windows', 'Web'],
      icon: 'terminal',
      accent: 'cyan',
      updatedAt: 'Dec 2026',
      externalUrl: null,
    },
  },
  null,
  2
);

function createEmptyProject(): ProjectItem {
  return {
    slug: '',
    name: '',
    version: 'v1.0.0',
    status: 'ACTIVE',
    category: 'Web Platform',
    summary: '',
    overview: '',
    problems: [''],
    features: [''],
    stack: ['TypeScript', 'React'],
    usageSteps: [{ title: 'Step 1', note: '' }],
    externalUrl: null,
    icon: 'deployed_code',
    accent: 'cyan',
    updatedAt: 'Dec 2026',
    platforms: ['Web'],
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

export function AdminProjectsCmsPage() {
  return (
    <AdminShell title="Projects CMS" activeNavId="projects">
      {({ staffRole, userProfile }) => (
        <AdminProjectsCmsContent staffRole={staffRole} userProfile={userProfile} />
      )}
    </AdminShell>
  );
}

function AdminProjectsCmsContent({
  staffRole,
  userProfile,
}: {
  staffRole: 'admin' | 'moderator';
  userProfile: AuthUser;
}) {
  const { pushToast } = useToast();
  const isAdmin = staffRole === 'admin';

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<CmsProjectRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkStatus>('all');
  const [publishFilter, setPublishFilter] = useState<'all' | CmsPublishState>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>('manual');
  const [manualTab, setManualTab] = useState<ManualTab>('identity');
  const [draft, setDraft] = useState<ProjectItem>(createEmptyProject);
  const [sortOrder, setSortOrder] = useState(100);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Script import state
  const [scriptText, setScriptText] = useState(SAMPLE_PROJECT_SCRIPT);

  const scriptResult = useMemo(() => parseProjectPublishingScript(scriptText), [scriptText]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchCmsProjects(true);
      setRecords(list);
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to load Projects CMS',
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
    return PROJECTS.filter((p) => !existing.has(p.slug)).length;
  }, [records]);

  const stats = useMemo(() => {
    return {
      total: records.length,
      published: records.filter((r) => r.publishState === 'Published').length,
      drafts: records.filter((r) => r.publishState === 'Draft').length,
      ended: records.filter((r) => r.status === 'ENDED' || r.publishState === 'Archived').length,
    };
  }, [records]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (publishFilter !== 'all' && r.publishState !== publishFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [publishFilter, records, searchQuery, statusFilter]);

  const handleSeedDefaults = async () => {
    if (!isAdmin) return;
    setSeeding(true);
    try {
      const count = await seedDefaultCmsProjects(userProfile);
      pushToast({
        variant: 'success',
        title: count > 0 ? `Imported ${count} baseline projects` : 'All baseline projects already synced',
      });
      void loadRecords();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Seed failed',
        description: err instanceof Error ? err.message : 'Unable to seed projects.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const openEditor = (rec?: CmsProjectRecord) => {
    if (rec) {
      setDraft({
        slug: rec.slug,
        name: rec.name,
        version: rec.version,
        status: rec.status,
        category: rec.category,
        summary: rec.summary,
        overview: rec.overview,
        problems: rec.problems.length > 0 ? rec.problems : [''],
        features: rec.features.length > 0 ? rec.features : [''],
        stack: rec.stack.length > 0 ? rec.stack : ['TypeScript'],
        usageSteps: rec.usageSteps.length > 0 ? rec.usageSteps : [{ title: 'Step 1', note: '' }],
        externalUrl: rec.externalUrl,
        icon: rec.icon,
        accent: rec.accent,
        updatedAt: rec.updatedAt,
        platforms: rec.platforms,
      });
      setSortOrder(rec.sortOrder);
    } else {
      setDraft(createEmptyProject());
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
      title: 'Script mapped into Editor Draft',
      description: `Review fields for "${scriptResult.mapped.name}" before saving or publishing.`,
    });
  };

  const handleSave = async (publishState: CmsPublishState, forceEnded = false) => {
    if (!isAdmin) return;
    if (!draft.name.trim() || !draft.summary.trim()) {
      pushToast({ variant: 'error', title: 'Project name and summary are required.' });
      return;
    }
    setSaving(true);
    try {
      const nextProject: ProjectItem = {
        ...draft,
        slug: toFirestoreId(draft.slug || draft.name, 'project'),
        status: forceEnded ? 'ENDED' : draft.status,
      };
      await saveCmsProject({
        adminProfile: userProfile,
        project: nextProject,
        publishState,
        sortOrder,
        reason: `Projects CMS ${publishState} save`,
      });
      pushToast({
        variant: 'success',
        title: `Project "${nextProject.name}" saved (${publishState})`,
        description: publishState === 'Published' ? 'Synced live to Home & /projects.' : undefined,
      });
      setEditorOpen(false);
      void loadRecords();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to persist project.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-2xl px-lg py-2xl lg:px-2xl">
      {/* Header */}
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-end">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-accent-cyan">
            Content · Section 11.1 CMS
          </span>
          <h1 className="mt-1 font-display text-headline-lg text-dark-primary">
            Projects Management CMS
          </h1>
          <p className="mt-1 font-body text-body-md text-dark-text-secondary">
            Manage NYRVEN software projects via Manual Entry or Section 11.1 JSON Publishing Script, syncing directly to Selected Projects & detail pages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          {isAdmin && unseededCount > 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDefaults()}
              className="inline-flex items-center gap-1.5 rounded border border-dark-border bg-dark-surface px-md py-sm font-label text-label-md text-dark-text-secondary hover:border-accent-cyan/40 hover:text-accent-cyan disabled:opacity-50"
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
              <span>New Project</span>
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
              You can inspect project records, JSON scripts, and publish states. Only Tier 10 Administrators can edit, publish, or archive studio projects.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
        <div className="rounded-md border border-dark-border bg-dark-surface p-lg">
          <span className="font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
            Firestore Projects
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
          placeholder="Search project name, slug, category..."
          className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary placeholder:text-dark-text-muted"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkStatus)}
          className="rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
        >
          <option value="all">All Project Statuses</option>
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

      {/* Table */}
      <div className="overflow-x-auto rounded-md border border-dark-border bg-dark-surface">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-dark-border bg-dark-background-elevated font-mono text-[10px] uppercase tracking-wider text-dark-text-muted">
              <th className="px-lg py-md">Project & Slug</th>
              <th className="px-md py-md">Version</th>
              <th className="px-md py-md">Category</th>
              <th className="px-md py-md">Lifecycle</th>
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
                  {rec.version}
                </td>
                <td className="px-md py-md text-dark-text-secondary">{rec.category}</td>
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
                      to={`/projects/${rec.slug}`}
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
                <td colSpan={7} className="px-lg py-3xl text-center text-dark-text-muted">
                  {records.length === 0
                    ? 'No projects persisted in /cms_projects yet. Click "Sync Baseline" above to import the studio catalog.'
                    : 'No projects match the active filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* CMS EDITOR DRAWER / MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-lg">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-lg border border-dark-border bg-dark-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-dark-border px-xl py-md">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-accent-cyan">
                  NYRVEN Project Schema 11.1
                </span>
                <h2 className="font-title text-title-lg text-dark-primary">
                  {draft.name || 'New Studio Project'}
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
                        { id: 'identity', label: '1. Identity & Stack' },
                        { id: 'overview', label: '2. Overview & Problems' },
                        { id: 'features', label: '3. Features & Usage Steps' },
                        { id: 'publish', label: '4. Status & Links' },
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
                            Project Name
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
                            Slug (Document ID)
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.slug}
                            onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                            placeholder="auto-generated-from-name"
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                          />
                        </div>
                      </div>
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
                            Category
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.category}
                            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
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
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Tech Stack (comma separated)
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
                    </div>
                  )}

                  {manualTab === 'overview' && (
                    <div className="space-y-md">
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Detailed Overview
                        </label>
                        <textarea
                          rows={4}
                          disabled={!isAdmin}
                          value={draft.overview}
                          onChange={(e) => setDraft({ ...draft, overview: e.target.value })}
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Problems Solved (one per line)
                        </label>
                        <textarea
                          rows={4}
                          disabled={!isAdmin}
                          value={draft.problems.join('\n')}
                          onChange={(e) =>
                            setDraft({ ...draft, problems: e.target.value.split('\n') })
                          }
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                        />
                      </div>
                    </div>
                  )}

                  {manualTab === 'features' && (
                    <div className="space-y-md">
                      <div>
                        <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                          Core Features (one per line)
                        </label>
                        <textarea
                          rows={4}
                          disabled={!isAdmin}
                          value={draft.features.join('\n')}
                          onChange={(e) =>
                            setDraft({ ...draft, features: e.target.value.split('\n') })
                          }
                          className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                        />
                      </div>
                      <div className="space-y-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] uppercase text-dark-text-muted">
                            Usage Steps
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  usageSteps: [...draft.usageSteps, { title: 'Step', note: '' }],
                                })
                              }
                              className="font-mono text-[11px] text-accent-cyan hover:underline"
                            >
                              + Add Step
                            </button>
                          )}
                        </div>
                        {draft.usageSteps.map((step, idx) => (
                          <div
                            key={idx}
                            className="grid gap-sm rounded border border-dark-border bg-dark-background p-md sm:grid-cols-3"
                          >
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={step.title}
                              onChange={(e) => {
                                const next = [...draft.usageSteps];
                                next[idx] = { ...step, title: e.target.value };
                                setDraft({ ...draft, usageSteps: next });
                              }}
                              placeholder="Step title"
                              className="rounded border border-dark-border bg-dark-surface px-sm py-xs text-body-sm text-dark-primary"
                            />
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={step.command ?? ''}
                              onChange={(e) => {
                                const next = [...draft.usageSteps];
                                next[idx] = { ...step, command: e.target.value || undefined };
                                setDraft({ ...draft, usageSteps: next });
                              }}
                              placeholder="Optional CLI command"
                              className="rounded border border-dark-border bg-dark-surface px-sm py-xs font-mono text-body-sm text-dark-primary"
                            />
                            <input
                              type="text"
                              disabled={!isAdmin}
                              value={step.note}
                              onChange={(e) => {
                                const next = [...draft.usageSteps];
                                next[idx] = { ...step, note: e.target.value };
                                setDraft({ ...draft, usageSteps: next });
                              }}
                              placeholder="Step note"
                              className="rounded border border-dark-border bg-dark-surface px-sm py-xs text-body-sm text-dark-primary"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {manualTab === 'publish' && (
                    <div className="space-y-md">
                      <div className="grid gap-md sm:grid-cols-3">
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
                            Accent Token
                          </label>
                          <select
                            disabled={!isAdmin}
                            value={draft.accent}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                accent: e.target.value as ProjectItem['accent'],
                              })
                            }
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                          >
                            <option value="cyan">cyan</option>
                            <option value="purple">purple</option>
                            <option value="green">green</option>
                            <option value="blue">blue</option>
                            <option value="orange">orange</option>
                            <option value="magenta">magenta</option>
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
                      </div>
                      <div className="grid gap-md sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            External Domain URL (Optional)
                          </label>
                          <input
                            type="url"
                            disabled={!isAdmin}
                            value={draft.externalUrl ?? ''}
                            onChange={(e) =>
                              setDraft({ ...draft, externalUrl: e.target.value || null })
                            }
                            placeholder="https://example.nyrven.com"
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm font-mono text-body-sm text-dark-primary"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[11px] uppercase text-dark-text-muted">
                            Platforms (comma separated)
                          </label>
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={draft.platforms.join(', ')}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                platforms: e.target.value
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            className="w-full rounded border border-dark-border bg-dark-background px-md py-sm text-body-sm text-dark-primary"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-lg lg:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase text-dark-text-muted">
                        Publishing Script JSON (nyrven.project.publishing-script v1.0)
                      </span>
                      <button
                        type="button"
                        onClick={() => setScriptText(SAMPLE_PROJECT_SCRIPT)}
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
                            VALID SCHEMA — Ready to map into draft
                          </p>
                          <p className="text-dark-primary">
                            <strong>{scriptResult.mapped.name}</strong> ({scriptResult.mapped.version}) ·{' '}
                            {scriptResult.mapped.status}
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
                        Apply Parsed Script to Editor Draft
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
                      className="rounded border border-rose-500/30 bg-rose-500/10 px-md py-sm font-label text-label-md text-rose-400 hover:bg-rose-500/20 disabled:opacity-50"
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

export default AdminProjectsCmsPage;
