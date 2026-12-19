import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, TrendingDown } from 'lucide-react';
import type { ActiveRoleContext, ProcessMetrics } from '../shared/types';

interface InsightsViewProps {
  metrics: ProcessMetrics;
  activeRole: ActiveRoleContext;
  onApplyFix: (fixId: string) => Promise<void>;
}

export function InsightsView({ metrics, activeRole, onApplyFix }: InsightsViewProps) {
  const [simulateFixes, setSimulateFixes] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const handleApply = async (fixId: string) => {
    setApplyingId(fixId);
    try {
      await onApplyFix(fixId);
    } finally {
      setApplyingId(null);
    }
  };

  const projectedReductionHours = metrics.bottlenecks.reduce(
    (sum, b) => sum + b.estimatedHoursSavedPerRequest,
    0
  );
  const simulatedAvgHours = Math.max(
    6,
    Number((metrics.avgActualHours - projectedReductionHours * 0.45).toFixed(1))
  );
  const displayCurrentHours = simulateFixes ? simulatedAvgHours : metrics.avgActualHours;
  const maxStageHours = Math.max(
    1,
    ...metrics.stageMetrics.map((s) => Math.max(s.avgHours, s.slaHours))
  );
  const maxCompareHours = Math.max(1, metrics.avgBaselineHours, displayCurrentHours);

  return (
    <div className="space-y-6">
      {/* Before vs After Efficiency Comparison */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Before vs. After Approval Cycle Time
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Compares manual email-chain baseline against FlowLedger execution times across {metrics.totalRequests} requests.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSimulateFixes((prev) => !prev)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              simulateFixes
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <TrendingDown className="h-3.5 w-3.5" />
            <span>{simulateFixes ? 'Showing Projected Fixes' : 'Preview Fix Impact'}</span>
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-xs">
              <span className="font-medium text-slate-700">Legacy Manual Email Chain</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {metrics.avgBaselineHours}h avg ({(metrics.avgBaselineHours / 24).toFixed(1)} days)
              </span>
            </div>
            <div className="h-7 w-full overflow-hidden rounded-lg bg-slate-100">
              <div
                className="flex h-full items-center justify-end bg-slate-400 px-3 font-mono text-[11px] font-semibold text-white transition-all duration-300"
                style={{ width: `${(metrics.avgBaselineHours / maxCompareHours) * 100}%` }}
              >
                Baseline
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between text-xs">
              <span className="font-medium text-slate-900">
                {simulateFixes
                  ? 'FlowLedger + Suggested Bottleneck Fixes'
                  : 'Current FlowLedger Autonomous Workflow'}
              </span>
              <span className="font-mono font-semibold tabular-nums text-blue-700">
                {displayCurrentHours}h avg ({(displayCurrentHours / 24).toFixed(1)} days)
              </span>
            </div>
            <div className="h-7 w-full overflow-hidden rounded-lg bg-slate-100">
              <div
                className={`flex h-full items-center justify-end px-3 font-mono text-[11px] font-semibold text-white transition-all duration-300 ${
                  simulateFixes ? 'bg-emerald-700' : 'bg-blue-700'
                }`}
                style={{ width: `${Math.max(12, (displayCurrentHours / maxCompareHours) * 100)}%` }}
              >
                {simulateFixes
                  ? `${Math.round(((metrics.avgBaselineHours - displayCurrentHours) / metrics.avgBaselineHours) * 100)}% faster`
                  : `${metrics.timeSavedPercent}% faster`}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Flagged Bottlenecks */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Detected Delays & Suggested Improvements ({metrics.bottlenecks.length})
          </h2>
          <span className="text-xs text-slate-500">Process mining threshold: &gt; 1.35× SLA target</span>
        </div>

        {metrics.bottlenecks.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 text-sm text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            <span>No workflow stages are currently exceeding their SLA threshold.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {metrics.bottlenecks.map((b) => (
              <article
                key={b.stageTitle}
                className="flex h-full flex-col rounded-xl border border-amber-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {b.severity === 'critical' ? 'Critical Delay' : 'Delay Warning'} · {b.department}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-red-700">
                    {b.avgDwellHours}h avg / {b.slaTargetHours}h SLA ({b.delayFactor}x)
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900">{b.stageTitle}</h3>
                <div className="flex-1 space-y-2 text-xs leading-relaxed text-slate-700">
                  <p>
                    <strong className="font-semibold text-slate-900">Observed root cause:</strong>{' '}
                    {b.rootCause}
                  </p>
                  <p>
                    <strong className="font-semibold text-slate-900">Suggested improvement:</strong>{' '}
                    {b.suggestedImprovement}
                  </p>
                </div>
                <div className="mt-auto border-t border-slate-100 pt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 whitespace-nowrap">
                    <span className="tabular-nums">Affected: {b.affectedCount}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-700">
                      Est. {b.estimatedHoursSavedPerRequest}h saved/req
                    </span>
                  </div>

                  {b.fixApplied ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Applied ({b.fixPolicyId})</span>
                    </span>
                  ) : activeRole.mode === 'admin_auditor' ? (
                    <button
                      type="button"
                      disabled={applyingId === b.id}
                      onClick={() => handleApply(b.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      {applyingId === b.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>{b.fixActionLabel}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                      Admin / Auditor only
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Stage Dwell Time Table / Visual Bars */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Stage Dwell Time vs. SLA Target</h2>
          <p className="text-xs text-slate-500">
            Process-time visibility focuses on stages and policy design rather than personal rankings.
          </p>
        </div>

        <div className="divide-y divide-slate-100">
          {metrics.stageMetrics.map((row) => {
            const widthPct = Math.max(2, (row.avgHours / maxStageHours) * 100);
            const slaMarkerPct = Math.min(100, (row.slaHours / maxStageHours) * 100);
            return (
              <div key={row.stageTitle} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{row.stageTitle}</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="text-slate-500">{row.department}</span>
                    {row.isBottleneck && (
                      <>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span className="font-semibold text-red-700">Bottleneck</span>
                      </>
                    )}
                  </div>
                  <div className="font-mono tabular-nums text-slate-700">
                    {row.avgHours}h avg <span className="text-slate-400">/ {row.slaHours}h SLA</span>
                  </div>
                </div>

                <div className="relative mt-2.5 h-3 w-full rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      row.isBottleneck ? 'bg-red-600' : 'bg-blue-700'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                  <div
                    title={`SLA Target: ${row.slaHours}h`}
                    className="absolute -inset-y-0.5 w-1 -translate-x-1/2 rounded-sm bg-slate-900 ring-2 ring-white"
                    style={{ left: `${slaMarkerPct}%` }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{row.requestCount} execution(s) recorded</span>
                  <span>{row.escalationCount} backup escalation(s)</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
