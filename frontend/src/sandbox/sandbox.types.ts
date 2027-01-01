export type SandboxLanguage = 'python' | 'node';

export type SandboxStatus =
  | 'CREATING'
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'TIMED_OUT'
  | 'CANCELLED'
  | 'CANCELLATION_REQUESTED'
  | 'CLEANING'
  | 'EXPIRED';

export interface CreateSandboxRequest {
  language: SandboxLanguage;
  code: string;
  timeoutSeconds: number;
}

export interface CreateSandboxResponse {
  id: string;
  jobName: string;
  namespace: string;
  language: SandboxLanguage;
  timeoutSeconds: number;
  status: SandboxStatus;
  message: string;
}

export interface SandboxTimestamps {
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface SandboxResult {
  succeeded?: number;
  failed?: number;
  active?: number;
  exitCode?: number | null;
  reason?: string | null;
  message?: string | null;
}

export interface SandboxExecution {
  id: string;
  jobName: string;
  namespace: string;
  language: SandboxLanguage;
  timeoutSeconds: number;
  status: SandboxStatus;
  timestamps: SandboxTimestamps;
  result: SandboxResult;
  logsAvailable: boolean;
  logsCapturedAt: string | null;
  resourcesCleanedAt: string | null;
}

export interface SandboxHistoryResponse {
  executions: SandboxExecution[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export interface SandboxStatusResponse {
  id: string;
  jobName: string;
  namespace: string;
  language?: SandboxLanguage;
  timeoutSeconds?: number;
  status: SandboxStatus;
  timestamps: SandboxTimestamps;
  result: SandboxResult;
  logsCapturedAt?: string | null;
  exitCode?: number | null;
}

export interface SandboxLogsResponse {
  id: string;
  status: SandboxStatus;
  logs: string;
  source?: 'kubernetes' | 'persistent-store';
  podName?: string;
  logsCapturedAt?: string | null;
  truncated?: boolean;
  maxBytes?: number;
  message?: string;
}

export interface CancelSandboxResponse {
  id: string;
  status: SandboxStatus;
  message: string;
}

export interface SandboxApiErrorResponse {
  error?: string;
  message?: string;
}