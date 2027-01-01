
import { connectSandboxCluster } from '../../../kubernetes/cluster.js';
import {
  listExecutionRecords,
  updateExecutionRecord,
  pruneExecutionRecords,
  type ExecutionRecord,
} from '../store/execution.store.js';
import { getExecutorExitCode } from '../execution-result.utils.js';

const NAMESPACE = 'sandbox-runtime';
const MAX_LOG_BYTES = 64 * 1024;
const RECONCILE_INTERVAL_MS = 5_000;

const ORPHAN_JOB_MIN_AGE_MS = 10 * 60 * 1000;
const MAX_ORPHAN_JOB_SCAN = 100;

const SANDBOX_JOB_LABEL =
  'app.kubernetes.io/managed-by=sandbox-controller';

const EXECUTION_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RETENTION_INTERVAL_MS = 60 * 60 * 1000;

function readPositiveInteger(
  name: string,
  fallback: number,
): number {
  const rawValue = process.env[name];

  if (!rawValue) {
    return fallback;
  }

  const value = Number(rawValue);

  if (!Number.isSafeInteger(value) || value < 1) {
    console.warn(
      `[Sandbox Retention] Invalid ${name}. Using default ${fallback}.`,
    );

    return fallback;
  }

  return value;
}

const RETENTION_DAYS = readPositiveInteger(
  'SANDBOX_RETENTION_DAYS',
  7,
);

const MAX_EXECUTION_RECORDS = readPositiveInteger(
  'SANDBOX_MAX_EXECUTION_RECORDS',
  1000,
);

const ACTIVE_STATUSES = new Set([
  'CREATING',
  'PENDING',
  'RUNNING',
  'CANCELLATION_REQUESTED',
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
]);

const TERMINAL_STATUSES = new Set([
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
]);

let interval: ReturnType<typeof setInterval> | undefined;
let retentionInterval: ReturnType<typeof setInterval> | undefined;

let running = false;
let retentionRunning = false;
let stopped = false;

export async function areExecutionPodsRemoved(
  coreApi: Awaited<
    ReturnType<typeof connectSandboxCluster>
  >['coreApi'],
  executionId: string,
): Promise<boolean> {
  const podList = await coreApi.listNamespacedPod({
    namespace: NAMESPACE,
    labelSelector: `sandbox.execution/id=${executionId}`,
    limit: 10,
  });

  return (podList.items?.length ?? 0) === 0;
}

export function getMissingJobRecordChanges(
  record: ExecutionRecord,
  resourcesRemoved: boolean,
  timestamp: string = new Date().toISOString(),
): Partial<ExecutionRecord> | null {
  if (!resourcesRemoved) {
    return null;
  }

  if (record.status === 'CANCELLATION_REQUESTED') {
    return {
      status: 'CANCELLED',
      completedAt: timestamp,
      reason: 'USER_CANCELLED',
      message: 'Execution cancelled and Kubernetes resources removed.',
      resourcesCleanedAt: timestamp,
    };
  }

  if (TERMINAL_STATUSES.has(record.status)) {
    if (record.resourcesCleanedAt) {
      return null;
    }

    return {
      resourcesCleanedAt: timestamp,
    };
  }

  if (ACTIVE_STATUSES.has(record.status)) {
    return {
      status: 'FAILED',
      completedAt: timestamp,
      reason: 'JOB_NOT_FOUND',
      message: 'Sandbox execution Job disappeared before a terminal result was recorded.',
      resourcesCleanedAt: timestamp,
    };
  }

  return null;
}

async function reconcileExecution(
  record: ExecutionRecord,
  api: Awaited<ReturnType<typeof connectSandboxCluster>>['api'],
  coreApi: Awaited<ReturnType<typeof connectSandboxCluster>>['coreApi'],
  batchApi: Awaited<ReturnType<typeof connectSandboxCluster>>['batchApi'],
): Promise<void> {
  const job = await api.read({
    apiVersion: 'batch/v1',
    kind: 'Job',
    metadata: {
      name: record.jobName,
      namespace: NAMESPACE,
    },
  }) as {
    status?: {
      active?: number;
      succeeded?: number;
      failed?: number;
      startTime?: string;
      completionTime?: string;
      conditions?: Array<{
        type?: string;
        status?: string;
        reason?: string;
        message?: string;
      }>;
    };
  };

  const status = job.status ?? {};
  const conditions = status.conditions ?? [];

  const failedCondition = conditions.find(
    condition =>
      condition.type === 'Failed' && condition.status === 'True',
  );

  const completeCondition = conditions.find(
    condition =>
      condition.type === 'Complete' && condition.status === 'True',
  );

  let executionStatus: ExecutionRecord['status'] = 'PENDING';

  if (record.status === 'CANCELLATION_REQUESTED') {
    executionStatus = 'CANCELLATION_REQUESTED';
  } else if (failedCondition?.reason === 'DeadlineExceeded') {
    executionStatus = 'TIMED_OUT';
  } else if (failedCondition) {
    executionStatus = 'FAILED';
  } else if (completeCondition || (status.succeeded ?? 0) > 0) {
    executionStatus = 'SUCCEEDED';
  } else if ((status.active ?? 0) > 0) {
    executionStatus = 'RUNNING';
  }

  const podList = await coreApi.listNamespacedPod({
    namespace: NAMESPACE,
    labelSelector: `sandbox.execution/id=${record.id}`,
    limit: 10,
  });

  const pod = podList.items?.[0];
  const podName = pod?.metadata?.name;
  const podPhase = pod?.status?.phase;

  const executorExitCode = getExecutorExitCode(
    pod?.status?.containerStatuses,
  );

  let logs = record.logs;
  let logsCapturedAt = record.logsCapturedAt;

  if (!logsCapturedAt && podName && podPhase !== 'Pending') {
    try {
      const currentLogs = await coreApi.readNamespacedPodLog({
        name: podName,
        namespace: NAMESPACE,
        container: 'executor',
        follow: false,
        limitBytes: MAX_LOG_BYTES,
      });

      logs = currentLogs;
      logsCapturedAt = new Date().toISOString();
    } catch (error) {
      console.warn(
        `[Sandbox Reconciler] Log capture pending for ${record.id}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  const completed = TERMINAL_STATUSES.has(executionStatus);

  const updated = await updateExecutionRecord(record.id, {
    status: executionStatus,
    exitCode: executorExitCode ?? record.exitCode,
    startedAt: status.startTime ?? record.startedAt,
    completedAt:
      status.completionTime ??
      (completed ? record.completedAt ?? new Date().toISOString() : record.completedAt),
    logs,
    logsCapturedAt,
    reason: failedCondition?.reason ?? record.reason,
    message: failedCondition?.message ?? record.message,
  });

  // Never delete execution resources until terminal logs are persisted.
  if (
    completed &&
    logsCapturedAt &&
    updated &&
    !updated.resourcesCleanedAt
  ) {
    await batchApi.deleteNamespacedJob({
      name: record.jobName,
      namespace: NAMESPACE,
      body: {
        propagationPolicy: 'Foreground',
        gracePeriodSeconds: 0,
      },
    });

    console.log(
      `[Sandbox Reconciler] Kubernetes cleanup requested for ${record.id}.`,
    );
  }
}

export function isOrphanedSandboxJob(
  job: {
    metadata?: {
      name?: string;
      labels?: Record<string, string | undefined>;
      creationTimestamp?: Date | string;
    };
  },
  knownExecutionIds: ReadonlySet<string>,
  now: number = Date.now(),
): boolean {
  const metadata = job.metadata;

  const jobName = metadata?.name;
  const labels = metadata?.labels;
  const executionId = labels?.['sandbox.execution/id'];
  const creationTimestamp = metadata?.creationTimestamp;

  if (
    !jobName ||
    !executionId ||
    !creationTimestamp
  ) {
    return false;
  }

  if (
    labels?.['app.kubernetes.io/managed-by'] !==
    'sandbox-controller' ||
    labels?.['app.kubernetes.io/name'] !==
    'sandbox-execution' ||
    !EXECUTION_UUID_REGEX.test(executionId) ||
    jobName !== `sandbox-${executionId}`
  ) {
    return false;
  }

  if (knownExecutionIds.has(executionId)) {
    return false;
  }

  const createdAt =
    creationTimestamp instanceof Date
      ? creationTimestamp.getTime()
      : new Date(creationTimestamp).getTime();

  if (!Number.isFinite(createdAt)) {
    return false;
  }

  return now - createdAt >= ORPHAN_JOB_MIN_AGE_MS;
}

async function reconcileOrphanedJobs(
  batchApi: Awaited<
    ReturnType<typeof connectSandboxCluster>
  >['batchApi'],
): Promise<void> {
  try {
    // List only Jobs owned by this Sandbox Controller.
    const jobList = await batchApi.listNamespacedJob({
      namespace: NAMESPACE,
      labelSelector: SANDBOX_JOB_LABEL,
      limit: MAX_ORPHAN_JOB_SCAN,
    });

    // Read the latest records, not a potentially stale snapshot.
    const records = await listExecutionRecords();

    const knownExecutionIds = new Set(
      records.map(record => record.id),
    );

    const now = Date.now();

    for (const job of jobList.items ?? []) {
      const jobName = job.metadata?.name;

      if (!isOrphanedSandboxJob(job, knownExecutionIds, now)) {
        continue;
      }

      try {
        await batchApi.deleteNamespacedJob({
          name: jobName!,
          namespace: NAMESPACE,
          body: {
            propagationPolicy: 'Foreground',
            gracePeriodSeconds: 0,
          },
        });

        console.warn(
          `[Sandbox Orphan Recovery] Deleted orphaned Job ${jobName}.`,
        );
      } catch (error) {
        const apiError = error as {
          code?: number;
          statusCode?: number;
          response?: {
            statusCode?: number;
          };
        };

        const statusCode =
          apiError.code ??
          apiError.statusCode ??
          apiError.response?.statusCode;

        if (statusCode === 404) {
          continue;
        }

        console.error(
          `[Sandbox Orphan Recovery] Failed to delete ${jobName}:`,
          error,
        );
      }
    }
  } catch (error) {
    console.error(
      '[Sandbox Orphan Recovery] Scan failed:',
      error,
    );
  }
}

async function reconcileOnce(): Promise<void> {
  if (running || stopped) {
    return;
  }

  running = true;

  try {
    const records = await listExecutionRecords();

    const activeRecords = records.filter(record => {
      if (TERMINAL_STATUSES.has(record.status)) {
        return !record.logsCapturedAt || !record.resourcesCleanedAt;
      }

      return ACTIVE_STATUSES.has(record.status);
    });

    const { api, coreApi, batchApi } =
      await connectSandboxCluster();

    for (const record of activeRecords) {
      try {
        await reconcileExecution(
          record,
          api,
          coreApi,
          batchApi,
        );
      } catch (error) {
        const apiError = error as {
          code?: number;
          statusCode?: number;
          response?: { statusCode?: number };
        };

        const statusCode =
          apiError.code ??
          apiError.statusCode ??
          apiError.response?.statusCode;

        if (statusCode === 404) {
          try {
            const resourcesRemoved =
              await areExecutionPodsRemoved(coreApi, record.id);

            if (!resourcesRemoved) {
              console.warn(
                `[Sandbox Reconciler] Job is absent but Pods remain for ${record.id}. Waiting for cleanup.`,
              );

              continue;
            }

            const cleanupTimestamp = new Date().toISOString();

            const changes = getMissingJobRecordChanges(
              record,
              resourcesRemoved,
              cleanupTimestamp,
            );

            if (changes) {
              await updateExecutionRecord(record.id, changes);

              if (changes.status === 'CANCELLED') {
                console.log(
                  `[Sandbox Reconciler] Cancellation and cleanup confirmed for ${record.id}.`,
                );
              } else if (changes.status === 'FAILED') {
                console.warn(
                  `[Sandbox Reconciler] Missing Job marked as FAILED for ${record.id}.`,
                );
              } else if (changes.resourcesCleanedAt) {
                console.log(
                  `[Sandbox Reconciler] Kubernetes resource cleanup confirmed for ${record.id}.`,
                );
              }
            }
          } catch (cleanupError) {
            console.error(
              `[Sandbox Reconciler] Could not verify resource cleanup for ${record.id}:`,
              cleanupError,
            );
          }

          continue;
        }

        console.error(
          `[Sandbox Reconciler] Failed for ${record.id}:`,
          error,
        );
      }
    }
    await reconcileOrphanedJobs(batchApi);
  } catch (error) {
    console.error('[Sandbox Reconciler] Cycle failed:', error);
  } finally {
    running = false;
  }
}

async function runRetentionSweep(): Promise<void> {
  if (retentionRunning || stopped) {
    return;
  }

  retentionRunning = true;

  try {
    const result = await pruneExecutionRecords({
      retentionDays: RETENTION_DAYS,
      maxRecords: MAX_EXECUTION_RECORDS,
    });

    if (result.deletedCount > 0) {
      console.log(
        `[Sandbox Retention] Deleted ${result.deletedCount} expired records. ` +
        `${result.remainingCount} records remaining.`,
      );
    }
  } catch (error) {
    console.error(
      '[Sandbox Retention] Cleanup failed:',
      error,
    );
  } finally {
    retentionRunning = false;
  }
}

export function startExecutionReconciler(): void {
  if (interval) {
    return;
  }

  stopped = false;

  console.log('[Sandbox Reconciler] Starting lifecycle reconciliation.');

  console.log(
    `[Sandbox Retention] Configured: ${RETENTION_DAYS} days, ` +
    `maximum ${MAX_EXECUTION_RECORDS} records.`,
  );

  void reconcileOnce();

  interval = setInterval(() => {
    void reconcileOnce();
  }, RECONCILE_INTERVAL_MS);

  void runRetentionSweep();

  retentionInterval = setInterval(() => {
    void runRetentionSweep();
  }, RETENTION_INTERVAL_MS);
}

export async function stopExecutionReconciler(): Promise<void> {
  stopped = true;

  if (interval) {
    clearInterval(interval);
    interval = undefined;
  }

  if (retentionInterval) {
    clearInterval(retentionInterval);
    retentionInterval = undefined;
  }

  while (running || retentionRunning) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log('[Sandbox Reconciler] Stopped.');
}
