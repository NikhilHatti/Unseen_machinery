import { useEffect, useRef, useState } from 'react';
import type { ProcessMetrics } from '../shared/types';
import { animateCount } from './motion';

function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [display, setDisplay] = useState(value);
  const stateRef = useRef({ value });

  useEffect(() => {
    const previous = stateRef.current.value;
    animateCount(stateRef.current, previous, value, setDisplay);
  }, [value]);

  return (
    <>
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('en-IN')}
    </>
  );
}

interface CommandCenterHeaderProps {
  metrics: ProcessMetrics;
  subtitle?: string;
  greetingName?: string;
}

export function CommandCenterHeader({
  metrics,
  subtitle = 'Keep every request visible, every approval explainable, and every bottleneck actionable.',
  greetingName = 'KaryaSetu',
}: CommandCenterHeaderProps) {
  const approvalRate =
    metrics.totalRequests > 0
      ? Math.round((metrics.approvedCount / metrics.totalRequests) * 100)
      : 0;
  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <>
      {/* Command Center Hero Banner & Workflow Health Gauge */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
          <div
            aria-hidden="true"
            className="absolute -right-16 -top-20 h-52 w-52 rounded-full bg-blue-50"
          />
          <div className="relative">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              KaryaSetu command center
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Good Morning, {greetingName}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
              {subtitle}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                {todayLabel}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5">
                {metrics.activeCount} active workflows
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <div className="text-xs font-medium text-slate-500">Workflow health</div>
            <div className="mt-1 text-sm font-semibold text-slate-900">Approval rate</div>
            <div className="mt-3 text-xs text-slate-500">
              {metrics.approvedCount} of {metrics.totalRequests} closed
            </div>
          </div>
          <div
            role="img"
            aria-label={`${approvalRate}% approval rate`}
            className="relative h-28 w-28 shrink-0 rounded-full p-3"
            style={{
              background: `conic-gradient(#0078D4 0 ${approvalRate}%, #F9F9F9 ${approvalRate}% 100%)`,
            }}
          >
            <div className="flex h-full w-full items-center justify-center rounded-full bg-white">
              <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {approvalRate}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section
        aria-label="Operational metrics"
        className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
          <div className="text-xs font-medium text-slate-500">Approval Time Saved</div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.timeSavedPercent} />%
            </span>
            <span className="font-mono text-xs tabular-nums text-emerald-700">
              {metrics.totalHoursSaved.toLocaleString('en-IN')}h saved
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {metrics.avgActualHours}h avg vs. {metrics.avgBaselineHours}h manual baseline
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
          <div className="text-xs font-medium text-slate-500">Active Workflows</div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.activeCount} />
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              / {metrics.totalRequests} total
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {metrics.infoNeededCount} waiting info · {metrics.approvedCount} approved
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
          <div className="text-xs font-medium text-slate-500">Avg Clarification Loops</div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              <CountUp value={metrics.avgLoopsPerRequest} decimals={2} />
            </span>
            <span className="text-xs text-emerald-700">Target ≤ 1.0</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {metrics.fastTrackedCount} fast-tracked · {metrics.backupEscalationCount} backup routed
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
          <div className="text-xs font-medium text-slate-500">Flagged Bottlenecks</div>
          <div className="mt-2 flex flex-wrap items-baseline gap-2">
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
          <div className="mt-2 text-xs text-slate-500">
            {metrics.bottlenecks.length > 0
              ? 'Stages exceeding SLA threshold'
              : 'All stages operating within SLA'}
          </div>
        </div>
      </section>
    </>
  );
}
