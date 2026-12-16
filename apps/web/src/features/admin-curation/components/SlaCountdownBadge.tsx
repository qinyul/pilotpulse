"use client";

import type { SlaStatus } from "@pilotpulse/shared";
import type { SlaCountdownBadgeProps } from "../types";

const STATUS_STYLES: Record<SlaStatus, string> = {
  ON_TRACK: "bg-emerald-100 text-emerald-800 border-emerald-200",
  APPROACHING_BREACH: "bg-amber-100 text-amber-900 border-amber-200",
  BREACHED: "bg-rose-100 text-rose-800 border-rose-200",
  NOT_STARTED: "bg-slate-100 text-slate-700 border-slate-200",
  COMPLETED: "bg-slate-100 text-slate-700 border-slate-200",
  CANCELLED: "bg-slate-100 text-slate-500 border-slate-200",
};

const STATUS_LABELS: Record<SlaStatus, string> = {
  ON_TRACK: "On Track",
  APPROACHING_BREACH: "Approaching Breach",
  BREACHED: "Breached",
  NOT_STARTED: "Not Started",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const APPROACHING_BREACH_THRESHOLD_SECONDS = 12 * 3600;

function getEffectiveSlaStatus(
  pilotStatus: string,
  slaStatus: SlaStatus,
  adjustedSeconds: number,
): SlaStatus {
  if (pilotStatus !== "CURATING") {
    return slaStatus;
  }
  if (adjustedSeconds <= 0) {
    return "BREACHED";
  }
  if (adjustedSeconds <= APPROACHING_BREACH_THRESHOLD_SECONDS) {
    return "APPROACHING_BREACH";
  }
  return slaStatus;
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0h 0m";
  if (totalSeconds < 60) return "< 1m";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function formatOverdueDuration(
  deadlineIso: string | null,
  checkedAtIso: string,
  elapsedSecondsOffset: number,
): string | null {
  if (!deadlineIso) return null;
  const deadlineMs = Date.parse(deadlineIso);
  const checkedAtMs = Date.parse(checkedAtIso);
  if (Number.isNaN(deadlineMs) || Number.isNaN(checkedAtMs)) return null;

  const overdueSeconds = Math.floor(
    (checkedAtMs + elapsedSecondsOffset * 1000 - deadlineMs) / 1000,
  );
  if (overdueSeconds <= 0) return null;
  return `(+${formatDuration(overdueSeconds)})`;
}

export function SlaCountdownBadge({
  sla,
  elapsedSecondsOffset = 0,
}: SlaCountdownBadgeProps) {
  if (!sla) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        SLA unavailable
      </span>
    );
  }

  const adjustedSeconds = Math.max(
    0,
    sla.remaining_seconds - elapsedSecondsOffset,
  );
  const effectiveStatus = getEffectiveSlaStatus(
    sla.pilot_status,
    sla.sla_status,
    adjustedSeconds,
  );
  const countdownText =
    effectiveStatus === "BREACHED"
      ? (formatOverdueDuration(
          sla.curation_deadline_at,
          sla.checked_at,
          elapsedSecondsOffset,
        ) ?? "0h 0m")
      : formatDuration(adjustedSeconds);

  const tooltip = sla.curation_deadline_at
    ? `Deadline: ${new Date(sla.curation_deadline_at).toLocaleString()} (${sla.curation_deadline_at})`
    : "No curation deadline set";

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[effectiveStatus]}`}
    >
      <span>{STATUS_LABELS[effectiveStatus]}</span>
      {sla.pilot_status === "CURATING" && (
        <span className="font-mono">{countdownText}</span>
      )}
    </span>
  );
}
