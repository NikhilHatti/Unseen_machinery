import { Printer, X } from 'lucide-react';
import type { AppStatePayload, WorkflowRequest } from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import {
  AUDIT_ACTION_LABELS,
  formatTimestamp,
  PRIORITY_META,
  WORKFLOW_STATUS_META,
} from './formatters';

interface ComplianceReportModalProps {
  data: AppStatePayload;
  scopedRequest?: WorkflowRequest | null;
  activeRoleLabel: string;
  onClose: () => void;
}

export function ComplianceReportModal({
  data,
  scopedRequest,
  activeRoleLabel,
  onClose,
}: ComplianceReportModalProps) {
  const requests = scopedRequest ? [scopedRequest] : data.requests;
  const auditLogs = scopedRequest
    ? data.auditLogs.filter((l) => l.requestId === scopedRequest.id)
    : data.auditLogs.slice(0, 25);

  const generatedAt = new Date().toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="print-report-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Audit Compliance Summary Report"
    >
      <div className="print-report-sheet w-full max-w-4xl rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Chrome (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 print:hidden">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {scopedRequest
                ? `Compliance Report · ${scopedRequest.code}`
                : 'Audit Compliance Summary Report'}
            </h2>
            <p className="text-xs text-slate-500">
              Print-ready governance snapshot with human authorization attestations and policy citations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close compliance report"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="space-y-6 p-6 sm:p-8 text-slate-900">
          {/* Report Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-4">
            <div>
              <div className="font-mono text-xs font-semibold uppercase tracking-wide text-slate-500">
                FlowLedger Governance Record
              </div>
              <h3 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                {scopedRequest
                  ? `Workflow Compliance Summary: ${scopedRequest.code}`
                  : 'Autonomous Workflow & Audit Compliance Report'}
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Prepared for internal audit and human-oversight review · Generated {generatedAt} · Role scope: {activeRoleLabel}
              </p>
            </div>
            <div className="text-right font-mono text-xs text-slate-600 tabular-nums">
              <div>Requests Included: {requests.length}</div>
              <div>Audit Records: {auditLogs.length}</div>
              <div>Applied Fixes: {data.appliedFixIds.length}</div>
            </div>
          </div>

          {/* Executive Metrics (for full report) */}
          {!scopedRequest && (
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">Cycle Time Saved</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {data.metrics.timeSavedPercent}%
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {data.metrics.avgActualHours}h vs {data.metrics.avgBaselineHours}h baseline
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">Avg Clarification Loops</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {data.metrics.avgLoopsPerRequest}
                </div>
                <div className="text-[11px] text-slate-500">Target ≤ 1.0</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">Backup Escalations</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {data.metrics.backupEscalationCount}
                </div>
                <div className="text-[11px] text-slate-500">Routed via POL-DEL-06</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-[11px] text-slate-500">Open Bottlenecks</div>
                <div className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {data.metrics.bottlenecks.length}
                </div>
                <div className="text-[11px] text-slate-500">
                  {data.metrics.fastTrackedCount} fast-tracked
                </div>
              </div>
            </section>
          )}

          {/* Active Policy Thresholds */}
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Active Policy Thresholds & Governance Rules
            </h4>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-600">
                  <th className="px-2.5 py-2 font-medium">Policy ID</th>
                  <th className="px-2.5 py-2 font-medium">Rule Title</th>
                  <th className="px-2.5 py-2 font-medium">Active Limit / SLA</th>
                  <th className="px-2.5 py-2 font-medium">Automated Effect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.policies.map((pol) => (
                  <tr key={pol.id}>
                    <td className="px-2.5 py-2 font-mono font-semibold whitespace-nowrap">
                      {pol.id}
                    </td>
                    <td className="px-2.5 py-2 font-medium">{pol.title}</td>
                    <td className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap">
                      {pol.thresholdAmountInr ? formatInr(pol.thresholdAmountInr) : ''}
                      {pol.thresholdAmountInr && pol.slaHoursDefault ? ' · ' : ''}
                      {pol.slaHoursDefault ? `${pol.slaHoursDefault}h SLA` : ''}
                      {!pol.thresholdAmountInr && !pol.slaHoursDefault ? 'Mandatory gate' : ''}
                    </td>
                    <td className="px-2.5 py-2 text-slate-700">{pol.actionSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Human Authorization Attestation Matrix */}
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Human Authorization & Escalation Attestation Matrix
            </h4>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-600">
                  <th className="px-2.5 py-2 font-medium">Code</th>
                  <th className="px-2.5 py-2 font-medium">Request / Value</th>
                  <th className="px-2.5 py-2 font-medium">Status</th>
                  <th className="px-2.5 py-2 font-medium">Human Gates & Approvers</th>
                  <th className="px-2.5 py-2 font-medium text-right">Loops</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {requests.map((wf) => {
                  const humanSteps = wf.steps.filter(
                    (s) => s.type === 'human_approval' && s.status !== 'skipped_fasttrack'
                  );
                  const skippedSteps = wf.steps.filter((s) => s.status === 'skipped_fasttrack');
                  return (
                    <tr key={wf.id}>
                      <td className="px-2.5 py-2.5 align-top font-mono font-semibold whitespace-nowrap">
                        {wf.code}
                      </td>
                      <td className="px-2.5 py-2.5 align-top">
                        <div className="font-medium text-slate-900">{wf.extracted.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {wf.extracted.requestorName} · {wf.extracted.department} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatInr(wf.extracted.estimatedCostInr)}
                          </span>{' '}
                          · {PRIORITY_META[wf.extracted.priority].label}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 align-top whitespace-nowrap">
                        {WORKFLOW_STATUS_META[wf.status].label}
                      </td>
                      <td className="px-2.5 py-2.5 align-top space-y-0.5 text-[11px]">
                        {humanSteps.map((s) => (
                          <div key={s.id}>
                            <span className="font-medium text-slate-900">{s.title}:</span>{' '}
                            {s.activeApproverName}
                            {s.usedBackup ? ' [Backup 2]' : ''} ({s.status.replace('_', ' ')} ·{' '}
                            <span className="font-mono tabular-nums">
                              {s.actualHoursSpent}h/{s.slaHours}h
                            </span>
                            )
                          </div>
                        ))}
                        {skippedSteps.map((s) => (
                          <div key={s.id} className="text-slate-500">
                            Fast-track skipped: {s.title} ({s.policyCitations.join(', ')})
                          </div>
                        ))}
                      </td>
                      <td className="px-2.5 py-2.5 align-top text-right font-mono tabular-nums">
                        {wf.clarificationLoops}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Detected Bottlenecks Summary */}
          {!scopedRequest && data.metrics.bottlenecks.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-900">
                Process Mining Bottleneck Findings
              </h4>
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs">
                {data.metrics.bottlenecks.map((b) => (
                  <li key={b.id} className="px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span>
                        {b.stageTitle} ({b.department})
                      </span>
                      <span className="font-mono tabular-nums">
                        {b.avgDwellHours}h avg / {b.slaTargetHours}h SLA ({b.delayFactor}x)
                        {b.fixApplied ? ' · Fix Applied' : ''}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{b.suggestedImprovement}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Explainable Audit Trail */}
          <section className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              Audit Log Extract ({auditLogs.length} entries)
            </h4>
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-600">
                  <th className="px-2 py-1.5 font-medium">Timestamp</th>
                  <th className="px-2 py-1.5 font-medium">Event</th>
                  <th className="px-2 py-1.5 font-medium">Actor</th>
                  <th className="px-2 py-1.5 font-medium">Policy</th>
                  <th className="px-2 py-1.5 font-medium">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {auditLogs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-2 py-1.5 align-top font-mono tabular-nums whitespace-nowrap text-slate-500">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="px-2 py-1.5 align-top font-medium whitespace-nowrap">
                      {AUDIT_ACTION_LABELS[entry.action]}
                    </td>
                    <td className="px-2 py-1.5 align-top whitespace-nowrap">{entry.actorName}</td>
                    <td className="px-2 py-1.5 align-top font-mono whitespace-nowrap">
                      {entry.policyId || '—'}
                    </td>
                    <td className="px-2 py-1.5 align-top text-slate-700">{entry.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="border-t border-slate-200 pt-3 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
            <span>FlowLedger · Synthetic dataset (@example.com) — no personal data stored.</span>
            <span>Financial and sensitive steps enforce human sign-off.</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
