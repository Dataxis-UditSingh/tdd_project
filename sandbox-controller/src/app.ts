
import express from 'express';
import { connectSandboxCluster } from './kubernetes/cluster.js';
import { executionRouter } from './modules/execution/execution.routes.js';
import { executionStatusRouter } from './modules/execution/execution-status.routes.js';
import { executionLogsRouter } from './modules/execution/execution-logs.routes.js';
import { executionCancelRouter } from './modules/execution/execution-cancel.routes.js';
import { controllerAuthMiddleware } from './middleware/controller-auth.middleware.js';

export const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Public liveness endpoint.
app.get('/health', (_req, res) => {
  return res.status(200).json({
    status: 'ok',
    service: 'sandbox-controller',
  });
});

// Protect readiness and all execution APIs.
app.use('/ready', controllerAuthMiddleware);
app.use('/api', controllerAuthMiddleware);

// Authenticated Kubernetes readiness endpoint.
app.get('/ready', async (_req, res) => {
  try {
    const { status } = await connectSandboxCluster();

    return res.status(200).json({
      status: 'ready',
      service: 'sandbox-controller',
      kubernetes: status,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error';

    console.error('[Sandbox Controller] Readiness failed:', message);

    return res.status(503).json({
      status: 'not_ready',
      error: message,
    });
  }
});

// Authenticated execution APIs.
app.use('/api', executionRouter);
app.use('/api', executionStatusRouter);
app.use('/api', executionLogsRouter);
app.use('/api', executionCancelRouter);
