import { Loader2 } from 'lucide-react';

export type ShadowSkeletonVariant =
  | 'gate'
  | 'staged-list'
  | 'build-check'
  | 'rules-list'
  | 'code-lines'
  | 'verification'
  | 'smt'
  | 'repair'
  | 'receipt'
  | 'mcp-trace'
  | 'workspace';

export interface ShadowSkeletonProps {
  variant: ShadowSkeletonVariant;
  label?: string;
  rows?: number;
  className?: string;
  testId?: string;
}

const DEFAULT_LABELS: Record<ShadowSkeletonVariant, string> = {
  gate: 'Loading build gate session...',
  'staged-list': 'Staging source and copybook files...',
  'build-check': 'Running cobc -E build-parity check...',
  'rules-list': 'Analyzing COBOL source & extracting business rules...',
  'code-lines': 'Generating traceable Go target...',
  verification: 'Running Dual Verification across 30 vectors...',
  smt: 'Running Z3 SMT formal equivalence check...',
  repair: 'Applying bounded repair patch...',
  receipt: 'Processing Ed25519 receipt signature...',
  'mcp-trace': 'Executing sandboxed MCP tool...',
  workspace: 'Initializing verification workspace...',
};

const DEFAULT_ROWS: Record<ShadowSkeletonVariant, number> = {
  gate: 3,
  'staged-list': 3,
  'build-check': 3,
  'rules-list': 4,
  'code-lines': 6,
  verification: 5,
  smt: 4,
  repair: 4,
  receipt: 3,
  'mcp-trace': 3,
  workspace: 4,
};

function renderBars(variant: ShadowSkeletonVariant, rowCount: number) {
  switch (variant) {
    case 'staged-list':
      return (
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-3 border border-[#111111]/15 bg-[#F8FAFC] px-3 py-2"
            >
              <div className="flex items-center gap-2 flex-1">
                <div className="vf-skeleton-bar h-3.5 w-28" />
                <div className="vf-skeleton-bar h-3.5 w-14" />
              </div>
              <div className="vf-skeleton-bar h-3.5 w-24" />
            </div>
          ))}
        </div>
      );

    case 'build-check':
      return (
        <div className="space-y-2.5" aria-hidden="true">
          <div className="flex items-center justify-between gap-3">
            <div className="vf-skeleton-bar h-4 w-48" />
            <div className="vf-skeleton-bar h-4 w-28" />
          </div>
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div
              key={idx}
              className="vf-skeleton-bar h-3"
              style={{ width: `${92 - idx * 12}%` }}
            />
          ))}
        </div>
      );

    case 'rules-list':
      return (
        <div className="space-y-2.5" aria-hidden="true">
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div
              key={idx}
              className="border border-[#111111]/15 bg-[#F8FAFC] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="vf-skeleton-bar h-3.5 w-20" />
                <div className="vf-skeleton-bar h-3.5 w-32" />
              </div>
              <div className="vf-skeleton-bar h-3 w-11/12" />
              <div className="vf-skeleton-bar h-3 w-3/4" />
            </div>
          ))}
        </div>
      );

    case 'code-lines':
      return (
        <div
          className="border border-[#111111]/15 bg-[#F8FAFC] p-3 space-y-2 font-mono"
          aria-hidden="true"
        >
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="vf-skeleton-bar h-3 w-7 shrink-0" />
              <div
                className="vf-skeleton-bar h-3"
                style={{ width: `${78 - ((idx * 13) % 38)}%` }}
              />
            </div>
          ))}
        </div>
      );

    case 'verification':
      return (
        <div className="space-y-3" aria-hidden="true">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="vf-skeleton-bar h-12" />
            <div className="vf-skeleton-bar h-12" />
            <div className="vf-skeleton-bar h-12" />
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 18 }).map((_, idx) => (
              <div key={idx} className="vf-skeleton-bar h-7" />
            ))}
          </div>
          {Array.from({ length: Math.max(1, rowCount - 3) }).map((_, idx) => (
            <div key={idx} className="vf-skeleton-bar h-3 w-5/6" />
          ))}
        </div>
      );

    case 'smt':
      return (
        <div className="space-y-2.5" aria-hidden="true">
          <div className="flex items-center justify-between gap-2">
            <div className="vf-skeleton-bar h-4 w-44" />
            <div className="vf-skeleton-bar h-4 w-24" />
          </div>
          <div className="border border-[#111111]/15 bg-[#F8FAFC] p-3 space-y-2">
            {Array.from({ length: rowCount }).map((_, idx) => (
              <div
                key={idx}
                className="vf-skeleton-bar h-3"
                style={{ width: `${88 - idx * 9}%` }}
              />
            ))}
          </div>
        </div>
      );

    case 'repair':
      return (
        <div className="space-y-2" aria-hidden="true">
          <div className="vf-skeleton-bar h-4 w-56" />
          <div className="border border-[#111111]/15 bg-[#F8FAFC] p-3 space-y-1.5">
            {Array.from({ length: rowCount }).map((_, idx) => (
              <div
                key={idx}
                className="vf-skeleton-bar h-3"
                style={{ width: `${90 - ((idx * 11) % 30)}%` }}
              />
            ))}
          </div>
        </div>
      );

    case 'receipt':
      return (
        <div className="space-y-2" aria-hidden="true">
          <div className="flex items-center justify-between gap-3">
            <div className="vf-skeleton-bar h-4 w-40" />
            <div className="vf-skeleton-bar h-4 w-24" />
          </div>
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div key={idx} className="vf-skeleton-bar h-3 w-full" />
          ))}
        </div>
      );

    case 'mcp-trace':
      return (
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div
              key={idx}
              className="border border-[#111111]/15 bg-[#F8FAFC] p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="vf-skeleton-bar h-3 w-36" />
                <div className="vf-skeleton-bar h-3 w-16" />
              </div>
              <div className="vf-skeleton-bar h-3 w-4/5" />
            </div>
          ))}
        </div>
      );

    case 'gate':
      return (
        <div className="space-y-3" aria-hidden="true">
          <div className="vf-skeleton-bar h-6 w-3/4" />
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="vf-skeleton-bar h-24" />
            <div className="vf-skeleton-bar h-24" />
          </div>
          {Array.from({ length: rowCount }).map((_, idx) => (
            <div key={idx} className="vf-skeleton-bar h-3.5 w-full" />
          ))}
        </div>
      );

    case 'workspace':
    default:
      return (
        <div className="space-y-3" aria-hidden="true">
          <div className="vf-skeleton-bar h-14 w-full" />
          <div className="grid md:grid-cols-3 gap-3">
            <div className="vf-skeleton-bar h-44" />
            <div className="vf-skeleton-bar h-44" />
            <div className="vf-skeleton-bar h-44" />
          </div>
          {Array.from({ length: Math.max(1, rowCount - 2) }).map((_, idx) => (
            <div key={idx} className="vf-skeleton-bar h-8 w-full" />
          ))}
        </div>
      );
  }
}

export function ShadowSkeleton({
  variant,
  label,
  rows,
  className,
  testId,
}: ShadowSkeletonProps) {
  const resolvedLabel = label ?? DEFAULT_LABELS[variant];
  const rowCount = Math.max(1, rows ?? DEFAULT_ROWS[variant]);

  return (
    <div
      data-testid={testId ?? 'shadow-skeleton'}
      data-skeleton-variant={variant}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={resolvedLabel}
      className={`vf-shadow-skeleton border-2 border-[#111111]/25 bg-white/95 shadow-[3px_3px_0px_rgba(17,17,17,0.18)] p-4 space-y-3 ${className ?? ''}`.trim()}
    >
      <div className="flex items-center gap-2 font-mono text-xs font-bold text-[#111111]">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] shrink-0" aria-hidden="true" />
        <span>{resolvedLabel}</span>
      </div>
      {renderBars(variant, rowCount)}
    </div>
  );
}
