import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Loader2,
  Menu,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { GoRevision, RunStatus, VerificationSummary } from '../engine/types';

interface HeaderBarProps {
  runId: string;
  projectName: string;
  runStatus: RunStatus;
  activeRunLabel?: string | null;
  isBusy?: boolean;
  isApproving?: boolean;
  isResetting?: boolean;
  stagedFileCount: number;
  legacyShortSha: string | null;
  goShortSha: string | null;
  goRevision: GoRevision | null;
  extractedRuleCount: number;
  verification: VerificationSummary | null;
  repairAttemptsUsed: number;
  maxRepairAttempts: number;
  approved: boolean;
  onLoadFullDemo: () => void;
  onResetRun: () => void;
  onInspectReceipt: () => void;
  onApproveRun: () => void;
  onOpenMcpDrawer: () => void;
  primaryNextAction: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    variant?: 'primary' | 'success';
  } | null;
}

const STATUS_META: Record<
  RunStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  IDLE: {
    label: 'STATUS: IDLE',
    bg: 'bg-white',
    text: 'text-[#111111]',
    border: 'border-[#111111]',
  },
  BLOCKED: {
    label: 'STATUS: BLOCKED',
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#991B1B]',
    border: 'border-[#DC2626]',
  },
  RUNNING: {
    label: 'STATUS: RUNNING',
    bg: 'bg-[#FEF9C3]',
    text: 'text-[#854D0E]',
    border: 'border-[#111111]',
  },
  MISMATCH_FOUND: {
    label: 'STATUS: MISMATCH',
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#991B1B]',
    border: 'border-[#DC2626]',
  },
  VERIFIED_SCOPED: {
    label: 'STATUS: PASSED (30/30)',
    bg: 'bg-[#DCFCE7]',
    text: 'text-[#14532D]',
    border: 'border-[#15803D]',
  },
  REPAIR_EXHAUSTED: {
    label: 'STATUS: UNRESOLVED',
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#991B1B]',
    border: 'border-[#DC2626]',
  },
};

export function HeaderBar({
  runId,
  projectName,
  runStatus,
  activeRunLabel = null,
  isBusy = false,
  isApproving = false,
  isResetting = false,
  stagedFileCount,
  legacyShortSha,
  goShortSha,
  goRevision,
  extractedRuleCount,
  verification,
  repairAttemptsUsed,
  maxRepairAttempts,
  approved,
  onLoadFullDemo,
  onResetRun,
  onInspectReceipt,
  onApproveRun,
  onOpenMcpDrawer,
  primaryNextAction,
}: HeaderBarProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [showFortranInfo, setShowFortranInfo] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionsMenuOpen]);

  const statusMeta = STATUS_META[runStatus];
  const statusLabel =
    runStatus === 'VERIFIED_SCOPED' && verification
      ? `STATUS: PASSED (${verification.passed}/${verification.total})`
      : statusMeta.label;
  const canApprove =
    verification !== null && verification.failed === 0 && verification.total > 0;
  const isActivelyRunning = Boolean(activeRunLabel);

  return (
    <header
      id="region-r1-header"
      className="md:sticky md:top-0 z-30 bg-white border-b-2 border-[#111111]"
    >
      {/* Row 1: Brand identity, Language Pair, Run State */}
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-1 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* ColdBoot Brand Mark */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="inline-flex items-center justify-center w-5 h-5 bg-[#111111] border border-[#111111]"
              aria-hidden="true"
            >
              <span className="w-2 h-2 bg-[#FCD307]" />
            </span>
            <span className="text-sm font-extrabold tracking-tight leading-none">
              <span className="text-[#111111]">Cold</span>
              <span className="text-[#1D4ED8]">Boot</span>
            </span>
          </div>

          <span className="text-xs font-semibold text-slate-800 truncate max-w-[240px] sm:max-w-none leading-tight">
            {stagedFileCount === 0 ? 'No files loaded' : projectName}
          </span>

          {/* Language Pair Selector including FORTRAN Cartridge (Planned) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLangMenuOpen((v) => !v);
                setShowFortranInfo(false);
              }}
              aria-expanded={langMenuOpen}
              aria-label="Select modernization language pair"
              className="vf-btn vf-btn-secondary text-[11px] font-mono px-2 py-0.5 leading-tight"
            >
              <span>COBOL</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
              <span>Go</span>
              <ChevronDown className="w-3 h-3 ml-0.5" aria-hidden="true" />
            </button>

            {langMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-1.5 w-72 sm:w-80 bg-white border-2 border-[#111111] shadow-[4px_4px_0px_#111111] z-50 p-2"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLangMenuOpen(false);
                    setShowFortranInfo(false);
                  }}
                  className="w-full text-left p-2.5 bg-[#FEF9C3] border border-[#111111] flex items-center justify-between gap-2 hover:bg-[#FDE047] transition-colors cursor-pointer"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-[#111111]">
                      COBOL → Go
                    </div>
                    <div className="text-xs text-slate-700 mt-0.5">
                      IBM COMP-3 / GnuCOBOL cobc -E slice
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#15803D]">
                    Active
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setShowFortranInfo((v) => !v)}
                  className="w-full text-left p-2.5 mt-1.5 border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="font-mono text-xs font-bold text-slate-700">
                      FORTRAN → Go
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      25-day cartridge extension (gfortran)
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-slate-600">
                    Planned
                  </span>
                </button>

                {showFortranInfo && (
                  <div className="mt-2 p-2.5 bg-slate-50 border border-slate-300 text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-[#111111]">
                      FORTRAN Cartridge · Status: Planned
                    </div>
                    <p>
                      Target input: Fortran 77/90 source + module interfaces validated via{' '}
                      <code className="font-mono text-[11px]">gfortran -fsyntax-only</code>.
                    </p>
                    <p className="text-slate-500">
                      Not yet implemented in this prototype; active execution remains COBOL → Go.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Run State, Repair Budget, Legacy SHA */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div
            data-testid="run-status-indicator"
            aria-busy={isActivelyRunning ? 'true' : undefined}
            aria-live={isActivelyRunning ? 'polite' : undefined}
            title={activeRunLabel ?? undefined}
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold px-2 py-0.5 leading-tight border-2 whitespace-nowrap ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
          >
            {isActivelyRunning && (
              <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
            )}
            <span>{statusLabel}</span>
          </div>

          <div
            className="font-mono text-[11px] font-semibold px-2 py-0.5 leading-tight border border-[#111111] bg-white text-[#111111] whitespace-nowrap"
            title="Bounded AI repair policy: maximum 3 attempts"
          >
            Repair {repairAttemptsUsed}/{maxRepairAttempts}
          </div>

          <div className="hidden xl:flex items-center font-mono text-[11px] px-2 py-0.5 leading-tight border border-slate-300 bg-slate-50 text-slate-600 whitespace-nowrap">
            Legacy SHA ▸ {legacyShortSha ?? '—'}
          </div>
        </div>
      </div>

      {/* Row 2: Telemetry Metadata Strip & Primary Workflow Actions */}
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-1 flex flex-wrap items-center justify-between gap-2 bg-white">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] leading-tight text-slate-700 min-w-0">
          <span>
            Rules:{' '}
            <strong className="text-[#1D4ED8]">
              {extractedRuleCount > 0 ? extractedRuleCount : '—'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <span>
            Go SHA ▸{' '}
            <strong className="text-[#111111]">
              {goShortSha ? `${goShortSha} (${goRevision})` : '—'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">
            |
          </span>
          <span data-testid="header-oracle-ratio">
            Oracle ratio:{' '}
            <strong
              className={
                verification
                  ? verification.failed === 0
                    ? 'text-[#15803D]'
                    : 'text-[#DC2626]'
                  : 'text-slate-600'
              }
            >
              {verification ? `${verification.passed}/${verification.total}` : '—/30'}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div
            ref={actionsMenuRef}
            className="relative"
            onMouseEnter={() => setActionsMenuOpen(true)}
            onMouseLeave={() => setActionsMenuOpen(false)}
          >
            <button
              type="button"
              onClick={() => setActionsMenuOpen((v) => !v)}
              aria-expanded={actionsMenuOpen}
              aria-haspopup="menu"
              aria-label="Open run actions menu"
              className={`vf-btn text-[11px] font-mono px-2.5 py-0.5 leading-tight ${
                canApprove ? 'vf-btn-secondary' : 'vf-btn-primary'
              }`}
            >
              <Menu className="w-3 h-3" aria-hidden="true" />
              <span>Actions</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${
                  actionsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {actionsMenuOpen && (
              <div className="absolute right-0 top-full pt-1.5 z-50 w-64">
                <div
                  role="menu"
                  aria-label="Run actions"
                  className="bg-white border-2 border-[#111111] shadow-[4px_4px_0px_#111111] p-2 space-y-1.5"
                >
                  {!canApprove && primaryNextAction && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        primaryNextAction.onClick();
                      }}
                      disabled={primaryNextAction.disabled || isBusy}
                      className={`vf-btn w-full justify-start text-xs font-mono px-3 py-2 ${
                        primaryNextAction.variant === 'success'
                          ? 'vf-btn-success'
                          : 'vf-btn-primary'
                      }`}
                    >
                      {runStatus === 'BLOCKED' ? (
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{primaryNextAction.label}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      onInspectReceipt();
                    }}
                    disabled={!verification}
                    className="vf-btn vf-btn-secondary w-full justify-start text-xs font-mono px-3 py-2"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Inspect Receipt</span>
                  </button>

                  {stagedFileCount > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        onResetRun();
                      }}
                      disabled={isResetting}
                      aria-busy={isResetting ? 'true' : undefined}
                      className="vf-btn vf-btn-secondary w-full justify-start text-xs font-mono px-3 py-2"
                    >
                      {isResetting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isResetting ? 'Resetting Run...' : 'New Run'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {canApprove && (
            <button
              type="button"
              onClick={onApproveRun}
              disabled={isApproving}
              aria-busy={isApproving ? 'true' : undefined}
              className={`vf-btn text-[11px] font-mono px-2.5 py-0.5 leading-tight ${
                approved ? 'vf-btn-success' : 'vf-btn-primary'
              }`}
            >
              {isApproving ? (
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              )}
              <span>
                {isApproving
                  ? 'Approving...'
                  : approved
                  ? 'Approved (Scoped)'
                  : 'Approve Scoped Build'}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
