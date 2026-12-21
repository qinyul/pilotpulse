import type { MilestoneStatus } from '@pilotpulse/shared';

export interface MilestoneStatusMeta {
  label: string;
  badgeClassName: string;
  dotClassName: string;
}

export const MILESTONE_STATUS_CONFIG: Record<MilestoneStatus, MilestoneStatusMeta> = {
  PENDING: {
    label: 'Pending',
    badgeClassName: 'border-slate-200 bg-slate-100 text-slate-700',
    dotClassName: 'bg-slate-400',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    badgeClassName: 'border-sky-200 bg-sky-100 text-sky-800',
    dotClassName: 'bg-sky-500',
  },
  SUBMITTED: {
    label: 'Submitted',
    badgeClassName: 'border-indigo-200 bg-indigo-100 text-indigo-800',
    dotClassName: 'bg-indigo-500',
  },
  REVISION: {
    label: 'Revision Requested',
    badgeClassName: 'border-amber-200 bg-amber-100 text-amber-900',
    dotClassName: 'bg-amber-500',
  },
  APPROVED: {
    label: 'Approved',
    badgeClassName: 'border-emerald-200 bg-emerald-100 text-emerald-800',
    dotClassName: 'bg-emerald-500',
  },
  COMPLETED: {
    label: 'Completed',
    badgeClassName: 'border-emerald-200 bg-emerald-100 text-emerald-800',
    dotClassName: 'bg-emerald-600',
  },
};
