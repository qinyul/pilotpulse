import type { MilestoneActivityEntryType, MilestoneHoursCategory } from '@pilotpulse/shared';

export interface HoursToastFeedback {
  tone: 'warning' | 'success';
  message: string;
}

export function willExceedRemainingCap(
  category: MilestoneHoursCategory,
  incomingHours: number,
  remainingCapHours: number,
): boolean {
  if (category !== 'BILLABLE') return false;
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
  if (entryType === 'OVER_CAP_PENDING') {
    return {
      tone: 'warning',
      message: `Logged ${hoursLogged}h as Pending Overrun Review — awaiting Admin approval.`,
    };
  }
  if (entryType === 'NON_BILLABLE') {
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
