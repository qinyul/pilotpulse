import {
  MilestoneActivityEntryType,
  MilestoneStatus,
  UserRole,
  type Prisma,
} from "@prisma/client";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  ERROR_CODES,
  MILESTONE_REVISION_NOTE_MIN_LENGTH,
  getAllowedMilestoneTransitions,
  type MilestoneHoursCategory,
  type MilestoneStatus as SharedMilestoneStatus,
} from "@pilotpulse/shared";
import { recordAuditLog } from "../lib/auditLogger";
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
      ipAddress?: string | null;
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

      await recordAuditLog(tx, {
        entityType: AUDIT_ENTITY_TYPES.milestone,
        entityId: milestone.id,
        action: AUDIT_ACTIONS.milestone_status_changed,
        actorId: params.actorId,
        actorRole: params.actorRole,
        previousState: {
          status: milestone.status,
          deliverableUrl: milestone.deliverableUrl,
        },
        newState: {
          status: params.targetStatus,
          deliverableUrl: params.deliverableUrl ?? milestone.deliverableUrl,
        },
        ipAddress: params.ipAddress ?? null,
        metadata: {
          pilotId: milestone.pilotId,
          previousStatus: milestone.status,
          newStatus: params.targetStatus,
          actorRole: params.actorRole,
          deliverableUrl: params.deliverableUrl ?? null,
          note: params.note ?? null,
        },
      });

      return tx.milestone.findUniqueOrThrow({
        where: { id: milestone.id },
        select: milestoneSelect,
      });
    });
  },

  async logHoursAtomic(
    supabaseUserId: string,
    params: {
      milestoneId: string;
      category: MilestoneHoursCategory;
      hoursLogged: number;
      loggedDate: string;
      note?: string;
      actorId: string;
      actorRole: UserRole;
      ipAddress?: string | null;
    },
  ) {
    return withUserRls(supabaseUserId, async (tx) => {
      // 1. Lock parent pilot_requests row first, then child milestone row (deadlock-safe order)
      const lockedPilotRows = await tx.$queryRaw<
        Array<{
          id: string;
          hours_cap: Prisma.Decimal | string | number;
        }>
      >`SELECT id, hours_cap FROM public.pilot_requests WHERE id = (SELECT pilot_id FROM public.milestones WHERE id = ${params.milestoneId}::uuid) FOR UPDATE`;

      const parentPilot = lockedPilotRows[0];
      if (!parentPilot) {
        throw new AppError(404, "NOT_FOUND", "Milestone not found");
      }

      const lockedRows = await tx.$queryRaw<
        Array<{
          id: string;
          org_id: string;
          pilot_id: string;
          assigned_talent_id: string | null;
          status: MilestoneStatus;
          estimated_hours: Prisma.Decimal | string | number;
          logged_hours: Prisma.Decimal | string | number;
          non_billable_hours: Prisma.Decimal | string | number;
        }>
      >`SELECT id, org_id, pilot_id, assigned_talent_id, status, estimated_hours, logged_hours, non_billable_hours FROM public.milestones WHERE id = ${params.milestoneId}::uuid FOR UPDATE`;

      const milestone = lockedRows[0];
      if (!milestone) {
        throw new AppError(404, "NOT_FOUND", "Milestone not found");
      }

      if (params.actorRole === UserRole.TALENT) {
        const talentProfile = await tx.talentProfile.findUnique({
          where: { userId: params.actorId },
          select: { id: true },
        });
        if (
          !talentProfile ||
          milestone.assigned_talent_id !== talentProfile.id
        ) {
          throw new AppError(
            403,
            "FORBIDDEN",
            "Only the assigned talent can log hours on this milestone",
          );
        }
      }

      if (
        milestone.status === MilestoneStatus.APPROVED ||
        milestone.status === MilestoneStatus.COMPLETED
      ) {
        throw new AppError(
          409,
          "MILESTONE_LOCKED_FOR_HOURS",
          "Cannot log hours on an approved or completed milestone",
        );
      }

      // 2. Evaluate against pilot-level hours_cap in integer hundredths
      const pilotSumRows = await tx.$queryRaw<
        Array<{ total_billable: Prisma.Decimal | string | number }>
      >`SELECT COALESCE(SUM(logged_hours), 0) AS total_billable FROM public.milestones WHERE pilot_id = ${milestone.pilot_id}::uuid`;

      const pilotCapCents = Math.round(Number(parentPilot.hours_cap) * 100);
      const pilotBillableCents = Math.round(
        Number(pilotSumRows[0]?.total_billable ?? 0) * 100,
      );
      const incomingCents = Math.round(params.hoursLogged * 100);
      let resolvedEntryType: MilestoneActivityEntryType;

      if (params.category === "NON_BILLABLE") {
        resolvedEntryType = MilestoneActivityEntryType.NON_BILLABLE;
      } else if (
        pilotCapCents > 0 &&
        pilotBillableCents + incomingCents > pilotCapCents
      ) {
        resolvedEntryType = MilestoneActivityEntryType.OVER_CAP_PENDING;
        const remaining = Math.max(
          0,
          (pilotCapCents - pilotBillableCents) / 100,
        );
        const trimmedNoteLength = params.note?.trim().length ?? 0;
        if (trimmedNoteLength < MILESTONE_REVISION_NOTE_MIN_LENGTH) {
          throw new AppError(
            400,
            ERROR_CODES.over_cap_note_required,
            `Logging ${params.hoursLogged}h exceeds the remaining pilot billable cap (${remaining}h). A variance note of at least ${MILESTONE_REVISION_NOTE_MIN_LENGTH} characters is required.`,
          );
        }
      } else {
        resolvedEntryType = MilestoneActivityEntryType.BILLABLE;
      }

      const previousLoggedHours = Number(milestone.logged_hours);
      const previousNonBillableHours = Number(milestone.non_billable_hours);
      let nextLoggedHours = previousLoggedHours;
      let nextNonBillableHours = previousNonBillableHours;

      if (resolvedEntryType === MilestoneActivityEntryType.BILLABLE) {
        const updated = await tx.milestone.update({
          where: { id: milestone.id },
          data: { loggedHours: { increment: params.hoursLogged } },
          select: { loggedHours: true, nonBillableHours: true },
        });
        nextLoggedHours = Number(updated.loggedHours);
        nextNonBillableHours = Number(updated.nonBillableHours);
      } else if (resolvedEntryType === MilestoneActivityEntryType.NON_BILLABLE) {
        const updated = await tx.milestone.update({
          where: { id: milestone.id },
          data: { nonBillableHours: { increment: params.hoursLogged } },
          select: { loggedHours: true, nonBillableHours: true },
        });
        nextLoggedHours = Number(updated.loggedHours);
        nextNonBillableHours = Number(updated.nonBillableHours);
      }

      await tx.milestoneActivityLog.create({
        data: {
          orgId: milestone.org_id,
          pilotId: milestone.pilot_id,
          milestoneId: milestone.id,
          actorId: params.actorId,
          entryType: resolvedEntryType,
          hoursLogged: params.hoursLogged,
          loggedDate: new Date(`${params.loggedDate}T00:00:00.000Z`),
          note: params.note ?? null,
          previousStatus: null,
          newStatus: null,
          deliverableUrl: null,
        },
      });

      await recordAuditLog(tx, {
        entityType: AUDIT_ENTITY_TYPES.milestone,
        entityId: milestone.id,
        action: AUDIT_ACTIONS.milestone_hours_logged,
        actorId: params.actorId,
        actorRole: params.actorRole,
        previousState: {
          loggedHours: previousLoggedHours,
          nonBillableHours: previousNonBillableHours,
        },
        newState: {
          loggedHours: nextLoggedHours,
          nonBillableHours: nextNonBillableHours,
          entryType: resolvedEntryType,
          hoursLogged: params.hoursLogged,
          loggedDate: params.loggedDate,
        },
        ipAddress: params.ipAddress ?? null,
        metadata: {
          pilotId: milestone.pilot_id,
          entryType: resolvedEntryType,
          hoursLogged: params.hoursLogged,
          loggedDate: params.loggedDate,
          note: params.note ?? null,
          actorRole: params.actorRole,
        },
      });

      const pendingAgg = await tx.milestoneActivityLog.aggregate({
        where: {
          milestoneId: milestone.id,
          entryType: MilestoneActivityEntryType.OVER_CAP_PENDING,
        },
        _sum: { hoursLogged: true },
      });

      const refreshed = await tx.milestone.findUniqueOrThrow({
        where: { id: milestone.id },
        select: milestoneSelect,
      });

      const pilotCapHours = pilotCapCents / 100;
      const updatedPilotBillableCents =
        resolvedEntryType === MilestoneActivityEntryType.BILLABLE
          ? pilotBillableCents + incomingCents
          : pilotBillableCents;
      const remainingCapHours = Math.max(
        0,
        (pilotCapCents - updatedPilotBillableCents) / 100,
      );

      const pilotTotalBillableHours = updatedPilotBillableCents / 100;

      return {
        milestone: refreshed,
        entryType: resolvedEntryType,
        overCapPendingHours: Number(pendingAgg._sum.hoursLogged ?? 0),
        pilotTotalBillableHours,
        remainingCapHours,
        pilotCapHours,
      };
    });
  },

  async getPilotHoursLedger(supabaseUserId: string, pilotId: string) {
    return withUserRls(supabaseUserId, async (tx) => {
      const pilot = await tx.pilotRequest.findUnique({
        where: { id: pilotId },
        select: { id: true, budgetHours: true },
      });

      if (!pilot) {
        throw new AppError(404, "NOT_FOUND", "Pilot request not found");
      }

      const milestones = await tx.milestone.findMany({
        where: { pilotId },
        select: {
          id: true,
          title: true,
          status: true,
          estimatedHours: true,
          loggedHours: true,
          nonBillableHours: true,
        },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      });

      const grouped = await tx.milestoneActivityLog.groupBy({
        by: ["milestoneId"],
        where: {
          pilotId,
          entryType: MilestoneActivityEntryType.OVER_CAP_PENDING,
        },
        _sum: { hoursLogged: true },
      });

      const overCapByMilestone = new Map<string, number>();
      for (const row of grouped) {
        overCapByMilestone.set(
          row.milestoneId,
          Number(row._sum.hoursLogged ?? 0),
        );
      }

      return { pilot, milestones, overCapByMilestone };
    });
  },
};
