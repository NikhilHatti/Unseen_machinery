import { ArrowRight, CheckCircle2, HelpCircle, History, XCircle } from 'lucide-react';
import type { ActiveRoleContext, AuditLogEntry } from '../shared/types';

interface DecisionHistoryViewProps {
  auditLogs: AuditLogEntry[];
  activeRole: ActiveRoleContext;
  onOpenRequestById: (requestId: string) => void;
}

const DECISION_ACTIONS = new Set([
  'human_approved',
  'human_rejected',
  'info_requested',
  'backup_escalated',
]);

export function DecisionHistoryView({
  auditLogs,
  activeRole,
  onOpenRequestById,
}: DecisionHistoryViewProps) {
  const decisions = auditLogs.filter(
    (entry) =>
      DECISION_ACTIONS.has(entry.action) &&
      (entry.actorName.toLowerCase() === activeRole.actorName.toLowerCase() ||
        entry.actorName.toLowerCase().includes(activeRole.actorName.toLowerCase()))
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Decision History</h2>
        <p className="text-xs text-slate-500">
          Approvals, rejections, and clarification requests recorded by {activeRole.actorName}.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        {decisions.length === 0 ? (
          <div className="p-8 text-center">
            <History className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No decisions recorded yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Your approvals, rejections, and clarification notes will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {decisions.map((entry) => {
              const Icon =
                entry.action === 'human_approved'
                  ? CheckCircle2
                  : entry.action === 'human_rejected'
                    ? XCircle
                    : HelpCircle;
              const badgeClass =
                entry.action === 'human_approved'
                  ? 'bg-emerald-50 text-emerald-700'
                  : entry.action === 'human_rejected'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-amber-50 text-amber-800';
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRequestById(entry.requestId)}
                    className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${badgeClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {entry.requestTitle}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                            {entry.stageTitle}
                          </span>
                          {entry.policyId && (
                            <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                              {entry.policyId}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {entry.explanation}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          {new Date(entry.timestamp).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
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
