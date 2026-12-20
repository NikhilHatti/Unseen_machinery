import type {
  ApproverProfile,
  BudgetAccount,
  CompletenessReport,
  ExtractedRequestDetails,
  PolicyEvaluationItem,
  ShadowSimulationReport,
  WorkflowRequest,
  WorkflowStep,
} from './types';
import { formatInr } from './workflowEngine';

export type ForecastRiskLevel = 'Low' | 'Medium' | 'High';

export interface ApprovalForecast {
  estimatedTimeRange: string;
  delayRisk: ForecastRiskLevel;
  budgetRisk: ForecastRiskLevel | 'Unknown';
  budgetSummary: string;
  expectedApprovers: string[];
  missingDetailsSuggestions: string[];
  personalizedSuggestions: string[];
  confidenceLabel: 'High' | 'Medium' | 'Limited history available';
  reasons: string[];
}

function formatRange(hours: number): string {
  if (hours <= 1) return '1–2 hours';
  if (hours < 24) {
    const low = Math.max(1, Math.floor(hours * 0.8));
    const high = Math.max(low + 2, Math.ceil(hours * 1.25));
    return `${low}–${high} hours`;
  }
  const lowDays = Math.max(1, Math.round((hours * 0.85) / 24 * 10) / 10);
  const highDays = Math.max(lowDays + 0.3, Math.round((hours * 1.2) / 24 * 10) / 10);
  return `${lowDays}–${highDays} days`;
}

export function generateApprovalForecast(params: {
  details: ExtractedRequestDetails;
  completeness: CompletenessReport;
  policyReport: PolicyEvaluationItem[];
  steps: WorkflowStep[];
  shadowReport: ShadowSimulationReport | null;
  budgets: BudgetAccount[];
  approvers: ApproverProfile[];
  existingRequests: WorkflowRequest[];
}): ApprovalForecast {
  const {
    details,
    completeness,
    policyReport,
    steps,
    shadowReport,
    budgets,
    approvers,
    existingRequests,
  } = params;

  const deptLower = details.department.trim().toLowerCase();
  const emailLower = details.requestorEmail.trim().toLowerCase();

  // 1. Historical & live queue analysis
  const deptHistory = existingRequests.filter(
    (r) =>
      deptLower &&
      r.extracted.department.trim().toLowerCase() === deptLower
  );
  const userHistory = existingRequests.filter(
    (r) =>
      emailLower &&
      r.extracted.requestorEmail.trim().toLowerCase() === emailLower
  );
  const completedDeptRuns = deptHistory.filter(
    (r) => r.status === 'approved' || r.status === 'rejected'
  );

  const hasSufficientHistory = completedDeptRuns.length >= 2 || deptHistory.length >= 2;
  const confidenceLabel: ApprovalForecast['confidenceLabel'] =
    completedDeptRuns.length >= 3
      ? 'High'
      : hasSufficientHistory
        ? 'Medium'
        : 'Limited history available';

  const humanSteps = steps.filter(
    (s) => s.type === 'human_approval' && s.status !== 'skipped_fasttrack'
  );

  // Compute approval time estimate from history + policy SLAs
  let baseHours = shadowReport?.totalEstimatedHours ?? 0;
  if (completedDeptRuns.length > 0) {
    const avgDeptHours =
      completedDeptRuns.reduce(
        (sum, r) =>
          sum + r.steps.reduce((sSum, st) => sSum + (st.actualHoursSpent || 0), 0),
        0
      ) / completedDeptRuns.length;
    baseHours = baseHours > 0 ? (baseHours + avgDeptHours) / 2 : avgDeptHours;
  } else if (baseHours <= 0) {
    baseHours = humanSteps.reduce((sum, s) => sum + (s.slaHours || 12) * 0.5, 0) || 6;
  }

  const activeQueueDepth = existingRequests.filter((r) => r.status === 'in_review').length;
  const unavailableApproverCount = humanSteps.filter((step) => {
    const apr = approvers.find((a) => a.id === step.primaryApproverId);
    return apr ? !apr.available : false;
  }).length;

  // 2. Delay Risk
  let delayRisk: ForecastRiskLevel = 'Low';
  if (
    shadowReport?.riskLevel === 'high' ||
    unavailableApproverCount > 0 ||
    activeQueueDepth >= 6 ||
    policyReport.some((p) => p.outcome === 'block')
  ) {
    delayRisk = 'High';
  } else if (
    shadowReport?.riskLevel === 'medium' ||
    humanSteps.length >= 2 ||
    activeQueueDepth >= 3
  ) {
    delayRisk = 'Medium';
  }

  // 3. Budget Risk
  const deptBudget = budgets.find(
    (b) => deptLower && b.department.trim().toLowerCase() === deptLower
  );
  let budgetRisk: ApprovalForecast['budgetRisk'] = 'Unknown';
  let budgetSummary = 'Select a department and amount to evaluate budget availability.';

  if (deptBudget && details.estimatedCostInr !== null) {
    const remaining = Math.max(
      0,
      deptBudget.quarterlyCapInr - deptBudget.spentInr - deptBudget.reservedInr
    );
    const cost = details.estimatedCostInr;
    if (cost > remaining) {
      budgetRisk = 'High';
      budgetSummary = `Exceeds ${deptBudget.department} remaining budget (${formatInr(remaining)} available).`;
    } else if (remaining > 0 && cost / remaining >= 0.5) {
      budgetRisk = 'Medium';
      budgetSummary = `Uses ${Math.round((cost / remaining) * 100)}% of ${deptBudget.department}'s remaining ${formatInr(remaining)}.`;
    } else {
      budgetRisk = 'Low';
      budgetSummary = `Within ${deptBudget.department}'s remaining budget (${formatInr(remaining)} available).`;
    }
  } else if (deptBudget) {
    const remaining = Math.max(
      0,
      deptBudget.quarterlyCapInr - deptBudget.spentInr - deptBudget.reservedInr
    );
    budgetRisk = 'Low';
    budgetSummary = `${deptBudget.department} has ${formatInr(remaining)} remaining this quarter.`;
  }

  // 4. Approval Route Prediction
  const expectedApprovers = humanSteps.map((step) => {
    const roleLabel = step.primaryApproverRole || step.title;
    const approverName = step.activeApproverName ? ` (${step.activeApproverName})` : '';
    return `${roleLabel}${approverName}`;
  });

  // 5. Missing Details Prediction
  const missingDetailsSuggestions = completeness.missingFields.map(
    (m) => `Add ${m.label.toLowerCase()} before submitting (${m.policyId}).`
  );

  // 6. Personalized Suggestions
  const personalizedSuggestions: string[] = [];
  if (missingDetailsSuggestions.length > 0) {
    personalizedSuggestions.push(missingDetailsSuggestions[0]);
  }

  const pastClarifications = userHistory.filter((r) => r.clarificationLoops > 0).length;
  if (pastClarifications > 0) {
    personalizedSuggestions.push(
      `Your past requests required ${pastClarifications} clarification loop(s) — include vendor quotes and justification upfront.`
    );
  }

  if ((details.estimatedCostInr ?? 0) > 50_000) {
    personalizedSuggestions.push(
      'Requests above ₹50,000 require at least 2 written vendor quotes (POL-FIN-02).'
    );
  }

  if (unavailableApproverCount > 0) {
    personalizedSuggestions.push(
      'Primary approver is currently unavailable; request will automatically route to their backup delegate (POL-DEL-06).'
    );
  }

  if (personalizedSuggestions.length === 0) {
    personalizedSuggestions.push(
      'All required fields look complete for smooth routing to the assigned approver.'
    );
  }

  // 7. Clear reasons behind the forecast
  const reasons: string[] = [];
  if (hasSufficientHistory) {
    reasons.push(
      `Based on ${deptHistory.length} ${details.department || 'department'} request(s) and ${activeQueueDepth} active item(s) in queue.`
    );
  } else {
    reasons.push(
      'Limited history available for this department — estimate uses organizational policy SLA targets.'
    );
  }
  reasons.push(
    `Policy evaluation triggered ${humanSteps.length} human approval stage(s): ${expectedApprovers.join(' → ') || 'Automated'}.`
  );
  if (budgetRisk !== 'Unknown') {
    reasons.push(budgetSummary);
  }

  return {
    estimatedTimeRange: formatRange(baseHours),
    delayRisk,
    budgetRisk,
    budgetSummary,
    expectedApprovers,
    missingDetailsSuggestions,
    personalizedSuggestions,
    confidenceLabel,
    reasons,
  };
}
