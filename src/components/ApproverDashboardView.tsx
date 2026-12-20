import { useMemo } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Flame } from 'lucide-react';
import type { ActiveRoleContext, WorkflowRequest } from '../shared/types';
import { computeProcessMetrics, formatInr } from '../shared/workflowEngine';
import { CommandCenterHeader } from './CommandCenterHeader';
import { PRIORITY_META, WORKFLOW_STATUS_META } from './formatters';
import type { NavSection } from './Sidebar';

interface ApproverDashboardViewProps {
  requests: WorkflowRequest[];
  activeRole: ActiveRoleContext;
  onOpenRequest: (request: WorkflowRequest) => void;
  onNavigate: (section: NavSection) => void;
}

export function ApproverDashboardView({
  requests,
  activeRole,
  onOpenRequest,
  onNavigate,
}: ApproverDashboardViewProps) {
  const scopedMetrics = useMemo(() => computeProcessMetrics(requests, []), [requests]);
  const actionableRequests = requests.filter((req) => {
    if (req.status !== 'in_review') return false;
    const step = req.steps.find(
      (s) => s.status === 'waiting_human' || s.status === 'escalated_backup'
    );
    if (!step) return false;
    return step.activeApproverId === activeRole.id || step.backupApproverId === activeRole.id;
  });

  const urgentRequests = actionableRequests.filter(
    (r) => r.extracted.priority === 'critical' || r.extracted.priority === 'high'
  );

  const approachingDeadline = actionableRequests.filter((r) => {
    const step = r.steps.find(
      (s) => s.status === 'waiting_human' || s.status === 'escalated_backup'
    );
    if (!step || step.slaHours <= 0) return false;
    return step.actualHoursSpent >= step.slaHours * 0.75;
  });

  const reviewedCount = requests.filter((r) =>
    r.steps.some(
      (s) =>
        (s.status === 'completed' || s.status === 'rejected') &&
        (s.activeApproverId === activeRole.id ||
          s.activeApproverName?.toLowerCase() === activeRole.actorName.toLowerCase())
    )
  ).length;

  return (
    <div className="space-y-6">
      <CommandCenterHeader
        metrics={scopedMetrics}
        greetingName={activeRole.actorName}
        subtitle={`${activeRole.roleTitle} — Review requests assigned to your queue and record decisions.`}
      />

      {/* 4 Approver KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Approval</span>
            <Clock className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-700">
            {actionableRequests.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Urgent Requests</span>
            <Flame className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-red-700">
            {urgentRequests.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Approaching Deadline</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">
            {approachingDeadline.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Decisions Recorded</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {reviewedCount}
          </p>
        </div>
      </div>

      {/* Actionable Approval Queue */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Requests Awaiting Your Decision
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('workflows')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Open Approval Queue
          </button>
        </div>

        {actionableRequests.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">Your approval queue is clear</p>
            <p className="mt-1 text-xs text-slate-500">
              No pending requests are currently waiting for your sign-off.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {actionableRequests.map((req) => {
              const statusMeta = WORKFLOW_STATUS_META[req.status];
              const priorityMeta = PRIORITY_META[req.extracted.priority];
              const step = req.steps.find(
                (s) => s.status === 'waiting_human' || s.status === 'escalated_backup'
              );
              const nearDeadline =
                step && step.slaHours > 0 && step.actualHoursSpent >= step.slaHours * 0.75;
              return (
                <li key={req.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRequest(req)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50"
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
                          className={`rounded-full bg-slate-100 px-2 py-0.5 text-[11px] ${priorityMeta.colorClass}`}
                        >
                          {priorityMeta.label}
                        </span>
                        <span
                          className={`rounded-full bg-slate-100 px-2 py-0.5 text-[11px] ${statusMeta.colorClass}`}
                        >
                          {step?.title ?? statusMeta.label}
                        </span>
                        {nearDeadline && (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                            Near SLA ({step?.actualHoursSpent}h / {step?.slaHours}h)
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        From {req.extracted.requestorName} ({req.extracted.department}) ·{' '}
                        {formatInr(req.extracted.estimatedCostInr)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-700">
                      <span>Review</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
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
