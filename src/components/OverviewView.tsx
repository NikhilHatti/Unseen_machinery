import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppStatePayload, WorkflowRequest, WorkflowStatus } from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import type { NavSection } from './Sidebar';
import { animateCount, animateDelta, animateEntrance } from './motion';

interface OverviewViewProps {
  data: AppStatePayload;
  onOpenRequest?: (request: WorkflowRequest) => void;
  onNavigate: (section: NavSection) => void;
}

const STATUS_COLORS = {
  Pending: '#f59e0b',
  'In Review': '#3b82f6',
  Approved: '#10b981',
  Rejected: '#ef4444',
} as const;

type StatusBucket = keyof typeof STATUS_COLORS;

function mapStatusBucket(status: WorkflowStatus): StatusBucket {
  if (status === 'in_review') return 'In Review';
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  return 'Pending';
}

function formatCompactInr(value: number): string {
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }
  if (value >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${value}`;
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

export function OverviewView({ data, onNavigate }: OverviewViewProps) {
  const { metrics, requests } = data;
  const topBottleneck = metrics.bottlenecks[0];
  const deltaRef = useRef<HTMLSpanElement>(null);
  const previousApprovedRef = useRef(metrics.approvedCount);
  const previousFixCountRef = useRef(data.appliedFixIds.length);
  const [deltaText, setDeltaText] = useState<string | null>(null);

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

  const priorityOrder: Array<{ key: WorkflowRequest['extracted']['priority']; label: string }> = [
    { key: 'critical', label: 'Critical' },
    { key: 'high', label: 'High' },
    { key: 'normal', label: 'Normal' },
    { key: 'low', label: 'Low' },
  ];

  const priorityChartData = priorityOrder
    .filter(({ key }) => key !== 'low' || requests.some((r) => r.extracted.priority === 'low'))
    .map(({ key, label }) => {
      const matching = requests.filter((r) => r.extracted.priority === key);
      const counts: Record<StatusBucket, number> = {
        Pending: 0,
        'In Review': 0,
        Approved: 0,
        Rejected: 0,
      };
      for (const req of matching) {
        counts[mapStatusBucket(req.status)] += 1;
      }
      return {
        priority: label,
        ...counts,
      };
    });

  const statusTotals: Record<StatusBucket, number> = {
    Pending: 0,
    'In Review': 0,
    Approved: 0,
    Rejected: 0,
  };
  for (const req of requests) {
    statusTotals[mapStatusBucket(req.status)] += 1;
  }

  const statusChartData = (Object.keys(STATUS_COLORS) as StatusBucket[])
    .map((name) => ({
      name,
      value: statusTotals[name],
      color: STATUS_COLORS[name],
    }))
    .filter((item) => item.value > 0);

  const approvalTrendData = [...requests]
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .map((req) => {
      const actualHours = Number(
        req.steps.reduce((sum, step) => sum + (step.actualHoursSpent || 0), 0).toFixed(1)
      );
      return {
        code: req.code.replace('WF-2026-', '#'),
        title: req.extracted.title,
        'Actual Time (h)': actualHours,
        'Manual Baseline (h)': req.baselineManualHours,
      };
    });

  const departmentMap = new Map<string, number>();
  for (const req of requests) {
    const dept = req.extracted.department || 'Unassigned';
    const cost = req.extracted.estimatedCostInr ?? 0;
    departmentMap.set(dept, (departmentMap.get(dept) ?? 0) + cost);
  }
  const departmentSpendData = Array.from(departmentMap.entries())
    .map(([department, amountInr]) => ({
      department,
      amountInr,
    }))
    .sort((a, b) => b.amountInr - a.amountInr);

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Two-column layout: Left KPI column (~26%) + Right 2x2 Charts (~74%) */}
      <div className="grid w-full min-w-0 grid-cols-1 gap-5 lg:grid-cols-[clamp(240px,26%,340px)_minmax(0,1fr)] lg:items-stretch">
        {/* Left Column: 4 Vertically Stacked KPI Cards */}
        <section
          aria-label="Operational metrics"
          className="grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:h-full lg:grid-cols-1 lg:grid-rows-4"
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

        {/* Right Column: 2x2 Request Analytics Charts */}
        <section className="flex w-full min-w-0 flex-col rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900">Request Analytics</h2>
              <p className="text-xs text-slate-500">
                Visual breakdown of workload priority, status distribution, approval cycle times, and department spend.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('workflows')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View All Workflows
            </button>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {/* 1. Stacked Horizontal Bar Chart - Requests by Priority */}
            <div className="flex min-w-0 flex-col rounded-lg border border-slate-100 bg-slate-50/50 p-5 transition-all duration-200 hover:border-slate-200 hover:bg-slate-50 hover:shadow-sm">
              <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Requests by Priority & Status</h3>
              <p className="text-xs text-slate-500">Stacked by Pending, In Review, Approved & Rejected</p>
            </div>
            <div className="h-[clamp(235px,27vh,300px)] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={priorityChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="priority"
                    width={64}
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar dataKey="Pending" stackId="status" fill={STATUS_COLORS.Pending} />
                  <Bar dataKey="In Review" stackId="status" fill={STATUS_COLORS['In Review']} />
                  <Bar dataKey="Approved" stackId="status" fill={STATUS_COLORS.Approved} />
                  <Bar dataKey="Rejected" stackId="status" fill={STATUS_COLORS.Rejected} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 2. Donut Chart - Request Status Distribution */}
          <div className="flex min-w-0 flex-col rounded-lg border border-slate-100 bg-slate-50/50 p-5 transition-all duration-200 hover:border-slate-200 hover:bg-slate-50 hover:shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Request Status Distribution</h3>
              <p className="text-xs text-slate-500">Share of Pending, In Review, Approved & Rejected requests</p>
            </div>
            <div className="relative h-[clamp(235px,27vh,300px)] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {statusChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 top-[46%] -translate-y-1/2 text-center">
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {requests.length}
                </div>
                <div className="text-[11px] font-medium text-slate-500">Requests</div>
              </div>
            </div>
          </div>

          {/* 3. Line Chart - Approval Time Trends */}
          <div className="flex min-w-0 flex-col rounded-lg border border-slate-100 bg-slate-50/50 p-5 transition-all duration-200 hover:border-slate-200 hover:bg-slate-50 hover:shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Approval Time Trends</h3>
              <p className="text-xs text-slate-500">Actual workflow hours vs. manual baseline across requests</p>
            </div>
            <div className="h-[clamp(235px,27vh,300px)] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={approvalTrendData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="code"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Line
                    type="monotone"
                    dataKey="Manual Baseline (h)"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3, fill: '#94a3b8' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Actual Time (h)"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#2563eb' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4. Bar Chart - Request Amount by Department */}
          <div className="flex min-w-0 flex-col rounded-lg border border-slate-100 bg-slate-50/50 p-5 transition-all duration-200 hover:border-slate-200 hover:bg-slate-50 hover:shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Request Amount by Department</h3>
              <p className="text-xs text-slate-500">Total requested expenditure in INR across departments</p>
            </div>
            <div className="h-[clamp(235px,27vh,300px)] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={departmentSpendData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="department"
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactInr}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [formatInr(Number(value ?? 0)), 'Requested Amount']}
                    cursor={{ fill: '#f1f5f9' }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#e2e8f0',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="amountInr"
                    name="Requested Amount (INR)"
                    fill="#0ea5e9"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
        </section>
      </div>

      {/* Bottleneck Alert spanning full width below KPI & Charts */}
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
      {deltaText && (
        <span
          ref={deltaRef}
          role="status"
          className="pointer-events-none fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {deltaText}
        </span>
      )}
    </div>
  );
}
