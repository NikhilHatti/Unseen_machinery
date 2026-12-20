import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Plus, Shield } from 'lucide-react';
import type {
  ActiveRoleContext,
  AppStatePayload,
  PolicyThresholds,
  VendorRecord,
  WorkflowActionType,
  WorkflowRequest,
} from './shared/types';
import { filterRequestsForRole } from './shared/workflowEngine';
import { Sidebar, type NavSection } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { NewRequestView } from './components/NewRequestView';
import { WorkflowsView } from './components/WorkflowsView';
import { WorkflowDetailView } from './components/WorkflowDetailView';
import { AuditLogsView } from './components/AuditLogsView';
import { PoliciesTeamView } from './components/PoliciesTeamView';
import { InsightsView } from './components/InsightsView';
import { ComplianceReportModal } from './components/ComplianceReportModal';
import { EmployeeDashboardView } from './components/EmployeeDashboardView';
import { ApproverDashboardView } from './components/ApproverDashboardView';
import { NotificationsView } from './components/NotificationsView';
import { DecisionHistoryView } from './components/DecisionHistoryView';
import { BudgetsView } from './components/BudgetsView';
import { WaitingRoomView } from './components/WaitingRoomView';
import CausticsBackground from './components/kokonutui/caustics-background';
import { LoginView, type AuthenticatedUser } from './components/LoginView';
import { LanguageProvider } from './i18n';

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  new_request: 'New Request',
  workflows: 'Workflows',
  audit_logs: 'Audit Logs',
  policies: 'Policies & Team',
  insights: 'Insights',
  budgets: 'Budgets',
  notifications: 'Notifications',
  decision_history: 'Decision History',
  waiting_room: 'Waiting Room',
};

const DEFAULT_ROLE: ActiveRoleContext = {
  mode: 'admin_auditor',
  id: 'role-admin',
  label: 'Admin / Director (Arjun Mehta)',
  actorName: 'Arjun Mehta',
  actorEmail: 'arjun.mehta@meridian.in',
  roleTitle: 'Director · Meridian Components',
  department: 'Management',
};

const REQUESTOR_ROLE: ActiveRoleContext = {
  mode: 'requestor',
  id: 'role-nayeem',
  label: 'Employee: Rohan Desai',
  actorName: 'Rohan Desai',
  actorEmail: 'rohan.desai@meridian.in',
  roleTitle: 'Engineering Tester',
  department: 'Engineering',
};

const AUTH_TOKEN_KEY = 'um_auth_token';
const ROLE_STORAGE_KEY = 'um_active_role_id';

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  let token = '';
  try {
    token = window.sessionStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    token = '';
  }
  return {
    ...(extra ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function AppContent() {
  const [state, setState] = useState<AppStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [activeRoleId, setActiveRoleId] = useState<string>(DEFAULT_ROLE.id);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportScopedRequest, setReportScopedRequest] = useState<WorkflowRequest | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'info' } | null>(null);

  const showToast = useCallback((message: string, kind: 'success' | 'info' = 'success') => {
    setToast({ message, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/state', {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || 'Failed to load workspace state.');
      }

      const data = (await res.json()) as AppStatePayload;
      setState(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach workflow server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const verifySession = async () => {
      let token = '';
      try {
        token = window.sessionStorage.getItem(AUTH_TOKEN_KEY) || '';
      } catch {
        setAuthChecking(false);
        return;
      }

      if (!token) {
        setIsAuthenticated(false);
        setAuthChecking(false);
        return;
      }

      try {
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
          window.sessionStorage.removeItem(ROLE_STORAGE_KEY);
          setIsAuthenticated(false);
          setAuthUser(null);
          return;
        }
        const data = (await res.json()) as { user: AuthenticatedUser };
        setAuthUser(data.user);
        setActiveRoleId(data.user.roleId);
        setIsAuthenticated(true);
      } catch {
        setIsAuthenticated(false);
      } finally {
        setAuthChecking(false);
      }
    };

    verifySession();
  }, []);

  useEffect(() => {
    if (!authChecking) {
      fetchState();
    }
  }, [authChecking, isAuthenticated, fetchState]);

  const roleOptions = useMemo<ActiveRoleContext[]>(() => {
    const effectiveRequestor: ActiveRoleContext =
      authUser && authUser.roleKey === 'employee'
        ? {
            mode: 'requestor',
            id: authUser.roleId,
            label: `Employee: ${authUser.name}`,
            actorName: authUser.name,
            actorEmail: authUser.email,
            roleTitle: authUser.roleTitle,
            department: authUser.department,
          }
        : REQUESTOR_ROLE;
    const approverRoles: ActiveRoleContext[] = (state?.approvers ?? []).map((apr) => ({
      mode: 'approver',
      id: apr.id,
      label: `${apr.name} (${apr.roleTitle.split('(')[0].trim()})`,
      actorName: apr.name,
      actorEmail: apr.email,
      roleTitle: apr.roleTitle,
      department: apr.department,
    }));
    return [DEFAULT_ROLE, effectiveRequestor, ...approverRoles];
  }, [state?.approvers, authUser]);

  const activeRole =
    roleOptions.find((r) => r.id === activeRoleId) ?? DEFAULT_ROLE;
  const isDemoMode = Boolean(authUser?.demoMode);

  const visibleRequests = useMemo(
    () => (state ? filterRequestsForRole(state.requests, activeRole) : []),
    [state, activeRole]
  );

  const visibleRequestIds = useMemo(
    () => new Set(visibleRequests.map((r) => r.id)),
    [visibleRequests]
  );

  const visibleAuditLogs = useMemo(() => {
    if (!state) return [];
    if (activeRole.mode === 'admin_auditor') return state.auditLogs;
    return state.auditLogs.filter((l) => visibleRequestIds.has(l.requestId));
  }, [state, activeRole.mode, visibleRequestIds]);

  const visibleNotifications = useMemo(() => {
    if (!state) return [];
    if (activeRole.mode === 'admin_auditor') return state.notifications;
    return state.notifications.filter(
      (n) =>
        visibleRequestIds.has(n.requestId) ||
        n.recipientEmail.toLowerCase() === activeRole.actorEmail.toLowerCase()
    );
  }, [state, activeRole.mode, activeRole.actorEmail, visibleRequestIds]);

  const scopedState = useMemo<AppStatePayload | null>(() => {
    if (!state) return null;
    if (activeRole.mode === 'admin_auditor') return state;
    return {
      ...state,
      requests: visibleRequests,
      auditLogs: visibleAuditLogs,
      notifications: visibleNotifications,
    };
  }, [state, activeRole.mode, visibleRequests, visibleAuditLogs, visibleNotifications]);

  const handleChangeRole = (nextRoleId: string) => {
    setActiveRoleId(nextRoleId);
    try {
      window.sessionStorage.setItem(ROLE_STORAGE_KEY, nextRoleId);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    const nextRole = roleOptions.find((r) => r.id === nextRoleId) ?? DEFAULT_ROLE;
    if (selectedRequestId && state) {
      const nextVisible = filterRequestsForRole(state.requests, nextRole);
      if (!nextVisible.some((r) => r.id === selectedRequestId)) {
        setSelectedRequestId(null);
      }
    }
    showToast(`Viewing workspace as ${nextRole.label}.`, 'info');
  };

  const handleAuthenticated = (token: string, user: AuthenticatedUser) => {
    setAuthUser(user);
    setActiveRoleId(user.roleId);
    setSelectedRequestId(null);
    setActiveSection('overview');
    setIsAuthenticated(true);
    try {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
      window.sessionStorage.setItem(ROLE_STORAGE_KEY, user.roleId);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    showToast(`Signed in to Unseen Machinery as ${user.name}.`, 'success');
  };

  const handleSignOut = async () => {
    let token = '';
    try {
      token = window.sessionStorage.getItem(AUTH_TOKEN_KEY) || '';
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      window.sessionStorage.removeItem(ROLE_STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setAuthUser(null);
    setIsAuthenticated(false);
    setSelectedRequestId(null);
    setMobileMenuOpen(false);
  };

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setSelectedRequestId(null);
  };

  const handleOpenRequest = (request: WorkflowRequest) => {
    setActiveSection('workflows');
    setSelectedRequestId(request.id);
  };

  const handleOpenRequestById = (requestId: string) => {
    if (!visibleRequests.some((r) => r.id === requestId)) return;
    setActiveSection('workflows');
    setSelectedRequestId(requestId);
  };

  const handleRequestSubmitted = async (created: WorkflowRequest) => {
    await fetchState();
    setActiveSection('workflows');
    setSelectedRequestId(created.id);
    showToast(`${created.code} submitted. Auto-acknowledgement dispatched.`);
  };

  const handleWorkflowAction = async (
    requestId: string,
    action: WorkflowActionType,
    actorName: string,
    note: string
  ) => {
    const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/action`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ action, actorName, note }),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'Workflow action failed.');
    }
    setState(payload.state as AppStatePayload);
    const messages: Record<WorkflowActionType, string> = {
      approve: 'Human approval recorded. Next step executed and notice sent.',
      reject: 'Request rejected and decision logged in audit history.',
      request_info: 'Clarification request sent; loop counter updated.',
      escalate_backup: 'Step escalated to Backup Approver (POL-DEL-06).',
      resubmit: 'Reply logged; workflow returned to review queue.',
      simulate_sla_timeout: 'SLA timeout simulated. Auto-escalation notice dispatched.',
    };
    showToast(messages[action]);
  };

  const handleToggleAvailability = async (approverId: string, available: boolean) => {
    const res = await fetch(`/api/approvers/${encodeURIComponent(approverId)}/availability`, {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        available,
        reason: available ? '' : 'Simulated out-of-office delegation',
      }),
    });
    const payload = await res.json();
    if (!res.ok) {
      showToast(payload.error || 'Could not update availability.', 'info');
      return;
    }
    setState(payload.state as AppStatePayload);
    if (!available && payload.reassignedCount > 0) {
      showToast(
        `Approver marked unavailable. ${payload.reassignedCount} active step(s) escalated to Backup Approver.`
      );
    } else {
      showToast(available ? 'Approver marked available.' : 'Approver marked unavailable.');
    }
  };

  const handleUpdateApproverPhone = async (approverId: string, phone: string) => {
    const res = await fetch(`/api/approvers/${encodeURIComponent(approverId)}/phone`, {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ phone }),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'Could not update phone number.');
    }
    setState(payload.state as AppStatePayload);
    showToast(
      phone.trim()
        ? `SMS/WhatsApp alert phone updated to ${phone.trim()}.`
        : 'Alert phone cleared; offline simulation will be used.'
    );
  };

  const handleDelegateWorkload = async (
    approverId: string,
    backupApproverId: string,
    requestIds: string[]
  ) => {
    const res = await fetch(
      `/api/approvers/${encodeURIComponent(approverId)}/delegate-workload`,
      {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          backupApproverId,
          requestIds,
          actorName: activeRole.actorName,
        }),
      }
    );
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'Could not delegate workload.');
    }
    setState(payload.state as AppStatePayload);
    showToast(
      `Redistributed ${payload.delegatedCount} pending request(s) to backup approver and logged in audit trail.`
    );
  };

  const handleUpdatePolicy = async (
    policyId: string,
    updates: { thresholdAmountInr?: number; slaHoursDefault?: number }
  ) => {
    const res = await fetch(`/api/policies/${encodeURIComponent(policyId)}`, {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ...updates, actorName: activeRole.actorName }),
    });
    const payload = await res.json();
    if (!res.ok) {
      throw new Error(payload.error || 'Could not update policy.');
    }
    setState(payload.state as AppStatePayload);
    showToast(`${policyId} updated and logged in audit trail.`);
  };

  const handleApplyBottleneckFix = async (fixId: string) => {
    const res = await fetch('/api/insights/apply-fix', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ fixId, actorName: activeRole.actorName }),
    });
    const payload = await res.json();
    if (!res.ok) {
      showToast(payload.error || 'Unable to apply optimization.', 'info');
      return;
    }
    setState(payload.state as AppStatePayload);
    showToast(payload.summary || 'Policy optimization applied.');
  };

  const handleCommitThresholds = async (thresholds: PolicyThresholds) => {
    const res = await fetch('/api/policies/commit-simulation', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ thresholds, actorName: activeRole.actorName }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || 'Could not commit thresholds.');
    setState(payload.state as AppStatePayload);
    showToast('Policy thresholds committed and logged in audit trail.');
  };

  const handleAddVendor = async (
    vendor: Pick<VendorRecord, 'name' | 'category' | 'riskTier' | 'contractRef'>
  ) => {
    const res = await fetch('/api/vendors', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(vendor),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || 'Could not add vendor.');
    setState(payload.state as AppStatePayload);
    showToast(`${vendor.name} added to the approved vendor registry.`);
  };

  const handleUpdateVendor = async (
    vendorId: string,
    updates: { riskTier?: VendorRecord['riskTier']; approved?: boolean }
  ) => {
    const res = await fetch(`/api/vendors/${encodeURIComponent(vendorId)}`, {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || 'Could not update vendor.');
    setState(payload.state as AppStatePayload);
    showToast('Vendor registry updated; POL-VND-04 routing refreshed.');
  };

  const handleTogglePrivacy = async (enabled: boolean) => {
    const res = await fetch('/api/privacy/redaction', {
      method: 'PATCH',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error || 'Could not update privacy rule.');
    setState(payload.state as AppStatePayload);
    showToast(enabled ? 'Auto-redaction enabled.' : 'Auto-redaction disabled.');
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      const res = await fetch('/api/reset', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Reset failed.');
      const fresh = (await res.json()) as AppStatePayload;
      setState(fresh);
      setSelectedRequestId(null);
      setActiveSection('overview');
      showToast('Demo workspace restored to initial sample workflows.');
    } finally {
      setIsResetting(false);
    }
  };

  const openReport = (scoped?: WorkflowRequest | null) => {
    setReportScopedRequest(scoped ?? null);
    setReportOpen(true);
  };

  const selectedRequest =
    selectedRequestId
      ? visibleRequests.find((r) => r.id === selectedRequestId) ?? null
      : null;

  const visibleActiveCount = visibleRequests.filter((r) => r.status === 'in_review').length;

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50/85 text-slate-900 backdrop-blur-[1px]">
        <span className="text-sm font-medium text-slate-600">Loading workspace...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginView
        approvers={state?.approvers ?? []}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50/85 text-slate-900 backdrop-blur-[1px] print:h-auto print:overflow-visible">
      <Sidebar
        activeSection={activeSection}
        onSelect={handleNavigate}
        activeCount={activeRole.mode === 'admin_auditor' ? (state?.metrics.activeCount ?? 0) : visibleActiveCount}
        bottleneckCount={state?.metrics.bottlenecks.length ?? 0}
        notificationCount={visibleNotifications.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onResetDemo={handleResetDemo}
        isResetting={isResetting}
        roleOptions={roleOptions}
        activeRole={activeRole}
        onChangeRole={handleChangeRole}
        isDemoMode={isDemoMode}
        onSignOut={handleSignOut}
      />

      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden print:h-auto print:overflow-visible">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-6 xl:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden text-slate-600 sm:inline whitespace-nowrap shrink-0">
                KaryaSetu
              </span>
              <span className="hidden text-slate-400 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-semibold text-slate-900">
                {selectedRequest
                  ? `${selectedRequest.code}`
                  : activeSection === 'workflows'
                    ? activeRole.mode === 'requestor'
                      ? 'My Requests'
                      : activeRole.mode === 'approver'
                        ? 'Approval Queue'
                        : 'All Workflows'
                    : SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 sm:inline-flex">
              {activeRole.actorName} ·{' '}
              {activeRole.mode === 'requestor'
                ? 'Employee'
                : activeRole.mode === 'approver'
                  ? 'Approver'
                  : 'Admin'}
              {activeRole.department ? ` · ${activeRole.department}` : ''}
            </span>
            {activeRole.mode !== 'approver' && (
              <button
                type="button"
                onClick={() => handleNavigate('new_request')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Request</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport (Independently Scrollable) */}
        <main
          className={`w-full max-w-none flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-6 md:pb-28 lg:px-6 lg:pb-28 xl:px-8 print:overflow-visible print:pb-5 ${
            reportOpen ? 'print:hidden' : ''
          }`}
        >
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className={`mb-5 rounded-lg border px-4 py-2.5 text-xs font-medium print:hidden ${
                toast.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              {toast.message}
            </div>
          )}

          {isDemoMode &&
            activeRole.mode !== 'admin_auditor' &&
            (activeSection === 'overview' ||
              activeSection === 'workflows' ||
              activeSection === 'audit_logs') && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-2.5 text-xs text-blue-950 print:hidden">
                <span className="inline-flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                  <span>
                    Filtered visibility active: showing{' '}
                    <strong className="font-mono tabular-nums">{visibleRequests.length}</strong> of{' '}
                    <strong className="font-mono tabular-nums">{state?.requests.length ?? 0}</strong>{' '}
                    requests authorized for <strong>{activeRole.label}</strong>.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => handleChangeRole(DEFAULT_ROLE.id)}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  View All (Admin)
                </button>
              </div>
            )}

          {loading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
                  />
                ))}
              </div>
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : loadError || !state || !scopedState ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-sm text-red-900"
            >
              <p className="font-semibold">Unable to load workflow data</p>
              <p className="mt-1 text-xs">{loadError}</p>
              <button
                type="button"
                onClick={fetchState}
                className="mt-3 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
              >
                Retry
              </button>
            </div>
          ) : selectedRequest ? (
            <WorkflowDetailView
              request={selectedRequest}
              auditLogs={state.auditLogs}
              notifications={state.notifications}
              approvers={state.approvers}
              activeRole={activeRole}
              onBack={() => setSelectedRequestId(null)}
              onAction={handleWorkflowAction}
              onPrintReport={() => openReport(selectedRequest)}
            />
          ) : activeSection === 'overview' ? (
            activeRole.mode === 'requestor' ? (
              <EmployeeDashboardView
                requests={visibleRequests}
                activeRole={activeRole}
                onOpenRequest={handleOpenRequest}
                onNavigate={handleNavigate}
              />
            ) : activeRole.mode === 'approver' ? (
              <ApproverDashboardView
                requests={visibleRequests}
                activeRole={activeRole}
                onOpenRequest={handleOpenRequest}
                onNavigate={handleNavigate}
              />
            ) : (
              <OverviewView
                data={scopedState}
                onOpenRequest={handleOpenRequest}
                onNavigate={handleNavigate}
              />
            )
          ) : activeSection === 'new_request' && activeRole.mode !== 'approver' ? (
            <NewRequestView
              policies={state.policies}
              budgets={state.budgets}
              vendors={state.vendors}
              approvers={state.approvers}
              requests={state.requests}
              activeRole={activeRole}
              onSubmitted={handleRequestSubmitted}
            />
          ) : activeSection === 'waiting_room' ? (
            <WaitingRoomView
              requests={visibleRequests}
              approvers={state.approvers}
              activeRole={activeRole}
              onAction={handleWorkflowAction}
              onOpenRequest={handleOpenRequest}
              onNotify={showToast}
            />
          ) : activeSection === 'workflows' ? (
            <WorkflowsView
              requests={visibleRequests}
              onOpenRequest={handleOpenRequest}
              onStartNew={activeRole.mode !== 'approver' ? () => handleNavigate('new_request') : undefined}
            />
          ) : activeSection === 'notifications' ? (
            <NotificationsView
              notifications={visibleNotifications}
              onOpenRequestById={handleOpenRequestById}
            />
          ) : activeSection === 'decision_history' && activeRole.mode === 'approver' ? (
            <DecisionHistoryView
              auditLogs={visibleAuditLogs}
              activeRole={activeRole}
              onOpenRequestById={handleOpenRequestById}
            />
          ) : activeSection === 'budgets' && activeRole.mode === 'admin_auditor' ? (
            <BudgetsView budgets={state.budgets} />
          ) : activeSection === 'audit_logs' && activeRole.mode === 'admin_auditor' ? (
            <AuditLogsView
              auditLogs={visibleAuditLogs}
              notifications={visibleNotifications}
              onOpenRequestById={handleOpenRequestById}
              onOpenReport={() => openReport(null)}
            />
          ) : activeSection === 'policies' && activeRole.mode === 'admin_auditor' ? (
            <PoliciesTeamView
              policies={state.policies}
              approvers={state.approvers}
              budgets={state.budgets}
              vendors={state.vendors}
              requests={state.requests}
              autoRedactContact={state.autoRedactContact}
              activeRole={activeRole}
              onToggleAvailability={handleToggleAvailability}
              onUpdatePhone={handleUpdateApproverPhone}
              onDelegateWorkload={handleDelegateWorkload}
              onUpdatePolicy={handleUpdatePolicy}
              onAddVendor={handleAddVendor}
              onUpdateVendor={handleUpdateVendor}
              onTogglePrivacy={handleTogglePrivacy}
            />
          ) : activeSection === 'insights' && activeRole.mode === 'admin_auditor' ? (
            <InsightsView
              metrics={state.metrics}
              requests={state.requests}
              policies={state.policies}
              budgets={state.budgets}
              vendors={state.vendors}
              approvers={state.approvers}
              activeRole={activeRole}
              onApplyFix={handleApplyBottleneckFix}
              onCommitThresholds={handleCommitThresholds}
            />
          ) : (
            <WorkflowsView
              requests={visibleRequests}
              onOpenRequest={handleOpenRequest}
              onStartNew={activeRole.mode !== 'approver' ? () => handleNavigate('new_request') : undefined}
            />
          )}
        </main>
      </div>

      {reportOpen && scopedState && (
        <ComplianceReportModal
          data={scopedState}
          scopedRequest={reportScopedRequest}
          activeRoleLabel={activeRole.label}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <div className="relative isolate min-h-screen">
        <CausticsBackground
          title=""
          interactive
          className="fixed inset-0 h-screen min-h-screen opacity-70"
        >
          {null}
        </CausticsBackground>
        <div className="relative z-10 min-h-screen">
          <AppContent />
        </div>
      </div>
    </LanguageProvider>
  );
}
