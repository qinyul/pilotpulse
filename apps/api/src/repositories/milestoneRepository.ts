import {
  MilestoneActivityEntryType,
  MilestoneStatus,
  UserRole,
  type Prisma,
} from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  getAllowedMilestoneTransitions,
  type MilestoneStatus as SharedMilestoneStatus,
} from "@pilotpulse/shared";
import { withUserRls } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";

export const milestoneSelect = {
  id: true,
  orgId: true,
  pilotId: true,
  assignedTalentId: true,
  title: true,
  description: true,
  deliverableUrl: true,
  dueDate: true,
  estimatedHours: true,
  loggedHours: true,
  nonBillableHours: true,
  status: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  activityLogs: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      orgId: true,
      pilotId: true,
      milestoneId: true,
      actorId: true,
      entryType: true,
      loggedDate: true,
      hoursLogged: true,
      note: true,
      deliverableUrl: true,
      previousStatus: true,
      newStatus: true,
      createdAt: true,
      actor: {
        select: {
          id: true,
          fullName: true,
          role: true,
        },
      },
    },
  },
} as const;

export const milestoneRepository = {
  async findManyByPilotId(supabaseUserId: string, pilotId: string) {
    return withUserRls(supabaseUserId, (tx) =>
      tx.milestone.findMany({
        where: { pilotId },
        select: milestoneSelect,
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      }),
    );
  },

  async findById(supabaseUserId: string, milestoneId: string) {
    return withUserRls(supabaseUserId, (tx) =>
      tx.milestone.findUnique({
        where: { id: milestoneId },
        select: milestoneSelect,
      }),
    );
  },

  async transitionMilestoneAtomic(
    supabaseUserId: string,
    params: {
      milestoneId: string;
      targetStatus: MilestoneStatus;
      actorId: string;
      actorRole: UserRole;
      actorOrganizationId: string | null;
      deliverableUrl?: string;
      note?: string;
    },
  ) {
    return withUserRls(supabaseUserId, async (tx) => {
      const milestone = await tx.milestone.findUnique({
        where: { id: params.milestoneId },
        select: {
          id: true,
          orgId: true,
          pilotId: true,
          assignedTalentId: true,
          status: true,
          deliverableUrl: true,
        },
      });

      if (!milestone) {
        throw new AppError(404, "NOT_FOUND", "Milestone not found");
      }

      // Layer 1 defense-in-depth ownership checks (in addition to PostgreSQL RLS)
      if (
        params.actorRole === UserRole.CLIENT &&
        milestone.orgId !== params.actorOrganizationId
      ) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to access milestones outside your organization",
        );
      }

      if (params.actorRole === UserRole.TALENT) {
        const talentProfile = await tx.talentProfile.findUnique({
          where: { userId: params.actorId },
          select: { id: true },
        });
        if (!talentProfile || milestone.assignedTalentId !== talentProfile.id) {
          throw new AppError(
            403,
            "FORBIDDEN",
            "Only the assigned talent can update this milestone",
          );
        }
      }

      const fromStatus = milestone.status as SharedMilestoneStatus;
      const toStatus = params.targetStatus as SharedMilestoneStatus;

      const allowed = getAllowedMilestoneTransitions(
        fromStatus,
        params.actorRole,
      );
      if (fromStatus === toStatus || !allowed.includes(toStatus)) {
        const allowedSummary = allowed.length > 0 ? allowed.join(", ") : "none";
        throw new AppError(
          409,
          "INVALID_MILESTONE_TRANSITION",
          `Cannot transition milestone from ${fromStatus} to ${toStatus} as ${params.actorRole}. Allowed next states: ${allowedSummary}.`,
        );
      }

      const updateData: Prisma.MilestoneUpdateManyMutationInput = {
        status: params.targetStatus,
        ...(params.deliverableUrl !== undefined
          ? { deliverableUrl: params.deliverableUrl }
          : {}),
        ...(params.targetStatus === MilestoneStatus.APPROVED
          ? { completedAt: new Date() }
          : {}),
      };

      const updated = await tx.milestone.updateMany({
        where: { id: params.milestoneId, status: milestone.status },
        data: updateData,
      });

      if (updated.count === 0) {
        throw new AppError(
          409,
          "CONCURRENT_STATUS_MODIFICATION",
          "Milestone status was modified by another request. Please refresh and try again.",
        );
      }

      await tx.milestoneActivityLog.create({
        data: {
          orgId: milestone.orgId,
          pilotId: milestone.pilotId,
          milestoneId: milestone.id,
          actorId: params.actorId,
          entryType: MilestoneActivityEntryType.WORKFLOW,
          hoursLogged: 0,
          note: params.note ?? null,
          deliverableUrl: params.deliverableUrl ?? null,
          previousStatus: milestone.status,
          newStatus: params.targetStatus,
        },
      });

      await tx.auditLog.create({
        data: {
          entityType: AUDIT_ENTITY_TYPES.milestone,
          entityId: milestone.id,
          action: AUDIT_ACTIONS.milestone_status_changed,
          actorId: params.actorId,
          metadata: {
            pilotId: milestone.pilotId,
            previousStatus: milestone.status,
            newStatus: params.targetStatus,
            actorRole: params.actorRole,
            deliverableUrl: params.deliverableUrl ?? null,
            note: params.note ?? null,
          },
        },
      });

      return tx.milestone.findUniqueOrThrow({
        where: { id: milestone.id },
        select: milestoneSelect,
      });
    });
  },
};
