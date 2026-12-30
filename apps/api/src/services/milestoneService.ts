import { MilestoneStatus } from '@prisma/client';
import {
  calculateBudgetCapSummary,
  logMilestoneHoursSchema,
  reviewMilestoneSchema,
  startMilestoneSchema,
  submitMilestoneSchema,
  type MilestoneStatus as SharedMilestoneStatus,
  type PilotHoursLedgerSummary,
  type PilotMilestoneCapSummary,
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

  async startMilestone(
    user: AuthUser,
    rawMilestoneId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { note } = startMilestoneSchema.parse(rawBody ?? {});

    const updated = await milestoneRepository.transitionMilestoneAtomic(user.supabaseUserId, {
      milestoneId,
      targetStatus: MilestoneStatus.IN_PROGRESS,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      note,
      ipAddress: ipAddress ?? null,
    });
    return attachLatestRevisionFeedback(updated);
  },

  async submitMilestone(
    user: AuthUser,
    rawMilestoneId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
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
      ipAddress: ipAddress ?? null,
    });
    return attachLatestRevisionFeedback(updated);
  },

  async reviewMilestone(
    user: AuthUser,
    rawMilestoneId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { decision, note } = reviewMilestoneSchema.parse(rawBody);

    const updated = await milestoneRepository.transitionMilestoneAtomic(user.supabaseUserId, {
      milestoneId,
      targetStatus: decision as MilestoneStatus,
      actorId: user.sub,
      actorRole: user.role,
      actorOrganizationId: user.organizationId,
      note,
      ipAddress: ipAddress ?? null,
    });
    return attachLatestRevisionFeedback(updated);
  },

  async logMilestoneHours(
    user: AuthUser,
    rawMilestoneId: string,
    rawBody: unknown,
    ipAddress?: string | null,
  ) {
    const milestoneId = uuidParamSchema.parse(rawMilestoneId);
    const { category, hoursLogged, loggedDate, note } = logMilestoneHoursSchema.parse(rawBody);

    const result = await milestoneRepository.logHoursAtomic(user.supabaseUserId, {
      milestoneId,
      category,
      hoursLogged,
      loggedDate,
      note,
      actorId: user.sub,
      actorRole: user.role,
      ipAddress: ipAddress ?? null,
    });

    const pilotCapSummary = calculateBudgetCapSummary({
      capHours: result.pilotCapHours,
      billableHours: result.pilotTotalBillableHours,
      nonBillableHours: 0,
      overCapPendingHours: result.overCapPendingHours,
      includePendingOverCap: false,
    });

    const milestoneEstimateSummary = calculateBudgetCapSummary({
      capHours: Number(result.milestone.estimatedHours),
      billableHours: Number(result.milestone.loggedHours),
      nonBillableHours: Number(result.milestone.nonBillableHours),
      overCapPendingHours: result.overCapPendingHours,
    });

    return {
      milestone: attachLatestRevisionFeedback(result.milestone),
      entryType: result.entryType,
      pilotCapSummary,
      milestoneEstimateSummary,
      remainingCapHours: result.remainingCapHours,
      pilotCapHours: result.pilotCapHours,
    };
  },

  async getPilotHoursSummary(
    user: AuthUser,
    rawPilotId: string,
  ): Promise<PilotHoursLedgerSummary> {
    const pilotId = uuidParamSchema.parse(rawPilotId);
    const { pilot, milestones, overCapByMilestone } =
      await milestoneRepository.getPilotHoursLedger(user.supabaseUserId, pilotId);

    let totalBillableHours = 0;
    let totalNonBillableHours = 0;
    let totalOverCapPendingHours = 0;
    let pendingOverCapMilestoneCount = 0;

    const milestoneSummaries: PilotMilestoneCapSummary[] = milestones.map((m) => {
      const billableHours = Number(m.loggedHours);
      const nonBillableHours = Number(m.nonBillableHours);
      const overCapPendingHours = overCapByMilestone.get(m.id) ?? 0;

      totalBillableHours += billableHours;
      totalNonBillableHours += nonBillableHours;
      totalOverCapPendingHours += overCapPendingHours;
      if (overCapPendingHours > 0) {
        pendingOverCapMilestoneCount += 1;
      }

      const summary = calculateBudgetCapSummary({
        capHours: Number(m.estimatedHours),
        billableHours,
        nonBillableHours,
        overCapPendingHours,
      });

      return {
        milestoneId: m.id,
        title: m.title,
        status: m.status as SharedMilestoneStatus,
        ...summary,
      };
    });

    const pilotCapSummary = calculateBudgetCapSummary({
      capHours: Number(pilot.budgetHours),
      billableHours: totalBillableHours,
      nonBillableHours: totalNonBillableHours,
      overCapPendingHours: totalOverCapPendingHours,
      includePendingOverCap: false,
    });

    return {
      pilotId: pilot.id,
      capHours: pilotCapSummary.estimatedHours,
      totalBillableHours: pilotCapSummary.billableHours,
      totalNonBillableHours: pilotCapSummary.nonBillableHours,
      totalOverCapPendingHours: pilotCapSummary.overCapPendingHours,
      remainingBillableHours: pilotCapSummary.remainingBillableHours,
      utilizationPercent: pilotCapSummary.utilizationPercent,
      warningLevel: pilotCapSummary.warningLevel,
      hasPendingOverCap: pilotCapSummary.overCapPendingHours > 0,
      pendingOverCapMilestoneCount,
      milestones: milestoneSummaries,
    };
  },
};
