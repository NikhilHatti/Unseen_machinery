import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_APPROVERS,
  SEED_BUDGETS,
  SEED_POLICIES,
  SEED_REQUESTS,
  SEED_VENDORS,
} from './seedData';
import {
  applyBottleneckFix,
  applyWorkflowAction,
  buildAuditCsv,
  buildWorkflowPlan,
  canActOnStep,
  computeProcessMetrics,
  evaluateCompleteness,
  evaluatePolicies,
  evaluateSlaDeadlines,
  filterRequestsForRole,
  ruleBasedParseRequest,
  replayPolicyThresholds,
  sortQueueByPriority,
} from './workflowEngine';

test('ruleBasedParseRequest extracts Nayeem intern workspace fields accurately', () => {
  const raw = `From: nayeem.hr@example.com
Subject: Urgent desk space for 20 interns
Department: HR & People
Cost Center: CC-HR-2026-Q1
Quantity: 20 interns
Estimated Cost: INR 340000
Vendor: WorkNest Interiors
Needed By: 2027-01-25
Priority: critical
Reason for urgency: Avoid onboarding idle time.
Justification: Office fits 50 desks and we need 10 extra workstations.`;

  const extracted = ruleBasedParseRequest(raw);
  assert.equal(extracted.category, 'workspace_capacity');
  assert.equal(extracted.department, 'HR & People');
  assert.equal(extracted.estimatedCostInr, 340000);
  assert.equal(extracted.vendorName, 'WorkNest Interiors');
  assert.equal(extracted.costCenter, 'CC-HR-2026-Q1');
  assert.equal(extracted.priority, 'critical');
  assert.equal(extracted.includesSensitiveData, false);
});

test('evaluateCompleteness blocks incomplete requests and lists exact missing fields', () => {
  const raw = 'From: samar.sales@example.com\nSubject: Need new laptops soon\nPlease buy laptops quickly.';
  const extracted = ruleBasedParseRequest(raw);
  const report = evaluateCompleteness(extracted);
  assert.equal(report.isComplete, false);
  assert.ok(report.missingFields.length >= 4);
  const labels = report.missingFields.map((m) => m.label);
  assert.ok(labels.includes('Cost Center'));
  assert.ok(labels.includes('Estimated Cost (INR)'));
  assert.ok(labels.includes('Vendor Name'));
});

test('evaluatePolicies triggers executive gate for > 2.5L and fast-track for low priority <= 25k', () => {
  const highValue = ruleBasedParseRequest(`From: nayeem.hr@example.com
Subject: Intern desks
Department: HR & People
Cost Center: CC-HR-2026-Q1
Quantity: 10
Estimated Cost: INR 340000
Vendor: WorkNest Interiors
Needed By: 2027-01-25
Priority: critical
Reason for urgency: Onboarding date fixed.
Justification: Expansion for 20 incoming engineering interns.`);
  const highReport = evaluatePolicies(highValue, SEED_POLICIES, SEED_BUDGETS, SEED_VENDORS);
  assert.ok(highReport.some((p) => p.policyId === 'POL-FIN-03' && p.requiresHumanAuth));

  const lowValue = ruleBasedParseRequest(`From: deepa.ops@example.com
Subject: Office stationery
Department: Operations
Cost Center: CC-OPS-102
Quantity: 15
Estimated Cost: INR 12500
Vendor: Apex Office Supply
Needed By: 2027-01-30
Priority: low
Justification: Routine quarterly replenishment for meeting rooms.`);
  const lowReport = evaluatePolicies(lowValue, SEED_POLICIES, SEED_BUDGETS, SEED_VENDORS);
  assert.ok(lowReport.some((p) => p.policyId === 'POL-PRI-07' && p.outcome === 'fast_track'));
});

test('buildWorkflowPlan routes to backup approver when primary is unavailable', () => {
  const approvers = SEED_APPROVERS.map((a) =>
    a.id === 'apr-kavita' ? { ...a, available: false } : a
  );
  const details = ruleBasedParseRequest(`From: deepa.ops@example.com
Subject: Office stationery
Department: Operations
Cost Center: CC-OPS-102
Quantity: 15
Estimated Cost: INR 12500
Vendor: Apex Office Supply
Needed By: 2027-01-30
Priority: low
Justification: Routine quarterly replenishment for meeting rooms.`);
  const report = evaluatePolicies(details, SEED_POLICIES, SEED_BUDGETS, SEED_VENDORS);
  const plan = buildWorkflowPlan('req-test', details, report, approvers, '2026-12-19T00:00:00Z');
  const managerStep = plan.steps.find((s) => s.title === 'Department Manager Review');
  assert.ok(managerStep);
  assert.equal(managerStep.usedBackup, true);
  assert.equal(managerStep.activeApproverId, 'apr-rohan');
  assert.ok(managerStep.policyCitations.includes('POL-DEL-06'));
  assert.equal(plan.isFastTracked, true);
});

test('applyWorkflowAction completes human approval, executes PO tool, and sends acknowledgement', () => {
  const target = SEED_REQUESTS.find((r) => r.id === 'req-1001');
  assert.ok(target);
  const result = applyWorkflowAction(
    target,
    'approve',
    SEED_APPROVERS,
    'Vikram Desai',
    'Approved for onboarding Bay B',
    '2026-12-19T01:00:00Z'
  );
  assert.equal(result.updatedRequest.status, 'approved');
  assert.ok(result.auditEntries.some((a) => a.action === 'human_approved'));
  assert.ok(result.auditEntries.some((a) => a.action === 'tool_executed'));
  assert.ok(result.notifications.some((n) => n.kind === 'acknowledgement'));
});

test('applyWorkflowAction request_info increments clarification loop count', () => {
  const target = SEED_REQUESTS.find((r) => r.id === 'req-1001');
  assert.ok(target);
  const res = applyWorkflowAction(
    target,
    'request_info',
    SEED_APPROVERS,
    'Vikram Desai',
    'Can we split installation across two phases?',
    '2026-12-19T01:00:00Z'
  );
  assert.equal(res.updatedRequest.status, 'info_needed');
  assert.equal(res.updatedRequest.clarificationLoops, target.clarificationLoops + 1);
  assert.ok(res.auditEntries.some((a) => a.action === 'info_requested'));
});

test('computeProcessMetrics flags Founder approval bottleneck with improvement suggestion', () => {
  const metrics = computeProcessMetrics(SEED_REQUESTS);
  assert.ok(metrics.timeSavedPercent > 50);
  assert.ok(metrics.bottlenecks.length >= 1);
  const founderBottleneck = metrics.bottlenecks.find((b) =>
    b.stageTitle.includes('Founder')
  );
  assert.ok(founderBottleneck);
  assert.ok(founderBottleneck.avgDwellHours > founderBottleneck.slaTargetHours);
  assert.ok(founderBottleneck.suggestedImprovement.length > 10);
});

test('sortQueueByPriority ranks critical in-review requests above routine ones', () => {
  const sorted = sortQueueByPriority(SEED_REQUESTS);
  assert.equal(sorted[0].extracted.priority, 'critical');
  assert.equal(sorted[0].status, 'in_review');
});

test('buildAuditCsv escapes commas and quotes cleanly', () => {
  const csv = buildAuditCsv([
    {
      id: '1',
      requestId: 'req-1',
      requestTitle: 'Chairs, "Ergonomic"',
      timestamp: '2026-12-19T00:00:00Z',
      action: 'human_approved',
      actorName: 'Vikram',
      actorRole: 'Founder',
      department: 'Executive',
      stageTitle: 'Final Gate',
      explanation: 'Approved, split invoice',
    },
  ]);
  assert.ok(csv.includes('"Chairs, ""Ergonomic"""'));
  assert.ok(csv.includes('"Approved, split invoice"'));
});

test('applyBottleneckFix raises POL-FIN-03 to 4L and updates evaluatePolicies delegation', () => {
  const fixed = applyBottleneckFix(SEED_POLICIES, 'fix-founder-cap', 'Admin / Auditor', '2026-12-19T02:00:00Z');
  const fin03 = fixed.updatedPolicies.find((p) => p.id === 'POL-FIN-03');
  assert.equal(fin03?.thresholdAmountInr, 400000);
  assert.equal(fixed.auditEntry.action, 'policy_updated');

  const nayeem = ruleBasedParseRequest(`From: nayeem.hr@example.com
Subject: Intern desks
Department: HR & People
Cost Center: CC-HR-2026-Q1
Quantity: 10
Estimated Cost: INR 340000
Vendor: WorkNest Interiors
Needed By: 2027-01-25
Priority: critical
Reason for urgency: Onboarding date fixed.
Justification: Expansion for 20 incoming engineering interns.`);
  const reportAfterFix = evaluatePolicies(nayeem, fixed.updatedPolicies, SEED_BUDGETS, SEED_VENDORS);
  const founderGate = reportAfterFix.find((p) => p.policyId === 'POL-FIN-03');
  assert.equal(founderGate?.outcome, 'pass');
  assert.equal(founderGate?.requiresHumanAuth, false);

  const planAfterFix = buildWorkflowPlan(
    'req-after-fix',
    nayeem,
    reportAfterFix,
    SEED_APPROVERS,
    '2026-12-19T02:00:00Z',
    fixed.updatedPolicies
  );
  assert.equal(
    planAfterFix.steps.some((s) => s.title.includes('Founder')),
    false
  );
});

test('applyWorkflowAction simulate_sla_timeout breaches SLA and escalates to Backup Approver 2', () => {
  const target = SEED_REQUESTS.find((r) => r.id === 'req-1001');
  assert.ok(target);
  const waitingBefore = target.steps.find((s) => s.status === 'waiting_human');
  assert.ok(waitingBefore);
  assert.equal(waitingBefore.usedBackup, false);

  const res = applyWorkflowAction(
    target,
    'simulate_sla_timeout',
    SEED_APPROVERS,
    'SLA Monitor',
    '',
    '2026-12-19T03:00:00Z'
  );
  const waitingAfter = res.updatedRequest.steps.find((s) => s.id === waitingBefore.id);
  assert.ok(waitingAfter);
  assert.ok(waitingAfter.actualHoursSpent > waitingAfter.slaHours);
  assert.equal(waitingAfter.usedBackup, true);
  assert.equal(waitingAfter.activeApproverId, waitingBefore.backupApproverId);
  assert.ok(waitingAfter.policyCitations.includes('POL-DEL-06'));
  assert.ok(res.auditEntries.some((a) => a.action === 'sla_timeout_simulated'));
  assert.ok(res.notifications.some((n) => n.kind === 'escalation'));
});

test('filterRequestsForRole and canActOnStep enforce visibility and authorization boundaries', () => {
  const adminRole = {
    mode: 'admin_auditor' as const,
    id: 'role-admin',
    label: 'Admin / Auditor',
    actorName: 'Admin / Auditor',
    actorEmail: 'audit@example.com',
    roleTitle: 'Governance Auditor',
  };
  const nayeemRole = {
    mode: 'requestor' as const,
    id: 'role-nayeem',
    label: 'Requestor: Nayeem Khan',
    actorName: 'Nayeem Khan',
    actorEmail: 'nayeem.hr@example.com',
    roleTitle: 'HR Requestor',
  };
  const priyaRole = {
    mode: 'approver' as const,
    id: 'apr-priya',
    label: 'Priya Sharma (Finance Lead)',
    actorName: 'Priya Sharma',
    actorEmail: 'priya.sharma@example.com',
    roleTitle: 'Finance Lead',
  };

  assert.equal(filterRequestsForRole(SEED_REQUESTS, adminRole).length, SEED_REQUESTS.length);
  const nayeemVisible = filterRequestsForRole(SEED_REQUESTS, nayeemRole);
  assert.equal(nayeemVisible.length, 1);
  assert.equal(nayeemVisible[0].id, 'req-1001');

  const req1001Step = nayeemVisible[0].steps.find((s) => s.status === 'waiting_human');
  assert.equal(canActOnStep(req1001Step, adminRole), true);
  assert.equal(canActOnStep(req1001Step, nayeemRole), false);
  // Priya is Backup Approver 2 for Vikram Desai on req-1001
  assert.equal(canActOnStep(req1001Step, priyaRole), true);
});

test('parallel security and finance gates both wait and allow either approver to sign off', () => {
  const details = {
    ...SEED_REQUESTS[0].extracted,
    category: 'security_audit' as const,
    estimatedCostInr: 340000,
  };
  const report = evaluatePolicies(details, SEED_POLICIES, SEED_BUDGETS, SEED_VENDORS);
  const plan = buildWorkflowPlan(
    'parallel-test',
    details,
    report,
    SEED_APPROVERS,
    '2026-12-20T00:00:00Z',
    SEED_POLICIES
  );
  const parallel = plan.steps.filter((step) => step.parallelGroupId === 'security-finance');
  assert.equal(parallel.length, 2);
  assert.ok(parallel.every((step) => step.status === 'waiting_human'));
  assert.equal(parallel[0].parallelBranch, 'security');
  assert.equal(parallel[1].parallelBranch, 'finance');

  const result = applyWorkflowAction(
    {
      ...SEED_REQUESTS[0],
      id: 'parallel-test',
      steps: plan.steps,
      status: 'in_review',
    },
    'approve',
    SEED_APPROVERS,
    'Meera Kulkarni',
    'Security scope approved.'
  );
  const finance = result.updatedRequest.steps.find(
    (step) => step.parallelBranch === 'finance'
  );
  assert.equal(finance?.status, 'waiting_human');
  assert.equal(
    result.updatedRequest.steps.find((step) => step.parallelBranch === 'security')?.status,
    'completed'
  );
});

test('replayPolicyThresholds counterfactually drops executive review', () => {
  const result = replayPolicyThresholds(
    SEED_REQUESTS,
    SEED_POLICIES,
    SEED_BUDGETS,
    SEED_VENDORS,
    SEED_APPROVERS,
    { executiveCap: 500000 }
  );
  assert.ok(result.executiveDropped >= 1);
  assert.ok(result.changedRequests.some((change) => change.code === 'WF-2026-101'));
});

test('ruleBasedParseRequest handles natural-language smart request detection offline', () => {
  const raw =
    'Hi, I need 3 laptops for the engineering team by next Friday. Our budget is around 2 lakh. TechNova can supply them. This is urgent because new employees are joining.';
  const extracted = ruleBasedParseRequest(raw);
  assert.equal(extracted.category, 'hardware_it');
  assert.equal(extracted.quantity, 3);
  assert.equal(extracted.department, 'Engineering');
  assert.equal(extracted.estimatedCostInr, 200000);
  assert.equal(extracted.vendorName, 'TechNova Systems');
  assert.match(extracted.neededByDate, /^202\d-\d{2}-\d{2}$/);
  assert.equal(extracted.priority, 'high');
  assert.equal(extracted.businessJustification, 'New employees are joining');
  assert.equal(extracted.costCenter, '');

  const monitors = ruleBasedParseRequest('Please order five monitors ASAP for 50k.');
  assert.equal(monitors.category, 'hardware_it');
  assert.equal(monitors.quantity, 5);
  assert.equal(monitors.estimatedCostInr, 50000);
  assert.equal(monitors.priority, 'high');
});

test('evaluateSlaDeadlines sends reminder at 75%, overdue SMS/WhatsApp alert at SLA, then auto-escalates after grace period', () => {
  const req = structuredClone(SEED_REQUESTS[0]);
  const waiting = req.steps.find((s) => s.status === 'waiting_human');
  assert.ok(waiting);

  const start = new Date('2026-12-20T00:00:00.000Z');
  waiting.slaHours = 4;
  waiting.startedAt = start.toISOString();
  waiting.dueAt = new Date(start.getTime() + 4 * 3_600_000).toISOString();
  waiting.usedBackup = false;
  waiting.escalatedAt = undefined;
  waiting.reminderSentAt = undefined;
  waiting.overdueAlertSentAt = undefined;
  waiting.escalateAfterAt = undefined;
  waiting.activeApproverId = 'apr-kavita';
  waiting.activeApproverName = 'Kavita Rao';
  waiting.primaryApproverId = 'apr-kavita';
  waiting.primaryApproverName = 'Kavita Rao';
  waiting.backupApproverId = 'apr-rohan';
  waiting.backupApproverName = 'Rohan Joshi';

  // At 3h (75% of 4h): reminder sent
  const at3h = new Date(start.getTime() + 3 * 3_600_000).toISOString();
  const remRes1 = evaluateSlaDeadlines([req], SEED_APPROVERS, at3h, 30);
  assert.equal(remRes1.changedCount, 1);
  assert.equal(remRes1.notifications.length, 1);
  assert.ok(waiting.reminderSentAt);

  // At 3.5h: no duplicate reminder
  const at35h = new Date(start.getTime() + 3.5 * 3_600_000).toISOString();
  const remRes2 = evaluateSlaDeadlines([req], SEED_APPROVERS, at35h, 30);
  assert.equal(remRes2.changedCount, 0);

  // At 4.1h (past SLA, within 30m grace): urgent SMS/WhatsApp alert sent, NOT escalated yet
  const at41h = new Date(start.getTime() + 4.1 * 3_600_000).toISOString();
  const alertRes1 = evaluateSlaDeadlines([req], SEED_APPROVERS, at41h, 30);
  assert.equal(alertRes1.changedCount, 1);
  assert.equal(alertRes1.notifications.length, 1);
  assert.equal(alertRes1.notifications[0].channel, 'whatsapp_sim');
  assert.ok(waiting.overdueAlertSentAt);
  assert.ok(waiting.escalateAfterAt);
  assert.equal(waiting.status, 'waiting_human');
  assert.equal(waiting.activeApproverId, 'apr-kavita');

  // At 4.2h: still in grace period, no duplicate alert or early escalation
  const at42h = new Date(start.getTime() + 4.2 * 3_600_000).toISOString();
  const alertRes2 = evaluateSlaDeadlines([req], SEED_APPROVERS, at42h, 30);
  assert.equal(alertRes2.changedCount, 0);

  // At 4.6h (after 30m grace period): auto-escalated to backup approver
  const at46h = new Date(start.getTime() + 4.6 * 3_600_000).toISOString();
  const escRes1 = evaluateSlaDeadlines([req], SEED_APPROVERS, at46h, 30);
  assert.equal(escRes1.changedCount, 1);
  assert.equal(waiting.status, 'escalated_backup');
  assert.equal(waiting.activeApproverId, 'apr-rohan');
  assert.equal(waiting.activeApproverName, 'Rohan Joshi');
  assert.equal(waiting.escalatedFromApproverName, 'Kavita Rao');
  assert.equal(escRes1.notifications.length, 2); // backup + requester
  assert.equal(escRes1.notifications[0].channel, 'whatsapp_sim');
  assert.equal(escRes1.auditEntries[0].action, 'backup_escalated');

  // At 5h: no duplicate escalation
  const at5h = new Date(start.getTime() + 5 * 3_600_000).toISOString();
  const escRes2 = evaluateSlaDeadlines([req], SEED_APPROVERS, at5h, 30);
  assert.equal(escRes2.changedCount, 0);

  // Backup approver can approve the escalated step
  const approved = applyWorkflowAction(req, 'approve', SEED_APPROVERS, 'Rohan Joshi', 'Approved after escalation', at5h);
  const completed = approved.updatedRequest.steps.find((s) => s.id === waiting.id);
  assert.equal(completed?.status, 'completed');
});
