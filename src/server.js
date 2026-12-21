import http from 'node:http';
import { createApp } from './app.js';
import env from './config/env.js';
import prisma from './config/prisma.js';
import { initSocket, getIO } from './sockets/index.js';

const app = createApp();
const server = http.createServer(app);
initSocket(server);

server.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Hamro Naya Bazar API listening on http://localhost:${env.PORT}${env.API_PREFIX} (${env.NODE_ENV})`);
  // eslint-disable-next-line no-console
  console.log(`API docs: http://localhost:${env.PORT}/docs`);
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  // eslint-disable-next-line no-console
  console.log(`${signal} received, shutting down gracefully...`);
  try {
    getIO()?.close();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Error during shutdown', error);
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled rejection', reason);
});

export { app, server };
