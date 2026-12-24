'use client';

import { useState } from 'react';
import {
  MILESTONE_REVISION_NOTE_MIN_LENGTH,
  reviewMilestoneSchema,
} from '@pilotpulse/shared';
import type { DeliverableActionCenterProps } from '@/types/clientDashboard';

export function DeliverableActionCenter({
  milestones,
  loading,
  reviewState,
  onReview,
}: DeliverableActionCenterProps) {
  const [notesByMilestone, setNotesByMilestone] = useState<Record<string, string>>({});
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const submittedMilestones = milestones.filter((m) => m.status === 'SUBMITTED');

  if (loading && milestones.length === 0) {
    return (
      <section
        aria-label="Loading deliverable action center"
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="h-5 w-52 animate-pulse rounded bg-slate-100" />
        <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100" />
      </section>
    );
  }

  async function handleDecision(milestoneId: string, decision: 'APPROVED' | 'REVISION') {
    const rawNote = notesByMilestone[milestoneId] ?? '';
    const parsed = reviewMilestoneSchema.safeParse({
      decision,
      note: rawNote.trim().length > 0 ? rawNote : undefined,
    });

    if (!parsed.success) {
      const noteError = parsed.error.flatten().fieldErrors.note?.[0] ?? 'Invalid review input.';
      setValidationErrors((prev) => ({ ...prev, [milestoneId]: noteError }));
      return;
    }

    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[milestoneId];
      return next;
    });

    const ok = await onReview(milestoneId, parsed.data);
    if (ok) {
      setNotesByMilestone((prev) => ({ ...prev, [milestoneId]: '' }));
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Deliverable Approval Action Center ({submittedMilestones.length})
          </h3>
          <p className="text-xs text-slate-500">
            Review submitted deliverables to approve or request revisions.
          </p>
        </div>
      </div>

      {reviewState.feedback && (
        <div
          role={reviewState.feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-3 py-2 text-sm ${
            reviewState.feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {reviewState.feedback.message}
        </div>
      )}

      {submittedMilestones.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          No submitted deliverables awaiting your review right now.
        </div>
      ) : (
        <ul className="space-y-4">
          {submittedMilestones.map((milestone) => {
            const note = notesByMilestone[milestone.id] ?? '';
            const trimmedLen = note.trim().length;
            const isBusy = reviewState.submitting && reviewState.milestoneId === milestone.id;
            const canRequestRevision = trimmedLen >= MILESTONE_REVISION_NOTE_MIN_LENGTH;

            return (
              <li
                key={milestone.id}
                className="space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/30 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{milestone.title}</h4>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Billable hours: {milestone.loggedHours}h / {milestone.estimatedHours}h est.
                    </p>
                  </div>
                  {milestone.deliverableUrl && (
                    <a
                      href={milestone.deliverableUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                    >
                      Open Deliverable &nearr;
                    </a>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={`action-center-note-${milestone.id}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Feedback / Revision Note (required for revision, min{' '}
                    {MILESTONE_REVISION_NOTE_MIN_LENGTH} chars)
                  </label>
                  <textarea
                    id={`action-center-note-${milestone.id}`}
                    rows={2}
                    value={note}
                    onChange={(e) =>
                      setNotesByMilestone((prev) => ({ ...prev, [milestone.id]: e.target.value }))
                    }
                    placeholder="Optional note for approval, or explain what needs revision..."
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                  {validationErrors[milestone.id] && (
                    <p className="mt-1 text-xs text-rose-600">{validationErrors[milestone.id]}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDecision(milestone.id, 'APPROVED')}
                    className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isBusy ? 'Saving...' : 'Approve Deliverable'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !canRequestRevision}
                    onClick={() => void handleDecision(milestone.id, 'REVISION')}
                    className="rounded-md border border-amber-400 bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Request Revision
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
