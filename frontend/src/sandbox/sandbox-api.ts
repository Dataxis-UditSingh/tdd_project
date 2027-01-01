import type {
  CancelSandboxResponse,
  CreateSandboxRequest,
  CreateSandboxResponse,
  SandboxApiErrorResponse,
  SandboxHistoryResponse,
  SandboxLogsResponse,
  SandboxStatusResponse,
} from './sandbox.types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

async function sandboxRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(
    `${API_BASE_URL}/api/sandboxes${path}`,
    {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...options.headers,
      },
    },
  );

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorData = data as SandboxApiErrorResponse | null;

    throw new Error(
      errorData?.message ??
      errorData?.error ??
      `Sandbox API request failed with status ${response.status}.`,
    );
  }

  return data as T;
}

export function createSandbox(
  request: CreateSandboxRequest,
): Promise<CreateSandboxResponse> {
  return sandboxRequest<CreateSandboxResponse>('', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function getSandboxHistory(
  limit = 20,
  offset = 0,
): Promise<SandboxHistoryResponse> {
  return sandboxRequest<SandboxHistoryResponse>(
    `?limit=${limit}&offset=${offset}`,
  );
}

export function getSandboxStatus(
  id: string,
): Promise<SandboxStatusResponse> {
  return sandboxRequest<SandboxStatusResponse>(
    `/${encodeURIComponent(id)}`,
  );
}

export function getSandboxLogs(
  id: string,
): Promise<SandboxLogsResponse> {
  return sandboxRequest<SandboxLogsResponse>(
    `/${encodeURIComponent(id)}/logs`,
  );
}

export function cancelSandbox(
  id: string,
): Promise<CancelSandboxResponse> {
  return sandboxRequest<CancelSandboxResponse>(
    `/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
}