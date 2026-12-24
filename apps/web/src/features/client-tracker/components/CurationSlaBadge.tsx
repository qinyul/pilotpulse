'use client';

import { useEffect, useState } from 'react';
import type { CurationSlaBadgeProps } from '@/types/clientDashboard';

const WARNING_THRESHOLD_SECONDS = 12 * 3600;
const FAST_TICK_THRESHOLD_SECONDS = 3600;

type CurationSlaState = 'HEALTHY' | 'WARNING' | 'BREACHED';

const STATE_STYLES: Record<CurationSlaState, string> = {
  HEALTHY: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  WARNING: 'border-amber-200 bg-amber-50 text-amber-900',
  BREACHED: 'border-rose-200 bg-rose-50 text-rose-800',
};

const STATE_LABELS: Record<CurationSlaState, string> = {
  HEALTHY: 'SLA On Track',
  WARNING: 'SLA Approaching Breach',
  BREACHED: 'SLA Breached',
};

export function getCurationSlaState(remainingSeconds: number): CurationSlaState {
  if (remainingSeconds <= 0) {
    return 'BREACHED';
  }
  if (remainingSeconds <= WARNING_THRESHOLD_SECONDS) {
    return 'WARNING';
  }
  return 'HEALTHY';
}

function formatRemaining(seconds: number): string {
  if (seconds <= 0) return '0h 0m';
  if (seconds < 60) return `${seconds}s`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours === 0) {
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  }
  return `${hours}h ${minutes}m`;
}

export function CurationSlaBadge({ sla, curationDeadlineAt }: CurationSlaBadgeProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const baseRemainingSeconds = sla ? Math.max(0, sla.remaining_seconds) : null;
  const remainingSeconds =
    baseRemainingSeconds !== null ? Math.max(0, baseRemainingSeconds - elapsedSeconds) : null;

  useEffect(() => {
    setElapsedSeconds(0);
  }, [sla?.checked_at, sla?.remaining_seconds]);

  useEffect(() => {
    if (remainingSeconds === null || remainingSeconds <= 0) return;
    const stepSeconds = remainingSeconds < FAST_TICK_THRESHOLD_SECONDS ? 1 : 60;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + stepSeconds);
    }, stepSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [remainingSeconds]);

  if (remainingSeconds === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
        SLA pending
      </span>
    );
  }

  const slaState = getCurationSlaState(remainingSeconds);
  const deadline = sla?.curation_deadline_at ?? curationDeadlineAt;
  const tooltip = deadline
    ? `48h curation deadline: ${new Date(deadline).toLocaleString()}`
    : '48h curation SLA';

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${STATE_STYLES[slaState]}`}
    >
      <span>{STATE_LABELS[slaState]}</span>
      <span className="font-mono">{formatRemaining(remainingSeconds)}</span>
    </span>
  );
}
