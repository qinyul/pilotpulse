import pino from 'pino';
import { env } from '../config/env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-service-key"]',
      'req.body.password',
      'req.body.token',
      '*.password',
      '*.passwordHash',
      '*.authorization',
      '*.token',
    ],
    censor: '[REDACTED]',
  },
});
