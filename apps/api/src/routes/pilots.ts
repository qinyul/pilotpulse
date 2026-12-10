import { Router, Request, Response, NextFunction } from 'express';
import { PilotStatus, UserRole } from '@prisma/client';
import { PilotIntakeSchema, ROLES } from '@pilotpulse/shared';
import { z } from 'zod';
import { getPilotEventPublisher } from '../lib/events/pilotEvents';
import { logger } from '../lib/logger';
import { withUserRls } from '../lib/prisma';
import {
  authenticate,
  requireOrganization,
  requirePermission,
  requireRole,
} from '../middleware/auth';

export const pilotsRouter = Router();

const createPilotRequestSchema = PilotIntakeSchema.extend({
  description: z.string().trim().min(10).max(5000).default('Pilot request submitted via intake.'),
});

const pilotSelect = {
  id: true,
  organizationId: true,
  createdById: true,
  title: true,
  description: true,
  requiredSkills: true,
  budgetHours: true,
  durationWeeks: true,
  budgetUsdCap: true,
  targetStartDate: true,
  status: true,
  curationDeadlineAt: true,
  createdAt: true,
  updatedAt: true,
  organization: {
    select: {
      id: true,
      name: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
} as const;

pilotsRouter.use(authenticate);

pilotsRouter.get(
  '/',
  requirePermission('pilots.read'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;

      // Layer 1 (Application Guard): explicit tenant & role scoping independent of DB RLS
      const where =
        user.role === (ROLES.CLIENT as UserRole)
          ? { organizationId: user.organizationId ?? '__none__' }
          : user.role === (ROLES.TALENT as UserRole)
            ? {
                status: {
                  in: [PilotStatus.CURATING, PilotStatus.ACTIVE_PILOT],
                },
              }
            : {};

      // Layer 2 (Database Backstop): execute under transaction-scoped Supabase RLS context
      const pilots = await withUserRls(user.supabaseUserId, (tx) =>
        tx.pilotRequest.findMany({
          where,
          select: pilotSelect,
          orderBy: { createdAt: 'desc' },
        }),
      );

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
      const user = req.user!;
      const organizationId = user.organizationId!;
      const payload = createPilotRequestSchema.parse(req.body);
      const targetStartDate = new Date(payload.target_start_date);

      // Layer 2 (Database Backstop): execute under transaction-scoped Supabase RLS context
      const pilot = await withUserRls(user.supabaseUserId, async (tx) => {
        const created = await tx.pilotRequest.create({
          data: {
            organizationId,
            createdById: user.sub,
            title: payload.title,
            description: payload.description,
            requiredSkills: payload.required_skills,
            budgetHours: Math.round(payload.budget_hours_cap),
            durationWeeks: payload.duration_weeks,
            budgetUsdCap: payload.budget_usd_cap,
            targetStartDate,
            status: PilotStatus.DRAFT,
            curationDeadlineAt: null,
          },
          select: pilotSelect,
        });

        await tx.auditLog.create({
          data: {
            entityType: 'PilotRequest',
            entityId: created.id,
            action: 'PILOT_CREATED',
            actorId: user.sub,
            metadata: {
              status: PilotStatus.DRAFT,
              budgetHours: created.budgetHours,
              durationWeeks: payload.duration_weeks,
              budgetUsdCap: payload.budget_usd_cap,
              targetStartDate: payload.target_start_date,
            },
          },
        });

        return created;
      });

      // Emit pilot.created non-blockingly AFTER the DB transaction commits
      void getPilotEventPublisher()
        .publishPilotCreated({
          pilotId: pilot.id,
          organizationId,
          createdByUserId: user.sub,
          title: pilot.title,
          status: 'DRAFT',
          durationWeeks: payload.duration_weeks,
          budgetHoursCap: pilot.budgetHours,
          budgetUsdCap: payload.budget_usd_cap,
          requiredSkills: payload.required_skills,
          targetStartDate: payload.target_start_date,
        })
        .catch((err) => {
          logger.error({ err, pilotId: pilot.id }, 'Unhandled error publishing pilot.created');
        });

      res.status(201).json({ data: pilot });
    } catch (err) {
      next(err);
    }
  },
);
