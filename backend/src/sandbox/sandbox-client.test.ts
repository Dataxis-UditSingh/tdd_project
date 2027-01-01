
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { requestSandboxController } from './sandbox-client.js';

describe('Sandbox Controller client authentication', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('should forward the shared authentication token', async () => {
    const testToken = 'test-controller-token-123456789';

    vi.stubEnv('SANDBOX_CONTROLLER_TOKEN', testToken);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          executions: [],
          pagination: {
            total: 0,
            limit: 20,
            offset: 0,
            hasMore: false,
          },
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await requestSandboxController('/api/sandboxes');

    expect(result.status).toBe(200);

    expect(fetchMock).toHaveBeenCalledOnce();

    const requestOptions = fetchMock.mock.calls[0]?.[1];

    const headers = new Headers(requestOptions?.headers);

    expect(headers.get('X-Sandbox-Token')).toBe(testToken);
  });

  it('should forward the token on POST requests too', async () => {
    const testToken = 'test-controller-token-987654321';

    vi.stubEnv('SANDBOX_CONTROLLER_TOKEN', testToken);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ id: 'test-execution-id' }),
        {
          status: 202,
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    await requestSandboxController('/api/sandboxes', {
      method: 'POST',
      body: {
        language: 'python',
        code: 'print("Hello")',
        timeoutSeconds: 30,
      },
    });

    const requestOptions = fetchMock.mock.calls[0]?.[1];

    const headers = new Headers(requestOptions?.headers);

    expect(headers.get('X-Sandbox-Token')).toBe(testToken);
    expect(requestOptions?.method).toBe('POST');
  });


  it('should reject requests when the authentication token is missing', async () => {
    vi.stubEnv('SANDBOX_CONTROLLER_TOKEN', '');

    const fetchMock = vi.fn<typeof fetch>();

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestSandboxController('/api/sandboxes'),
    ).rejects.toMatchObject({
      name: 'SandboxControllerError',
      configurationError: true,
      timedOut: false,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

});
