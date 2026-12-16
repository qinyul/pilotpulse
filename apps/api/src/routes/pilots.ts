import { Router, Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { ROLES } from '@pilotpulse/shared';
import {
  authenticate,
  requireOrganization,
  requirePermission,
  requireRole,
} from '../middleware/auth';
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
      const pilot = await pilotService.createPilotForUser(req.user!, req.body);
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
      );
      res.status(200).json({ data: pilot });
    } catch (err) {
      next(err);
    }
  },
);
