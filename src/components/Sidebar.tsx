import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  GitBranch,
  History,
  LayoutDashboard,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserCog,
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
  const itemRefs = useRef<Partial<Record<NavSection, HTMLButtonElement | null>>>({});
  const rolePopoverRef = useRef<HTMLDivElement | null>(null);
  const [animatingId, setAnimatingId] = useState<NavSection | null>(null);
  const [rolePopoverOpen, setRolePopoverOpen] = useState(false);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'new_request', label: 'New Request', icon: Plus },
    { id: 'workflows', label: 'Workflows', icon: GitBranch, count: activeCount },
    { id: 'audit_logs', label: 'Audit Logs', icon: History },
    { id: 'policies', label: 'Policies & Team', icon: ShieldCheck },
    { id: 'insights', label: 'Insights', icon: BarChart3, count: bottleneckCount > 0 ? bottleneckCount : undefined },
  ];

  useEffect(() => {
    const activeEl = itemRefs.current[activeSection];
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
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
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [rolePopoverOpen]);

  const handleNav = (id: NavSection) => {
    setAnimatingId(id);
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 backdrop-blur-[1px] md:hidden print:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed top-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white transition-transform duration-200 md:w-[72px] md:translate-x-0 print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary Navigation"
      >
        {/* Top Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5 md:justify-center md:px-2">
          <button
            type="button"
            onClick={() => handleNav('overview')}
            title="FlowLedger"
            aria-label="FlowLedger Overview"
            className="flex items-center gap-2 rounded-lg text-left font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold tracking-tight text-white shadow-xs">
              FL
            </span>
            <span className="text-lg md:hidden">FlowLedger</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Navigation Items */}
        <nav className="sidebar-scroll flex-1 min-h-0 overflow-y-auto scroll-smooth space-y-1.5 px-3 py-4 md:px-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const isAnimating = animatingId === item.id;
            return (
              <div key={item.id} className="relative group">
                <button
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  title={item.label}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 md:h-11 md:w-11 md:mx-auto md:justify-center md:px-0 ${
                    active
                      ? 'bg-blue-50 text-blue-700 shadow-2xs'
                      : 'text-slate-600 hover:bg-blue-50/70 hover:text-blue-700'
                  } ${isAnimating ? 'nav-icon-active' : ''}`}
                >
                  <span className="flex items-center gap-2.5 md:gap-0">
                    <span
                      className={`inline-flex shrink-0 items-center justify-center transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110 ${
                        active ? 'text-blue-700' : 'text-slate-500 group-hover:text-blue-700'
                      }`}
                    >
                      <Icon className={`h-5 w-5 shrink-0 md:h-[18px] md:w-[18px] nav-icon-${item.id}`} />
                    </span>
                    <span className="md:hidden">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <>
                      <span
                        className={`font-mono text-xs tabular-nums transition-colors duration-200 md:hidden ${
                          active
                            ? 'text-blue-700 font-semibold'
                            : 'text-slate-400 group-hover:text-blue-700'
                        }`}
                      >
                        {item.count}
                      </span>
                      <span
                        className={`hidden md:inline-flex absolute -top-0.5 -right-0.5 min-w-[16px] h-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold tabular-nums ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-700 group-hover:bg-blue-600 group-hover:text-white'
                        }`}
                      >
                        {item.count}
                      </span>
                    </>
                  )}
                </button>

                {/* Desktop/Tablet Hover Tooltip */}
                <span
                  role="tooltip"
                  className="pointer-events-none fixed z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 md:inline-block"
                  style={{ left: '78px', marginTop: '-22px' }}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </nav>

        {/* Bottom Controls: Compact on md+, Full on Mobile Drawer */}
        <div className="shrink-0 border-t border-slate-200 p-3 space-y-3 md:p-2.5 md:space-y-2">
          {/* Mobile Drawer Full Role Selector */}
          <div className="px-1 md:hidden">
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

          {/* Desktop/Tablet Icon-Only Role Selector Popover */}
          <div ref={rolePopoverRef} className="relative hidden md:flex md:justify-center">
            <button
              type="button"
              onClick={() => setRolePopoverOpen((prev) => !prev)}
              aria-label={`Active Role: ${activeRole.label}`}
              title={`Active Role: ${activeRole.label}`}
              aria-expanded={rolePopoverOpen}
              className={`group flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                rolePopoverOpen
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-200 hover:bg-blue-50/70 hover:text-blue-700'
              }`}
            >
              <UserCog className="h-[18px] w-[18px] transition-transform duration-200 group-hover:scale-110" />
            </button>

            {rolePopoverOpen && (
              <div className="absolute bottom-0 left-[60px] z-50 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                <label
                  htmlFor="active-role-select-desktop"
                  className="mb-1.5 block text-[11px] font-semibold text-slate-600"
                >
                  Active Role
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
                <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                  {activeRole.mode === 'admin_auditor'
                    ? 'Full visibility across all requests & rules.'
                    : activeRole.mode === 'requestor'
                      ? 'Scoped to requests submitted by you.'
                      : 'Scoped to requests routed to your queue.'}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            title="Reset Demo Data"
            aria-label="Reset Demo Data"
            className="group flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-all duration-200 hover:border-blue-200 hover:bg-blue-50/70 hover:text-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 md:mx-auto md:h-10 md:w-10 md:px-0"
          >
            <RotateCcw className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:-rotate-45 ${isResetting ? 'animate-spin' : ''}`} />
            <span className="md:hidden">{isResetting ? 'Resetting...' : 'Reset Demo Data'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
