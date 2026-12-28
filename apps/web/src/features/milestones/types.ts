import type {
  LogMilestoneHoursInput,
  MilestoneActivityEntryType,
  MilestoneActivityLogItem,
  MilestoneCapSummary,
  MilestoneDetail,
  MilestoneHoursCategory,
  MilestoneStatus,
  ReviewMilestoneInput,
  SubmitMilestoneInput,
  UserRole,
} from '@pilotpulse/shared';

export interface MilestoneStatusBadgeProps {
  status: MilestoneStatus;
}

export interface MilestoneActivityTimelineProps {
  logs: MilestoneActivityLogItem[];
}

export interface TalentMilestoneActionsProps {
  milestone: MilestoneDetail;
  canUpdate: boolean;
  starting: boolean;
  submitting: boolean;
  error: string | null;
  onStart: (milestoneId: string) => Promise<MilestoneDetail | null>;
  onSubmit: (
    milestoneId: string,
    payload: SubmitMilestoneInput,
  ) => Promise<MilestoneDetail | null>;
}

export interface ClientMilestoneReviewProps {
  milestone: MilestoneDetail;
  canReview: boolean;
  reviewing: boolean;
  error: string | null;
  onReview: (
    milestoneId: string,
    payload: ReviewMilestoneInput,
  ) => Promise<MilestoneDetail | null>;
}

export interface MilestoneChecklistProps {
  pilotId: string;
  userRole: UserRole;
  canUpdate?: boolean;
  canReview?: boolean;
}

export interface LogMilestoneHoursResult {
  milestone: MilestoneDetail;
  entryType: MilestoneActivityEntryType;
  capSummary: MilestoneCapSummary;
  remainingCapHours: number;
  pilotCapHours: number;
}

export interface LogHoursFormProps {
  milestoneId: string;
  remainingCapHours: number;
  initialCategory?: MilestoneHoursCategory;
  initialHours?: string;
  initialNote?: string;
  submitting?: boolean;
  serverError?: { code?: string; message: string } | null;
  onSubmitHours: (
    milestoneId: string,
    payload: LogMilestoneHoursInput,
  ) => Promise<LogMilestoneHoursResult | null>;
}
