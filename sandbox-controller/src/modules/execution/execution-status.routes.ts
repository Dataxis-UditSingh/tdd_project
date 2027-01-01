import { getExecutorExitCode } from './execution-result.utils.js';
import { Router } from 'express';
import { connectSandboxCluster } from '../../kubernetes/cluster.js';
import {
  getExecutionRecord,
  updateExecutionRecord,
} from './store/execution.store.js';

export const executionStatusRouter = Router();

const NAMESPACE = 'sandbox-runtime';

function getJobName(id: string): string | null {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    return null;
  }

  return `sandbox-${id}`;
}

executionStatusRouter.get('/sandboxes/:id', async (req, res) => {
  const id = req.params.id;
  const jobName = getJobName(id);

  if (!jobName) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const { api, coreApi } = await connectSandboxCluster();

    const existingRecord = await getExecutionRecord(id);

    if (!existingRecord) {
      return res.status(404).json({
        error: 'Sandbox execution not found.',
      });
    }

    let job: {
      metadata?: {
        creationTimestamp?: string;
        name?: string;
      };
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

    try {
      job = await api.read({
        apiVersion: 'batch/v1',
        kind: 'Job',
        metadata: {
          name: jobName,
          namespace: NAMESPACE,
        },
      }) as typeof job;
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

      if (statusCode !== 404) {
        throw error;
      }

      // Kubernetes TTL may have removed the Job.
      // Return the last persisted execution state.
      const record = await getExecutionRecord(id);

      if (!record) {
        return res.status(404).json({
          error: 'Sandbox execution not found.',
        });
      }

      return res.status(200).json({
        id: record.id,
        jobName: record.jobName,
        namespace: record.namespace,
        language: record.language,
        timeoutSeconds: record.timeoutSeconds,
        status: record.status,
        timestamps: {
          createdAt: record.createdAt,
          startedAt: record.startedAt,
          completedAt: record.completedAt,
        },
        result: {
          succeeded: record.status === 'SUCCEEDED' ? 1 : 0,
          failed: ['FAILED', 'TIMED_OUT'].includes(record.status) ? 1 : 0,
          active: ['RUNNING', 'PENDING', 'CREATING'].includes(record.status) ? 1 : 0,
          reason: record.reason,
          message: record.message,
        },
        logsCapturedAt: record.logsCapturedAt,
        exitCode: record.exitCode,
      });
    }

    const status = job.status ?? {};
    const conditions = status.conditions ?? [];

    const podList = await coreApi.listNamespacedPod({
      namespace: NAMESPACE,
      labelSelector: `sandbox.execution/id=${id}`,
      limit: 10,
    });

    const executorExitCode = getExecutorExitCode(
      podList.items?.[0]?.status?.containerStatuses,
    );

    const persistedExitCode = executorExitCode ?? existingRecord.exitCode;

    const failedCondition = conditions.find(
      condition =>
        condition.type === 'Failed' && condition.status === 'True',
    );

    const completeCondition = conditions.find(
      condition =>
        condition.type === 'Complete' && condition.status === 'True',
    );

    let executionStatus:
      | 'PENDING'
      | 'RUNNING'
      | 'SUCCEEDED'
      | 'FAILED'
      | 'TIMED_OUT'
      | 'CANCELLATION_REQUESTED' = 'PENDING';

    if (failedCondition?.reason === 'DeadlineExceeded') {
      executionStatus = 'TIMED_OUT';
    } else if (failedCondition) {
      executionStatus = 'FAILED';
    } else if (completeCondition || (status.succeeded ?? 0) > 0) {
      executionStatus = 'SUCCEEDED';
    } else if (existingRecord.status === 'CANCELLATION_REQUESTED') {
      // Preserve cancellation intent while Kubernetes removes the Job and Pods.
      executionStatus = 'CANCELLATION_REQUESTED';
    } else if ((status.active ?? 0) > 0) {
      executionStatus = 'RUNNING';
    }

    const createdAt =
      job.metadata?.creationTimestamp ?? new Date().toISOString();

    const startedAt = status.startTime ?? null;

    const completedAt = status.completionTime ??
      (['SUCCEEDED', 'FAILED', 'TIMED_OUT'].includes(executionStatus)
        ? new Date().toISOString()
        : null);

    const latestRecord = await getExecutionRecord(id);

    if (
      latestRecord?.status === 'CANCELLATION_REQUESTED' &&
      executionStatus === 'RUNNING'
    ) {
      executionStatus = 'CANCELLATION_REQUESTED';
    }

    await updateExecutionRecord(id, {
      status: executionStatus,
      startedAt,
      completedAt,
      reason: failedCondition?.reason ?? null,
      message: failedCondition?.message ?? null,
      exitCode: persistedExitCode,
    });

    return res.status(200).json({
      id,
      jobName,
      namespace: NAMESPACE,
      language: existingRecord.language,
      timeoutSeconds: existingRecord.timeoutSeconds,
      status: executionStatus,
      timestamps: {
        createdAt,
        startedAt,
        completedAt,
      },
      result: {
        succeeded: status.succeeded ?? 0,
        failed: status.failed ?? 0,
        active: status.active ?? 0,
        reason: failedCondition?.reason ?? null,
        message: failedCondition?.message ?? null,
      },
      exitCode: persistedExitCode,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error';

    console.error('[Sandbox Status] Failed:', message);

    return res.status(500).json({
      error: 'Unable to retrieve sandbox status.',
    });
  }
});
