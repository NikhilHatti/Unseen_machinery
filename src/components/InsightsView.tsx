import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import { AlertTriangle, CheckCircle2, Loader2, TrendingDown } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  PolicyThresholds,
  ProcessMetrics,
  VendorRecord,
  WorkflowRequest,
} from '../shared/types';
import { replayPolicyThresholds } from '../shared/workflowEngine';
import { runShadowSimulation } from '../shared/shadowSimulation';
import { animateEntrance, prefersReducedMotion } from './motion';

interface InsightsViewProps {
  metrics: ProcessMetrics;
  requests: WorkflowRequest[];
  policies: PolicyRule[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  approvers: ApproverProfile[];
  activeRole: ActiveRoleContext;
  onApplyFix: (fixId: string) => Promise<void>;
  onCommitThresholds: (thresholds: PolicyThresholds) => Promise<void>;
}

export function InsightsView({
  metrics,
  requests,
  policies,
  budgets,
  vendors,
  approvers,
  activeRole,
  onApplyFix,
  onCommitThresholds,
}: InsightsViewProps) {
  const [simulateFixes, setSimulateFixes] = useState(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [committingThresholds, setCommittingThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<PolicyThresholds>(() => ({
    deptCap: policies.find((policy) => policy.id === 'POL-FIN-02')?.thresholdAmountInr ?? 50_000,
    executiveCap:
      policies.find((policy) => policy.id === 'POL-FIN-03')?.thresholdAmountInr ?? 250_000,
    fastTrackLimit:
      policies.find((policy) => policy.id === 'POL-PRI-07')?.thresholdAmountInr ?? 25_000,
  }));
  const comparisonChartRef = useRef<HTMLDivElement>(null);
  const stageChartRef = useRef<HTMLDivElement>(null);
  const bottleneckCardsRef = useRef<HTMLDivElement>(null);
  const whatIf = useMemo(
    () =>
      replayPolicyThresholds(
        requests,
        policies,
        budgets,
        vendors,
        approvers,
        thresholds
      ),
    [requests, policies, budgets, vendors, approvers, thresholds]
  );

  const handleApply = async (fixId: string) => {
    setApplyingId(fixId);
    try {
      await onApplyFix(fixId);
    } finally {
      setApplyingId(null);
    }
  };

  const handleCommit = async () => {
    setCommittingThresholds(true);
    try {
      await onCommitThresholds(thresholds);
    } finally {
      setCommittingThresholds(false);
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
  const comparisonData = [
    { name: 'Legacy Baseline', hours: metrics.avgBaselineHours, fill: '#8A8A8A' },
    {
      name: 'Current KaryaSetu',
      hours: metrics.avgActualHours,
      fill: '#0078D4',
    },
    {
      name: 'Projected Fixes',
      hours: simulatedAvgHours,
      fill: simulateFixes ? '#067647' : '#A6F4C5',
    },
  ];
  const stageData = metrics.stageMetrics.map((row) => ({
    stage: row.stageTitle,
    avgHours: row.avgHours,
    slaHours: row.slaHours,
  }));
  const averageSlaHours =
    metrics.stageMetrics.length > 0
      ? Number(
          (
            metrics.stageMetrics.reduce((sum, row) => sum + row.slaHours, 0) /
            metrics.stageMetrics.length
          ).toFixed(1)
        )
      : 0;

  useEffect(() => {
    const cards = bottleneckCardsRef.current?.querySelectorAll('article');
    if (cards) animateEntrance(cards, { duration: 280 });
  }, [metrics.bottlenecks]);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const charts = [comparisonChartRef.current, stageChartRef.current].filter(
      (chart): chart is HTMLDivElement => Boolean(chart)
    );
    const bars = charts.flatMap((chart) =>
      Array.from(chart.querySelectorAll('.recharts-bar-rectangle'))
    );
    const reference = stageChartRef.current?.querySelector('.sla-reference');
    const barAnimation = animate(bars, {
      scaleX: [0, 1],
      transformOrigin: 'left center',
      duration: 380,
      delay: stagger(35),
      ease: 'outCubic',
    });
    const referenceAnimation = reference
      ? animate(reference, {
          opacity: [0, 1],
          translateX: [-8, 0],
          duration: 340,
          ease: 'outCubic',
        })
      : null;
    return () => {
      barAnimation.revert();
      referenceAnimation?.revert();
    };
  }, [simulateFixes, metrics.stageMetrics]);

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
              Compares manual email-chain baseline against KaryaSetu execution times across {metrics.totalRequests} requests.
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

        <div ref={comparisonChartRef} className="mt-5 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={comparisonData}
              layout="vertical"
              margin={{ top: 4, right: 18, bottom: 4, left: 8 }}
            >
              <CartesianGrid horizontal={false} stroke="#E5E5E5" />
              <XAxis
                type="number"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#8A8A8A', fontSize: 11 }}
                unit="h"
              />
              <YAxis
                type="category"
                dataKey="name"
                axisLine={false}
                tickLine={false}
                width={126}
                tick={{ fill: '#616161', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: '#F3F3F3' }}
                formatter={(value) => [`${Number(value)}h`, 'Cycle time']}
                contentStyle={{
                  borderRadius: 8,
                  borderColor: '#E5E5E5',
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="hours"
                radius={[0, 5, 5, 0]}
                isAnimationActive={!prefersReducedMotion()}
              >
                {comparisonData.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Policy What-If Simulator */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Policy What-If Simulator</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Replay every existing workflow against counterfactual policy thresholds in real time.
            </p>
          </div>
          {activeRole.mode === 'admin_auditor' && (
            <button
              type="button"
              onClick={handleCommit}
              disabled={committingThresholds}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {committingThresholds ? 'Committing...' : 'Commit Thresholds'}
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {([
            ['deptCap', 'POL-FIN-02 · Department cap', 50_000, 1_000_000],
            ['executiveCap', 'POL-FIN-03 · Executive cap', 250_000, 2_500_000],
            ['fastTrackLimit', 'POL-PRI-07 · Fast-track limit', 25_000, 250_000],
          ] as const).map(([key, label, min, max]) => (
            <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`what-if-${key}`} className="text-xs font-semibold text-slate-900">
                  {label}
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-blue-700">
                  ₹{(thresholds[key] ?? min).toLocaleString('en-IN')}
                </span>
              </div>
              <input
                id={`what-if-${key}`}
                type="range"
                min={min}
                max={max}
                step={5_000}
                value={thresholds[key] ?? min}
                onChange={(event) =>
                  setThresholds((previous) => ({
                    ...previous,
                    [key]: Number(event.target.value),
                  }))
                }
                className="mt-3 w-full accent-blue-700"
              />
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Executive gates dropped</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
              {whatIf.executiveDropped}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Fast-tracked</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
              {whatIf.fastTracked}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Net hours saved</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700">
              {whatIf.netHoursSaved}h
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-[11px] text-slate-500">Bottlenecks</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
              {whatIf.currentBottleneckCount} → {whatIf.simulatedBottleneckCount}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {whatIf.changedRequests.length === 0 ? (
            <div className="col-span-full rounded-lg border border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-500">
              No workflow paths change at these thresholds.
            </div>
          ) : (
            whatIf.changedRequests.map((change) => (
              <article key={change.code} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-slate-900">{change.code}</span>
                    <span className="ml-2 text-xs text-slate-500">{change.title}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-700">
                    {change.hoursSaved}h saved
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-md bg-slate-50 p-2.5">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">Current path</div>
                    <div className="mt-1 text-[11px] leading-relaxed text-slate-700">
                      {change.currentPath.join(' → ')}
                    </div>
                  </div>
                  <div className="rounded-md bg-blue-50 p-2.5">
                    <div className="text-[10px] font-semibold uppercase text-blue-700">Simulated path</div>
                    <div className="mt-1 text-[11px] leading-relaxed text-slate-700">
                      {change.simulatedPath.join(' → ')}
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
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
          <div ref={bottleneckCardsRef} className="grid grid-cols-1 gap-4 xl:grid-cols-2">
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

        <div ref={stageChartRef} className="p-5">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stageData}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
              >
                <CartesianGrid horizontal={false} stroke="#E5E5E5" />
                <XAxis
                  type="number"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#8A8A8A', fontSize: 11 }}
                  unit="h"
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  axisLine={false}
                  tickLine={false}
                  width={132}
                  tick={{ fill: '#616161', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: '#F3F3F3' }}
                  formatter={(value) => [`${Number(value)}h`, '']}
                  contentStyle={{
                    borderRadius: 8,
                    borderColor: '#E5E5E5',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="avgHours"
                  name="Stage Dwell"
                  fill="#0078D4"
                  radius={[0, 5, 5, 0]}
                  isAnimationActive={!prefersReducedMotion()}
                />
                <Bar
                  dataKey="slaHours"
                  name="SLA Target"
                  fill="#E5E5E5"
                  radius={[0, 5, 5, 0]}
                  isAnimationActive={!prefersReducedMotion()}
                />
                <ReferenceLine
                  x={averageSlaHours}
                  className="sla-reference"
                  stroke="#1F1F1F"
                  strokeDasharray="4 4"
                  label={{
                    value: `Avg SLA ${averageSlaHours}h`,
                    position: 'insideTopRight',
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] text-slate-500 sm:grid-cols-2">
            {metrics.stageMetrics.map((row) => (
              <div key={row.stageTitle} className="flex items-center justify-between gap-2">
                <span>{row.stageTitle}</span>
                <span className="font-mono tabular-nums">
                  {row.requestCount} execution(s) · {row.escalationCount} backup
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Predicted vs. Actual Wait Time */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Predicted vs. Actual Wait Time
          </h2>
          <p className="text-xs text-slate-500">
            How closely pre-flight estimates matched real approval wait times
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">Request</th>
                <th className="py-2.5 pr-4">Step</th>
                <th className="py-2.5 pr-4 text-right">Predicted</th>
                <th className="py-2.5 pr-4 text-right">Actual</th>
                <th className="py-2.5 text-right">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests
                .slice(0, 5)
                .flatMap((req) => {
                  const sim =
                    req.shadowSimulation ??
                    runShadowSimulation(
                      req.extracted,
                      req.steps,
                      policies,
                      vendors,
                      approvers
                    );
                  const predMap = new Map(
                    sim.stepPredictions.map((p) => [p.stepId, p.predictedWaitHours])
                  );
                  return req.steps
                    .filter((s) => s.type === 'human_approval' && s.status !== 'skipped_fasttrack')
                    .slice(0, 1)
                    .map((step) => {
                      const predicted =
                        step.predictedWaitHours ?? predMap.get(step.id) ?? step.slaHours;
                      const actual = step.actualHoursSpent;
                      const diff = Math.round((actual - predicted) * 10) / 10;
                      const label =
                        diff > 2 ? 'Slower' : diff < -2 ? 'Faster' : 'On track';
                      return (
                        <tr key={`${req.id}-${step.id}`} className="text-slate-700">
                          <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">
                            {req.code}
                          </td>
                          <td className="py-2.5 pr-4 font-medium text-slate-900">
                            {step.title}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {predicted}h
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {actual}h
                          </td>
                          <td className="py-2.5 text-right">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                diff > 2
                                  ? 'bg-red-50 text-red-700'
                                  : diff < -2
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {label}
                            </span>
                          </td>
                        </tr>
                      );
                    });
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
