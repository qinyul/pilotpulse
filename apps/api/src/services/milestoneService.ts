import { MilestoneStatus } from '@prisma/client';
import {
  reviewMilestoneSchema,
  startMilestoneSchema,
  submitMilestoneSchema,
} from '@pilotpulse/shared';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { milestoneRepository } from '../repositories/milestoneRepository';
import type { AuthUser } from '../types/auth';

const uuidParamSchema = z.string().uuid('Must be a valid UUID');

type RawMilestoneWithLogs = NonNullable<
  Awaited<ReturnType<typeof milestoneRepository.findById>>
>;

function findLatestRevisionLog(logs: RawMilestoneWithLogs['activityLogs']) {
  let latest: RawMilestoneWithLogs['activityLogs'][number] | null = null;
  let latestMs = -Infinity;

  for (const log of logs) {
    if (log.newStatus !== MilestoneStatus.REVISION || !log.note) {
      continue;
    }
    const ts = new Date(log.createdAt).getTime();
    if (ts >= latestMs) {
      latestMs = ts;
      latest = log;
    }
  }

  return latest;
}

export function attachLatestRevisionFeedback(milestone: RawMilestoneWithLogs) {
  const latestRevision = findLatestRevisionLog(milestone.activityLogs);

  return {
    ...milestone,
    latestRevisionNote: latestRevision?.note ?? null,
    latestRevisionAt: latestRevision?.createdAt ?? null,
    latestRevisionBy: latestRevision?.actor?.fullName ?? null,
  };
}

export const milestoneService = {
  async listMilestonesForPilot(user: AuthUser, rawPilotId: string) {
    const pilotId = uuidParamSchema.parse(rawPilotId);
    const milestones = await milestoneRepository.findManyByPilotId(user.supabaseUserId, pilotId);
    return milestones.map(attachLatestRevisionFeedback);
  },

  async getMilestoneById(user: AuthUser, rawMilestoneId: string) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const milestone = await milestoneRepository.findById(user.supabaseUserId, milestoneId);
    if (!milestone) {
      throw new AppError(404, 'NOT_FOUND', 'Milestone not found');
    }
    return attachLatestRevisionFeedback(milestone);
  },

  async startMilestone(user: AuthUser, rawMilestoneId: string, rawBody: unknown) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { note } = startMilestoneSchema.parse(rawBody ?? {});

    const updated = await milestoneRepository.transitionMilestoneAtomic(user.supabaseUserId, {
      milestoneId,
      targetStatus: MilestoneStatus.IN_PROGRESS,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      note,
    });
    return attachLatestRevisionFeedback(updated);
  },

  async submitMilestone(user: AuthUser, rawMilestoneId: string, rawBody: unknown) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { deliverableUrl, note } = submitMilestoneSchema.parse(rawBody);

    const updated = await milestoneRepository.transitionMilestoneAtomic(user.supabaseUserId, {
      milestoneId,
      targetStatus: MilestoneStatus.SUBMITTED,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      deliverableUrl,
      note,
    });
    return attachLatestRevisionFeedback(updated);
  },

  async reviewMilestone(user: AuthUser, rawMilestoneId: string, rawBody: unknown) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { decision, note } = reviewMilestoneSchema.parse(rawBody);

    const updated = await milestoneRepository.transitionMilestoneAtomic(user.supabaseUserId, {
      milestoneId,
      targetStatus: decision as MilestoneStatus,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      note,
    });
    return attachLatestRevisionFeedback(updated);
  },
};
