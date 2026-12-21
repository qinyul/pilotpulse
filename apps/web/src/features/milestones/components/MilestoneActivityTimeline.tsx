'use client';

import { MilestoneStatusBadge } from './MilestoneStatusBadge';
import type { MilestoneActivityTimelineProps } from '../types';

export function MilestoneActivityTimeline({ logs }: MilestoneActivityTimelineProps) {
  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
        No activity recorded yet for this milestone.
      </div>
    );
  }

  return (
    <ol className="space-y-3" aria-label="Milestone activity timeline">
      {logs.map((log) => (
        <li key={log.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-900">
                {log.actor?.fullName ?? 'Team Member'}
              </span>
              {log.actor?.role && (
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                  {log.actor.role}
                </span>
              )}
            </div>
            <time dateTime={log.createdAt} className="text-xs text-slate-500">
              {new Date(log.createdAt).toLocaleString()}
            </time>
          </div>

          {log.previousStatus && log.newStatus && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <MilestoneStatusBadge status={log.previousStatus} />
              <span className="text-slate-400" aria-hidden="true">
                &rarr;
              </span>
              <MilestoneStatusBadge status={log.newStatus} />
            </div>
          )}

          {log.deliverableUrl && (
            <p className="mt-2 text-xs">
              <span className="font-medium text-slate-600">Deliverable: </span>
              <a
                href={log.deliverableUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-indigo-600 underline hover:text-indigo-800"
              >
                {log.deliverableUrl}
              </a>
            </p>
          )}

          {log.note && (
            <p className="mt-2 whitespace-pre-wrap rounded bg-white p-2.5 text-slate-700">
              {log.note}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
