import {
  MILESTONE_ACTIVITY_ENTRY_TYPES,
  MILESTONE_HOURS_CATEGORIES,
  type MilestoneActivityEntryType,
  type MilestoneHoursCategory,
} from '@pilotpulse/shared';
import type { HoursToastFeedback } from '@/types/milestones';

export function willExceedRemainingCap(
  category: MilestoneHoursCategory,
  incomingHours: number,
  remainingCapHours: number,
): boolean {
  if (category !== MILESTONE_HOURS_CATEGORIES.BILLABLE) return false;
  if (!Number.isFinite(incomingHours) || incomingHours <= 0) return false;
  if (!Number.isFinite(remainingCapHours)) return false;

  const incomingCents = Math.round(incomingHours * 100);
  const remainingCents = Math.round(Math.max(0, remainingCapHours) * 100);
  return incomingCents > remainingCents;
}

export function formatHoursLoggedToast(
  entryType: MilestoneActivityEntryType,
  hoursLogged: number,
): HoursToastFeedback {
  if (entryType === MILESTONE_ACTIVITY_ENTRY_TYPES.OVER_CAP_PENDING) {
    return {
      tone: 'warning',
      message: `Logged ${hoursLogged}h as Pending Overrun Review — awaiting Admin approval.`,
    };
  }
  if (entryType === MILESTONE_ACTIVITY_ENTRY_TYPES.NON_BILLABLE) {
    return {
      tone: 'success',
      message: `Logged ${hoursLogged}h non-billable.`,
    };
  }
  return {
    tone: 'success',
    message: `Logged ${hoursLogged}h billable.`,
  };
}
