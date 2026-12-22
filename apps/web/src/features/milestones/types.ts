import type {
  MilestoneActivityLogItem,
  MilestoneDetail,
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
