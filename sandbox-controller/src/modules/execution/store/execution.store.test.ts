
import { randomUUID } from 'node:crypto';
import {
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let temporaryDirectory: string;
let previousDataDirectory: string | undefined;

let store: typeof import('./execution.store.js');

async function createRecord(
  status: import('./execution.store.js').ExecutionStatus,
  resourcesCleanedAt: string | null = new Date().toISOString(),
): Promise<string> {
  const id = randomUUID();

  await store.createExecutionRecord({
    id,
    jobName: `sandbox-${id}`,
    namespace: 'sandbox-runtime',
    language: 'python',
    timeoutSeconds: 30,
  });

  await store.updateExecutionRecord(id, {
    status,
    completedAt: new Date().toISOString(),
    resourcesCleanedAt,
  });

  return id;
}

async function setCreatedAt(
  id: string,
  createdAt: string,
): Promise<void> {
  const databasePath = path.join(
    temporaryDirectory,
    'executions.json',
  );

  const database = JSON.parse(
    await readFile(databasePath, 'utf8'),
  );

  database.executions[id].createdAt = createdAt;

  await writeFile(
    databasePath,
    JSON.stringify(database, null, 2),
    'utf8',
  );
}

describe('Execution retention', () => {
  beforeEach(async () => {
    previousDataDirectory = process.env.SANDBOX_DATA_DIR;

    temporaryDirectory = await mkdtemp(
      path.join(tmpdir(), 'sandbox-retention-test-'),
    );

    process.env.SANDBOX_DATA_DIR = temporaryDirectory;

    vi.resetModules();

    store = await import('./execution.store.js');
  });

  afterEach(async () => {
    if (previousDataDirectory === undefined) {
      delete process.env.SANDBOX_DATA_DIR;
    } else {
      process.env.SANDBOX_DATA_DIR = previousDataDirectory;
    }

    await rm(temporaryDirectory, {
      recursive: true,
      force: true,
    });
  });

  it('deletes old completed records with confirmed cleanup', async () => {
    const id = await createRecord('SUCCEEDED');

    const oldDate = new Date(
      Date.now() - 10 * 24 * 60 * 60 * 1000,
    ).toISOString();

    await setCreatedAt(id, oldDate);

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 1000,
    });

    expect(result.deletedCount).toBe(1);
    expect(await store.getExecutionRecord(id)).toBeNull();
  });

  it('preserves recent completed records', async () => {
    const id = await createRecord('SUCCEEDED');

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 1000,
    });

    expect(result.deletedCount).toBe(0);
    expect(await store.getExecutionRecord(id)).not.toBeNull();
  });

  it('never deletes active executions', async () => {
    const id = await createRecord('RUNNING');

    await setCreatedAt(
      id,
      new Date(Date.now() - 10 * 86400000).toISOString(),
    );

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 1,
    });

    expect(result.deletedCount).toBe(0);
    expect(await store.getExecutionRecord(id)).not.toBeNull();
  });

  it('preserves terminal records without confirmed resource cleanup', async () => {
    const id = await createRecord('SUCCEEDED', null);

    await setCreatedAt(
      id,
      new Date(Date.now() - 10 * 86400000).toISOString(),
    );

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 1000,
    });

    expect(result.deletedCount).toBe(0);
    expect(await store.getExecutionRecord(id)).not.toBeNull();
  });

  it('preserves legacy records missing resourcesCleanedAt', async () => {
    const id = await createRecord('SUCCEEDED');

    const databasePath = path.join(
      temporaryDirectory,
      'executions.json',
    );

    const database = JSON.parse(
      await readFile(databasePath, 'utf8'),
    );

    delete database.executions[id].resourcesCleanedAt;

    database.executions[id].createdAt = new Date(
      Date.now() - 10 * 86400000,
    ).toISOString();

    await writeFile(
      databasePath,
      JSON.stringify(database, null, 2),
      'utf8',
    );

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 1000,
    });

    expect(result.deletedCount).toBe(0);
    expect(await store.getExecutionRecord(id)).not.toBeNull();
  });

  it('enforces the maximum record count for eligible records', async () => {
    const oldest = await createRecord('SUCCEEDED');
    const middle = await createRecord('SUCCEEDED');
    const newest = await createRecord('SUCCEEDED');

    await setCreatedAt(
      oldest,
      '2026-12-31T10:00:00.000Z',
    );

    await setCreatedAt(
      middle,
      '2026-12-31T11:00:00.000Z',
    );

    await setCreatedAt(
      newest,
      '2026-12-31T12:00:00.000Z',
    );

    const result = await store.pruneExecutionRecords({
      retentionDays: 7,
      maxRecords: 2,
    });

    expect(result.deletedCount).toBe(1);
    expect(await store.getExecutionRecord(oldest)).toBeNull();
    expect(await store.getExecutionRecord(middle)).not.toBeNull();
    expect(await store.getExecutionRecord(newest)).not.toBeNull();
  });
});
