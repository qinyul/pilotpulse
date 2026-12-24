'use client';

import type { BudgetCapWarningLevel, MilestoneStatus } from '@pilotpulse/shared';
import { MILESTONE_STATUS_CONFIG } from '@/features/milestones/statusConfig';
import type { PilotBudgetTrackerProps } from '@/types/clientDashboard';

const WARNING_BAR_STYLES: Record<
  BudgetCapWarningLevel,
  { bar: string; badge: string; label: string }
> = {
  OK: {
    bar: 'bg-emerald-500',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    label: 'Within Budget',
  },
  WARNING_80: {
    bar: 'bg-amber-500',
    badge: 'border-amber-200 bg-amber-50 text-amber-900',
    label: '80% Cap Warning',
  },
  CAP_REACHED: {
    bar: 'bg-orange-500',
    badge: 'border-orange-200 bg-orange-50 text-orange-900',
    label: 'Cap Reached (100%)',
  },
  OVER_CAP: {
    bar: 'bg-rose-600',
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    label: 'Over Cap',
  },
};

const BREAKDOWN_STATUSES: readonly MilestoneStatus[] = [
  'PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
  'REVISION',
  'APPROVED',
];

export function PilotBudgetTracker({ summary, milestones, loading }: PilotBudgetTrackerProps) {
  if (loading && !summary) {
    return (
      <section
        aria-label="Loading budget tracker"
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="h-5 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
        <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
      </section>
    );
  }

  const totalMilestones = milestones.length;
  const approvedCount = milestones.filter(
    (m) => m.status === 'APPROVED' || m.status === 'COMPLETED',
  ).length;
  const milestonePercent =
    totalMilestones > 0 ? Math.round((approvedCount / totalMilestones) * 100) : 0;

  const statusCounts = BREAKDOWN_STATUSES.map((status) => ({
    status,
    count: milestones.filter((m) => m.status === status).length,
  }));

  const warningMeta = summary ? WARNING_BAR_STYLES[summary.warningLevel] : WARNING_BAR_STYLES.OK;
  const clampedBurnPercent = summary ? Math.min(100, Math.max(0, summary.utilizationPercent)) : 0;

  return (
    <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Milestone Progress</h3>
          <span className="text-xs font-medium text-slate-600">
            {approvedCount} / {totalMilestones} Approved ({milestonePercent}%)
          </span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all"
            style={{ width: `${milestonePercent}%` }}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {statusCounts.map(({ status, count }) => (
            <span
              key={status}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${MILESTONE_STATUS_CONFIG[status].badgeClassName}`}
            >
              <span>{MILESTONE_STATUS_CONFIG[status].label}:</span>
              <span className="font-semibold">{count}</span>
            </span>
          ))}
        </div>
      </div>

      {summary && (
        <div className="border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Billable Hours Burned vs. Contracted Cap
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary.totalBillableHours}h / {summary.capHours}h burned (
                {summary.utilizationPercent}%) &middot; {summary.remainingBillableHours}h remaining
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${warningMeta.badge}`}
            >
              {warningMeta.label}
            </span>
          </div>

          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${warningMeta.bar}`}
              style={{ width: `${clampedBurnPercent}%` }}
            />
          </div>

          {summary.hasPendingOverCap && (
            <div
              role="status"
              className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <span className="font-semibold">Pending Overrun Review: </span>
              {summary.pendingOverCapMilestoneCount}{' '}
              {summary.pendingOverCapMilestoneCount === 1 ? 'milestone has' : 'milestones have'}{' '}
              pending overrun ({summary.totalOverCapPendingHours}h) awaiting review.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
