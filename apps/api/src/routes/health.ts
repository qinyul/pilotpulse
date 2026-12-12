import { Router, Request, Response, NextFunction } from 'express';
import { healthService } from '../services/healthService';

export const healthRouter = Router();

healthRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const status = await healthService.getHealthStatus();
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
});
