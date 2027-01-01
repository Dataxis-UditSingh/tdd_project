
import { Router } from 'express';
import { connectSandboxCluster } from '../../kubernetes/cluster.js';
import {
  getExecutionRecord,
  updateExecutionRecord,
} from './store/execution.store.js';

export const executionLogsRouter = Router();

const NAMESPACE = 'sandbox-runtime';
const MAX_LOG_BYTES = 64 * 1024;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

executionLogsRouter.get('/sandboxes/:id/logs', async (req, res) => {
  const id = req.params.id;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const record = await getExecutionRecord(id);

    if (!record) {
      return res.status(404).json({
        error: 'Sandbox execution not found.',
      });
    }

    const { coreApi } = await connectSandboxCluster();

    const podList = await coreApi.listNamespacedPod({
      namespace: NAMESPACE,
      labelSelector: `sandbox.execution/id=${id}`,
      limit: 10,
    });

    const pod = podList.items?.[0];
    const podName = pod?.metadata?.name;
    const phase = pod?.status?.phase ?? 'Pending';

    if (!podName || phase === 'Pending') {
      if (record.logsCapturedAt || record.logs.length > 0) {
        return res.status(200).json({
          id,
          status: record.status,
          logs: record.logs,
          source: 'persistent-store',
          logsCapturedAt: record.logsCapturedAt,
        });
      }

      if (
        ['SUCCEEDED', 'FAILED', 'TIMED_OUT', 'CANCELLED', 'EXPIRED'].includes(
          record.status,
        )
      ) {
        return res.status(200).json({
          id,
          status: record.status,
          logs: record.logs,
          source: 'persistent-store',
          logsCapturedAt: record.logsCapturedAt,
        });
      }

      return res.status(202).json({
        id,
        status: record.status,
        logs: '',
        message: 'Execution Pod is not available yet.',
      });
    }

    const logs = await coreApi.readNamespacedPodLog({
      name: podName,
      namespace: NAMESPACE,
      container: 'executor',
      follow: false,
      limitBytes: MAX_LOG_BYTES,
    });

    const truncated =
      Buffer.byteLength(logs, 'utf8') >= MAX_LOG_BYTES;

    await updateExecutionRecord(id, {
      logs,
      logsCapturedAt: new Date().toISOString(),
    });

    return res.status(200).json({
      id,
      podName,
      status:
        phase === 'Succeeded'
          ? 'SUCCEEDED'
          : phase === 'Failed'
            ? 'FAILED'
            : 'RUNNING',
      logs,
      source: 'kubernetes',
      truncated,
      maxBytes: MAX_LOG_BYTES,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error';

    console.error('[Sandbox Logs] Retrieval failed:', message);

    return res.status(500).json({
      error: 'Unable to retrieve sandbox logs.',
    });
  }
});
