import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  FlaskConical,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  GoRevision,
  SmtCheckResult,
  VectorVerificationResult,
  VerificationSummary,
} from '../engine/types';
import { formatMoney } from '../engine/verification';
import { ShadowSkeleton } from './ShadowSkeleton';

interface VerificationDockProps {
  generated: boolean;
  goRevision: GoRevision;
  verification: VerificationSummary | null;
  selectedVectorId: string;
  smtResult?: SmtCheckResult | null;
  smtLoading?: boolean;
  verifying?: boolean;
  runningLabel?: string | null;
  defaultTab?: DockTab;
  onRunSmtCheck?: () => void;
  onSelectVector: (vectorId: string) => void;
  onRunVerification: () => void;
  onTraceMismatchToCode: (result: VectorVerificationResult) => void;
  onOpenRepairPanel: () => void;
}

type VectorFilter = 'all' | 'failed' | 'passed';
type DockTab = 'diamond' | 'z3';

export function VerificationDock({
  generated,
  goRevision,
  verification,
  selectedVectorId,
  smtResult = null,
  smtLoading = false,
  verifying = false,
  runningLabel = null,
  defaultTab = 'diamond',
  onRunSmtCheck,
  onSelectVector,
  onRunVerification,
  onTraceMismatchToCode,
  onOpenRepairPanel,
}: VerificationDockProps) {
  const [filter, setFilter] = useState<VectorFilter>('all');
  const [activeTab, setActiveTab] = useState<DockTab>(defaultTab);

  const filteredResults = useMemo(() => {
    if (!verification) return [];
    if (filter === 'failed') return verification.results.filter((r) => !r.passed);
    if (filter === 'passed') return verification.results.filter((r) => r.passed);
    return verification.results;
  }, [verification, filter]);

  const selectedResult = useMemo(() => {
    if (!verification) return null;
    return (
      verification.results.find((r) => r.vector.id === selectedVectorId) ??
      verification.results.find((r) => !r.passed) ??
      verification.results[0] ??
      null
    );
  }, [verification, selectedVectorId]);

  return (
    <section
      id="region-r4-verification"
      aria-label="R4 Verification Dock — The Verification Diamond"
      className="vf-panel overflow-hidden scroll-mt-28"
    >
      {/* Dock Header */}
      <div className="px-4 sm:px-5 py-3 border-b-2 border-[#111111] bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm sm:text-base font-extrabold text-[#111111] tracking-tight">
            R4 · Verification Dock (Verification Diamond)
          </h2>
          <span className="font-mono text-xs text-slate-600">
            Independent Dual-Oracle Execution · 30 Boundary Test Vectors
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border-2 border-[#111111] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('diamond')}
              className={`px-3 py-1 font-mono text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'diamond'
                  ? 'bg-[#FCD307] text-[#111111]'
                  : 'text-slate-600 hover:text-[#111111]'
              }`}
            >
              Oracle Execution &amp; Vectors
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('z3')}
              className={`px-3 py-1 font-mono text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'z3'
                  ? 'bg-[#FCD307] text-[#111111]'
                  : 'text-slate-600 hover:text-[#111111]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Z3 SMT Proofs</span>
              <span className="text-[10px] font-semibold text-slate-600">
                {smtResult?.status === 'UNSAT_EQUIVALENT'
                  ? 'UNSAT'
                  : smtResult?.status === 'SAT_COUNTEREXAMPLE'
                  ? 'SAT'
                  : 'SMT-LIB2'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onRunVerification}
            disabled={!generated || verifying}
            aria-busy={verifying ? 'true' : undefined}
            className="vf-btn vf-btn-primary text-xs font-mono px-4 py-1.5"
          >
            {verifying ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {verifying
                ? 'Running Dual Verification...'
                : verification
                ? `Rerun Dual Verification (${goRevision})`
                : 'Run Dual Verification'}
            </span>
          </button>
        </div>
      </div>

      {verifying && (
        <div
          data-testid="verification-running-indicator"
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="px-4 sm:px-5 py-2.5 bg-[#FEF9C3] border-b-2 border-[#111111] flex items-center gap-2 font-mono text-xs font-bold text-[#111111]"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8] shrink-0" aria-hidden="true" />
          <span>{runningLabel ?? 'Running Dual Verification across 30 vectors...'}</span>
        </div>
      )}

      {activeTab === 'z3' ? (
        /* Z3 SMT Formal Equivalence Check */
        <div className="p-5 sm:p-6 bg-white space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="space-y-1 max-w-3xl">
              <div className="font-mono text-xs text-slate-600">
                Formal Verification · Status:{' '}
                <strong className="text-slate-800">{smtResult?.status ?? 'UNRUN'}</strong> ·
                Complementary to execution-based test vectors
              </div>
              <h3 className="text-base font-extrabold text-[#111111]">
                Z3 SMT Formal Equivalence Extension
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                Passing all 30 executed test vectors confirms behavioral agreement on those concrete cases only. Z3 SMT verification formally checks arithmetic and boundary invariants across the full COMP-3 input domain.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onRunSmtCheck && (
                <button
                  type="button"
                  onClick={onRunSmtCheck}
                  disabled={!generated || smtLoading || verifying}
                  aria-busy={smtLoading ? 'true' : undefined}
                  className="vf-btn vf-btn-primary text-xs font-mono px-3.5 py-1.5"
                >
                  {smtLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{smtLoading ? 'Running Z3...' : `Run Z3 SMT Check (${goRevision})`}</span>
                </button>
              )}
              <span className="font-mono text-xs font-bold px-3 py-1.5 border border-slate-300 bg-slate-100 text-slate-700 inline-flex items-center gap-1.5">
                {smtResult?.status === 'UNSAT_EQUIVALENT' ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                ) : smtResult?.status === 'SAT_COUNTEREXAMPLE' ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                ) : (
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {smtResult?.status ?? 'Not Executed'}
              </span>
            </div>
          </div>

          {smtLoading ? (
            <div data-testid="smt-running-indicator">
              <ShadowSkeleton
                variant="smt"
                label="Running Z3 SMT formal equivalence check..."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-3">
              <div className="font-mono text-xs font-bold text-[#111111]">
                TARGET FORMAL PROPERTY SPECIFICATION
              </div>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="font-mono text-slate-500">Selected Property</dt>
                  <dd className="font-mono font-semibold text-[#111111] mt-0.5">
                    {smtResult?.property ??
                      '∀ P ∈ [0.01, 999999999.99], r ∈ [0, 0.99999], m ∈ [1, 999], d ∈ [0, 999]: COBOL_Output(P,r,m,d) = Go_Output(P,r,m,d)'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-slate-500">Solver Outcome</dt>
                  <dd className="font-mono font-bold text-slate-800 mt-0.5">
                    {smtResult
                      ? `${smtResult.status}${smtResult.solverVersion ? ` · ${smtResult.solverVersion}` : ''}`
                      : 'UNRUN — Click "Run Z3 SMT Check" when backend is connected'}
                  </dd>
                </div>
                {smtResult?.rawOutput && (
                  <div>
                    <dt className="font-mono text-slate-500">Solver Output</dt>
                    <dd className="font-mono text-[11px] text-slate-700 mt-0.5 whitespace-pre-wrap bg-white p-2 border border-slate-200 max-h-28 overflow-y-auto">
                      {smtResult.rawOutput}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-mono text-slate-500">Proof Scope Boundary</dt>
                  <dd className="text-slate-700 mt-0.5">
                    Finite test execution is never labeled as a formal SMT proof.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border-2 border-[#111111] p-4 bg-white space-y-2">
              <div className="font-mono text-xs font-bold text-[#111111]">
                SMT-LIB2 EQUIVALENCE QUERY ({goRevision})
              </div>
              <pre className="font-mono text-xs text-slate-700 bg-slate-50 p-3 border border-slate-200 overflow-x-auto leading-relaxed max-h-72 overflow-y-auto">
                {smtResult?.smtLib2 ??
                  `(declare-const principal Int) ; scaled x100 (COMP-3)
(declare-const rate Int)      ; scaled x100000
(declare-const term Int)
(assert (and (>= principal 1) (<= principal 99999999999)))
(assert (and (>= rate 0) (<= rate 99999)))
; Target query: check-sat on negation of equivalence
; (not (= cobol_interest go_interest))`}
              </pre>
            </div>
          </div>
          )}
        </div>
      ) : verifying ? (
        <div className="p-5 bg-white">
          <ShadowSkeleton
            variant="verification"
            label={runningLabel ?? 'Running Dual Verification across 30 vectors...'}
          />
        </div>
      ) : !verification ? (
        /* Pre-verification empty state */
        <div className="p-8 bg-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="font-mono text-xs font-bold text-slate-600">
              STAGE 05 VERIFICATION DIAMOND — READY FOR EXECUTION
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {generated
                ? 'Generated Go (loanacc.go) is ready. Execute Oracle Lane A (Immutable COBOL semantics) and Oracle Lane B (Generated Go) against the exact same 30 boundary test vectors to inspect behavior.'
                : 'Complete Stages 01–04 (Upload → Build Check → Analyze → Generate) to unlock independent dual-oracle verification.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRunVerification}
            disabled={!generated}
            className="vf-btn vf-btn-primary text-xs font-mono px-5 py-2.5"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Execute 30 Boundary Vectors</span>
          </button>
        </div>
      ) : (
        <div className="p-4 sm:p-5 bg-white space-y-5">
          {/* Dual Oracle Lanes A & B + Verification Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Oracle Lane A */}
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-[#111111]">
                  ORACLE LANE A · COBOL REFERENCE
                </span>
                <span className="font-mono text-[11px] font-bold text-[#1D4ED8] inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  IMMUTABLE
                </span>
              </div>
              <div className="font-mono text-xs text-slate-700">
                LOANACC.cbl + LOANREC.cpy · IBM COMP-3 (-std=ibm -ftruncate)
              </div>
              <div className="font-mono text-xs text-[#15803D] font-bold">
                Executed {verification.total}/{verification.total} vectors · Reference baseline preserved
              </div>
            </div>

            {/* Oracle Lane B */}
            <div className="border-2 border-[#111111] p-4 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-[#111111]">
                  ORACLE LANE B · GENERATED GO
                </span>
                <span className="font-mono text-[11px] font-bold text-slate-700">
                  REV {verification.revision.toUpperCase()}
                </span>
              </div>
              <div className="font-mono text-xs text-slate-700">
                loanacc.go + coldboot/cobolrt · Identical 30-vector input stream
              </div>
              <div
                className={`font-mono text-xs font-bold ${
                  verification.failed === 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {verification.failed === 0
                  ? `All ${verification.total} vectors matched Oracle Lane A`
                  : `${verification.failed} behavioral mismatch(es) detected vs Lane A`}
              </div>
            </div>

            {/* Verification Summary */}
            <div
              data-testid="verification-summary-card"
              className={`border-2 p-4 space-y-2 ${
                verification.failed === 0
                  ? 'border-[#15803D] bg-[#F0FDF4]'
                  : 'border-[#DC2626] bg-[#FEF2F2]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-extrabold text-[#111111]">
                  VERIFICATION SUMMARY
                </span>
                {verification.failed === 0 ? (
                  <span className="font-mono text-xs font-extrabold text-[#15803D] inline-flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    SCOPED PASS
                  </span>
                ) : (
                  <span className="font-mono text-xs font-extrabold text-[#DC2626] inline-flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    MISMATCH FOUND
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-4 font-mono">
                <span className="text-2xl font-extrabold text-[#111111]">
                  {verification.passed}/{verification.total}
                </span>
                <span className="text-xs font-bold text-slate-700">
                  {verification.passRatioPercent.toFixed(1)}% match · {verification.failed} failed
                </span>
              </div>

              <p className="text-[11px] text-slate-700 leading-snug">
                {verification.scopeStatement}
              </p>
            </div>
          </div>

          {/* Vector Detail & Mismatch Inspector (Left) + Scrollable Vector Grid (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Test Vector Detail & Mismatch Inspector */}
            {selectedResult && (
              <div
                data-testid="vector-detail-panel"
                className="lg:col-span-6 border-2 border-[#111111] bg-slate-50 p-4 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-300">
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-500">
                      TEST VECTOR DETAIL &amp; MISMATCH INSPECTOR
                    </div>
                    <h3 className="font-mono text-sm font-extrabold text-[#111111] mt-0.5">
                      {selectedResult.vector.id} · {selectedResult.vector.name}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">
                      {selectedResult.vector.purpose}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xs font-extrabold px-2.5 py-1 border-2 shrink-0 inline-flex items-center gap-1 ${
                      selectedResult.passed
                        ? 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                        : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]'
                    }`}
                  >
                    {selectedResult.passed ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        PASS
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        FAIL
                      </>
                    )}
                  </span>
                </div>

                {/* Shared Input Vector */}
                <div className="bg-white border border-slate-300 p-3">
                  <div className="font-mono text-[11px] font-bold text-slate-500 mb-1.5">
                    SHARED INPUT VECTOR (FED IDENTICALLY TO LANE A &amp; LANE B)
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-xs text-[#111111]">
                    <div>
                      Principal:{' '}
                      <strong>${formatMoney(selectedResult.vector.input.principal)}</strong>
                    </div>
                    <div>
                      Annual Rate:{' '}
                      <strong>{selectedResult.vector.input.annualRate.toFixed(5)}</strong>
                    </div>
                    <div>
                      Term Months: <strong>{selectedResult.vector.input.termMonths}</strong>
                    </div>
                    <div>
                      Days Late: <strong>{selectedResult.vector.input.daysLate}</strong>
                    </div>
                  </div>
                </div>

                {/* Field-by-field Comparison Table */}
                <div className="bg-white border border-[#111111] overflow-x-auto">
                  <table className="w-full text-left font-mono text-xs">
                    <thead>
                      <tr className="border-b border-[#111111] bg-slate-100 text-[#111111]">
                        <th className="py-2 px-3">Field</th>
                        <th className="py-2 px-3 text-right">COBOL (A)</th>
                        <th className="py-2 px-3 text-right">Go ({verification.revision})</th>
                        <th className="py-2 px-3 text-right">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(
                        [
                          {
                            label: 'interest',
                            a: `$${formatMoney(selectedResult.cobolOutput.interest)}`,
                            b: `$${formatMoney(selectedResult.goOutput.interest)}`,
                            diff: Number(
                              (
                                selectedResult.goOutput.interest -
                                selectedResult.cobolOutput.interest
                              ).toFixed(2)
                            ),
                          },
                          {
                            label: 'lateFee',
                            a: `$${formatMoney(selectedResult.cobolOutput.lateFee)}`,
                            b: `$${formatMoney(selectedResult.goOutput.lateFee)}`,
                            diff: Number(
                              (
                                selectedResult.goOutput.lateFee -
                                selectedResult.cobolOutput.lateFee
                              ).toFixed(2)
                            ),
                          },
                          {
                            label: 'totalDue',
                            a: `$${formatMoney(selectedResult.cobolOutput.totalDue)}`,
                            b: `$${formatMoney(selectedResult.goOutput.totalDue)}`,
                            diff: Number(
                              (
                                selectedResult.goOutput.totalDue -
                                selectedResult.cobolOutput.totalDue
                              ).toFixed(2)
                            ),
                          },
                          {
                            label: 'tier',
                            a: selectedResult.cobolOutput.tierApplied,
                            b: selectedResult.goOutput.tierApplied,
                            diff:
                              selectedResult.cobolOutput.tierApplied ===
                              selectedResult.goOutput.tierApplied
                                ? 0
                                : null,
                          },
                          {
                            label: 'sizeError',
                            a: String(selectedResult.cobolOutput.sizeError),
                            b: String(selectedResult.goOutput.sizeError),
                            diff:
                              selectedResult.cobolOutput.sizeError ===
                              selectedResult.goOutput.sizeError
                                ? 0
                                : null,
                          },
                        ] as const
                      ).map((row) => {
                        const isMismatch = row.diff !== 0;
                        return (
                          <tr
                            key={row.label}
                            className={isMismatch ? 'bg-[#FEF2F2] font-bold text-[#991B1B]' : ''}
                          >
                            <td className="py-2 px-3">{row.label}</td>
                            <td className="py-2 px-3 text-right">{row.a}</td>
                            <td className="py-2 px-3 text-right">{row.b}</td>
                            <td className="py-2 px-3 text-right">
                              {row.diff === 0
                                ? '0.00'
                                : row.diff === null
                                ? 'DIFF'
                                : `${row.diff > 0 ? '+' : ''}${row.diff.toFixed(2)}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Traceability & Repair Actions for Mismatches */}
                {!selectedResult.passed && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onTraceMismatchToCode(selectedResult)}
                      className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-2"
                    >
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Trace {selectedResult.mismatchCauseRuleId} (L{selectedResult.cobolLine} ↔ L
                        {selectedResult.goLine})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenRepairPanel}
                      className="vf-btn vf-btn-primary text-xs font-mono px-3.5 py-2"
                    >
                      <span>Open AI Repair Panel</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Right: Scrollable 10-at-a-Time Boundary Test Vector Grid */}
            <div data-testid="vector-grid-panel" className="lg:col-span-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono text-xs font-bold text-[#111111]">
                  BOUNDARY TEST VECTORS ({filteredResults.length})
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className={`vf-btn text-[11px] px-2.5 py-1 ${
                      filter === 'all' ? 'vf-btn-primary' : 'vf-btn-secondary'
                    }`}
                  >
                    All ({verification.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('failed')}
                    className={`vf-btn text-[11px] px-2.5 py-1 ${
                      filter === 'failed' ? 'vf-btn-danger' : 'vf-btn-secondary'
                    }`}
                  >
                    Failed ({verification.failed})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('passed')}
                    className={`vf-btn text-[11px] px-2.5 py-1 ${
                      filter === 'passed' ? 'vf-btn-success' : 'vf-btn-secondary'
                    }`}
                  >
                    Passed ({verification.passed})
                  </button>
                </div>
              </div>

              {filteredResults.length === 0 ? (
                <div className="p-5 border-2 border-[#111111] bg-slate-50 font-mono text-xs text-slate-600">
                  No vectors match the &ldquo;{filter}&rdquo; filter for revision {verification.revision}.
                </div>
              ) : (
                <>
                  <div
                    data-testid="vector-scroll-container"
                    tabIndex={0}
                    aria-label="Boundary test vectors list, showing 10 at a time, scroll to view more"
                    className="border-2 border-[#111111] bg-slate-50/70 p-2.5 max-h-[434px] overflow-y-auto overscroll-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      {filteredResults.map((item) => {
                        const isSelected = selectedResult?.vector.id === item.vector.id;
                        return (
                          <button
                            key={item.vector.id}
                            type="button"
                            onClick={() => onSelectVector(item.vector.id)}
                            data-testid={`vector-btn-${item.vector.id}`}
                            className={`vf-vector-cell h-[74px] flex flex-col justify-between text-left p-2.5 border-2 cursor-pointer ${
                              isSelected
                                ? 'bg-[#FEF9C3] border-[#111111] shadow-[2px_2px_0px_#111111]'
                                : item.passed
                                ? 'bg-[#F0FDF4] border-[#15803D]/60 hover:border-[#111111]'
                                : 'bg-[#FEF2F2] border-[#DC2626] hover:border-[#111111]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-mono text-xs font-extrabold w-full">
                              <span className="text-[#111111]">{item.vector.id}</span>
                              {item.passed ? (
                                <span className="text-[#15803D] text-[10px]">PASS</span>
                              ) : (
                                <span className="text-[#DC2626] text-[10px]">FAIL</span>
                              )}
                            </div>
                            <div className="min-w-0 w-full">
                              <div className="text-[11px] font-semibold text-slate-800 truncate">
                                {item.vector.category}
                              </div>
                              <div
                                className="text-[10px] text-slate-500 truncate"
                                title={item.vector.name}
                              >
                                {item.vector.name}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {filteredResults.length > 10 && (
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-600 px-0.5">
                      <span>Showing 10 vectors at a time</span>
                      <span>Scroll for all {filteredResults.length} vectors</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
