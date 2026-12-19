import { useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitBranch,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { WorkflowStep } from '../shared/types';
import { STEP_STATUS_META } from './formatters';
import { prefersReducedMotion } from './motion';
import { useI18n } from '../i18n';

interface WorkflowDiagramProps {
  steps: WorkflowStep[];
  requestorName?: string;
  compact?: boolean;
}

function FlowConnector({ active = false }: { active?: boolean }) {
  const pathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path || prefersReducedMotion()) return;
    const length = path.getTotalLength();
    path.style.strokeDasharray = `${length}`;
    path.style.strokeDashoffset = `${length}`;
    const animation = animate(path, {
      strokeDashoffset: [length, 0],
      duration: 380,
      ease: 'outCubic',
    });
    return () => {
      animation.revert();
    };
  }, [active]);

  return (
    <svg
      width="46"
      height="24"
      viewBox="0 0 46 24"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        ref={pathRef}
        d="M2 12 H38"
        fill="none"
        stroke={active ? '#92A9E1' : '#777B83'}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M34 8 L39 12 L34 16"
        fill="none"
        stroke={active ? '#92A9E1' : '#777B83'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BackupConnector({ active }: { active: boolean }) {
  const pathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const path = pathRef.current;
    if (!path || !active || prefersReducedMotion()) return;
    const animation = animate(path, {
      strokeDashoffset: [0, -12],
      duration: 680,
      loop: true,
      ease: 'linear',
    });
    return () => {
      animation.revert();
    };
  }, [active]);

  return (
    <svg width="56" height="26" viewBox="0 0 56 26" aria-hidden="true">
      <path
        ref={pathRef}
        d="M28 1 V20"
        fill="none"
        stroke={active ? '#B54708' : '#777B83'}
        strokeWidth="1.5"
        strokeDasharray="6 5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ParallelApprovalTrack({
  steps,
  selectedStepId,
  onSelect,
  getNodeBorderClass,
}: {
  steps: WorkflowStep[];
  selectedStepId: string | null;
  onSelect: (id: string) => void;
  getNodeBorderClass: (step: WorkflowStep, selected: boolean) => string;
}) {
  const { stepStatus } = useI18n();
  const savedHours =
    steps.find((step) => step.parallelCriticalPathHoursSaved)?.parallelCriticalPathHoursSaved ??
    0;
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div className="flex w-72 flex-col gap-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
            Parallel fork
          </span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
            {savedHours}h saved via parallel routing
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {steps.map((step) => {
            const selected = selectedStepId === step.id;
            const statusMeta = STEP_STATUS_META[step.status];
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onSelect(step.id)}
                aria-pressed={selected}
                className={`rounded-lg border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${getNodeBorderClass(
                  step,
                  selected
                )}`}
              >
                <div className="text-[10px] font-semibold text-slate-500">
                  {step.parallelBranch === 'security' ? 'Security track' : 'Finance track'}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-900">{step.title}</div>
                <div className="mt-1 text-[10px] text-slate-600">
                  {step.activeApproverName} · {stepStatus(step.status)}
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-blue-100 pt-2 text-[10px] text-slate-600">
          <span>Join · all required gates</span>
          <span className={steps.every((step) => step.status === 'completed') ? 'text-emerald-700' : 'text-blue-700'}>
            {steps.every((step) => step.status === 'completed') ? 'Ready for PO' : 'Waiting for both'}
          </span>
        </div>
      </div>
      <FlowConnector active={steps.some((step) => step.status === 'waiting_human')} />
    </div>
  );
}

export function WorkflowDiagram({ steps, requestorName, compact = false }: WorkflowDiagramProps) {
  const { stepStatus } = useI18n();
  const defaultSelectedId =
    steps.find((s) => s.status === 'waiting_human' || s.status === 'info_requested')?.id ??
    steps[0]?.id ??
    null;

  const [selectedStepId, setSelectedStepId] = useState<string | null>(defaultSelectedId);

  useEffect(() => {
    if (!steps.some((s) => s.id === selectedStepId)) {
      setSelectedStepId(defaultSelectedId);
    }
  }, [steps, selectedStepId, defaultSelectedId]);

  const selectedStep = steps.find((s) => s.id === selectedStepId) ?? steps[0];
  const parallelSteps = steps.filter((step) => Boolean(step.parallelGroupId));
  const firstParallelIndex = steps.findIndex((step) => Boolean(step.parallelGroupId));

  if (steps.length === 0) return null;

  const getNodeBorderClass = (step: WorkflowStep, isSelected: boolean) => {
    const ring = isSelected ? 'ring-2 ring-blue-700 ring-offset-1' : '';
    if (step.status === 'skipped_fasttrack') {
      return `border-dashed border-slate-300 bg-slate-50/70 text-slate-500 ${ring}`;
    }
    if (step.status === 'completed') {
      return `border-emerald-300 bg-emerald-50/50 text-slate-900 ${ring}`;
    }
    if (step.status === 'waiting_human') {
      return `border-blue-400 bg-blue-50/60 text-slate-900 ${ring}`;
    }
    if (step.status === 'info_requested') {
      return `border-amber-300 bg-amber-50/60 text-slate-900 ${ring}`;
    }
    if (step.status === 'rejected' || step.status === 'blocked') {
      return `border-red-300 bg-red-50/50 text-slate-900 ${ring}`;
    }
    return `border-slate-200 bg-white text-slate-900 ${ring}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>Click any stage node to inspect SLA, policy citations, and backup escalation path.</span>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <Wrench className="h-3 w-3 text-slate-500" /> Automated Tool
          </span>
          <span className="inline-flex items-center gap-1">
            <UserCheck className="h-3 w-3 text-blue-700" /> Human Auth
          </span>
          <span className="inline-flex items-center gap-1">
            <GitBranch className="h-3 w-3 text-amber-700" /> Backup Branch
          </span>
        </div>
      </div>

      {/* Horizontal Scrollable Node-and-Arrow Canvas */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="flex min-w-max items-start gap-2">
          {/* Requestor Start Node */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex w-28 flex-col justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-3 text-center">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Start
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-900">Requestor</div>
              {requestorName && (
                <div className="mt-0.5 truncate text-[11px] text-slate-500" title={requestorName}>
                  {requestorName}
                </div>
              )}
            </div>
            <FlowConnector active={steps[0]?.status === 'waiting_human'} />
          </div>

          {/* Workflow Stage Nodes */}
          {steps.map((step, idx) => {
            if (step.parallelGroupId) {
              if (idx !== firstParallelIndex) return null;
              return (
                <ParallelApprovalTrack
                  key={step.parallelGroupId}
                  steps={parallelSteps}
                  selectedStepId={selectedStepId}
                  onSelect={setSelectedStepId}
                  getNodeBorderClass={getNodeBorderClass}
                />
              );
            }
            const isSelected = selectedStep?.id === step.id;
            const statusMeta = STEP_STATUS_META[step.status];
            const isOverSla = step.slaHours > 0 && step.actualHoursSpent > step.slaHours;
            const showBackupBranch = Boolean(step.type === 'human_approval' && step.backupApproverName);

            return (
              <div key={step.id} className="flex shrink-0 items-start gap-1.5">
                <div className="flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedStepId(step.id)}
                    data-trace-backup={step.id}
                    aria-pressed={isSelected}
                    className={`flex ${compact ? 'w-36' : 'w-40'} flex-col rounded-lg border p-2.5 text-left transition-all hover:border-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${getNodeBorderClass(
                      step,
                      isSelected
                    )}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-600">
                        <span>{step.order}.</span>
                        {step.type === 'automated_tool' ? (
                          <Wrench className="h-3 w-3 text-slate-500" />
                        ) : (
                          <UserCheck className="h-3 w-3 text-blue-700" />
                        )}
                      </span>
                      <span className={`text-[10px] ${statusMeta.colorClass}`}>
                        {step.status === 'skipped_fasttrack'
                          ? 'Skipped'
                          : step.status === 'waiting_human'
                            ? 'Waiting'
                            : step.status === 'info_requested'
                              ? 'Info Needed'
                              : stepStatus(step.status)}
                      </span>
                    </div>

                    <div className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                      {step.title}
                    </div>

                    <div className="mt-1.5 truncate text-[11px] text-slate-600">
                      {step.activeApproverName
                        ? step.activeApproverName
                        : step.toolName
                          ? step.department
                          : step.department}
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-1.5 font-mono text-[10px] tabular-nums">
                      <span className={isOverSla ? 'font-semibold text-red-700' : 'text-slate-500'}>
                        {step.slaHours > 0 ? `${step.actualHoursSpent}h / ${step.slaHours}h SLA` : 'Fast-track'}
                      </span>
                      {step.status === 'completed' && (
                        <CheckCircle2 className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                      )}
                      {isOverSla && step.status === 'waiting_human' && (
                        <AlertTriangle className="h-3 w-3 text-red-700" aria-hidden="true" />
                      )}
                      {step.status === 'rejected' && (
                        <XCircle className="h-3 w-3 text-red-700" aria-hidden="true" />
                      )}
                    </div>
                  </button>

                  {/* Dashed Backup Approver 2 Branch (Phase 1 PDF F1 flowchart) */}
                  {showBackupBranch && (
                    <div className="flex flex-col items-center">
                      <BackupConnector active={step.usedBackup} />
                      <button
                        type="button"
                        onClick={() => setSelectedStepId(step.id)}
                        className={`w-36 rounded-lg border border-dashed px-2 py-1.5 text-left text-[10px] transition-colors ${
                          step.usedBackup
                            ? 'border-amber-500 bg-amber-50 text-amber-950 font-medium'
                            : 'border-slate-300 bg-white/80 text-slate-600 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className={step.usedBackup ? 'font-semibold text-amber-800' : 'text-slate-500'}>
                            {step.usedBackup ? 'Active Backup 2' : 'If unavailable / timeout'}
                          </span>
                          <GitBranch
                            className={`h-3 w-3 shrink-0 ${
                              step.usedBackup ? 'text-amber-700' : 'text-slate-400'
                            }`}
                          />
                        </div>
                        <div className="mt-0.5 truncate font-semibold text-slate-900">
                          → {step.backupApproverName}
                        </div>
                      </button>
                    </div>
                  )}
                </div>

                {idx < steps.length - 1 && (
                  <div className="flex h-24 items-center">
                    <FlowConnector
                      active={steps[idx + 1]?.status === 'waiting_human'}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Node Detail Readout */}
      {selectedStep && (
        <div
          aria-live="polite"
          className="rounded-lg border border-slate-200 bg-white p-4 text-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold text-slate-500">
                  Stage {selectedStep.order}
                </span>
                <span className="font-semibold text-slate-900">{selectedStep.title}</span>
                <span className={STEP_STATUS_META[selectedStep.status].colorClass}>
                  {stepStatus(selectedStep.status)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600">
                <span>{selectedStep.department}</span>
                {selectedStep.activeApproverName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Current holder: <strong className="text-slate-900">{selectedStep.activeApproverName}</strong>
                      {selectedStep.usedBackup ? ' (Backup Approver 2 active)' : ''}
                    </span>
                  </>
                )}
                {selectedStep.toolName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Tool: {selectedStep.toolName}</span>
                  </>
                )}
              </div>
            </div>

            {selectedStep.slaHours > 0 && (
              <div className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span
                  className={
                    selectedStep.actualHoursSpent > selectedStep.slaHours
                      ? 'font-semibold text-red-700'
                      : ''
                  }
                >
                  {selectedStep.actualHoursSpent}h / {selectedStep.slaHours}h SLA
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 md:grid-cols-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Policy Citations</div>
              <div className="mt-0.5 font-mono text-slate-800">
                {selectedStep.policyCitations.length > 0
                  ? selectedStep.policyCitations.join(', ')
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Escalation / Backup Path</div>
              <div className="mt-0.5 text-slate-700">{selectedStep.escalationPath}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">
                {selectedStep.toolName ? 'Tool Payload / Result' : 'Decision Note'}
              </div>
              <div className="mt-0.5 text-slate-700">
                {selectedStep.toolResultSummary ||
                  selectedStep.toolPayloadSummary ||
                  selectedStep.decisionNote ||
                  (selectedStep.requiresHumanAuth
                    ? 'Awaiting explicit human authorization before execution advances.'
                    : 'No additional notes recorded.')}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
