import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  MIN_RUN_INDICATOR_MS,
  createRunIndicatorController,
  type AsyncOperationType,
  type RunIndicatorController,
  type RunIndicatorSnapshot,
  type TimedRunResult,
} from './runTiming.ts';

export interface UseRunControllerResult {
  snapshot: RunIndicatorSnapshot;
  isBusy: boolean;
  isRunningTestOrCode: boolean;
  activeOperation: AsyncOperationType | null;
  activeLabel: string | null;
  runTimed: <T>(
    operation: AsyncOperationType,
    label: string,
    fn: (signal: AbortSignal) => Promise<T> | T
  ) => Promise<TimedRunResult<T>>;
  runOperation: <T>(
    operation: AsyncOperationType,
    label: string,
    fn: (signal: AbortSignal) => Promise<T> | T
  ) => Promise<TimedRunResult<T>>;
  cancelAll: () => void;
}

export function useRunController(
  minRunIndicatorMs: number = MIN_RUN_INDICATOR_MS
): UseRunControllerResult {
  const controllerRef = useRef<RunIndicatorController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createRunIndicatorController({ minDurationMs: minRunIndicatorMs });
  }
  const controller = controllerRef.current;

  useEffect(() => {
    return () => {
      controller.cancelAll();
    };
  }, [controller]);

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot
  );

  const runTimed = useCallback(
    <T>(
      operation: AsyncOperationType,
      label: string,
      fn: (signal: AbortSignal) => Promise<T> | T
    ) =>
      controller.startRun(operation, label, fn, {
        minDurationMs: minRunIndicatorMs,
        isTestOrCodeRun: true,
      }),
    [controller, minRunIndicatorMs]
  );

  const runOperation = useCallback(
    <T>(
      operation: AsyncOperationType,
      label: string,
      fn: (signal: AbortSignal) => Promise<T> | T
    ) =>
      controller.startRun(operation, label, fn, {
        minDurationMs: 0,
        isTestOrCodeRun: false,
      }),
    [controller]
  );

  const cancelAll = useCallback(() => {
    controller.cancelAll();
  }, [controller]);

  return {
    snapshot,
    isBusy: snapshot.active,
    isRunningTestOrCode: snapshot.active && snapshot.isTestOrCodeRun,
    activeOperation: snapshot.operation,
    activeLabel: snapshot.label,
    runTimed,
    runOperation,
    cancelAll,
  };
}
