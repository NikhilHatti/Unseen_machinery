import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';

dotenv.config();
if (!process.env.GEMINI_API_KEY) {
  dotenv.config({ path: path.resolve(process.cwd(), 'src/.env') });
}
import { createServer as createViteServer } from 'vite';
import { extractRequestWithGemini } from './server/gemini';
import { buildStatePayload, loadStore, resetStore, saveStore } from './server/store';
import {
  applyBottleneckFix,
  applyWorkflowAction,
  buildWorkflowPlan,
  evaluateCompleteness,
  evaluatePolicies,
  formatInr,
  ruleBasedParseRequest,
} from './src/shared/workflowEngine';
import type {
  ExtractedRequestDetails,
  RequestCategory,
  RequestPriority,
  WorkflowActionType,
  WorkflowRequest,
} from './src/shared/types';

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_ACTIONS: WorkflowActionType[] = [
  'approve',
  'reject',
  'request_info',
  'escalate_backup',
  'resubmit',
  'simulate_sla_timeout',
];
const ALLOWED_CATEGORIES: RequestCategory[] = [
  'procurement',
  'workspace_capacity',
  'software_saas',
  'security_audit',
  'hardware_it',
];
const ALLOWED_PRIORITIES: RequestPriority[] = ['critical', 'high', 'normal', 'low'];

function sanitizeDetails(input: Record<string, unknown>): ExtractedRequestDetails {
  const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const num = (v: unknown) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const categoryRaw = str(input.category, 40) as RequestCategory;
  const priorityRaw = str(input.priority, 20) as RequestPriority;

  return {
    title: str(input.title, 120) || 'Untitled Workflow Request',
    category: ALLOWED_CATEGORIES.includes(categoryRaw) ? categoryRaw : 'procurement',
    department: str(input.department, 80),
    requestorName: str(input.requestorName, 100) || 'Unknown Requestor',
    requestorEmail: str(input.requestorEmail, 120),
    estimatedCostInr: num(input.estimatedCostInr),
    quantity: num(input.quantity),
    vendorName: str(input.vendorName, 120),
    neededByDate: str(input.neededByDate, 20),
    priority: ALLOWED_PRIORITIES.includes(priorityRaw) ? priorityRaw : 'normal',
    urgencyReason: str(input.urgencyReason, 300),
    businessJustification: str(input.businessJustification, 500),
    costCenter: str(input.costCenter, 40).toUpperCase(),
    includesSensitiveData: Boolean(input.includesSensitiveData),
    headcountImpact: num(input.headcountImpact),
    confidenceNote: str(input.confidenceNote, 240),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/state', (_req: Request, res: Response) => {
    const store = loadStore();
    res.json(buildStatePayload(store));
  });

  app.post('/api/requests/analyze', async (req: Request, res: Response) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      const mode = req.body?.mode === 'rule_based' ? 'rule_based' : 'gemini';

      if (!rawText || rawText.length < 10) {
        res.status(400).json({ error: 'Please enter a request message of at least 10 characters.' });
        return;
      }
      if (rawText.length > 6000) {
        res.status(400).json({ error: 'Request message exceeds maximum length of 6,000 characters.' });
        return;
      }

      const store = loadStore();
      let extracted: ExtractedRequestDetails;
      let extractionMethod: 'gemini_ai' | 'rule_based';

      if (mode === 'rule_based') {
        extracted = ruleBasedParseRequest(rawText);
        extractionMethod = 'rule_based';
      } else {
        extracted = await extractRequestWithGemini(rawText);
        extractionMethod = 'gemini_ai';
      }

      const completeness = evaluateCompleteness(extracted);
      const policyReport = evaluatePolicies(extracted, store.policies, store.budgets, store.vendors);
      const plan = buildWorkflowPlan(
        'preview',
        extracted,
        policyReport,
        store.approvers,
        new Date().toISOString(),
        store.policies
      );

      res.json({
        extracted,
        extractionMethod,
        completeness,
        policyReport,
        plan,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to analyze request.';
      res.status(502).json({
        error: message,
        canFallbackToRuleBased: true,
      });
    }
  });

  app.post('/api/requests/preview-policy', (req: Request, res: Response) => {
    try {
      if (!req.body?.details || typeof req.body.details !== 'object') {
        res.status(400).json({ error: 'Request details object is required.' });
        return;
      }
      const store = loadStore();
      const extracted = sanitizeDetails(req.body.details as Record<string, unknown>);
      const completeness = evaluateCompleteness(extracted);
      const policyReport = evaluatePolicies(extracted, store.policies, store.budgets, store.vendors);
      const plan = buildWorkflowPlan(
        'preview',
        extracted,
        policyReport,
        store.approvers,
        new Date().toISOString(),
        store.policies
      );
      res.json({ extracted, completeness, policyReport, plan });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payload.' });
    }
  });

  app.post('/api/requests', (req: Request, res: Response) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      if (!req.body?.details || typeof req.body.details !== 'object') {
        res.status(400).json({ error: 'Structured request details are required.' });
        return;
      }
      const sourceChannel = req.body?.sourceChannel === 'intake_form' ? 'intake_form' : 'email_paste';
      const extractionMethod = req.body?.extractionMethod === 'gemini_ai' ? 'gemini_ai' : 'rule_based';

      const store = loadStore();
      const extracted = sanitizeDetails(req.body.details as Record<string, unknown>);
      const completeness = evaluateCompleteness(extracted);
      const policyReport = evaluatePolicies(extracted, store.policies, store.budgets, store.vendors);

      // Enforce Completeness Gate F1 strictly on the server
      if (!completeness.isComplete) {
        res.status(422).json({
          error: `Submission blocked by POL-CMP-01: missing ${completeness.missingFields
            .map((m) => m.label)
            .join(', ')}.`,
          completeness,
          policyReport,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const nextNum = 101 + store.requests.length;
      const id = `req-${Date.now()}`;
      const code = `WF-2026-${nextNum}`;
      const plan = buildWorkflowPlan(id, extracted, policyReport, store.approvers, nowIso, store.policies);

      const newRequest: WorkflowRequest = {
        id,
        code,
        rawText: rawText || extracted.businessJustification,
        sourceChannel,
        extractionMethod,
        extracted,
        completeness,
        policyReport,
        status: 'in_review',
        steps: plan.steps,
        createdAt: nowIso,
        updatedAt: nowIso,
        baselineManualHours: plan.baselineManualHours,
        clarificationLoops: 0,
        hasFinancialCommitment: (extracted.estimatedCostInr ?? 0) > 0,
        isFastTracked: plan.isFastTracked,
        fastTrackReason: plan.fastTrackReason,
        acknowledgementsSent: 1,
      };

      const firstWaiting = newRequest.steps.find((s) => s.status === 'waiting_human');

      store.requests.unshift(newRequest);
      store.auditLogs.unshift(
        {
          id: `aud-${Date.now()}-1`,
          requestId: id,
          requestTitle: extracted.title,
          timestamp: nowIso,
          action: extractionMethod === 'gemini_ai' ? 'ai_extracted' : 'rule_parsed',
          actorName: extractionMethod === 'gemini_ai' ? 'Gemini Intake Extractor' : 'Rule-Based Parser',
          actorRole: 'Intake Service',
          department: extracted.department,
          stageTitle: 'Intake & Completeness Gate',
          policyId: 'POL-CMP-01',
          explanation: `All ${completeness.requiredFieldsChecked.length} mandatory details verified and passed POL-CMP-01.`,
        },
        {
          id: `aud-${Date.now()}-2`,
          requestId: id,
          requestTitle: extracted.title,
          timestamp: nowIso,
          action: plan.isFastTracked ? 'stage_skipped' : 'policy_evaluated',
          actorName: 'Policy Engine',
          actorRole: 'Rule Engine',
          department: extracted.department,
          stageTitle: 'Policy Gate',
          policyId: plan.isFastTracked ? 'POL-PRI-07' : policyReport.find((p) => p.outcome !== 'pass')?.policyId || 'POL-FIN-02',
          explanation: plan.isFastTracked
            ? `Fast-track enabled: ${plan.fastTrackReason}`
            : `Evaluated ${policyReport.length} policies; structured ${newRequest.steps.length}-step workflow with human authorization gates.`,
        },
        {
          id: `aud-${Date.now()}-3`,
          requestId: id,
          requestTitle: extracted.title,
          timestamp: nowIso,
          action: 'acknowledgement_sent',
          actorName: 'Auto-Acknowledgement Service',
          actorRole: 'System Notification',
          department: 'Operations',
          stageTitle: 'Submission Confirmation',
          policyId: 'POL-CMP-01',
          explanation: `Submission receipt sent to ${extracted.requestorEmail || extracted.requestorName}. Routed to ${firstWaiting?.activeApproverName || 'queue'}.`,
        }
      );

      store.notifications.unshift({
        id: `ntf-${Date.now()}-1`,
        requestId: id,
        recipientName: extracted.requestorName,
        recipientEmail: extracted.requestorEmail || 'requestor@example.com',
        channel: 'email_sim',
        kind: 'acknowledgement',
        subject: `Received: ${code} — ${extracted.title}`,
        message: `Your request (${formatInr(extracted.estimatedCostInr)}) passed completeness verification and is now assigned to ${firstWaiting?.activeApproverName || 'review queue'}.`,
        sentAt: nowIso,
      });

      if (firstWaiting) {
        const approver = store.approvers.find((a) => a.id === firstWaiting.activeApproverId);
        store.notifications.unshift({
          id: `ntf-${Date.now()}-2`,
          requestId: id,
          recipientName: firstWaiting.activeApproverName || 'Approver',
          recipientEmail: approver?.email || 'approver@example.com',
          channel: 'email_sim',
          kind: 'approval_needed',
          subject: `Action Required: ${code} (${extracted.priority.toUpperCase()})`,
          message: `${extracted.title} from ${extracted.department} (${formatInr(extracted.estimatedCostInr)}) awaits your human authorization.`,
          sentAt: nowIso,
        });
      }

      saveStore(store);
      res.status(201).json({ request: newRequest, state: buildStatePayload(store) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create workflow.' });
    }
  });

  app.post('/api/requests/:id/action', (req: Request, res: Response) => {
    try {
      const requestId = req.params.id;
      const action = req.body?.action as WorkflowActionType;
      const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 500) : '';
      const actorName = typeof req.body?.actorName === 'string' ? req.body.actorName.trim().slice(0, 100) : '';

      if (!ALLOWED_ACTIONS.includes(action)) {
        res.status(400).json({ error: 'Invalid workflow action.' });
        return;
      }

      const store = loadStore();
      const idx = store.requests.findIndex((r) => r.id === requestId);
      if (idx === -1) {
        res.status(404).json({ error: 'Workflow request not found.' });
        return;
      }

      const target = store.requests[idx];
      const result = applyWorkflowAction(target, action, store.approvers, actorName, note);
      store.requests[idx] = result.updatedRequest;
      store.auditLogs.unshift(...result.auditEntries);
      store.notifications.unshift(...result.notifications);

      saveStore(store);
      res.json({ request: result.updatedRequest, state: buildStatePayload(store) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Action failed.' });
    }
  });

  app.patch('/api/approvers/:id/availability', (req: Request, res: Response) => {
    try {
      const approverId = req.params.id;
      const available = Boolean(req.body?.available);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 180) : '';

      const store = loadStore();
      const approver = store.approvers.find((a) => a.id === approverId);
      if (!approver) {
        res.status(404).json({ error: 'Approver not found.' });
        return;
      }

      approver.available = available;
      approver.unavailableReason = available ? undefined : reason || 'Out of office / unavailable';
      const nowIso = new Date().toISOString();
      let reassignedCount = 0;

      store.auditLogs.unshift({
        id: `aud-${Date.now()}-avail`,
        requestId: 'system',
        requestTitle: 'Approver Availability Update',
        timestamp: nowIso,
        action: 'availability_changed',
        actorName: approver.name,
        actorRole: approver.roleTitle,
        department: approver.department,
        stageTitle: 'Delegation Rules',
        policyId: 'POL-DEL-06',
        explanation: available
          ? `${approver.name} marked available for primary routing.`
          : `${approver.name} marked unavailable (${approver.unavailableReason}). Auto-delegation to backup enabled.`,
      });

      // Automatically escalate any currently waiting steps owned by this unavailable approver
      if (!available && approver.backupApproverId) {
        const backup = store.approvers.find((a) => a.id === approver.backupApproverId);
        if (backup) {
          for (let i = 0; i < store.requests.length; i += 1) {
            const wf = store.requests[i];
            if (wf.status !== 'in_review') continue;
            const waitingStep = wf.steps.find(
              (s) => s.status === 'waiting_human' && s.activeApproverId === approver.id
            );
            if (!waitingStep) continue;
            const result = applyWorkflowAction(
              wf,
              'escalate_backup',
              store.approvers,
              'Delegation Engine',
              `Auto-delegated because ${approver.name} was marked unavailable (${approver.unavailableReason}).`,
              nowIso
            );
            store.requests[i] = result.updatedRequest;
            store.auditLogs.unshift(...result.auditEntries);
            store.notifications.unshift(...result.notifications);
            reassignedCount += 1;
          }
        }
      }

      saveStore(store);
      res.json({ reassignedCount, state: buildStatePayload(store) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update availability.' });
    }
  });

  app.patch('/api/policies/:id', (req: Request, res: Response) => {
    try {
      const policyId = req.params.id;
      const actorName =
        typeof req.body?.actorName === 'string' && req.body.actorName.trim()
          ? req.body.actorName.trim().slice(0, 100)
          : 'Admin / Auditor';

      const store = loadStore();
      const policy = store.policies.find((p) => p.id === policyId);
      if (!policy) {
        res.status(404).json({ error: 'Policy rule not found.' });
        return;
      }

      const changes: string[] = [];

      if (req.body?.thresholdAmountInr !== undefined) {
        if (!policy.editableThreshold) {
          res.status(400).json({ error: `Policy ${policy.id} does not support an editable monetary threshold.` });
          return;
        }
        const raw = Number(req.body.thresholdAmountInr);
        if (!Number.isFinite(raw) || raw < 1000 || raw > 50_000_000) {
          res.status(400).json({ error: 'Threshold must be a number between ₹1,000 and ₹5,00,00,000.' });
          return;
        }
        const nextVal = Math.round(raw);
        const prevVal = policy.thresholdAmountInr;
        policy.thresholdAmountInr = nextVal;
        if (policy.id === 'POL-FIN-02') {
          policy.clause = `Requests up to ${formatInr(nextVal)} require Department Manager human authorization only. Requests above ${formatInr(nextVal)} require Finance Lead verification against quarterly budget caps.`;
        } else if (policy.id === 'POL-FIN-03') {
          policy.clause = `Any financial commitment exceeding ${formatInr(nextVal)} (or workspace expansion via unlisted vendor) requires Founder / Executive human authorization. Pre-approved vendors up to ${formatInr(nextVal)} delegate to Finance Lead.`;
        } else if (policy.id === 'POL-PRI-07') {
          policy.clause = `Routine low-priority requests under ${formatInr(nextVal)} from pre-approved vendors skip executive review stages. Critical/Urgent tags require a written business-impact reason logged for audit.`;
        }
        changes.push(`threshold ${formatInr(prevVal)} → ${formatInr(nextVal)}`);
      }

      if (req.body?.slaHoursDefault !== undefined) {
        if (!policy.editableSla) {
          res.status(400).json({ error: `Policy ${policy.id} does not support an editable SLA target.` });
          return;
        }
        const raw = Number(req.body.slaHoursDefault);
        if (!Number.isFinite(raw) || raw < 1 || raw > 720) {
          res.status(400).json({ error: 'SLA target must be between 1 and 720 hours.' });
          return;
        }
        const nextSla = Math.round(raw);
        const prevSla = policy.slaHoursDefault;
        policy.slaHoursDefault = nextSla;
        if (policy.id === 'POL-SEC-05') {
          policy.actionSummary = `Adds Security Lead human gate (${nextSla}h SLA with backup escalation).`;
        } else if (policy.id === 'POL-DEL-06') {
          policy.clause = `When a primary approver is marked unavailable or exceeds the stage SLA target (${nextSla}h standard), the workflow routes to the designated Backup Approver (Approver 2) and logs the delegation.`;
        }
        changes.push(`SLA ${prevSla ?? '—'}h → ${nextSla}h`);
      }

      if (changes.length === 0) {
        res.status(400).json({ error: 'Provide thresholdAmountInr or slaHoursDefault to update.' });
        return;
      }

      const nowIso = new Date().toISOString();
      store.auditLogs.unshift({
        id: `aud-${Date.now()}-pol`,
        requestId: 'system',
        requestTitle: `Policy Updated: ${policy.id}`,
        timestamp: nowIso,
        action: 'policy_updated',
        actorName,
        actorRole: 'Policy Governance',
        department: 'Governance',
        stageTitle: policy.title,
        policyId: policy.id,
        explanation: `Updated ${policy.id} (${changes.join(', ')}). Active routing and evaluation updated immediately.`,
      });

      saveStore(store);
      res.json({ policy, state: buildStatePayload(store) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update policy.' });
    }
  });

  app.post('/api/insights/apply-fix', (req: Request, res: Response) => {
    try {
      const fixId = typeof req.body?.fixId === 'string' ? req.body.fixId.trim().slice(0, 80) : '';
      const actorName =
        typeof req.body?.actorName === 'string' && req.body.actorName.trim()
          ? req.body.actorName.trim().slice(0, 100)
          : 'Admin / Auditor';

      if (!fixId || !/^fix-[a-z0-9-]+$/i.test(fixId)) {
        res.status(400).json({ error: 'Invalid bottleneck fix identifier.' });
        return;
      }

      const store = loadStore();
      if (!Array.isArray(store.appliedFixIds)) {
        store.appliedFixIds = [];
      }
      if (store.appliedFixIds.includes(fixId)) {
        res.json({ summary: 'This optimization is already applied.', state: buildStatePayload(store) });
        return;
      }

      const result = applyBottleneckFix(store.policies, fixId, actorName);
      store.policies = result.updatedPolicies;
      store.appliedFixIds.push(fixId);
      store.auditLogs.unshift(result.auditEntry);

      saveStore(store);
      res.json({ summary: result.summary, state: buildStatePayload(store) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply optimization.' });
    }
  });

  app.post('/api/reset', (_req: Request, res: Response) => {
    const fresh = resetStore();
    res.json(buildStatePayload(fresh));
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FlowLedger server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FlowLedger server:', err);
  process.exit(1);
});
