
import express from 'express';
import request from 'supertest';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import { controllerAuthMiddleware } from './controller-auth.middleware.js';

const TEST_TOKEN = 'test-sandbox-controller-token-123456789';

const originalToken = process.env.SANDBOX_CONTROLLER_TOKEN;

function createTestApp() {
  const app = express();

  app.get(
    '/protected',
    controllerAuthMiddleware,
    (_req, res) => {
      res.status(200).json({ message: 'Authenticated successfully.' });
    },
  );

  return app;
}

describe('Controller authentication middleware', () => {
  beforeEach(() => {
    process.env.SANDBOX_CONTROLLER_TOKEN = TEST_TOKEN;
  });

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.SANDBOX_CONTROLLER_TOKEN;
    } else {
      process.env.SANDBOX_CONTROLLER_TOKEN = originalToken;
    }
  });

  it('should reject requests without an authentication token', async () => {
    const app = createTestApp();

    const response = await request(app).get('/protected');

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('UNAUTHORIZED');
  });

  it('should reject requests with an invalid token', async () => {
    const app = createTestApp();

    const response = await request(app)
      .get('/protected')
      .set('X-Sandbox-Token', 'invalid-token');

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('UNAUTHORIZED');
  });

  it('should allow requests with a valid token', async () => {
    const app = createTestApp();

    const response = await request(app)
      .get('/protected')
      .set('X-Sandbox-Token', TEST_TOKEN);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe(
      'Authenticated successfully.',
    );
  });

  it('should reject requests when the server token is not configured', async () => {
    delete process.env.SANDBOX_CONTROLLER_TOKEN;

    const app = createTestApp();

    const response = await request(app)
      .get('/protected')
      .set('X-Sandbox-Token', TEST_TOKEN);

    expect(response.status).toBe(503);
    expect(response.body.error).toBe(
      'SANDBOX_AUTH_NOT_CONFIGURED',
    );
  });
});
