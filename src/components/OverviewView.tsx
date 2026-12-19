import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import type { AppStatePayload, WorkflowRequest } from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import {
  AUDIT_ACTION_LABELS,
  formatTimestamp,
  PRIORITY_META,
  WORKFLOW_STATUS_META,
} from './formatters';
import type { NavSection } from './Sidebar';
import { animateCount, animateDelta, animateEntrance } from './motion';
import { useI18n } from '../i18n';

interface OverviewViewProps {
  data: AppStatePayload;
  onOpenRequest: (request: WorkflowRequest) => void;
  onNavigate: (section: NavSection) => void;
}

function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [display, setDisplay] = useState(value);
  const stateRef = useRef({ value });

  useEffect(() => {
    const previous = stateRef.current.value;
    animateCount(stateRef.current, previous, value, setDisplay);
  }, [value]);

  return <>{decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('en-IN')}</>;
}

export function OverviewView({ data, onOpenRequest, onNavigate }: OverviewViewProps) {
  const { workflowStatus } = useI18n();
  const { metrics, requests, auditLogs, notifications } = data;
  const topBottleneck = metrics.bottlenecks[0];
  const queuePreview = requests.slice(0, 5);
  const recentAudit = auditLogs.slice(0, 6);
  const queueBodyRef = useRef<HTMLTableSectionElement>(null);
  const deltaRef = useRef<HTMLSpanElement>(null);
  const previousApprovedRef = useRef(metrics.approvedCount);
  const previousFixCountRef = useRef(data.appliedFixIds.length);
  const [deltaText, setDeltaText] = useState<string | null>(null);

  useEffect(() => {
    const rows = queueBodyRef.current?.querySelectorAll('tr');
    if (rows) animateEntrance(rows, { duration: 320 });
  }, [requests]);

  useEffect(() => {
    if (metrics.approvedCount > previousApprovedRef.current) {
      setDeltaText(`+${metrics.approvedCount - previousApprovedRef.current} approved`);
    } else if (data.appliedFixIds.length > previousFixCountRef.current) {
      setDeltaText('Fix applied');
    }
    previousApprovedRef.current = metrics.approvedCount;
    previousFixCountRef.current = data.appliedFixIds.length;
  }, [metrics.approvedCount, data.appliedFixIds.length]);

  useEffect(() => {
    if (!deltaText) return;
    const frame = window.requestAnimationFrame(() => {
      if (deltaRef.current) animateDelta(deltaRef.current);
    });
    const timeout = window.setTimeout(() => setDeltaText(null), 900);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [deltaText]);

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <section aria-label="Operational metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Approval Time Saved</div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.timeSavedPercent} />%
            </span>
            <span className="font-mono text-xs tabular-nums text-emerald-700">
              {metrics.totalHoursSaved.toLocaleString('en-IN')}h saved
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.avgActualHours}h avg vs. {metrics.avgBaselineHours}h manual baseline
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Active Workflows</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.activeCount} />
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              / {metrics.totalRequests} total
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.infoNeededCount} waiting info · {metrics.approvedCount} approved
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Avg Clarification Loops</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.avgLoopsPerRequest} decimals={1} />
            </span>
            <span className="text-xs text-emerald-700">Target ≤ 1.0</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {metrics.fastTrackedCount} fast-tracked · {metrics.backupEscalationCount} backup routed
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Flagged Bottlenecks</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-semibold tabular-nums ${
                metrics.bottlenecks.length > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              <CountUp value={metrics.bottlenecks.length} />
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              {metrics.acknowledgementCount} notices sent
            </span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {metrics.bottlenecks.length > 0
              ? 'Stages exceeding SLA threshold'
              : 'All stages operating within SLA'}
          </div>
        </div>
        {deltaText && (
          <span
            ref={deltaRef}
            role="status"
            className="pointer-events-none fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-lg"
          >
            {deltaText}
          </span>
        )}
      </section>

      {/* Primary Bottleneck Callout */}
      {topBottleneck && (
        <section
          aria-label="Detected bottleneck alert"
          className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-5 md:flex-row md:items-center md:justify-between"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Bottleneck detected · {topBottleneck.department}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              {topBottleneck.stageTitle} averages{' '}
              <span className="font-mono tabular-nums">{topBottleneck.avgDwellHours}h</span> vs{' '}
              <span className="font-mono tabular-nums">{topBottleneck.slaTargetHours}h</span> SLA (
              {topBottleneck.delayFactor}x delay)
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
              Suggested improvement: {topBottleneck.suggestedImprovement}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('insights')}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-50 whitespace-nowrap shrink-0 self-start md:self-center"
          >
            <span>View Bottlenecks</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* Priority Queue + Recent Audit */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-xl border border-slate-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Priority Execution Queue</h2>
              <p className="text-xs text-slate-500">
                Critical and time-sensitive requests ranked first with live holder visibility.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('workflows')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Request</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Current Holder</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody ref={queueBodyRef} className="divide-y divide-slate-100">
                {queuePreview.map((wf) => {
                  const waitingStep = wf.steps.find(
                    (s) => s.status === 'waiting_human' || s.status === 'info_requested'
                  );
                  const priorityMeta = PRIORITY_META[wf.extracted.priority];
                  const statusMeta = WORKFLOW_STATUS_META[wf.status];
                  return (
                    <tr
                      key={wf.id}
                      role="button"
                      tabIndex={0}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                      onClick={() => onOpenRequest(wf)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onOpenRequest(wf);
                        }
                      }}
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900 line-clamp-1">
                          {wf.extracted.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{wf.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{wf.extracted.department}</span>
                          {wf.isFastTracked && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700">Fast-track</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`text-xs ${priorityMeta.colorClass}`}>
                          {priorityMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`text-xs ${statusMeta.colorClass}`}>
                          {workflowStatus(wf.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {waitingStep ? (
                          <span>
                            {waitingStep.activeApproverName}
                            {waitingStep.usedBackup ? ' (Backup)' : ''}
                          </span>
                        ) : wf.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Done</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                        {formatInr(wf.extracted.estimatedCostInr)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Audit Feed */}
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Audit Events</h2>
              <p className="text-xs text-slate-500">
                Explainable decisions & {notifications.length} sent notices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit_logs')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Audit Log
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {recentAudit.map((entry) => (
              <li key={entry.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {AUDIT_ACTION_LABELS[entry.action]}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {formatTimestamp(entry.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                  {entry.explanation}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span>{entry.actorName}</span>
                  {entry.policyId && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">{entry.policyId}</span>
                    </>
                  )}
                  {entry.durationHours !== undefined && entry.durationHours > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 font-mono tabular-nums">
                        <Clock className="h-3 w-3" />
                        {entry.durationHours}h
                      </span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
