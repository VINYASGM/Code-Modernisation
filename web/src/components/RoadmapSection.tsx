import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock, Compass, X } from 'lucide-react';
import {
  FUTURE_CAPABILITIES,
  PROJECT_EVOLUTION_STAGES,
} from '../engine/sampleSlice';
import type { CapabilityStatus, FutureCapabilitySpec } from '../engine/types';

interface RoadmapSectionProps {
  onJumpToCapability: (cap: FutureCapabilitySpec) => void;
}

function statusStyle(status: CapabilityStatus): string {
  if (status === 'Implemented') {
    return 'text-[#15803D] font-bold';
  }
  if (status === 'In Progress') {
    return 'text-[#1D4ED8] font-bold';
  }
  return 'text-slate-600 font-semibold';
}

export function RoadmapSection({ onJumpToCapability }: RoadmapSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedCapId, setSelectedCapId] = useState<FutureCapabilitySpec['id'] | null>(null);

  const selectedCap =
    FUTURE_CAPABILITIES.find((c) => c.id === selectedCapId) ?? null;

  if (!isOpen) {
    return (
      <section
        id="region-r7-roadmap"
        aria-label="R7 Project Progress and 25-Day Future Capabilities"
        className="scroll-mt-28 flex items-center"
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={false}
          className="vf-btn vf-btn-secondary text-xs font-mono px-3.5 py-2"
        >
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Future Plan</span>
        </button>
      </section>
    );
  }

  return (
    <section
      id="region-r7-roadmap"
      aria-label="R7 Project Progress and 25-Day Future Capabilities"
      className="vf-panel-subtle bg-white p-5 sm:p-6 space-y-6 scroll-mt-28"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-[#111111]">
        <div>
          <h2 className="text-base font-extrabold text-[#111111] tracking-tight">
            R7 · Project Progress &amp; 25-Day Future Capabilities
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Honest milestone tracking and architectural roadmap extensions. Planned capabilities are integrated at their target locations without fabricating live outputs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-mono text-xs text-slate-600">
            Status vocabulary: Planned · In Progress · Implemented
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close Future Plan section"
            aria-expanded={true}
            className="vf-btn vf-btn-secondary text-xs font-mono px-3 py-1.5"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Part A: Project Evolution */}
      <div className="space-y-2.5">
        <div className="font-mono text-xs font-bold text-[#111111]">
          A · PROJECT EVOLUTION
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PROJECT_EVOLUTION_STAGES.map((stage, idx) => {
            const isCurrent = stage.status === 'Current Milestone';
            const isDone = stage.status === 'Completed';
            return (
              <div
                key={stage.id}
                className={`p-3.5 border-2 space-y-1.5 ${
                  isCurrent
                    ? 'bg-[#FEF9C3] border-[#111111] shadow-[3px_3px_0px_#111111]'
                    : 'bg-slate-50 border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="font-bold text-slate-500">0{idx + 1}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold ${
                      isCurrent
                        ? 'text-[#111111]'
                        : isDone
                        ? 'text-[#15803D]'
                        : 'text-[#1D4ED8]'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : isCurrent ? (
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {stage.status}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-[#111111]">
                  {stage.label}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {stage.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Part B: Five Future Capability Cards */}
      <div className="space-y-3">
        <div className="font-mono text-xs font-bold text-[#111111]">
          B · FIVE 25-DAY FUTURE CAPABILITIES (CLICK ANY CARD FOR REQUIREMENTS)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {FUTURE_CAPABILITIES.map((cap) => {
            const isSelected = selectedCapId === cap.id;
            return (
              <div
                key={cap.id}
                className={`vf-card-interactive border-2 p-3.5 flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-[#FEF9C3] border-[#111111] shadow-[3px_3px_0px_#111111]'
                    : 'bg-white border-[#111111]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCapId(isSelected ? null : cap.id)}
                  className="text-left space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[11px]">
                    <span className={statusStyle(cap.status)}>{cap.status}</span>
                  </div>
                  <div className="text-sm font-extrabold text-[#111111]">
                    {cap.name}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {cap.oneLinePurpose}
                  </p>
                </button>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-1 font-mono text-[11px]">
                  <span className="text-slate-600 truncate" title={cap.locationLabel}>
                    {cap.locationLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToCapability(cap)}
                    aria-label={`Jump to ${cap.name} location`}
                    className="inline-flex items-center gap-0.5 font-bold text-[#1D4ED8] hover:underline shrink-0 cursor-pointer"
                  >
                    <span>Locate</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Expanded Capability Detail Drawer */}
        {selectedCap && (
          <div className="p-4 border-2 border-[#111111] bg-slate-50 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="font-mono text-slate-500">Capability &amp; Placement</div>
              <div className="font-bold text-[#111111] mt-1">
                {selectedCap.name} → {selectedCap.locationLabel}
              </div>
            </div>
            <div>
              <div className="font-mono text-slate-500">Technical Dependency</div>
              <div className="text-slate-800 mt-1">{selectedCap.dependency}</div>
            </div>
            <div>
              <div className="font-mono text-slate-500">Truthful Prototype Status ({selectedCap.status})</div>
              <div className="text-slate-800 mt-1">{selectedCap.honestScope}</div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
