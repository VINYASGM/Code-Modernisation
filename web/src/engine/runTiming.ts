export const MIN_RUN_INDICATOR_MS = 650;

export type AsyncOperationType =
  | 'bootstrap'
  | 'stage-file'
  | 'load-demo'
  | 'reset-run'
  | 'run-history'
  | 'run-resume'
  | 'run-delete'
  | 'build-check'
  | 'analyze'
  | 'generate'
  | 'verify'
  | 'smt'
  | 'repair-apply'
  | 'approve'
  | 'receipt-sign'
  | 'receipt-verify'
  | 'mcp-tool';

export interface RunTimingOptions {
  minDurationMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  signal?: AbortSignal;
}

export interface TimedRunResult<T> {
  value: T;
  actualDurationMs: number;
  visibleDurationMs: number;
  paddedMs: number;
}

export interface RunIndicatorSnapshot {
  active: boolean;
  isTestOrCodeRun: boolean;
  operation: AsyncOperationType | null;
  label: string | null;
  startedAtMs: number | null;
  token: number;
}

export interface StartRunOptions {
  minDurationMs?: number;
  isTestOrCodeRun?: boolean;
}

export interface RunIndicatorController {
  getSnapshot: () => RunIndicatorSnapshot;
  subscribe: (listener: () => void) => () => void;
  startRun: <T>(
    operation: AsyncOperationType,
    label: string,
    fn: (signal: AbortSignal) => Promise<T> | T,
    opts?: StartRunOptions
  ) => Promise<TimedRunResult<T>>;
  cancelAll: () => void;
}

function createAbortError(message = 'The operation was aborted.'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(createAbortError());
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function executeWithMinimumDuration<T>(
  fn: (signal: AbortSignal) => Promise<T> | T,
  options?: RunTimingOptions
): Promise<TimedRunResult<T>> {
  const minDurationMs = Math.max(0, options?.minDurationMs ?? MIN_RUN_INDICATOR_MS);
  const now = options?.now ?? (() => Date.now());
  const sleep = options?.sleep ?? defaultSleep;
  const signal = options?.signal ?? new AbortController().signal;

  if (signal.aborted) {
    throw createAbortError();
  }

  const startMs = now();
  let value!: T;
  let caughtError: unknown;
  let hasError = false;

  try {
    value = await fn(signal);
  } catch (err) {
    caughtError = err;
    hasError = true;
  }

  const actualDurationMs = Math.max(0, now() - startMs);
  const remainingMs = Math.max(0, minDurationMs - actualDurationMs);

  if (remainingMs > 0) {
    if (signal.aborted) {
      throw createAbortError();
    }
    await sleep(remainingMs, signal);
    if (signal.aborted) {
      throw createAbortError();
    }
  }

  if (hasError) {
    throw caughtError;
  }

  const elapsedAfterSleep = Math.max(0, now() - startMs);
  const visibleDurationMs = Math.max(actualDurationMs + remainingMs, elapsedAfterSleep);

  return {
    value,
    actualDurationMs,
    visibleDurationMs,
    paddedMs: remainingMs,
  };
}

export function createRunIndicatorController(options?: {
  minDurationMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}): RunIndicatorController {
  const defaultMinDurationMs = Math.max(0, options?.minDurationMs ?? MIN_RUN_INDICATOR_MS);
  const now = options?.now ?? (() => Date.now());
  const sleep = options?.sleep ?? defaultSleep;

  const listeners = new Set<() => void>();
  let currentToken = 0;
  let activeAbortController: AbortController | null = null;
  let snapshot: RunIndicatorSnapshot = {
    active: false,
    isTestOrCodeRun: false,
    operation: null,
    label: null,
    startedAtMs: null,
    token: 0,
  };

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const getSnapshot = (): RunIndicatorSnapshot => snapshot;

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const startRun = async <T>(
    operation: AsyncOperationType,
    label: string,
    fn: (signal: AbortSignal) => Promise<T> | T,
    opts?: StartRunOptions
  ): Promise<TimedRunResult<T>> => {
    currentToken += 1;
    const myToken = currentToken;

    const prevAbortController = activeAbortController;
    const nextAbortController = new AbortController();
    activeAbortController = nextAbortController;
    prevAbortController?.abort();

    snapshot = {
      active: true,
      isTestOrCodeRun: opts?.isTestOrCodeRun ?? true,
      operation,
      label,
      startedAtMs: now(),
      token: myToken,
    };
    emit();

    try {
      return await executeWithMinimumDuration(fn, {
        minDurationMs: opts?.minDurationMs ?? defaultMinDurationMs,
        now,
        sleep,
        signal: nextAbortController.signal,
      });
    } finally {
      if (currentToken === myToken) {
        activeAbortController = null;
        snapshot = {
          active: false,
          isTestOrCodeRun: false,
          operation: null,
          label: null,
          startedAtMs: null,
          token: myToken,
        };
        emit();
      }
    }
  };

  const cancelAll = () => {
    currentToken += 1;
    const prevAbortController = activeAbortController;
    activeAbortController = null;
    prevAbortController?.abort();

    if (snapshot.active) {
      snapshot = {
        active: false,
        isTestOrCodeRun: false,
        operation: null,
        label: null,
        startedAtMs: null,
        token: currentToken,
      };
      emit();
    }
  };

  return {
    getSnapshot,
    subscribe,
    startRun,
    cancelAll,
  };
}
