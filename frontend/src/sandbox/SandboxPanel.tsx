import { useState } from 'react';
import type {
  SandboxLanguage,
  SandboxStatusResponse,
  SandboxLogsResponse,
  SandboxExecution,
} from './sandbox.types';
import './SandboxPanel.css';

interface SandboxPanelProps {
  onExecute: (
    language: SandboxLanguage,
    code: string,
    timeoutSeconds: number,
  ) => Promise<void>;
  executing: boolean;
  executionId: string;
  executionStatus: SandboxStatusResponse | null;
  executionLogs: SandboxLogsResponse | null;
  executionError: string;
  history: SandboxExecution[];
  historyLoading: boolean;
  historyError: string;
  onRefreshHistory: () => void;
  onCancel: (id: string) => Promise<void>;
  cancellingExecutionId: string;
}

const starterCode: Record<SandboxLanguage, string> = {
  python: `print("Hello from Kubernetes Sandbox!")

for i in range(1, 4):
    print(f"Execution step: {i}")`,
  node: `console.log("Hello from Kubernetes Sandbox!");

for (let i = 1; i <= 3; i++) {
  console.log(\`Execution step: \${i}\`);
}`,
};

export default function SandboxPanel({
  onExecute,
  executing,
  executionId,
  executionStatus,
  executionLogs,
  executionError,
  history,
  historyLoading,
  historyError,
  onRefreshHistory,
  onCancel,
  cancellingExecutionId,
}: SandboxPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [language, setLanguage] = useState<SandboxLanguage>('python');
  const [code, setCode] = useState(starterCode.python);
  const [timeoutSeconds, setTimeoutSeconds] = useState(30);

  function handleLanguageChange(nextLanguage: SandboxLanguage) {
    setLanguage(nextLanguage);
    setCode(starterCode[nextLanguage]);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!code.trim() || executing) return;

    await onExecute(language, code, timeoutSeconds);
  }

  return (
    <section className={`sandbox-panel ${isOpen ? 'sandbox-panel-open' : ''}`}>
      <div className="sandbox-collapsed-header">
        <div className="sandbox-title">
          <span className="sandbox-icon" aria-hidden="true">
            {'</>'}
          </span>

          <div>
            <span className="eyebrow">ISOLATED KUBERNETES EXECUTION</span>
            <h2>Kubernetes Sandbox</h2>
            <p>Run Python and Node.js code in an isolated Kubernetes environment.</p>
          </div>
        </div>

        <div className="sandbox-header-actions">
          <span className="sandbox-indicator">LOCAL CLUSTER</span>

          <button
            type="button"
            className="sandbox-toggle-button"
            onClick={() => setIsOpen((previous) => !previous)}
            aria-expanded={isOpen}
            aria-controls="sandbox-workspace"
          >
            {isOpen ? 'Close Sandbox' : 'Open Sandbox'}
            <span className={`sandbox-chevron ${isOpen ? 'rotated' : ''}`}>
              ↓
            </span>
          </button>
        </div>
      </div>

      {isOpen && (
        <div id="sandbox-workspace" className="sandbox-workspace">
          <form onSubmit={handleSubmit}>
            <div className="sandbox-controls">
              <div className="sandbox-field">
                <label htmlFor="sandbox-language">Runtime</label>
                <select
                  id="sandbox-language"
                  value={language}
                  onChange={(event) =>
                    handleLanguageChange(event.target.value as SandboxLanguage)
                  }
                  disabled={executing}
                >
                  <option value="python">Python 3.12</option>
                  <option value="node">Node.js 22</option>
                </select>
              </div>

              <div className="sandbox-field">
                <label htmlFor="sandbox-timeout">Timeout</label>
                <select
                  id="sandbox-timeout"
                  value={timeoutSeconds}
                  onChange={(event) =>
                    setTimeoutSeconds(Number(event.target.value))
                  }
                  disabled={executing}
                >
                  <option value={10}>10 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>60 seconds</option>
                </select>
              </div>
            </div>

            <div className="sandbox-editor">
              <div className="sandbox-editor-header">
                <span>{language === 'python' ? 'main.py' : 'index.js'}</span>
                <span>{language.toUpperCase()}</span>
              </div>

              <textarea
                aria-label="Sandbox source code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                spellCheck={false}
                rows={14}
                maxLength={16384}
                disabled={executing}
              />
            </div>

            <div className="sandbox-footer">
              <span>Maximum code size: 16 KB</span>

              <button
                className="sandbox-run-button"
                type="submit"
                disabled={!code.trim() || executing}
              >
                {executing ? 'Submitting…' : 'Run Sandbox'}
              </button>
            </div>
          </form>
          {(executionId || executionError) && (
            <section className="sandbox-execution" aria-live="polite">
              <div className="sandbox-execution-header">
                <div>
                  <span className="eyebrow">EXECUTION RESULT</span>
                  <h3>Sandbox Output</h3>
                </div>

                {executionStatus && (
                  <span
                    className={`sandbox-status ${executionStatus.status.toLowerCase()}`}
                  >
                    {executionStatus.status.replace(/_/g, ' ')}
                  </span>
                )}

                {executing && (
                  <span className="sandbox-status running">SUBMITTING</span>
                )}
              </div>

              {executionId && (
                <p className="sandbox-execution-id">
                  Execution ID: <code>{executionId}</code>
                </p>
              )}

              {executionError && (
                <p className="sandbox-execution-error" role="alert">
                  {executionError}
                </p>
              )}

              {executionStatus && (
                <div className="sandbox-execution-details">
                  <span>
                    Runtime: {executionStatus.language?.toUpperCase() ?? 'Sandbox'}
                  </span>
                  <span>
                    Timeout: {executionStatus.timeoutSeconds ?? '—'} seconds
                  </span>
                  {executionStatus.result.exitCode !== undefined &&
                    executionStatus.result.exitCode !== null && (
                      <span>Exit code: {executionStatus.result.exitCode}</span>
                    )}
                </div>
              )}

              <div className="sandbox-terminal">
                <div className="sandbox-terminal-header">
                  <span>TERMINAL OUTPUT</span>
                  <span>{executionLogs?.source ?? 'Waiting for output'}</span>
                </div>

                <pre>
                  <code>
                    {executionLogs?.logs ||
                      executionLogs?.message ||
                      (executionStatus &&
                        ['SUCCEEDED', 'FAILED', 'TIMED_OUT', 'CANCELLED', 'EXPIRED']
                          .includes(executionStatus.status)
                        ? 'Execution finished. No output was produced.'
                        : 'Waiting for execution output...')}
                  </code>
                </pre>
              </div>

              {executionError === '' && executionStatus?.result.message && (
                <p className="sandbox-execution-error">
                  {executionStatus.result.message}
                </p>
              )}
            </section>
          )}


          <section className="sandbox-history">
            <button
              type="button"
              className="sandbox-history-toggle"
              onClick={() => setIsHistoryOpen((previous) => !previous)}
              aria-expanded={isHistoryOpen}
              aria-controls="sandbox-history-content"
            >
              <div className="sandbox-history-toggle-info">
                <span className="sandbox-history-toggle-icon">
                  <span aria-hidden="true">◷</span>
                </span>

                <div>
                  <strong>Sandbox History</strong>
                  <span>
                    {history.length} execution records
                  </span>
                </div>
              </div>

              <span
                className={`sandbox-history-chevron ${isHistoryOpen ? 'rotated' : ''
                  }`}
                aria-hidden="true"
              >
                ↓
              </span>
            </button>

            {isHistoryOpen && (
              <div
                id="sandbox-history-content"
                className="sandbox-history-content"
              >
                <div className="sandbox-history-header">
                  <div>
                    <span className="eyebrow">EXECUTION RECORDS</span>
                    <p>Review previous Python and Node.js executions.</p>
                  </div>

                  <button
                    type="button"
                    className="sandbox-history-refresh"
                    onClick={onRefreshHistory}
                    disabled={historyLoading}
                  >
                    {historyLoading ? 'Refreshing…' : 'Refresh History'}
                  </button>
                </div>

                {historyError && (
                  <p className="sandbox-execution-error" role="alert">
                    {historyError}
                  </p>
                )}

                {!historyLoading && history.length === 0 && !historyError && (
                  <p className="sandbox-history-empty">
                    No sandbox executions found.
                  </p>
                )}

                <div className="sandbox-history-list">
                  {history.map((execution) => {
                    const canCancel = [
                      'CREATING',
                      'PENDING',
                      'RUNNING',
                      'CANCELLATION_REQUESTED',
                    ].includes(execution.status);

                    return (
                      <article className="sandbox-history-item" key={execution.id}>
                        <div className="sandbox-history-item-top">
                          <div>
                            <strong>
                              {execution.language === 'python'
                                ? 'Python 3.12'
                                : 'Node.js 22'}
                            </strong>

                            <p className="sandbox-history-id">
                              {execution.id}
                            </p>
                          </div>

                          <span
                            className={`sandbox-status ${execution.status.toLowerCase()}`}
                          >
                            {execution.status.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="sandbox-history-meta">
                          <span>Timeout: {execution.timeoutSeconds}s</span>
                          <span>
                            Created:{' '}
                            {new Date(
                              execution.timestamps.createdAt,
                            ).toLocaleString()}
                          </span>
                        </div>

                        {canCancel && (
                          <button
                            type="button"
                            className="sandbox-cancel-button"
                            disabled={cancellingExecutionId === execution.id}
                            onClick={() => void onCancel(execution.id)}
                          >
                            {cancellingExecutionId === execution.id
                              ? 'Cancelling…'
                              : 'Stop Execution'}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </section>


        </div>
      )}
    </section>
  );
}
