import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Clock,
  GitBranch,
  History,
  Hourglass,
  LayoutDashboard,
  LogOut,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';

import type { ActiveRoleContext } from '../shared/types';

export type NavSection =
  | 'overview'
  | 'new_request'
  | 'workflows'
  | 'audit_logs'
  | 'policies'
  | 'insights'
  | 'budgets'
  | 'notifications'
  | 'decision_history'
  | 'waiting_room';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  activeCount: number;
  bottleneckCount: number;
  notificationCount?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetDemo: () => void;
  isResetting: boolean;
  roleOptions: ActiveRoleContext[];
  activeRole: ActiveRoleContext;
  onChangeRole: (roleId: string) => void;
  isDemoMode?: boolean;
  onSignOut?: () => void;
}

export function Sidebar({
  activeSection,
  onSelect,
  activeCount,
  bottleneckCount,
  notificationCount = 0,
  mobileOpen,
  onCloseMobile,
  onResetDemo,
  isResetting,
  roleOptions,
  activeRole,
  onChangeRole,
  isDemoMode = false,
  onSignOut,
}: SidebarProps) {
  const itemRefs = useRef<Partial<Record<NavSection, HTMLButtonElement | null>>>({});
  const rolePopoverRef = useRef<HTMLDivElement | null>(null);
  const [animatingId, setAnimatingId] = useState<NavSection | null>(null);
  const [rolePopoverOpen, setRolePopoverOpen] = useState(false);

  const navItems: Array<{
    id: NavSection;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> =
    activeRole.mode === 'requestor'
      ? [
          { id: 'overview', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
          { id: 'new_request', label: 'New Request', shortLabel: 'New', icon: Plus },
          { id: 'workflows', label: 'My Requests', shortLabel: 'Requests', icon: GitBranch, count: activeCount },
          {
            id: 'notifications',
            label: 'Notifications',
            shortLabel: 'Alerts',
            icon: Bell,
            count: notificationCount > 0 ? notificationCount : undefined,
          },
        ]
      : activeRole.mode === 'approver'
        ? [
            { id: 'overview', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
            { id: 'workflows', label: 'Approval Queue', shortLabel: 'Queue', icon: GitBranch, count: activeCount },
            { id: 'waiting_room', label: 'Waiting Room', shortLabel: 'Waiting', icon: Hourglass, count: activeCount > 0 ? activeCount : undefined },
            { id: 'decision_history', label: 'Decision History', shortLabel: 'History', icon: Clock },
            {
              id: 'notifications',
              label: 'Notifications',
              shortLabel: 'Alerts',
              icon: Bell,
              count: notificationCount > 0 ? notificationCount : undefined,
            },
          ]
        : [
            { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
            { id: 'workflows', label: 'All Workflows', shortLabel: 'Workflows', icon: GitBranch, count: activeCount },
            { id: 'waiting_room', label: 'Waiting Room', shortLabel: 'Waiting', icon: Hourglass },
            { id: 'policies', label: 'Policies & Team', shortLabel: 'Policies', icon: ShieldCheck },
            { id: 'audit_logs', label: 'Audit Logs', shortLabel: 'Logs', icon: History },
            {
              id: 'insights',
              label: 'Insights',
              shortLabel: 'Insights',
              icon: BarChart3,
              count: bottleneckCount > 0 ? bottleneckCount : undefined,
            },
            { id: 'budgets', label: 'Budgets', shortLabel: 'Budgets', icon: Wallet },
          ];

  useEffect(() => {
    setAnimatingId(activeSection);
    const timer = window.setTimeout(() => {
      setAnimatingId((prev) => (prev === activeSection ? null : prev));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [activeSection]);

  useEffect(() => {
    if (!rolePopoverOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (rolePopoverRef.current && !rolePopoverRef.current.contains(event.target as Node)) {
        setRolePopoverOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setRolePopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [rolePopoverOpen]);

  const handleNav = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const showRoleSwitcher = isDemoMode;
  const showResetDemo = isDemoMode || activeRole.mode === 'admin_auditor';

  return (
    <>
      {/* Mobile Slide-Over Backdrop & Drawer (< md) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] md:hidden print:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed top-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white transition-transform duration-200 md:hidden print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Mobile Navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            className="flex items-center gap-2 rounded-lg text-left font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold tracking-tight text-white shadow-xs">
              KS
            </span>
            <span className="text-lg">KaryaSetu</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="sidebar-scroll flex-1 min-h-0 overflow-y-auto space-y-1.5 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-blue-50/70 hover:text-blue-700'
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

        <div className="shrink-0 border-t border-slate-200 p-3 space-y-3">
          {showRoleSwitcher ? (
            <div className="px-1">
              <label
                htmlFor="active-role-select"
                className="mb-1 block text-[11px] font-semibold text-slate-600"
              >
                Judging Demo Role Switcher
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
            </div>
          ) : (
            <div className="px-1">
              <p className="text-xs font-semibold text-slate-900">{activeRole.actorName}</p>
              <p className="text-[11px] text-slate-500">
                {activeRole.roleTitle}
                {activeRole.department ? ` · ${activeRole.department}` : ''}
              </p>
            </div>
          )}

          {showResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              disabled={isResetting}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className={`h-4 w-4 shrink-0 ${isResetting ? 'animate-spin' : ''}`} />
              <span>{isResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
            </button>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50/70 hover:text-red-700"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>

      {/* Desktop / Tablet Floating Bottom Pill Dock */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-4 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1.5 rounded-full border border-slate-300/70 bg-white/35 px-2.5 py-2 backdrop-blur-lg shadow-[0_1px_0_rgba(255,255,255,0.75)_inset,0_16px_40px_-12px_rgba(16,24,40,0.20)] md:flex print:hidden"
      >
        <button
          type="button"
          onClick={() => handleNav('overview')}
          title="KaryaSetu — Overview"
          aria-label="KaryaSetu Overview"
          className="mr-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold tracking-tight text-white shadow-[0_6px_16px_-4px_rgba(45,58,140,0.45)] transition-transform duration-200 hover:scale-105 hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        >
          KS
        </button>

        <div className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const isAnimating = animatingId === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[item.id] = el;
                }}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={item.label}
                className={`group relative flex min-w-[66px] flex-col items-center justify-center gap-0.5 rounded-[22px] px-3 py-2 transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  active
                    ? 'bg-blue-700/90 text-white shadow-[0_8px_20px_-6px_rgba(45,58,140,0.5)]'
                    : 'text-slate-900 hover:bg-slate-900/10 hover:text-slate-950'
                } ${isAnimating ? 'nav-icon-active' : ''}`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 nav-icon-${item.id}`}
                    strokeWidth={active ? 2.1 : 1.85}
                  />
                  {item.count !== undefined && (
                    <span
                      className={`absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-bold tabular-nums ${
                        active
                          ? 'bg-white text-blue-700'
                          : 'bg-blue-700 text-white'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-medium leading-tight">
                  {item.shortLabel}
                </span>
                <span
                  aria-hidden="true"
                  className={`h-1 w-1 rounded-full transition-opacity duration-200 ${
                    active ? 'bg-white opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {(showRoleSwitcher || showResetDemo || onSignOut) && (
          <div className="mx-1.5 h-7 w-px shrink-0 bg-slate-900/10" aria-hidden="true" />
        )}

        <div className="flex items-center gap-1 pr-0.5">
          {showRoleSwitcher && (
            <div ref={rolePopoverRef} className="relative flex items-center">
              <button
                type="button"
                onClick={() => setRolePopoverOpen((prev) => !prev)}
                aria-label={`Demo Role Switcher: ${activeRole.label}`}
                title={`Demo Role Switcher: ${activeRole.label}`}
                aria-expanded={rolePopoverOpen}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  rolePopoverOpen
                    ? 'border-blue-300/80 bg-blue-50/75 text-blue-700'
                    : 'border-slate-300/50 bg-transparent text-slate-700 hover:border-blue-300 hover:bg-white/30 hover:text-blue-700'
                }`}
              >
                <UserCog className="h-[17px] w-[17px]" />
              </button>

              {rolePopoverOpen && (
                <div className="absolute bottom-14 right-0 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
                  <label
                    htmlFor="active-role-select-desktop"
                    className="mb-1.5 block text-[11px] font-semibold text-slate-600"
                  >
                    Judging Demo Role Switcher
                  </label>
                  <select
                    id="active-role-select-desktop"
                    value={activeRole.id}
                    onChange={(e) => {
                      onChangeRole(e.target.value);
                      setRolePopoverOpen(false);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-blue-700 focus:bg-white focus:outline-none"
                  >
                    {roleOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {showResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              disabled={isResetting}
              title="Reset Demo Data"
              aria-label="Reset Demo Data"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300/50 bg-transparent text-slate-700 transition-all duration-200 hover:border-blue-300 hover:bg-white/30 hover:text-blue-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <RotateCcw className={`h-4 w-4 shrink-0 ${isResetting ? 'animate-spin' : ''}`} />
            </button>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300/50 bg-transparent text-slate-700 transition-all duration-200 hover:border-red-300 hover:bg-red-50/50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <LogOut className="h-4 w-4 shrink-0" />
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
