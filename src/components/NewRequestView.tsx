import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  FileSearch,
  Lightbulb,
  Loader2,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  UserCheck,
  Wallet,
  Wrench,
} from 'lucide-react';
import { SAMPLE_REQUEST_TEMPLATES } from '../shared/seedData';
import type {
  ActiveRoleContext,
  ApproverProfile,
  BudgetAccount,
  CompletenessReport,
  ExtractedRequestDetails,
  PolicyEvaluationItem,
  PolicyRule,
  RequestCategory,
  RequestPriority,
  ShadowSimulationReport,
  VendorRecord,
  WorkflowRequest,
  WorkflowStep,
} from '../shared/types';
import {
  buildWorkflowPlan,
  evaluateCompleteness,
  evaluatePolicies,
  formatInr,
  ruleBasedParseRequest,
} from '../shared/workflowEngine';
import { detectSmartSignals, type SmartDetectionSignals } from '../shared/smartDetect';
import { generateApprovalForecast } from '../shared/approvalForecast';
import { formatDurationEstimate, runShadowSimulation } from '../shared/shadowSimulation';
import { startWavRecorder, type ActiveAudioRecorder } from './audioRecorder';
import { CATEGORY_LABELS, POLICY_OUTCOME_META, PRIORITY_META } from './formatters';
import { WorkflowDiagram } from './WorkflowDiagram';
import { animateEntrance } from './motion';
import { useI18n } from '../i18n';

interface NewRequestViewProps {
  policies: PolicyRule[];
  budgets: BudgetAccount[];
  vendors: VendorRecord[];
  approvers: ApproverProfile[];
  requests?: WorkflowRequest[];
  activeRole?: ActiveRoleContext;
  onSubmitted: (request: WorkflowRequest) => void;
}

export function NewRequestView({
  policies,
  budgets,
  vendors,
  approvers,
  requests = [],
  activeRole,
  onSubmitted,
}: NewRequestViewProps) {
  const lockedDepartment =
    activeRole && activeRole.mode === 'requestor' && activeRole.department
      ? activeRole.department
      : null;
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
  const [smartSignals, setSmartSignals] = useState<SmartDetectionSignals | null>(null);
  const [completeness, setCompleteness] = useState<CompletenessReport | null>(null);
  const [policyReport, setPolicyReport] = useState<PolicyEvaluationItem[]>([]);
  const [previewSteps, setPreviewSteps] = useState<WorkflowStep[]>([]);

  useEffect(() => {
    const rows = policyRowsRef.current?.querySelectorAll('tr');
    if (rows) animateEntrance(rows, { duration: 280 });
  }, [policyReport]);
  const [isFastTracked, setIsFastTracked] = useState(false);
  const [appliedOptimization, setAppliedOptimization] = useState<{
    id: string;
    policyId: string;
    citation: string;
    originalHours: number;
    originalSteps: number;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<ActiveAudioRecorder | null>(null);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(
    () => () => {
      recorderRef.current?.cancel().catch(() => {});
    },
    []
  );

  const shadowReport = useMemo<ShadowSimulationReport | null>(() => {
    if (!details || previewSteps.length === 0) return null;
    return runShadowSimulation(
      details,
      previewSteps,
      policies,
      vendors,
      approvers,
      appliedOptimization
        ? { id: appliedOptimization.id, citation: appliedOptimization.citation }
        : null
    );
  }, [details, previewSteps, policies, vendors, approvers, appliedOptimization]);

  const approvalForecast = useMemo(() => {
    if (!details || !completeness) return null;
    return generateApprovalForecast({
      details,
      completeness,
      policyReport,
      steps: previewSteps,
      shadowReport,
      budgets,
      approvers,
      existingRequests: requests,
    });
  }, [details, completeness, policyReport, previewSteps, shadowReport, budgets, approvers, requests]);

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

  const [departmentMismatchNote, setDepartmentMismatchNote] = useState<string | null>(null);

  const enforceDepartmentOnExtracted = (ext: ExtractedRequestDetails): ExtractedRequestDetails => {
    if (!lockedDepartment) {
      setDepartmentMismatchNote(null);
      return ext;
    }
    if (ext.department && ext.department.toLowerCase() !== lockedDepartment.toLowerCase()) {
      setDepartmentMismatchNote(
        `You belong to ${lockedDepartment} and can only submit requests for ${lockedDepartment}. Department was adjusted from "${ext.department}" to "${lockedDepartment}".`
      );
    } else {
      setDepartmentMismatchNote(null);
    }
    return {
      ...ext,
      department: lockedDepartment,
      requestorName: activeRole?.actorName || ext.requestorName,
      requestorEmail: activeRole?.actorEmail || ext.requestorEmail,
    };
  };

  const detectFromText = (textToParse: string) => {
    setAnalysisError(null);
    setSubmitError(null);
    if (textToParse.trim().length < 10) {
      setAnalysisError('Enter at least 10 characters describing the request.');
      return;
    }

    const extracted = enforceDepartmentOnExtracted(ruleBasedParseRequest(textToParse));
    const comp = evaluateCompleteness(extracted);
    const pol = evaluatePolicies(extracted, policies, budgets, vendors);
    const plan = buildWorkflowPlan(
      'preview',
      extracted,
      pol,
      approvers,
      new Date().toISOString(),
      policies
    );

    setDetails(extracted);
    setSmartSignals(detectSmartSignals(textToParse, extracted, vendors));
    setExtractionMethod('rule_based');
    setCompleteness(comp);
    setPolicyReport(pol);
    setPreviewSteps(plan.steps);
    setIsFastTracked(plan.isFastTracked);
    setAppliedOptimization(null);
  };

  const handleDetectOffline = () => {
    detectFromText(rawText);
  };

  const handleStartVoice = async () => {
    setVoiceError(null);
    setAnalysisError(null);
    try {
      const recorder = await startWavRecorder();
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch (err) {
      const name = (err as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError(
          'Microphone permission was denied. Allow microphone access in your browser or type your request below.'
        );
      } else if (name === 'NotFoundError') {
        setVoiceError(
          'No microphone was detected on this device. You can type or paste your request below.'
        );
      } else {
        setVoiceError(
          err instanceof Error
            ? err.message
            : 'Unable to access microphone. You can still type your request below.'
        );
      }
    }
  };

  const handleStopVoice = async () => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    setIsRecording(false);
    if (!recorder) return;

    setIsTranscribing(true);
    setVoiceError(null);
    try {
      const wavBlob = await recorder.stop();
      const res = await fetch('/api/speech/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'audio/wav' },
        body: wavBlob,
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        setVoiceError(
          payload?.error || 'Local speech transcription failed. You can edit the text box manually.'
        );
        return;
      }

      const transcript = typeof payload?.transcript === 'string' ? payload.transcript.trim() : '';
      if (!transcript) {
        setVoiceError('No speech was detected. Please try again or type your request.');
        return;
      }

      setRawText(transcript);
      detectFromText(transcript);
    } catch {
      setVoiceError('Unable to reach the local transcription server. You can type your request below.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAnalyze = async (mode: 'gemini' | 'rule_based') => {
    if (mode === 'rule_based') {
      handleDetectOffline();
      return;
    }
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
      const aiExtracted = enforceDepartmentOnExtracted(payload.extracted);
      setDetails(aiExtracted);
      setSmartSignals(detectSmartSignals(rawText, aiExtracted, vendors));
      setExtractionMethod(payload.extractionMethod);
      setCompleteness(payload.completeness);
      setPolicyReport(payload.policyReport);
      setPreviewSteps(payload.plan.steps);
      setIsFastTracked(payload.plan.isFastTracked);
      setAppliedOptimization(null);
    } catch {
      setAnalysisError('Network error reaching AI endpoint. Use Detect Details for offline extraction.');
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
      const token =
        typeof window !== 'undefined'
          ? window.sessionStorage.getItem('um_auth_token') || ''
          : '';
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          rawText,
          sourceChannel,
          extractionMethod: extractionMethod ?? 'rule_based',
          details,
          escalationNote,
          appliedOptimization,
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
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          {SAMPLE_REQUEST_TEMPLATES.slice(0, 4).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setRawText(tpl.rawText);
                setSourceChannel(tpl.sourceChannel);
                setDetails(null);
                setSmartSignals(null);
                setCompleteness(null);
                setPolicyReport([]);
                setPreviewSteps([]);
                setAppliedOptimization(null);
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
                    <div className="font-semibold">Optional AI extraction unavailable</div>
                    <p>{analysisError}</p>
                    <p className="text-red-700">
                      Click &ldquo;Detect Details&rdquo; below to run offline smart extraction without an API key.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDetectOffline}
                disabled={isAnalyzing || isRecording || isTranscribing}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <FileSearch className="h-3.5 w-3.5" />
                <span>Detect Details</span>
              </button>

              {!isRecording ? (
                <button
                  type="button"
                  onClick={handleStartVoice}
                  disabled={isAnalyzing || isTranscribing}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {isTranscribing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                  ) : (
                    <Mic className="h-3.5 w-3.5 text-blue-700" />
                  )}
                  <span>{isTranscribing ? 'Transcribing...' : 'Speak Request'}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
                    <span className="font-mono tabular-nums">
                      Recording {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                      {String(recordingSeconds % 60).padStart(2, '0')}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleStopVoice}
                    className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleAnalyze('gemini')}
                disabled={isAnalyzing || isRecording || isTranscribing}
                title="Optional cloud AI extraction (only runs when clicked)"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{isAnalyzing ? t('field.analyzing') : 'Optional AI Extract'}</span>
              </button>
            </div>

            {voiceError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900"
              >
                {voiceError}
              </div>
            )}
          </section>

          {/* Editable Extracted Details */}
          {details && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Smart Request Preview</h2>
                  <p className="text-xs text-slate-500">
                    Method: {extractionMethod === 'gemini_ai' ? 'Optional AI Extractor' : 'Offline Smart Detector'} · Review and correct any field before continuing.
                  </p>
                </div>
              </div>

              {smartSignals && (smartSignals.keywords.length > 0 || smartSignals.ambiguousDateNote) && (
                <div className="mb-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                  {smartSignals.keywords.length > 0 && (
                    <div>
                      <span className="text-[11px] font-semibold text-slate-600">
                        Detected Keywords:
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {smartSignals.keywords.map((kw, idx) => (
                          <span
                            key={`${kw.kind}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            <span className="text-[10px] uppercase tracking-wide text-blue-700">
                              {kw.kind}
                            </span>
                            <span>{kw.text}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {smartSignals.ambiguousDateNote && (
                    <p className="text-[11px] font-medium text-amber-800">
                      Date Confirmation: {smartSignals.ambiguousDateNote}
                    </p>
                  )}
                </div>
              )}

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
                    {lockedDepartment && (
                      <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                        Locked to {lockedDepartment}
                      </span>
                    )}
                  </label>
                  <input
                    id="ext-dept"
                    type="text"
                    value={details.department}
                    readOnly={Boolean(lockedDepartment)}
                    onChange={(e) => {
                      if (!lockedDepartment) updateField('department', e.target.value);
                    }}
                    placeholder={t('field.placeholder_department')}
                    className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none ${
                      lockedDepartment
                        ? 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-700'
                        : missingFieldSet.has('department')
                          ? 'border-red-400 bg-red-50/40'
                          : 'border-slate-200'
                    }`}
                  />
                  {departmentMismatchNote && (
                    <p className="mt-1 text-[11px] font-medium text-amber-800">
                      {departmentMismatchNote}
                    </p>
                  )}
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
                  {details.hasExplicitPriority !== undefined && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        details.hasExplicitPriority ? 'text-blue-700' : 'text-amber-700'
                      }`}
                    >
                      {details.hasExplicitPriority
                        ? `Priority detected: ${details.prioritySignal || details.priority}`
                        : details.prioritySignal || 'No priority in email — defaulted to Normal'}
                    </p>
                  )}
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
              {/* Personalized Approval Forecast Card */}
              {approvalForecast && (
                <section
                  aria-label="Approval Forecast"
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Compass className="h-4 w-4 text-blue-700" />
                      <h2 className="text-base font-semibold text-slate-900">
                        Approval Forecast
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        approvalForecast.confidenceLabel === 'High'
                          ? 'bg-emerald-50 text-emerald-700'
                          : approvalForecast.confidenceLabel === 'Medium'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      Confidence: {approvalForecast.confidenceLabel}
                    </span>
                  </div>

                  {/* 3 Clean Forecast Metrics */}
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-blue-700" />
                        <span>Estimated Approval Time</span>
                      </div>
                      <p className="mt-1 font-mono text-base font-bold text-slate-900">
                        {approvalForecast.estimatedTimeRange}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        <span>Delay Risk</span>
                      </div>
                      <p
                        className={`mt-1 text-base font-bold ${
                          approvalForecast.delayRisk === 'High'
                            ? 'text-red-700'
                            : approvalForecast.delayRisk === 'Medium'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {approvalForecast.delayRisk}
                      </p>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <Wallet className="h-3.5 w-3.5 text-slate-600" />
                        <span>Budget Risk</span>
                      </div>
                      <p
                        className={`mt-1 text-base font-bold ${
                          approvalForecast.budgetRisk === 'High'
                            ? 'text-red-700'
                            : approvalForecast.budgetRisk === 'Medium'
                              ? 'text-amber-700'
                              : approvalForecast.budgetRisk === 'Low'
                                ? 'text-emerald-700'
                                : 'text-slate-600'
                        }`}
                      >
                        {approvalForecast.budgetRisk}
                      </p>
                    </div>
                  </div>

                  {/* Expected Approvers */}
                  <div className="mt-3.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-slate-700">Expected approvers: </span>
                    <span className="text-slate-900">
                      {approvalForecast.expectedApprovers.length > 0
                        ? approvalForecast.expectedApprovers.join(' → ')
                        : 'Automated completion'}
                    </span>
                  </div>

                  {/* Personalized & Missing Details Suggestions */}
                  {approvalForecast.personalizedSuggestions.length > 0 && (
                    <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/50 px-3.5 py-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                        <Lightbulb className="h-3.5 w-3.5 text-blue-700" />
                        <span>Suggested Actions</span>
                      </div>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                        {approvalForecast.personalizedSuggestions.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Reasons */}
                  <div className="mt-3 text-[11px] leading-relaxed text-slate-500">
                    {approvalForecast.reasons.map((reason, idx) => (
                      <p key={idx}>{reason}</p>
                    ))}
                  </div>
                </section>
              )}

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

                {/* Pre-Flight Shadow Simulation (Simplified & User-Friendly) */}
                {shadowReport && (
                  <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-blue-700" />
                        <h4 className="text-sm font-semibold text-slate-900">
                          Estimated Time:{' '}
                          <span className="font-mono text-blue-700">
                            {shadowReport.estimatedCompletionLabel}
                          </span>
                        </h4>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          shadowReport.riskLevel === 'high'
                            ? 'bg-red-100 text-red-800'
                            : shadowReport.riskLevel === 'medium'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {shadowReport.riskLevel === 'high'
                          ? `High delay risk (${shadowReport.slaBreachProbability}%)`
                          : shadowReport.riskLevel === 'medium'
                            ? `Possible delay (${shadowReport.slaBreachProbability}%)`
                            : 'On track'}
                      </span>
                    </div>

                    {shadowReport.bottleneckStep && (
                      <div
                        className={`mt-3 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                          shadowReport.riskLevel === 'high'
                            ? 'border-red-200 bg-red-50/80 text-red-900'
                            : 'border-amber-200 bg-amber-50/80 text-amber-900'
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="min-w-0">
                          <span className="font-semibold">
                            Slowest step: {shadowReport.bottleneckStep.stepTitle}
                          </span>{' '}
                          <span className="text-slate-700">
                            ({shadowReport.bottleneckStep.latencyRangeLabel}) —{' '}
                            {shadowReport.bottleneckStep.reason}
                          </span>
                        </div>
                      </div>
                    )}

                    {appliedOptimization ? (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                        <span className="flex items-center gap-2 font-medium">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                          <span>
                            {shadowReport.totalEstimatedHours < appliedOptimization.originalHours
                              ? (
                                <>
                                  Faster path applied — reduced from{' '}
                                  <strong>{formatDurationEstimate(appliedOptimization.originalHours)}</strong>{' '}
                                  to <strong>{shadowReport.estimatedCompletionLabel}</strong>
                                </>
                              )
                              : (
                                <>
                                  Faster path applied ({shadowReport.estimatedCompletionLabel})
                                </>
                              )}
                          </span>
                        </span>
                        <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                          {appliedOptimization.policyId}
                        </span>
                      </div>
                    ) : shadowReport.optimization ? (
                      <div className="mt-3 flex flex-col gap-3 rounded-lg border border-blue-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                              <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                              {shadowReport.optimization.title}
                            </span>
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                              {shadowReport.optimization.policyId}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            Saves ~{shadowReport.optimization.hoursSaved}h (from{' '}
                            <span className="font-medium text-slate-800">
                              {formatDurationEstimate(shadowReport.optimization.originalHours)}
                            </span>{' '}
                            down to{' '}
                            <span className="font-semibold text-emerald-700">
                              {formatDurationEstimate(shadowReport.optimization.optimizedHours)}
                            </span>
                            ).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const opt = shadowReport.optimization;
                            if (!opt) return;
                            setAppliedOptimization({
                              id: opt.id,
                              policyId: opt.policyId,
                              citation: opt.policyCitation,
                              originalHours: shadowReport.totalEstimatedHours,
                              originalSteps: previewSteps.length,
                            });
                            setDetails((prev) =>
                              prev ? { ...prev, ...opt.patch } : prev
                            );
                          }}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                        >
                          <span>Use Faster Option</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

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
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700 whitespace-nowrap shrink-0"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isSubmitting
                          ? t('field.submitting')
                          : shadowReport?.optimization && !appliedOptimization
                            ? 'Proceed Anyway'
                            : 'Continue to Approval'}
                      </span>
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
