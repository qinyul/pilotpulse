import { PilotStatus, UserRole } from '@prisma/client';
import { PilotIntakeSchema, ROLES } from '@pilotpulse/shared';
import { z } from 'zod';
import { getPilotEventPublisher } from '../lib/events/pilotEvents';
import { logger } from '../lib/logger';
import { pilotRepository } from '../repositories/pilotRepository';
import type { AuthUser } from '../types/auth';

const createPilotRequestSchema = PilotIntakeSchema.extend({
  description: z.string().trim().min(10).max(5000).default('Pilot request submitted via intake.'),
});

const assignTalentSchema = z.object({
  talentId: z.string().uuid('talentId must be a valid UUID'),
  matchScore: z.number().min(0).max(1).default(0),
});

const pilotIdParamSchema = z.string().uuid('pilotId must be a valid UUID');

const transitionPilotStatusSchema = z.object({
  status: z.nativeEnum(PilotStatus),
  reason: z.string().trim().min(1).max(500).optional(),
});

const statusQuerySchema = z.nativeEnum(PilotStatus).optional();

export const pilotService = {
  async listPilotsForUser(user: AuthUser, statusQuery?: unknown) {
    const requestedStatus = statusQuerySchema.parse(statusQuery);

    // Layer 1 (Application Guard): explicit tenant & role scoping independent of DB RLS
    const where =
      user.role === (ROLES.CLIENT as UserRole)
        ? {
            organizationId: user.organizationId ?? '__none__',
            ...(requestedStatus ? { status: requestedStatus } : {}),
          }
        : user.role === (ROLES.TALENT as UserRole)
          ? {
              status: {
                in: [PilotStatus.CURATING, PilotStatus.ACTIVE_PILOT],
              },
            }
          : requestedStatus
            ? { status: requestedStatus }
            : {};

    const orderBy =
      requestedStatus === PilotStatus.CURATING
        ? ([
            { curationDeadlineAt: { sort: 'asc' as const, nulls: 'last' as const } },
            { createdAt: 'asc' as const },
          ] as const)
        : undefined;

    return pilotRepository.findManyByFilter(
      user.supabaseUserId,
      where,
      orderBy ? [...orderBy] : undefined,
    );
  },

  async createPilotForUser(user: AuthUser, rawBody: unknown, ipAddress?: string | null) {
    const organizationId = user.organizationId!;
    const payload = createPilotRequestSchema.parse(rawBody);
    const budgetHours = Math.round(payload.budget_hours_cap);

    const pilot = await pilotRepository.createWithAudit(
      user.supabaseUserId,
      {
        organizationId,
        createdById: user.sub,
        title: payload.title,
        description: payload.description,
        requiredSkills: payload.required_skills,
        budgetHours,
        durationWeeks: payload.duration_weeks,
        budgetUsdCap: payload.budget_usd_cap,
        targetStartDate: new Date(payload.target_start_date),
        status: PilotStatus.DRAFT,
        curationDeadlineAt: null,
      },
      {
        actorId: user.sub,
        actorRole: user.role,
        ipAddress: ipAddress ?? null,
        status: PilotStatus.DRAFT,
        budgetHours,
        durationWeeks: payload.duration_weeks,
        budgetUsdCap: payload.budget_usd_cap,
        targetStartDate: payload.target_start_date,
      },
    );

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

    return pilot;
  },

  async assignTalentForAdmin(
    user: AuthUser,
    rawPilotId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
    const pilotId = pilotIdParamSchema.parse(rawPilotId);
    const { talentId, matchScore } = assignTalentSchema.parse(rawBody);

    return pilotRepository.assignTalentAtomic(user.supabaseUserId, {
      pilotId,
      talentProfileId: talentId,
      matchScore,
      actorId: user.sub,
      actorRole: user.role,
      ipAddress: ipAddress ?? null,
    });
  },

  async transitionPilotStatus(
    user: AuthUser,
    rawPilotId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
    const pilotId = pilotIdParamSchema.parse(rawPilotId);
    const { status, reason } = transitionPilotStatusSchema.parse(rawBody);

    return pilotRepository.transitionPilotStatusAtomic(user.supabaseUserId, {
      pilotId,
      targetStatus: status,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      reason,
      ipAddress: ipAddress ?? null,
    });
  },
};
