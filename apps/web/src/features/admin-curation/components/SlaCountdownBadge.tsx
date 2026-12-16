'use client';

import type { SlaStatus } from '@pilotpulse/shared';
import type { SlaCountdownBadgeProps } from '../types';

const STATUS_STYLES: Record<SlaStatus, string> = {
  ON_TRACK: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  APPROACHING_BREACH: 'bg-amber-100 text-amber-900 border-amber-200',
  BREACHED: 'bg-rose-100 text-rose-800 border-rose-200',
  NOT_STARTED: 'bg-slate-100 text-slate-700 border-slate-200',
  COMPLETED: 'bg-slate-100 text-slate-700 border-slate-200',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
};

const STATUS_LABELS: Record<SlaStatus, string> = {
  ON_TRACK: 'On Track',
  APPROACHING_BREACH: 'Approaching Breach',
  BREACHED: 'Breached',
  NOT_STARTED: 'Not Started',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export function SlaCountdownBadge({ sla, elapsedSecondsOffset = 0 }: SlaCountdownBadgeProps) {
  if (!sla) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        SLA unavailable
      </span>
    );
  }

  const adjustedSeconds = Math.max(0, sla.remaining_seconds - elapsedSecondsOffset);
  const hours = Math.floor(adjustedSeconds / 3600);
  const minutes = Math.floor((adjustedSeconds % 3600) / 60);

  const effectiveStatus: SlaStatus =
    sla.pilot_status === 'CURATING'
      ? adjustedSeconds === 0
        ? 'BREACHED'
        : adjustedSeconds <= 12 * 3600
          ? 'APPROACHING_BREACH'
          : sla.sla_status
      : sla.sla_status;

  const tooltip = sla.curation_deadline_at
    ? `Deadline: ${new Date(sla.curation_deadline_at).toLocaleString()} (${sla.curation_deadline_at})`
    : 'No curation deadline set';

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[effectiveStatus]}`}
    >
      <span>{STATUS_LABELS[effectiveStatus]}</span>
      {sla.pilot_status === 'CURATING' && (
        <span className="font-mono">
          {effectiveStatus === 'BREACHED' ? '0h 0m' : `${hours}h ${minutes}m`}
        </span>
      )}
    </span>
  );
}
