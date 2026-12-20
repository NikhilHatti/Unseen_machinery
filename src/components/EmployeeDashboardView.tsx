import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Clock, FileText, MessageSquareWarning, Plus } from 'lucide-react';
import type { ActiveRoleContext, WorkflowRequest } from '../shared/types';
import { computeProcessMetrics, formatInr } from '../shared/workflowEngine';
import { CommandCenterHeader } from './CommandCenterHeader';
import { PRIORITY_META, WORKFLOW_STATUS_META } from './formatters';
import type { NavSection } from './Sidebar';

interface EmployeeDashboardViewProps {
  requests: WorkflowRequest[];
  activeRole: ActiveRoleContext;
  onOpenRequest: (request: WorkflowRequest) => void;
  onNavigate: (section: NavSection) => void;
}

export function EmployeeDashboardView({
  requests,
  activeRole,
  onOpenRequest,
  onNavigate,
}: EmployeeDashboardViewProps) {
  const scopedMetrics = useMemo(() => computeProcessMetrics(requests, []), [requests]);
  const totalCount = requests.length;
  const pendingCount = requests.filter((r) => r.status === 'in_review').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;
  const clarificationCount = requests.filter((r) => r.status === 'info_needed').length;

  const clarificationRequests = requests.filter((r) => r.status === 'info_needed');
  const recentRequests = requests.slice(0, 6);

  return (
    <div className="space-y-6">
      <CommandCenterHeader
        metrics={scopedMetrics}
        greetingName={activeRole.actorName}
        subtitle="Track your submitted requests, current approvers, and clarification updates."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Your Request Summary</h3>
          <p className="text-xs text-slate-500">
            Quick breakdown of your submitted requests and pending clarifications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new_request')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Request</span>
        </button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Requests</span>
            <FileText className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Review</span>
            <Clock className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-700">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Approved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {approvedCount}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Clarification Required</span>
            <MessageSquareWarning className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">
            {clarificationCount}
          </p>
        </div>
      </div>

      {/* Clarification Required Banner */}
      {clarificationRequests.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <MessageSquareWarning className="h-4 w-4 text-amber-700" />
            <span>Action Required: Clarification Requested ({clarificationRequests.length})</span>
          </div>
          <div className="mt-3 space-y-2">
            {clarificationRequests.map((req) => (
              <button
                key={req.id}
                type="button"
                onClick={() => onOpenRequest(req)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-4 py-3 text-left transition-colors hover:border-amber-300"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {req.code}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {req.extracted.title}
                    </span>
                  </div>
                  {req.pendingQuestion && (
                    <p className="mt-1 truncate text-xs text-amber-900">
                      Question: {req.pendingQuestion}
                    </p>
                  )}
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-700">
                  <span>Update &amp; Resubmit</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recent Requests */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">My Recent Requests</h3>
          <button
            type="button"
            onClick={() => onNavigate('workflows')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            View All
          </button>
        </div>

        {recentRequests.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">No requests submitted yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Submit your first request to start tracking approvals.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentRequests.map((req) => {
              const statusMeta = WORKFLOW_STATUS_META[req.status];
              const priorityMeta = PRIORITY_META[req.extracted.priority];
              const activeStep = req.steps.find(
                (s) =>
                  s.status === 'waiting_human' ||
                  s.status === 'escalated_backup' ||
                  s.status === 'info_requested'
              );
              return (
                <li key={req.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRequest(req)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {req.code}
                        </span>
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {req.extracted.title}
                        </span>
                        <span
                          className={`rounded-full bg-slate-100 px-2 py-0.5 text-[11px] ${statusMeta.colorClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`rounded-full bg-slate-100 px-2 py-0.5 text-[11px] ${priorityMeta.colorClass}`}
                        >
                          {priorityMeta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatInr(req.extracted.estimatedCostInr)}
                        {activeStep?.activeApproverName
                          ? ` · Current Approver: ${activeStep.activeApproverName}`
                          : req.status === 'approved'
                            ? ' · All approvals complete'
                            : ''}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
