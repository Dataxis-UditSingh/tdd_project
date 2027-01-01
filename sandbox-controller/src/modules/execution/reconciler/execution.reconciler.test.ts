import { describe, expect, it, vi } from 'vitest';
import {
  areExecutionPodsRemoved,
  getMissingJobRecordChanges,
  isOrphanedSandboxJob,
} from './execution.reconciler.js';

import type { ExecutionRecord } from '../store/execution.store.js';
const NOW = Date.parse('2027-01-01T12:00:00Z');

const EXECUTION_ID = '12345678-1234-1234-1234-123456789012';

function createJob(overrides: {
  name?: string;
  executionId?: string;
  managedBy?: string;
  appName?: string;
  creationTimestamp?: Date | string;
} = {}) {
  return {
    metadata: {
      name: overrides.name ?? `sandbox-${EXECUTION_ID}`,
      labels: {
        'sandbox.execution/id':
          overrides.executionId ?? EXECUTION_ID,
        'app.kubernetes.io/managed-by':
          overrides.managedBy ?? 'sandbox-controller',
        'app.kubernetes.io/name':
          overrides.appName ?? 'sandbox-execution',
      },
      creationTimestamp:
        overrides.creationTimestamp ??
        new Date(NOW - 11 * 60 * 1000),
    },
  };
}

describe('Sandbox orphan Job detection', () => {
  it('identifies an old, correctly managed orphan Job', () => {
    const job = createJob();

    expect(
      isOrphanedSandboxJob(job, new Set(), NOW),
    ).toBe(true);
  });

  it('preserves a Job whose execution ID exists in the store', () => {
    const job = createJob();

    expect(
      isOrphanedSandboxJob(
        job,
        new Set([EXECUTION_ID]),
        NOW,
      ),
    ).toBe(false);
  });

  it('rejects a Job managed by another component', () => {
    const job = createJob({
      managedBy: 'another-controller',
    });

    expect(
      isOrphanedSandboxJob(job, new Set(), NOW),
    ).toBe(false);
  });

  it('rejects an invalid execution UUID', () => {
    const job = createJob({
      executionId: 'invalid-id',
    });

    expect(
      isOrphanedSandboxJob(job, new Set(), NOW),
    ).toBe(false);
  });

  it('rejects a Job whose name does not match its execution ID', () => {
    const job = createJob({
      name: 'sandbox-unrelated-job',
    });

    expect(
      isOrphanedSandboxJob(job, new Set(), NOW),
    ).toBe(false);
  });

  it('preserves a Job younger than the orphan age threshold', () => {
    const job = createJob({
      creationTimestamp: new Date(NOW - 2 * 60 * 1000),
    });

    expect(
      isOrphanedSandboxJob(job, new Set(), NOW),
    ).toBe(false);
  });
});

describe('Sandbox Kubernetes resource cleanup verification', () => {
  it('confirms cleanup when no execution Pods remain', async () => {
    const coreApi = {
      listNamespacedPod: vi.fn().mockResolvedValue({
        items: [],
      }),
    };

    const result = await areExecutionPodsRemoved(
      coreApi as never,
      EXECUTION_ID,
    );

    expect(result).toBe(true);
    expect(coreApi.listNamespacedPod).toHaveBeenCalledWith({
      namespace: 'sandbox-runtime',
      labelSelector: `sandbox.execution/id=${EXECUTION_ID}`,
      limit: 10,
    });
  });

  it('does not confirm cleanup when execution Pods remain', async () => {
    const coreApi = {
      listNamespacedPod: vi.fn().mockResolvedValue({
        items: [
          {
            metadata: {
              name: 'sandbox-test-pod',
            },
          },
        ],
      }),
    };

    const result = await areExecutionPodsRemoved(
      coreApi as never,
      EXECUTION_ID,
    );

    expect(result).toBe(false);
  });

  it('propagates Kubernetes API errors instead of confirming cleanup', async () => {
    const coreApi = {
      listNamespacedPod: vi.fn().mockRejectedValue(
        new Error('Kubernetes API unavailable'),
      ),
    };

    await expect(
      areExecutionPodsRemoved(
        coreApi as never,
        EXECUTION_ID,
      ),
    ).rejects.toThrow('Kubernetes API unavailable');
  });
});

const FIXED_TIMESTAMP = '2027-01-01T12:00:00.000Z';

function createExecutionRecord(
  status: ExecutionRecord['status'],
  overrides: Partial<ExecutionRecord> = {},
): ExecutionRecord {
  return {
    id: EXECUTION_ID,
    jobName: `sandbox-${EXECUTION_ID}`,
    namespace: 'sandbox-runtime',
    language: 'python',
    timeoutSeconds: 60,
    status,
    createdAt: '2027-01-01T11:00:00.000Z',
    startedAt: '2027-01-01T11:00:01.000Z',
    completedAt: null,
    logs: '',
    logsCapturedAt: null,
    resourcesCleanedAt: null,
    exitCode: null,
    reason: null,
    message: null,
    updatedAt: '2027-01-01T11:00:01.000Z',
    ...overrides,
  };
}

describe('Missing sandbox Job reconciliation', () => {
  it('marks a RUNNING execution as FAILED when its Job and Pods are gone', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('RUNNING'),
      true,
      FIXED_TIMESTAMP,
    );

    expect(result).toEqual({
      status: 'FAILED',
      completedAt: FIXED_TIMESTAMP,
      reason: 'JOB_NOT_FOUND',
      message:
        'Sandbox execution Job disappeared before a terminal result was recorded.',
      resourcesCleanedAt: FIXED_TIMESTAMP,
    });
  });

  it('marks a PENDING execution as FAILED when its Job disappears', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('PENDING'),
      true,
      FIXED_TIMESTAMP,
    );

    expect(result?.status).toBe('FAILED');
    expect(result?.reason).toBe('JOB_NOT_FOUND');
  });

  it('marks a CREATING execution as FAILED when its Job disappears', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('CREATING'),
      true,
      FIXED_TIMESTAMP,
    );

    expect(result?.status).toBe('FAILED');
    expect(result?.reason).toBe('JOB_NOT_FOUND');
  });

  it('preserves cancellation and marks the execution CANCELLED', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('CANCELLATION_REQUESTED'),
      true,
      FIXED_TIMESTAMP,
    );

    expect(result).toEqual({
      status: 'CANCELLED',
      completedAt: FIXED_TIMESTAMP,
      reason: 'USER_CANCELLED',
      message:
        'Execution cancelled and Kubernetes resources removed.',
      resourcesCleanedAt: FIXED_TIMESTAMP,
    });
  });

  it.each(['SUCCEEDED', 'FAILED', 'TIMED_OUT'] as const)(
    'preserves the %s terminal status',
    status => {
      const result = getMissingJobRecordChanges(
        createExecutionRecord(status),
        true,
        FIXED_TIMESTAMP,
      );

      expect(result).toEqual({
        resourcesCleanedAt: FIXED_TIMESTAMP,
      });
    },
  );

  it('does not update an already-cleaned terminal execution', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('SUCCEEDED', {
        resourcesCleanedAt: FIXED_TIMESTAMP,
      }),
      true,
      FIXED_TIMESTAMP,
    );

    expect(result).toBeNull();
  });

  it('does not update records while Kubernetes Pods remain', () => {
    const result = getMissingJobRecordChanges(
      createExecutionRecord('RUNNING'),
      false,
      FIXED_TIMESTAMP,
    );

    expect(result).toBeNull();
  });
});