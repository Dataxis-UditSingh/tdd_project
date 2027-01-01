import { describe, expect, it } from 'vitest';
import { getExecutorExitCode } from './execution-result.utils.js';

describe('getExecutorExitCode', () => {
  it('returns zero for successful execution', () => {
    expect(
      getExecutorExitCode([
        {
          name: 'executor',
          state: {
            terminated: { exitCode: 0 },
          },
        },
      ]),
    ).toBe(0);
  });

  it('returns a non-zero exit code for failed execution', () => {
    expect(
      getExecutorExitCode([
        {
          name: 'executor',
          state: {
            terminated: { exitCode: 1 },
          },
        },
      ]),
    ).toBe(1);
  });

  it('does not use another container exit code', () => {
    expect(
      getExecutorExitCode([
        {
          name: 'sidecar',
          state: {
            terminated: { exitCode: 1 },
          },
        },
      ]),
    ).toBeNull();
  });

  it('returns null when container status is unavailable', () => {
    expect(getExecutorExitCode()).toBeNull();
  });

  it('returns null when executor has not terminated', () => {
    expect(
      getExecutorExitCode([
        {
          name: 'executor',
          state: {},
        },
      ]),
    ).toBeNull();
  });
});