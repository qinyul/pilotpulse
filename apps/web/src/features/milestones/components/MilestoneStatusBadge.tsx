'use client';

import { MILESTONE_STATUS_CONFIG } from '../statusConfig';
import type { MilestoneStatusBadgeProps } from '../types';

export function MilestoneStatusBadge({ status }: MilestoneStatusBadgeProps) {
  const meta = MILESTONE_STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClassName}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClassName}`} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
