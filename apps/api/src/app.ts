import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { API_ENDPOINTS } from '@pilotpulse/shared';
import { env } from './config/env';
import { logger } from './lib/logger';
import { auditLogsRouter } from './routes/auditLogs';
import { healthRouter } from './routes/health';
import { milestonesRouter } from './routes/milestones';
import { pilotsRouter } from './routes/pilots';
import { errorHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );

  app.use(API_ENDPOINTS.health, healthRouter);
  app.use(API_ENDPOINTS.pilots.base, pilotsRouter);
  app.use(API_ENDPOINTS.milestones.base, milestonesRouter);
  app.use(API_ENDPOINTS.audit_logs, auditLogsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
