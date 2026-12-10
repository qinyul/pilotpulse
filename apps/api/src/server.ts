import { createApp } from './app';
import { env } from './config/env';
import { getPilotEventPublisher } from './lib/events/pilotEvents';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'PilotPulse API listening');
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutting down PilotPulse API');
  server.close(async () => {
    await Promise.all([
      prisma.$disconnect(),
      getPilotEventPublisher().close?.(),
    ]);
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
