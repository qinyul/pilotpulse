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
      const pilots = await pilotService.listPilotsForUser(req.user!);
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
