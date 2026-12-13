import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Loader2,
  Lock,
  Play,
  Wrench,
} from 'lucide-react';
import type {
  RepairAttemptRecord,
  RepairProposal,
  VerificationSummary,
} from '../engine/types';
import { ShadowSkeleton } from './ShadowSkeleton';

interface RepairPanelProps {
  expanded: boolean;
  onToggleExpanded: () => void;
  verification: VerificationSummary;
  activeProposal: RepairProposal | null;
  pendingAppliedRevision: boolean;
  repairHistory: RepairAttemptRecord[];
  maxAttempts: number;
  applyingRepair?: boolean;
  verifying?: boolean;
  onApplyProposal: (proposal: RepairProposal) => void;
  onRerunVerification: () => void;
  onTraceProposalToCode: (proposal: RepairProposal) => void;
}

export function RepairPanel({
  expanded,
  onToggleExpanded,
  verification,
  activeProposal,
  pendingAppliedRevision,
  repairHistory,
  maxAttempts,
  applyingRepair = false,
  verifying = false,
  onApplyProposal,
  onRerunVerification,
  onTraceProposalToCode,
}: RepairPanelProps) {
  const attemptsUsed = repairHistory.length;
  const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);
  const allMatched = verification.failed === 0 && !pendingAppliedRevision;

  return (
    <section
      id="region-r5-repair"
      aria-label="R5 Bounded AI Repair Panel"
      className="vf-panel overflow-hidden scroll-mt-28"
    >
      {/* Header Row */}
      <div className="px-4 sm:px-5 py-3 border-b-2 border-[#111111] bg-[#FFFBEB] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Wrench className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-extrabold text-[#111111] tracking-tight">
            R5 · Bounded AI Repair Panel
          </h2>
          <span className="font-mono text-xs text-slate-700">
            Attempts: <strong>{attemptsUsed}/{maxAttempts}</strong> · COBOL Oracle Immutable
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-xs font-bold px-2.5 py-1 border ${
              pendingAppliedRevision
                ? 'bg-[#FEF9C3] text-[#111111] border-[#111111]'
                : allMatched
                ? 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]'
            }`}
          >
            {pendingAppliedRevision
              ? 'CHANGE APPLIED · RERUN REQUIRED'
              : allMatched
              ? 'ALL 30 VECTORS MATCHED'
              : `${verification.failed} MISMATCH(ES) REMAINING`}
          </span>

          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1"
          >
            <span>{expanded ? 'Collapse' : 'Expand'}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-5 bg-white space-y-5">
          {/* Safety Boundary Policy Bar */}
          <div className="p-3 bg-slate-50 border border-slate-300 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate-700">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#111111]">
              <Lock className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
              Safety boundary: LOANACC.cbl oracle is read-only; AI proposes Go-side patches only (max {maxAttempts} attempts).
            </span>
            <span>Remaining budget: {remainingAttempts}</span>
          </div>

          {/* Pending Rerun Banner after user applies a patch */}
          {applyingRepair && (
            <ShadowSkeleton
              variant="repair"
              label="Applying bounded Go repair patch..."
            />
          )}

          {pendingAppliedRevision ? (
            <div
              data-testid="repair-applied-banner"
              className="p-4 bg-[#FEF9C3] border-2 border-[#111111] flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="font-mono text-xs font-extrabold text-[#111111]">
                  PATCH APPLIED TO GENERATED GO — INDEPENDENT VERIFICATION REQUIRED
                </div>
                <p className="text-sm text-slate-800">
                  The focused Go patch has been written to <code className="font-mono font-bold">loanacc.go</code>. AI cannot certify its own fix—rerun both independent oracles over all 30 boundary vectors.
                </p>
              </div>
              <button
                type="button"
                onClick={onRerunVerification}
                disabled={verifying || applyingRepair}
                aria-busy={verifying ? 'true' : undefined}
                className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2.5"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{verifying ? 'Rerunning Verification...' : 'Rerun Dual Verification'}</span>
              </button>
            </div>
          ) : activeProposal && verification.failed > 0 ? (
            /* Active Repair Proposal with Focused Diff */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-[#1D4ED8]">
                    PROPOSED CORRECTION {activeProposal.id} · ATTEMPT {activeProposal.attemptIndex}/{maxAttempts}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-600">
                    State: Proposed (Not Yet Applied)
                  </span>
                </div>

                <h3 className="text-base font-extrabold text-[#111111]">
                  {activeProposal.title}
                </h3>

                <div className="space-y-2 text-sm text-slate-700 leading-relaxed">
                  <p>
                    <strong className="text-[#111111]">Mismatch diagnosis:</strong>{' '}
                    {activeProposal.mismatchExplanation}
                  </p>
                  <p>
                    <strong className="text-[#111111]">Proposed Go rationale:</strong>{' '}
                    {activeProposal.rationale}
                  </p>
                </div>

                <div className="font-mono text-xs text-slate-700">
                  Affected vectors:{' '}
                  <strong className="text-[#DC2626]">
                    {activeProposal.affectedVectorIds.join(', ')}
                  </strong>{' '}
                  · Linked rule:{' '}
                  <strong className="text-[#1D4ED8]">{activeProposal.ruleId}</strong>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onApplyProposal(activeProposal)}
                    disabled={remainingAttempts === 0 || applyingRepair || verifying}
                    aria-busy={applyingRepair ? 'true' : undefined}
                    className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2.5"
                  >
                    {applyingRepair ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {applyingRepair
                        ? 'Applying Patch...'
                        : `Apply Proposed Fix (${activeProposal.nextRevision})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTraceProposalToCode(activeProposal)}
                    className="vf-btn vf-btn-secondary text-xs font-mono px-3.5 py-2.5"
                  >
                    <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Inspect L{activeProposal.cobolLine} ↔ L{activeProposal.goLine}
                    </span>
                  </button>
                </div>
              </div>

              {/* Focused Before/After Diff */}
              <div className="lg:col-span-6 border-2 border-[#111111] bg-white overflow-hidden">
                <div className="px-3.5 py-2 border-b-2 border-[#111111] bg-slate-100 font-mono text-xs font-bold text-[#111111] flex items-center justify-between">
                  <span>FOCUSED DIFF · loanacc.go ({activeProposal.targetRevision} → {activeProposal.nextRevision})</span>
                  <span>L{activeProposal.goLine}</span>
                </div>
                <div className="font-mono text-xs divide-y divide-slate-100 overflow-x-auto py-1">
                  {activeProposal.diff.map((line, idx) => {
                    const bg =
                      line.type === 'remove'
                        ? 'bg-[#FEE2E2] text-[#991B1B]'
                        : line.type === 'add'
                        ? 'bg-[#DCFCE7] text-[#14532D] font-bold'
                        : 'bg-white text-slate-700';
                    const prefix = line.type === 'remove' ? '-' : line.type === 'add' ? '+' : ' ';
                    return (
                      <div key={idx} className={`flex px-3 py-1 ${bg}`}>
                        <span className="w-8 shrink-0 text-slate-400 select-none">
                          {line.lineNumber}
                        </span>
                        <span className="w-4 shrink-0 font-bold select-none">{prefix}</span>
                        <pre className="whitespace-pre">{line.text}</pre>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : verification.failed === 0 ? (
            <div className="p-4 bg-[#F0FDF4] border-2 border-[#15803D] flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
              <div className="text-sm text-[#14532D]">
                <strong>Zero remaining mismatches across all 30 boundary test vectors.</strong>{' '}
                Repair loop concluded cleanly within the 3-attempt safety bound. Inspect the Verification Receipt below for full provenance.
              </div>
            </div>
          ) : (
            <div className="p-4 bg-[#FEF2F2] border-2 border-[#DC2626] flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" aria-hidden="true" />
              <div className="text-sm text-[#7F1D1D]">
                <strong>Repair attempt budget exhausted or unresolved.</strong>{' '}
                {verification.failed} mismatch(es) remain. Passing receipt will not be issued.
              </div>
            </div>
          )}

          {/* Repair Attempt History Table */}
          {repairHistory.length > 0 && (
            <div className="space-y-2">
              <div className="font-mono text-xs font-bold text-[#111111]">
                REPAIR ATTEMPT HISTORY ({repairHistory.length}/{maxAttempts})
              </div>
              <div className="border-2 border-[#111111] overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#111111] bg-slate-100">
                      <th className="py-2 px-3">Attempt</th>
                      <th className="py-2 px-3">Rule</th>
                      <th className="py-2 px-3">Change Summary</th>
                      <th className="py-2 px-3">State</th>
                      <th className="py-2 px-3 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {repairHistory.map((item) => (
                      <tr key={item.attemptNumber}>
                        <td className="py-2 px-3 font-bold">#{item.attemptNumber}</td>
                        <td className="py-2 px-3 text-[#1D4ED8] font-bold">{item.ruleId}</td>
                        <td className="py-2 px-3 font-sans text-xs text-slate-800">
                          {item.summary}
                        </td>
                        <td className="py-2 px-3">
                          {item.state === 'verified-rerun' ? (
                            <span className="text-[#15803D] font-bold">Verified on Rerun</span>
                          ) : (
                            <span className="text-[#854D0E] font-bold">Applied · Pending Rerun</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {item.afterPassCount !== null ? (
                            <span>
                              {item.beforePassCount}/30 →{' '}
                              <strong
                                className={
                                  item.remainingMismatches === 0
                                    ? 'text-[#15803D]'
                                    : 'text-[#111111]'
                                }
                              >
                                {item.afterPassCount}/30
                              </strong>{' '}
                              ({item.remainingMismatches} left)
                            </span>
                          ) : (
                            <span className="text-slate-500">Awaiting rerun</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
