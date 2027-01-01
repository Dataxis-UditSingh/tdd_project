import { useEffect, useState } from 'react';
import { executeAgent, getChallenges, runOrderWorkflow } from './api';
import type { AgentExecutionResponse, AgentId, WorkflowOrderResponse } from './api';
import type { Challenge } from './types';
import SandboxPanel from './sandbox/SandboxPanel';
import {
  createSandbox,
  getSandboxStatus,
  getSandboxLogs,
  getSandboxHistory,
  cancelSandbox,
} from './sandbox/sandbox-api';

import type {
  SandboxLanguage,
  SandboxStatusResponse,
  SandboxLogsResponse,
  SandboxExecution,
} from './sandbox/sandbox.types';

const agentOptions: { value: 'auto' | AgentId; label: string }[] = [
  { value: 'auto', label: 'Auto-select agent' },
  { value: 'coding', label: 'Coding Agent' },
  { value: 'testing', label: 'Testing Agent' },
  { value: 'documentation', label: 'Documentation Agent' },
  { value: 'devops', label: 'DevOps Agent' },
  { value: 'general', label: 'General Agent' },
];

export default function App() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [prompt, setPrompt] = useState('');
  const [selectedAgent, setSelectedAgent] = useState<'auto' | AgentId>('auto');
  const [executing, setExecuting] = useState(false);
  const [agentError, setAgentError] = useState('');
  const [result, setResult] = useState<AgentExecutionResponse | null>(null);

  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [workflowError, setWorkflowError] = useState('');
  const [workflowResult, setWorkflowResult] =
    useState<WorkflowOrderResponse | null>(null);

  useEffect(() => {
    getChallenges()
      .then(setChallenges)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleAgentSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!prompt.trim() || executing) return;

    setExecuting(true);
    setAgentError('');
    setResult(null);

    try {
      const response = await executeAgent(
        prompt.trim(),
        selectedAgent === 'auto' ? undefined : selectedAgent,
      );
      setResult(response);
    } catch (err) {
      setAgentError(
        err instanceof Error ? err.message : 'Unable to execute the request.',
      );
    } finally {
      setExecuting(false);
    }
  }

  async function handleOrderWorkflow() {
    if (workflowLoading) return;

    setWorkflowLoading(true);
    setWorkflowError('');
    setWorkflowResult(null);

    try {
      const response = await runOrderWorkflow('product-001', 1);
      setWorkflowResult(response);
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Workflow failed',
      );
    } finally {
      setWorkflowLoading(false);
    }
  }

  const [sandboxExecuting, setSandboxExecuting] = useState(false);
  const [sandboxError, setSandboxError] = useState('');
  const [sandboxExecutionId, setSandboxExecutionId] = useState('');
  const [sandboxMessage, setSandboxMessage] = useState('');
  const [sandboxStatus, setSandboxStatus] =
    useState<SandboxStatusResponse | null>(null);

  const [sandboxLogs, setSandboxLogs] =
    useState<SandboxLogsResponse | null>(null);

  const [sandboxPollingError, setSandboxPollingError] = useState('');
  const [sandboxHistory, setSandboxHistory] = useState<SandboxExecution[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [cancellingExecutionId, setCancellingExecutionId] = useState('');

  async function handleSandboxExecute(
    language: SandboxLanguage,
    code: string,
    timeoutSeconds: number,
  ) {
    if (sandboxExecuting) return;

    setSandboxExecuting(true);
    setSandboxError('');
    setSandboxMessage('');
    setSandboxExecutionId('');
    setSandboxStatus(null);
    setSandboxLogs(null);
    setSandboxPollingError('');

    try {
      const response = await createSandbox({
        language,
        code,
        timeoutSeconds,
      });

      setSandboxExecutionId(response.id);
      setSandboxMessage(response.message);
      setSandboxStatus({
        id: response.id,
        jobName: response.jobName,
        namespace: response.namespace,
        language: response.language,
        timeoutSeconds: response.timeoutSeconds,
        status: response.status,
        timestamps: {
          createdAt: new Date().toISOString(),
          startedAt: null,
          completedAt: null,
        },
        result: {},
      });
      await loadSandboxHistory();
    } catch (err) {
      setSandboxError(
        err instanceof Error ? err.message : 'Sandbox execution failed.',
      );
    } finally {
      setSandboxExecuting(false);
    }
  }
  async function loadSandboxHistory() {
    setHistoryLoading(true);
    setHistoryError('');

    try {
      const response = await getSandboxHistory(20, 0);
      setSandboxHistory(response.executions);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : 'Unable to load sandbox history.',
      );
    } finally {
      setHistoryLoading(false);
    }
  }
  useEffect(() => {
    if (!sandboxExecutionId) return;

    let stopped = false;
    let requestInProgress = false;

    const terminalStatuses = [
      'SUCCEEDED',
      'FAILED',
      'TIMED_OUT',
      'CANCELLED',
      'EXPIRED',
    ];

    async function refreshExecution() {
      if (stopped || requestInProgress) return;

      requestInProgress = true;

      try {
        const status = await getSandboxStatus(sandboxExecutionId);

        if (stopped) return;

        setSandboxStatus(status);

        try {
          const logs = await getSandboxLogs(sandboxExecutionId);

          if (!stopped) {
            setSandboxLogs(logs);
          }
        } catch (logError) {
          if (!stopped) {
            setSandboxPollingError(
              logError instanceof Error
                ? logError.message
                : 'Unable to retrieve execution logs.',
            );
          }
        }

        if (terminalStatuses.includes(status.status)) {
          stopped = true;
          void loadSandboxHistory();
        }
      } catch (statusError) {
        if (!stopped) {
          setSandboxPollingError(
            statusError instanceof Error
              ? statusError.message
              : 'Unable to retrieve execution status.',
          );
        }
      } finally {
        requestInProgress = false;
      }
    }

    void refreshExecution();

    const intervalId = window.setInterval(() => {
      void refreshExecution();
    }, 2000);

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
    };
  }, [sandboxExecutionId]);
  useEffect(() => {
    void loadSandboxHistory();
  }, []);
  async function handleSandboxCancel(id: string) {
    if (cancellingExecutionId) return;

    setCancellingExecutionId(id);
    setSandboxPollingError('');

    try {
      const response = await cancelSandbox(id);

      setSandboxMessage(response.message);

      // Refresh the selected execution status.
      if (id === sandboxExecutionId) {
        const status = await getSandboxStatus(id);
        setSandboxStatus(status);
      }

      await loadSandboxHistory();
    } catch (err) {
      setSandboxPollingError(
        err instanceof Error
          ? err.message
          : 'Unable to cancel sandbox execution.',
      );
    } finally {
      setCancellingExecutionId('');
    }
  }
  return (
    <main className="app">
      <section className="hero">
        <span className="eyebrow">TDD IS NON-NEGOTIABLE</span>
        <h1>TDD Challenge Lab</h1>
        <p>Tests before functional code. Red → Green → Refactor.</p>
      </section>

      <section className="rule">
        <strong>Pairing rule:</strong> engineers write the test first.
        <span> No implementation before a failing test.</span>
      </section>

      <section className="agent-panel" aria-labelledby="agent-heading">
        <span className="eyebrow">LOCAL AI WORKSPACE</span>
        <h2 id="agent-heading">Ask your AI Agent Router</h2>
        <p className="agent-intro">
          Describe a coding, testing, documentation, or DevOps task. Your
          request will be routed to an agent and processed by your configured
          language model.
        </p>

        <form onSubmit={handleAgentSubmit} className="agent-form">
          <label htmlFor="agent-prompt">What do you want the agent to do?</label>
          <textarea
            id="agent-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="e.g. Write Vitest tests for a React Button component..."
            rows={5}
            maxLength={10000}
            required
          />

          <div className="agent-controls">
            <div className="agent-select">
              <label htmlFor="agent-select">Agent</label>
              <select
                id="agent-select"
                value={selectedAgent}
                onChange={(event) =>
                  setSelectedAgent(event.target.value as 'auto' | AgentId)
                }
              >
                {agentOptions.map((agent) => (
                  <option key={agent.value} value={agent.value}>
                    {agent.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              className="generate-button"
              type="submit"
              disabled={!prompt.trim() || executing}
            >
              {executing ? 'Generating…' : 'Generate response'}
            </button>
          </div>
        </form>

        {executing && (
          <p className="agent-status" role="status">
            Your agent is working. This may take a little while for local models.
          </p>
        )}

        {agentError && <p className="agent-error" role="alert">{agentError}</p>}

        {result && (
          <section className="agent-result" aria-labelledby="result-heading">
            <div className="result-heading">
              <div>
                <span className="eyebrow">AGENT RESPONSE</span>
                <h3 id="result-heading">
                  {agentOptions.find(
                    (agent) => agent.value === result.routing.requestedAgent,
                  )?.label ?? result.routing.requestedAgent}
                </h3>
              </div>
              <span className={`result-status ${result.execution.status}`}>
                {result.execution.status}
              </span>
            </div>

            <p className="result-reason">{result.routing.reason}</p>

            {result.execution.output ? (
              <pre className="agent-output">
                <code>{result.execution.output}</code>
              </pre>
            ) : (
              <p className="agent-error">
                {result.execution.error ?? 'The agent did not return output.'}
              </p>
            )}
            <p className="output-note">
              Generated output is displayed as text. It has not been saved to
              project files or executed automatically.
            </p>
          </section>
        )}
      </section>

      <SandboxPanel
        onExecute={handleSandboxExecute}
        executing={sandboxExecuting}
        executionId={sandboxExecutionId}
        executionStatus={sandboxStatus}
        executionLogs={sandboxLogs}
        executionError={sandboxPollingError}
        history={sandboxHistory}
        historyLoading={historyLoading}
        historyError={historyError}
        onRefreshHistory={loadSandboxHistory}
        onCancel={handleSandboxCancel}
        cancellingExecutionId={cancellingExecutionId}
      />

      {sandboxError && (
        <p className="agent-error" role="alert">
          {sandboxError}
        </p>
      )}

      {sandboxMessage && (
        <p className="agent-status" role="status">
          {sandboxMessage}
          {sandboxExecutionId && ` Execution ID: ${sandboxExecutionId}`}
        </p>
      )}

      <section className="content">
        <div className="section-heading">
          <div>
            <span className="eyebrow">LIVE CHALLENGES</span>
            <h2>Practice the workflow</h2>
          </div>
          <span className="badge">{challenges.length} challenges</span>
        </div>

        {loading && <p role="status">Loading challenges…</p>}
        {error && <p role="alert">{error}</p>}

        <div className="grid">
          {challenges.map((challenge) => (
            <article className="card" key={challenge.id}>
              <div className="card-top">
                <span className="difficulty">{challenge.difficulty}</span>
              </div>
              <h3>{challenge.title}</h3>
              <p>{challenge.description}</p>
              <div className="concepts">
                {challenge.concepts.map((concept) => (
                  <span key={concept}>{concept}</span>
                ))}
              </div>
              <ol>
                {challenge.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <section className="workflow-panel">
        <div>
          <span className="eyebrow">MICROSERVICE WORKFLOW</span>
          <h2>Service Integration Test</h2>
          <p>
            Trigger a real request through Backend, Order Service
            and Inventory Service.
          </p>
        </div>

        <button
          className="workflow-button"
          onClick={handleOrderWorkflow}
          disabled={workflowLoading}
        >
          {workflowLoading ? 'Processing workflow…' : 'Run Order Workflow'}
        </button>

        {workflowError && (
          <p className="agent-error" role="alert">
            {workflowError}
          </p>
        )}

        {workflowResult && (
          <div className="workflow-result">
            <h3>Workflow Response</h3>
            <pre>
              <code>
                {JSON.stringify(workflowResult, null, 2)}
              </code>
            </pre>
          </div>
        )}
      </section>
    </main>
  );
}
