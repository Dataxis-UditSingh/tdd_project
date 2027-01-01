import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { connectSandboxCluster } from '../../kubernetes/cluster.js';
import { createExecutionRecord, listExecutionRecords, updateExecutionRecord, } from './store/execution.store.js';

export const executionRouter = Router();

executionRouter.get('/sandboxes', async (req, res) => {
  try {
    const rawLimit = req.query.limit ?? '20';
    const rawOffset = req.query.offset ?? '0';

    const limit = Number(rawLimit);
    const offset = Number(rawOffset);

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        error: 'limit must be an integer between 1 and 100.',
      });
    }

    if (
      !Number.isInteger(offset) ||
      offset < 0
    ) {
      return res.status(400).json({
        error: 'offset must be a non-negative integer.',
      });
    }

    const records = await listExecutionRecords();

    const total = records.length;

    const executions = records
      .slice(offset, offset + limit)
      .map(record => ({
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
          exitCode: record.exitCode,
          reason: record.reason,
          message:
            record.reason === 'JOB_CREATION_FAILED'
              ? 'Sandbox execution could not be created.'
              : record.message,
        },
        logsAvailable: record.logsCapturedAt !== null,
        logsCapturedAt: record.logsCapturedAt,
        resourcesCleanedAt: record.resourcesCleanedAt ?? null,
      }));

    return res.status(200).json({
      executions,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + executions.length < total,
      },
    });
  } catch (error) {
    console.error('[Sandbox History] Failed:', error);

    return res.status(500).json({
      error: 'Failed to retrieve sandbox execution history.',
    });
  }
});

const NAMESPACE = 'sandbox-runtime';
const MAX_CODE_BYTES = 16 * 1024;

executionRouter.post('/sandboxes', async (req, res) => {
  let executionId: string | null = null;
  try {
    const { language, code, timeoutSeconds = 30 } = req.body ?? {};

    if (!['python', 'node'].includes(language)) {
      return res.status(400).json({
        error: 'Supported languages are python and node.',
      });
    }

    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({
        error: 'Execution code is required.',
      });
    }

    if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      return res.status(413).json({
        error: 'Code exceeds the 16 KB execution limit.',
      });
    }

    if (
      !Number.isInteger(timeoutSeconds) ||
      timeoutSeconds < 5 ||
      timeoutSeconds > 60
    ) {
      return res.status(400).json({
        error: 'timeoutSeconds must be between 5 and 60.',
      });
    }

    const id = randomUUID();
    executionId = id;

    const jobName = `sandbox-${id}`;

    const image =
      language === 'python'
        ? 'python:3.12-alpine'
        : 'node:22-alpine';

    const command =
      language === 'python'
        ? ['python', '-c', code]
        : ['node', '-e', code];

    const { api } = await connectSandboxCluster();

    const job = {
      apiVersion: 'batch/v1',
      kind: 'Job',
      metadata: {
        name: jobName,
        namespace: NAMESPACE,
        labels: {
          'app.kubernetes.io/name': 'sandbox-execution',
          'app.kubernetes.io/managed-by': 'sandbox-controller',
          'sandbox.execution/id': id,
        },
      },
      spec: {
        backoffLimit: 0,
        activeDeadlineSeconds: timeoutSeconds,
        ttlSecondsAfterFinished: 300,
        template: {
          metadata: {
            labels: {
              'app.kubernetes.io/name': 'sandbox-execution',
              'sandbox.execution/id': id,
            },
          },
          spec: {
            runtimeClassName: 'gvisor',
            serviceAccountName: 'default',
            automountServiceAccountToken: false,
            restartPolicy: 'Never',
            securityContext: {
              runAsNonRoot: true,
              runAsUser: 10001,
              runAsGroup: 10001,
              seccompProfile: {
                type: 'RuntimeDefault',
              },
            },
            containers: [
              {
                name: 'executor',
                image,
                imagePullPolicy: 'IfNotPresent',
                command,
                securityContext: {
                  allowPrivilegeEscalation: false,
                  readOnlyRootFilesystem: true,
                  capabilities: {
                    drop: ['ALL'],
                  },
                },
                resources: {
                  requests: {
                    cpu: '100m',
                    memory: '128Mi',
                    'ephemeral-storage': '128Mi',
                  },
                  limits: {
                    cpu: '500m',
                    memory: '512Mi',
                    'ephemeral-storage': '512Mi',
                  },
                },
              },
            ],
          },
        },
      },
    };

    await createExecutionRecord({
      id,
      jobName,
      namespace: NAMESPACE,
      language,
      timeoutSeconds,
    });

    await api.create(job as never);

    return res.status(202).json({
      id,
      jobName,
      namespace: NAMESPACE,
      language,
      timeoutSeconds,
      status: 'CREATING',
      message: 'Sandbox execution Job submitted.',
    });

  } catch (error) {
    const internalMessage =
      error instanceof Error ? error.message : 'Unknown error';

    console.error(
      '[Sandbox Execution] Job creation failed:',
      error,
    );

    if (executionId) {
      try {
        let resourcesCleanedAt: string | null = null;

        // Verify whether Kubernetes actually created the Job.
        try {
          const { api } = await connectSandboxCluster();

          await api.read({
            apiVersion: 'batch/v1',
            kind: 'Job',
            metadata: {
              name: `sandbox-${executionId}`,
              namespace: NAMESPACE,
            },
          });

          // Job exists. Leave cleanup unconfirmed.
        } catch (readError) {
          const apiError = readError as {
            code?: number;
            statusCode?: number;
            response?: { statusCode?: number };
          };

          const statusCode =
            apiError.code ??
            apiError.statusCode ??
            apiError.response?.statusCode;

          if (statusCode === 404) {
            resourcesCleanedAt = new Date().toISOString();
          } else {
            console.error(
              '[Sandbox Execution] Unable to verify Job cleanup:',
              readError,
            );
          }
        }

        await updateExecutionRecord(executionId, {
          status: 'FAILED',
          completedAt: new Date().toISOString(),
          reason: 'JOB_CREATION_FAILED',
          message: 'Sandbox execution could not be created.',
          resourcesCleanedAt,
        });
      } catch (storeError) {
        console.error(
          '[Sandbox Store] Failed to update execution record:',
          storeError,
        );
      }
    }

    return res.status(500).json({
      error: 'Failed to create sandbox execution.',
    });
  }

});
