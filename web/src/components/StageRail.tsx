import { AlertTriangle, Check, Circle, Loader2, Lock } from 'lucide-react';
import type { PipelineStageId, StageStatus } from '../engine/types';

export interface StageDescriptor {
  id: PipelineStageId;
  number: string;
  label: string;
  status: StageStatus;
  detail: string;
  clickable: boolean;
}

interface StageRailProps {
  stages: StageDescriptor[];
  activeStage: PipelineStageId;
  runningStageId?: PipelineStageId | null;
  onSelectStage: (stage: PipelineStageId) => void;
}

export function StageRail({
  stages,
  activeStage,
  runningStageId = null,
  onSelectStage,
}: StageRailProps) {
  return (
    <nav
      id="region-r2-stage-rail"
      aria-label="Modernization pipeline stages"
      className="bg-white border-b-2 border-[#111111]"
    >
      <div className="max-w-[1520px] mx-auto px-4 sm:px-6 py-2.5 overflow-x-auto">
        <ol className="flex items-center gap-2 min-w-max">
          {stages.map((stage) => {
            const isSelected = activeStage === stage.id;
            const isActive = stage.status === 'active' || isSelected;
            const isCompleted = stage.status === 'completed';
            const isBlocked = stage.status === 'blocked' || stage.status === 'failed';
            const isRunningStage = runningStageId === stage.id;

            let classes =
              'bg-white text-slate-600 border border-slate-300 hover:border-[#111111] hover:text-[#111111]';

            if (isBlocked) {
              classes =
                'bg-[#FEE2E2] text-[#991B1B] border-2 border-[#DC2626] shadow-[2px_2px_0px_#DC2626]';
            } else if (isSelected && stage.status !== 'pending') {
              classes =
                'bg-[#FCD307] text-[#111111] border-2 border-[#111111] shadow-[2px_2px_0px_#111111]';
            } else if (isActive && stage.status === 'active') {
              classes =
                'bg-[#FCD307] text-[#111111] border-2 border-[#111111] shadow-[2px_2px_0px_#111111]';
            } else if (isCompleted) {
              classes =
                'bg-[#F0FDF4] text-[#14532D] border-2 border-[#15803D] hover:bg-[#DCFCE7]';
            }

            return (
              <li key={stage.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectStage(stage.id)}
                  disabled={!stage.clickable}
                  title={stage.detail}
                  aria-current={isSelected ? 'step' : undefined}
                  aria-busy={isRunningStage ? 'true' : undefined}
                  className={`vf-rail-btn inline-flex items-center gap-2 px-3 py-1.5 font-mono text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none ${classes}`}
                >
                  <span className="opacity-75">{stage.number}</span>
                  <span>{stage.label}</span>
                  <span aria-hidden="true" className="inline-flex items-center">
                    {isRunningStage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        {isCompleted && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        {isBlocked && <AlertTriangle className="w-3.5 h-3.5" />}
                        {!isCompleted && !isBlocked && stage.status === 'active' && (
                          <Circle className="w-2.5 h-2.5 fill-[#111111] text-[#111111]" />
                        )}
                        {!isCompleted && !isBlocked && stage.status === 'pending' && !stage.clickable && (
                          <Lock className="w-3 h-3 opacity-60" />
                        )}
                        {!isCompleted && !isBlocked && stage.status === 'pending' && stage.clickable && (
                          <Circle className="w-2.5 h-2.5 opacity-45" />
                        )}
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
