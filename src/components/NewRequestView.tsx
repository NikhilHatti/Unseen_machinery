import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  Loader2,
  Send,
  ShieldAlert,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { SAMPLE_REQUEST_TEMPLATES } from '../shared/seedData';
import type {
  ApproverProfile,
  BudgetAccount,
  CompletenessReport,
  ExtractedRequestDetails,
  PolicyEvaluationItem,
  PolicyRule,
  RequestCategory,
  RequestPriority,
  VendorRecord,
  WorkflowRequest,
  WorkflowStep,
} from '../shared/types';
import {
  buildWorkflowPlan,
  evaluateCompleteness,
  evaluatePolicies,
  formatInr,
} from '../shared/workflowEngine';
import { CATEGORY_LABELS, POLICY_OUTCOME_META, PRIORITY_META } from './formatters';
import { WorkflowDiagram } from './WorkflowDiagram';
import { animateEntrance } from './motion';
import { useI18n } from '../i18n';

interface NewRequestViewProps {
  policies: PolicyRule[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  approvers: ApproverProfile[];
  onSubmitted: (request: WorkflowRequest) => void;
}

export function NewRequestView({
  policies,
  budgets,
  vendors,
  approvers,
  onSubmitted,
}: NewRequestViewProps) {
  const { t } = useI18n();
  const [rawText, setRawText] = useState(SAMPLE_REQUEST_TEMPLATES[0].rawText);
  const [sourceChannel, setSourceChannel] = useState<'email_paste' | 'intake_form'>('email_paste');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [requiresEscalationNote, setRequiresEscalationNote] = useState(false);
  const [escalationNote, setEscalationNote] = useState('');
  const policyRowsRef = useRef<HTMLTableSectionElement>(null);
  const [extractionMethod, setExtractionMethod] = useState<'gemini_ai' | 'rule_based' | null>(null);
  const [details, setDetails] = useState<ExtractedRequestDetails | null>(null);
  const [completeness, setCompleteness] = useState<CompletenessReport | null>(null);
  const [policyReport, setPolicyReport] = useState<PolicyEvaluationItem[]>([]);
  const [previewSteps, setPreviewSteps] = useState<WorkflowStep[]>([]);

  useEffect(() => {
    const rows = policyRowsRef.current?.querySelectorAll('tr');
    if (rows) animateEntrance(rows, { duration: 280 });
  }, [policyReport]);
  const [isFastTracked, setIsFastTracked] = useState(false);

  // Re-evaluate completeness, policies, and workflow steps live whenever the user edits extracted fields
  useEffect(() => {
    if (!details) return;
    const comp = evaluateCompleteness(details);
    const pol = evaluatePolicies(details, policies, budgets, vendors);
    const plan = buildWorkflowPlan(
      'preview',
      details,
      pol,
      approvers,
      new Date().toISOString(),
      policies
    );
    setCompleteness(comp);
    setPolicyReport(pol);
    setPreviewSteps(plan.steps);
    setIsFastTracked(plan.isFastTracked);
  }, [details, policies, budgets, vendors, approvers]);

  const handleAnalyze = async (mode: 'gemini' | 'rule_based') => {
    setAnalysisError(null);
    setSubmitError(null);
    if (rawText.trim().length < 10) {
      setAnalysisError('Enter at least 10 characters describing the request.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/requests/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, mode }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setAnalysisError(payload.error || 'Failed to analyze request.');
        return;
      }
      setDetails(payload.extracted);
      setExtractionMethod(payload.extractionMethod);
      setCompleteness(payload.completeness);
      setPolicyReport(payload.policyReport);
      setPreviewSteps(payload.plan.steps);
      setIsFastTracked(payload.plan.isFastTracked);
    } catch {
      setAnalysisError('Network error reaching analysis endpoint. Try again or use rule-based parsing.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!details) return;
    setSubmitError(null);
    if (completeness && !completeness.isComplete) {
      setSubmitError(t('error.complete'));
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText,
          sourceChannel,
          extractionMethod: extractionMethod ?? 'rule_based',
          details,
          escalationNote,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.requiresEscalationNote) {
          setRequiresEscalationNote(true);
        }
        setSubmitError(payload.error || 'Unable to submit workflow request.');
        return;
      }
      onSubmitted(payload.request);
    } catch {
      setSubmitError(t('error.network'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateField = <K extends keyof ExtractedRequestDetails>(
    key: K,
    value: ExtractedRequestDetails[K]
  ) => {
    setDetails((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSubmitError(null);
  };

  const missingFieldSet = new Set(completeness?.missingFields.map((m) => m.field) ?? []);

  return (
    <div className="space-y-6">
      {/* Sample Templates Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Load a Sample Scenario</h2>
          <span className="text-xs text-slate-500">
            Test completeness blocking, executive gates, unlisted vendors, or fast-tracking
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-5">
          {SAMPLE_REQUEST_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setRawText(tpl.rawText);
                setSourceChannel(tpl.sourceChannel);
                setDetails(null);
                setCompleteness(null);
                setPolicyReport([]);
                setPreviewSteps([]);
                setAnalysisError(null);
                setSubmitError(null);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <div className="text-xs font-semibold text-slate-900 line-clamp-1">{tpl.label}</div>
              <div className="mt-1 text-[11px] text-slate-500 line-clamp-1">{tpl.subtitle}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Main Split: Intake Composer vs Live Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Incoming Request</h2>
                <p className="text-xs text-slate-500">
                  Paste an email or plain-English operational request.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSourceChannel('email_paste')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sourceChannel === 'email_paste'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => setSourceChannel('intake_form')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sourceChannel === 'intake_form'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Form Note
                </button>
              </div>
            </div>

            <label htmlFor="raw-request-input" className="sr-only">
              {t('field.raw_request')}
            </label>
            <textarea
              id="raw-request-input"
              rows={11}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t('field.raw_placeholder')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700/15"
            />

            {analysisError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-800"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <div className="space-y-1">
                    <div className="font-semibold">AI extraction unavailable</div>
                    <p>{analysisError}</p>
                    <p className="text-red-700">
                      You can retry or click &ldquo;Parse with Rules&rdquo; below to run deterministic checklist extraction.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleAnalyze('gemini')}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isAnalyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSearch className="h-3.5 w-3.5" />
                )}
                <span>{isAnalyzing ? t('field.analyzing') : t('field.analyze_ai')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAnalyze('rule_based')}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{t('field.parse_rules')}</span>
              </button>
            </div>
          </section>

          {/* Editable Extracted Details */}
          {details && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{t('field.extracted')}</h2>
                  <p className="text-xs text-slate-500">
                    Method: {extractionMethod === 'gemini_ai' ? 'Gemini AI Extractor' : 'Rule-Based Parser'} · Edit any field to satisfy policy checks.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="ext-title" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.title')}
                  </label>
                  <input
                    id="ext-title"
                    type="text"
                    value={details.title}
                    onChange={(e) => updateField('title', e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ext-dept" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.department')} {missingFieldSet.has('department') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-dept"
                    type="text"
                    value={details.department}
                    onChange={(e) => updateField('department', e.target.value)}
                    placeholder={t('field.placeholder_department')}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('department') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-cc" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.cost_center')} {missingFieldSet.has('costCenter') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-cc"
                    type="text"
                    value={details.costCenter}
                    onChange={(e) => updateField('costCenter', e.target.value.toUpperCase())}
                    placeholder={t('field.placeholder_cost_center')}
                    className={`w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('costCenter') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-cost" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.estimated_cost')} {missingFieldSet.has('estimatedCostInr') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-cost"
                    type="number"
                    min={0}
                    value={details.estimatedCostInr ?? ''}
                    onChange={(e) =>
                      updateField('estimatedCostInr', e.target.value === '' ? null : Number(e.target.value))
                    }
                    placeholder={t('field.placeholder_cost')}
                    className={`w-full rounded-lg border px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('estimatedCostInr') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-qty" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.quantity')} {missingFieldSet.has('quantity') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-qty"
                    type="number"
                    min={1}
                    value={details.quantity ?? ''}
                    onChange={(e) =>
                      updateField('quantity', e.target.value === '' ? null : Number(e.target.value))
                    }
                    placeholder={t('field.placeholder_quantity')}
                    className={`w-full rounded-lg border px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('quantity') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-vendor" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.vendor')} {missingFieldSet.has('vendorName') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-vendor"
                    type="text"
                    value={details.vendorName}
                    onChange={(e) => updateField('vendorName', e.target.value)}
                    placeholder={t('field.placeholder_vendor')}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('vendorName') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-date" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.needed_by')} {missingFieldSet.has('neededByDate') && <span className="text-red-700">*</span>}
                  </label>
                  <input
                    id="ext-date"
                    type="date"
                    value={details.neededByDate}
                    onChange={(e) => updateField('neededByDate', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('neededByDate') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="ext-category" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.category')}
                  </label>
                  <select
                    id="ext-category"
                    value={details.category}
                    onChange={(e) => updateField('category', e.target.value as RequestCategory)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ext-priority" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.priority')}
                  </label>
                  <select
                    id="ext-priority"
                    value={details.priority}
                    onChange={(e) => updateField('priority', e.target.value as RequestPriority)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    {Object.entries(PRIORITY_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                {details.priority === 'critical' && (
                  <div className="sm:col-span-2">
                    <label htmlFor="ext-urgency" className="mb-1 block text-xs font-medium text-slate-700">
                      {t('field.urgency')} {missingFieldSet.has('urgencyReason') && <span className="text-red-700">*</span>}
                    </label>
                    <input
                      id="ext-urgency"
                      type="text"
                      value={details.urgencyReason}
                      onChange={(e) => updateField('urgencyReason', e.target.value)}
                      placeholder={t('field.placeholder_urgency')}
                      className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                        missingFieldSet.has('urgencyReason') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                      }`}
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label htmlFor="ext-just" className="mb-1 block text-xs font-medium text-slate-700">
                    {t('field.justification')} {missingFieldSet.has('businessJustification') && <span className="text-red-700">*</span>}
                  </label>
                  <textarea
                    id="ext-just"
                    rows={2}
                    value={details.businessJustification}
                    onChange={(e) => updateField('businessJustification', e.target.value)}
                    placeholder={t('field.placeholder_justification')}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      missingFieldSet.has('businessJustification') ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                  <input
                    id="ext-sensitive"
                    type="checkbox"
                    checked={details.includesSensitiveData}
                    onChange={(e) => updateField('includesSensitiveData', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <label htmlFor="ext-sensitive" className="text-xs text-slate-700">
                    {t('field.sensitive')}
                  </label>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right side: Completeness Gate + Policy Check + Structured Plan */}
        <div className="space-y-6 xl:col-span-7">
          {!details ? (
            <section className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">Ready to evaluate your request</h3>
              <p className="mt-2 max-w-md text-sm text-slate-500">
                Click &ldquo;Analyze with AI&rdquo; (or &ldquo;Parse with Rules&rdquo;) to extract structured details, check mandatory completeness rules, evaluate organizational policies, and preview the approval workflow.
              </p>
            </section>
          ) : (
            <>
              {/* Completeness Gate F1 */}
              <section
                aria-label="Completeness verification gate"
                className={`rounded-xl border p-5 ${
                  completeness?.isComplete
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-red-200 bg-red-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {completeness?.isComplete ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-red-700" />
                    )}
                    <h2 className="text-base font-semibold text-slate-900">
                      {completeness?.isComplete
                        ? 'Completeness Gate Passed'
                        : 'Submission Blocked — Missing Required Details'}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                    {completeness?.scorePercent}% complete · POL-CMP-01
                  </span>
                </div>

                {completeness && !completeness.isComplete ? (
                  <ul className="mt-3 space-y-2">
                    {completeness.missingFields.map((issue) => (
                      <li
                        key={issue.field}
                        className="border-t border-red-200/70 pt-2 text-xs leading-relaxed text-slate-800"
                      >
                        <span className="font-semibold text-red-800">{issue.label}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span>{issue.reason}</span>
                        <div className="mt-0.5 text-slate-600">Fix: {issue.suggestion}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-emerald-900">
                    All mandatory fields verified before entering human review. This eliminates back-and-forth clarification loops.
                  </p>
                )}
              </section>

              {/* Explainable Policy Evaluation */}
              <section className="rounded-xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Explainable Policy Evaluation</h2>
                  <p className="text-xs text-slate-500">
                    Every routing rule cites the exact policy clause that triggered it.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-slate-500">
                        <th className="px-5 py-2.5 font-medium">Policy</th>
                        <th className="px-4 py-2.5 font-medium">Result</th>
                        <th className="px-5 py-2.5 font-medium">Why & Triggered Action</th>
                      </tr>
                    </thead>
                    <tbody ref={policyRowsRef} className="divide-y divide-slate-100">
                      {policyReport.map((item) => {
                        const outcomeMeta = POLICY_OUTCOME_META[item.outcome];
                        return (
                          <tr key={item.policyId}>
                            <td className="px-5 py-3 align-top whitespace-nowrap">
                              <div className="font-mono font-semibold text-slate-900">{item.policyId}</div>
                              <div className="text-[11px] text-slate-500">{item.policyTitle}</div>
                            </td>
                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <span className={outcomeMeta.colorClass}>{outcomeMeta.label}</span>
                            </td>
                            <td className="px-5 py-3 align-top text-slate-700 leading-relaxed">
                              <div>{item.explanation}</div>
                              <div className="mt-0.5 text-slate-500">Action: {item.triggeredAction}</div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Generated Structured Workflow Preview */}
              <section className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Generated Workflow Plan</h2>
                    <p className="text-xs text-slate-500">
                      {previewSteps.length} steps · {formatInr(details.estimatedCostInr)}
                      {isFastTracked ? ' · Low-value fast-track enabled' : ''}
                    </p>
                  </div>
                </div>

                <div className="border-b border-slate-100 px-5 py-4">
                  <WorkflowDiagram
                    steps={previewSteps}
                    requestorName={details.requestorName}
                    compact
                  />
                </div>

                <ol className="divide-y divide-slate-100">
                  {previewSteps.map((step) => (
                    <li key={step.id} className="flex items-start gap-3.5 px-5 py-3.5">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 font-mono text-xs font-semibold tabular-nums text-slate-700">
                        {step.order}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                            {step.type === 'automated_tool' ? (
                              <Wrench className="h-3.5 w-3.5 text-slate-500" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 text-blue-700" />
                            )}
                            <span>{step.title}</span>
                          </div>
                          <span className="font-mono text-[11px] tabular-nums text-slate-500">
                            {step.status === 'skipped_fasttrack'
                              ? 'Skipped (POL-PRI-07)'
                              : step.slaHours > 0
                                ? `SLA ${step.slaHours}h`
                                : '—'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                          <span>{step.department}</span>
                          {step.activeApproverName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Approver: <strong className="font-medium text-slate-900">{step.activeApproverName}</strong>
                                {step.usedBackup ? ' (Backup Active)' : ''}
                              </span>
                            </>
                          )}
                          {step.requiresHumanAuth && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-700 font-medium">Human auth required</span>
                            </>
                          )}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          Escalation: {step.escalationPath}
                          {step.policyCitations.length > 0 && ` · Policy: ${step.policyCitations.join(', ')}`}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="border-t border-slate-200 px-5 py-4">
                  {submitError && (
                    <div role="alert" className="mb-3 text-xs font-medium text-red-700">
                      {submitError}
                    </div>
                  )}
                  {requiresEscalationNote && (
                    <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <label
                        htmlFor="critical-escalation-note"
                        className="block text-xs font-semibold text-amber-900"
                      >
                        POL-PRI-07 escalation note required
                      </label>
                      <p className="mt-1 text-[11px] text-amber-800">
                        This requestor has submitted more than 2 Critical requests in 7 days.
                        Explain why this override is operationally necessary.
                      </p>
                      <textarea
                        id="critical-escalation-note"
                        rows={2}
                        value={escalationNote}
                        onChange={(event) => setEscalationNote(event.target.value)}
                        className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      Financial commitments and sensitive requests keep human sign-off gates.
                    </span>
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={
                        isSubmitting ||
                        !completeness?.isComplete ||
                        (requiresEscalationNote && escalationNote.trim().length < 10)
                      }
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 whitespace-nowrap shrink-0"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>{isSubmitting ? t('field.submitting') : t('field.submit')}</span>
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
