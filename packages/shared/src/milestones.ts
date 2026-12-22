import { z } from 'zod';
import type { UserRole } from '../types';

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
