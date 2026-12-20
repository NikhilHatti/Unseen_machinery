import type {
  ApproverProfile,
  ExtractedRequestDetails,
  PolicyRule,
  ShadowOptimization,
  ShadowSimulationReport,
  ShadowStepPrediction,
  VendorRecord,
  WorkflowStep,
} from './types';

export interface MockHistoricalRun {
  runId: string;
  timestamp: string;
  department: string;
  stageKeyword: string;
  vendorApproved: boolean;
  queueDepth: number;
  waitHours: number;
}

/**
 * 28 realistic mock historical execution logs for Meridian Components Pvt Ltd
 * used by the Shadow Simulation pre-flight predictor.
 */
export const MOCK_HISTORICAL_RUNS: MockHistoricalRun[] = [
  { runId: 'HIST-101', timestamp: '2026-11-02T09:15:00Z', department: 'Engineering', stageKeyword: 'department', vendorApproved: true, queueDepth: 4, waitHours: 5.5 },
  { runId: 'HIST-102', timestamp: '2026-11-03T11:30:00Z', department: 'Engineering', stageKeyword: 'department', vendorApproved: true, queueDepth: 6, waitHours: 7.2 },
  { runId: 'HIST-103', timestamp: '2026-11-04T14:10:00Z', department: 'Operations', stageKeyword: 'department', vendorApproved: true, queueDepth: 5, waitHours: 6.4 },
  { runId: 'HIST-104', timestamp: '2026-11-05T10:05:00Z', department: 'IT', stageKeyword: 'department', vendorApproved: true, queueDepth: 3, waitHours: 4.8 },
  { runId: 'HIST-105', timestamp: '2026-11-06T16:20:00Z', department: 'Finance', stageKeyword: 'finance', vendorApproved: true, queueDepth: 8, waitHours: 14.5 },
  { runId: 'HIST-106', timestamp: '2026-11-07T09:40:00Z', department: 'Finance', stageKeyword: 'finance', vendorApproved: true, queueDepth: 11, waitHours: 19.2 },
  { runId: 'HIST-107', timestamp: '2026-11-09T13:15:00Z', department: 'Finance', stageKeyword: 'finance', vendorApproved: true, queueDepth: 9, waitHours: 16.0 },
  { runId: 'HIST-108', timestamp: '2026-11-10T10:50:00Z', department: 'Procurement', stageKeyword: 'vendor', vendorApproved: false, queueDepth: 14, waitHours: 41.5 },
  { runId: 'HIST-109', timestamp: '2026-11-11T15:30:00Z', department: 'Procurement', stageKeyword: 'vendor', vendorApproved: false, queueDepth: 15, waitHours: 46.0 },
  { runId: 'HIST-110', timestamp: '2026-11-12T12:00:00Z', department: 'Procurement', stageKeyword: 'vendor', vendorApproved: false, queueDepth: 12, waitHours: 36.5 },
  { runId: 'HIST-111', timestamp: '2026-11-13T09:20:00Z', department: 'Procurement', stageKeyword: 'vendor', vendorApproved: true, queueDepth: 3, waitHours: 2.5 },
  { runId: 'HIST-112', timestamp: '2026-11-14T11:45:00Z', department: 'Security', stageKeyword: 'security', vendorApproved: true, queueDepth: 7, waitHours: 15.2 },
  { runId: 'HIST-113', timestamp: '2026-11-15T14:30:00Z', department: 'Security', stageKeyword: 'security', vendorApproved: false, queueDepth: 10, waitHours: 24.8 },
  { runId: 'HIST-114', timestamp: '2026-11-16T08:50:00Z', department: 'Security', stageKeyword: 'security', vendorApproved: true, queueDepth: 6, waitHours: 12.6 },
  { runId: 'HIST-115', timestamp: '2026-11-17T16:10:00Z', department: 'Executive', stageKeyword: 'executive', vendorApproved: true, queueDepth: 13, waitHours: 44.0 },
  { runId: 'HIST-116', timestamp: '2026-11-18T10:25:00Z', department: 'Executive', stageKeyword: 'executive', vendorApproved: true, queueDepth: 15, waitHours: 51.5 },
  { runId: 'HIST-117', timestamp: '2026-11-19T13:40:00Z', department: 'Executive', stageKeyword: 'executive', vendorApproved: true, queueDepth: 11, waitHours: 38.0 },
  { runId: 'HIST-118', timestamp: '2026-11-20T09:05:00Z', department: 'Facilities', stageKeyword: 'facilities', vendorApproved: true, queueDepth: 4, waitHours: 6.0 },
  { runId: 'HIST-119', timestamp: '2026-11-21T11:15:00Z', department: 'HR', stageKeyword: 'department', vendorApproved: true, queueDepth: 5, waitHours: 6.8 },
  { runId: 'HIST-120', timestamp: '2026-11-22T15:00:00Z', department: 'Admin', stageKeyword: 'department', vendorApproved: true, queueDepth: 4, waitHours: 5.2 },
  { runId: 'HIST-121', timestamp: '2026-11-24T10:15:00Z', department: 'Engineering', stageKeyword: 'tool', vendorApproved: true, queueDepth: 1, waitHours: 0.4 },
  { runId: 'HIST-122', timestamp: '2026-11-25T14:45:00Z', department: 'Operations', stageKeyword: 'tool', vendorApproved: true, queueDepth: 1, waitHours: 0.3 },
  { runId: 'HIST-123', timestamp: '2026-11-26T09:30:00Z', department: 'Finance', stageKeyword: 'finance', vendorApproved: false, queueDepth: 12, waitHours: 22.5 },
  { runId: 'HIST-124', timestamp: '2026-11-27T12:10:00Z', department: 'Procurement', stageKeyword: 'vendor', vendorApproved: false, queueDepth: 14, waitHours: 39.0 },
  { runId: 'HIST-125', timestamp: '2026-11-28T16:40:00Z', department: 'IT', stageKeyword: 'security', vendorApproved: true, queueDepth: 8, waitHours: 14.0 },
  { runId: 'HIST-126', timestamp: '2026-11-29T11:20:00Z', department: 'Management', stageKeyword: 'executive', vendorApproved: true, queueDepth: 14, waitHours: 47.0 },
  { runId: 'HIST-127', timestamp: '2026-12-01T09:50:00Z', department: 'Engineering', stageKeyword: 'department', vendorApproved: true, queueDepth: 7, waitHours: 9.1 },
  { runId: 'HIST-128', timestamp: '2026-12-02T14:05:00Z', department: 'Operations', stageKeyword: 'finance', vendorApproved: true, queueDepth: 9, waitHours: 15.8 },
];

export function formatDurationEstimate(hours: number): string {
  if (hours < 1) {
    return `~${Math.max(15, Math.round(hours * 60))} mins`;
  }
  if (hours < 24) {
    const rounded = Math.round(hours * 10) / 10;
    return `~${rounded} hrs`;
  }
  const days = Math.round((hours / 24) * 10) / 10;
  return `~${days} ${days === 1 ? 'day' : 'days'}`;
}

function matchHistoricalRuns(
  step: WorkflowStep,
  vendorApproved: boolean
): MockHistoricalRun[] {
  const titleLower = step.title.toLowerCase();
  const deptLower = step.department.toLowerCase();

  const matches = MOCK_HISTORICAL_RUNS.filter((run) => {
    if (step.type === 'automated_tool') return run.stageKeyword === 'tool';
    if (titleLower.includes('vendor') || titleLower.includes('procurement')) {
      return run.stageKeyword === 'vendor' && run.vendorApproved === vendorApproved;
    }
    if (titleLower.includes('executive') || titleLower.includes('founder') || titleLower.includes('director')) {
      return run.stageKeyword === 'executive';
    }
    if (titleLower.includes('security') || titleLower.includes('infosec')) {
      return run.stageKeyword === 'security';
    }
    if (titleLower.includes('finance') || titleLower.includes('budget')) {
      return run.stageKeyword === 'finance';
    }
    return run.department.toLowerCase() === deptLower || run.stageKeyword === 'department';
  });

  if (matches.length > 0) return matches;
  return MOCK_HISTORICAL_RUNS.filter((r) => r.stageKeyword === 'department');
}

function findPreferredAlternativeVendor(
  details: ExtractedRequestDetails,
  vendors: VendorRecord[]
): VendorRecord | null {
  const sameCategory = vendors.find(
    (v) =>
      v.approved &&
      v.riskTier === 'low' &&
      v.category === details.category &&
      v.name.toLowerCase() !== details.vendorName.trim().toLowerCase()
  );
  if (sameCategory) return sameCategory;

  return (
    vendors.find(
      (v) =>
        v.approved &&
        v.riskTier === 'low' &&
        v.name.toLowerCase() !== details.vendorName.trim().toLowerCase()
    ) ?? null
  );
}

export function runShadowSimulation(
  details: ExtractedRequestDetails,
  steps: WorkflowStep[],
  _policies: PolicyRule[],
  vendors: VendorRecord[],
  approvers: ApproverProfile[],
  appliedOptimization?: { id: string; citation: string } | null
): ShadowSimulationReport {
  const vendorRecord = vendors.find(
    (v) => v.name.toLowerCase() === details.vendorName.trim().toLowerCase()
  );
  const vendorApproved = Boolean(vendorRecord?.approved);

  const stepPredictions: ShadowStepPrediction[] = steps.map((step) => {
    if (step.status === 'skipped_fasttrack') {
      return {
        stepId: step.id,
        stepTitle: step.title,
        department: step.department,
        predictedWaitHours: 0,
        slaHours: step.slaHours,
        queueDepth: 0,
        latencyRangeLabel: '0h (Fast-tracked)',
        isBottleneck: false,
        reason: 'Skipped under low-value fast-track rule.',
        policyCitations: step.policyCitations,
      };
    }

    if (step.type === 'automated_tool' || step.type === 'notification') {
      const isUnapprovedVendorCheck =
        !vendorApproved && step.title.toLowerCase().includes('vendor');
      if (isUnapprovedVendorCheck) {
        const runs = matchHistoricalRuns(step, false);
        const avgWait =
          runs.reduce((sum, r) => sum + r.waitHours, 0) / Math.max(1, runs.length);
        const avgQueue = Math.round(
          runs.reduce((sum, r) => sum + r.queueDepth, 0) / Math.max(1, runs.length)
        );
        const predictedWaitHours = Math.round(avgWait * 10) / 10;
        const lowBound = Math.max(1, Math.round(predictedWaitHours * 0.85));
        const highBound = Math.max(lowBound + 2, Math.round(predictedWaitHours * 1.15));
        return {
          stepId: step.id,
          stepTitle: step.title,
          department: step.department,
          predictedWaitHours,
          slaHours: 24,
          queueDepth: avgQueue,
          latencyRangeLabel: `${lowBound}h–${highBound}h`,
          isBottleneck: true,
          reason: `Predicted ${lowBound}h–${highBound}h wait due to non-approved vendor (${details.vendorName || 'Unlisted'}) and ${avgQueue} pending tickets in Procurement's queue.`,
          policyCitations: step.policyCitations,
        };
      }

      return {
        stepId: step.id,
        stepTitle: step.title,
        department: step.department,
        predictedWaitHours: 0.4,
        slaHours: step.slaHours,
        queueDepth: 1,
        latencyRangeLabel: '< 30 mins',
        isBottleneck: false,
        reason: 'Automated execution with zero human queue wait.',
        policyCitations: step.policyCitations,
      };
    }

    const runs = matchHistoricalRuns(step, vendorApproved);
    const avgWait =
      runs.reduce((sum, r) => sum + r.waitHours, 0) / Math.max(1, runs.length);
    const avgQueue = Math.round(
      runs.reduce((sum, r) => sum + r.queueDepth, 0) / Math.max(1, runs.length)
    );

    const primaryApprover = approvers.find((a) => a.id === step.primaryApproverId);
    const isPrimaryUnavailable = primaryApprover ? !primaryApprover.available : false;
    const priorityFactor =
      details.priority === 'critical' ? 0.72 : details.priority === 'high' ? 0.85 : 1;
    const delegationPenalty = isPrimaryUnavailable && !step.usedBackup ? 8 : 0;

    const predictedWaitHours = Math.round((avgWait * priorityFactor + delegationPenalty) * 10) / 10;
    const lowBound = Math.max(1, Math.round(predictedWaitHours * 0.82));
    const highBound = Math.max(lowBound + 2, Math.round(predictedWaitHours * 1.18));

    const slaTarget = step.slaHours > 0 ? step.slaHours : 24;
    const isBottleneck =
      predictedWaitHours > slaTarget * 0.9 ||
      avgQueue >= 10 ||
      (!vendorApproved && step.title.toLowerCase().includes('vendor'));

    let reason = `Predicted ${lowBound}h–${highBound}h wait based on ${avgQueue} pending tickets in ${step.department}'s queue.`;
    if (!vendorApproved && (step.title.toLowerCase().includes('vendor') || step.title.toLowerCase().includes('procurement'))) {
      reason = `Predicted ${lowBound}h–${highBound}h wait due to non-preferred/unlisted vendor (${details.vendorName || 'Unlisted'}) and ${avgQueue} pending tickets in ${step.department}'s queue.`;
    } else if (isPrimaryUnavailable) {
      reason = `Primary approver on leave (${primaryApprover?.unavailableReason || 'OOO'}); routed via backup with ${avgQueue} queued items.`;
    }

    return {
      stepId: step.id,
      stepTitle: step.title,
      department: step.department,
      predictedWaitHours,
      slaHours: slaTarget,
      queueDepth: avgQueue,
      latencyRangeLabel: `${lowBound}h–${highBound}h`,
      isBottleneck,
      reason,
      policyCitations: step.policyCitations,
    };
  });

  // Compute critical path total (parallel branches take max rather than sum)
  const parallelGroups = new Map<string, number>();
  let totalEstimatedHours = 0;

  stepPredictions.forEach((pred, idx) => {
    const step = steps[idx];
    if (step?.parallelGroupId) {
      const currentMax = parallelGroups.get(step.parallelGroupId) ?? 0;
      if (pred.predictedWaitHours > currentMax) {
        parallelGroups.set(step.parallelGroupId, pred.predictedWaitHours);
      }
    } else {
      totalEstimatedHours += pred.predictedWaitHours;
    }
  });
  parallelGroups.forEach((maxVal) => {
    totalEstimatedHours += maxVal;
  });
  totalEstimatedHours = Math.round(totalEstimatedHours * 10) / 10;

  const sortedBottlenecks = [...stepPredictions]
    .filter((p) => p.predictedWaitHours > 0)
    .sort((a, b) => b.predictedWaitHours - a.predictedWaitHours);
  const topStep = sortedBottlenecks[0] ?? null;
  const bottleneckStep =
    sortedBottlenecks.find((p) => p.isBottleneck) ??
    (topStep && topStep.predictedWaitHours >= 12 ? topStep : null);

  // Risk / Delay Confidence Score
  const maxRatio = stepPredictions.reduce((max, p) => {
    if (p.slaHours <= 0) return max;
    return Math.max(max, p.predictedWaitHours / p.slaHours);
  }, 0);
  const rawBreach = Math.round(
    Math.min(
      96,
      Math.max(
        12,
        maxRatio * 48 + (bottleneckStep ? 18 : 0) + (!vendorApproved ? 14 : 0)
      )
    )
  );

  const riskLevel: 'high' | 'medium' | 'low' =
    rawBreach >= 65 ? 'high' : rawBreach >= 38 ? 'medium' : 'low';

  // Generate actionable policy-compliant optimization
  let optimization: ShadowOptimization | null = null;
  if (!vendorApproved) {
    const preferredVendor = findPreferredAlternativeVendor(details, vendors);
    if (preferredVendor) {
      const vendorHoldHours =
        stepPredictions.find((p) => p.stepTitle.toLowerCase().includes('vendor'))
          ?.predictedWaitHours ?? 39;
      const procurementSavings = Math.max(10, Math.round((vendorHoldHours - 0.4) * 10) / 10);
      const optimizedHours = Math.max(1, Math.round((totalEstimatedHours - procurementSavings) * 10) / 10);
      if (totalEstimatedHours - optimizedHours >= 2) {
        optimization = {
          id: 'opt-switch-approved-vendor',
          title: `Switch to pre-approved vendor "${preferredVendor.name}"`,
          description: `Switch from ${details.vendorName || 'non-preferred vendor'} to pre-approved ${preferredVendor.name} (${preferredVendor.contractRef}) to bypass Procurement & Vendor Onboarding Review and reduce estimated time from ${formatDurationEstimate(totalEstimatedHours)} to ${formatDurationEstimate(optimizedHours)}.`,
          policyId: 'POL-VND-04',
          policyCitation: `Policy POL-VND-04 (Approved Vendor Registry): Pre-vetted contract vendors (${preferredVendor.contractRef}) bypass manual vendor compliance review.`,
          originalHours: totalEstimatedHours,
          optimizedHours,
          hoursSaved: Math.round((totalEstimatedHours - optimizedHours) * 10) / 10,
          patch: {
            vendorName: preferredVendor.name,
          },
        };
      }
    }
  } else if (
    (details.estimatedCostInr ?? 0) <= 25000 &&
    details.priority !== 'low' &&
    !details.includesSensitiveData
  ) {
    const fastHours = Math.max(3.5, Math.round(totalEstimatedHours * 0.35 * 10) / 10);
    if (totalEstimatedHours - fastHours >= 2) {
      optimization = {
        id: 'opt-low-value-fasttrack',
        title: 'Enable Routine Low-Value Fast-Track',
        description: `Mark this ≤ ₹25,000 approved-vendor request as standard/low priority to skip secondary review stages and cut wait time from ${formatDurationEstimate(totalEstimatedHours)} to ${formatDurationEstimate(fastHours)}.`,
        policyId: 'POL-PRI-07',
        policyCitation:
          'Policy POL-PRI-07 (Priority Fast-Track Rule): Routine requests under ₹25,000 from pre-approved vendors skip executive/secondary review stages.',
        originalHours: totalEstimatedHours,
        optimizedHours: fastHours,
        hoursSaved: Math.round((totalEstimatedHours - fastHours) * 10) / 10,
        patch: {
          priority: 'low',
        },
      };
    }
  } else if (bottleneckStep && details.priority === 'normal') {
    const expeditedHours = Math.max(6, Math.round(totalEstimatedHours * 0.72 * 10) / 10);
    optimization = {
      id: 'opt-sla-expedite',
      title: 'Apply High-Priority SLA Queue Routing',
      description: `Escalate SLA window from 24h to urgent 8h tier with backup approver pre-arming to reduce estimated wait from ${formatDurationEstimate(totalEstimatedHours)} to ${formatDurationEstimate(expeditedHours)}.`,
      policyId: 'POL-DEL-06',
      policyCitation:
        'Policy POL-DEL-06 (SLA & Backup Delegation): High-priority routing halves stage SLA thresholds and enables automatic backup approver handoff.',
      originalHours: totalEstimatedHours,
      optimizedHours: expeditedHours,
      hoursSaved: Math.round((totalEstimatedHours - expeditedHours) * 10) / 10,
      patch: {
        priority: 'high',
        urgencyReason:
          details.urgencyReason ||
          'Pre-flight Shadow Simulation flagged queue bottleneck; expedited SLA tier applied.',
      },
    };
  }

  return {
    simulatedAt: new Date().toISOString(),
    historicalSampleSize: MOCK_HISTORICAL_RUNS.length,
    totalEstimatedHours,
    estimatedCompletionLabel: formatDurationEstimate(totalEstimatedHours),
    slaBreachProbability: rawBreach,
    riskLevel,
    bottleneckStep,
    stepPredictions,
    optimization,
    appliedOptimizationId: appliedOptimization?.id,
    appliedPolicyCitation: appliedOptimization?.citation,
  };
}
