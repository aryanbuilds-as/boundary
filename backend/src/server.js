import http from 'http';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { app } from './app.js';
import { setupSocketServer } from './sockets/index.js';
import { logger } from './utils/logger.js';

async function start() {
  await connectDb(env.mongodbUri);

  const server = http.createServer(app);
  const io = setupSocketServer(server);
  app.set('io', io);

  server.listen(env.port, () => {
    logger.info(`Cricket Platform API running on port ${env.port}`, { env: env.nodeEnv });
  });

  const shutdown = async () => {
    logger.info('Shutting down gracefully...');
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  logger.error('Failed to start server', { error: err.message });
  process.exit(1);
});
