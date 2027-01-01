import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createSandbox,
  getSandboxHistory,
  getSandboxStatus,
  getSandboxLogs,
  cancelSandbox,
} from './sandbox-api';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Sandbox API', () => {
  it('creates a Python sandbox execution', async () => {
    const response = {
      id: '12345678-1234-1234-1234-123456789012',
      jobName: 'sandbox-test',
      namespace: 'sandbox-runtime',
      language: 'python',
      timeoutSeconds: 30,
      status: 'CREATING',
      message: 'Sandbox execution Job submitted.',
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      createSandbox({
        language: 'python',
        code: 'print("Hello")',
        timeoutSeconds: 30,
      }),
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/sandboxes'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          language: 'python',
          code: 'print("Hello")',
          timeoutSeconds: 30,
        }),
      }),
    );
  });

  it('retrieves sandbox execution history', async () => {
    const response = {
      executions: [],
      pagination: {
        total: 0,
        limit: 20,
        offset: 0,
        hasMore: false,
      },
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(getSandboxHistory()).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('?limit=20&offset=0'),
      expect.any(Object),
    );
  });

  it('retrieves execution status', async () => {
    const response = {
      id: '12345678-1234-1234-1234-123456789012',
      jobName: 'sandbox-test',
      namespace: 'sandbox-runtime',
      status: 'RUNNING',
      timestamps: {
        createdAt: '2027-01-01T00:00:00.000Z',
        startedAt: null,
        completedAt: null,
      },
      result: {
        active: 1,
      },
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      getSandboxStatus(response.id),
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/api/sandboxes/${response.id}`),
      expect.any(Object),
    );
  });

  it('retrieves execution logs', async () => {
    const response = {
      id: '12345678-1234-1234-1234-123456789012',
      status: 'SUCCEEDED',
      logs: 'Hello from sandbox',
      source: 'persistent-store',
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      getSandboxLogs(response.id),
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/api/sandboxes/${response.id}/logs`),
      expect.any(Object),
    );
  });

  it('cancels an execution', async () => {
    const response = {
      id: '12345678-1234-1234-1234-123456789012',
      status: 'CANCELLATION_REQUESTED',
      message: 'Sandbox execution cancellation requested.',
    };

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => response,
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      cancelSandbox(response.id),
    ).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/api/sandboxes/${response.id}`),
      expect.objectContaining({
        method: 'DELETE',
      }),
    );
  });

  it('throws a meaningful error when API request fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({
        error: 'SANDBOX_CONTROLLER_MISCONFIGURED',
        message: 'Sandbox Controller authentication is unavailable.',
      }),
    });

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      getSandboxHistory(),
    ).rejects.toThrow(
      'Sandbox Controller authentication is unavailable.',
    );
  });
});