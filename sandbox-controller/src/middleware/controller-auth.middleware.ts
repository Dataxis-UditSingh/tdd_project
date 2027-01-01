
import { timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export function controllerAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const expectedToken = process.env.SANDBOX_CONTROLLER_TOKEN;
  const providedToken = req.get('X-Sandbox-Token');

  if (!expectedToken) {
    console.error(
      '[Sandbox Controller] Authentication token is not configured.',
    );

    res.status(503).json({
      error: 'SANDBOX_AUTH_NOT_CONFIGURED',
      message: 'Sandbox Controller authentication is unavailable.',
    });
    return;
  }

  if (!providedToken) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication required.',
    });
    return;
  }

  const expectedBuffer = Buffer.from(expectedToken, 'utf8');
  const providedBuffer = Buffer.from(providedToken, 'utf8');

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Invalid authentication credentials.',
    });
    return;
  }

  next();
}
