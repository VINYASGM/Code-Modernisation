import { useState } from 'react';
import { Loader2, Lock, Play, Shield, Terminal, X } from 'lucide-react';
import type { McpInvocationRecord, McpToolDefinition } from '../engine/types';
import { ShadowSkeleton } from './ShadowSkeleton';

interface McpDrawerProps {
  open: boolean;
  onClose: () => void;
  backendConnected?: boolean;
  runId?: string | null;
  tools?: McpToolDefinition[];
  invocations?: McpInvocationRecord[];
  invokingToolName?: string | null;
  onInvokeTool?: (toolName: string, humanApproved: boolean) => Promise<void> | void;
}

const DEFAULT_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'cobc_preprocess_gate',
    description: 'Validates staged COBOL source and SYSLIB copybook resolution via cobc -E parity gate.',
    scope: 'Read-only SYSLIB resolution & syntax check',
    approvalPolicy: 'Deterministic · Auto-allowed in sandbox',
    requiresHumanApproval: false,
    inputSchema: {},
  },
  {
    name: 'oracle_run_cobol_vectors',
    description: 'Executes immutable COBOL reference semantics over boundary test vectors.',
    scope: 'Isolated GnuCOBOL / reference execution against immutable source',
    approvalPolicy: 'Deterministic · No network / read-only FS',
    requiresHumanApproval: false,
    inputSchema: {},
  },
  {
    name: 'oracle_run_go_vectors',
    description: 'Executes generated Go target against identical boundary vectors and compares against COBOL Lane A.',
    scope: 'Compile & execute generated Go target against identical vectors',
    approvalPolicy: 'Deterministic · Resource-capped container',
    requiresHumanApproval: false,
    inputSchema: {},
  },
  {
    name: 'apply_bounded_go_patch',
    description: 'Applies a focused Go-side repair proposal (max 3 attempts); COBOL oracle remains immutable.',
    scope: 'Write focused diff to generated Go target (max 3 attempts)',
    approvalPolicy: 'Human-approval required · COBOL oracle immutable',
    requiresHumanApproval: true,
    inputSchema: {},
  },
];

export function McpDrawer({
  open,
  onClose,
  backendConnected = false,
  runId = null,
  tools,
  invocations = [],
  invokingToolName,
  onInvokeTool,
}: McpDrawerProps) {
  const [humanApproved, setHumanApproved] = useState(false);
  const [invokingTool, setInvokingTool] = useState<string | null>(null);

  if (!open) return null;

  const toolList = tools && tools.length > 0 ? tools : DEFAULT_MCP_TOOLS;
  const activeInvokingTool =
    invokingToolName !== undefined ? invokingToolName : invokingTool;

  const handleInvoke = async (tool: McpToolDefinition) => {
    if (!onInvokeTool) return;
    setInvokingTool(tool.name);
    try {
      await onInvokeTool(tool.name, tool.requiresHumanApproval ? humanApproved : false);
    } finally {
      setInvokingTool(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-drawer-title"
    >
      <div className="w-full max-w-lg bg-white border-l-2 border-[#111111] h-full overflow-y-auto p-6 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[#111111]">
            <div>
              <div className="flex items-center gap-2 font-mono text-xs text-slate-600">
                <Terminal className="w-4 h-4 text-[#111111]" aria-hidden="true" />
                <span>Execution Plane · MCP Control Surface</span>
                <span aria-hidden="true">·</span>
                <strong className={backendConnected ? 'text-[#15803D]' : 'text-slate-800'}>
                  {backendConnected ? 'Connected (/api/mcp)' : 'Offline Preview'}
                </strong>
              </div>
              <h2
                id="mcp-drawer-title"
                className="text-xl font-extrabold text-[#111111] mt-1"
              >
                MCP Server — Controlled Tool Surface
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close MCP Server panel"
              className="vf-btn vf-btn-secondary p-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-300 text-xs text-slate-700 space-y-1.5">
            <div className="font-mono font-bold text-[#111111] flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
              <span>Architecture Constraint: No Unrestricted Computer Control</span>
            </div>
            <p className="leading-relaxed">
              AI assists analysis, generation, and bounded repair, but never receives unrestricted shell access or authority to certify its own output. All compiler and oracle executions run through deterministic, permission-scoped MCP tools.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-3 border border-slate-300 bg-white">
              <div className="text-slate-500">Server Connection</div>
              <div className={`font-bold mt-1 ${backendConnected ? 'text-[#15803D]' : 'text-slate-800'}`}>
                {backendConnected ? `Connected (${runId ?? 'No active run'})` : 'Disconnected (Offline)'}
              </div>
            </div>
            <div className="p-3 border border-slate-300 bg-white">
              <div className="text-slate-500">Approval Policy</div>
              <label className="mt-1 flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={humanApproved}
                  onChange={(e) => setHumanApproved(e.target.checked)}
                  className="accent-[#111111]"
                />
                <span>Approve write patches</span>
              </label>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-xs font-bold text-[#111111] mb-2">
              CONTROLLED TOOL REGISTRY
            </h3>
            <div className="border-2 border-[#111111] divide-y divide-slate-200">
              {toolList.map((tool) => (
                <div key={tool.name} className="p-3 bg-white space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs font-bold text-[#1D4ED8]">
                      {tool.name}
                    </code>
                    {backendConnected && onInvokeTool && runId ? (
                      <button
                        type="button"
                        onClick={() => handleInvoke(tool)}
                        disabled={activeInvokingTool !== null}
                        aria-busy={activeInvokingTool === tool.name ? 'true' : undefined}
                        className="vf-btn vf-btn-secondary font-mono text-[11px] px-2.5 py-1"
                      >
                        {activeInvokingTool === tool.name ? (
                          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{activeInvokingTool === tool.name ? 'Running...' : 'Invoke'}</span>
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        {backendConnected ? 'Create run first' : 'Offline'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">{tool.scope}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Policy: {tool.approvalPolicy}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-slate-300 bg-slate-50 p-3.5 space-y-2">
            <div className="font-mono text-xs font-bold text-slate-800">
              Tool Invocation Trace ({invocations.length})
            </div>
            {activeInvokingTool && (
              <div
                data-testid="mcp-running-indicator"
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="space-y-2"
              >
                <ShadowSkeleton
                  variant="mcp-trace"
                  label={`Running MCP tool ${activeInvokingTool}...`}
                  rows={2}
                />
              </div>
            )}
            {invocations.length === 0 && !activeInvokingTool ? (
              <p className="text-xs text-slate-600">
                No MCP tool invocations recorded for this run yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {invocations.map((inv) => (
                  <div key={inv.id} className="p-2 bg-white border border-slate-200 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#111111]">{inv.toolName}</span>
                      <span
                        className={`font-bold uppercase ${
                          inv.status === 'success'
                            ? 'text-[#15803D]'
                            : inv.status === 'blocked'
                            ? 'text-[#B45309]'
                            : 'text-[#DC2626]'
                        }`}
                      >
                        {inv.status} ({inv.durationMs}ms)
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{inv.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="vf-btn vf-btn-secondary text-xs font-mono px-4 py-2"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
