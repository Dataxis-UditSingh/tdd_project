import express from 'express';
import cors from 'cors';
import { challenges } from './data.js';
import { requestLogger } from './middleware/request-logger.js';
import { agentRouterRoutes } from './routes/agent-router.routes.js';
import { sandboxRoutes } from './routes/sandbox.routes.js';

export const app = express();

app.disable('x-powered-by');

const allowedOrigins = new Set(
  (
    process.env.CORS_ORIGINS ??
    'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      // Requests without a browser Origin header are allowed.
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      // Disallowed browser origins receive no CORS permission.
      callback(null, false);
    },
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'traceparent',
      'tracestate',
      'baggage',
    ],
    maxAge: 600,
  }),
);

app.use(express.json({ limit: '64kb' }));
app.use(requestLogger);

app.use('/api/agent-router', agentRouterRoutes);
app.use('/api/sandboxes', sandboxRoutes);

app.get('/api/health', (_req, res) => {
  return res.json({ status: 'ok' });
});

app.get('/api/challenges', (req, res) => {
  const { difficulty } = req.query;

  if (!difficulty) {
    return res.json(challenges);
  }

  const filteredChallenges = challenges.filter(
    (challenge) => challenge.difficulty === difficulty,
  );

  return res.json(filteredChallenges);
});

app.get('/api/challenges/:id', (req, res) => {
  const challenge = challenges.find(
    (item) => item.id === req.params.id,
  );

  if (!challenge) {
    return res.status(404).json({
      message: 'Challenge not found',
    });
  }

  return res.json(challenge);
});

// Workflow orchestration: Backend -> Order Service -> Inventory Service
app.post('/api/workflow/order', async (req, res) => {
  const orderServiceUrl =
    process.env.ORDER_SERVICE_URL || 'http://localhost:4101';

  try {
    const response = await fetch(`${orderServiceUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(req.headers['x-request-id']
          ? { 'x-request-id': req.headers['x-request-id'] as string }
          : {}),
      },
      body: JSON.stringify({
        productId: req.body.productId || 'product-001',
        quantity: req.body.quantity || 1,
      }),
    });

    const data = await response.json();

    return res.status(response.status).json({
      workflow: 'backend-order-inventory',
      service: 'tdd-backend',
      downstream: data,
    });
  } catch (error) {
    return res.status(502).json({
      message: 'Unable to reach Order Service',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});