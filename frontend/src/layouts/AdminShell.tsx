import { useState } from 'react';
import type { ReactNode } from 'react';
import { Badge } from '@/components/ui';

export interface AdminNavGroup {
  label: string;
  items: Array<{ id: string; label: string; icon: string }>;
}

const DEFAULT_GROUPS: AdminNavGroup[] = [
  {
    label: 'Overview',
    items: [{ id: 'overview', label: 'Overview', icon: 'grid_view' }],
  },
  {
    label: 'Content',
    items: [
      { id: 'projects', label: 'Projects', icon: 'folder' },
      { id: 'mini-projects', label: 'Mini Projects', icon: 'widgets' },
      { id: 'changelog', label: 'Changelog', icon: 'history' },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'users', label: 'Users & Access', icon: 'group' },
      { id: 'audit', label: 'Audit Logs', icon: 'policy' },
      { id: 'settings', label: 'System Settings', icon: 'settings' },
    ],
  },
];

export interface AdminShellProps {
  title: string;
  roleLabel?: string;
  navGroups?: AdminNavGroup[];
  activeNavId?: string;
  onSelectNav?: (id: string) => void;
  children: ReactNode;
}

/**
 * Admin Control Center shell stub matching refs/admin/dashboard/control_center_overview.
 * Module pages, auth gate, and RBAC enforcement are deferred to the Admin phase.
 */
export function AdminShell({
  title,
  roleLabel = 'SHELL PREVIEW',
  navGroups = DEFAULT_GROUPS,
  activeNavId = 'overview',
  onSelectNav,
  children,
}: AdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex min-h-[460px] flex-col overflow-hidden rounded-lg border border-light-border bg-light-background dark:border-dark-border dark:bg-dark-background">
      <div className="flex h-14 items-center justify-between gap-md border-b border-light-border bg-light-surface px-lg dark:border-dark-border dark:bg-dark-surface">
        <div className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-8 w-8 items-center justify-center rounded-sm border border-light-border text-light-text-secondary hover:bg-light-surface-raised dark:border-dark-border dark:text-dark-text-secondary dark:hover:bg-dark-surface-raised"
          >
            <span className="material-symbols-outlined text-[18px]">
              {collapsed ? 'menu_open' : 'left_panel_close'}
            </span>
          </button>
          <img
            src="/assets/nyrven-logo.png"
            alt="NYRVEN"
            className="h-5 w-auto object-contain dark:invert dark:brightness-200"
          />
          <span className="hidden font-mono text-[11px] uppercase tracking-wider text-accent-cyan sm:inline">
            Admin Control Center
          </span>
          <span className="hidden text-light-text-muted dark:text-dark-text-muted sm:inline">/</span>
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            {title}
          </span>
        </div>
        <Badge variant="purple">{roleLabel}</Badge>
      </div>

      <div className="flex flex-1">
        <aside
          className={`shrink-0 border-r border-light-border bg-light-background-elevated p-sm transition-[width] duration-200 dark:border-dark-border dark:bg-dark-background-elevated ${
            collapsed ? 'w-14' : 'w-56'
          }`}
        >
          <nav className="flex flex-col gap-md">
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-xs">
                {!collapsed ? (
                  <p className="px-sm font-mono text-[10px] uppercase tracking-wider text-light-text-muted dark:text-dark-text-muted">
                    {group.label}
                  </p>
                ) : null}
                {group.items.map((item) => {
                  const active = item.id === activeNavId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={collapsed ? item.label : undefined}
                      onClick={() => onSelectNav?.(item.id)}
                      className={`flex w-full items-center gap-sm rounded-sm px-sm py-sm text-left text-body-sm transition-colors duration-state-change ${
                        active
                          ? 'bg-light-surface text-light-on-background border border-light-border dark:bg-dark-surface dark:text-dark-primary dark:border-dark-border'
                          : 'border border-transparent text-light-text-secondary hover:bg-light-surface/60 dark:text-dark-text-secondary dark:hover:bg-dark-surface/60'
                      }`}
                    >
                      <span className="material-symbols-outlined shrink-0 text-[18px]">
                        {item.icon}
                      </span>
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 p-xl">{children}</div>
      </div>
    </div>
  );
}
