
import { Router } from 'express';
import { connectSandboxCluster } from '../../kubernetes/cluster.js';
import {
  getExecutionRecord,
  updateExecutionRecord,
} from './store/execution.store.js';

export const executionCancelRouter = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TERMINAL_STATUSES = new Set([
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
  'CANCELLED',
  'EXPIRED',
]);

executionCancelRouter.delete('/sandboxes/:id', async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const record = await getExecutionRecord(id);

    if (!record) {
      return res.status(404).json({
        id,
        error: 'Sandbox execution not found.',
      });
    }

    // Idempotent cancellation: already cancelled.
    if (record.status === 'CANCELLED') {
      return res.status(200).json({
        id,
        status: 'CANCELLED',
        message: 'Execution was already cancelled.',
      });
    }

    // Cancellation is already being processed.
    if (record.status === 'CANCELLATION_REQUESTED') {
      return res.status(202).json({
        id,
        status: 'CANCELLATION_REQUESTED',
        message: 'Sandbox execution cancellation is already in progress.',
      });
    }

    // Never cancel a terminal execution.
    if (TERMINAL_STATUSES.has(record.status)) {
      return res.status(409).json({
        id,
        status: record.status,
        error: 'Execution has already reached a terminal state.',
      });
    }

    const { api, batchApi } = await connectSandboxCluster();

    let job: {
      status?: {
        conditions?: Array<{
          type?: string;
          status?: string;
          reason?: string;
          message?: string;
        }>;
      };
      metadata?: {
        deletionTimestamp?: string;
      };
    };

    try {
      job = await api.read({
        apiVersion: 'batch/v1',
        kind: 'Job',
        metadata: {
          name: record.jobName,
          namespace: record.namespace,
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

      if (statusCode === 404) {
        return res.status(404).json({
          id,
          error: 'Execution Job was not found.',
        });
      }

      throw error;
    }

    const conditions = job.status?.conditions ?? [];

    const completeCondition = conditions.find(
      condition =>
        condition.type === 'Complete' &&
        condition.status === 'True',
    );

    const failedCondition = conditions.find(
      condition =>
        condition.type === 'Failed' &&
        condition.status === 'True',
    );

    if (completeCondition || failedCondition) {
      const terminalStatus =
        failedCondition?.reason === 'DeadlineExceeded'
          ? 'TIMED_OUT'
          : failedCondition
            ? 'FAILED'
            : 'SUCCEEDED';

      await updateExecutionRecord(id, {
        status: terminalStatus,
        completedAt: new Date().toISOString(),
        reason: failedCondition?.reason ?? null,
        message: failedCondition?.message ?? null,
      });

      return res.status(409).json({
        id,
        status: terminalStatus,
        error: 'Execution has already reached a terminal state.',
      });
    }

    // Persist cancellation intent before deleting Kubernetes resources.
    await updateExecutionRecord(id, {
      status: 'CANCELLATION_REQUESTED',
      reason: 'USER_CANCELLED',
      message: 'User requested execution cancellation.',
    });

    try {
      if (!job.metadata?.deletionTimestamp) {
        await batchApi.deleteNamespacedJob({
          name: record.jobName,
          namespace: record.namespace,
          propagationPolicy: 'Foreground',
          gracePeriodSeconds: 0,
        });
      }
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
        await updateExecutionRecord(id, {
          status: 'CANCELLED',
          completedAt: new Date().toISOString(),
          resourcesCleanedAt: new Date().toISOString(),
          reason: 'USER_CANCELLED',
          message: 'Execution resources were already removed.',
        });

        return res.status(200).json({
          id,
          status: 'CANCELLED',
          message: 'Execution resources were already removed.',
        });
      }

      // Restore previous state if the deletion request failed.
      await updateExecutionRecord(id, {
        status: record.status,
        reason: record.reason,
        message: record.message,
      });

      throw error;
    }

    return res.status(202).json({
      id,
      jobName: record.jobName,
      namespace: record.namespace,
      status: 'CANCELLATION_REQUESTED',
      message: 'Sandbox execution cancellation requested.',
    });
  } catch (error) {
    console.error('[Sandbox Cancellation] Failed:', error);

    return res.status(500).json({
      error: 'Unable to cancel sandbox execution.',
    });
  }
});
