import type {
  AuditActionType,
  PolicyOutcome,
  RequestCategory,
  RequestPriority,
  StepStatus,
  WorkflowStatus,
} from '../shared/types';

export const CATEGORY_LABELS: Record<RequestCategory, string> = {
  procurement: 'Procurement',
  workspace_capacity: 'Workspace & Capacity',
  software_saas: 'Software & SaaS',
  security_audit: 'Security Audit',
  hardware_it: 'IT Hardware',
};

export const PRIORITY_META: Record<RequestPriority, { label: string; colorClass: string }> = {
  critical: { label: 'Critical', colorClass: 'text-red-700 font-semibold' },
  high: { label: 'High', colorClass: 'text-amber-700 font-semibold' },
  normal: { label: 'Normal', colorClass: 'text-slate-700 font-medium' },
  low: { label: 'Low', colorClass: 'text-slate-500 font-medium' },
};

export const WORKFLOW_STATUS_META: Record<WorkflowStatus, { label: string; colorClass: string }> = {
  draft_incomplete: { label: 'Incomplete', colorClass: 'text-red-700 font-medium' },
  in_review: { label: 'In Review', colorClass: 'text-blue-700 font-medium' },
  info_needed: { label: 'Info Needed', colorClass: 'text-amber-700 font-medium' },
  approved: { label: 'Approved', colorClass: 'text-emerald-700 font-medium' },
  rejected: { label: 'Rejected', colorClass: 'text-red-700 font-medium' },
  blocked_policy: { label: 'Policy Blocked', colorClass: 'text-red-700 font-medium' },
};

export const STEP_STATUS_META: Record<StepStatus, { label: string; colorClass: string }> = {
  pending: { label: 'Pending', colorClass: 'text-slate-500' },
  waiting_human: { label: 'Awaiting Approval', colorClass: 'text-blue-700 font-semibold' },
  completed: { label: 'Completed', colorClass: 'text-emerald-700 font-medium' },
  escalated_backup: { label: 'Escalated to Backup', colorClass: 'text-amber-700 font-medium' },
  skipped_fasttrack: { label: 'Skipped (Fast-Track)', colorClass: 'text-slate-500' },
  rejected: { label: 'Rejected', colorClass: 'text-red-700 font-semibold' },
  info_requested: { label: 'Clarification Requested', colorClass: 'text-amber-700 font-semibold' },
  blocked: { label: 'Blocked', colorClass: 'text-red-700 font-medium' },
};

export const POLICY_OUTCOME_META: Record<PolicyOutcome, { label: string; colorClass: string }> = {
  pass: { label: 'Pass', colorClass: 'text-emerald-700 font-semibold' },
  flag: { label: 'Flagged', colorClass: 'text-amber-700 font-semibold' },
  escalate: { label: 'Approval Required', colorClass: 'text-blue-700 font-semibold' },
  block: { label: 'Blocked', colorClass: 'text-red-700 font-semibold' },
  fast_track: { label: 'Fast-Track', colorClass: 'text-emerald-700 font-semibold' },
};

export const AUDIT_ACTION_LABELS: Record<AuditActionType, string> = {
  request_received: 'Request Received',
  ai_extracted: 'AI Extracted',
  rule_parsed: 'Rule Parsed',
  completeness_blocked: 'Completeness Blocked',
  completeness_passed: 'Completeness Passed',
  policy_evaluated: 'Policy Evaluated',
  stage_skipped: 'Stage Skipped',
  tool_executed: 'Tool Executed',
  human_approved: 'Human Approved',
  human_rejected: 'Human Rejected',
  info_requested: 'Info Requested',
  request_resubmitted: 'Resubmitted',
  backup_escalated: 'Backup Escalated',
  acknowledgement_sent: 'Acknowledgement Sent',
  availability_changed: 'Availability Changed',
  policy_updated: 'Policy Updated',
  sla_timeout_simulated: 'SLA Timeout Escalated',
  critical_override: 'Critical Queue Override',
  contact_redacted: 'Contact Redacted',
};

export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateOnly(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
