import { Router, Request, Response, NextFunction } from 'express';
import { PERMISSIONS } from '@pilotpulse/shared';
import { extractClientIp } from '../lib/requestContext';
import { authenticate, requirePermission } from '../middleware/auth';
import { milestoneService } from '../services/milestoneService';

export const milestonesRouter = Router();

milestonesRouter.use(authenticate);

milestonesRouter.get(
  '/:id',
  requirePermission(PERMISSIONS.milestones_read),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const milestone = await milestoneService.getMilestoneById(req.user!, String(req.params.id));
      res.status(200).json({ data: milestone });
    } catch (err) {
      next(err);
    }
  },
);

milestonesRouter.post(
  '/:id/start',
  requirePermission(PERMISSIONS.milestones_update),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const milestone = await milestoneService.startMilestone(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(200).json({ data: milestone });
    } catch (err) {
      next(err);
    }
  },
);

milestonesRouter.post(
  '/:id/submit',
  requirePermission(PERMISSIONS.milestones_update),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const milestone = await milestoneService.submitMilestone(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(200).json({ data: milestone });
    } catch (err) {
      next(err);
    }
  },
);

milestonesRouter.post(
  '/:id/review',
  requirePermission(PERMISSIONS.milestones_review),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const milestone = await milestoneService.reviewMilestone(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(200).json({ data: milestone });
    } catch (err) {
      next(err);
    }
  },
);

milestonesRouter.post(
  '/:id/hours',
  requirePermission(PERMISSIONS.milestones_update),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await milestoneService.logMilestoneHours(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);
