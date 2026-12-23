import { z } from 'zod';
import type { UserRole } from '../types';
import { isValidIsoDateString } from './schemas/pilot-intake';

export type MilestoneStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'REVISION'
  | 'APPROVED'
  | 'COMPLETED';

export type MilestoneActivityEntryType =
  | 'WORKFLOW'
  | 'BILLABLE'
  | 'NON_BILLABLE'
  | 'OVER_CAP_PENDING';

export type MilestoneReviewDecision = 'APPROVED' | 'REVISION';

export const MILESTONE_REVISION_NOTE_MIN_LENGTH = 5;
export const MILESTONE_NOTE_MAX_LENGTH = 2000;
export const MILESTONE_HOURS_MIN = 0.01;
export const MILESTONE_HOURS_MAX_PER_ENTRY = 24;
export const HOURS_CAP_WARNING_RATIO = 0.8;
export const HOURS_CAP_REACHED_RATIO = 1.0;

export type BudgetCapWarningLevel = 'OK' | 'WARNING_80' | 'CAP_REACHED' | 'OVER_CAP';
export type MilestoneHoursCategory = 'BILLABLE' | 'NON_BILLABLE';

export const MILESTONE_TRANSITIONS_BY_ROLE: Record<
  UserRole,
  Partial<Record<MilestoneStatus, readonly MilestoneStatus[]>>
> = {
  TALENT: {
    PENDING: ['IN_PROGRESS', 'SUBMITTED'],
    IN_PROGRESS: ['SUBMITTED'],
    REVISION: ['IN_PROGRESS', 'SUBMITTED'],
  },
  CLIENT: {
    SUBMITTED: ['APPROVED', 'REVISION'],
  },
  ADMIN: {
    PENDING: ['IN_PROGRESS', 'SUBMITTED'],
    IN_PROGRESS: ['SUBMITTED'],
    REVISION: ['IN_PROGRESS', 'SUBMITTED'],
    SUBMITTED: ['APPROVED', 'REVISION'],
  },
};

export function getAllowedMilestoneTransitions(
  from: MilestoneStatus,
  role: UserRole,
): readonly MilestoneStatus[] {
  return MILESTONE_TRANSITIONS_BY_ROLE[role][from] ?? [];
}

export function canTransitionMilestone(
  from: MilestoneStatus,
  to: MilestoneStatus,
  role: UserRole,
): boolean {
  if (from === to) return false;
  return getAllowedMilestoneTransitions(from, role).includes(to);
}

export const deliverableUrlSchema = z
  .string()
  .trim()
  .url('Deliverable URL must be a valid URL')
  .refine(
    (value) => /^https?:\/\//i.test(value),
    'Deliverable URL must start with http:// or https://',
  );

const optionalNoteSchema = z
  .string()
  .trim()
  .max(MILESTONE_NOTE_MAX_LENGTH, `Note must be at most ${MILESTONE_NOTE_MAX_LENGTH} characters`)
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const startMilestoneSchema = z.object({
  note: optionalNoteSchema,
});

export const submitMilestoneSchema = z.object({
  deliverableUrl: deliverableUrlSchema,
  note: optionalNoteSchema,
});

export const reviewMilestoneSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REVISION']),
    note: z
      .string()
      .trim()
      .max(MILESTONE_NOTE_MAX_LENGTH, `Note must be at most ${MILESTONE_NOTE_MAX_LENGTH} characters`)
      .optional(),
  })
  .superRefine((data, ctx) => {
    const note = data.note ?? '';
    if (data.decision === 'REVISION' && note.length < MILESTONE_REVISION_NOTE_MIN_LENGTH) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: `Revision note is required (min ${MILESTONE_REVISION_NOTE_MIN_LENGTH} characters)`,
      });
    }
  })
  .transform((data) => ({
    decision: data.decision,
    note: data.note && data.note.length > 0 ? data.note : undefined,
  }));

export type StartMilestoneInput = z.input<typeof startMilestoneSchema>;
export type SubmitMilestoneInput = z.input<typeof submitMilestoneSchema>;
export type ReviewMilestoneInput = z.input<typeof reviewMilestoneSchema>;

export const logMilestoneHoursSchema = z.object({
  category: z.enum(['BILLABLE', 'NON_BILLABLE']).default('BILLABLE'),
  hoursLogged: z
    .number({ invalid_type_error: 'hoursLogged must be a number' })
    .finite('hoursLogged must be a finite number')
    .min(MILESTONE_HOURS_MIN, `hoursLogged must be at least ${MILESTONE_HOURS_MIN}`)
    .max(
      MILESTONE_HOURS_MAX_PER_ENTRY,
      `hoursLogged cannot exceed ${MILESTONE_HOURS_MAX_PER_ENTRY} hours per entry`,
    )
    .refine(
      (val) => Math.abs(val * 100 - Math.round(val * 100)) < 1e-9,
      'hoursLogged must have at most 2 decimal places',
    ),
  loggedDate: z
    .string()
    .trim()
    .refine(isValidIsoDateString, 'loggedDate must be a valid YYYY-MM-DD date'),
  note: optionalNoteSchema,
});

export type LogMilestoneHoursInput = z.input<typeof logMilestoneHoursSchema>;

export interface MilestoneCapSummary {
  estimatedHours: number;
  billableHours: number;
  nonBillableHours: number;
  overCapPendingHours: number;
  remainingBillableHours: number;
  utilizationPercent: number;
  warningLevel: BudgetCapWarningLevel;
}

export interface PilotMilestoneCapSummary extends MilestoneCapSummary {
  milestoneId: string;
  title: string;
  status: MilestoneStatus;
}

export interface PilotHoursLedgerSummary {
  pilotId: string;
  capHours: number;
  totalBillableHours: number;
  totalNonBillableHours: number;
  totalOverCapPendingHours: number;
  remainingBillableHours: number;
  utilizationPercent: number;
  warningLevel: BudgetCapWarningLevel;
  hasPendingOverCap: boolean;
  pendingOverCapMilestoneCount: number;
  milestones: PilotMilestoneCapSummary[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function deriveBudgetCapWarningLevel(
  capHours: number,
  billableHours: number,
  overCapPendingHours: number,
  includePendingOverCap: boolean,
): BudgetCapWarningLevel {
  if (includePendingOverCap && overCapPendingHours > 0) {
    return 'OVER_CAP';
  }
  if (capHours > 0 && billableHours > capHours) {
    return 'OVER_CAP';
  }
  if (capHours > 0 && billableHours / capHours >= HOURS_CAP_REACHED_RATIO) {
    return 'CAP_REACHED';
  }
  if (capHours > 0 && billableHours / capHours >= HOURS_CAP_WARNING_RATIO) {
    return 'WARNING_80';
  }
  return 'OK';
}

export function calculateBudgetCapSummary(params: {
  capHours: number;
  billableHours: number;
  nonBillableHours: number;
  overCapPendingHours: number;
  includePendingOverCap?: boolean;
}): MilestoneCapSummary {
  const capHours = round2(Math.max(0, params.capHours));
  const billableHours = round2(Math.max(0, params.billableHours));
  const nonBillableHours = round2(Math.max(0, params.nonBillableHours));
  const overCapPendingHours = round2(Math.max(0, params.overCapPendingHours));

  const remainingBillableHours = Math.max(0, round2(capHours - billableHours));
  const utilizationPercent = capHours > 0 ? round2((billableHours / capHours) * 100) : 0;
  const warningLevel = deriveBudgetCapWarningLevel(
    capHours,
    billableHours,
    overCapPendingHours,
    params.includePendingOverCap ?? true,
  );

  return {
    estimatedHours: capHours,
    billableHours,
    nonBillableHours,
    overCapPendingHours,
    remainingBillableHours,
    utilizationPercent,
    warningLevel,
  };
}

export interface MilestoneActivityLogItem {
  id: string;
  orgId: string;
  pilotId: string;
  milestoneId: string;
  actorId: string;
  entryType: MilestoneActivityEntryType;
  loggedDate?: string | null;
  hoursLogged: string | number;
  note: string | null;
  deliverableUrl: string | null;
  previousStatus: MilestoneStatus | null;
  newStatus: MilestoneStatus | null;
  createdAt: string;
  actor?: {
    id: string;
    fullName: string;
    role: UserRole;
  };
}

export interface MilestoneDetail {
  id: string;
  orgId: string;
  pilotId: string;
  assignedTalentId: string | null;
  title: string;
  description: string | null;
  deliverableUrl: string | null;
  dueDate: string | null;
  estimatedHours: string | number;
  loggedHours: string | number;
  nonBillableHours: string | number;
  status: MilestoneStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  latestRevisionNote?: string | null;
  latestRevisionAt?: string | null;
  latestRevisionBy?: string | null;
  activityLogs: MilestoneActivityLogItem[];
}
