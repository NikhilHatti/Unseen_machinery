import { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import type { AuditActionType, AuditLogEntry, NotificationRecord } from '../shared/types';
import { buildAuditCsv } from '../shared/workflowEngine';
import { AUDIT_ACTION_LABELS, formatTimestamp } from './formatters';

interface AuditLogsViewProps {
  auditLogs: AuditLogEntry[];
  notifications: NotificationRecord[];
  onOpenRequestById: (requestId: string) => void;
  onOpenReport: () => void;
}

export function AuditLogsView({
  auditLogs,
  notifications,
  onOpenRequestById,
  onOpenReport,
}: AuditLogsViewProps) {
  const [tab, setTab] = useState<'audit' | 'notices'>('audit');
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | AuditActionType>('all');
  const [policyFilter, setPolicyFilter] = useState('all');

  const uniquePolicies = useMemo(() => {
    const set = new Set<string>();
    auditLogs.forEach((l) => {
      if (l.policyId) set.add(l.policyId);
    });
    return Array.from(set).sort();
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (actionFilter !== 'all' && l.action !== actionFilter) return false;
      if (policyFilter !== 'all' && l.policyId !== policyFilter) return false;
      if (!q) return true;
      return (
        l.requestTitle.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.explanation.toLowerCase().includes(q) ||
        (l.policyId ?? '').toLowerCase().includes(q) ||
        l.stageTitle.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, actionFilter, policyFilter, search]);

  const filteredNotices = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return notifications;
    return notifications.filter(
      (n) =>
        n.subject.toLowerCase().includes(q) ||
        n.recipientName.toLowerCase().includes(q) ||
        n.recipientEmail.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q)
    );
  }, [notifications, search]);

  const handleDownloadCsv = () => {
    const csv = buildAuditCsv(filteredLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flowledger-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === 'audit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Execution Audit Log ({auditLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('notices')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === 'notices'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Auto-Acknowledgements ({notifications.length})
            </button>
          </div>

          {tab === 'audit' && (
            <>
              <label htmlFor="audit-action-filter" className="sr-only">
                Filter by action type
              </label>
              <select
                id="audit-action-filter"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value as 'all' | AuditActionType)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
              >
                <option value="all">All Actions</option>
                {Object.entries(AUDIT_ACTION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <label htmlFor="audit-policy-filter" className="sr-only">
                Filter by policy ID
              </label>
              <select
                id="audit-policy-filter"
                value={policyFilter}
                onChange={(e) => setPolicyFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
              >
                <option value="all">All Policies</option>
                {uniquePolicies.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="audit-search" className="sr-only">
              Search audit records
            </label>
            <input
              id="audit-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, reason, policy..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {tab === 'audit' && (
            <>
              <button
                type="button"
                onClick={onOpenReport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Report</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <section className="rounded-xl border border-slate-200 bg-white">
        {tab === 'audit' ? (
          filteredLogs.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-semibold text-slate-900">No matching audit entries</p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust your action, policy, or search filters to inspect execution records.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-5 py-3 font-medium">Timestamp</th>
                    <th className="px-4 py-3 font-medium">Event / Stage</th>
                    <th className="px-4 py-3 font-medium">Actor</th>
                    <th className="px-4 py-3 font-medium">Policy</th>
                    <th className="px-4 py-3 font-medium">Explanation</th>
                    <th className="px-5 py-3 text-right font-medium">Dwell</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 align-top font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatTimestamp(entry.timestamp)}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {AUDIT_ACTION_LABELS[entry.action]}
                        </div>
                        <div className="mt-0.5 text-slate-500">
                          {entry.stageTitle}
                          {entry.requestId !== 'system' && (
                            <>
                              {' · '}
                              <button
                                type="button"
                                onClick={() => onOpenRequestById(entry.requestId)}
                                className="font-medium text-blue-700 hover:underline"
                              >
                                {entry.requestTitle.slice(0, 34)}
                                {entry.requestTitle.length > 34 ? '…' : ''}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-900">{entry.actorName}</div>
                        <div className="text-[11px] text-slate-500">{entry.actorRole}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-slate-700 whitespace-nowrap">
                        {entry.policyId || '—'}
                      </td>
                      <td className="px-4 py-3.5 align-top max-w-md leading-relaxed text-slate-700">
                        {entry.explanation}
                      </td>
                      <td className="px-5 py-3.5 align-top text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {entry.durationHours !== undefined && entry.durationHours > 0
                          ? `${entry.durationHours}h`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredNotices.length === 0 ? (
          <div className="px-6 py-16 text-center text-xs text-slate-500">
            No auto-acknowledgements match your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="px-5 py-3 font-medium">Sent At</th>
                  <th className="px-4 py-3 font-medium">Recipient</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Subject & Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredNotices.map((ntf) => (
                  <tr key={ntf.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 align-top font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatTimestamp(ntf.sentAt)}
                    </td>
                    <td className="px-4 py-3.5 align-top whitespace-nowrap">
                      <div className="font-medium text-slate-900">{ntf.recipientName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {ntf.recipientEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top capitalize text-slate-700 whitespace-nowrap">
                      {ntf.kind.replace('_', ' ')}
                    </td>
                    <td className="px-5 py-3.5 align-top">
                      <button
                        type="button"
                        onClick={() => onOpenRequestById(ntf.requestId)}
                        className="font-semibold text-blue-700 hover:underline text-left"
                      >
                        {ntf.subject}
                      </button>
                      <p className="mt-0.5 text-slate-600">{ntf.message}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
