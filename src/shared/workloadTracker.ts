import type { ApproverProfile, WorkflowRequest } from './types';

export type WorkloadLevel = 'Low' | 'Medium' | 'High';

export interface ApproverWorkloadSummary {
  approverId: string;
  pendingCount: number;
  approachingDeadlineCount: number;
  avgResponseHours: number;
  completedCount: number;
  workloadLevel: WorkloadLevel;
  isOverloaded: boolean;
  overloadReasons: string[];
  recommendedBackup: ApproverProfile | null;
  delegatableRequestIds: string[];
}

export function computeApproverWorkloads(
  approvers: ApproverProfile[],
  requests: WorkflowRequest[],
  queueThreshold = 3
): ApproverWorkloadSummary[] {
  const safeThreshold = Math.max(1, queueThreshold);

  // First pass: compute raw counts & response times per approver
  const rawStats = new Map<
    string,
    {
      pendingRequestIds: string[];
      pendingAmounts: number[];
      approachingDeadlineCount: number;
      responseHours: number[];
    }
  >();

  for (const apr of approvers) {
    rawStats.set(apr.id, {
      pendingRequestIds: [],
      pendingAmounts: [],
      approachingDeadlineCount: 0,
      responseHours: [],
    });
  }

  for (const req of requests) {
    for (const step of req.steps) {
      if (step.type !== 'human_approval') continue;

      if (
        req.status === 'in_review' &&
        (step.status === 'waiting_human' || step.status === 'escalated_backup') &&
        step.activeApproverId
      ) {
        const entry = rawStats.get(step.activeApproverId);
        if (entry) {
          entry.pendingRequestIds.push(req.id);
          entry.pendingAmounts.push(req.extracted.estimatedCostInr ?? 0);
          const nearSla =
            step.slaHours > 0 &&
            (step.actualHoursSpent >= step.slaHours * 0.75 ||
              (step.dueAt ? Date.parse(step.dueAt) - Date.now() <= step.slaHours * 0.25 * 3_600_000 : false));
          if (nearSla) {
            entry.approachingDeadlineCount += 1;
          }
        }
      }

      if (
        (step.status === 'completed' || step.status === 'rejected') &&
        step.activeApproverId &&
        step.actualHoursSpent > 0
      ) {
        const entry = rawStats.get(step.activeApproverId);
        if (entry) {
          entry.responseHours.push(step.actualHoursSpent);
        }
      }
    }
  }

  // Second pass: determine overload & recommend eligible backup with capacity + approval limit
  return approvers.map((apr) => {
    const stat = rawStats.get(apr.id)!;
    const pendingCount = stat.pendingRequestIds.length;
    const completedCount = stat.responseHours.length;
    const avgResponseHours =
      completedCount > 0
        ? Math.round(
            (stat.responseHours.reduce((sum, h) => sum + h, 0) / completedCount) * 10
          ) / 10
        : 0;

    const overloadReasons: string[] = [];
    if (pendingCount >= safeThreshold) {
      overloadReasons.push(
        `Pending queue (${pendingCount}) reached threshold (${safeThreshold})`
      );
    }
    if (stat.approachingDeadlineCount > 0 && pendingCount >= 2) {
      overloadReasons.push(
        `${stat.approachingDeadlineCount} pending request(s) approaching SLA deadline`
      );
    }
    if (avgResponseHours >= 18 && pendingCount >= 2) {
      overloadReasons.push(`High avg response time (${avgResponseHours}h)`);
    }

    const isOverloaded = overloadReasons.length > 0;
    const workloadLevel: WorkloadLevel = isOverloaded
      ? 'High'
      : pendingCount >= Math.max(1, safeThreshold - 1) || avgResponseHours >= 12
        ? 'Medium'
        : 'Low';

    let recommendedBackup: ApproverProfile | null = null;
    let delegatableRequestIds: string[] = [];

    if (isOverloaded) {
      const backupCandidate = apr.backupApproverId
        ? approvers.find((b) => b.id === apr.backupApproverId)
        : undefined;

      const candidatePool = [
        ...(backupCandidate ? [backupCandidate] : []),
        ...approvers.filter((b) => b.id !== apr.id && b.id !== backupCandidate?.id),
      ];

      for (const candidate of candidatePool) {
        if (!candidate.available) continue;
        const candidatePending = rawStats.get(candidate.id)?.pendingRequestIds.length ?? 0;
        if (candidatePending >= safeThreshold) continue;

        const eligibleIds = stat.pendingRequestIds.filter(
          (_reqId, idx) => stat.pendingAmounts[idx] <= candidate.maxApprovalLimitInr
        );
        if (eligibleIds.length > 0) {
          recommendedBackup = candidate;
          delegatableRequestIds = eligibleIds;
          break;
        }
      }
    }

    return {
      approverId: apr.id,
      pendingCount,
      approachingDeadlineCount: stat.approachingDeadlineCount,
      avgResponseHours,
      completedCount,
      workloadLevel,
      isOverloaded,
      overloadReasons,
      recommendedBackup,
      delegatableRequestIds,
    };
  });
}
