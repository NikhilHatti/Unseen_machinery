import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  IndianRupee,
  PauseCircle,
  RotateCcw,
  Scale,
  SearchCode,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ActiveRoleContext,
  ApproverProfile,
  WorkflowActionType,
  WorkflowRequest,
} from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import { prefersReducedMotion } from './motion';

type WaitingFilter = 'all' | 'critical' | 'finance' | 'legal' | 'it';

interface WaitingStepItem {
  title: string;
  actor: string;
  status: 'completed' | 'stalled' | 'pending';
  note?: string;
}

interface WaitingCardModel {
  id: string;
  code: string;
  isLive: boolean;
  liveRequest?: WorkflowRequest;
  title: string;
  requester: string;
  department: string;
  domainBucket: 'finance' | 'legal' | 'it';
  amountInr: number | null;
  startedAtMs: number;
  baseElapsedSeconds: number;
  slaHours: number;
  stuckAtLabel: string;
  queueDepth: number;
  backupApproverName: string;
  policyCode: string;
  policyRuleText: string;
  waitReason: string;
  steps: WaitingStepItem[];
  hourlyImpactInr: number;
  canLiveAct: boolean;
}

const FILTER_OPTIONS: Array<{ id: WaitingFilter; label: string }> = [
  { id: 'all', label: 'All Waiting' },
  { id: 'critical', label: 'Critical SLA' },
  { id: 'finance', label: 'Finance' },
  { id: 'legal', label: 'Legal' },
  { id: 'it', label: 'IT' },
];

function classifyDomain(dept: string, title: string, category: string): 'finance' | 'legal' | 'it' {
  const combined = `${dept} ${title} ${category}`.toLowerCase();
  if (/(legal|compliance|vendor|onboarding|contract|msa|audit)/.test(combined)) return 'legal';
  if (/(finance|capital|executive|budget|procurement|chair|desk)/.test(combined)) return 'finance';
  return 'it';
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export interface WaitingRoomViewProps {
  requests: WorkflowRequest[];
  approvers: ApproverProfile[];
  activeRole: ActiveRoleContext;
  onAction: (
    requestId: string,
    action: WorkflowActionType,
    actorName: string,
    note: string
  ) => Promise<void>;
  onOpenRequest: (request: WorkflowRequest) => void;
  onNotify: (message: string, kind?: 'success' | 'info') => void;
}

export function WaitingRoomView({
  requests,
  approvers,
  activeRole,
  onAction,
  onOpenRequest,
  onNotify,
}: WaitingRoomViewProps) {
  const [anchorMs] = useState<number>(() => Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [filter, setFilter] = useState<WaitingFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [policyOpenId, setPolicyOpenId] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);

  // Real-time ticking clock (1s interval)
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Build queue depths per approver for realistic "items in queue" counts
  const queueDepthByApprover = useMemo(() => {
    const counts = new Map<string, number>();
    for (const req of requests) {
      if (req.status !== 'in_review') continue;
      const waitingStep = req.steps.find(
        (s) => s.status === 'waiting_human' || s.status === 'escalated_backup'
      );
      if (waitingStep?.activeApproverId) {
        counts.set(
          waitingStep.activeApproverId,
          (counts.get(waitingStep.activeApproverId) ?? 0) + 1
        );
      }
    }
    return counts;
  }, [requests]);

  const allCards = useMemo<WaitingCardModel[]>(() => {
    const liveCards: WaitingCardModel[] = requests
      .filter((r) => r.status === 'in_review' || r.status === 'info_needed')
      .map((req) => {
        const waitingStep =
          req.steps.find(
            (s) =>
              s.status === 'waiting_human' ||
              s.status === 'escalated_backup' ||
              s.status === 'info_requested'
          ) ?? req.steps[0];
        const slaHours = waitingStep?.slaHours && waitingStep.slaHours > 0 ? waitingStep.slaHours : 24;
        const baseElapsedSeconds = Math.max(
          Math.round((waitingStep?.actualHoursSpent || 0) * 3600),
          waitingStep?.startedAt
            ? Math.max(60, Math.round((anchorMs - Date.parse(waitingStep.startedAt)) / 1000))
            : 2 * 3600
        );
        const backupApprover =
          approvers.find((a) => a.id === waitingStep?.backupApproverId)?.name ||
          'Assigned Backup Approver';
        const approverQueue =
          (waitingStep?.activeApproverId
            ? queueDepthByApprover.get(waitingStep.activeApproverId)
            : 0) ?? 1;
        const isInfoNeeded = req.status === 'info_needed';
        const stuckAtLabel = isInfoNeeded
          ? `Clarification from ${req.extracted.requestorName}`
          : waitingStep?.activeApproverName || waitingStep?.department || 'Approval Queue';
        const policyCode = waitingStep?.policyCitations?.[0] || 'POL-CMP-01';
        const canLiveAct =
          !isInfoNeeded &&
          Boolean(waitingStep) &&
          (activeRole.mode === 'approver'
            ? waitingStep.activeApproverId === activeRole.id
            : activeRole.mode === 'admin_auditor'
              ? waitingStep.activeApproverId === activeRole.id ||
                waitingStep.activeApproverName?.toLowerCase() === activeRole.actorName.toLowerCase()
              : false);

        return {
          id: req.id,
          code: req.code,
          isLive: true,
          liveRequest: req,
          title: req.extracted.title,
          requester: `${req.extracted.department} (${req.extracted.requestorName})`,
          department: req.extracted.department,
          domainBucket: classifyDomain(
            waitingStep?.department || req.extracted.department,
            req.extracted.title,
            req.extracted.category
          ),
          amountInr: req.extracted.estimatedCostInr,
          startedAtMs: anchorMs,
          baseElapsedSeconds,
          slaHours,
          stuckAtLabel,
          queueDepth: Math.max(1, approverQueue),
          backupApproverName: backupApprover,
          policyCode: `${policyCode}${req.extracted.estimatedCostInr ? ` • ${formatInr(req.extracted.estimatedCostInr)}` : ''}`,
          policyRuleText: isInfoNeeded
            ? req.pendingQuestion || 'Paused awaiting additional clarification from the requester.'
            : `Paused at "${waitingStep?.title ?? 'Approval Gate'}" pending human authorization under ${policyCode}.`,
          waitReason: isInfoNeeded
            ? `Clarification requested: "${req.pendingQuestion ?? 'Missing details'}"`
            : waitingStep?.decisionNote ||
              `Waiting on ${stuckAtLabel} inside ${waitingStep?.department ?? req.extracted.department} (SLA ${slaHours}h).`,
          hourlyImpactInr: req.extracted.priority === 'critical' ? 3400 : req.extracted.priority === 'high' ? 2200 : 1200,
          canLiveAct,
          steps: req.steps.map((s) => ({
            title: s.title,
            actor: s.activeApproverName || s.department,
            status:
              s.status === 'completed' || s.status === 'skipped_fasttrack'
                ? 'completed'
                : s.status === 'waiting_human' ||
                    s.status === 'escalated_backup' ||
                    s.status === 'info_requested'
                  ? 'stalled'
                  : 'pending',
            note: s.decisionNote || (s.status === 'completed' ? `${s.actualHoursSpent}h` : undefined),
          })),
        };
      });

    return liveCards.filter((card) => !dismissedIds.has(card.id));
  }, [requests, dismissedIds, anchorMs, approvers, queueDepthByApprover, activeRole]);

  const elapsedDeltaSec = Math.max(0, Math.floor((nowMs - anchorMs) / 1000));

  const enrichedCards = useMemo(() => {
    return allCards.map((card) => {
      const elapsedSeconds = card.baseElapsedSeconds + elapsedDeltaSec;
      const elapsedHours = elapsedSeconds / 3600;
      const pct = Math.min(100, Math.round((elapsedHours / Math.max(1, card.slaHours)) * 100));
      const urgency: 'healthy' | 'warning' | 'critical' =
        pct > 85 ? 'critical' : pct >= 50 ? 'warning' : 'healthy';
      return {
        ...card,
        elapsedSeconds,
        elapsedHours,
        slaPercent: pct,
        urgency,
      };
    });
  }, [allCards, elapsedDeltaSec]);

  const filteredCards = useMemo(() => {
    return enrichedCards.filter((card) => {
      if (filter === 'all') return true;
      if (filter === 'critical') return card.urgency === 'critical';
      return card.domainBucket === filter;
    });
  }, [enrichedCards, filter]);

  const totalWaiting = enrichedCards.length;
  const totalHoursLost = enrichedCards.reduce((sum, c) => sum + c.elapsedHours, 0);
  const totalDelayCost = Math.round(
    enrichedCards.reduce((sum, c) => sum + c.elapsedHours * c.hourlyImpactInr, 0)
  );
  const criticalCount = enrichedCards.filter((c) => c.urgency === 'critical').length;

  const handleNudge = (card: WaitingCardModel) => {
    onNotify(
      `Mock Slack reminder sent to Backup Approver (${card.backupApproverName}) for ${card.code}.`,
      'info'
    );
  };

  const handleDecision = async (card: WaitingCardModel, decision: 'approve' | 'reject') => {
    if (card.isLive && card.liveRequest && card.canLiveAct) {
      setBusyId(card.id);
      try {
        await onAction(
          card.liveRequest.id,
          decision,
          activeRole.actorName,
          `${decision === 'approve' ? 'Approved' : 'Rejected'} from Waiting Room.`
        );
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to update request.', 'info');
      } finally {
        setBusyId(null);
      }
      return;
    }

    if (card.isLive && !card.canLiveAct) {
      onNotify(
        `Sign-off for ${card.code} is assigned to ${card.stuckAtLabel}. Simulated preview cleared locally.`,
        'info'
      );
      setDismissedIds((prev) => new Set(prev).add(card.id));
      return;
    }
  };

  const handleResetSamples = () => {
    setDismissedIds(new Set());
    onNotify('Waiting Room queue refreshed.', 'info');
  };

  const reduceMotion = prefersReducedMotion();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              Waiting Room
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Queue
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Real-time operational queue highlighting wait timers, SLA risk, and stalled approvals.
          </p>
        </div>

        {dismissedIds.size > 0 && (
          <button
            type="button"
            onClick={handleResetSamples}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restore Cleared Cards ({dismissedIds.size})</span>
          </button>
        )}
      </div>

      {/* Top KPI Summary Strip */}
      <section
        aria-label="Waiting room metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Requests Waiting</span>
            <Activity className="h-4 w-4 text-blue-700" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalWaiting} <span className="text-xs font-medium text-slate-500">Active</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Hours Lost Today</span>
            <Clock className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {totalHoursLost.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-500">hrs</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Estimated Delay Cost</span>
            <IndianRupee className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatInr(totalDelayCost)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Productivity impact</p>
        </div>

        <div
          className={`rounded-xl border p-4 shadow-xs ${
            criticalCount > 0
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>At-Risk of SLA Breach</span>
            <AlertTriangle
              className={`h-4 w-4 ${criticalCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <p
              className={`font-mono text-2xl font-bold tabular-nums ${
                criticalCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {criticalCount}
            </p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                criticalCount > 0
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {criticalCount > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
              )}
              {criticalCount > 0 ? 'Critical' : 'All Healthy'}
            </span>
          </div>
        </div>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter waiting requests">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          Showing {filteredCards.length} of {enrichedCards.length} waiting request{enrichedCards.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Live Waiting Request Cards */}
      {filteredCards.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
          <p className="mt-2 text-sm font-semibold text-slate-900">
            No stalled requests in this view
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Switch filter pills or restore cleared demo cards to inspect the queue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <AnimatePresence initial={false}>
            {filteredCards.map((card) => {
              const isExpanded = expandedId === card.id;
              const isPolicyOpen = policyOpenId === card.id;
              const barColorClass =
                card.urgency === 'critical'
                  ? 'bg-rose-500'
                  : card.urgency === 'warning'
                    ? 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                    : 'bg-emerald-500';
              const cardSurfaceClass =
                card.urgency === 'critical'
                  ? 'border-rose-200 bg-rose-50/40'
                  : card.urgency === 'warning'
                    ? 'border-amber-200/90 bg-white'
                    : 'border-slate-200 bg-white';
              const DomainIcon =
                card.domainBucket === 'legal'
                  ? Scale
                  : card.domainBucket === 'it'
                    ? ShieldCheck
                    : IndianRupee;

              return (
                <motion.article
                  key={card.id}
                  layout={!reduceMotion}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
                  transition={{ duration: 0.22 }}
                  className={`rounded-2xl border p-5 shadow-xs transition-colors ${cardSurfaceClass}`}
                >
                  {/* Top Row: Code + Title + Timer */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {card.code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            card.isLive
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <DomainIcon className="h-3 w-3" />
                          {card.isLive ? 'Live' : 'Sample'}
                        </span>
                        {card.urgency === 'critical' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
                            SLA Critical
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold tracking-tight text-slate-900">
                        {card.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Requested by <span className="font-medium text-slate-700">{card.requester}</span>
                      </p>
                    </div>

                    <div className="shrink-0 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-right shadow-2xs">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Waiting
                      </div>
                      <div
                        className={`font-mono text-sm font-bold tabular-nums ${
                          card.urgency === 'critical'
                            ? 'text-rose-700'
                            : card.urgency === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {formatTimer(card.elapsedSeconds)}
                      </div>
                    </div>
                  </div>

                  {/* SLA Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-600">
                        {card.urgency === 'critical'
                          ? 'Bottlenecked / Critical'
                          : card.urgency === 'warning'
                            ? 'Approaching SLA Deadline'
                            : 'On Track'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-700">
                        {card.slaPercent}% of {card.slaHours}h SLA
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${barColorClass}`}
                        style={{ width: `${Math.max(4, card.slaPercent)}%` }}
                      />
                    </div>
                  </div>

                  {/* Stuck At Badge & Clickable Policy Trace Tag */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-800">
                      <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                      <span>
                        Waiting on <strong>{card.stuckAtLabel}</strong> ({card.queueDepth} in queue)
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => setPolicyOpenId(isPolicyOpen ? null : card.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50/70 px-2.5 py-1 font-mono text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100/80"
                    >
                      <span>{card.policyCode}</span>
                    </button>
                  </div>

                  {/* Policy Rule Popover (Inline) */}
                  <AnimatePresence>
                    {isPolicyOpen && (
                      <motion.div
                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-xs leading-relaxed text-blue-950">
                          <span className="font-semibold">Why paused: </span>
                          {card.policyRuleText}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Action Controls */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleNudge(card)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-50"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>Nudge / Escalate</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : card.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        <SearchCode className="h-3.5 w-3.5" />
                        <span>Inspect Wait</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === card.id}
                        onClick={() => handleDecision(card, 'approve')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === card.id}
                        onClick={() => handleDecision(card, 'reject')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Inspect Wait Timeline Drawer */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900">
                              Wait Diagnosis &amp; Step Timeline
                            </p>
                            {card.isLive && card.liveRequest && (
                              <button
                                type="button"
                                onClick={() => onOpenRequest(card.liveRequest!)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                              >
                                <span>Open Full Workflow</span>
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{card.waitReason}</p>

                          <ol className="mt-3 space-y-2.5 border-l border-slate-200 pl-3.5">
                            {card.steps.map((st, idx) => (
                              <li key={`${card.id}-st-${idx}`} className="relative flex items-start justify-between gap-3 text-xs">
                                <span
                                  className={`-left-[19px] top-1 absolute h-2.5 w-2.5 rounded-full border-2 border-white ${
                                    st.status === 'completed'
                                      ? 'bg-emerald-500'
                                      : st.status === 'stalled'
                                        ? 'bg-rose-500 animate-pulse'
                                        : 'bg-slate-300'
                                  }`}
                                />
                                <div>
                                  <p
                                    className={`font-medium ${
                                      st.status === 'stalled'
                                        ? 'text-rose-700 font-semibold'
                                        : 'text-slate-900'
                                    }`}
                                  >
                                    {st.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500">{st.actor}</p>
                                </div>
                                {st.note && (
                                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                    {st.note}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ol>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
