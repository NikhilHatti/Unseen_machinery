import {
  BarChart3,
  FilePlus2,
  GitBranch,
  History,
  LayoutDashboard,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';

import type { ActiveRoleContext } from '../shared/types';

export type NavSection =
  | 'overview'
  | 'new_request'
  | 'workflows'
  | 'audit_logs'
  | 'policies'
  | 'insights';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  activeCount: number;
  bottleneckCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetDemo: () => void;
  isResetting: boolean;
  roleOptions: ActiveRoleContext[];
  activeRole: ActiveRoleContext;
  onChangeRole: (roleId: string) => void;
}

export function Sidebar({
  activeSection,
  onSelect,
  activeCount,
  bottleneckCount,
  mobileOpen,
  onCloseMobile,
  onResetDemo,
  isResetting,
  roleOptions,
  activeRole,
  onChangeRole,
}: SidebarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'new_request', label: 'New Request', icon: FilePlus2 },
    { id: 'workflows', label: 'Workflows', icon: GitBranch, count: activeCount },
    { id: 'audit_logs', label: 'Audit Logs', icon: History },
    { id: 'policies', label: 'Policies & Team', icon: ShieldCheck },
    { id: 'insights', label: 'Insights', icon: BarChart3, count: bottleneckCount > 0 ? bottleneckCount : undefined },
  ];

  const handleNav = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden print:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary Navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="text-left text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
          >
            FlowLedger
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-blue-700 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-3">
          <div className="px-1">
            <label
              htmlFor="active-role-select"
              className="mb-1 block text-[11px] font-semibold text-slate-600"
            >
              Active Role
            </label>
            <select
              id="active-role-select"
              value={activeRole.id}
              onChange={(e) => onChangeRole(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
            >
              {roleOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              {activeRole.mode === 'admin_auditor'
                ? 'Full visibility across all requests & rules.'
                : activeRole.mode === 'requestor'
                  ? 'Scoped to requests submitted by you.'
                  : 'Scoped to requests routed to your queue.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
