import type { MilestoneActivityEntryType } from '@prisma/client';
import type { MilestoneCapSummary } from '@pilotpulse/shared';

export interface PilotHoursCapBelowLoggedDetails {
  pilotId: string;
  requestedHoursCap: number;
  currentLoggedHours: number;
}

export interface LogHoursResponse<TMilestone = unknown> {
  milestone: TMilestone;
  entryType: MilestoneActivityEntryType;
  pilotCapSummary: MilestoneCapSummary;
  milestoneEstimateSummary: MilestoneCapSummary;
  remainingCapHours: number;
  pilotCapHours: number;
}
