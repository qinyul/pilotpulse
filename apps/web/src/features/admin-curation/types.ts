export type SlaStatus =
  | 'ON_TRACK'
  | 'APPROACHING_BREACH'
  | 'BREACHED'
  | 'NOT_STARTED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface CuratingPilot {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  requiredSkills: string[];
  budgetHours: number;
  durationWeeks?: number | null;
  budgetUsdCap?: string | number | null;
  targetStartDate?: string | null;
  status: string;
  curationDeadlineAt: string | null;
  createdAt: string;
  organization?: {
    id: string;
    name: string;
  };
}

export interface PilotSlaSnapshot {
  pilot_id: string;
  pilot_status: string;
  sla_status: SlaStatus;
  curation_deadline_at: string | null;
  remaining_hours: number;
  remaining_minutes: number;
  remaining_seconds: number;
  source: 'redis_cache' | 'postgres_fallback';
  checked_at: string;
}

export interface ScoreBreakdown {
  skill_match: number;
  rate_fit: number;
  availability: number;
  past_rating: number;
}

export interface TalentRecommendation {
  talent_profile_id: string;
  user_id: string;
  match_score: number;
  match_percentage: number;
  matched_skills: string[];
  hourly_rate: string;
  is_available: boolean;
  breakdown: ScoreBreakdown;
}

export interface PilotRecommendationsResponse {
  pilot_id: string;
  pilot_title: string;
  required_skills: string[];
  target_hourly_rate: string | null;
  top_k: number;
  recommendations: TalentRecommendation[];
}

export interface AssignTalentResponse {
  data: {
    pilot: CuratingPilot;
    assignment: {
      id: string;
      pilotRequestId: string;
      talentProfileId: string;
      matchScore: number;
      assignedAt: string;
    };
  };
}

export interface PilotQueueItem {
  pilot: CuratingPilot;
  sla: PilotSlaSnapshot | null;
}

export interface SlaCountdownBadgeProps {
  sla: PilotSlaSnapshot | null;
  elapsedSecondsOffset?: number;
}

export interface CuratingPilotQueueProps {
  items: PilotQueueItem[];
  selectedPilotId: string | null;
  loading: boolean;
  elapsedSecondsOffset: number;
  onSelect: (pilotId: string) => void;
  onRefresh: () => void;
}

export interface TalentRecommendationListProps {
  pilot: CuratingPilot;
  recommendations: TalentRecommendation[];
  targetHourlyRate: string | null;
  loading: boolean;
  error: string | null;
  assigningTalentId: string | null;
  onAssign: (talentId: string, matchScore: number) => Promise<void>;
}
