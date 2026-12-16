import type {
  CuratingPilot,
  PilotSlaSnapshot,
  TalentRecommendation,
} from '@pilotpulse/shared';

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
