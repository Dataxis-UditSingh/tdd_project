import { Router } from 'express';
import {
  requestSandboxController,
  SandboxControllerError,
} from '../sandbox/sandbox-client.js';

export const sandboxRoutes = Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_CODE_BYTES = 16 * 1024;

function handleControllerError(
  error: unknown,
  res: Parameters<
    Parameters<typeof sandboxRoutes.get>[1]
  >[1],
) {
  if (error instanceof SandboxControllerError) {
    if (error.configurationError) {
      return res.status(503).json({
        error: 'SANDBOX_CONTROLLER_MISCONFIGURED',
        message: error.message,
      });
    }

    return res.status(error.timedOut ? 504 : 502).json({
      error: error.timedOut
        ? 'SANDBOX_CONTROLLER_TIMEOUT'
        : 'SANDBOX_CONTROLLER_UNAVAILABLE',
      message: error.message,
    });
  }

  return res.status(502).json({
    error: 'SANDBOX_CONTROLLER_ERROR',
    message: 'Unable to process Sandbox Controller request.',
  });
}

// Create sandbox execution.
sandboxRoutes.post('/', async (req, res) => {
  const { language, code, timeoutSeconds = 30 } = req.body ?? {};

  if (!['python', 'node'].includes(language)) {
    return res.status(400).json({
      error: 'Supported languages are python and node.',
    });
  }

  if (typeof code !== 'string' || !code.trim()) {
    return res.status(400).json({
      error: 'Execution code is required.',
    });
  }

  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
    return res.status(413).json({
      error: 'Code exceeds the 16 KB execution limit.',
    });
  }

  if (
    !Number.isInteger(timeoutSeconds) ||
    timeoutSeconds < 5 ||
    timeoutSeconds > 60
  ) {
    return res.status(400).json({
      error: 'timeoutSeconds must be between 5 and 60.',
    });
  }

  try {
    const result = await requestSandboxController('/api/sandboxes', {
      method: 'POST',
      body: {
        language,
        code,
        timeoutSeconds,
      },
    });

    return res.status(result.status).json(result.body);
  } catch (error) {
    return handleControllerError(error, res);
  }
});

// List execution history.
sandboxRoutes.get('/', async (req, res) => {
  const limit = req.query.limit ?? '20';
  const offset = req.query.offset ?? '0';

  if (
    typeof limit !== 'string' ||
    !/^\d+$/.test(limit) ||
    Number(limit) < 1 ||
    Number(limit) > 100
  ) {
    return res.status(400).json({
      error: 'limit must be an integer between 1 and 100.',
    });
  }

  if (
    typeof offset !== 'string' ||
    !/^\d+$/.test(offset) ||
    !Number.isSafeInteger(Number(offset))
  ) {
    return res.status(400).json({
      error: 'offset must be a non-negative integer.',
    });
  }

  try {
    const result = await requestSandboxController(
      `/api/sandboxes?limit=${limit}&offset=${offset}`,
    );

    return res.status(result.status).json(result.body);
  } catch (error) {
    return handleControllerError(error, res);
  }
});

// Get execution status.
sandboxRoutes.get('/:id', async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const result = await requestSandboxController(
      `/api/sandboxes/${id}`,
    );

    return res.status(result.status).json(result.body);
  } catch (error) {
    return handleControllerError(error, res);
  }
});

// Get execution logs.
sandboxRoutes.get('/:id/logs', async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const result = await requestSandboxController(
      `/api/sandboxes/${id}/logs`,
    );

    return res.status(result.status).json(result.body);
  } catch (error) {
    return handleControllerError(error, res);
  }
});

// Cancel execution.
sandboxRoutes.delete('/:id', async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(400).json({
      error: 'Invalid sandbox execution ID.',
    });
  }

  try {
    const result = await requestSandboxController(
      `/api/sandboxes/${id}`,
      {
        method: 'DELETE',
      },
    );

    return res.status(result.status).json(result.body);
  } catch (error) {
    return handleControllerError(error, res);
  }
});