import { randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  rename,
  writeFile,
} from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

export type ExecutionStatus =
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

export interface ExecutionRecord {
  id: string;
  jobName: string;
  namespace: string;
  language: 'python' | 'node';
  timeoutSeconds: number;
  status: ExecutionStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  logs: string;
  logsCapturedAt: string | null;
  resourcesCleanedAt: string | null;
  exitCode: number | null;
  reason: string | null;
  message: string | null;
  updatedAt: string;
}

interface ExecutionDatabase {
  version: 1;
  executions: Record<string, ExecutionRecord>;
}

const DATA_DIRECTORY =
  process.env.SANDBOX_DATA_DIR?.trim() ||
  path.join(
    homedir(),
    '.local',
    'share',
    'tdd-sandbox-controller',
  );

const DATABASE_PATH = path.join(
  DATA_DIRECTORY,
  'executions.json',
);

let writeQueue: Promise<void> = Promise.resolve();

const EMPTY_DATABASE: ExecutionDatabase = {
  version: 1,
  executions: {},
};

async function readDatabase(): Promise<ExecutionDatabase> {
  try {
    const content = await readFile(DATABASE_PATH, 'utf8');
    const database = JSON.parse(content) as ExecutionDatabase;

    if (
      database.version !== 1 ||
      !database.executions ||
      typeof database.executions !== 'object'
    ) {
      throw new Error('Invalid execution database format.');
    }

    return database;
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'ENOENT'
    ) {
      return EMPTY_DATABASE;
    }

    throw error;
  }
}

async function writeDatabase(
  database: ExecutionDatabase,
): Promise<void> {
  await mkdir(DATA_DIRECTORY, { recursive: true });

  const temporaryPath = path.join(
    DATA_DIRECTORY,
    `.executions-${randomUUID()}.tmp`,
  );

  try {
    await writeFile(
      temporaryPath,
      JSON.stringify(database, null, 2),
      { encoding: 'utf8', mode: 0o600 },
    );

    await rename(temporaryPath, DATABASE_PATH);
  } catch (error) {
    throw error;
  }
}

async function updateDatabase<T>(
  updater: (database: ExecutionDatabase) => T,
): Promise<T> {
  let result!: T;

  const operation = writeQueue.then(async () => {
    const database = await readDatabase();

    result = updater(database);

    await writeDatabase(database);
  });

  writeQueue = operation.catch(() => undefined);

  await operation;

  return result;
}

export async function createExecutionRecord(
  input: Pick<
    ExecutionRecord,
    | 'id'
    | 'jobName'
    | 'namespace'
    | 'language'
    | 'timeoutSeconds'
  >,
): Promise<ExecutionRecord> {
  const now = new Date().toISOString();

  const record: ExecutionRecord = {
    ...input,
    status: 'CREATING',
    createdAt: now,
    startedAt: null,
    completedAt: null,
    logs: '',
    logsCapturedAt: null,
    resourcesCleanedAt: null,
    exitCode: null,
    reason: null,
    message: null,
    updatedAt: now,
  };

  return updateDatabase(database => {
    if (database.executions[record.id]) {
      throw new Error('Execution record already exists.');
    }

    database.executions[record.id] = record;

    return record;
  });
}

export async function getExecutionRecord(
  id: string,
): Promise<ExecutionRecord | null> {
  await writeQueue;

  const database = await readDatabase();

  return database.executions[id] ?? null;
}

export async function listExecutionRecords(): Promise<
  ExecutionRecord[]
> {
  await writeQueue;

  const database = await readDatabase();

  return Object.values(database.executions).sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt),
  );
}

export async function updateExecutionRecord(
  id: string,
  changes: Partial<
    Omit<ExecutionRecord, 'id' | 'createdAt'>
  >,
): Promise<ExecutionRecord | null> {
  return updateDatabase(database => {
    const existing = database.executions[id];

    if (!existing) {
      return null;
    }

    const updated: ExecutionRecord = {
      ...existing,
      ...changes,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    database.executions[id] = updated;

    return updated;
  });
}

export interface ExecutionRetentionOptions {
  retentionDays: number;
  maxRecords: number;
}

export interface ExecutionRetentionResult {
  deletedCount: number;
  remainingCount: number;
}

const RETENTION_TERMINAL_STATUSES = new Set<ExecutionStatus>([
  'SUCCEEDED',
  'FAILED',
  'TIMED_OUT',
  'CANCELLED',
  'EXPIRED',
]);

export async function pruneExecutionRecords(
  options: ExecutionRetentionOptions,
): Promise<ExecutionRetentionResult> {
  const { retentionDays, maxRecords } = options;

  if (
    !Number.isInteger(retentionDays) ||
    retentionDays < 1 ||
    !Number.isInteger(maxRecords) ||
    maxRecords < 1
  ) {
    throw new Error('Invalid execution retention configuration.');
  }

  return updateDatabase(database => {
    const records = Object.values(database.executions).sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt),
    );

    const expirationTime =
      Date.now() - retentionDays * 24 * 60 * 60 * 1000;

    let deletedCount = 0;

    records.forEach((record, index) => {
      const isTerminal = RETENTION_TERMINAL_STATUSES.has(
        record.status,
      );

      const resourcesAreCleaned =
        Boolean(record.resourcesCleanedAt);

      const isOlderThanRetention =
        new Date(record.createdAt).getTime() < expirationTime;

      const exceedsRecordLimit = index >= maxRecords;

      if (
        isTerminal &&
        resourcesAreCleaned &&
        (isOlderThanRetention || exceedsRecordLimit)
      ) {
        delete database.executions[record.id];
        deletedCount++;
      }
    });

    return {
      deletedCount,
      remainingCount: Object.keys(database.executions).length,
    };
  });
}