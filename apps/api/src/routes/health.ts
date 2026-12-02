import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';

export const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response) => {
  let database = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = 'unavailable';
  }

  res.status(200).json({
    status: 'ok',
    service: 'pilotpulse-api',
    database,
    timestamp: new Date().toISOString(),
  });
});
