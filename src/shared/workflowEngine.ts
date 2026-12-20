import {
  matchKnownVendor,
  parseMonetaryAmount,
  parseQuantityAndItem,
  resolveRelativeDate,
} from './smartDetect';
import {
  ActiveRoleContext,
  ApproverProfile,
  AuditLogEntry,
  BottleneckInsight,
  BudgetAccount,
  CompletenessReport,
  ExtractedRequestDetails,
  MissingFieldIssue,
  NotificationRecord,
  PolicyEvaluationItem,
  PolicyRule,
  PolicyThresholds,
  PolicyWhatIfResult,
  ProcessMetrics,
  RequestCategory,
  RequestPriority,
  StageMetricRow,
  VendorRecord,
  WorkflowActionType,
  WorkflowRequest,
  WorkflowStep,
} from './types';

const PRIORITY_RANK: Record<RequestPriority, number> = {
  critical: 0,
  high: 1,
  normal: 2,
  low: 3,
};

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '—';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ruleBasedParseRequest(rawText: string): ExtractedRequestDetails {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // Email extraction
  const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  const requestorEmail = emailMatch ? emailMatch[1] : '';
  const phoneMatch = text.match(/(?:phone|mobile|tel(?:ephone)?)[^\d]*(\+?\d[\d\s()-]{7,}\d)/i);
  const requestorPhone = phoneMatch ? phoneMatch[1].replace(/\s+/g, ' ').trim() : undefined;
  const nameFromEmail = requestorEmail
    ? requestorEmail
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : '';

  // Subject / title
  const subjectMatch = text.match(/Subject:\s*(.+)/i);
  const firstLine = text.split('\n').map((l) => l.trim()).find(Boolean) || '';

  // Category detection
  let category: RequestCategory = 'procurement';
  if (/(penetration|security audit|vapt|infosec|compliance audit)/.test(lower)) {
    category = 'security_audit';
  } else if (/(saas|license|subscription|renewal)/.test(lower)) {
    category = 'software_saas';
  } else if (/(gpu|laptop|desktop|server|workstation node|monitor|macbook|hardware)/.test(lower)) {
    category = 'hardware_it';
  } else if (/(intern|desk|workspace|seat|office space|workstation|chair)/.test(lower)) {
    category = 'workspace_capacity';
  }

  // Cost extraction (supports INR 340000, ₹3,40,000, 50k, 2 lakh, Rs. 50000)
  const { amount: estimatedCostInr } = parseMonetaryAmount(text);

  // Quantity & item
  const { quantity, item: detectedItem } = parseQuantityAndItem(text);

  // Headcount impact
  const headcountMatch = text.match(/\b(\d+)\s+(?:incoming\s+|new\s+)?(?:interns?|hires?|employees?)/i);
  const headcountImpact = headcountMatch ? Number(headcountMatch[1]) : null;

  // Department
  const deptMatch = text.match(/Department:\s*([^\n]+)/i);
  let department = deptMatch ? deptMatch[1].trim() : '';
  if (!department) {
    if (/(hr|intern|hiring|onboarding)/.test(lower)) department = 'HR & People';
    else if (/(gpu|ml|engineering|server|api)/.test(lower)) department = 'Engineering';
    else if (/(security|audit|vapt|penetration)/.test(lower)) department = 'Security';
    else if (/(chair|facility|floor|desk)/.test(lower)) department = 'Facilities';
    else if (/(stationery|marker|paper|ops|operations)/.test(lower)) department = 'Operations';
    else if (/\bit\b|software|saas/.test(lower)) department = 'IT';
  }

  // Vendor
  const vendorName = matchKnownVendor(text);

  // Cost Center
  const ccMatch = text.match(/Cost Center:\s*([A-Z0-9-]+)/i) || text.match(/\b(CC-[A-Z0-9-]+)\b/);
  const costCenter = ccMatch ? ccMatch[1].toUpperCase() : '';

  // Date (supports explicit YYYY-MM-DD and relative dates like "next Friday", "by Friday", "next week")
  const { date: neededByDate } = resolveRelativeDate(text);

  // Priority
  const priorityLineMatch = text.match(/Priority:\s*(critical|high|normal|low)/i);
  let priority: RequestPriority = 'normal';
  let hasExplicitPriority = false;
  let prioritySignal = 'No priority mentioned in email (defaulted to Normal).';

  const criticalWord = lower.match(/\bcritical\b/);
  const highCue = lower.match(/\b(urgent|asap|immediately|soon|important|high priority|pre-launch)\b/);
  const lowCue = lower.match(/\b(low priority|routine|replenishment)\b/);

  if (priorityLineMatch) {
    priority = priorityLineMatch[1].toLowerCase() as RequestPriority;
    hasExplicitPriority = true;
    prioritySignal = `Explicitly stated: "${priorityLineMatch[0]}"`;
  } else if (criticalWord) {
    priority = 'critical';
    hasExplicitPriority = true;
    prioritySignal = `Detected urgency keyword: "${criticalWord[0]}"`;
  } else if (highCue) {
    priority = 'high';
    hasExplicitPriority = true;
    prioritySignal = `Detected urgency cue: "${highCue[0]}"`;
  } else if (lowCue) {
    priority = 'low';
    hasExplicitPriority = true;
    prioritySignal = `Detected routine cue: "${lowCue[0]}"`;
  }

  const urgencyMatch = text.match(/Reason for urgency:\s*([^\n]+)/i);
  const urgencyReason = urgencyMatch ? urgencyMatch[1].trim() : '';

  const justMatch = text.match(/Justification:\s*([^\n]+)/i);
  const becauseMatch = text.match(/\b(?:because|since)\s+([^.!?\n]+)/i);
  const rawJust = justMatch?.[1]?.trim() || becauseMatch?.[1]?.trim() || '';
  const businessJustification = rawJust
    ? rawJust.charAt(0).toUpperCase() + rawJust.slice(1)
    : '';

  const synthesizedTitle =
    detectedItem && quantity
      ? `${quantity} ${detectedItem}${quantity > 1 ? 's' : ''}${department ? ` — ${department}` : ''}`
      : detectedItem
        ? `${detectedItem}${department ? ` — ${department}` : ''}`
        : firstLine;
  const title = (subjectMatch ? subjectMatch[1] : synthesizedTitle).slice(0, 96).trim();

  const includesSensitiveData =
    /(sensitive data:\s*yes|customer pii|production credentials|production auth|pii redaction|payroll)/.test(lower) &&
    !/(no sensitive customer data|no sensitive data)/.test(lower);

  return {
    title: title || 'Untitled Workflow Request',
    category,
    department,
    requestorName: nameFromEmail || 'Unknown Requestor',
    requestorEmail,
    requestorPhone,
    estimatedCostInr,
    quantity,
    vendorName,
    neededByDate,
    priority,
    hasExplicitPriority,
    prioritySignal,
    urgencyReason,
    businessJustification,
    costCenter,
    includesSensitiveData,
    headcountImpact,
    confidenceNote: 'Extracted with deterministic rule-based checklist (offline-safe mode).',
  };
}

export function evaluateCompleteness(details: ExtractedRequestDetails): CompletenessReport {
  const checks: Array<{
    field: keyof ExtractedRequestDetails;
    label: string;
    ok: boolean;
    reason: string;
    suggestion: string;
  }> = [
    {
      field: 'department',
      label: 'Department',
      ok: Boolean(details.department && details.department.trim().length >= 2),
      reason: 'Required to route to the correct budget account and manager.',
      suggestion: 'Specify e.g. HR & People, Engineering, Operations, Facilities, or Security.',
    },
    {
      field: 'costCenter',
      label: 'Cost Center',
      ok: Boolean(details.costCenter && details.costCenter.trim().length >= 3),
      reason: 'Finance requires a cost center code to reserve funds before PO issuance.',
      suggestion: 'Add a cost center code like CC-HR-2026-Q1 or CC-ENG-ML04.',
    },
    {
      field: 'estimatedCostInr',
      label: 'Estimated Cost (INR)',
      ok: details.estimatedCostInr !== null && Number.isFinite(details.estimatedCostInr) && details.estimatedCostInr > 0,
      reason: 'Approval tier limits (₹25k / ₹50k / ₹2.5L) cannot be evaluated without a cost estimate.',
      suggestion: 'Enter total expected spend in INR (e.g. 195000).',
    },
    {
      field: 'vendorName',
      label: 'Vendor Name',
      ok: Boolean(details.vendorName && details.vendorName.trim().length >= 2),
      reason: 'Required to check approved vendor registry status (POL-VND-04).',
      suggestion: 'Specify the vendor quote source (e.g. WorkNest Interiors or Deccan Compute Systems).',
    },
    {
      field: 'quantity',
      label: 'Quantity',
      ok: details.quantity !== null && Number.isFinite(details.quantity) && details.quantity > 0,
      reason: 'Prevents accountant clarification loops on unit counts.',
      suggestion: 'Enter numeric unit quantity (e.g. 10 desks or 2 nodes).',
    },
    {
      field: 'neededByDate',
      label: 'Needed-by Date',
      ok: Boolean(details.neededByDate && /^\d{4}-\d{2}-\d{2}$/.test(details.neededByDate)),
      reason: 'Used to set SLA timers and detect potential bottlenecks.',
      suggestion: 'Provide target date in YYYY-MM-DD format.',
    },
    {
      field: 'businessJustification',
      label: 'Business Justification',
      ok: Boolean(details.businessJustification && details.businessJustification.trim().length >= 10),
      reason: 'Approvers require a concise rationale explaining operational impact.',
      suggestion: 'Add 1 sentence describing why this request is needed.',
    },
  ];

  const missingFields: MissingFieldIssue[] = checks
    .filter((c) => !c.ok)
    .map((c) => ({
      field: c.field,
      label: c.label,
      reason: c.reason,
      policyId: 'POL-CMP-01',
      suggestion: c.suggestion,
    }));

  if (details.priority === 'critical' && (!details.urgencyReason || details.urgencyReason.trim().length < 6)) {
    missingFields.push({
      field: 'urgencyReason',
      label: 'Urgency Justification',
      reason: 'Critical priority tags require a written business-impact reason to prevent queue gaming (POL-PRI-07).',
      policyId: 'POL-PRI-07',
      suggestion: 'Describe the delay impact if this request waits for the normal queue.',
    });
  }

  const totalChecked = checks.length;
  const passedCount = checks.filter((c) => c.ok).length;
  const scorePercent = Math.round((passedCount / totalChecked) * 100);

  return {
    isComplete: missingFields.length === 0,
    scorePercent,
    requiredFieldsChecked: checks.map((c) => c.label),
    missingFields,
  };
}

export function evaluatePolicies(
  details: ExtractedRequestDetails,
  policies: PolicyRule[],
  budgets: BudgetAccount[],
  vendors: VendorRecord[]
): PolicyEvaluationItem[] {
  const results: PolicyEvaluationItem[] = [];
  const completeness = evaluateCompleteness(details);
  const amount = details.estimatedCostInr ?? 0;

  // 1. Completeness policy
  results.push({
    policyId: 'POL-CMP-01',
    policyTitle: findPolicyTitle(policies, 'POL-CMP-01', 'Mandatory Request Completeness Gate'),
    outcome: completeness.isComplete ? 'pass' : 'block',
    explanation: completeness.isComplete
      ? 'All mandatory fields present before routing into approval stages.'
      : `Missing ${completeness.missingFields.length} required detail(s): ${completeness.missingFields
          .map((m) => m.label)
          .join(', ')}.`,
    triggeredAction: completeness.isComplete
      ? 'Cleared to enter policy routing & execution.'
      : 'Submission blocked until missing details are supplied.',
    requiresHumanAuth: false,
  });

  // 2. Vendor registry check
  const matchedVendor = vendors.find(
    (v) =>
      v.name.toLowerCase() === details.vendorName.trim().toLowerCase() ||
      (details.vendorName.trim().length >= 4 &&
        v.name.toLowerCase().includes(details.vendorName.trim().toLowerCase()))
  );

  if (details.vendorName.trim()) {
    if (matchedVendor && matchedVendor.approved) {
      results.push({
        policyId: 'POL-VND-04',
        policyTitle: findPolicyTitle(policies, 'POL-VND-04', 'Approved Vendor Registry Rule'),
        outcome: 'pass',
        explanation: `${matchedVendor.name} is pre-approved under contract ${matchedVendor.contractRef} (risk tier: ${matchedVendor.riskTier}).`,
        triggeredAction: 'Eligible for direct PO generation once human approvals complete.',
        requiresHumanAuth: false,
      });
    } else {
      results.push({
        policyId: 'POL-VND-04',
        policyTitle: findPolicyTitle(policies, 'POL-VND-04', 'Approved Vendor Registry Rule'),
        outcome: 'flag',
        explanation: `Vendor "${details.vendorName}" is not listed in the approved vendor registry.`,
        triggeredAction: 'Inserted Procurement Lead vendor-vetting check before financial sign-off.',
        requiresHumanAuth: true,
        requiredRole: 'Procurement Lead',
      });
    }
  }

  // Read dynamic policy thresholds so edits in Policies & Team / Insights Apply Fix take effect immediately
  const deptLimit = policies.find((p) => p.id === 'POL-FIN-02')?.thresholdAmountInr ?? 50000;
  const execLimit = policies.find((p) => p.id === 'POL-FIN-03')?.thresholdAmountInr ?? 250000;
  const fastTrackLimit = policies.find((p) => p.id === 'POL-PRI-07')?.thresholdAmountInr ?? 25000;

  // 3. Budget headroom & departmental threshold
  const deptBudget = budgets.find(
    (b) => b.department.toLowerCase() === details.department.trim().toLowerCase()
  );
  const remaining = deptBudget ? deptBudget.quarterlyCapInr - deptBudget.spentInr - deptBudget.reservedInr : null;

  if (amount > deptLimit) {
    const overBudgetNote =
      remaining !== null && amount > remaining
        ? ` Remaining uncommitted ${details.department} budget is ${formatInr(Math.max(0, remaining))} (shortfall ${formatInr(amount - Math.max(0, remaining))}).`
        : remaining !== null
          ? ` Remaining uncommitted ${details.department} budget is ${formatInr(remaining)}.`
          : '';
    results.push({
      policyId: 'POL-FIN-02',
      policyTitle: findPolicyTitle(policies, 'POL-FIN-02', 'Standard Departmental Approval Threshold'),
      outcome: remaining !== null && amount > remaining ? 'flag' : 'escalate',
      explanation: `Amount ${formatInr(amount)} exceeds ${formatInr(deptLimit)} Department Manager threshold.${overBudgetNote}`,
      triggeredAction: 'Added mandatory Finance Lead human authorization gate.',
      requiresHumanAuth: true,
      requiredRole: 'Finance Lead',
    });
  } else if (amount > 0) {
    results.push({
      policyId: 'POL-FIN-02',
      policyTitle: findPolicyTitle(policies, 'POL-FIN-02', 'Standard Departmental Approval Threshold'),
      outcome: 'pass',
      explanation: `Amount ${formatInr(amount)} is within ${formatInr(deptLimit)} Department Manager limit.`,
      triggeredAction: 'Department Manager human authorization suffices.',
      requiresHumanAuth: true,
      requiredRole: 'Department Manager',
    });
  }

  // 4. Executive capital gate
  if (amount > execLimit || (details.category === 'workspace_capacity' && !matchedVendor?.approved)) {
    results.push({
      policyId: 'POL-FIN-03',
      policyTitle: findPolicyTitle(policies, 'POL-FIN-03', 'Executive Capital Authorization Gate'),
      outcome: 'escalate',
      explanation:
        amount > execLimit
          ? `Financial commitment ${formatInr(amount)} exceeds ${formatInr(execLimit)} executive cap.`
          : 'Request modifies physical office workspace capacity with an unlisted vendor.',
      triggeredAction: 'Inserted Founder & CEO final human authorization gate (autonomous approval disallowed).',
      requiresHumanAuth: true,
      requiredRole: 'Founder & CEO',
    });
  } else if (details.category === 'workspace_capacity' && matchedVendor?.approved && amount <= execLimit) {
    results.push({
      policyId: 'POL-FIN-03',
      policyTitle: findPolicyTitle(policies, 'POL-FIN-03', 'Executive Capital Authorization Gate'),
      outcome: 'pass',
      explanation: `Pre-approved vendor (${matchedVendor.name}) within updated ${formatInr(execLimit)} delegated executive cap.`,
      triggeredAction: 'Delegated to Finance Lead sign-off without executive queue delay.',
      requiresHumanAuth: false,
    });
  }

  // 5. Security & sensitive data gate
  if (details.includesSensitiveData || details.category === 'security_audit') {
    results.push({
      policyId: 'POL-SEC-05',
      policyTitle: findPolicyTitle(policies, 'POL-SEC-05', 'Sensitive Data & Security Review'),
      outcome: 'escalate',
      explanation: 'Request involves sensitive data, authentication flows, or an external security audit.',
      triggeredAction: 'Added mandatory Security Lead human authorization gate and restricted audit visibility.',
      requiresHumanAuth: true,
      requiredRole: 'Security Lead',
    });
  }

  // 6. Fast-track rule (low priority, <= fastTrackLimit, approved vendor, no sensitive data)
  const canFastTrack =
    details.priority === 'low' &&
    amount > 0 &&
    amount <= fastTrackLimit &&
    Boolean(matchedVendor?.approved) &&
    !details.includesSensitiveData &&
    details.category !== 'workspace_capacity' &&
    details.category !== 'security_audit';

  if (canFastTrack) {
    results.push({
      policyId: 'POL-PRI-07',
      policyTitle: findPolicyTitle(policies, 'POL-PRI-07', 'Priority Fast-Track & Low-Value Skip Rule'),
      outcome: 'fast_track',
      explanation: `Low-priority request (${formatInr(amount)} ≤ ${formatInr(fastTrackLimit)}) from pre-approved vendor ${matchedVendor?.name}.`,
      triggeredAction: 'Skips Finance Lead and Executive review levels; decision logged for post-hoc audit.',
      requiresHumanAuth: false,
    });
  }

  return results;
}

function findPolicyTitle(policies: PolicyRule[], id: string, fallback: string): string {
  return policies.find((p) => p.id === id)?.title ?? fallback;
}

function resolveApproverWithBackup(
  approvers: ApproverProfile[],
  primaryId: string
): {
  primary: ApproverProfile;
  backup?: ApproverProfile;
  active: ApproverProfile;
  usedBackup: boolean;
} {
  const primary = approvers.find((a) => a.id === primaryId) ?? approvers[0];
  const backup = primary.backupApproverId
    ? approvers.find((a) => a.id === primary.backupApproverId)
    : undefined;
  if (!primary.available && backup && backup.available) {
    return { primary, backup, active: backup, usedBackup: true };
  }
  return { primary, backup, active: primary, usedBackup: false };
}

export function buildWorkflowPlan(
  requestId: string,
  details: ExtractedRequestDetails,
  policyReport: PolicyEvaluationItem[],
  approvers: ApproverProfile[],
  nowIso: string = new Date().toISOString(),
  policies?: PolicyRule[]
): { steps: WorkflowStep[]; isFastTracked: boolean; fastTrackReason?: string; baselineManualHours: number } {
  const isBlocked = policyReport.some((p) => p.outcome === 'block');
  const needsVendorVetting = policyReport.some((p) => p.policyId === 'POL-VND-04' && p.outcome === 'flag');
  const needsSecurity = policyReport.some((p) => p.policyId === 'POL-SEC-05');
  const needsFinance = policyReport.some(
    (p) => p.policyId === 'POL-FIN-02' && (p.outcome === 'escalate' || p.outcome === 'flag')
  );
  const needsFounder = policyReport.some(
    (p) => p.policyId === 'POL-FIN-03' && (p.outcome === 'escalate' || p.requiresHumanAuth)
  );
  const isFastTracked = policyReport.some((p) => p.outcome === 'fast_track');

  const standardSla = policies?.find((p) => p.id === 'POL-DEL-06')?.slaHoursDefault ?? 24;
  const securitySla = policies?.find((p) => p.id === 'POL-SEC-05')?.slaHoursDefault ?? standardSla;
  const fastTrackCap = policies?.find((p) => p.id === 'POL-PRI-07')?.thresholdAmountInr ?? 25000;

  const isUrgent = details.priority === 'critical' || details.priority === 'high';
  const steps: WorkflowStep[] = [];
  let order = 1;

  // Step 1: Automated vendor + budget reserve tool
  steps.push({
    id: `${requestId}-s${order}`,
    order,
    title: 'Vendor & Budget Reserve Check',
    department: 'Finance Ops',
    type: 'automated_tool',
    status: isBlocked ? 'blocked' : 'completed',
    requiresHumanAuth: false,
    toolName: 'ERP Budget & Vendor Verifier',
    toolPayloadSummary: `Validate vendor "${details.vendorName || 'Unspecified'}" and ${details.department || 'Dept'} cost center ${details.costCenter || '—'}`,
    toolResultSummary: isBlocked
      ? 'Halted at completeness gate — missing required fields.'
      : needsVendorVetting
        ? `Vendor "${details.vendorName}" not in approved registry — flagged for Procurement vetting.`
        : `Vendor "${details.vendorName}" verified; budget threshold check attached.`,
    usedBackup: false,
    slaHours: 1,
    actualHoursSpent: isBlocked ? 0 : 0.1,
    policyCitations: ['POL-VND-04', 'POL-FIN-02'],
    startedAt: nowIso,
    completedAt: isBlocked ? undefined : nowIso,
    escalationPath: 'Auto-alert Procurement Lead on vendor mismatch',
  });
  order += 1;

  // Helper to append a human approval step
  const addHumanStep = (
    title: string,
    department: string,
    primaryId: string,
    slaHours: number,
    citations: string[],
    parallel?: {
      groupId: string;
      branch: 'security' | 'finance';
      waitingInParallel: boolean;
      criticalPathHoursSaved: number;
    }
  ) => {
    const resolved = resolveApproverWithBackup(approvers, primaryId);
    const isFirstWaiting =
      !isBlocked &&
      (parallel?.waitingInParallel || !steps.some((s) => s.status === 'waiting_human'));
    const startedAt = isFirstWaiting ? nowIso : undefined;
    const dueAt =
      startedAt && slaHours > 0
        ? new Date(Date.parse(startedAt) + slaHours * 3_600_000).toISOString()
        : undefined;
    steps.push({
      id: `${requestId}-s${order}`,
      order,
      title,
      department,
      type: 'human_approval',
      status: isBlocked ? 'blocked' : isFirstWaiting ? 'waiting_human' : 'pending',
      requiresHumanAuth: true,
      primaryApproverId: resolved.primary.id,
      primaryApproverName: resolved.primary.name,
      primaryApproverRole: resolved.primary.roleTitle,
      backupApproverId: resolved.backup?.id,
      backupApproverName: resolved.backup?.name,
      activeApproverId: resolved.active.id,
      activeApproverName: resolved.active.name,
      usedBackup: resolved.usedBackup,
      slaHours,
      actualHoursSpent: 0,
      policyCitations: resolved.usedBackup ? [...citations, 'POL-DEL-06'] : citations,
      startedAt,
      dueAt,
      parallelGroupId: parallel?.groupId,
      parallelBranch: parallel?.branch,
      parallelCriticalPathHoursSaved: parallel?.criticalPathHoursSaved,
      decisionNote: resolved.usedBackup
        ? `Primary approver ${resolved.primary.name} unavailable; routed to Backup Approver ${resolved.backup?.name}.`
        : undefined,
      escalationPath: resolved.backup
        ? `${resolved.primary.name} -> Backup: ${resolved.backup.name} (after ${slaHours}h SLA)`
        : `${resolved.primary.name} (no backup configured)`,
    });
    order += 1;
  };

  // Department manager review
  addHumanStep(
    'Department Manager Review',
    'Operations',
    'apr-kavita',
    isUrgent ? Math.min(8, standardSla) : standardSla,
    ['POL-CMP-01']
  );

  if (needsVendorVetting) {
    addHumanStep(
      'Unlisted Vendor Compliance Check',
      'Procurement',
      'apr-arjun',
      isUrgent ? Math.min(12, standardSla) : standardSla,
      ['POL-VND-04']
    );
  }

  if (needsSecurity) {
    addHumanStep(
      'Security & Data Scope Sign-Off',
      'Security',
      'apr-meera',
      isUrgent ? Math.min(12, securitySla) : securitySla,
      ['POL-SEC-05'],
      needsFinance
        ? {
            groupId: 'security-finance',
            branch: 'security',
            waitingInParallel: true,
            criticalPathHoursSaved: 14,
          }
        : undefined
    );
  }

  if (isFastTracked) {
    steps.push({
      id: `${requestId}-s${order}`,
      order,
      title: 'Finance & Executive Review (Skipped)',
      department: 'Finance',
      type: 'human_approval',
      status: 'skipped_fasttrack',
      requiresHumanAuth: false,
      usedBackup: false,
      slaHours: 0,
      actualHoursSpent: 0,
      policyCitations: ['POL-PRI-07'],
      decisionNote: `Fast-track applied: ≤ ${formatInr(fastTrackCap)} low-priority request with approved vendor.`,
      escalationPath: 'Audited post-hoc by Finance',
    });
    order += 1;
  } else {
    if (needsFinance) {
      addHumanStep(
        'Finance Budget Sign-Off',
        'Finance',
        'apr-priya',
        isUrgent ? Math.min(12, standardSla) : standardSla,
        ['POL-FIN-02'],
        needsSecurity
          ? {
              groupId: 'security-finance',
              branch: 'finance',
              waitingInParallel: true,
              criticalPathHoursSaved: 14,
            }
          : undefined
      );
    }
    if (needsFounder) {
      addHumanStep(
        'Founder Capital Authorization',
        'Executive',
        'apr-vikram',
        isUrgent ? Math.min(18, standardSla) : standardSla,
        ['POL-FIN-03']
      );
    }
  }

  // Final automated PO + acknowledgement tool
  steps.push({
    id: `${requestId}-s${order}`,
    order,
    title: 'Issue PO & Dispatch Acknowledgement',
    department: 'Procurement',
    type: 'automated_tool',
    status: isBlocked ? 'blocked' : 'pending',
    requiresHumanAuth: false,
    toolName: 'Purchase Order Generator & Mailer',
    toolPayloadSummary: `Create PO for ${details.vendorName || 'Vendor'} (${formatInr(details.estimatedCostInr)}) and email ${details.requestorEmail || 'requestor'}`,
    usedBackup: false,
    slaHours: 1,
    actualHoursSpent: 0,
    policyCitations: ['POL-VND-04'],
    escalationPath: 'Retry queue then alert Ops Admin',
  });

  // Historical baseline manual hours estimate for before/after dashboard
  const baselineManualHours = needsFounder ? 336 : needsSecurity ? 240 : needsFinance ? 168 : 96;

  return {
    steps,
    isFastTracked,
    fastTrackReason: isFastTracked
      ? `Low-priority spend ≤ ${formatInr(fastTrackCap)} with approved vendor ${details.vendorName}.`
      : undefined,
    baselineManualHours,
  };
}

export function sortQueueByPriority(requests: WorkflowRequest[]): WorkflowRequest[] {
  return [...requests].sort((a, b) => {
    const statusWeight = (s: WorkflowRequest['status']) => {
      if (s === 'in_review') return 0;
      if (s === 'info_needed') return 1;
      if (s === 'draft_incomplete' || s === 'blocked_policy') return 2;
      return 3;
    };
    const swDiff = statusWeight(a.status) - statusWeight(b.status);
    if (swDiff !== 0) return swDiff;

    const pDiff = PRIORITY_RANK[a.extracted.priority] - PRIORITY_RANK[b.extracted.priority];
    if (pDiff !== 0) return pDiff;

    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function applyWorkflowAction(
  request: WorkflowRequest,
  action: WorkflowActionType,
  approvers: ApproverProfile[],
  actorName: string,
  note: string,
  nowIso: string = new Date().toISOString()
): {
  updatedRequest: WorkflowRequest;
  auditEntries: AuditLogEntry[];
  notifications: NotificationRecord[];
} {
  const req: WorkflowRequest = JSON.parse(JSON.stringify(request));
  const auditEntries: AuditLogEntry[] = [];
  const notifications: NotificationRecord[] = [];

  const actorWaitingIdx = req.steps.findIndex(
    (s) =>
      (s.status === 'waiting_human' ||
        s.status === 'escalated_backup' ||
        s.status === 'info_requested') &&
      s.activeApproverName?.toLowerCase() === actorName.toLowerCase()
  );
  const activeIdx =
    actorWaitingIdx >= 0
      ? actorWaitingIdx
      : req.steps.findIndex(
          (s) =>
            s.status === 'waiting_human' ||
            s.status === 'escalated_backup' ||
            s.status === 'info_requested'
        );
  const currentStep = activeIdx >= 0 ? req.steps[activeIdx] : undefined;

  const pushAudit = (
    partial: Omit<AuditLogEntry, 'id' | 'requestId' | 'requestTitle' | 'timestamp'>
  ) => {
    auditEntries.push({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}-${auditEntries.length}`,
      requestId: req.id,
      requestTitle: req.extracted.title,
      timestamp: nowIso,
      ...partial,
    });
  };

  const pushNotification = (
    kind: NotificationRecord['kind'],
    recipientName: string,
    recipientEmail: string,
    subject: string,
    message: string
  ) => {
    notifications.push({
      id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}-${notifications.length}`,
      requestId: req.id,
      recipientEmail: recipientEmail || 'ops@example.com',
      recipientName,
      channel: 'email_sim',
      subject,
      message,
      sentAt: nowIso,
      kind,
    });
    req.acknowledgementsSent += 1;
  };

  if (action === 'escalate_backup') {
    if (!currentStep) {
      throw new Error('No active human approval step available to escalate.');
    }
    const primary = approvers.find((a) => a.id === currentStep.primaryApproverId);
    const backup = currentStep.backupApproverId
      ? approvers.find((a) => a.id === currentStep.backupApproverId)
      : primary?.backupApproverId
        ? approvers.find((a) => a.id === primary.backupApproverId)
        : undefined;
    if (!backup) {
      throw new Error('No backup approver configured for this step.');
    }
    currentStep.activeApproverId = backup.id;
    currentStep.activeApproverName = backup.name;
    currentStep.usedBackup = true;
    currentStep.status = 'waiting_human';
    currentStep.decisionNote = note || `Escalated from ${currentStep.primaryApproverName} to Backup Approver ${backup.name} (POL-DEL-06).`;
    if (!currentStep.policyCitations.includes('POL-DEL-06')) {
      currentStep.policyCitations.push('POL-DEL-06');
    }
    req.updatedAt = nowIso;

    pushAudit({
      action: 'backup_escalated',
      actorName,
      actorRole: 'Delegation Engine',
      department: currentStep.department,
      stageTitle: currentStep.title,
      policyId: 'POL-DEL-06',
      explanation: `Reassigned from ${currentStep.primaryApproverName} to Backup Approver ${backup.name}. ${note || 'Primary unavailable / SLA breach.'}`,
      durationHours: currentStep.actualHoursSpent,
    });
    pushNotification(
      'escalation',
      backup.name,
      backup.email,
      `Action required: ${req.code} escalated to you`,
      `${req.extracted.title} (${formatInr(req.extracted.estimatedCostInr)}) escalated from ${currentStep.primaryApproverName} under POL-DEL-06.`
    );
    return { updatedRequest: req, auditEntries, notifications };
  }

  if (action === 'simulate_sla_timeout') {
    if (!currentStep) {
      throw new Error('No active approval step available to simulate SLA timeout.');
    }
    const targetHours = Math.max(currentStep.actualHoursSpent + 6, currentStep.slaHours + 4);
    currentStep.actualHoursSpent = Number(targetHours.toFixed(1));
    req.updatedAt = nowIso;

    const primary = approvers.find((a) => a.id === currentStep.primaryApproverId);
    const backup = currentStep.backupApproverId
      ? approvers.find((a) => a.id === currentStep.backupApproverId)
      : primary?.backupApproverId
        ? approvers.find((a) => a.id === primary.backupApproverId)
        : undefined;

    if (!currentStep.usedBackup && backup) {
      const prevHolder = currentStep.activeApproverName || currentStep.primaryApproverName || 'Primary Approver';
      currentStep.activeApproverId = backup.id;
      currentStep.activeApproverName = backup.name;
      currentStep.usedBackup = true;
      currentStep.status = 'waiting_human';
      currentStep.decisionNote = `SLA timeout (${currentStep.actualHoursSpent}h > ${currentStep.slaHours}h SLA). Auto-escalated from ${prevHolder} to Backup Approver ${backup.name}.`;
      if (!currentStep.policyCitations.includes('POL-DEL-06')) {
        currentStep.policyCitations.push('POL-DEL-06');
      }
      pushAudit({
        action: 'sla_timeout_simulated',
        actorName: 'SLA Monitor',
        actorRole: 'Delegation Engine',
        department: currentStep.department,
        stageTitle: currentStep.title,
        policyId: 'POL-DEL-06',
        durationHours: currentStep.actualHoursSpent,
        explanation: `SLA breached (${currentStep.actualHoursSpent}h / ${currentStep.slaHours}h target). Auto-escalated from ${prevHolder} to Backup Approver ${backup.name}.`,
      });
      pushNotification(
        'escalation',
        backup.name,
        backup.email,
        `SLA Escalation: ${req.code} moved to Backup Approver`,
        `${currentStep.title} breached its ${currentStep.slaHours}h SLA (${currentStep.actualHoursSpent}h elapsed) and auto-delegated to you under POL-DEL-06.`
      );
    } else {
      currentStep.decisionNote = `Extended SLA breach (${currentStep.actualHoursSpent}h > ${currentStep.slaHours}h). Executive reminder dispatched while keeping human sign-off required.`;
      pushAudit({
        action: 'sla_timeout_simulated',
        actorName: 'SLA Monitor',
        actorRole: 'Escalation Engine',
        department: currentStep.department,
        stageTitle: currentStep.title,
        policyId: 'POL-DEL-06',
        durationHours: currentStep.actualHoursSpent,
        explanation: `Backup approver already assigned; sent high-priority breach alert without bypassing human authorization.`,
      });
      pushNotification(
        'escalation',
        currentStep.activeApproverName || 'Approver',
        approvers.find((a) => a.id === currentStep.activeApproverId)?.email || 'ops@example.com',
        `Overdue Alert: ${req.code} (${currentStep.actualHoursSpent}h elapsed)`,
        `Reminder: human authorization is still required at ${currentStep.title}.`
      );
    }
    return { updatedRequest: req, auditEntries, notifications };
  }

  if (action === 'request_info') {
    if (!currentStep) {
      throw new Error('No active approval step available to request info.');
    }
    if (!note.trim()) {
      throw new Error('A clarification question is required when requesting details.');
    }
    currentStep.status = 'info_requested';
    currentStep.decisionNote = note.trim();
    req.status = 'info_needed';
    req.pendingQuestion = note.trim();
    req.clarificationLoops += 1;
    req.updatedAt = nowIso;

    pushAudit({
      action: 'info_requested',
      actorName: actorName || currentStep.activeApproverName || 'Approver',
      actorRole: currentStep.primaryApproverRole || 'Approver',
      department: currentStep.department,
      stageTitle: currentStep.title,
      policyId: 'POL-CMP-01',
      explanation: `Clarification loop #${req.clarificationLoops}: ${note.trim()}`,
      durationHours: currentStep.actualHoursSpent,
    });
    pushNotification(
      'info_request',
      req.extracted.requestorName,
      req.extracted.requestorEmail,
      `Clarification needed on ${req.code}`,
      `Question from ${actorName || currentStep.activeApproverName}: ${note.trim()}`
    );
    return { updatedRequest: req, auditEntries, notifications };
  }

  if (action === 'resubmit') {
    if (req.status !== 'info_needed' || !currentStep) {
      throw new Error('Only workflows waiting for clarification can be resubmitted.');
    }
    currentStep.status = 'waiting_human';
    currentStep.startedAt = nowIso;
    currentStep.dueAt =
      currentStep.slaHours > 0
        ? new Date(Date.parse(nowIso) + currentStep.slaHours * 3_600_000).toISOString()
        : undefined;
    currentStep.reminderSentAt = undefined;
    currentStep.overdueAlertSentAt = undefined;
    currentStep.escalateAfterAt = undefined;
    currentStep.decisionNote = `Requestor replied: ${note.trim() || 'Additional details attached.'}`;
    req.status = 'in_review';
    req.pendingQuestion = undefined;
    req.updatedAt = nowIso;

    pushAudit({
      action: 'request_resubmitted',
      actorName: actorName || req.extracted.requestorName,
      actorRole: 'Requestor',
      department: req.extracted.department,
      stageTitle: currentStep.title,
      policyId: 'POL-CMP-01',
      explanation: `Resubmitted with requested details: ${note.trim() || 'Verified info attached.'}`,
    });
    pushNotification(
      'acknowledgement',
      currentStep.activeApproverName || 'Approver',
      approvers.find((a) => a.id === currentStep.activeApproverId)?.email || 'ops@example.com',
      `${req.code} updated and ready for review`,
      `${req.extracted.requestorName} replied to your clarification question.`
    );
    return { updatedRequest: req, auditEntries, notifications };
  }

  if (action === 'reject') {
    if (!currentStep) {
      throw new Error('No active approval step available to reject.');
    }
    currentStep.status = 'rejected';
    currentStep.completedAt = nowIso;
    currentStep.decisionNote = note.trim() || 'Rejected during human authorization review.';
    req.status = 'rejected';
    req.completedAt = nowIso;
    req.updatedAt = nowIso;

    pushAudit({
      action: 'human_rejected',
      actorName: actorName || currentStep.activeApproverName || 'Approver',
      actorRole: currentStep.primaryApproverRole || 'Approver',
      department: currentStep.department,
      stageTitle: currentStep.title,
      policyId: currentStep.policyCitations[0],
      explanation: `Human decision: Rejected. ${note.trim() || 'Does not meet current budget or operational priority.'}`,
      durationHours: currentStep.actualHoursSpent,
    });
    pushNotification(
      'decision',
      req.extracted.requestorName,
      req.extracted.requestorEmail,
      `Decision notice: ${req.code} was rejected`,
      `Your request "${req.extracted.title}" was rejected at ${currentStep.title}. Reason: ${note.trim() || 'See audit log.'}`
    );
    return { updatedRequest: req, auditEntries, notifications };
  }

  // Approve action
  if (action === 'approve') {
    if (!currentStep) {
      throw new Error('No active human approval step pending authorization.');
    }
    if (currentStep.status === 'info_requested') {
      throw new Error('Request is waiting on requestor clarification before it can be approved.');
    }
    const elapsed = currentStep.actualHoursSpent > 0 ? currentStep.actualHoursSpent : Math.max(0.5, Number((currentStep.slaHours * 0.25).toFixed(1)));
    currentStep.status = 'completed';
    currentStep.actualHoursSpent = elapsed;
    currentStep.completedAt = nowIso;
    currentStep.decisionNote = note.trim() || `Approved by ${actorName || currentStep.activeApproverName}.`;
    req.updatedAt = nowIso;

    pushAudit({
      action: 'human_approved',
      actorName: actorName || currentStep.activeApproverName || 'Approver',
      actorRole: currentStep.usedBackup
        ? `${currentStep.activeApproverName} (Backup Approver)`
        : currentStep.primaryApproverRole || 'Approver',
      department: currentStep.department,
      stageTitle: currentStep.title,
      policyId: currentStep.policyCitations[0],
      explanation: `Human authorization granted. ${note.trim() || 'All policy checks confirmed.'}`,
      durationHours: elapsed,
    });

    // Advance workflow: skip fast-tracked, auto-execute trailing automated tools, activate next human gate
    let nextIdx = activeIdx + 1;
    while (nextIdx < req.steps.length) {
      const nextStep = req.steps[nextIdx];
      if (nextStep.status === 'skipped_fasttrack') {
        nextIdx += 1;
        continue;
      }
      if (nextStep.type === 'automated_tool') {
        const poNumber = `PO-${req.code.slice(-3)}${Math.floor(10 + Math.random() * 89)}`;
        nextStep.status = 'completed';
        nextStep.startedAt = nowIso;
        nextStep.completedAt = nowIso;
        nextStep.actualHoursSpent = 0.2;
        nextStep.toolResultSummary = `${poNumber} issued for ${req.extracted.vendorName} (${formatInr(req.extracted.estimatedCostInr)}). Auto-acknowledgement dispatched to ${req.extracted.requestorEmail}.`;
        pushAudit({
          action: 'tool_executed',
          actorName: nextStep.toolName || 'Workflow Tool',
          actorRole: 'Automated Tool',
          department: nextStep.department,
          stageTitle: nextStep.title,
          policyId: nextStep.policyCitations[0],
          explanation: nextStep.toolResultSummary,
          durationHours: 0.2,
        });
        nextIdx += 1;
        continue;
      }
      if (nextStep.type === 'human_approval') {
        if (nextStep.status === 'waiting_human') {
          break;
        }
        nextStep.status = 'waiting_human';
        nextStep.startedAt = nowIso;
        nextStep.dueAt =
          nextStep.slaHours > 0
            ? new Date(Date.parse(nowIso) + nextStep.slaHours * 3_600_000).toISOString()
            : undefined;
        const resolved = nextStep.primaryApproverId
          ? resolveApproverWithBackup(approvers, nextStep.primaryApproverId)
          : undefined;
        if (resolved && resolved.usedBackup) {
          nextStep.activeApproverId = resolved.active.id;
          nextStep.activeApproverName = resolved.active.name;
          nextStep.usedBackup = true;
          nextStep.decisionNote = `Primary ${resolved.primary.name} unavailable; auto-routed to Backup ${resolved.active.name}.`;
          pushAudit({
            action: 'backup_escalated',
            actorName: 'Delegation Engine',
            actorRole: 'Policy Automation',
            department: nextStep.department,
            stageTitle: nextStep.title,
            policyId: 'POL-DEL-06',
            explanation: `Primary approver ${resolved.primary.name} marked unavailable; routed immediately to ${resolved.active.name}.`,
          });
        }
        pushNotification(
          'approval_needed',
          nextStep.activeApproverName || 'Approver',
          approvers.find((a) => a.id === nextStep.activeApproverId)?.email || 'ops@example.com',
          `Approval needed: ${req.code} (${req.extracted.priority.toUpperCase()})`,
          `${req.extracted.title} — ${formatInr(req.extracted.estimatedCostInr)} awaiting your sign-off at ${nextStep.title}.`
        );
        break;
      }
      nextIdx += 1;
    }

    const anyRemainingHuman = req.steps.some((s) => s.status === 'waiting_human' || s.status === 'pending');
    if (!anyRemainingHuman) {
      req.status = 'approved';
      req.completedAt = nowIso;
      pushAudit({
        action: 'acknowledgement_sent',
        actorName: 'Auto-Acknowledgement Service',
        actorRole: 'System Notification',
        department: 'Operations',
        stageTitle: 'Final Confirmation',
        policyId: 'POL-CMP-01',
        explanation: `Final approval acknowledgement delivered to ${req.extracted.requestorEmail}.`,
      });
      pushNotification(
        'acknowledgement',
        req.extracted.requestorName,
        req.extracted.requestorEmail,
        `Approved & Executed: ${req.code}`,
        `Your request "${req.extracted.title}" passed all required human authorization steps and simulated PO dispatch is complete.`
      );
    }
    return { updatedRequest: req, auditEntries, notifications };
  }

  return { updatedRequest: req, auditEntries, notifications };
}

export function replayPolicyThresholds(
  requests: WorkflowRequest[],
  policies: PolicyRule[],
  budgets: BudgetAccount[],
  vendors: VendorRecord[],
  approvers: ApproverProfile[],
  thresholds: PolicyThresholds
): PolicyWhatIfResult {
  const simulatedPolicies = structuredClone(policies);
  const thresholdPolicyIds: Array<[keyof PolicyThresholds, string]> = [
    ['deptCap', 'POL-FIN-02'],
    ['executiveCap', 'POL-FIN-03'],
    ['fastTrackLimit', 'POL-PRI-07'],
  ];
  thresholdPolicyIds.forEach(([key, policyId]) => {
    const value = thresholds[key];
    if (value !== undefined) {
      const policy = simulatedPolicies.find((item) => item.id === policyId);
      if (policy) policy.thresholdAmountInr = value;
    }
  });

  let executiveDropped = 0;
  let fastTracked = 0;
  let netHoursSaved = 0;
  const changedRequests: PolicyWhatIfResult['changedRequests'] = [];
  const simulatedRequests = requests.map((request) => {
    const currentReport = evaluatePolicies(request.extracted, policies, budgets, vendors);
    const currentPlan = buildWorkflowPlan(
      request.id,
      request.extracted,
      currentReport,
      approvers,
      request.createdAt,
      policies
    );
    const simulatedReport = evaluatePolicies(
      request.extracted,
      simulatedPolicies,
      budgets,
      vendors
    );
    const simulatedPlan = buildWorkflowPlan(
      request.id,
      request.extracted,
      simulatedReport,
      approvers,
      request.createdAt,
      simulatedPolicies
    );
    const currentHuman = currentPlan.steps.filter(
      (step) => step.type === 'human_approval' && step.status !== 'skipped_fasttrack'
    );
    const simulatedHuman = simulatedPlan.steps.filter(
      (step) => step.type === 'human_approval' && step.status !== 'skipped_fasttrack'
    );
    const currentPath = currentHuman.map((step) => step.title);
    const simulatedPath = simulatedHuman.map((step) => step.title);
    const currentFounder = currentPath.some((title) => title.includes('Founder'));
    const simulatedFounder = simulatedPath.some((title) => title.includes('Founder'));
    const currentFastTrack = currentPlan.isFastTracked;
    const simulatedFastTrack = simulatedPlan.isFastTracked;
    const currentHours = currentHuman.reduce((sum, step) => sum + step.slaHours, 0);
    const simulatedHours = simulatedHuman.reduce((sum, step) => sum + step.slaHours, 0);
    const hoursSaved = Math.max(0, currentHours - simulatedHours);
    if (currentFounder && !simulatedFounder) executiveDropped += 1;
    if (!currentFastTrack && simulatedFastTrack) fastTracked += 1;
    netHoursSaved += hoursSaved;

    if (currentPath.join('|') !== simulatedPath.join('|')) {
      changedRequests.push({
        code: request.code,
        title: request.extracted.title,
        currentPath,
        simulatedPath,
        changeType: currentFounder && !simulatedFounder
          ? 'executive_to_finance'
          : simulatedFastTrack
            ? 'fast_track'
            : 'route_changed',
        hoursSaved,
      });
    }

    return {
      ...request,
      steps: simulatedPlan.steps,
      isFastTracked: simulatedPlan.isFastTracked,
      fastTrackReason: simulatedPlan.fastTrackReason,
    };
  });

  return {
    executiveDropped,
    fastTracked,
    netHoursSaved,
    currentBottleneckCount: computeProcessMetrics(requests).bottlenecks.length,
    simulatedBottleneckCount: computeProcessMetrics(simulatedRequests).bottlenecks.length,
    changedRequests,
  };
}

export function computeProcessMetrics(
  requests: WorkflowRequest[],
  appliedFixIds: string[] = []
): ProcessMetrics {
  const totalRequests = requests.length;
  const activeCount = requests.filter((r) => r.status === 'in_review').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;
  const infoNeededCount = requests.filter((r) => r.status === 'info_needed').length;
  const blockedOrRejectedCount = requests.filter(
    (r) => r.status === 'blocked_policy' || r.status === 'rejected' || r.status === 'draft_incomplete'
  ).length;

  const avgBaselineHours =
    totalRequests > 0
      ? Number((requests.reduce((acc, r) => acc + r.baselineManualHours, 0) / totalRequests).toFixed(1))
      : 0;

  const totalActualPerReq = requests.map((r) =>
    r.steps.reduce((sum, s) => sum + (s.actualHoursSpent || 0), 0)
  );
  const avgActualHours =
    totalRequests > 0
      ? Number((totalActualPerReq.reduce((a, b) => a + b, 0) / totalRequests).toFixed(1))
      : 0;

  const totalHoursSaved = Math.max(
    0,
    Math.round(
      requests.reduce(
        (sum, r, i) => sum + Math.max(0, r.baselineManualHours - totalActualPerReq[i]),
        0
      )
    )
  );

  const timeSavedPercent =
    avgBaselineHours > 0
      ? Math.max(0, Math.round(((avgBaselineHours - avgActualHours) / avgBaselineHours) * 100))
      : 0;

  const avgLoopsPerRequest =
    totalRequests > 0
      ? Number((requests.reduce((sum, r) => sum + r.clarificationLoops, 0) / totalRequests).toFixed(2))
      : 0;

  const backupEscalationCount = requests.reduce(
    (sum, r) => sum + r.steps.filter((s) => s.usedBackup).length,
    0
  );
  const fastTrackedCount = requests.filter((r) => r.isFastTracked).length;
  const acknowledgementCount = requests.reduce((sum, r) => sum + r.acknowledgementsSent, 0);

  // Aggregate dwell time per stage
  const stageMap = new Map<
    string,
    {
      stageTitle: string;
      department: string;
      totalHours: number;
      slaSum: number;
      count: number;
      escalations: number;
    }
  >();

  for (const r of requests) {
    for (const s of r.steps) {
      if (s.status === 'skipped_fasttrack' || s.status === 'pending' || s.status === 'blocked') {
        continue;
      }
      const key = s.title;
      const existing = stageMap.get(key) || {
        stageTitle: s.title,
        department: s.department,
        totalHours: 0,
        slaSum: 0,
        count: 0,
        escalations: 0,
      };
      existing.totalHours += s.actualHoursSpent;
      existing.slaSum += s.slaHours || 1;
      existing.count += 1;
      if (s.usedBackup) existing.escalations += 1;
      stageMap.set(key, existing);
    }
  }

  const stageMetrics: StageMetricRow[] = Array.from(stageMap.values())
    .map((m) => {
      const avgHours = Number((m.totalHours / m.count).toFixed(1));
      const slaHours = Number((m.slaSum / m.count).toFixed(1));
      return {
        stageTitle: m.stageTitle,
        department: m.department,
        avgHours,
        slaHours,
        requestCount: m.count,
        escalationCount: m.escalations,
        isBottleneck: avgHours > slaHours * 1.35 && avgHours >= 4,
      };
    })
    .sort((a, b) => b.avgHours - a.avgHours);

  const bottlenecks: BottleneckInsight[] = stageMetrics
    .filter((s) => s.isBottleneck)
    .map((s) => {
      const delayFactor = Number((s.avgHours / Math.max(1, s.slaHours)).toFixed(1));
      const isExecutive = s.stageTitle.toLowerCase().includes('founder');
      const isSecurity = s.stageTitle.toLowerCase().includes('security');
      const id = isExecutive ? 'fix-founder-cap' : isSecurity ? 'fix-security-sla' : `fix-${s.department.toLowerCase()}`;
      return {
        id,
        stageTitle: s.stageTitle,
        department: s.department,
        avgDwellHours: s.avgHours,
        slaTargetHours: s.slaHours,
        delayFactor,
        affectedCount: s.requestCount,
        severity: delayFactor >= 2.2 ? 'critical' : 'warning',
        rootCause: isExecutive
          ? 'Single executive approver handles all commitments above ₹2.5L without time-boxed delegation, creating multi-day queues.'
          : isSecurity
            ? 'Unlisted external vendor reviews require manual scope verification by a single Security Lead.'
            : 'Manual review wait times exceed configured SLA target.',
        suggestedImprovement: isExecutive
          ? 'Raise Finance-delegated cap from ₹2.5L to ₹4.0L for pre-approved vendors and tighten SLA auto-escalation to 16h.'
          : isSecurity
            ? 'Tighten Security review SLA to 12h with automatic backup delegation and parallel intake check.'
            : 'Enable automatic Backup Approver escalation at 12h SLA elapsed.',
        estimatedHoursSavedPerRequest: Math.max(4, Math.round(s.avgHours - s.slaHours)),
        fixActionLabel: isExecutive
          ? 'Raise Cap to ₹4,00,000'
          : isSecurity
            ? 'Set 12h Security SLA'
            : 'Set 12h Backup SLA',
        fixPolicyId: isExecutive ? 'POL-FIN-03' : isSecurity ? 'POL-SEC-05' : 'POL-DEL-06',
        fixApplied: appliedFixIds.includes(id),
      };
    });

  return {
    totalRequests,
    activeCount,
    approvedCount,
    infoNeededCount,
    blockedOrRejectedCount,
    avgBaselineHours,
    avgActualHours,
    timeSavedPercent,
    totalHoursSaved,
    avgLoopsPerRequest,
    backupEscalationCount,
    fastTrackedCount,
    acknowledgementCount,
    stageMetrics,
    bottlenecks,
  };
}

export function applyBottleneckFix(
  policies: PolicyRule[],
  fixId: string,
  actorName: string,
  nowIso: string = new Date().toISOString()
): { updatedPolicies: PolicyRule[]; auditEntry: AuditLogEntry; summary: string } {
  const updatedPolicies: PolicyRule[] = JSON.parse(JSON.stringify(policies));
  let summary = '';
  let policyId = 'POL-DEL-06';
  let department = 'Operations';
  let stageTitle = 'Delegation Policy';

  if (fixId === 'fix-founder-cap') {
    policyId = 'POL-FIN-03';
    department = 'Executive';
    stageTitle = 'Founder Capital Authorization';
    const pol = updatedPolicies.find((p) => p.id === 'POL-FIN-03');
    if (pol) {
      const prev = pol.thresholdAmountInr ?? 250000;
      pol.thresholdAmountInr = 400000;
      pol.clause =
        'Any financial commitment exceeding ₹4,00,000 (or workspace expansion via unlisted vendor) requires Founder / Executive human authorization. Pre-approved vendors up to ₹4,00,000 delegate to Finance Lead.';
      summary = `Raised POL-FIN-03 executive authorization threshold from ${formatInr(prev)} to ₹4,00,000 for pre-approved vendors.`;
    }
    const delPol = updatedPolicies.find((p) => p.id === 'POL-DEL-06');
    if (delPol) {
      delPol.slaHoursDefault = 16;
    }
  } else if (fixId === 'fix-security-sla') {
    policyId = 'POL-SEC-05';
    department = 'Security';
    stageTitle = 'Security & Data Scope Sign-Off';
    const pol = updatedPolicies.find((p) => p.id === 'POL-SEC-05');
    if (pol) {
      const prevSla = pol.slaHoursDefault ?? 16;
      pol.slaHoursDefault = 12;
      pol.actionSummary = 'Adds Security Lead human gate (12h SLA with backup escalation).';
      summary = `Updated POL-SEC-05 Security Lead review SLA from ${prevSla}h to 12h with automatic backup delegation.`;
    }
  } else {
    const pol = updatedPolicies.find((p) => p.id === 'POL-DEL-06');
    if (pol) {
      const prevSla = pol.slaHoursDefault ?? 24;
      pol.slaHoursDefault = 12;
      summary = `Updated POL-DEL-06 auto-escalation SLA from ${prevSla}h to 12h.`;
    }
  }

  return {
    updatedPolicies,
    summary: summary || 'Policy updated from bottleneck insight recommendation.',
    auditEntry: {
      id: `aud-${Date.now()}-fix`,
      requestId: 'system',
      requestTitle: 'Bottleneck Policy Improvement',
      timestamp: nowIso,
      action: 'policy_updated',
      actorName: actorName || 'Admin / Auditor',
      actorRole: 'Policy Governance',
      department,
      stageTitle,
      policyId,
      explanation: summary || 'Applied recommended policy improvement to reduce stage dwell time.',
    },
  };
}

export function filterRequestsForRole(
  requests: WorkflowRequest[],
  role: ActiveRoleContext
): WorkflowRequest[] {
  if (role.mode === 'admin_auditor') {
    return requests;
  }
  if (role.mode === 'requestor') {
    return requests.filter(
      (r) =>
        r.extracted.requestorEmail.toLowerCase() === role.actorEmail.toLowerCase() ||
        r.extracted.requestorName.toLowerCase() === role.actorName.toLowerCase()
    );
  }
  // Approver sees requests where they are primary, backup, or active approver on any step
  return requests.filter((r) =>
    r.steps.some(
      (s) =>
        s.primaryApproverId === role.id ||
        s.backupApproverId === role.id ||
        s.activeApproverId === role.id
    )
  );
}

export function findEligibleEscalationTarget(
  step: WorkflowStep,
  approvers: ApproverProfile[]
): ApproverProfile | null {
  const currentId = step.activeApproverId || step.primaryApproverId;
  const visited = new Set<string>(currentId ? [currentId] : []);

  const directBackupId =
    step.backupApproverId ||
    approvers.find((a) => a.id === step.primaryApproverId)?.backupApproverId;

  if (directBackupId && !visited.has(directBackupId)) {
    const directBackup = approvers.find((a) => a.id === directBackupId);
    if (directBackup && directBackup.available) {
      return directBackup;
    }
    if (directBackup) {
      visited.add(directBackup.id);
      // Walk backup chain to next authorized manager
      let cursorId: string | null | undefined = directBackup.backupApproverId;
      while (cursorId && !visited.has(cursorId)) {
        visited.add(cursorId);
        const candidate = approvers.find((a) => a.id === cursorId);
        if (candidate && candidate.available) {
          return candidate;
        }
        cursorId = candidate?.backupApproverId;
      }
    }
  }

  // Fallback to any available higher-limit authorized manager
  return (
    approvers
      .filter((a) => a.available && !visited.has(a.id))
      .sort((a, b) => b.maxApprovalLimitInr - a.maxApprovalLimitInr)[0] ?? null
  );
}

export function evaluateSlaDeadlines(
  requests: WorkflowRequest[],
  approvers: ApproverProfile[],
  nowIso: string = new Date().toISOString(),
  graceMinutes: number = 30
): {
  changedCount: number;
  auditEntries: AuditLogEntry[];
  notifications: NotificationRecord[];
} {
  const nowMs = Date.parse(nowIso);
  const safeGraceMs = Math.max(0, graceMinutes) * 60_000;
  const auditEntries: AuditLogEntry[] = [];
  const notifications: NotificationRecord[] = [];
  let changedCount = 0;

  for (const req of requests) {
    if (req.status !== 'in_review') continue;

    for (const step of req.steps) {
      if (
        (step.status !== 'waiting_human' && step.status !== 'escalated_backup') ||
        step.slaHours <= 0
      ) {
        continue;
      }

      if (!step.startedAt) {
        step.startedAt = req.updatedAt || req.createdAt;
        changedCount += 1;
      }
      if (!step.dueAt) {
        const startMs = Date.parse(step.startedAt);
        if (Number.isFinite(startMs)) {
          step.dueAt = new Date(startMs + step.slaHours * 3_600_000).toISOString();
          changedCount += 1;
        }
      }

      const startMs = Date.parse(step.startedAt);
      const dueMs = step.dueAt ? Date.parse(step.dueAt) : NaN;
      if (!Number.isFinite(startMs) || !Number.isFinite(dueMs)) continue;

      const elapsedHours = Math.max(0, (nowMs - startMs) / 3_600_000);
      const reminderThresholdHours = step.slaHours * 0.75;

      // 1. Pre-deadline reminder (e.g. at 3h of a 4h deadline)
      if (
        elapsedHours >= reminderThresholdHours &&
        nowMs < dueMs &&
        !step.reminderSentAt
      ) {
        step.reminderSentAt = nowIso;
        changedCount += 1;

        const activeApprover = approvers.find((a) => a.id === step.activeApproverId);
        const remainingHrs = Math.max(0.1, Number(((dueMs - nowMs) / 3_600_000).toFixed(1)));
        notifications.push({
          id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}-${notifications.length}`,
          requestId: req.id,
          recipientEmail: activeApprover?.email || 'ops@example.com',
          recipientName: step.activeApproverName || 'Approver',
          channel: 'email_sim',
          subject: `SLA Reminder: ${req.code} due in ${remainingHrs}h`,
          message: `${req.extracted.title} at ${step.title} is approaching its ${step.slaHours}h deadline (${remainingHrs}h remaining).`,
          sentAt: nowIso,
          kind: 'approval_needed',
        });
        auditEntries.push({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}-${auditEntries.length}`,
          requestId: req.id,
          requestTitle: req.extracted.title,
          timestamp: nowIso,
          action: 'policy_evaluated',
          actorName: 'SLA Monitor',
          actorRole: 'Automatic Reminder',
          department: step.department,
          stageTitle: step.title,
          policyId: 'POL-DEL-06',
          explanation: `Pre-deadline reminder sent to ${step.activeApproverName || 'Approver'} (${remainingHrs}h remaining before ${step.slaHours}h SLA).`,
        });
      }

      // 2. Time limit reached — FIRST send urgent SMS/WhatsApp "Out of Time" alert to current approver
      if (nowMs >= dueMs && !step.overdueAlertSentAt && !step.escalatedAt && !step.usedBackup) {
        step.overdueAlertSentAt = nowIso;
        step.escalateAfterAt = new Date(nowMs + safeGraceMs).toISOString();
        step.actualHoursSpent = Number(Math.max(step.actualHoursSpent, elapsedHours).toFixed(1));
        req.updatedAt = nowIso;
        changedCount += 1;

        const activeApprover = approvers.find((a) => a.id === step.activeApproverId);
        const graceLabel =
          graceMinutes > 0 ? `Please respond within ${graceMinutes} min before auto-escalation.` : 'Auto-escalation queued.';
        notifications.push({
          id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}-${notifications.length}`,
          requestId: req.id,
          recipientEmail: activeApprover?.email || 'ops@example.com',
          recipientName: step.activeApproverName || 'Approver',
          channel: 'whatsapp_sim',
          subject: `OUT OF TIME: ${req.code} approval overdue`,
          message: `KaryaSetu Alert: You are out of time to approve ${req.code} ("${req.extracted.title}"). ${graceLabel}`,
          sentAt: nowIso,
          kind: 'escalation',
        });
        auditEntries.push({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}-${auditEntries.length}`,
          requestId: req.id,
          requestTitle: req.extracted.title,
          timestamp: nowIso,
          action: 'policy_evaluated',
          actorName: 'SLA Monitor',
          actorRole: 'Overdue Phone Alert',
          department: step.department,
          stageTitle: step.title,
          policyId: 'POL-DEL-06',
          explanation: `SLA deadline reached for ${step.activeApproverName || 'Approver'}. Urgent SMS/WhatsApp alert sent (${graceMinutes} min grace period before backup escalation).`,
          durationHours: step.actualHoursSpent,
        });

        // If graceMinutes is 0, fall straight through to escalation
        if (safeGraceMs > 0) {
          continue;
        }
      }

      // 3. Grace period passed with no response — escalate to second (backup) approver
      const escalateAtMs = step.escalateAfterAt ? Date.parse(step.escalateAfterAt) : dueMs;
      if (
        nowMs >= dueMs &&
        nowMs >= escalateAtMs &&
        step.overdueAlertSentAt &&
        !step.escalatedAt &&
        !step.usedBackup
      ) {
        const target = findEligibleEscalationTarget(step, approvers);
        if (!target) continue;

        const originalApprover = step.activeApproverName || step.primaryApproverName || 'Primary Approver';
        const reason = `No response after ${step.slaHours}h SLA and ${graceMinutes} min grace alert; automatically forwarded to ${target.name}.`;

        step.escalatedFromApproverName = originalApprover;
        step.activeApproverId = target.id;
        step.activeApproverName = target.name;
        step.usedBackup = true;
        step.status = 'escalated_backup';
        step.escalatedAt = nowIso;
        step.escalationReason = reason;
        step.actualHoursSpent = Number(Math.max(step.actualHoursSpent, elapsedHours).toFixed(1));
        if (!step.policyCitations.includes('POL-DEL-06')) {
          step.policyCitations.push('POL-DEL-06');
        }
        step.decisionNote = reason;
        req.updatedAt = nowIso;
        changedCount += 1;

        notifications.push(
          {
            id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}-${notifications.length}`,
            requestId: req.id,
            recipientEmail: target.email,
            recipientName: target.name,
            channel: 'whatsapp_sim',
            subject: `Escalated to You: ${req.code} (${step.title})`,
            message: `KaryaSetu Escalation: ${req.code} ("${req.extracted.title}") was forwarded from ${originalApprover} after no response to the overdue alert.`,
            sentAt: nowIso,
            kind: 'escalation',
          },
          {
            id: `ntf-${Date.now()}-${Math.floor(Math.random() * 10000)}-${notifications.length + 1}`,
            requestId: req.id,
            recipientEmail: req.extracted.requestorEmail || 'ops@example.com',
            recipientName: req.extracted.requestorName,
            channel: 'email_sim',
            subject: `Update: ${req.code} escalated to ${target.name}`,
            message: `Your request at ${step.title} received no response from ${originalApprover} after the overdue alert and was forwarded to ${target.name}.`,
            sentAt: nowIso,
            kind: 'escalation',
          }
        );

        auditEntries.push({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}-${auditEntries.length}`,
          requestId: req.id,
          requestTitle: req.extracted.title,
          timestamp: nowIso,
          action: 'backup_escalated',
          actorName: 'SLA Monitor',
          actorRole: 'Automatic Escalation',
          department: step.department,
          stageTitle: step.title,
          policyId: 'POL-DEL-06',
          explanation: `Original approver: ${originalApprover}. Backup/Manager: ${target.name}. Reason: ${reason}`,
          durationHours: step.actualHoursSpent,
        });
      }
    }
  }

  return { changedCount, auditEntries, notifications };
}

export function canActOnStep(step: WorkflowStep | undefined, role: ActiveRoleContext): boolean {
  if (!step) return false;
  if (role.mode === 'admin_auditor') return true;
  if (role.mode === 'requestor') return false;
  return step.activeApproverId === role.id || step.backupApproverId === role.id;
}

export function buildAuditCsv(logs: AuditLogEntry[]): string {
  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = [
    'Timestamp',
    'Request ID',
    'Request Title',
    'Action',
    'Actor',
    'Role',
    'Department',
    'Stage',
    'Policy ID',
    'Duration (h)',
    'Explanation',
  ].join(',');
  const rows = logs.map((l) =>
    [
      escape(l.timestamp),
      escape(l.requestId),
      escape(l.requestTitle),
      escape(l.action),
      escape(l.actorName),
      escape(l.actorRole),
      escape(l.department),
      escape(l.stageTitle),
      escape(l.policyId),
      escape(l.durationHours),
      escape(l.explanation),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
