import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  analyzeRunApi,
  applyRepairApi,
  approveRunApi,
  checkHealth,
  createRun,
  generateGoApi,
  getC4GraphApi,
  listMcpToolsApi,
  removeStagedFile,
  stageFiles,
  verifyReceiptApi,
  verifyRunApi,
} from './engine/apiClient';
import { MIN_RUN_INDICATOR_MS } from './engine/runTiming';
import { useRunController } from './engine/useRunController';
import {
  executeAnalyzeAction,
  executeBuildCheckAction,
  executeDeleteRunAction,
  executeGenerateAction,
  executeListRunsAction,
  executeMcpToolAction,
  executeResumeRunAction,
  executeSignReceiptAction,
  executeSmtCheckAction,
  executeVerifyAction,
} from './engine/workspaceActions';
import {
  BOUNDARY_TEST_VECTORS,
  BUSINESS_RULES,
  COBOL_HAZARDS,
  DEFAULT_COMPILER_FLAGS,
  GENERATED_GO_REVISIONS,
  REPAIR_PROPOSALS,
  SAMPLE_COBOL_FILENAME,
  SAMPLE_COBOL_SOURCE,
  SAMPLE_COPYBOOK_FILENAME,
  SAMPLE_COPYBOOK_SOURCE,
} from './engine/sampleSlice';
import type {
  ApiRunSession,
  BuildCheckResult,
  BusinessRule,
  C4Graph,
  CobolHazard,
  FutureCapabilitySpec,
  GoRevision,
  McpInvocationRecord,
  McpToolDefinition,
  PipelineStageId,
  RepairAttemptRecord,
  RepairProposal,
  RunStatus,
  SignedVerificationReceipt,
  SmtCheckResult,
  StagedFile,
  TestVectorSpec,
  VectorVerificationResult,
  VerificationReceiptData,
  VerificationSummary,
} from './engine/types';
import {
  buildVerificationReceipt,
  computeSha256Hex,
  createStagedFile,
  executeVerificationDiamond,
  runBuildParityCheck,
} from './engine/verification';
import { HeaderBar } from './components/HeaderBar';
import { CustomVectorsEditor } from './components/CustomVectorsEditor';
import { McpDrawer } from './components/McpDrawer';
import { ModernizationWorkspace } from './components/ModernizationWorkspace';
import { RepairPanel } from './components/RepairPanel';
import { RoadmapSection } from './components/RoadmapSection';
import { RunHistoryMenu } from './components/RunHistoryMenu';
import { ShadowSkeleton } from './components/ShadowSkeleton';
import { StageRail, type StageDescriptor } from './components/StageRail';
import { UploadBuildGate } from './components/UploadBuildGate';
import { VerificationDock } from './components/VerificationDock';
import { VerificationReceipt } from './components/VerificationReceipt';

const MAX_REPAIR_ATTEMPTS = 3;
const ACTIVE_RUN_STORAGE_KEY = 'coldboot.activeRunId';

function readSavedRunId(): string | null {
  if (typeof window === 'undefined') return null;
  const fromUrl = new URLSearchParams(window.location.search).get('run');
  if (fromUrl) return fromUrl;
  try {
    return window.localStorage.getItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistActiveRunId(runId: string) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_RUN_STORAGE_KEY, runId);
  } catch {
    // localStorage may be unavailable (private mode); URL still carries the id
  }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('run') !== runId) {
      url.searchParams.set('run', runId);
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // History API unavailable; ignore.
  }
}

function clearSavedRunId() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_RUN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function scrollToRegion(elementId: string) {
  const el = document.getElementById(elementId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export default function App({
  minRunIndicatorMs = MIN_RUN_INDICATOR_MS,
}: {
  minRunIndicatorMs?: number;
} = {}) {
  const {
    isBusy,
    isRunningTestOrCode,
    activeOperation,
    activeLabel,
    runTimed,
    runOperation,
    cancelAll,
  } = useRunController(minRunIndicatorMs);

  const [initializing, setInitializing] = useState(true);
  const [autostartPending, setAutostartPending] = useState(false);
  const [invokingMcpToolName, setInvokingMcpToolName] = useState<string | null>(null);

  const [runSequence, setRunSequence] = useState(41);
  const [serverRunId, setServerRunId] = useState<string | null>(null);
  const runId = serverRunId ?? `RUN-${String(runSequence).padStart(3, '0')}`;
  const projectName = 'Legacy Modernization · LOANACC';

  const [backendConnected, setBackendConnected] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [mcpTools, setMcpTools] = useState<McpToolDefinition[]>([]);
  const [mcpInvocations, setMcpInvocations] = useState<McpInvocationRecord[]>([]);
  const [runs, setRuns] = useState<ApiRunSession[]>([]);

  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [compilerFlags, setCompilerFlags] = useState(DEFAULT_COMPILER_FLAGS);
  const [buildCheck, setBuildCheck] = useState<BuildCheckResult | null>(null);
  const [uploadCollapsed, setUploadCollapsed] = useState(false);

  const [analyzed, setAnalyzed] = useState(false);
  const [rules, setRules] = useState<BusinessRule[]>(BUSINESS_RULES);
  const [hazards, setHazards] = useState<CobolHazard[]>(COBOL_HAZARDS);
  const [c4Graph, setC4Graph] = useState<C4Graph | null>(null);
  const [customVectors, setCustomVectors] = useState<TestVectorSpec[] | null>(null);

  const [generated, setGenerated] = useState(false);
  const [goRevision, setGoRevision] = useState<GoRevision>('v1');
  const [serverGoCode, setServerGoCode] = useState<string | null>(null);
  const [verification, setVerification] = useState<VerificationSummary | null>(null);

  const [repairHistory, setRepairHistory] = useState<RepairAttemptRecord[]>([]);
  const [serverActiveProposal, setServerActiveProposal] = useState<RepairProposal | null>(null);
  const [pendingAppliedRevision, setPendingAppliedRevision] = useState(false);
  const [repairExpanded, setRepairExpanded] = useState(true);
  const [receiptExpanded, setReceiptExpanded] = useState(false);
  const [approved, setApproved] = useState(false);

  const [serverReceipt, setServerReceipt] = useState<
    VerificationReceiptData | SignedVerificationReceipt | null
  >(null);
  const [signerIdentity, setSignerIdentity] = useState('');
  const [signatureVerification, setSignatureVerification] = useState<{
    valid: boolean;
    reason: string;
    payloadSha256Matches: boolean;
    signatureVerified: boolean;
  } | null>(null);

  const [smtResult, setSmtResult] = useState<SmtCheckResult | null>(null);

  const [activeStage, setActiveStage] = useState<PipelineStageId>('upload');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [selectedVectorId, setSelectedVectorId] = useState<string>('TV-07');
  const [highlightedMismatch, setHighlightedMismatch] = useState<{
    cobolLine: number;
    goLine: number;
    vectorId: string;
    ruleId: string;
  } | null>(null);

  const [mcpDrawerOpen, setMcpDrawerOpen] = useState(false);
  const backendCheckedRef = useRef(false);
  const c4GraphLoadedKeyRef = useRef<string | null>(null);

  const cobolFile = useMemo(
    () => stagedFiles.find((f) => f.kind === 'cbl') ?? null,
    [stagedFiles]
  );
  const copybookFile = useMemo(
    () => stagedFiles.find((f) => f.kind === 'cpy') ?? null,
    [stagedFiles]
  );

  const goCode = serverGoCode ?? GENERATED_GO_REVISIONS[goRevision];
  const goShortSha = useMemo(
    () => (generated ? computeSha256Hex(goCode).slice(0, 10) : null),
    [generated, goCode]
  );

  const syncFromServerRun = useCallback((run: ApiRunSession) => {
    setServerRunId(run.runId);
    setRunSequence(run.sequenceNumber);
    setStagedFiles(run.stagedFiles);
    setCompilerFlags(run.compilerFlags);
    setBuildCheck(run.buildCheck);
    setAnalyzed(Boolean(run.analysis));
    if (run.analysis) {
      setRules(run.analysis.rules);
      setHazards(run.analysis.hazards);
    } else {
      setRules(BUSINESS_RULES);
      setHazards(COBOL_HAZARDS);
    }
    setGenerated(Boolean(run.generation));
    setGoRevision(run.goRevision);
    setServerGoCode(run.generation?.goCode ?? null);
    setVerification(run.verification);
    setRepairHistory(run.repairHistory ?? []);
    setServerActiveProposal(run.activeProposal ?? null);
    setPendingAppliedRevision(Boolean(run.pendingAppliedRevision));
    setApproved(Boolean(run.approved));
    setServerReceipt(run.signedReceipt ?? run.receipt ?? null);
    if (!run.signedReceipt) {
      setSignatureVerification(null);
    }
    if (!run.verification) {
      setSmtResult(null);
    }
    setMcpInvocations(run.mcpInvocations ?? []);
    setCustomVectors(run.customVectors ?? null);
    setSignerIdentity('');
  }, []);

  const focusStageForRun = useCallback((run: ApiRunSession) => {
    if (run.verification || run.generation) {
      setActiveStage('verify-repair');
    } else if (run.analysis) {
      setActiveStage('generate');
    } else if (run.buildCheck?.passed) {
      setActiveStage('analyze');
    } else if (run.stagedFiles.length > 0) {
      setActiveStage('build-check');
    } else {
      setActiveStage('upload');
    }
  }, []);

  const refreshRuns = useCallback(async (signal?: AbortSignal) => {
    if (!backendConnected) return;
    try {
      const items = await executeListRunsAction({ signal });
      setRuns(items);
    } catch (err) {
      if (!isAbortError(err)) {
        // Run history is best-effort; failures must not block the workspace.
      }
    }
  }, [backendConnected]);

  const ensureServerRun = useCallback(
    async (
      signal?: AbortSignal,
      options?: { sync?: boolean }
    ): Promise<string | null> => {
      if (!backendConnected) return null;
      if (serverRunId) return serverRunId;
      const { run } = await createRun({ projectName, compilerFlags }, signal);
      if (options?.sync !== false) {
        syncFromServerRun(run);
      }
      return run.runId;
    },
    [backendConnected, serverRunId, projectName, compilerFlags, syncFromServerRun]
  );

  // Discover backend health + MCP tools on mount, and handle ?autostart=1
  useEffect(() => {
    if (backendCheckedRef.current) return;
    backendCheckedRef.current = true;

    let cancelled = false;
    const initAbort = new AbortController();
    const params = new URLSearchParams(window.location.search);
    const isAutostart = params.get('autostart') === '1';
    if (isAutostart) {
      setAutostartPending(true);
    }

    const init = async () => {
      try {
        let isConnected = false;
        try {
          await checkHealth(initAbort.signal);
          isConnected = true;
          if (!cancelled) {
            setBackendConnected(true);
            try {
              const { tools } = await listMcpToolsApi(initAbort.signal);
              if (!cancelled) setMcpTools(tools);
            } catch {
              // Optional MCP list failure should not block app startup
            }
          }
        } catch {
          if (!cancelled) setBackendConnected(false);
        }

        if (!isAutostart && isConnected && !cancelled) {
          const savedRunId = readSavedRunId();
          if (savedRunId) {
            try {
              const run = await executeResumeRunAction({
                runId: savedRunId,
                signal: initAbort.signal,
              });
              if (!cancelled) {
                syncFromServerRun(run);
                focusStageForRun(run);
                setUploadCollapsed(Boolean(run.buildCheck?.passed));
              }
            } catch (err) {
              if (!isAbortError(err)) {
                clearSavedRunId();
              }
            }
          }
        }

        if (isAutostart && !cancelled) {
          if (isConnected) {
            try {
              const { run } = await createRun(
                { projectName, seedDemo: 'full' },
                initAbort.signal
              );
              await analyzeRunApi(run.runId, initAbort.signal);
              await generateGoApi(run.runId, 'v1', initAbort.signal);
              const verified = await verifyRunApi(run.runId, undefined, initAbort.signal);
              if (!cancelled) {
                syncFromServerRun(verified.run);
                setUploadCollapsed(true);
                setActiveStage('verify-repair');
                setSelectedRuleId('RULE-03');
                setSelectedVectorId('TV-07');
              }
              return;
            } catch (err) {
              if (!cancelled && !isAbortError(err)) {
                setApiError(
                  err instanceof Error ? err.message : 'Autostart API call failed'
                );
              }
            }
          }

          if (cancelled) return;
          const cbl = createStagedFile(
            SAMPLE_COBOL_FILENAME,
            'cbl',
            SAMPLE_COBOL_SOURCE,
            'prepared-demo'
          );
          const cpy = createStagedFile(
            SAMPLE_COPYBOOK_FILENAME,
            'cpy',
            SAMPLE_COPYBOOK_SOURCE,
            'prepared-demo'
          );
          const check = runBuildParityCheck([cbl, cpy], DEFAULT_COMPILER_FLAGS);
          const verif = executeVerificationDiamond(BOUNDARY_TEST_VECTORS, 'v1');
          setStagedFiles([cbl, cpy]);
          setBuildCheck(check);
          setUploadCollapsed(true);
          setAnalyzed(true);
          setGenerated(true);
          setGoRevision('v1');
          setVerification(verif);
          setActiveStage('verify-repair');
          setSelectedRuleId('RULE-03');
          setSelectedVectorId('TV-07');
        }
      } finally {
        if (!cancelled) {
          setInitializing(false);
          setAutostartPending(false);
        }
      }
    };

    void init();
    return () => {
      cancelled = true;
      initAbort.abort();
    };
  }, [projectName, syncFromServerRun, focusStageForRun]);

  // Persist the active run so a browser refresh can resume it from SQLite.
  useEffect(() => {
    if (serverRunId) {
      persistActiveRunId(serverRunId);
    }
  }, [serverRunId]);

  // Keep the run history menu in sync with the backend's persisted runs.
  useEffect(() => {
    if (!backendConnected) return;
    const abort = new AbortController();
    void refreshRuns(abort.signal);
    return () => abort.abort();
  }, [backendConnected, serverRunId, refreshRuns]);

  // Load the dynamic C4 graph whenever a run has analysis (e.g. on resume/refresh).
  useEffect(() => {
    if (!backendConnected || !serverRunId || !analyzed) return;
    const key = `${serverRunId}:analyzed`;
    if (c4GraphLoadedKeyRef.current === key) return;
    c4GraphLoadedKeyRef.current = key;
    const abort = new AbortController();
    getC4GraphApi(serverRunId, abort.signal)
      .then((graph) => setC4Graph(graph))
      .catch((err) => {
        if (!isAbortError(err)) {
          // C4 graph is best-effort; keep the static fallback on failure.
        }
      });
    return () => abort.abort();
  }, [backendConnected, serverRunId, analyzed]);

  const clearDownstreamFromBuild = () => {
    setBuildCheck(null);
    setUploadCollapsed(false);
    setAnalyzed(false);
    setRules(BUSINESS_RULES);
    setHazards(COBOL_HAZARDS);
    setC4Graph(null);
    c4GraphLoadedKeyRef.current = null;
    setCustomVectors(null);
    setGenerated(false);
    setGoRevision('v1');
    setServerGoCode(null);
    setVerification(null);
    setRepairHistory([]);
    setServerActiveProposal(null);
    setPendingAppliedRevision(false);
    setReceiptExpanded(false);
    setApproved(false);
    setServerReceipt(null);
    setSignatureVerification(null);
    setSmtResult(null);
    setSelectedRuleId(null);
    setSelectedHazardId(null);
    setHighlightedMismatch(null);
  };

  const upsertStagedFile = async (file: StagedFile) => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'stage-file',
        `Staging ${file.name}...`,
        async (signal) => {
          if (backendConnected) {
            const activeId = await ensureServerRun(signal, { sync: false });
            if (activeId) {
              const { run } = await stageFiles(
                activeId,
                [
                  {
                    name: file.name,
                    kind: file.kind,
                    content: file.content,
                    sourceOrigin: file.sourceOrigin,
                  },
                ],
                signal
              );
              return { mode: 'api' as const, run };
            }
          }
          return { mode: 'offline' as const, file };
        }
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setUploadCollapsed(false);
        setActiveStage('upload');
      } else {
        clearDownstreamFromBuild();
        setStagedFiles((prev) => {
          const filtered = prev.filter((item) => item.id !== res.file.id);
          return [...filtered, res.file];
        });
        setActiveStage('upload');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to stage file on backend');
    }
  };

  const handleStageDemoCobol = () => {
    void upsertStagedFile(
      createStagedFile(SAMPLE_COBOL_FILENAME, 'cbl', SAMPLE_COBOL_SOURCE, 'prepared-demo')
    );
  };

  const handleStageDemoCopybook = () => {
    void upsertStagedFile(
      createStagedFile(
        SAMPLE_COPYBOOK_FILENAME,
        'cpy',
        SAMPLE_COPYBOOK_SOURCE,
        'prepared-demo'
      )
    );
  };

  const handleUploadLocalFile = async (file: File, kind: 'cbl' | 'cpy') => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'stage-file',
        `Uploading ${file.name}...`,
        async (signal) => {
          const text = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const content = typeof reader.result === 'string' ? reader.result : '';
              if (!content.trim()) {
                reject(new Error(`Uploaded file ${file.name} is empty.`));
                return;
              }
              resolve(content);
            };
            reader.onerror = () => {
              reject(reader.error ?? new Error(`Failed to read file ${file.name}.`));
            };
            reader.readAsText(file);
          });

          const staged = createStagedFile(file.name, kind, text, 'user-upload');
          if (backendConnected) {
            const activeId = await ensureServerRun(signal, { sync: false });
            if (activeId) {
              const { run } = await stageFiles(
                activeId,
                [
                  {
                    name: staged.name,
                    kind: staged.kind,
                    content: staged.content,
                    sourceOrigin: staged.sourceOrigin,
                  },
                ],
                signal
              );
              return { mode: 'api' as const, run };
            }
          }
          return { mode: 'offline' as const, staged };
        }
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setUploadCollapsed(false);
        setActiveStage('upload');
      } else {
        clearDownstreamFromBuild();
        setStagedFiles((prev) => {
          const filtered = prev.filter((item) => item.id !== res.staged.id);
          return [...filtered, res.staged];
        });
        setActiveStage('upload');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to upload local file');
    }
  };

  const handleRemoveFile = async (fileId: string) => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'stage-file',
        'Removing staged file...',
        async (signal) => {
          if (backendConnected && serverRunId) {
            const { run } = await removeStagedFile(serverRunId, fileId, signal);
            return { mode: 'api' as const, run };
          }
          return { mode: 'offline' as const };
        }
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setUploadCollapsed(false);
        setActiveStage('upload');
      } else {
        clearDownstreamFromBuild();
        setStagedFiles((prev) => prev.filter((f) => f.id !== fileId));
        setActiveStage('upload');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to remove file');
    }
  };

  const handleLoadFullDemo = async () => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'load-demo',
        'Loading full demo slice...',
        async (signal) => {
          if (backendConnected) {
            const { run } = await createRun(
              { projectName, compilerFlags, seedDemo: 'full' },
              signal
            );
            return { mode: 'api' as const, run };
          }
          const cbl = createStagedFile(
            SAMPLE_COBOL_FILENAME,
            'cbl',
            SAMPLE_COBOL_SOURCE,
            'prepared-demo'
          );
          const cpy = createStagedFile(
            SAMPLE_COPYBOOK_FILENAME,
            'cpy',
            SAMPLE_COPYBOOK_SOURCE,
            'prepared-demo'
          );
          const check = runBuildParityCheck([cbl, cpy], compilerFlags);
          return { mode: 'offline' as const, cbl, cpy, check };
        }
      );

      setSmtResult(null);
      setSignatureVerification(null);
      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setUploadCollapsed(true);
        setActiveStage('analyze');
      } else {
        clearDownstreamFromBuild();
        setStagedFiles([res.cbl, res.cpy]);
        setBuildCheck(res.check);
        setUploadCollapsed(true);
        setActiveStage('analyze');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to load demo slice');
    }
  };

  const handleLoadCobolOnlyBlockerDemo = async () => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'load-demo',
        'Loading COBOL-only blocker demo...',
        async (signal) => {
          if (backendConnected) {
            const { run } = await createRun(
              { projectName, compilerFlags, seedDemo: 'cobol-only' },
              signal
            );
            return { mode: 'api' as const, run };
          }
          const cbl = createStagedFile(
            SAMPLE_COBOL_FILENAME,
            'cbl',
            SAMPLE_COBOL_SOURCE,
            'prepared-demo'
          );
          const check = runBuildParityCheck([cbl], compilerFlags);
          return { mode: 'offline' as const, cbl, check };
        }
      );

      setSmtResult(null);
      setSignatureVerification(null);
      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setUploadCollapsed(false);
        setActiveStage('build-check');
      } else {
        clearDownstreamFromBuild();
        setStagedFiles([res.cbl]);
        setBuildCheck(res.check);
        setUploadCollapsed(false);
        setActiveStage('build-check');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to load COBOL-only demo');
    }
  };

  const handleResetRun = async () => {
    cancelAll();
    setInvokingMcpToolName(null);
    setApiError(null);
    setServerRunId(null);
    setRunSequence((n) => n + 1);
    setStagedFiles([]);
    setCompilerFlags(DEFAULT_COMPILER_FLAGS);
    setMcpInvocations([]);
    clearDownstreamFromBuild();
    setActiveStage('upload');
    scrollToRegion('region-upload-gate');
    if (backendConnected) {
      try {
        const { value } = await runOperation(
          'reset-run',
          'Resetting workspace run...',
          (signal) =>
            createRun({ projectName, compilerFlags: DEFAULT_COMPILER_FLAGS }, signal)
        );
        syncFromServerRun(value.run);
      } catch {
        // Keep fresh local state if creating a new run fails or is aborted
      }
    }
  };

  const handleResumeRun = async (runIdToResume: string) => {
    if (runIdToResume === serverRunId) return;
    setApiError(null);
    try {
      const { value: run } = await runOperation(
        'run-resume',
        `Resuming ${runIdToResume}...`,
        (signal) => executeResumeRunAction({ runId: runIdToResume, signal })
      );
      syncFromServerRun(run);
      focusStageForRun(run);
      setUploadCollapsed(Boolean(run.buildCheck?.passed));
      scrollToRegion('region-upload-gate');
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to resume run');
    }
  };

  const handleDeleteRun = async (runIdToDelete: string) => {
    setApiError(null);
    try {
      await runOperation(
        'run-delete',
        `Deleting ${runIdToDelete}...`,
        (signal) => executeDeleteRunAction({ runId: runIdToDelete, signal })
      );
      if (runIdToDelete === serverRunId) {
        setServerRunId(null);
        setRunSequence((n) => n + 1);
        setStagedFiles([]);
        setCompilerFlags(DEFAULT_COMPILER_FLAGS);
        setMcpInvocations([]);
        clearDownstreamFromBuild();
        setActiveStage('upload');
        clearSavedRunId();
      }
      await refreshRuns();
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to delete run');
    }
  };

  const handleRunBuildCheck = async () => {
    setApiError(null);
    try {
      const { value: res } = await runTimed(
        'build-check',
        'Running cobc -E build-parity check...',
        (signal) =>
          executeBuildCheckAction({
            backendConnected,
            ensureServerRun: (s) => ensureServerRun(s, { sync: false }),
            stagedFiles,
            compilerFlags,
            signal,
          })
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        if (res.buildCheck.passed) {
          setUploadCollapsed(true);
          setActiveStage('analyze');
        } else {
          setUploadCollapsed(false);
          setActiveStage('build-check');
        }
      } else if (res.buildCheck.passed) {
        setBuildCheck(res.buildCheck);
        setUploadCollapsed(true);
        setActiveStage('analyze');
      } else {
        clearDownstreamFromBuild();
        setBuildCheck(res.buildCheck);
        setUploadCollapsed(false);
        setActiveStage('build-check');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Build check API error');
    }
  };

  const handleRunAnalysis = async () => {
    if (!buildCheck?.passed) return;
    setApiError(null);
    try {
      const { value: res } = await runTimed(
        'analyze',
        'Analyzing COBOL source & extracting business rules...',
        (signal) =>
          executeAnalyzeAction({
            backendConnected,
            serverRunId,
            signal,
          })
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        if (res.c4Graph) {
          setC4Graph(res.c4Graph);
          c4GraphLoadedKeyRef.current = `${res.run.runId}:analyzed`;
        }
        setSelectedRuleId(res.run.analysis?.rules[0]?.id ?? 'RULE-03');
        setActiveStage('generate');
      } else {
        setAnalyzed(true);
        setSelectedRuleId('RULE-03');
        setActiveStage('generate');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Source analysis API error');
    }
  };

  const handleRunGenerate = async () => {
    if (!analyzed) return;
    setApiError(null);
    try {
      const { value: res } = await runTimed(
        'generate',
        'Generating traceable Go target...',
        (signal) =>
          executeGenerateAction({
            backendConnected,
            serverRunId,
            revision: 'v1',
            signal,
          })
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setSmtResult(null);
        setActiveStage('verify-repair');
      } else {
        setGenerated(true);
        setGoRevision(res.revision);
        setVerification(null);
        setRepairHistory([]);
        setPendingAppliedRevision(false);
        setApproved(false);
        setServerReceipt(null);
        setSignatureVerification(null);
        setSmtResult(null);
        setActiveStage('verify-repair');
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Code generation API error');
    }
  };

  const handleRunVerification = async () => {
    if (!generated) return;
    setApiError(null);
    try {
      const { value: res } = await runTimed(
        'verify',
        'Running Dual Verification across 30 vectors...',
        (signal) =>
          executeVerifyAction({
            backendConnected,
            serverRunId,
            goRevision,
            vectors: BOUNDARY_TEST_VECTORS,
            customVectors,
            signal,
          })
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setSignatureVerification(null);
        const firstFailed = res.verification.results.find((r) => !r.passed);
        if (firstFailed) {
          setSelectedVectorId(firstFailed.vector.id);
          setRepairExpanded(true);
          setActiveStage('verify-repair');
        } else {
          setSelectedVectorId('TV-07');
          setHighlightedMismatch(null);
          setReceiptExpanded(true);
          setActiveStage('receipt');
        }
      } else {
        const summary = res.verification;
        setVerification(summary);
        setPendingAppliedRevision(false);
        setApproved(false);
        setServerReceipt(null);
        setSignatureVerification(null);
        setSmtResult(null);

        setRepairHistory((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          if (last.state !== 'applied-pending-rerun') return prev;
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              state: 'verified-rerun',
              afterPassCount: summary.passed,
              remainingMismatches: summary.failed,
            },
          ];
        });

        const firstFailed = summary.results.find((r) => !r.passed);
        if (firstFailed) {
          setSelectedVectorId(firstFailed.vector.id);
          setRepairExpanded(true);
          setActiveStage('verify-repair');
        } else {
          setSelectedVectorId('TV-07');
          setHighlightedMismatch(null);
          setReceiptExpanded(true);
          setActiveStage('receipt');
        }
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Verification API error');
    }
  };

  const activeProposal: RepairProposal | null = useMemo(() => {
    if (serverActiveProposal) return serverActiveProposal;
    if (!verification || verification.failed === 0) return null;
    if (goRevision === 'v1') return REPAIR_PROPOSALS.v1;
    if (goRevision === 'v2') return REPAIR_PROPOSALS.v2;
    return null;
  }, [serverActiveProposal, verification, goRevision]);

  const handleApplyProposal = async (proposal: RepairProposal) => {
    if (!verification || pendingAppliedRevision || repairHistory.length >= MAX_REPAIR_ATTEMPTS) {
      return;
    }
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'repair-apply',
        `Applying repair ${proposal.id}...`,
        async (signal) => {
          if (backendConnected && serverRunId) {
            const { run } = await applyRepairApi(serverRunId, proposal, signal);
            return { mode: 'api' as const, run };
          }
          return { mode: 'offline' as const, proposal };
        }
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
        setSmtResult(null);
        setSelectedRuleId(proposal.ruleId);
        setHighlightedMismatch({
          cobolLine: proposal.cobolLine,
          goLine: proposal.goLine,
          vectorId: proposal.affectedVectorIds[0],
          ruleId: proposal.ruleId,
        });
      } else {
        setGoRevision(proposal.nextRevision);
        setPendingAppliedRevision(true);
        setApproved(false);
        setServerReceipt(null);
        setSignatureVerification(null);
        setSmtResult(null);
        setRepairHistory((prev) => [
          ...prev,
          {
            attemptNumber: prev.length + 1,
            proposalId: proposal.id,
            ruleId: proposal.ruleId,
            summary: proposal.title,
            state: 'applied-pending-rerun',
            appliedAt: new Date().toISOString(),
            beforePassCount: verification.passed,
            afterPassCount: null,
            remainingMismatches: null,
          },
        ]);
        setSelectedRuleId(proposal.ruleId);
        setHighlightedMismatch({
          cobolLine: proposal.cobolLine,
          goLine: proposal.goLine,
          vectorId: proposal.affectedVectorIds[0],
          ruleId: proposal.ruleId,
        });
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to apply repair proposal');
    }
  };

  const handleApproveRun = async () => {
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'approve',
        'Approving scoped build...',
        async (signal) => {
          if (backendConnected && serverRunId) {
            const { run } = await approveRunApi(serverRunId, signal);
            return { mode: 'api' as const, run };
          }
          return { mode: 'offline' as const };
        }
      );

      if (res.mode === 'api') {
        syncFromServerRun(res.run);
      } else {
        setApproved(true);
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to approve run');
    }
  };

  const handleSignReceipt = async () => {
    if (!backendConnected || !serverRunId) return;
    setApiError(null);
    try {
      const { value: signedReceipt } = await runOperation(
        'receipt-sign',
        'Signing verification receipt with Ed25519...',
        async (signal) => {
          const res = await executeSignReceiptAction({
            backendConnected,
            serverRunId,
            signerIdentity,
            signal,
          });
          return res.signedReceipt;
        }
      );
      setServerReceipt(signedReceipt);
      setSignatureVerification(null);
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to sign receipt');
    }
  };

  const handleVerifySignature = async () => {
    if (
      !backendConnected ||
      !serverReceipt ||
      serverReceipt.ed25519.signatureStatus !== 'SIGNED'
    ) {
      return;
    }
    setApiError(null);
    try {
      const { value: res } = await runOperation(
        'receipt-verify',
        'Verifying Ed25519 receipt signature...',
        (signal) => verifyReceiptApi(serverReceipt as SignedVerificationReceipt, signal)
      );
      setSignatureVerification(res);
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Failed to verify receipt signature');
    }
  };

  const handleRunSmtCheck = async () => {
    if (!backendConnected || !serverRunId) return;
    setApiError(null);
    try {
      const { value: result } = await runTimed(
        'smt',
        'Running Z3 SMT formal equivalence check...',
        (signal) => executeSmtCheckAction({ serverRunId, signal })
      );
      setSmtResult(result);
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'Z3 SMT check failed');
    }
  };

  const handleInvokeMcpTool = async (toolName: string, humanApproved: boolean) => {
    if (!backendConnected || !serverRunId) return;
    setApiError(null);
    setInvokingMcpToolName(toolName);
    try {
      const { value: res } = await runTimed(
        'mcp-tool',
        `Invoking MCP tool ${toolName}...`,
        (signal) =>
          executeMcpToolAction({
            serverRunId,
            toolName,
            humanApproved,
            signal,
          })
      );
      syncFromServerRun(res.run);
      if (!res.run.mcpInvocations.some((m) => m.id === res.record.id)) {
        setMcpInvocations((prev) => [...prev, res.record]);
      }
    } catch (err) {
      if (isAbortError(err)) return;
      setApiError(err instanceof Error ? err.message : 'MCP invocation failed');
    } finally {
      setInvokingMcpToolName(null);
    }
  };

  const handleTraceMismatchToCode = (result: VectorVerificationResult) => {
    if (!result.mismatchCauseRuleId || !result.cobolLine || !result.goLine) return;
    setSelectedRuleId(result.mismatchCauseRuleId);
    setHighlightedMismatch({
      cobolLine: result.cobolLine,
      goLine: result.goLine,
      vectorId: result.vector.id,
      ruleId: result.mismatchCauseRuleId,
    });
    scrollToRegion('region-r3-workspace');
  };

  const handleTraceProposalToCode = (proposal: RepairProposal) => {
    setSelectedRuleId(proposal.ruleId);
    setHighlightedMismatch({
      cobolLine: proposal.cobolLine,
      goLine: proposal.goLine,
      vectorId: proposal.affectedVectorIds[0],
      ruleId: proposal.ruleId,
    });
    scrollToRegion('region-r3-workspace');
  };

  const runStatus: RunStatus = useMemo(() => {
    if (isRunningTestOrCode) return 'RUNNING';
    if (buildCheck && !buildCheck.passed) return 'BLOCKED';
    if (verification) {
      if (pendingAppliedRevision) return 'RUNNING';
      if (verification.failed === 0) return 'VERIFIED_SCOPED';
      if (repairHistory.length >= MAX_REPAIR_ATTEMPTS) return 'REPAIR_EXHAUSTED';
      return 'MISMATCH_FOUND';
    }
    if (buildCheck?.passed || analyzed || generated) return 'RUNNING';
    return 'IDLE';
  }, [
    isRunningTestOrCode,
    buildCheck,
    verification,
    pendingAppliedRevision,
    repairHistory.length,
    analyzed,
    generated,
  ]);

  const runningStageId: PipelineStageId | null = useMemo(() => {
    switch (activeOperation) {
      case 'stage-file':
      case 'load-demo':
        return 'upload';
      case 'build-check':
        return 'build-check';
      case 'analyze':
        return 'analyze';
      case 'generate':
        return 'generate';
      case 'verify':
      case 'smt':
      case 'repair-apply':
        return 'verify-repair';
      case 'receipt-sign':
      case 'receipt-verify':
        return 'receipt';
      default:
        return null;
    }
  }, [activeOperation]);

  const stages: StageDescriptor[] = useMemo(() => {
    const uploadDone = stagedFiles.length > 0 && Boolean(buildCheck?.passed);
    const buildBlocked = buildCheck !== null && !buildCheck.passed;
    const buildPassed = Boolean(buildCheck?.passed);

    return [
      {
        id: 'upload',
        number: '01',
        label: 'Upload',
        status: uploadDone ? 'completed' : 'active',
        detail: `${stagedFiles.length} file(s) staged`,
        clickable: true,
      },
      {
        id: 'build-check',
        number: '02',
        label: 'Build Check',
        status: buildBlocked
          ? 'blocked'
          : buildPassed
          ? 'completed'
          : stagedFiles.length > 0
          ? 'active'
          : 'pending',
        detail: buildBlocked
          ? 'Missing required SYSLIB copybook'
          : buildPassed
          ? 'Build parity confirmed'
          : 'Validate copybooks & cobc -E prerequisites',
        clickable: stagedFiles.length > 0,
      },
      {
        id: 'analyze',
        number: '03',
        label: 'Analyze',
        status: analyzed ? 'completed' : buildPassed ? 'active' : 'pending',
        detail: analyzed
          ? `${rules.length} rules & ${hazards.length} hazards extracted`
          : 'Locked until Build Check passes',
        clickable: buildPassed,
      },
      {
        id: 'generate',
        number: '04',
        label: 'Generate',
        status: generated ? 'completed' : analyzed ? 'active' : 'pending',
        detail: generated
          ? `loanacc.go (${goRevision}) generated`
          : 'Generate traceable Go implementation',
        clickable: analyzed,
      },
      {
        id: 'verify-repair',
        number: '05',
        label: 'Verify & Repair',
        status:
          verification && verification.failed === 0 && !pendingAppliedRevision
            ? 'completed'
            : verification && verification.failed > 0
            ? 'failed'
            : generated
            ? 'active'
            : 'pending',
        detail: verification
          ? `${verification.passed}/${verification.total} vectors matched`
          : 'Independent dual-oracle verification',
        clickable: generated,
      },
      {
        id: 'receipt',
        number: '06',
        label: 'Receipt',
        status:
          verification && verification.failed === 0 && !pendingAppliedRevision
            ? 'completed'
            : verification
            ? 'active'
            : 'pending',
        detail:
          serverReceipt?.ed25519.signatureStatus === 'SIGNED'
            ? 'Verification receipt SIGNED (Ed25519)'
            : verification
            ? 'Verification receipt ready (UNSIGNED)'
            : 'Available after verification run',
        clickable: verification !== null,
      },
    ];
  }, [
    stagedFiles.length,
    buildCheck,
    analyzed,
    rules.length,
    hazards.length,
    generated,
    goRevision,
    verification,
    pendingAppliedRevision,
    serverReceipt,
  ]);

  const handleSelectStage = (stage: PipelineStageId) => {
    setActiveStage(stage);
    if (stage === 'upload' || stage === 'build-check') {
      setUploadCollapsed(false);
      scrollToRegion('region-upload-gate');
    } else if (stage === 'analyze' || stage === 'generate') {
      scrollToRegion('region-r3-workspace');
    } else if (stage === 'verify-repair') {
      scrollToRegion('region-r4-verification');
    } else if (stage === 'receipt') {
      setReceiptExpanded(true);
      scrollToRegion('region-r6-receipt');
    }
  };

  const receipt = useMemo(() => {
    if (serverReceipt) return serverReceipt;
    if (!verification || !cobolFile) return null;
    return buildVerificationReceipt({
      runId,
      projectName,
      sourceFile: cobolFile,
      copybookFile,
      goCode,
      verification,
      repairHistory,
      maxAttemptsAllowed: MAX_REPAIR_ATTEMPTS,
      repairExhausted:
        verification.failed > 0 && repairHistory.length >= MAX_REPAIR_ATTEMPTS,
    });
  }, [serverReceipt, verification, cobolFile, copybookFile, runId, projectName, goCode, repairHistory]);

  const primaryNextAction = useMemo(() => {
    if (stagedFiles.length === 0) {
      return {
        label: 'Load Full Demo Slice',
        onClick: handleLoadFullDemo,
        variant: 'primary' as const,
      };
    }
    if (!buildCheck?.passed) {
      return {
        label: buildCheck && !buildCheck.passed ? 'Retry Build Check' : 'Run Build Check',
        onClick: handleRunBuildCheck,
        variant: 'primary' as const,
      };
    }
    if (!analyzed) {
      return {
        label: 'Run Source Analysis',
        onClick: handleRunAnalysis,
        variant: 'primary' as const,
      };
    }
    if (!generated) {
      return {
        label: 'Generate Go Target',
        onClick: handleRunGenerate,
        variant: 'primary' as const,
      };
    }
    if (!verification) {
      return {
        label: 'Run Dual Verification',
        onClick: handleRunVerification,
        variant: 'primary' as const,
      };
    }
    if (pendingAppliedRevision) {
      return {
        label: 'Rerun Verification',
        onClick: handleRunVerification,
        variant: 'primary' as const,
      };
    }
    if (verification.failed > 0 && activeProposal) {
      return {
        label: `Apply Fix ${activeProposal.id}`,
        onClick: () => {
          setRepairExpanded(true);
          void handleApplyProposal(activeProposal);
          scrollToRegion('region-r5-repair');
        },
        variant: 'primary' as const,
      };
    }
    return null;
  }, [
    stagedFiles,
    compilerFlags,
    backendConnected,
    serverRunId,
    projectName,
    buildCheck,
    analyzed,
    generated,
    verification,
    pendingAppliedRevision,
    repairHistory.length,
    activeProposal,
    syncFromServerRun,
  ]);

  const handleJumpToCapability = (cap: FutureCapabilitySpec) => {
    if (cap.id === 'mcp') {
      setMcpDrawerOpen(true);
      return;
    }
    if (cap.id === 'ed25519' && receipt) {
      setReceiptExpanded(true);
    }
    scrollToRegion(cap.targetRegionId);
  };

  return (
    <div className="min-h-screen vf-blueprint-canvas flex flex-col">
      {/* R1 · Project / Run Header */}
      <HeaderBar
        runId={runId}
        projectName={projectName}
        runStatus={runStatus}
        activeRunLabel={activeLabel}
        isBusy={isBusy}
        isApproving={activeOperation === 'approve'}
        isResetting={activeOperation === 'reset-run'}
        stagedFileCount={stagedFiles.length}
        legacyShortSha={cobolFile?.shortSha ?? null}
        goShortSha={goShortSha}
        goRevision={generated ? goRevision : null}
        extractedRuleCount={analyzed ? rules.length : 0}
        verification={verification}
        repairAttemptsUsed={repairHistory.length}
        maxRepairAttempts={MAX_REPAIR_ATTEMPTS}
        approved={approved}
        onLoadFullDemo={handleLoadFullDemo}
        onResetRun={handleResetRun}
        onInspectReceipt={() => {
          setReceiptExpanded(true);
          setActiveStage('receipt');
          scrollToRegion('region-r6-receipt');
        }}
        onApproveRun={handleApproveRun}
        onOpenMcpDrawer={() => setMcpDrawerOpen(true)}
        primaryNextAction={primaryNextAction}
      />

      {/* Backend connection & error status bar */}
      <div className="bg-slate-900 text-white border-b-2 border-[#111111] px-4 sm:px-6 py-1.5 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Control Plane:{' '}
            <strong
              className={
                initializing
                  ? 'text-[#93C5FD]'
                  : backendConnected
                  ? 'text-[#4ADE80]'
                  : 'text-[#FCD307]'
              }
            >
              {initializing
                ? 'CONNECTING (/api)...'
                : backendConnected
                ? 'CONNECTED (/api)'
                : 'OFFLINE BROWSER FALLBACK'}
            </strong>
          </span>
          {backendConnected && (
            <RunHistoryMenu
              runs={runs}
              activeRunId={serverRunId}
              busy={isBusy}
              onResumeRun={(id) => void handleResumeRun(id)}
              onDeleteRun={(id) => void handleDeleteRun(id)}
            />
          )}
          {activeLabel && (
            <span
              data-testid="active-run-banner"
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-[#FCD307] font-bold"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>{activeLabel}</span>
            </span>
          )}
        </div>
        {apiError && (
          <span role="alert" className="text-[#FCA5A5] font-bold">
            API Error: {apiError}
          </span>
        )}
      </div>

      {/* R2 · Six-Stage Progress Rail */}
      <StageRail
        stages={stages}
        activeStage={activeStage}
        runningStageId={runningStageId}
        onSelectStage={handleSelectStage}
      />

      {/* Unified Single-Page Workspace Body */}
      <main className="flex-1 max-w-[1520px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {autostartPending ? (
          <ShadowSkeleton
            variant="workspace"
            label="Bootstrapping demo workspace & running initial dual-oracle verification..."
          />
        ) : (
          <>
            <UploadBuildGate
              stagedFiles={stagedFiles}
              compilerFlags={compilerFlags}
              buildCheck={buildCheck}
              collapsed={uploadCollapsed}
              stagingFiles={activeOperation === 'stage-file'}
              loadingDemo={activeOperation === 'load-demo'}
              buildChecking={activeOperation === 'build-check'}
              onToggleCollapsed={() => setUploadCollapsed((v) => !v)}
              onCompilerFlagsChange={setCompilerFlags}
              onStageDemoCobol={handleStageDemoCobol}
              onStageDemoCopybook={handleStageDemoCopybook}
              onUploadLocalFile={handleUploadLocalFile}
              onRemoveFile={handleRemoveFile}
              onLoadFullDemo={handleLoadFullDemo}
              onLoadCobolOnlyBlockerDemo={handleLoadCobolOnlyBlockerDemo}
              onRunBuildCheck={handleRunBuildCheck}
            />

            {buildCheck?.passed && cobolFile && (
              <ModernizationWorkspace
                cobolFile={cobolFile}
                copybookFile={copybookFile}
                analyzed={analyzed}
                generated={generated}
                goCode={goCode}
                goRevision={goRevision}
                goShortSha={goShortSha ?? '—'}
                hazards={hazards}
                rules={rules}
                verification={verification}
                c4Graph={c4Graph}
                selectedRuleId={selectedRuleId}
                selectedHazardId={selectedHazardId}
                highlightedMismatch={highlightedMismatch}
                analyzing={activeOperation === 'analyze'}
                generating={activeOperation === 'generate'}
                verifying={activeOperation === 'verify'}
                onSelectRule={(ruleId) => {
                  setSelectedRuleId(ruleId);
                  setHighlightedMismatch(null);
                }}
                onSelectHazard={setSelectedHazardId}
                onRunAnalysis={handleRunAnalysis}
                onRunGenerate={handleRunGenerate}
                onRunVerification={handleRunVerification}
              />
            )}

            {buildCheck?.passed && (
              <CustomVectorsEditor
                key={`custom-vectors-${serverRunId ?? runId}`}
                initialVectors={customVectors}
                onChange={setCustomVectors}
                disabled={isBusy}
              />
            )}

            {buildCheck?.passed && (
              <VerificationDock
                generated={generated}
                goRevision={goRevision}
                verification={verification}
                selectedVectorId={selectedVectorId}
                smtResult={smtResult}
                smtLoading={activeOperation === 'smt'}
                verifying={activeOperation === 'verify'}
                runningLabel={activeOperation === 'verify' ? activeLabel : null}
                onRunSmtCheck={backendConnected ? handleRunSmtCheck : undefined}
                onSelectVector={(vecId) => setSelectedVectorId(vecId)}
                onRunVerification={handleRunVerification}
                onTraceMismatchToCode={handleTraceMismatchToCode}
                onOpenRepairPanel={() => {
                  setRepairExpanded(true);
                  scrollToRegion('region-r5-repair');
                }}
              />
            )}

            {verification && (verification.failed > 0 || repairHistory.length > 0) && (
              <RepairPanel
                expanded={repairExpanded}
                onToggleExpanded={() => setRepairExpanded((v) => !v)}
                verification={verification}
                activeProposal={activeProposal}
                pendingAppliedRevision={pendingAppliedRevision}
                repairHistory={repairHistory}
                maxAttempts={MAX_REPAIR_ATTEMPTS}
                applyingRepair={activeOperation === 'repair-apply'}
                verifying={activeOperation === 'verify'}
                onApplyProposal={handleApplyProposal}
                onRerunVerification={handleRunVerification}
                onTraceProposalToCode={handleTraceProposalToCode}
              />
            )}

            {receipt && (
              <VerificationReceipt
                receipt={receipt}
                expanded={receiptExpanded}
                signing={activeOperation === 'receipt-sign'}
                verifyingSignature={activeOperation === 'receipt-verify'}
                signatureVerification={signatureVerification}
                onSignReceipt={backendConnected ? handleSignReceipt : undefined}
                onVerifySignature={backendConnected ? handleVerifySignature : undefined}
                signerIdentity={signerIdentity}
                onSignerIdentityChange={backendConnected ? setSignerIdentity : undefined}
                onToggleExpanded={() => setReceiptExpanded((v) => !v)}
                onJumpToWorkspace={() => scrollToRegion('region-r3-workspace')}
                onJumpToVerification={() => scrollToRegion('region-r4-verification')}
              />
            )}

            <RoadmapSection onJumpToCapability={handleJumpToCapability} />
          </>
        )}
      </main>

      <McpDrawer
        open={mcpDrawerOpen}
        onClose={() => setMcpDrawerOpen(false)}
        backendConnected={backendConnected}
        runId={serverRunId}
        tools={mcpTools}
        invocations={mcpInvocations}
        invokingToolName={activeOperation === 'mcp-tool' ? invokingMcpToolName : null}
        onInvokeTool={handleInvokeMcpTool}
      />
    </div>
  );
}
