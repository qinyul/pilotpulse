import type {
  CuratingPilot,
  MilestoneDetail,
  PilotHoursLedgerSummary,
  PilotSlaSnapshot,
  ReviewMilestoneInput,
} from '@pilotpulse/shared';

export interface MatchedTalentSummary {
  id?: string;
  fullName?: string;
  role?: string;
  skills?: string[];
  matchScore?: number | null;
}

export interface ClientPilotOverview extends CuratingPilot {
  matchedTalent?: MatchedTalentSummary | null;
}

export interface DeliverableReviewActionState {
  milestoneId: string | null;
  submitting: boolean;
  error: string | null;
  feedback: { type: 'success' | 'error'; message: string } | null;
}

export interface CurationSlaBadgeProps {
  sla: PilotSlaSnapshot | null;
  curationDeadlineAt?: string | null;
}

export interface PilotBudgetTrackerProps {
  summary: PilotHoursLedgerSummary | null;
  milestones: MilestoneDetail[];
  loading: boolean;
}

export interface DeliverableActionCenterProps {
  milestones: MilestoneDetail[];
  loading: boolean;
  reviewState: DeliverableReviewActionState;
  onReview: (milestoneId: string, payload: ReviewMilestoneInput) => Promise<boolean>;
}
