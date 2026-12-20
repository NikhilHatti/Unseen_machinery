import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { WorkflowRequest, WorkflowStatus } from '../shared/types';
import { formatInr } from '../shared/workflowEngine';
import {
  CATEGORY_LABELS,
  formatTimestamp,
  PRIORITY_META,
  WORKFLOW_STATUS_META,
} from './formatters';
import { useI18n } from '../i18n';

interface WorkflowsViewProps {
  requests: WorkflowRequest[];
  onOpenRequest: (request: WorkflowRequest) => void;
  onStartNew?: () => void;
}

type StatusFilter = 'all' | WorkflowStatus;

const FILTER_OPTIONS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'in_review', label: 'In Review' },
  { id: 'info_needed', label: 'Info Needed' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

export function WorkflowsView({ requests, onOpenRequest, onStartNew }: WorkflowsViewProps) {
  const { workflowStatus } = useI18n();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((wf) => {
      if (statusFilter !== 'all' && wf.status !== statusFilter) return false;
      if (!q) return true;
      return (
        wf.code.toLowerCase().includes(q) ||
        wf.extracted.title.toLowerCase().includes(q) ||
        wf.extracted.department.toLowerCase().includes(q) ||
        wf.extracted.vendorName.toLowerCase().includes(q) ||
        wf.extracted.requestorName.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="workflow-search" className="sr-only">
            Search workflows
          </label>
          <input
            id="workflow-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, title, vendor, dept..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>
      </div>

      {/* Table (desktop) & Stacked Rows (mobile) */}
      <section className="rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <h3 className="text-sm font-semibold text-slate-900">No workflows match your filter</h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Try clearing your search query or submit a new operational request to start execution.
            </p>
            {onStartNew && (
              <button
                type="button"
                onClick={onStartNew}
                className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                New Request
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 md:hidden">
              {filtered.map((wf) => {
                const waitingStep = wf.steps.find(
                  (s) =>
                    s.status === 'waiting_human' ||
                    s.status === 'escalated_backup' ||
                    s.status === 'info_requested'
                );
                const priorityMeta = PRIORITY_META[wf.extracted.priority];
                const statusMeta = WORKFLOW_STATUS_META[wf.status];
                const isOverSla = waitingStep ? waitingStep.actualHoursSpent > waitingStep.slaHours : false;

                return (
                  <li key={wf.id} className="p-4">
                    <button
                      type="button"
                      onClick={() => onOpenRequest(wf)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-600">{wf.code}</span>
                        <span className={statusMeta.colorClass}>{workflowStatus(wf.status)}</span>
                      </div>
                      <div className="mt-1 text-sm font-semibold text-slate-900">
                        {wf.extracted.title}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className={priorityMeta.colorClass}>{priorityMeta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{wf.extracted.department}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatInr(wf.extracted.estimatedCostInr)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-slate-600">
                          {waitingStep
                            ? `Holder: ${waitingStep.activeApproverName}${
                                waitingStep.usedBackup ? ' (Backup)' : ''
                              }`
                            : 'Complete'}
                        </span>
                        {isOverSla ? (
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-red-700">
                            Over SLA ({waitingStep?.actualHoursSpent}h)
                          </span>
                        ) : (
                          <span className="font-semibold text-blue-700">Inspect →</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Code / Request</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Current Holder</th>
                    <th className="px-4 py-3">Loops</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((wf) => {
                    const waitingStep = wf.steps.find(
                      (s) => s.status === 'waiting_human' || s.status === 'info_requested'
                    );
                    const priorityMeta = PRIORITY_META[wf.extracted.priority];
                    const statusMeta = WORKFLOW_STATUS_META[wf.status];
                    const isOverSla = waitingStep ? waitingStep.actualHoursSpent > waitingStep.slaHours : false;

                    return (
                      <tr
                        key={wf.id}
                        onClick={() => onOpenRequest(wf)}
                        className="cursor-pointer transition-colors hover:bg-slate-50"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900">{wf.extracted.title}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-mono tabular-nums">{wf.code}</span>
                            <span aria-hidden="true">·</span>
                            <span>{CATEGORY_LABELS[wf.extracted.category]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{wf.extracted.department}</span>
                            <span aria-hidden="true">·</span>
                            <span>Updated {formatTimestamp(wf.updatedAt)}</span>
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
                          {isOverSla && (
                            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-red-700">
                              Over SLA ({waitingStep?.actualHoursSpent}h)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                          {waitingStep ? (
                            <div>
                              <div className="font-medium text-slate-900">
                                {waitingStep.activeApproverName}
                                {waitingStep.usedBackup ? ' (Backup)' : ''}
                              </div>
                              <div className="text-[11px] text-slate-500">{waitingStep.title}</div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700">
                          {wf.clarificationLoops}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                          {formatInr(wf.extracted.estimatedCostInr)}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenRequest(wf);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                          >
                            <span>Inspect</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
