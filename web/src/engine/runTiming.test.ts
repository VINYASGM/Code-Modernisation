import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_RUN_INDICATOR_MS,
  createRunIndicatorController,
  executeWithMinimumDuration,
} from './runTiming.ts';

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('MIN_RUN_INDICATOR_MS defaults to 650ms', () => {
  assert.equal(MIN_RUN_INDICATOR_MS, 650);
});

test('executeWithMinimumDuration pads fast (<5ms) async fn to >= minDurationMs with fake clock', async () => {
  let currentTime = 1000;
  const sleepCalls: number[] = [];

  const result = await executeWithMinimumDuration(
    async (signal) => {
      assert.equal(signal instanceof AbortSignal, true);
      assert.equal(signal.aborted, false);
      currentTime += 3;
      return 'ok-fast';
    },
    {
      minDurationMs: 650,
      now: () => currentTime,
      sleep: async (ms) => {
        sleepCalls.push(ms);
        currentTime += ms;
      },
    }
  );

  assert.equal(result.value, 'ok-fast');
  assert.equal(result.actualDurationMs, 3);
  assert.equal(result.paddedMs, 647);
  assert.equal(result.visibleDurationMs, 650);
  assert.deepEqual(sleepCalls, [647]);
});

test('executeWithMinimumDuration does not over-pad when fn exceeds minDurationMs', async () => {
  let currentTime = 5000;
  const sleepCalls: number[] = [];

  const result = await executeWithMinimumDuration(
    async () => {
      currentTime += 820;
      return { passed: 30 };
    },
    {
      minDurationMs: 650,
      now: () => currentTime,
      sleep: async (ms) => {
        sleepCalls.push(ms);
        currentTime += ms;
      },
    }
  );

  assert.deepEqual(result.value, { passed: 30 });
  assert.equal(result.actualDurationMs, 820);
  assert.equal(result.paddedMs, 0);
  assert.equal(result.visibleDurationMs, 820);
  assert.deepEqual(sleepCalls, []);
});

test('executeWithMinimumDuration enforces real setTimeout minimum duration for fast and slow runs', async () => {
  const fastStart = Date.now();
  const fastResult = await executeWithMinimumDuration(async () => 'fast-real', {
    minDurationMs: 65,
  });
  const fastElapsed = Date.now() - fastStart;

  assert.equal(fastResult.value, 'fast-real');
  assert.equal(fastResult.visibleDurationMs >= 65, true);
  assert.equal(fastResult.paddedMs > 0, true);
  assert.equal(fastElapsed >= 50, true);

  const slowStart = Date.now();
  const slowResult = await executeWithMinimumDuration(
    async () => {
      await new Promise((r) => setTimeout(r, 75));
      return 'slow-real';
    },
    { minDurationMs: 35 }
  );
  const slowElapsed = Date.now() - slowStart;

  assert.equal(slowResult.value, 'slow-real');
  assert.equal(slowResult.paddedMs, 0);
  assert.equal(slowElapsed < 250, true);
});

test('executeWithMinimumDuration still enforces minimum duration when fn throws (fake clock & real timer)', async () => {
  let currentTime = 200;
  const sleepCalls: number[] = [];
  const boom = new Error('Simulated oracle failure');

  await assert.rejects(
    () =>
      executeWithMinimumDuration(
        async () => {
          currentTime += 2;
          throw boom;
        },
        {
          minDurationMs: 650,
          now: () => currentTime,
          sleep: async (ms) => {
            sleepCalls.push(ms);
            currentTime += ms;
          },
        }
      ),
    (err: unknown) => err === boom
  );
  assert.deepEqual(sleepCalls, [648]);

  const realStart = Date.now();
  await assert.rejects(
    () =>
      executeWithMinimumDuration(
        async () => {
          throw new Error('Fast real failure');
        },
        { minDurationMs: 60 }
      ),
    (err: unknown) => err instanceof Error && err.message === 'Fast real failure'
  );
  assert.equal(Date.now() - realStart >= 45, true);
});

test('executeWithMinimumDuration aborts cleanly during sleep without timer leaks', async () => {
  const abortController = new AbortController();
  const start = Date.now();
  const timer = setTimeout(() => abortController.abort(), 15);

  try {
    await assert.rejects(
      () =>
        executeWithMinimumDuration(async () => 'should-cancel-during-pad', {
          minDurationMs: 500,
          signal: abortController.signal,
        }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
  } finally {
    clearTimeout(timer);
  }

  const elapsed = Date.now() - start;
  assert.equal(elapsed < 200, true);

  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(
    () =>
      executeWithMinimumDuration(async () => 'never-completes-pad', {
        minDurationMs: 500,
        signal: preAborted.signal,
      }),
    (err: unknown) => err instanceof Error && err.name === 'AbortError'
  );
});

test('createRunIndicatorController keeps active === true at t < minDurationMs after inner promise resolves, then resets at t >= minDurationMs', async () => {
  let currentTime = 10_000;
  const sleepGate = createDeferred<void>();
  let requestedSleepMs = 0;

  const controller = createRunIndicatorController({
    minDurationMs: 650,
    now: () => currentTime,
    sleep: async (ms) => {
      requestedSleepMs = ms;
      await sleepGate.promise;
      currentTime += ms;
    },
  });

  const observedStates: boolean[] = [];
  const unsubscribe = controller.subscribe(() => {
    observedStates.push(controller.getSnapshot().active);
  });

  assert.equal(controller.getSnapshot().active, false);
  assert.equal(controller.getSnapshot().isTestOrCodeRun, false);
  assert.equal(controller.getSnapshot().operation, null);

  const innerGate = createDeferred<string>();
  const runPromise = controller.startRun(
    'verify',
    'Running Dual Verification...',
    async () => {
      currentTime += 4;
      return innerGate.promise;
    }
  );

  // Immediately active at t=0
  const atStart = controller.getSnapshot();
  assert.equal(atStart.active, true);
  assert.equal(atStart.isTestOrCodeRun, true);
  assert.equal(atStart.operation, 'verify');
  assert.equal(atStart.label, 'Running Dual Verification...');
  assert.equal(atStart.startedAtMs, 10_000);
  assert.equal(atStart.token > 0, true);

  // Resolve the inner promise quickly (< 5ms)
  innerGate.resolve('30/30');
  await new Promise((r) => setTimeout(r, 0));

  // At t < minDurationMs, indicator MUST still be active
  assert.equal(requestedSleepMs, 646);
  assert.equal(controller.getSnapshot().active, true);
  assert.equal(controller.getSnapshot().operation, 'verify');

  // Release padding sleep -> t >= minDurationMs
  sleepGate.resolve();
  const result = await runPromise;

  assert.equal(result.value, '30/30');
  assert.equal(result.visibleDurationMs, 650);
  const atEnd = controller.getSnapshot();
  assert.equal(atEnd.active, false);
  assert.equal(atEnd.isTestOrCodeRun, false);
  assert.equal(atEnd.operation, null);
  assert.equal(atEnd.label, null);
  assert.equal(atEnd.startedAtMs, null);
  assert.deepEqual(observedStates, [true, false]);

  unsubscribe();
});

test('createRunIndicatorController supports isTestOrCodeRun flag and resets snapshot via finally on error', async () => {
  let currentTime = 0;
  const sleepGate = createDeferred<void>();

  const controller = createRunIndicatorController({
    minDurationMs: 650,
    now: () => currentTime,
    sleep: async (ms) => {
      await sleepGate.promise;
      currentTime += ms;
    },
  });

  // Non-test/code operation with isTestOrCodeRun: false & minDurationMs: 0
  const stageRes = await controller.startRun(
    'stage-file',
    'Staging LOANACC.cbl...',
    async () => {
      assert.equal(controller.getSnapshot().active, true);
      assert.equal(controller.getSnapshot().isTestOrCodeRun, false);
      return 'staged';
    },
    { minDurationMs: 0, isTestOrCodeRun: false }
  );
  assert.equal(stageRes.value, 'staged');
  assert.equal(controller.getSnapshot().active, false);

  // Failing code run keeps active until padding ends, then finally resets snapshot
  const failingPromise = controller.startRun('build-check', 'Running cobc -E...', async () => {
    currentTime += 2;
    throw new Error('502 Bad Gateway');
  });

  await new Promise((r) => setTimeout(r, 0));
  assert.equal(controller.getSnapshot().active, true);
  assert.equal(controller.getSnapshot().isTestOrCodeRun, true);

  sleepGate.resolve();
  await assert.rejects(() => failingPromise, /502 Bad Gateway/);

  const afterError = controller.getSnapshot();
  assert.equal(afterError.active, false);
  assert.equal(afterError.isTestOrCodeRun, false);
  assert.equal(afterError.operation, null);
  assert.equal(afterError.label, null);
});

test('createRunIndicatorController aborts superseded runs and cancelAll resets cleanly', async () => {
  const run1Gate = createDeferred<string>();
  const run2Gate = createDeferred<string>();
  const captured: { s1?: AbortSignal; s2?: AbortSignal; s3?: AbortSignal } = {};

  const controller = createRunIndicatorController({
    minDurationMs: 0,
  });

  const p1 = controller.startRun('analyze', 'Analyzing...', async (signal) => {
    captured.s1 = signal;
    return run1Gate.promise;
  });

  const token1 = controller.getSnapshot().token;

  // Start second run while first is still pending -> supersedes run 1
  const p2 = controller.startRun('generate', 'Generating Go...', async (signal) => {
    captured.s2 = signal;
    return run2Gate.promise;
  });

  assert.equal(captured.s1?.aborted, true);
  assert.equal(captured.s2?.aborted, false);
  assert.equal(controller.getSnapshot().operation, 'generate');
  assert.equal(controller.getSnapshot().token > token1, true);

  // Resolve run 1 late; must NOT reset run 2's active snapshot
  run1Gate.resolve('stale-1');
  await p1;
  assert.equal(controller.getSnapshot().active, true);
  assert.equal(controller.getSnapshot().operation, 'generate');

  // Resolve run 2 -> transitions cleanly to idle
  run2Gate.resolve('fresh-2');
  const res2 = await p2;
  assert.equal(res2.value, 'fresh-2');
  assert.equal(controller.getSnapshot().active, false);

  // Test cancelAll() aborts active run and resets snapshot immediately
  const run3Gate = createDeferred<string>();
  const p3 = controller.startRun(
    'verify',
    'Running Dual Verification...',
    async (signal) => {
      captured.s3 = signal;
      return run3Gate.promise;
    },
    { minDurationMs: 500 }
  );

  assert.equal(controller.getSnapshot().active, true);
  controller.cancelAll();

  assert.equal(captured.s3?.aborted, true);
  assert.equal(controller.getSnapshot().active, false);
  assert.equal(controller.getSnapshot().operation, null);
  assert.equal(controller.getSnapshot().label, null);

  run3Gate.resolve('cancelled-after-reset');
  await p3.catch(() => {});
  assert.equal(controller.getSnapshot().active, false);
});
