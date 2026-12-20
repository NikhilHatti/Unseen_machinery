import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ActiveRoleContext,
  ApproverProfile,
  BudgetAccount,
  PolicyRule,
  RequestCategory,
  VendorRecord,
  WorkflowRequest,
} from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import { computeApproverWorkloads } from '../shared/workloadTracker';
import { CATEGORY_LABELS } from './formatters';
import { prefersReducedMotion } from './motion';

interface PoliciesTeamViewProps {
  policies: PolicyRule[];
  approvers: ApproverProfile[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  requests?: WorkflowRequest[];
  autoRedactContact: boolean;
  activeRole: ActiveRoleContext;
  onToggleAvailability: (approverId: string, available: boolean) => Promise<void>;
  onUpdatePhone?: (approverId: string, phone: string) => Promise<void>;
  onDelegateWorkload?: (
    approverId: string,
    backupApproverId: string,
    requestIds: string[]
  ) => Promise<void>;
  onUpdatePolicy: (
    policyId: string,
    updates: { thresholdAmountInr?: number; slaHoursDefault?: number }
  ) => Promise<void>;
  onAddVendor: (
    vendor: Pick<VendorRecord, 'name' | 'category' | 'riskTier' | 'contractRef'>
  ) => Promise<void>;
  onUpdateVendor: (
    vendorId: string,
    updates: { riskTier?: VendorRecord['riskTier']; approved?: boolean }
  ) => Promise<void>;
  onTogglePrivacy: (enabled: boolean) => Promise<void>;
}

export function PoliciesTeamView({
  policies,
  approvers,
  budgets,
  vendors,
  requests = [],
  autoRedactContact,
  activeRole,
  onToggleAvailability,
  onUpdatePhone,
  onDelegateWorkload,
  onUpdatePolicy,
  onAddVendor,
  onUpdateVendor,
  onTogglePrivacy,
}: PoliciesTeamViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingPhoneId, setEditingPhoneId] = useState<string | null>(null);
  const [draftPhone, setDraftPhone] = useState('');
  const [phoneSavingId, setPhoneSavingId] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [delegateBusyId, setDelegateBusyId] = useState<string | null>(null);
  const [queueThreshold, setQueueThreshold] = useState<number>(3);
  const [workloadError, setWorkloadError] = useState<string | null>(null);
  const [editingPolicyId, setEditingPolicyId] = useState<string | null>(null);
  const [draftThreshold, setDraftThreshold] = useState('');
  const [draftSla, setDraftSla] = useState('');
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [savingPolicyId, setSavingPolicyId] = useState<string | null>(null);
  const [vendorBusyId, setVendorBusyId] = useState<string | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorCategory, setNewVendorCategory] = useState<RequestCategory>('procurement');
  const [newVendorRisk, setNewVendorRisk] =
    useState<VendorRecord['riskTier']>('medium');
  const [newVendorContract, setNewVendorContract] = useState('');

  const workloads = useMemo(
    () => computeApproverWorkloads(approvers, requests, queueThreshold),
    [approvers, requests, queueThreshold]
  );
  const workloadByApprover = useMemo(
    () => new Map(workloads.map((w) => [w.approverId, w])),
    [workloads]
  );
  const overloadedApprovers = workloads.filter((w) => w.isOverloaded);

  const handleConfirmDelegation = async (
    approverId: string,
    backupApproverId: string,
    requestIds: string[]
  ) => {
    if (!onDelegateWorkload) return;
    setWorkloadError(null);
    setDelegateBusyId(approverId);
    try {
      await onDelegateWorkload(approverId, backupApproverId, requestIds);
    } catch (err) {
      setWorkloadError(err instanceof Error ? err.message : 'Unable to delegate workload.');
    } finally {
      setDelegateBusyId(null);
    }
  };

  const canEditPolicies = activeRole.mode === 'admin_auditor';
  const canManageVendors =
    activeRole.mode === 'admin_auditor' ||
    activeRole.roleTitle.toLowerCase().includes('finance');
  const thresholdPolicy = policies.find((policy) => policy.id === editingPolicyId);
  const inspectedThreshold =
    thresholdPolicy?.editableThreshold && draftThreshold
      ? Number(draftThreshold)
      : null;
  const budgetChartData = budgets.map((budget) => ({
    department: budget.department,
    spent: budget.spentInr,
    reserved: budget.reservedInr,
    remaining: Math.max(0, budget.quarterlyCapInr - budget.spentInr - budget.reservedInr),
  }));
  const budgetChartMax = Math.max(
    1,
    ...budgets.map((budget) => budget.quarterlyCapInr),
    inspectedThreshold ?? 0
  );

  const handleToggle = async (approver: ApproverProfile) => {
    setBusyId(approver.id);
    try {
      await onToggleAvailability(approver.id, !approver.available);
    } finally {
      setBusyId(null);
    }
  };

  const startPhoneEdit = (approver: ApproverProfile) => {
    setPhoneError(null);
    setEditingPhoneId(approver.id);
    setDraftPhone(approver.phone ?? '');
  };

  const savePhoneEdit = async (approver: ApproverProfile) => {
    if (!onUpdatePhone) return;
    const trimmed = draftPhone.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (trimmed && (digits.length < 7 || digits.length > 15)) {
      setPhoneError('Enter 7–15 digits (e.g. +919876543210).');
      return;
    }
    setPhoneError(null);
    setPhoneSavingId(approver.id);
    try {
      await onUpdatePhone(approver.id, trimmed);
      setEditingPhoneId(null);
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Unable to save phone.');
    } finally {
      setPhoneSavingId(null);
    }
  };

  const startEdit = (pol: PolicyRule) => {
    setPolicyError(null);
    setEditingPolicyId(pol.id);
    setDraftThreshold(pol.thresholdAmountInr ? String(pol.thresholdAmountInr) : '');
    setDraftSla(pol.slaHoursDefault ? String(pol.slaHoursDefault) : '');
  };

  const cancelEdit = () => {
    setEditingPolicyId(null);
    setPolicyError(null);
  };

  const saveEdit = async (pol: PolicyRule) => {
    setPolicyError(null);
    const updates: { thresholdAmountInr?: number; slaHoursDefault?: number } = {};
    if (pol.editableThreshold) {
      const n = Number(draftThreshold);
      if (!Number.isFinite(n) || n < 1000 || n > 50_000_000) {
        setPolicyError('Enter a threshold between ₹1,000 and ₹5,00,00,000.');
        return;
      }
      updates.thresholdAmountInr = Math.round(n);
    }
    if (pol.editableSla) {
      const s = Number(draftSla);
      if (!Number.isFinite(s) || s < 1 || s > 720) {
        setPolicyError('Enter an SLA between 1 and 720 hours.');
        return;
      }
      updates.slaHoursDefault = Math.round(s);
    }
    setSavingPolicyId(pol.id);
    try {
      await onUpdatePolicy(pol.id, updates);
      setEditingPolicyId(null);
    } catch (err) {
      setPolicyError(err instanceof Error ? err.message : 'Unable to save policy change.');
    } finally {
      setSavingPolicyId(null);
    }
  };

  const handleAddVendor = async () => {
    if (!newVendorName.trim()) return;
    await onAddVendor({
      name: newVendorName.trim(),
      category: newVendorCategory,
      riskTier: newVendorRisk,
      contractRef: newVendorContract.trim(),
    });
    setNewVendorName('');
    setNewVendorContract('');
  };

  const handleVendorUpdate = async (
    vendorId: string,
    updates: { riskTier?: VendorRecord['riskTier']; approved?: boolean }
  ) => {
    setVendorBusyId(vendorId);
    try {
      await onUpdateVendor(vendorId, updates);
    } finally {
      setVendorBusyId(null);
    }
  };

  const handlePrivacyToggle = async () => {
    setPrivacyBusy(true);
    try {
      await onTogglePrivacy(!autoRedactContact);
    } finally {
      setPrivacyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Approver Availability & Backup Delegation */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Approver Workload, Availability &amp; Backup Delegation (POL-DEL-06)
            </h2>
            <p className="text-xs text-slate-500">
              Tracks pending queues and average response times to detect overload and recommend safe backup delegation.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="overload-threshold" className="font-medium text-slate-600">
              Overload threshold:
            </label>
            <select
              id="overload-threshold"
              value={queueThreshold}
              onChange={(e) => setQueueThreshold(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-700 focus:outline-none"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n} pending
                </option>
              ))}
            </select>
          </div>
        </div>

        {overloadedApprovers.length > 0 && (
          <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-3">
            <p className="text-xs font-semibold text-amber-900">
              Overload Detected ({overloadedApprovers.length} approver{overloadedApprovers.length > 1 ? 's' : ''})
            </p>
            <div className="mt-2 space-y-2">
              {overloadedApprovers.map((w) => {
                const apr = approvers.find((a) => a.id === w.approverId);
                return (
                  <div
                    key={w.approverId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{apr?.name}</span>
                      <span className="text-slate-600">
                        {' '}
                        — {w.overloadReasons.join(' · ')}
                      </span>
                      {w.recommendedBackup && (
                        <p className="mt-0.5 text-[11px] text-blue-700">
                          Recommended backup: <strong>{w.recommendedBackup.name}</strong> (limit{' '}
                          {formatInr(w.recommendedBackup.maxApprovalLimitInr)}, {w.delegatableRequestIds.length} eligible request
                          {w.delegatableRequestIds.length > 1 ? 's' : ''})
                        </p>
                      )}
                    </div>
                    {canEditPolicies && w.recommendedBackup && onDelegateWorkload && (
                      <button
                        type="button"
                        disabled={delegateBusyId === w.approverId}
                        onClick={() =>
                          handleConfirmDelegation(
                            w.approverId,
                            w.recommendedBackup!.id,
                            w.delegatableRequestIds
                          )
                        }
                        className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {delegateBusyId === w.approverId
                          ? 'Delegating...'
                          : `Confirm Delegation to ${w.recommendedBackup.name}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {workloadError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                {workloadError}
              </p>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-5 py-3 font-medium">Approver</th>
                <th className="px-4 py-3 font-medium">Role / Department</th>
                <th className="px-4 py-3 font-medium">Queue / Avg Time</th>
                <th className="px-4 py-3 font-medium">Workload</th>
                <th className="px-4 py-3 font-medium">Backup Approver 2</th>
                <th className="px-4 py-3 text-right font-medium">Approval Limit</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {approvers.map((apr) => {
                const backup = approvers.find((b) => b.id === apr.backupApproverId);
                const wl = workloadByApprover.get(apr.id);
                const workloadClass =
                  wl?.workloadLevel === 'High'
                    ? 'bg-red-50 text-red-700'
                    : wl?.workloadLevel === 'Medium'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-emerald-50 text-emerald-700';
                return (
                  <tr key={apr.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{apr.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{apr.email}</div>
                      {editingPhoneId === apr.id ? (
                        <div className="mt-1.5 flex flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="tel"
                              value={draftPhone}
                              onChange={(e) => setDraftPhone(e.target.value)}
                              placeholder="+919876543210"
                              aria-label={`Alert phone for ${apr.name}`}
                              className="w-36 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-800 focus:border-blue-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={phoneSavingId === apr.id}
                              onClick={() => savePhoneEdit(apr)}
                              className="rounded bg-blue-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                            >
                              {phoneSavingId === apr.id ? '...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPhoneId(null);
                                setPhoneError(null);
                              }}
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                          {phoneError && (
                            <span role="alert" className="text-[10px] text-red-700">
                              {phoneError}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                          <span>{apr.phone ? `SMS/WA: ${apr.phone}` : 'No alert phone'}</span>
                          {canEditPolicies && onUpdatePhone && (
                            <button
                              type="button"
                              onClick={() => startPhoneEdit(apr)}
                              className="font-sans text-[10px] font-semibold text-blue-700 hover:underline"
                            >
                              {apr.phone ? 'Edit' : 'Add'}
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {apr.roleTitle} · {apr.department}
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {wl?.pendingCount ?? 0} pending · {wl?.avgResponseHours ?? 0}h avg
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${workloadClass}`}
                      >
                        {wl?.workloadLevel ?? 'Low'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {backup ? backup.name : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {formatInr(apr.maxApprovalLimitInr)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={
                          apr.available
                            ? 'font-medium text-emerald-700'
                            : 'font-semibold text-amber-700'
                        }
                      >
                        {apr.available ? 'Available' : 'Unavailable (Delegating)'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === apr.id}
                        onClick={() => handleToggle(apr)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                          apr.available
                            ? 'border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {apr.available ? 'Mark Unavailable' : 'Mark Available'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Policy Registry */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Organizational Policy Registry</h2>
            <p className="text-xs text-slate-500">
              Explicit written rules evaluated on every incoming request to eliminate unwritten exceptions.
            </p>
          </div>
          {!canEditPolicies && (
            <span className="text-xs text-slate-500">
              Read-only view ({activeRole.label}). Switch to Admin / Auditor to edit limits.
            </span>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          {policies.map((pol) => {
            const isEditable = Boolean(pol.editableThreshold || pol.editableSla);
            const isEditing = editingPolicyId === pol.id;
            return (
              <div key={pol.id} className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-12 md:gap-4">
                <div className="md:col-span-3">
                  <div className="font-mono text-xs font-semibold text-slate-900">{pol.id}</div>
                  <div className="mt-0.5 text-xs font-medium text-slate-700">{pol.title}</div>
                  <div className="mt-0.5 text-[11px] capitalize text-slate-500">
                    {pol.category}
                    {pol.thresholdAmountInr ? ` · ${formatInr(pol.thresholdAmountInr)}` : ''}
                    {pol.slaHoursDefault ? ` · ${pol.slaHoursDefault}h SLA` : ''}
                  </div>
                </div>
                <div className="md:col-span-5 text-xs leading-relaxed text-slate-700">
                  {pol.clause}
                </div>
                <div className="md:col-span-4 text-xs text-slate-600 space-y-2">
                  <div>
                    <div className="font-medium text-slate-900">Automated Effect</div>
                    <div className="mt-0.5">{pol.actionSummary}</div>
                  </div>
                  {isEditable && canEditPolicies && !isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(pol)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Edit {pol.editableThreshold ? 'Threshold' : 'SLA Target'}
                    </button>
                  )}
                  {isEditing && (
                    <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                      {pol.editableThreshold && (
                        <div>
                          <label
                            htmlFor={`edit-threshold-${pol.id}`}
                            className="mb-1 block text-[11px] font-medium text-slate-700"
                          >
                            Threshold Amount (INR)
                          </label>
                          <input
                            id={`edit-threshold-${pol.id}`}
                            type="number"
                            min={1000}
                            step={5000}
                            value={draftThreshold}
                            onChange={(e) => setDraftThreshold(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                          />
                        </div>
                      )}
                      {pol.editableSla && (
                        <div>
                          <label
                            htmlFor={`edit-sla-${pol.id}`}
                            className="mb-1 block text-[11px] font-medium text-slate-700"
                          >
                            Default SLA Target (Hours)
                          </label>
                          <input
                            id={`edit-sla-${pol.id}`}
                            type="number"
                            min={1}
                            max={720}
                            value={draftSla}
                            onChange={(e) => setDraftSla(e.target.value)}
                            className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                          />
                        </div>
                      )}
                      {policyError && (
                        <div role="alert" className="text-[11px] font-medium text-red-700">
                          {policyError}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingPolicyId === pol.id}
                          onClick={() => saveEdit(pol)}
                          className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                        >
                          {savingPolicyId === pol.id ? 'Saving...' : 'Save Policy'}
                        </button>
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Privacy redaction rule */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Privacy Auto-Redaction on Close</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Automatically mask requestor email and phone after approved or rejected workflows close.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrivacyToggle}
          disabled={privacyBusy || !canEditPolicies}
          aria-pressed={autoRedactContact}
          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold disabled:opacity-50 ${
            autoRedactContact
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-slate-300 bg-white text-slate-700'
          }`}
        >
          {autoRedactContact ? 'Auto-Redaction On' : 'Auto-Redaction Off'}
        </button>
      </section>

      {/* Budgets & Vendors Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Department Budget Headroom</h2>
          </div>
          <div className="p-5">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={budgetChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
                >
                  <CartesianGrid horizontal={false} stroke="#E5E5E5" />
                  <XAxis
                    type="number"
                    domain={[0, budgetChartMax]}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `₹${Math.round(Number(value) / 1000)}k`}
                    tick={{ fill: '#8A8A8A', fontSize: 10 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="department"
                    axisLine={false}
                    tickLine={false}
                    width={94}
                    tick={{ fill: '#616161', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F3F3F3' }}
                    formatter={(value) => [formatInr(Number(value)), '']}
                    contentStyle={{
                      borderRadius: 8,
                      borderColor: '#E5E5E5',
                      fontSize: 12,
                    }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                  />
                  <Bar
                    dataKey="spent"
                    name="Spent"
                    stackId="budget"
                    fill="#0078D4"
                    isAnimationActive={!prefersReducedMotion()}
                  />
                  <Bar
                    dataKey="reserved"
                    name="Reserved"
                    stackId="budget"
                    fill="#B54708"
                    isAnimationActive={!prefersReducedMotion()}
                  />
                  <Bar
                    dataKey="remaining"
                    name="Remaining"
                    stackId="budget"
                    fill="#E5E5E5"
                    radius={[0, 5, 5, 0]}
                    isAnimationActive={!prefersReducedMotion()}
                  />
                  {inspectedThreshold && (
                    <ReferenceLine
                      x={inspectedThreshold}
                      stroke="#1F1F1F"
                      strokeDasharray="4 4"
                      label={{
                        value: `Threshold ${formatInr(inspectedThreshold)}`,
                        position: 'insideTopRight',
                        fill: '#475569',
                        fontSize: 10,
                      }}
                    />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
              {budgets.map((budget) => (
                <span key={budget.department} className="font-mono tabular-nums">
                  {budget.department}: {formatInr(
                    Math.max(0, budget.quarterlyCapInr - budget.spentInr - budget.reservedInr)
                  )} left
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Approved Vendor Registry</h2>
          </div>
          {canManageVendors && (
            <div className="grid grid-cols-1 gap-2 border-b border-slate-100 p-5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                value={newVendorName}
                onChange={(event) => setNewVendorName(event.target.value)}
                placeholder="Vendor name"
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <select
                value={newVendorCategory}
                onChange={(event) =>
                  setNewVendorCategory(event.target.value as RequestCategory)
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={newVendorRisk}
                onChange={(event) =>
                  setNewVendorRisk(event.target.value as VendorRecord['riskTier'])
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="low">Low risk</option>
                <option value="medium">Medium risk</option>
                <option value="high">High risk</option>
              </select>
              <div className="flex gap-2">
                <input
                  value={newVendorContract}
                  onChange={(event) => setNewVendorContract(event.target.value)}
                  placeholder="Contract ref"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddVendor}
                  disabled={!newVendorName.trim()}
                  className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Vendor</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium">Contract</th>
                  <th className="px-5 py-2.5 text-right font-medium">Risk Tier</th>
                  <th className="px-5 py-2.5 text-right font-medium">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v.id}>
                    <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {v.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {CATEGORY_LABELS[v.category]}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                      {v.contractRef}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {canManageVendors ? (
                        <select
                          value={v.riskTier}
                          disabled={vendorBusyId === v.id}
                          onChange={(event) =>
                            handleVendorUpdate(v.id, {
                              riskTier: event.target.value as VendorRecord['riskTier'],
                            })
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                        </select>
                      ) : (
                        <span className="capitalize text-slate-700">{v.riskTier}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      {canManageVendors ? (
                        <button
                          type="button"
                          disabled={vendorBusyId === v.id}
                          onClick={() =>
                            handleVendorUpdate(v.id, { approved: !v.approved })
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            v.approved
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {v.approved ? 'Revoke' : 'Reapprove'}
                        </button>
                      ) : (
                        <span className={v.approved ? 'text-emerald-700' : 'text-red-700'}>
                          {v.approved ? 'Approved' : 'Revoked'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
