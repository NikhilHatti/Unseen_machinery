import { ArrowRight, Bell, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { NotificationRecord } from '../shared/types';

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  onOpenRequestById: (requestId: string) => void;
}

export function NotificationsView({
  notifications,
  onOpenRequestById,
}: NotificationsViewProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
        <p className="text-xs text-slate-500">
          Status updates, clarification requests, and approval alerts for your workspace.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white">
        {notifications.length === 0 ? (
          <div className="p-8 text-center">
            <Bell className="mx-auto h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No notifications yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Updates will appear here when requests change status.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {notifications.map((notice) => {
              const Icon =
                notice.kind === 'decision'
                  ? CheckCircle2
                  : notice.kind === 'escalation' || notice.kind === 'approval_needed'
                    ? ShieldAlert
                    : Info;
              return (
                <li key={notice.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRequestById(notice.requestId)}
                    className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {notice.subject}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                          {notice.message}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          {new Date(notice.sentAt).toLocaleString()} · {notice.channel}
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
