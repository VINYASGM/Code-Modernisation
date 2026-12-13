import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Cpu,
  GitBranch,
  Layers,
  Link2,
  Loader2,
  Play,
  ShieldAlert,
} from 'lucide-react';
import type {
  BusinessRule,
  C4Graph,
  C4Level,
  C4Node,
  CobolHazard,
  GoRevision,
  StagedFile,
  VerificationSummary,
} from '../engine/types';
import { ShadowSkeleton } from './ShadowSkeleton';

interface ModernizationWorkspaceProps {
  cobolFile: StagedFile;
  copybookFile: StagedFile | null;
  analyzed: boolean;
  generated: boolean;
  goCode: string;
  goRevision: GoRevision;
  goShortSha: string;
  hazards: CobolHazard[];
  rules: BusinessRule[];
  verification: VerificationSummary | null;
  selectedRuleId: string | null;
  selectedHazardId: string | null;
  highlightedMismatch: { cobolLine: number; goLine: number; vectorId: string; ruleId: string } | null;
  c4Graph?: C4Graph | null;
  analyzing?: boolean;
  generating?: boolean;
  verifying?: boolean;
  defaultMode?: WorkspaceMode;
  onSelectRule: (ruleId: string) => void;
  onSelectHazard: (hazardId: string | null) => void;
  onRunAnalysis: () => void;
  onRunGenerate: () => void;
  onRunVerification: () => void;
}

type WorkspaceMode = 'code' | 'c4';

const C4_NODES: C4Node[] = [
  {
    id: 'loanacc-cbl',
    title: 'LOANACC.cbl',
    role: 'Legacy COBOL Unit (Immutable Oracle)',
    level: 'component',
    artifact: 'IBM Enterprise COBOL · 66 LOC',
    details:
      'Primary loan accrual procedure. Contains COMP-3 packed decimal computations, IBM ROUNDED half-up interest, tiered late fees, and ON SIZE ERROR saturation guards.',
    edgesTo: ['loanrec-cpy', 'cobol-oracle'],
  },
  {
    id: 'loanrec-cpy',
    title: 'LOANREC.cpy',
    role: 'SYSLIB Copybook Contract',
    level: 'component',
    artifact: 'LINKAGE SECTION Record Layout',
    details:
      'Defines PIC S9(9)V99 COMP-3 binary-coded decimal fields for LOAN-INPUT-RECORD and LOAN-OUTPUT-RECORD. Required by cobc -E before analysis.',
    edgesTo: ['loanacc-go'],
  },
  {
    id: 'cobolrt',
    title: 'coldboot/cobolrt',
    role: 'Deterministic Fixed-Point Runtime',
    level: 'container',
    artifact: 'Go Decimal & Rounding Helpers',
    details:
      'Provides exact base-10 scaled decimal arithmetic, RoundHalfUp(2) parity with IBM ROUNDED, and ExceedsMax9V2() PIC S9(9)V99 overflow checks.',
    edgesTo: ['loanacc-go'],
  },
  {
    id: 'loanacc-go',
    title: 'loanacc.go',
    role: 'Generated Go Target Artifact',
    level: 'component',
    artifact: 'Traceable to RULE-01..RULE-05',
    details:
      'Modernized Go package mapped block-by-block to extracted business rules and independently executed in Oracle Lane B.',
    edgesTo: ['verification-diamond'],
  },
  {
    id: 'cobol-oracle',
    title: 'Oracle Lane A (COBOL)',
    role: 'Reference Execution Harness',
    level: 'system',
    artifact: 'Isolated Reference Semantics',
    details:
      'Executes original COBOL logic against all 30 boundary vectors. Remains permanently read-only throughout AI repair.',
    edgesTo: ['verification-diamond'],
  },
  {
    id: 'verification-diamond',
    title: 'Verification Diamond',
    role: 'Independent Dual-Oracle Comparator',
    level: 'system',
    artifact: '30 Boundary Vectors · Δ Tolerance 0.00',
    details:
      'Feeds identical input vectors to Lane A and Lane B, surfaces field-level diffs, triggers bounded repair, and emits the verification receipt.',
    edgesTo: [],
  },
];

function formatCobolLine(line: string) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('*')) {
    return <span className="text-slate-400 italic">{line}</span>;
  }
  const keywordRegex =
    /\b(IDENTIFICATION|ENVIRONMENT|DATA|PROCEDURE|DIVISION|SECTION|PROGRAM-ID|WORKING-STORAGE|LINKAGE|COPY|COMPUTE|ROUNDED|ON SIZE ERROR|END-COMPUTE|PERFORM|MOVE|TO|IF|ELSE|END-IF|GOBACK|EXIT PARAGRAPH|PIC|COMP-3|COMP|VALUE|USING|OR)\b/g;
  const parts = line.split(keywordRegex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="text-[#1D4ED8] font-semibold">
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

function formatGoLine(line: string) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//')) {
    const isBug = trimmed.includes('BUG');
    const isRepaired = trimmed.includes('REPAIRED');
    return (
      <span
        className={
          isBug
            ? 'text-[#DC2626] font-semibold'
            : isRepaired
            ? 'text-[#15803D] font-semibold'
            : 'text-slate-500 italic'
        }
      >
        {line}
      </span>
    );
  }
  const keywordRegex = /\b(package|import|type|struct|func|if|else|return|int|bool|string|true|false)\b/g;
  const parts = line.split(keywordRegex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="text-[#1D4ED8] font-semibold">
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

const DEFAULT_PANE_WIDTHS: [number, number, number] = [42, 25, 33];
const MIN_PANE_PCT = 16;

function computeResizedPanes(
  startWidths: [number, number, number],
  handleIndex: 0 | 1,
  deltaPct: number
): [number, number, number] {
  if (handleIndex === 0) {
    const combined = startWidths[0] + startWidths[1];
    const nextA = Math.min(
      combined - MIN_PANE_PCT,
      Math.max(MIN_PANE_PCT, startWidths[0] + deltaPct)
    );
    const nextB = combined - nextA;
    return [nextA, nextB, startWidths[2]];
  }
  const combined = startWidths[1] + startWidths[2];
  const nextB = Math.min(
    combined - MIN_PANE_PCT,
    Math.max(MIN_PANE_PCT, startWidths[1] + deltaPct)
  );
  const nextC = combined - nextB;
  return [startWidths[0], nextB, nextC];
}

export function ModernizationWorkspace({
  cobolFile,
  copybookFile,
  analyzed,
  generated,
  goCode,
  goRevision,
  goShortSha,
  hazards,
  rules,
  verification,
  selectedRuleId,
  selectedHazardId,
  highlightedMismatch,
  c4Graph = null,
  analyzing = false,
  generating = false,
  verifying = false,
  defaultMode = 'code',
  onSelectRule,
  onSelectHazard,
  onRunAnalysis,
  onRunGenerate,
  onRunVerification,
}: ModernizationWorkspaceProps) {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(defaultMode);
  const [c4Level, setC4Level] = useState<C4Level>('component');
  const [selectedC4NodeId, setSelectedC4NodeId] = useState<string>('loanacc-cbl');
  const [showCopybookSource, setShowCopybookSource] = useState(false);
  const [paneWidths, setPaneWidths] = useState<[number, number, number]>(DEFAULT_PANE_WIDTHS);
  const [activeHandle, setActiveHandle] = useState<0 | 1 | null>(null);

  const panesContainerRef = useRef<HTMLDivElement>(null);
  const cobolScrollRef = useRef<HTMLDivElement>(null);
  const goScrollRef = useRef<HTMLDivElement>(null);
  const dragSessionRef = useRef<{
    handleIndex: 0 | 1;
    startX: number;
    startWidths: [number, number, number];
    availableWidth: number;
  } | null>(null);

  const stopResize = useCallback(() => {
    dragSessionRef.current = null;
    setActiveHandle(null);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, []);

  useEffect(() => {
    if (activeHandle === null) return;

    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || session.availableWidth <= 0) return;
      const deltaPct = ((e.clientX - session.startX) / session.availableWidth) * 100;
      setPaneWidths(computeResizedPanes(session.startWidths, session.handleIndex, deltaPct));
    };

    const handlePointerUp = () => {
      stopResize();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [activeHandle, stopResize]);

  const startResize = (handleIndex: 0 | 1, e: ReactPointerEvent<HTMLDivElement>) => {
    const container = panesContainerRef.current;
    if (!container) return;
    e.preventDefault();
    const containerWidth = container.getBoundingClientRect().width;
    const handleTotalWidth = 20; // Two 10px (w-2.5) drag handles
    dragSessionRef.current = {
      handleIndex,
      startX: e.clientX,
      startWidths: paneWidths,
      availableWidth: Math.max(1, containerWidth - handleTotalWidth),
    };
    setActiveHandle(handleIndex);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const resetPaneWidths = () => {
    setPaneWidths(DEFAULT_PANE_WIDTHS);
  };

  const handleResizeKeyDown = (handleIndex: 0 | 1, e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPaneWidths((prev) => computeResizedPanes(prev, handleIndex, -2));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPaneWidths((prev) => computeResizedPanes(prev, handleIndex, 2));
    } else if (e.key === 'Home' || e.key === '0') {
      e.preventDefault();
      resetPaneWidths();
    }
  };

  const activeRule = useMemo(
    () => rules.find((r) => r.id === selectedRuleId) ?? null,
    [rules, selectedRuleId]
  );

  // Auto-scroll COBOL and Go code panes to keep synchronized highlighted lines visible
  useEffect(() => {
    if (workspaceMode !== 'code') return;
    const targetCobolLine =
      highlightedMismatch?.cobolLine ?? activeRule?.cobolLineRange[0] ?? null;
    const targetGoLine =
      highlightedMismatch?.goLine ?? activeRule?.goLineRange[0] ?? null;

    if (targetCobolLine && !showCopybookSource && cobolScrollRef.current) {
      const top = Math.max(0, (targetCobolLine - 5) * 20);
      cobolScrollRef.current.scrollTo({ top, behavior: 'smooth' });
    }
    if (targetGoLine && generated && goScrollRef.current) {
      const top = Math.max(0, (targetGoLine - 5) * 20);
      goScrollRef.current.scrollTo({ top, behavior: 'smooth' });
    }
  }, [activeRule, highlightedMismatch, workspaceMode, showCopybookSource, generated]);

  const activeHazard = useMemo(
    () => hazards.find((h) => h.id === selectedHazardId) ?? null,
    [hazards, selectedHazardId]
  );

  const cobolLines = useMemo(
    () => (showCopybookSource && copybookFile ? copybookFile.content : cobolFile.content).split(/\r?\n/),
    [cobolFile.content, copybookFile, showCopybookSource]
  );

  const goLines = useMemo(() => goCode.split(/\r?\n/), [goCode]);

  const hazardByLine = useMemo(() => {
    const map = new Map<number, CobolHazard>();
    if (!showCopybookSource) {
      hazards.forEach((h) => map.set(h.line, h));
    }
    return map;
  }, [hazards, showCopybookSource]);

  const findRuleForCobolLine = (lineNum: number): BusinessRule | undefined =>
    rules.find((r) => lineNum >= r.cobolLineRange[0] && lineNum <= r.cobolLineRange[1]);

  const findRuleForGoLine = (lineNum: number): BusinessRule | undefined =>
    rules.find((r) => lineNum >= r.goLineRange[0] && lineNum <= r.goLineRange[1]);

  const effectiveC4Nodes: C4Node[] =
    c4Graph && c4Graph.nodes.length > 0 ? c4Graph.nodes : C4_NODES;
  const effectiveC4Scope =
    c4Graph?.scope ??
    'Static single-program preview extracted from staged COBOL & SYSLIB copybooks';
  const effectiveC4Edges = c4Graph?.edges ?? [];

  const selectedC4Node =
    effectiveC4Nodes.find((n) => n.id === selectedC4NodeId) ?? effectiveC4Nodes[0];

  return (
    <section
      id="region-r3-workspace"
      aria-label="R3 Main Modernization Workspace"
      className="vf-panel overflow-hidden scroll-mt-28"
    >
      {/* Workspace Header Bar */}
      <div className="px-4 sm:px-5 py-3 border-b-2 border-[#111111] bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-sm sm:text-base font-extrabold text-[#111111] tracking-tight">
            R3 · Main Modernization Workspace
          </h2>
          <span className="text-xs font-mono text-slate-600">
            Synchronized traceability: rule_id → cobol_line_range ↔ go_block
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full overflow-x-auto">
          {/* Mode Switch: 3-Pane Code & Rules vs C4 Dependency Graph (In Progress) */}
          <div className="inline-flex border-2 border-[#111111] bg-white p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspaceMode('code')}
              className={`px-3 py-1 font-mono text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                workspaceMode === 'code'
                  ? 'bg-[#FCD307] text-[#111111]'
                  : 'text-slate-600 hover:text-[#111111]'
              }`}
            >
              3-Pane Code &amp; Rules
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('c4')}
              className={`px-3 py-1 font-mono text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                workspaceMode === 'c4'
                  ? 'bg-[#FCD307] text-[#111111]'
                  : 'text-slate-600 hover:text-[#111111]'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>C4 Graph</span>
              <span className="text-[10px] font-semibold text-slate-600">In Progress</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active Mismatch Traceability Banner */}
      {highlightedMismatch && workspaceMode === 'code' && (
        <div className="px-4 sm:px-5 py-2 bg-[#FEF2F2] border-b border-[#DC2626] flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center gap-2 text-[#991B1B]">
            <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Traced mismatch <strong>{highlightedMismatch.vectorId}</strong> →{' '}
              <strong>{highlightedMismatch.ruleId}</strong> →{' '}
              <code>
                {'{'}cobol_line: L{highlightedMismatch.cobolLine}, go_line: L{highlightedMismatch.goLine}
                {'}'}
              </code>
            </span>
          </div>
          <span className="text-[#991B1B] font-semibold">
            Highlighted across Legacy COBOL &amp; Generated Go
          </span>
        </div>
      )}

      {workspaceMode === 'c4' ? (
        /* Future Capability #4: C4 Dependency Graph (In Progress — Static Single-Program Preview) */
        <div className="p-5 sm:p-6 bg-white space-y-5">
          {(analyzing || generating || verifying) && (
            <ShadowSkeleton
              variant={analyzing ? 'rules-list' : generating ? 'code-lines' : 'verification'}
              label={
                analyzing
                  ? 'Analyzing Source...'
                  : generating
                  ? 'Generating Go Target...'
                  : 'Running Verification...'
              }
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="font-mono text-xs text-slate-600">
                Dependency graph · Scope:{' '}
                <strong className="text-[#1D4ED8]">
                  {c4Graph ? 'Live from staged sources' : 'Static fallback'} — {effectiveC4Scope}
                </strong>
              </div>
              <h3 className="text-base font-bold text-[#111111] mt-1">
                C4 Dependency &amp; Modernization Blast-Radius Map
              </h3>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              {(['system', 'container', 'component'] as C4Level[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setC4Level(lvl)}
                  className={`vf-btn text-xs px-3 py-1.5 ${
                    c4Level === lvl ? 'vf-btn-primary' : 'vf-btn-secondary'
                  }`}
                >
                  {lvl.charAt(0).toUpperCase() + lvl.slice(1)} View
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Interactive Architectural Graph Canvas */}
            <div className="lg:col-span-8 p-5 border-2 border-[#111111] vf-blueprint-canvas">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                  {effectiveC4Nodes.map((node) => {
                    const active = selectedC4Node.id === node.id;
                    const emphasized = c4Level === 'component' || node.level === c4Level;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        data-testid={`c4-node-${node.id}`}
                        data-level={node.level}
                        onClick={() => setSelectedC4NodeId(node.id)}
                        className={`vf-card-interactive w-full text-left p-3.5 border-2 cursor-pointer ${
                          active
                            ? 'bg-[#FEF9C3] border-[#111111] shadow-[3px_3px_0px_#111111]'
                            : 'bg-white border-[#111111]'
                        } ${emphasized ? 'opacity-100' : 'opacity-65'}`}
                      >
                        <div className="font-mono text-[11px] text-[#1D4ED8] font-semibold">
                          {node.level.toUpperCase()}
                        </div>
                        <div className="font-mono text-sm font-bold text-[#111111] mt-0.5">
                          {node.title}
                        </div>
                        <div className="text-xs text-slate-700 mt-1">{node.role}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-300 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-700">
                  {effectiveC4Edges.length > 0 ? (
                    <>
                      <span>Edges:</span>
                      {effectiveC4Edges.map((edge) => (
                        <span key={`${edge.from}->${edge.to}`}>
                          {edge.from} → {edge.to}
                        </span>
                      ))}
                    </>
                  ) : (
                    <>
                      <span>Edges:</span>
                      <span>LOANACC.cbl → COPY LOANREC.cpy</span>
                      <span aria-hidden="true">·</span>
                      <span>LOANREC.cpy + cobolrt → loanacc.go</span>
                      <span aria-hidden="true">·</span>
                      <span>Oracle A + loanacc.go → Verification Diamond</span>
                    </>
                  )}
                </div>
              </div>

            {/* Selected Node Inspector */}
            <div className="lg:col-span-4 border-2 border-[#111111] bg-slate-50 p-4 space-y-3">
              <div className="font-mono text-xs font-bold text-slate-500">
                SELECTED NODE DETAILS
              </div>
              <div>
                <div className="font-mono text-base font-extrabold text-[#111111]">
                  {selectedC4Node.title}
                </div>
                <div className="text-xs font-semibold text-[#1D4ED8] mt-0.5">
                  {selectedC4Node.role}
                </div>
              </div>
              <div className="font-mono text-xs text-slate-700 bg-white border border-slate-300 px-2.5 py-1.5">
                {selectedC4Node.artifact}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedC4Node.details}
              </p>
              <div className="pt-2 border-t border-slate-200 font-mono text-xs text-slate-600">
                Downstream dependencies:{' '}
                <strong className="text-[#111111]">
                  {selectedC4Node.edgesTo.length > 0
                    ? selectedC4Node.edgesTo.join(', ')
                    : 'Terminal verification sink'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Core 3-Pane Linked Workspace: A (COBOL) | B (Business Rules) | C (Generated Go) */
        <div
          ref={panesContainerRef}
          style={
            {
              '--pane-a': paneWidths[0].toFixed(4),
              '--pane-b': paneWidths[1].toFixed(4),
              '--pane-c': paneWidths[2].toFixed(4),
            } as CSSProperties
          }
          className="flex flex-col lg:flex-row w-full"
        >
          {/* PANE A · Legacy COBOL Source */}
          <div
            data-testid="r3-pane-a"
            className="w-full lg:w-auto lg:[flex:var(--pane-a)_1_0%] flex flex-col min-w-0 bg-white border-b-2 lg:border-b-0 border-[#111111]"
          >
            <div className="px-4 py-2.5 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Code2 className="w-4 h-4 text-[#111111] shrink-0" aria-hidden="true" />
                <span className="font-mono text-xs font-bold text-[#111111] truncate">
                  A · Legacy Source ({showCopybookSource && copybookFile ? copybookFile.name : cobolFile.name})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {copybookFile && (
                  <button
                    type="button"
                    onClick={() => setShowCopybookSource((v) => !v)}
                    className="vf-btn vf-btn-secondary text-[11px] font-mono px-2 py-0.5"
                  >
                    {showCopybookSource ? `View ${cobolFile.name}` : `View ${copybookFile.name}`}
                  </button>
                )}
              </div>
            </div>

            {/* Hazard Summary Strip once analyzed */}
            {analyzed && !showCopybookSource && (
              <div className="px-3.5 py-2 border-b border-slate-200 bg-[#FFFBEB] flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-[#92400E] inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  Detected Hazards ({hazards.length}):
                </span>
                {hazards.map((hz) => {
                  const isSelected = selectedHazardId === hz.id;
                  return (
                    <button
                      key={hz.id}
                      type="button"
                      onClick={() => onSelectHazard(isSelected ? null : hz.id)}
                      className={`font-mono text-[11px] font-bold px-2 py-0.5 border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#111111] text-[#FCD307] border-[#111111]'
                          : 'bg-white text-[#92400E] border-[#D97706] hover:bg-[#FEF3C7]'
                      }`}
                    >
                      {hz.id} L{hz.line}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Hazard Explanation Callout */}
            {activeHazard && !showCopybookSource && (
              <div
                data-testid="hazard-inspector"
                className="px-4 py-3 border-b-2 border-[#111111] bg-[#FEF9C3] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-[#111111]">
                    {activeHazard.id} · {activeHazard.category} (L{activeHazard.line}–L{activeHazard.endLine})
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectHazard(null)}
                    className="font-mono text-[11px] underline text-[#111111] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-xs text-slate-900 leading-relaxed">
                  {activeHazard.explanation}
                </p>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-slate-700">Related rules:</span>
                  {activeHazard.relatedRuleIds.map((rId) => (
                    <button
                      key={rId}
                      type="button"
                      onClick={() => onSelectRule(rId)}
                      className="font-bold text-[#1D4ED8] underline cursor-pointer"
                    >
                      {rId}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Code Lines */}
            <div
              ref={cobolScrollRef}
              className="overflow-auto max-h-[460px] font-mono text-[12px] leading-[1.65] py-2 bg-white"
            >
              {cobolLines.map((line, idx) => {
                const lineNum = idx + 1;
                const isRuleMatch =
                  !showCopybookSource &&
                  activeRule !== null &&
                  lineNum >= activeRule.cobolLineRange[0] &&
                  lineNum <= activeRule.cobolLineRange[1];
                const isMismatchLine =
                  !showCopybookSource &&
                  highlightedMismatch?.cobolLine === lineNum;
                const lineHazard = analyzed ? hazardByLine.get(lineNum) : undefined;
                const lineRule = analyzed && !showCopybookSource ? findRuleForCobolLine(lineNum) : undefined;

                let rowBg = 'hover:bg-slate-50';
                if (isMismatchLine) {
                  rowBg = 'bg-[#FEE2E2]';
                } else if (isRuleMatch) {
                  rowBg = 'bg-[#FEF9C3]';
                }

                return (
                  <div
                    key={lineNum}
                    onClick={() => {
                      if (lineRule) onSelectRule(lineRule.id);
                    }}
                    className={`flex items-start px-3 ${rowBg} ${
                      lineRule ? 'cursor-pointer' : ''
                    }`}
                  >
                    <span className="w-8 shrink-0 select-none text-right pr-3 text-slate-400 text-[11px]">
                      {lineNum}
                    </span>
                    <pre className="flex-1 whitespace-pre overflow-x-visible text-[#111111]">
                      {formatCobolLine(line)}
                    </pre>
                    {lineHazard && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectHazard(lineHazard.id);
                        }}
                        className="ml-2 shrink-0 font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#FEF3C7] border border-[#D97706] text-[#92400E] hover:bg-[#FDE68A] cursor-pointer"
                        title={lineHazard.title}
                      >
                        {lineHazard.id}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-auto px-4 py-2 border-t border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 flex items-center justify-between">
              <span>Immutable Oracle Source · {cobolFile.shortSha}</span>
              <span>{cobolLines.length} lines</span>
            </div>
          </div>

          {/* Resizable Divider: Pane A <-> Pane B */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Legacy Source and Business Rules panels"
            aria-valuemin={MIN_PANE_PCT}
            aria-valuemax={100 - MIN_PANE_PCT * 2}
            aria-valuenow={Math.round(paneWidths[0])}
            tabIndex={0}
            data-testid="resize-handle-0"
            title="Drag to resize panels (double-click to reset)"
            onPointerDown={(e) => startResize(0, e)}
            onDoubleClick={resetPaneWidths}
            onKeyDown={(e) => handleResizeKeyDown(0, e)}
            className={`hidden lg:flex shrink-0 w-2.5 cursor-col-resize select-none items-center justify-center group border-x border-[#111111] transition-colors focus:outline-none focus-visible:bg-[#FEF9C3] ${
              activeHandle === 0 ? 'bg-[#FEF9C3]' : 'bg-slate-100 hover:bg-[#FEF9C3]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-1 h-10 rounded-full transition-colors ${
                activeHandle === 0
                  ? 'bg-[#111111]'
                  : 'bg-slate-400 group-hover:bg-[#111111]'
              }`}
            />
          </div>

          {/* PANE B · Extracted Business Rules */}
          <div
            data-testid="r3-pane-b"
            className="w-full lg:w-auto lg:[flex:var(--pane-b)_1_0%] flex flex-col min-w-0 bg-[#F8FAFC] border-b-2 lg:border-b-0 border-[#111111]"
          >
            <div className="px-4 py-2.5 border-b border-slate-300 bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                <span className="font-mono text-xs font-bold text-[#111111]">
                  B · Business Rules {analyzed ? `(${rules.length})` : ''}
                </span>
              </div>
            </div>

            {analyzing ? (
              <div className="p-4 flex-1 space-y-4">
                <ShadowSkeleton
                  variant="rules-list"
                  label="Analyzing COBOL source & extracting business rules..."
                />
                {!analyzed && (
                  <button
                    type="button"
                    disabled
                    aria-busy="true"
                    className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Analyzing Source...</span>
                  </button>
                )}
              </div>
            ) : !analyzed ? (
              <div className="p-5 flex-1 flex flex-col items-start justify-center gap-3">
                <div className="font-mono text-xs font-bold text-slate-700">
                  Stage 03 Analysis Required
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Run source analysis on <code className="font-mono font-semibold">{cobolFile.name}</code> and{' '}
                  <code className="font-mono font-semibold">{copybookFile?.name ?? 'SYSLIB'}</code> to extract source-grounded business rules and semantic hazards before generating Go.
                </p>
                <button
                  type="button"
                  onClick={onRunAnalysis}
                  disabled={generating || verifying}
                  className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Run Source Analysis</span>
                </button>
              </div>
            ) : (
              <div className="overflow-y-auto max-h-[504px] divide-y divide-slate-200">
                {rules.map((rule) => {
                  const isSelected = selectedRuleId === rule.id;
                  const isFailed = verification?.failedRuleIds.includes(rule.id) ?? false;
                  const isPassed = verification !== null && !isFailed;

                  return (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => onSelectRule(rule.id)}
                      data-testid={`rule-card-${rule.id}`}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#FEF9C3]'
                          : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#1D4ED8]">
                          {rule.id}
                        </span>
                        <span className="font-mono text-[11px] font-bold">
                          {isFailed ? (
                            <span className="text-[#DC2626] inline-flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                              MISMATCH
                            </span>
                          ) : isPassed ? (
                            <span className="text-[#15803D] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              MATCHED
                            </span>
                          ) : (
                            <span className="text-slate-500">EXTRACTED</span>
                          )}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-[#111111] mt-1">
                        {rule.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {rule.plainLanguage}
                      </p>

                      <div className="mt-2 font-mono text-[11px] text-slate-700 bg-slate-100 px-2 py-1 border border-slate-200 overflow-x-auto">
                        {rule.formula}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-slate-600">
                        <span>
                          COBOL L{rule.cobolLineRange[0]}–L{rule.cobolLineRange[1]}
                        </span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {generated
                            ? `Go L${rule.goLineRange[0]}–L${rule.goLineRange[1]}`
                            : 'Go pending'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Resizable Divider: Pane B <-> Pane C */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Business Rules and Generated Go panels"
            aria-valuemin={MIN_PANE_PCT}
            aria-valuemax={100 - MIN_PANE_PCT * 2}
            aria-valuenow={Math.round(paneWidths[1])}
            tabIndex={0}
            data-testid="resize-handle-1"
            title="Drag to resize panels (double-click to reset)"
            onPointerDown={(e) => startResize(1, e)}
            onDoubleClick={resetPaneWidths}
            onKeyDown={(e) => handleResizeKeyDown(1, e)}
            className={`hidden lg:flex shrink-0 w-2.5 cursor-col-resize select-none items-center justify-center group border-x border-[#111111] transition-colors focus:outline-none focus-visible:bg-[#FEF9C3] ${
              activeHandle === 1 ? 'bg-[#FEF9C3]' : 'bg-slate-100 hover:bg-[#FEF9C3]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-1 h-10 rounded-full transition-colors ${
                activeHandle === 1
                  ? 'bg-[#111111]'
                  : 'bg-slate-400 group-hover:bg-[#111111]'
              }`}
            />
          </div>

          {/* PANE C · Generated Go Code */}
          <div
            data-testid="r3-pane-c"
            className="w-full lg:w-auto lg:[flex:var(--pane-c)_1_0%] flex flex-col min-w-0 bg-white"
          >
            <div className="px-4 py-2.5 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Cpu className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span className="font-mono text-xs font-bold text-[#111111] truncate">
                  C · Generated Go (loanacc.go)
                </span>
              </div>
              {generated && (
                <span className="font-mono text-[11px] font-bold text-slate-700">
                  {goRevision} · {goShortSha}
                </span>
              )}
            </div>

            {generating ? (
              <div className="p-4 flex-1 space-y-4">
                <ShadowSkeleton
                  variant="code-lines"
                  label="Generating traceable Go target..."
                />
                {!generated && (
                  <button
                    type="button"
                    disabled
                    aria-busy="true"
                    className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2"
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Generating Go Target...</span>
                  </button>
                )}
              </div>
            ) : !generated ? (
              <div className="p-5 flex-1 flex flex-col items-start justify-center gap-3">
                <div className="font-mono text-xs font-bold text-slate-700">
                  Stage 04 Go Generation
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {analyzed
                    ? 'Source semantics and 5 business rules are ready. Generate the traceable Go implementation using coldboot/cobolrt.'
                    : 'Complete Stage 03 Source Analysis first to unlock deterministic rule-grounded Go generation.'}
                </p>
                <button
                  type="button"
                  onClick={onRunGenerate}
                  disabled={!analyzed || analyzing || verifying}
                  className="vf-btn vf-btn-primary text-xs font-mono px-4 py-2"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Generate Go Target</span>
                </button>
              </div>
            ) : (
              <>
                <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-600">
                  <span>Runtime: coldboot/cobolrt (prepared slice)</span>
                  {(!verification || verifying) && (
                    <button
                      type="button"
                      onClick={onRunVerification}
                      disabled={verifying}
                      aria-busy={verifying ? 'true' : undefined}
                      className="vf-btn vf-btn-primary text-[11px] font-mono px-2.5 py-1"
                    >
                      {verifying ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="w-3 h-3" aria-hidden="true" />
                      )}
                      <span>{verifying ? 'Running Verification...' : 'Run Verification'}</span>
                    </button>
                  )}
                </div>

                <div
                  ref={goScrollRef}
                  className="overflow-auto max-h-[460px] font-mono text-[12px] leading-[1.65] py-2 bg-white"
                >
                  {goLines.map((line, idx) => {
                    const lineNum = idx + 1;
                    const isRuleMatch =
                      activeRule !== null &&
                      lineNum >= activeRule.goLineRange[0] &&
                      lineNum <= activeRule.goLineRange[1];
                    const isMismatchLine = highlightedMismatch?.goLine === lineNum;
                    const lineRule = findRuleForGoLine(lineNum);

                    let rowBg = 'hover:bg-slate-50';
                    if (isMismatchLine) {
                      rowBg = 'bg-[#FEE2E2]';
                    } else if (isRuleMatch) {
                      rowBg = 'bg-[#FEF9C3]';
                    }

                    return (
                      <div
                        key={lineNum}
                        onClick={() => {
                          if (lineRule) onSelectRule(lineRule.id);
                        }}
                        className={`flex items-start px-3 ${rowBg} ${
                          lineRule ? 'cursor-pointer' : ''
                        }`}
                      >
                        <span className="w-8 shrink-0 select-none text-right pr-3 text-slate-400 text-[11px]">
                          {lineNum}
                        </span>
                        <pre className="flex-1 whitespace-pre overflow-x-visible text-[#111111]">
                          {formatGoLine(line)}
                        </pre>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-auto px-4 py-2 border-t border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 flex items-center justify-between">
                  <span>
                    Active link: {activeRule ? activeRule.id : 'Click any block or rule'}
                  </span>
                  <span>{goLines.length} lines</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
