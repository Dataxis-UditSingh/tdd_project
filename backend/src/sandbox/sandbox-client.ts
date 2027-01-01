
const DEFAULT_CONTROLLER_URL = 'http://127.0.0.1:4010';
const REQUEST_TIMEOUT_MS = 15_000;

export interface SandboxControllerResponse {
  status: number;
  body: unknown;
}

export class SandboxControllerError extends Error {
  constructor(
    message: string,
    public readonly timedOut = false,
    public readonly configurationError = false,
  ) {
    super(message);
    this.name = 'SandboxControllerError';
  }
}

function getControllerUrl(): string {
  return (
    process.env.SANDBOX_CONTROLLER_URL ??
    DEFAULT_CONTROLLER_URL
  ).replace(/\/+$/, '');
}

export async function requestSandboxController(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<SandboxControllerResponse> {
  const token = process.env.SANDBOX_CONTROLLER_TOKEN;

  // Fail closed: never contact the controller without authentication.
  if (!token?.trim()) {
    throw new SandboxControllerError(
      'Sandbox Controller authentication token is not configured.',
      false,
      true,
    );
  }

  const method = options.method ?? 'GET';

  try {
    const response = await fetch(
      `${getControllerUrl()}${path}`,
      {
        method,
        headers: {
          Accept: 'application/json',
          'X-Sandbox-Token': token,
          ...(options.body !== undefined
            ? { 'Content-Type': 'application/json' }
            : {}),
        },
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );

    const responseText = await response.text();

    let responseBody: unknown;

    try {
      responseBody = responseText
        ? JSON.parse(responseText)
        : {};
    } catch {
      responseBody = {
        error: 'Invalid response from Sandbox Controller.',
      };
    }

    return {
      status: response.status,
      body: responseBody,
    };
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      error.name === 'TimeoutError';

    throw new SandboxControllerError(
      timedOut
        ? 'Sandbox Controller request timed out.'
        : 'Unable to connect to Sandbox Controller.',
      timedOut,
    );
  }
}
