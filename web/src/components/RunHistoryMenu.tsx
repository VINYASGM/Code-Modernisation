import { useState } from 'react';
import { ChevronDown, History, Play, Trash2 } from 'lucide-react';
import type { ApiRunSession } from '../engine/types';

interface RunHistoryMenuProps {
  runs: ApiRunSession[];
  activeRunId?: string | null;
  busy?: boolean;
  defaultOpen?: boolean;
  onResumeRun: (runId: string) => void;
  onDeleteRun: (runId: string) => void;
}

function formatUpdatedAt(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function runDetail(run: ApiRunSession): string {
  const files = run.stagedFiles?.length ?? 0;
  const verification = run.verification;
  const verified = verification
    ? `${verification.passed}/${verification.total} vectors`
    : 'not verified';
  return `${files} file(s) · ${verified}`;
}

export function RunHistoryMenu({
  runs,
  activeRunId = null,
  busy = false,
  defaultOpen = false,
  onResumeRun,
  onDeleteRun,
}: RunHistoryMenuProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="relative" data-testid="run-history-menu">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Run history"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs font-bold border-2 border-[#111111] bg-white text-[#111111] hover:bg-[#FEF9C3] cursor-pointer"
      >
        <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Runs ({runs.length})</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 z-30 mt-1 w-[22rem] max-w-[90vw] border-2 border-[#111111] bg-white shadow-[4px_4px_0px_#111111]"
        >
          {runs.length === 0 ? (
            <div
              data-testid="run-history-empty"
              className="px-3 py-4 font-mono text-xs text-slate-600"
            >
              No saved runs yet. Loading the demo or staging a file creates one.
            </div>
          ) : (
            <ul className="max-h-80 overflow-y-auto divide-y divide-slate-200">
              {runs.map((run) => {
                const isActive = run.runId === activeRunId;
                return (
                  <li
                    key={run.runId}
                    role="menuitem"
                    data-testid={`run-history-item-${run.runId}`}
                    data-active={isActive ? 'true' : 'false'}
                    className={`px-3 py-2.5 ${isActive ? 'bg-[#FEF9C3]' : 'bg-white'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#111111]">
                        {run.runId}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-600">
                        {isActive ? 'ACTIVE' : formatUpdatedAt(run.updatedAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-700 truncate">
                      {run.projectName}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                      {runDetail(run)}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`run-resume-${run.runId}`}
                        onClick={() => onResumeRun(run.runId)}
                        disabled={busy || isActive}
                        className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-bold border-2 border-[#111111] bg-white hover:bg-[#FEF9C3] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                        <span>{isActive ? 'Current' : 'Resume'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`run-delete-${run.runId}`}
                        onClick={() => onDeleteRun(run.runId)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-bold border-2 border-[#DC2626] text-[#991B1B] bg-white hover:bg-[#FEE2E2] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
