
import 'dotenv/config';
import { app } from './app.js';
import {
  startExecutionReconciler,
  stopExecutionReconciler,
} from './modules/execution/reconciler/execution.reconciler.js';

const PORT = Number(process.env.SANDBOX_CONTROLLER_PORT ?? 4010);
const HOST = '127.0.0.1';

const server = app.listen(PORT, HOST, () => {
  console.log(
    `Sandbox Controller listening on http://${HOST}:${PORT}`,
  );

  startExecutionReconciler();
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  console.log(`Received ${signal}. Shutting down controller...`);

  await stopExecutionReconciler();

  server.close(() => {
    process.exit(0);
  });

  setTimeout(() => {
    console.error('[Sandbox Controller] Forced shutdown.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
