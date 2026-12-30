import type {
  MilestoneActivityEntryType,
  MilestoneCapSummary,
  MilestoneDetail,
} from '@pilotpulse/shared';

export interface HoursToastFeedback {
  tone: 'warning' | 'success';
  message: string;
}

export interface LogMilestoneHoursResult {
  milestone: MilestoneDetail;
  entryType: MilestoneActivityEntryType;
  pilotCapSummary: MilestoneCapSummary;
  milestoneEstimateSummary: MilestoneCapSummary;
  remainingCapHours: number;
  pilotCapHours: number;
}
