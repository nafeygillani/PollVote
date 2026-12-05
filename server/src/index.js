import app from './app.js';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';

async function start() {
  await connectDB();

  const server = app.listen(env.port, () => {
    console.log(`[api] PollVote API listening on http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`[api] ${signal} received, shutting down…`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
