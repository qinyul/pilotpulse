import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { PERMISSIONS, ROLES } from '@pilotpulse/shared';
import { extractClientIp } from '../lib/requestContext';
import {
  authenticate,
  requireOrganization,
  requirePermission,
  requireRole,
} from '../middleware/auth';
import { milestoneService } from '../services/milestoneService';
import { pilotService } from '../services/pilotService';

export const pilotsRouter = Router();

pilotsRouter.use(authenticate);

pilotsRouter.get(
  '/',
  requirePermission('pilots.read'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pilots = await pilotService.listPilotsForUser(req.user!, req.query.status);
      res.status(200).json({ data: pilots });
    } catch (err) {
      next(err);
    }
  },
);

pilotsRouter.post(
  '/',
  requirePermission('pilots.create'),
  requireRole(ROLES.CLIENT as UserRole, ROLES.ADMIN as UserRole),
  requireOrganization,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pilot = await pilotService.createPilotForUser(
        req.user!,
        req.body,
        extractClientIp(req),
      );
      res.status(201).json({ data: pilot });
    } catch (err) {
      next(err);
    }
  },
);

pilotsRouter.post(
  '/:id/assign',
  requireRole(ROLES.ADMIN as UserRole),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await pilotService.assignTalentForAdmin(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

pilotsRouter.patch(
  '/:id/status',
  requireRole(ROLES.CLIENT as UserRole, ROLES.ADMIN as UserRole),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pilot = await pilotService.transitionPilotStatus(
        req.user!,
        String(req.params.id),
        req.body,
        extractClientIp(req),
      );
      res.status(200).json({ data: pilot });
    } catch (err) {
      next(err);
    }
  },
);

pilotsRouter.get(
  '/:id/milestones',
  requirePermission(PERMISSIONS.milestones_read),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const milestones = await milestoneService.listMilestonesForPilot(
        req.user!,
        String(req.params.id),
      );
      res.status(200).json({ data: milestones });
    } catch (err) {
      next(err);
    }
  },
);

pilotsRouter.get(
  '/:id/hours-summary',
  requirePermission(PERMISSIONS.milestones_read),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await milestoneService.getPilotHoursSummary(
        req.user!,
        String(req.params.id),
      );
      res.status(200).json({ data: summary });
    } catch (err) {
      next(err);
    }
  },
);
