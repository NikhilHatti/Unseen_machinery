import { Wallet } from 'lucide-react';
import type { BudgetAccount } from '../shared/types';
import { formatInr } from '../shared/workflowEngine';

interface BudgetsViewProps {
  budgets: BudgetAccount[];
}

export function BudgetsView({ budgets }: BudgetsViewProps) {
  const totalAllocated = budgets.reduce((sum, b) => sum + b.quarterlyCapInr, 0);
  const totalSpent = budgets.reduce((sum, b) => sum + b.spentInr, 0);
  const totalReserved = budgets.reduce((sum, b) => sum + b.reservedInr, 0);
  const totalRemaining = Math.max(0, totalAllocated - totalSpent - totalReserved);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Department Budgets</h2>
        <p className="text-xs text-slate-500">
          Quarterly allocation, spent amounts, active reservations, and remaining balances.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Allocated</span>
            <Wallet className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatInr(totalAllocated)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Spent</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatInr(totalSpent)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Reserved (In Review)</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-blue-700">
            {formatInr(totalReserved)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Remaining Available</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {formatInr(totalRemaining)}
          </p>
        </div>
      </div>

      {/* Department Breakdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-sm font-semibold text-slate-900">
          Quarterly Cap by Department
        </h3>
        <div className="space-y-4">
          {budgets.map((b) => {
            const used = b.spentInr + b.reservedInr;
            const remaining = Math.max(0, b.quarterlyCapInr - used);
            const pct =
              b.quarterlyCapInr > 0
                ? Math.min(100, Math.round((used / b.quarterlyCapInr) * 100))
                : 0;
            const isTight = pct >= 85;
            return (
              <div
                key={b.department}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {b.department}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-slate-600">
                    {formatInr(remaining)} remaining of {formatInr(b.quarterlyCapInr)} ({pct}% used)
                  </span>
                </div>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${
                      isTight ? 'bg-amber-500' : 'bg-blue-700'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-500">
                  <span>Spent: {formatInr(b.spentInr)}</span>
                  <span>Reserved: {formatInr(b.reservedInr)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
