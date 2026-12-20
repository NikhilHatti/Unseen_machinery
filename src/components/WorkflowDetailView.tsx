import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Mail,
  Pause,
  Play,
  Printer,
  RotateCcw,
  TimerOff,
  UserCheck,
  Users,
  Wrench,
  XCircle,
} from 'lucide-react';
import type {
  ActiveRoleContext,
  ApproverProfile,
  AuditLogEntry,
  NotificationRecord,
  WorkflowActionType,
  WorkflowRequest,
} from '../shared/types';
import { canActOnStep, formatInr } from '../shared/workflowEngine';
import {
  AUDIT_ACTION_LABELS,
  CATEGORY_LABELS,
  formatDateOnly,
  formatTimestamp,
  POLICY_OUTCOME_META,
  PRIORITY_META,
  STEP_STATUS_META,
  WORKFLOW_STATUS_META,
} from './formatters';
import { WorkflowDiagram } from './WorkflowDiagram';
import HoldButton from './kokonutui/hold-button';
import { useI18n } from '../i18n';

interface WorkflowDetailViewProps {
  request: WorkflowRequest;
  auditLogs: AuditLogEntry[];
  notifications: NotificationRecord[];
  approvers: ApproverProfile[];
  activeRole: ActiveRoleContext;
  onBack: () => void;
  onAction: (requestId: string, action: WorkflowActionType, actorName: string, note: string) => Promise<void>;
  onPrintReport: () => void;
}

function formatRemainingSla(dueAt?: string): { text: string; overdue: boolean } | null {
  if (!dueAt) return null;
  const dueMs = Date.parse(dueAt);
  if (!Number.isFinite(dueMs)) return null;
  const diffMs = dueMs - Date.now();
  const absMins = Math.round(Math.abs(diffMs) / 60_000);
  const hrs = Math.floor(absMins / 60);
  const mins = absMins % 60;
  const label = hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  return diffMs >= 0
    ? { text: `${label} left`, overdue: false }
    : { text: `Overdue by ${label}`, overdue: true };
}

export function WorkflowDetailView({
  request,
  auditLogs,
  notifications,
  approvers,
  activeRole,
  onBack,
  onAction,
  onPrintReport,
}: WorkflowDetailViewProps) {
  const { workflowStatus, stepStatus } = useI18n();
  const waitingSteps = request.steps.filter(
    (s) =>
      s.status === 'waiting_human' ||
      s.status === 'escalated_backup' ||
      s.status === 'info_requested'
  );
  const activeStep =
    waitingSteps.find((step) => step.activeApproverId === activeRole.id) ??
    waitingSteps.find((step) => canActOnStep(step, activeRole)) ??
    waitingSteps[0];
  const [note, setNote] = useState('');
  const [busyAction, setBusyAction] = useState<WorkflowActionType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isTracePlaying, setIsTracePlaying] = useState(false);
  const [isTracePaused, setIsTracePaused] = useState(false);
  const traceRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<ReturnType<typeof gsap.timeline> | null>(null);

  const reqAudit = auditLogs.filter((l) => l.requestId === request.id);
  const reqNotices = notifications.filter((n) => n.requestId === request.id);
  const totalElapsedHours = Number(
    request.steps.reduce((sum, s) => sum + (s.actualHoursSpent || 0), 0).toFixed(1)
  );
  const hoursSaved = Math.max(0, Math.round(request.baselineManualHours - totalElapsedHours));
  const statusMeta = WORKFLOW_STATUS_META[request.status];
  const priorityMeta = PRIORITY_META[request.extracted.priority];
  const isAdminAssignedToStep =
    Boolean(activeStep) &&
    (activeStep?.activeApproverId === activeRole.id ||
      activeStep?.activeApproverName?.toLowerCase() === activeRole.actorName.toLowerCase());
  const canAuthorizeStep =
    activeRole.mode === 'approver'
      ? Boolean(activeStep) && activeStep?.activeApproverId === activeRole.id
      : activeRole.mode === 'admin_auditor'
        ? isAdminAssignedToStep
        : false;
  const canReplyInfo =
    request.status === 'info_needed' &&
    (activeRole.mode === 'admin_auditor' ||
      activeRole.actorEmail.toLowerCase() === request.extracted.requestorEmail.toLowerCase() ||
      activeRole.actorName.toLowerCase() === request.extracted.requestorName.toLowerCase());

  useEffect(
    () => () => {
      timelineRef.current?.kill();
    },
    []
  );

  const playTrace = () => {
    const root = traceRef.current;
    if (!root || isTracePlaying) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsTracePlaying(true);
      window.setTimeout(() => setIsTracePlaying(false), 300);
      return;
    }

    setIsTracePlaying(true);
    const timeline = gsap.timeline({
      defaults: { duration: 0.42, ease: 'power2.out' },
      onComplete: () => {
        setIsTracePlaying(false);
        setIsTracePaused(false);
      },
    });
    timelineRef.current = timeline;
    timeline.timeScale(0.78);
    const highlight = (target: Element | null) => {
      if (!target) return;
      timeline
        .to(target, {
          backgroundColor: '#E8F3FF',
          boxShadow: '0 0 0 3px rgba(0,120,212,.16)',
          duration: 0.34,
        })
        .to(target, {
          backgroundColor: 'transparent',
          boxShadow: '0 0 0 0 rgba(37,99,235,0)',
          duration: 0.28,
          clearProps: 'backgroundColor,boxShadow',
        });
    };

    highlight(root.querySelector('[data-trace-phase="intake"]'));
    highlight(root.querySelector('[data-trace-phase="completeness"]'));
    highlight(root.querySelector('[data-trace-phase="policy"]'));

    const policyRows = root.querySelectorAll('[data-policy-id]');
    if (policyRows.length > 0) {
      timeline.to(policyRows, {
        backgroundColor: '#E8F3FF',
        boxShadow: '0 0 0 3px rgba(0,120,212,.14)',
        duration: 0.32,
        stagger: 0.11,
      });
      timeline.to(policyRows, {
        backgroundColor: 'transparent',
        boxShadow: '0 0 0 0 rgba(37,99,235,0)',
        duration: 0.26,
        stagger: 0.08,
        clearProps: 'backgroundColor,boxShadow',
      });
    }

    const approvalStep = request.steps.find(
      (step) => step.status === 'waiting_human' || step.status === 'info_requested'
    );
    highlight(root.querySelector('[data-trace-phase="approval"]'));
    const approvalTarget = approvalStep
      ? root.querySelector(`[data-trace-step="${approvalStep.id}"]`)
      : null;
    highlight(approvalTarget);
    if (approvalStep?.usedBackup) {
      highlight(root.querySelector(`[data-trace-backup="${approvalStep.id}"]`));
    }

    approvalStep?.policyCitations.forEach((policyId) => {
      highlight(root.querySelector(`[data-policy-id="${policyId}"]`));
    });

    const finalStep = request.steps[request.steps.length - 1];
    highlight(
      finalStep ? root.querySelector(`[data-trace-step="${finalStep.id}"]`) : null
    );
    highlight(root.querySelector('[data-trace-phase="dispatch"]'));
  };

  const toggleTracePause = () => {
    const timeline = timelineRef.current;
    if (!timeline) return;
    if (timeline.paused()) {
      timeline.resume();
      setIsTracePaused(false);
    } else {
      timeline.pause();
      setIsTracePaused(true);
    }
  };

  const resetTrace = () => {
    const root = traceRef.current;
    timelineRef.current?.kill();
    timelineRef.current = null;
    if (root) {
      gsap.set(
        root.querySelectorAll(
          '[data-trace-phase], [data-trace-step], [data-policy-id], [data-trace-backup]'
        ),
        { clearProps: 'backgroundColor,boxShadow' }
      );
    }
    setIsTracePlaying(false);
    setIsTracePaused(false);
  };

  const handleRun = async (action: WorkflowActionType) => {
    setError(null);
    if ((action === 'request_info' || action === 'reject') && !note.trim()) {
      setError(
        action === 'request_info'
          ? 'Enter a clarification question before requesting info.'
          : 'Enter a brief rejection reason for the audit log.'
      );
      return;
    }
    const actorName =
      action === 'resubmit'
        ? activeRole.mode === 'requestor'
          ? activeRole.actorName
          : request.extracted.requestorName
        : action === 'simulate_sla_timeout'
          ? 'SLA Monitor'
          : activeRole.mode === 'approver'
            ? activeRole.actorName
            : activeStep?.activeApproverName || approvers[0]?.name || 'Approver';
    setBusyAction(action);
    try {
      await onAction(request.id, action, actorName, note.trim());
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute workflow action.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div ref={traceRef} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Workflows</span>
        </button>

        {activeRole.mode === 'admin_auditor' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={playTrace}
              disabled={isTracePlaying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{isTracePlaying ? 'Tracing...' : 'Play Live Trace'}</span>
            </button>
            {isTracePlaying && (
              <button
                type="button"
                onClick={toggleTracePause}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>{isTracePaused ? 'Resume' : 'Pause'}</span>
              </button>
            )}
            {timelineRef.current && (
              <button
                type="button"
                onClick={resetTrace}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={onPrintReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        )}
      </div>

      {/* Summary Header */}
      <section
        data-trace-phase="intake"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-700">{request.code}</span>
              <span aria-hidden="true">·</span>
              <span className={priorityMeta.colorClass}>{priorityMeta.label} Priority</span>
              <span aria-hidden="true">·</span>
              <span className={statusMeta.colorClass}>{workflowStatus(request.status)}</span>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS[request.extracted.category]}</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {request.extracted.title}
            </h2>
            <p className="max-w-3xl text-sm text-slate-600 leading-relaxed">
              {request.extracted.businessJustification}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:border-t-0 lg:pt-0 lg:text-right">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Estimated Spend</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                {formatInr(request.extracted.estimatedCostInr)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Elapsed vs Baseline</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                {totalElapsedHours}h{' '}
                <span className="text-xs font-normal text-slate-400">
                  / {request.baselineManualHours}h
                </span>
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Time Saved</div>
              <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700">
                {hoursSaved}h
              </div>
            </div>
          </div>
        </div>

        <dl
          data-trace-phase="completeness"
          className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3 lg:grid-cols-6"
        >
          <div>
            <dt className="text-slate-500">Requestor</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{request.extracted.requestorName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Department</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{request.extracted.department}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Cost Center</dt>
            <dd className="mt-0.5 font-mono text-slate-900">{request.extracted.costCenter || '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Vendor</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{request.extracted.vendorName}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Needed By</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
              {formatDateOnly(request.extracted.neededByDate)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Clarification Loops</dt>
            <dd className="mt-0.5 font-mono tabular-nums text-slate-900">
              {request.clarificationLoops}
            </dd>
          </div>
        </dl>
      </section>

      {/* Human Authorization Action Panel */}
      {activeStep && (request.status === 'in_review' || request.status === 'info_needed') && (
        <section
          data-trace-phase="approval"
          aria-label="Human authorization controls"
          className={`rounded-xl border p-5 ${
            request.status === 'info_needed'
              ? 'border-amber-200 bg-amber-50/50'
              : 'border-blue-200 bg-blue-50/40'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {request.status === 'info_needed'
                  ? `Clarification Requested at ${activeStep.title}`
                  : `Human Authorization Required · ${activeStep.title}`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {request.status === 'info_needed'
                  ? `Waiting on ${request.extracted.requestorName}: "${request.pendingQuestion}"`
                  : `Assigned to ${activeStep.activeApproverName}${
                      activeStep.usedBackup ? ' (Backup Approver active)' : ''
                    } · SLA ${activeStep.slaHours}h · Policy: ${activeStep.policyCitations.join(', ')}`}
              </p>
            </div>
            {activeStep.actualHoursSpent > activeStep.slaHours && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 font-mono tabular-nums">
                <AlertTriangle className="h-3.5 w-3.5" />
                Delayed {Math.round(activeStep.actualHoursSpent - activeStep.slaHours)}h past SLA
              </span>
            )}
          </div>

          {(request.status === 'info_needed' ? canReplyInfo : canAuthorizeStep) ? (
            <>
              <div className="mt-4">
                <label htmlFor="decision-note" className="mb-1 block text-xs font-medium text-slate-700">
                  {request.status === 'info_needed'
                    ? 'Requestor reply / updated details'
                    : 'Decision note, approval comment, or clarification question'}
                </label>
                <textarea
                  id="decision-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    request.status === 'info_needed'
                      ? 'Provide the requested clarification so review can resume...'
                      : 'Optional note for approvals; required for Request Info or Reject.'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {error && (
                <div role="alert" className="mt-2 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                {request.status === 'info_needed' ? (
                  <button
                    type="button"
                    onClick={() => handleRun('resubmit')}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {busyAction === 'resubmit' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Submit Reply</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRun('approve')}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                    >
                      {busyAction === 'approve' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>{busyAction === 'approve' ? 'Approving...' : 'Approve'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRun('request_info')}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <span>Request Details</span>
                    </button>
                    {!activeStep.usedBackup && activeStep.backupApproverId && (
                      <button
                        type="button"
                        onClick={() => handleRun('escalate_backup')}
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <Users className="h-3.5 w-3.5" />
                        <span>Escalate to Backup ({activeStep.backupApproverName})</span>
                      </button>
                    )}
                    {activeRole.mode === 'admin_auditor' && (
                      <button
                        type="button"
                        onClick={() => handleRun('simulate_sla_timeout')}
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        {busyAction === 'simulate_sla_timeout' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <TimerOff className="h-3.5 w-3.5" />
                        )}
                        <span>Simulate SLA Timeout</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRun('reject')}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  {request.status === 'info_needed'
                    ? `Read-only for ${activeRole.actorName}. Only ${request.extracted.requestorName} or Admin / Auditor can reply.`
                    : `Authorization restricted to ${activeStep.activeApproverName}${
                        activeStep.usedBackup
                          ? ' (Backup Approver 2)'
                          : activeStep.backupApproverName
                            ? ` (backup: ${activeStep.backupApproverName})`
                            : ''
                      } or Admin / Auditor.`}
                </span>
              </div>
              {request.status === 'in_review' && activeRole.mode === 'requestor' && (
                <button
                  type="button"
                  onClick={() => handleRun('simulate_sla_timeout')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <TimerOff className="h-3.5 w-3.5" />
                  <span>Simulate SLA Timeout</span>
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Interactive Node-and-Arrow Workflow Flowchart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-900">Approval Flow Diagram</h2>
          <p className="text-xs text-slate-500">
            Visual execution graph showing automated checks, human authorization gates, and dashed Backup Approver 2 branches.
          </p>
        </div>
        <WorkflowDiagram steps={request.steps} requestorName={request.extracted.requestorName} />
      </section>

      {/* Main Split: Execution Pipeline + Policy Trace & History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Step Pipeline */}
        <section className="rounded-xl border border-slate-200 bg-white xl:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Execution Pipeline</h2>
            <p className="text-xs text-slate-500">
              Live progress across simulated tools, human approvals, and backup delegation paths.
            </p>
          </div>
          <ol className="divide-y divide-slate-100">
            {request.steps.map((step) => {
              const sMeta = STEP_STATUS_META[step.status];
              const isOverSla = step.slaHours > 0 && step.actualHoursSpent > step.slaHours;
              return (
                <li key={step.id} data-trace-step={step.id} className="p-5">
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold tabular-nums ${
                        step.status === 'completed'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : step.status === 'waiting_human'
                            ? 'border-blue-300 bg-blue-50 text-blue-700'
                            : step.status === 'info_requested'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : step.status === 'rejected'
                                ? 'border-red-300 bg-red-50 text-red-700'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {step.order}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          {step.type === 'automated_tool' ? (
                            <Wrench className="h-3.5 w-3.5 text-slate-500" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-blue-700" />
                          )}
                          <span>{step.title}</span>
                        </div>
                        <span className={`text-xs ${sMeta.colorClass}`}>{stepStatus(step.status)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        <span>{step.department}</span>
                        {step.activeApproverName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {step.activeApproverName}
                              {step.usedBackup ? ' (Backup Approver 2)' : ''}
                            </span>
                          </>
                        )}
                        {step.slaHours > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                                isOverSla ? 'text-red-700 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              Actual: {step.actualHoursSpent}h
                              {step.predictedWaitHours !== undefined
                                ? ` · Predicted: ${step.predictedWaitHours}h`
                                : ''}
                              {` / ${step.slaHours}h SLA`}
                            </span>
                            {(step.status === 'waiting_human' || step.status === 'escalated_backup') &&
                              (() => {
                                const rem = formatRemainingSla(step.dueAt);
                                if (!rem) return null;
                                return (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                        rem.overdue
                                          ? 'bg-red-50 text-red-700'
                                          : 'bg-blue-50 text-blue-700'
                                      }`}
                                    >
                                      {rem.text}
                                    </span>
                                  </>
                                );
                              })()}
                          </>
                        )}
                      </div>

                      {step.overdueAlertSentAt && !step.escalatedAt && (
                        <div className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900">
                          <span className="font-semibold">Overdue Alert Sent (SMS / WhatsApp):</span>{' '}
                          Notified <strong>{step.activeApproverName}</strong> at{' '}
                          {formatTimestamp(step.overdueAlertSentAt)}
                          {step.escalateAfterAt
                            ? ` — escalating to ${step.backupApproverName || 'backup approver'} after ${formatTimestamp(step.escalateAfterAt)} if no reply.`
                            : '.'}
                        </div>
                      )}

                      {step.status === 'escalated_backup' && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                          <span className="font-semibold">Escalated to Backup:</span>{' '}
                          Forwarded from {step.escalatedFromApproverName || step.primaryApproverName} to{' '}
                          <strong>{step.activeApproverName}</strong>
                          {step.escalatedAt ? ` at ${formatTimestamp(step.escalatedAt)}` : ''}
                          {step.escalationReason ? ` — ${step.escalationReason}` : ''}
                        </div>
                      )}

                      {step.toolName && (
                        <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">Tool: {step.toolName}</div>
                          <div className="mt-0.5 text-slate-600">
                            {step.toolResultSummary || step.toolPayloadSummary}
                          </div>
                        </div>
                      )}

                      {step.decisionNote && (
                        <p className="text-xs leading-relaxed text-slate-700">
                          Note: {step.decisionNote}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span>Escalation: {step.escalationPath}</span>
                        {step.policyCitations.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-600">
                              {step.policyCitations.join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Right Column: Policy Explanations + Notices + Timeline */}
        <div className="space-y-6 xl:col-span-5">
          <section
            data-trace-phase="policy"
            className="rounded-xl border border-slate-200 bg-white"
          >
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Explainable Policy Trace</h2>
            </div>
            <ul className="divide-y divide-slate-100">
              {request.policyReport.map((item) => {
                const outcomeMeta = POLICY_OUTCOME_META[item.outcome];
                return (
                  <li
                    key={item.policyId}
                    data-policy-id={item.policyId}
                    className="px-5 py-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">{item.policyId}</span>
                      <span className={outcomeMeta.colorClass}>{outcomeMeta.label}</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">{item.explanation}</p>
                    <p className="mt-0.5 text-slate-500">Action: {item.triggeredAction}</p>
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            data-trace-phase="dispatch"
            className="rounded-xl border border-slate-200 bg-white"
          >
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Dispatched Acknowledgements ({reqNotices.length})
              </h2>
            </div>
            {reqNotices.length === 0 ? (
              <p className="px-5 py-4 text-xs text-slate-500">No notifications dispatched yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {reqNotices.map((ntf) => (
                  <li key={ntf.id} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        {ntf.recipientName}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        {formatTimestamp(ntf.sentAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 font-medium text-slate-700">{ntf.subject}</div>
                    <p className="mt-0.5 text-slate-500">{ntf.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Request Audit History</h2>
            </div>
            <ul className="divide-y divide-slate-100">
              {reqAudit.map((entry) => (
                <li key={entry.id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600 leading-relaxed">{entry.explanation}</p>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {entry.actorName} ({entry.actorRole})
                    {entry.policyId ? ` · ${entry.policyId}` : ''}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
