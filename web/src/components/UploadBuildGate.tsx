import { useRef } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCode2,
  Loader2,
  Plus,
  Play,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BuildCheckResult, StagedFile } from '../engine/types';
import { ShadowSkeleton } from './ShadowSkeleton';

interface UploadBuildGateProps {
  stagedFiles: StagedFile[];
  compilerFlags: string;
  buildCheck: BuildCheckResult | null;
  collapsed: boolean;
  stagingFiles?: boolean;
  loadingDemo?: boolean;
  buildChecking?: boolean;
  onToggleCollapsed: () => void;
  onCompilerFlagsChange: (flags: string) => void;
  onStageDemoCobol: () => void;
  onStageDemoCopybook: () => void;
  onUploadLocalFile: (file: File, kind: 'cbl' | 'cpy') => void;
  onRemoveFile: (fileId: string) => void;
  onLoadFullDemo: () => void;
  onLoadCobolOnlyBlockerDemo: () => void;
  onRunBuildCheck: () => void;
}

export function UploadBuildGate({
  stagedFiles,
  compilerFlags,
  buildCheck,
  collapsed,
  stagingFiles = false,
  loadingDemo = false,
  buildChecking = false,
  onToggleCollapsed,
  onCompilerFlagsChange,
  onStageDemoCobol,
  onStageDemoCopybook,
  onUploadLocalFile,
  onRemoveFile,
  onLoadFullDemo,
  onLoadCobolOnlyBlockerDemo,
  onRunBuildCheck,
}: UploadBuildGateProps) {
  const cblInputRef = useRef<HTMLInputElement>(null);
  const cpyInputRef = useRef<HTMLInputElement>(null);

  const hasCobol = stagedFiles.some((f) => f.kind === 'cbl');
  const hasCopybook = stagedFiles.some((f) => f.kind === 'cpy');
  const isGateBusy = stagingFiles || loadingDemo || buildChecking;

  if (collapsed && buildCheck?.passed) {
    return (
      <section
        id="region-upload-gate"
        aria-label="Staged build inputs summary"
        className="vf-panel-subtle px-4 py-3 flex flex-wrap items-center justify-between gap-3 scroll-mt-28"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {isGateBusy ? (
            <span
              role="status"
              aria-live="polite"
              aria-busy="true"
              className="inline-flex items-center gap-1.5 font-mono font-bold text-[#1D4ED8]"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>
                {buildChecking
                  ? 'Running cobc -E build-parity check...'
                  : loadingDemo
                  ? 'Loading demo slice...'
                  : 'Staging files...'}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#15803D]">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              BUILD-PARITY PASSED
            </span>
          )}
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono text-slate-800">
            {stagedFiles.map((file) => (
              <span key={file.id} className="inline-flex items-center gap-1.5">
                <FileCode2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <strong>{file.name}</strong>
                <span className="text-slate-500">({file.shortSha})</span>
              </span>
            ))}
          </div>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span className="font-mono text-slate-600">
            cobc -E <strong className="text-[#111111]">{buildCheck.compilerFlags}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleCollapsed}
          disabled={isGateBusy}
          className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1"
        >
          <span>Edit Staged Inputs</span>
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section
      id="region-upload-gate"
      aria-label="Stage 01 Upload and Stage 02 Build-Parity Gate"
      className="max-w-[960px] mx-auto w-full scroll-mt-28"
    >
      <div className="vf-panel p-6 sm:p-8">
        {/* Card Header matching reference screenshot */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-[#111111]">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#111111] leading-tight text-balance">
              Stage legacy COBOL source and SYSLIB copybooks for the verification oracle.
            </h1>
            <p className="font-mono text-xs sm:text-sm text-slate-600">
              Stage 01 Upload &amp; Stage 02 Build-Parity Gate (cobc -E) · Prepared demo slice or local file upload
            </p>
          </div>

          {buildCheck?.passed && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleCollapsed}
                className="vf-btn vf-btn-secondary text-xs font-mono px-2.5 py-2"
                aria-label="Collapse upload gate"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Two Dashed Staging Zones (Direct visual match to screenshot) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
          {/* .cbl Program Source */}
          <div className="border-2 border-dashed border-[#111111] p-5 bg-white flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-mono text-sm font-bold text-[#111111]">
                .cbl — Program Source
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Main COBOL source unit (e.g. <code className="font-mono font-semibold text-[#111111]">LOANACC.cbl</code>) containing PROCEDURE logic and COPY declarations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStageDemoCobol}
                disabled={isGateBusy}
                className={`vf-btn text-xs font-mono px-4 py-2.5 ${
                  hasCobol ? 'vf-btn-success' : 'vf-btn-secondary'
                }`}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{hasCobol ? 'LOANACC.CBL STAGED' : 'STAGE LOANACC.CBL'}</span>
              </button>
              <input
                ref={cblInputRef}
                type="file"
                accept=".cbl,.cob,.txt"
                className="sr-only"
                aria-label="Upload local COBOL source file"
                disabled={isGateBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadLocalFile(file, 'cbl');
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => cblInputRef.current?.click()}
                disabled={isGateBusy}
                className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-2.5"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload .cbl</span>
              </button>
            </div>
          </div>

          {/* .cpy Copybooks (SYSLIB) */}
          <div className="border-2 border-dashed border-[#111111] p-5 bg-white flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-mono text-sm font-bold text-[#111111]">
                .cpy — Copybooks (SYSLIB)
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Record layouts required by <code className="font-mono font-semibold text-[#111111]">cobc -E</code> (e.g. <code className="font-mono font-semibold text-[#111111]">LOANREC.cpy</code>). Missing copybooks block analysis.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStageDemoCopybook}
                disabled={isGateBusy}
                className={`vf-btn text-xs font-mono px-4 py-2.5 ${
                  hasCopybook ? 'vf-btn-success' : 'vf-btn-secondary'
                }`}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{hasCopybook ? 'LOANREC.CPY STAGED' : 'STAGE LOANREC.CPY'}</span>
              </button>
              <input
                ref={cpyInputRef}
                type="file"
                accept=".cpy,.txt"
                className="sr-only"
                aria-label="Upload local COBOL copybook file"
                disabled={isGateBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadLocalFile(file, 'cpy');
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => cpyInputRef.current?.click()}
                disabled={isGateBusy}
                className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-2.5"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload .cpy</span>
              </button>
            </div>
          </div>
        </div>

        {/* Compiler Flags */}
        <div className="mt-6">
          <label
            htmlFor="compiler-flags-input"
            className="block font-mono text-xs font-bold tracking-wide text-[#111111] mb-2"
          >
            COMPILER FLAGS (COBC -E)
          </label>
          <input
            id="compiler-flags-input"
            type="text"
            value={compilerFlags}
            disabled={isGateBusy}
            onChange={(e) => onCompilerFlagsChange(e.target.value)}
            className="w-full font-mono text-sm px-3.5 py-2.5 bg-white border-2 border-[#111111] text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] disabled:opacity-60"
          />
        </div>

        {/* Staged Files Table */}
        <div className="mt-6 border-2 border-[#111111] bg-white">
          <div className="px-4 py-2.5 border-b-2 border-[#111111] bg-slate-50 flex items-center justify-between font-mono text-xs font-bold text-[#111111]">
            <span>STAGED FILES ({stagedFiles.length})</span>
            <span>STATUS</span>
          </div>

          {stagingFiles || loadingDemo ? (
            <div className="p-3">
              <ShadowSkeleton
                variant="staged-list"
                label={
                  loadingDemo
                    ? 'Loading prepared demo slice...'
                    : 'Staging source and copybook files...'
                }
              />
            </div>
          ) : stagedFiles.length === 0 ? (
            <div className="px-4 py-5 font-mono text-xs sm:text-sm text-slate-600">
              No files staged. Use &ldquo;Load .cbl Only (Test Blocker)&rdquo; to verify the Build-Parity Blocker, or &ldquo;Load Full Demo Slice&rdquo; for the complete COBOL → Go workflow.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {stagedFiles.map((file) => (
                <li
                  key={file.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold text-[#111111]">{file.name}</span>
                    <span className="text-slate-500">
                      {file.kind === 'cbl' ? 'Program Unit' : 'SYSLIB Copybook'} ·{' '}
                      {file.sizeBytes} B · SHA {file.shortSha}
                    </span>
                    <span className="text-slate-600">
                      ({file.sourceOrigin === 'prepared-demo' ? 'Prepared Demo' : 'Uploaded'})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#15803D]">STAGED</span>
                    <button
                      type="button"
                      onClick={() => onRemoveFile(file.id)}
                      disabled={isGateBusy}
                      aria-label={`Remove ${file.name}`}
                      className="p-1 text-slate-500 hover:text-[#DC2626] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Build-Parity Check Loading Shadow Skeleton */}
        {buildChecking && (
          <ShadowSkeleton
            variant="build-check"
            label="Running cobc -E build-parity check..."
            className="mt-5"
          />
        )}

        {/* Truthful Build-Parity Blocker Banner */}
        {!buildChecking && buildCheck && !buildCheck.passed && (
          <div
            role="alert"
            data-testid="build-blocker-alert"
            className="mt-5 p-4 bg-[#FEF2F2] border-2 border-[#DC2626] shadow-[3px_3px_0px_#DC2626] space-y-3"
          >
            <div className="flex items-start gap-3">
              <AlertOctagon className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <div className="font-mono text-xs font-bold text-[#991B1B]">
                  BUILD-PARITY GATE BLOCKED — DOWNSTREAM STAGES LOCKED
                </div>
                {buildCheck.blockers.map((blocker) => (
                  <div key={`${blocker.code}-${blocker.missingCopybook}`} className="text-sm text-[#7F1D1D] space-y-1">
                    <p className="font-medium">{blocker.explanation}</p>
                    <p className="font-mono text-xs text-[#991B1B]">
                      Required action: {blocker.recommendedAction}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {!hasCopybook && hasCobol && (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={isGateBusy}
                  onClick={() => {
                    onStageDemoCopybook();
                  }}
                  className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stage Missing LOANREC.cpy</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Primary Gate Action Footer */}
        <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onLoadFullDemo}
              disabled={isGateBusy}
              className="vf-btn vf-btn-secondary text-xs font-mono px-4 py-2.5"
            >
              <span>{loadingDemo ? 'Loading Demo...' : 'Load Full Demo Slice'}</span>
            </button>
            <button
              type="button"
              onClick={onLoadCobolOnlyBlockerDemo}
              disabled={isGateBusy}
              className="vf-btn vf-btn-secondary text-xs font-mono px-4 py-2.5"
            >
              <span>Load .cbl Only (Test Blocker)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onRunBuildCheck}
            disabled={stagedFiles.length === 0 || isGateBusy}
            aria-busy={buildChecking ? 'true' : undefined}
            className="vf-btn vf-btn-primary text-xs sm:text-sm font-mono px-5 py-2.5"
          >
            {buildChecking ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {buildChecking ? 'Running Build-Parity Check...' : 'Run Build-Parity Check'}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
