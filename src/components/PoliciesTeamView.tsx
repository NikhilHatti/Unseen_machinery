import { useState } from 'react';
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
} from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import { CATEGORY_LABELS } from './formatters';
import { prefersReducedMotion } from './motion';

interface PoliciesTeamViewProps {
  policies: PolicyRule[];
  approvers: ApproverProfile[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  autoRedactContact: boolean;
  activeRole: ActiveRoleContext;
  onToggleAvailability: (approverId: string, available: boolean) => Promise<void>;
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
  autoRedactContact,
  activeRole,
  onToggleAvailability,
  onUpdatePolicy,
  onAddVendor,
  onUpdateVendor,
  onTogglePrivacy,
}: PoliciesTeamViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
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
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Approver Availability & Backup Delegation (POL-DEL-06)
          </h2>
          <p className="text-xs text-slate-500">
            Mark any primary approver unavailable to immediately reassign waiting workflow steps to their configured Backup Approver.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500">
                <th className="px-5 py-3 font-medium">Approver</th>
                <th className="px-4 py-3 font-medium">Role / Department</th>
                <th className="px-4 py-3 font-medium">Backup Approver 2</th>
                <th className="px-4 py-3 text-right font-medium">Approval Limit</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {approvers.map((apr) => {
                const backup = approvers.find((b) => b.id === apr.backupApproverId);
                return (
                  <tr key={apr.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{apr.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{apr.email}</div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {apr.roleTitle} · {apr.department}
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
                  <CartesianGrid horizontal={false} stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    domain={[0, budgetChartMax]}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(value) => `₹${Math.round(Number(value) / 1000)}k`}
                    tick={{ fill: '#64748b', fontSize: 10 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="department"
                    axisLine={false}
                    tickLine={false}
                    width={94}
                    tick={{ fill: '#334155', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    formatter={(value) => [formatInr(Number(value)), '']}
                    contentStyle={{
                      borderRadius: 8,
                      borderColor: '#e2e8f0',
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
                    fill="#2D3A8C"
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
                    fill="#D9E1EA"
                    radius={[0, 5, 5, 0]}
                    isAnimationActive={!prefersReducedMotion()}
                  />
                  {inspectedThreshold && (
                    <ReferenceLine
                      x={inspectedThreshold}
                      stroke="#101828"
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
