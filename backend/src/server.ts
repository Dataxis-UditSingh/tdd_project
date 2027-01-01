import 'dotenv/config';
import './instrumentation.js';
import { app } from './app.js';
import { logger } from './logger.js';

const PORT = Number(process.env.PORT ?? 4001);
const HOST = '127.0.0.1';

app.listen(PORT, HOST, () => {
  logger.info(`TDD API started on http://${HOST}:${PORT}`);
});