export type RequestCategory =
  | 'procurement'
  | 'workspace_capacity'
  | 'software_saas'
  | 'security_audit'
  | 'hardware_it';

export type RequestPriority = 'critical' | 'high' | 'normal' | 'low';

export type WorkflowStatus =
  | 'draft_incomplete'
  | 'in_review'
  | 'info_needed'
  | 'approved'
  | 'rejected'
  | 'blocked_policy';

export type StepStatus =
  | 'pending'
  | 'waiting_human'
  | 'completed'
  | 'escalated_backup'
  | 'skipped_fasttrack'
  | 'rejected'
  | 'info_requested'
  | 'blocked';

export type StepType = 'automated_tool' | 'human_approval' | 'notification';

export type PolicyOutcome = 'pass' | 'flag' | 'escalate' | 'block' | 'fast_track';

export type AuditActionType =
  | 'request_received'
  | 'ai_extracted'
  | 'rule_parsed'
  | 'completeness_blocked'
  | 'completeness_passed'
  | 'policy_evaluated'
  | 'stage_skipped'
  | 'tool_executed'
  | 'human_approved'
  | 'human_rejected'
  | 'info_requested'
  | 'request_resubmitted'
  | 'backup_escalated'
  | 'acknowledgement_sent'
  | 'availability_changed'
  | 'policy_updated'
  | 'sla_timeout_simulated'
  | 'critical_override'
  | 'contact_redacted';

export type WorkspaceRoleMode = 'admin_auditor' | 'requestor' | 'approver';

export interface ActiveRoleContext {
  mode: WorkspaceRoleMode;
  id: string;
  label: string;
  actorName: string;
  actorEmail: string;
  roleTitle: string;
  department?: string;
}

export interface PolicyRule {
  id: string;
  title: string;
  category: 'budget' | 'approval' | 'vendor' | 'completeness' | 'security' | 'delegation';
  clause: string;
  thresholdAmountInr?: number;
  slaHoursDefault?: number;
  editableThreshold?: boolean;
  editableSla?: boolean;
  appliesToCategories?: RequestCategory[];
  mandatoryForHighValue?: boolean;
  actionSummary: string;
  effectiveDate: string;
}

export interface ApproverProfile {
  id: string;
  name: string;
  roleTitle: string;
  department: string;
  email: string;
  phone?: string;
  backupApproverId: string | null;
  available: boolean;
  unavailableReason?: string;
  maxApprovalLimitInr: number;
}

export interface BudgetAccount {
  department: string;
  quarterlyCapInr: number;
  spentInr: number;
  reservedInr: number;
}

export interface VendorRecord {
  id: string;
  name: string;
  category: RequestCategory;
  approved: boolean;
  riskTier: 'low' | 'medium' | 'high';
  maxAutoOrderInr: number;
  contractRef: string;
}

export interface ExtractedRequestDetails {
  title: string;
  category: RequestCategory;
  department: string;
  requestorName: string;
  requestorEmail: string;
  requestorPhone?: string;
  estimatedCostInr: number | null;
  quantity: number | null;
  vendorName: string;
  neededByDate: string;
  priority: RequestPriority;
  hasExplicitPriority?: boolean;
  prioritySignal?: string;
  urgencyReason: string;
  businessJustification: string;
  costCenter: string;
  includesSensitiveData: boolean;
  headcountImpact: number | null;
  confidenceNote: string;
}

export interface MissingFieldIssue {
  field: keyof ExtractedRequestDetails | 'vendorName';
  label: string;
  reason: string;
  policyId: string;
  suggestion: string;
}

export interface CompletenessReport {
  isComplete: boolean;
  scorePercent: number;
  requiredFieldsChecked: string[];
  missingFields: MissingFieldIssue[];
}

export interface PolicyEvaluationItem {
  policyId: string;
  policyTitle: string;
  outcome: PolicyOutcome;
  explanation: string;
  triggeredAction: string;
  requiresHumanAuth: boolean;
  requiredRole?: string;
}

export interface WorkflowStep {
  id: string;
  order: number;
  title: string;
  department: string;
  type: StepType;
  status: StepStatus;
  requiresHumanAuth: boolean;
  toolName?: string;
  toolPayloadSummary?: string;
  toolResultSummary?: string;
  primaryApproverId?: string;
  primaryApproverName?: string;
  primaryApproverRole?: string;
  backupApproverId?: string;
  backupApproverName?: string;
  activeApproverId?: string;
  activeApproverName?: string;
  usedBackup: boolean;
  slaHours: number;
  actualHoursSpent: number;
  predictedWaitHours?: number;
  policyCitations: string[];
  startedAt?: string;
  dueAt?: string;
  reminderSentAt?: string;
  overdueAlertSentAt?: string;
  escalateAfterAt?: string;
  escalatedAt?: string;
  escalatedFromApproverName?: string;
  escalationReason?: string;
  completedAt?: string;
  decisionNote?: string;
  escalationPath: string;
  parallelGroupId?: string;
  parallelBranch?: 'security' | 'finance';
  parallelCriticalPathHoursSaved?: number;
}

export interface NotificationRecord {
  id: string;
  requestId: string;
  recipientEmail: string;
  recipientName: string;
  channel: 'in_app' | 'email_sim' | 'slack_sim' | 'sms' | 'whatsapp' | 'sms_sim' | 'whatsapp_sim';
  subject: string;
  message: string;
  sentAt: string;
  kind: 'acknowledgement' | 'approval_needed' | 'escalation' | 'info_request' | 'decision';
}

export interface AuditLogEntry {
  id: string;
  requestId: string;
  requestTitle: string;
  timestamp: string;
  action: AuditActionType;
  actorName: string;
  actorRole: string;
  department: string;
  stageTitle: string;
  policyId?: string;
  explanation: string;
  durationHours?: number;
  metadataNote?: string;
}

export interface WorkflowRequest {
  id: string;
  code: string;
  rawText: string;
  sourceChannel: 'email_paste' | 'intake_form';
  extractionMethod: 'gemini_ai' | 'rule_based';
  extracted: ExtractedRequestDetails;
  completeness: CompletenessReport;
  policyReport: PolicyEvaluationItem[];
  status: WorkflowStatus;
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  baselineManualHours: number;
  clarificationLoops: number;
  hasFinancialCommitment: boolean;
  isFastTracked: boolean;
  fastTrackReason?: string;
  pendingQuestion?: string;
  acknowledgementsSent: number;
  budgetReserved?: boolean;
  criticalEscalationNote?: string;
  privacyRedacted?: boolean;
  redactedAt?: string;
  shadowSimulation?: ShadowSimulationReport;
}

export interface ShadowStepPrediction {
  stepId: string;
  stepTitle: string;
  department: string;
  predictedWaitHours: number;
  slaHours: number;
  queueDepth: number;
  latencyRangeLabel: string;
  isBottleneck: boolean;
  reason: string;
  policyCitations: string[];
}

export interface ShadowOptimization {
  id: string;
  title: string;
  description: string;
  policyId: string;
  policyCitation: string;
  originalHours: number;
  optimizedHours: number;
  hoursSaved: number;
  patch: Partial<Pick<ExtractedRequestDetails, 'vendorName' | 'priority' | 'urgencyReason'>>;
}

export interface ShadowSimulationReport {
  simulatedAt: string;
  historicalSampleSize: number;
  totalEstimatedHours: number;
  estimatedCompletionLabel: string;
  slaBreachProbability: number;
  riskLevel: 'high' | 'medium' | 'low';
  bottleneckStep: ShadowStepPrediction | null;
  stepPredictions: ShadowStepPrediction[];
  optimization: ShadowOptimization | null;
  appliedOptimizationId?: string;
  appliedPolicyCitation?: string;
}

export interface BottleneckInsight {
  id: string;
  stageTitle: string;
  department: string;
  avgDwellHours: number;
  slaTargetHours: number;
  delayFactor: number;
  affectedCount: number;
  severity: 'critical' | 'warning';
  rootCause: string;
  suggestedImprovement: string;
  estimatedHoursSavedPerRequest: number;
  fixActionLabel: string;
  fixPolicyId: string;
  fixApplied: boolean;
}

export interface StageMetricRow {
  stageTitle: string;
  department: string;
  avgHours: number;
  slaHours: number;
  requestCount: number;
  escalationCount: number;
  isBottleneck: boolean;
}

export interface ProcessMetrics {
  totalRequests: number;
  activeCount: number;
  approvedCount: number;
  infoNeededCount: number;
  blockedOrRejectedCount: number;
  avgBaselineHours: number;
  avgActualHours: number;
  timeSavedPercent: number;
  totalHoursSaved: number;
  avgLoopsPerRequest: number;
  backupEscalationCount: number;
  fastTrackedCount: number;
  acknowledgementCount: number;
  stageMetrics: StageMetricRow[];
  bottlenecks: BottleneckInsight[];
}

export interface SampleRequestTemplate {
  id: string;
  label: string;
  subtitle: string;
  rawText: string;
  sourceChannel: 'email_paste' | 'intake_form';
}

export interface AppStatePayload {
  requests: WorkflowRequest[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationRecord[];
  policies: PolicyRule[];
  approvers: ApproverProfile[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  metrics: ProcessMetrics;
  appliedFixIds: string[];
  autoRedactContact: boolean;
}

export interface PolicyThresholds {
  deptCap?: number;
  executiveCap?: number;
  fastTrackLimit?: number;
}

export interface PolicyWhatIfChange {
  code: string;
  title: string;
  currentPath: string[];
  simulatedPath: string[];
  changeType: 'executive_to_finance' | 'fast_track' | 'route_changed';
  hoursSaved: number;
}

export interface PolicyWhatIfResult {
  executiveDropped: number;
  fastTracked: number;
  netHoursSaved: number;
  currentBottleneckCount: number;
  simulatedBottleneckCount: number;
  changedRequests: PolicyWhatIfChange[];
}

export type WorkflowActionType =
  | 'approve'
  | 'reject'
  | 'request_info'
  | 'escalate_backup'
  | 'resubmit'
  | 'simulate_sla_timeout';
