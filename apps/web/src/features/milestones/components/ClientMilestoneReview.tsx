'use client';

import { useState } from 'react';
import { MILESTONE_REVISION_NOTE_MIN_LENGTH } from '@pilotpulse/shared';
import type { ClientMilestoneReviewProps } from '../types';

export function ClientMilestoneReview({
  milestone,
  canReview,
  reviewing,
  error,
  onReview,
}: ClientMilestoneReviewProps) {
  const [note, setNote] = useState('');

  if (!canReview) {
    return null;
  }

  if (milestone.status !== 'SUBMITTED') {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        {milestone.status === 'APPROVED' || milestone.status === 'COMPLETED'
          ? 'This milestone has been approved.'
          : 'Review actions become available once talent submits a deliverable.'}
      </div>
    );
  }

  const trimmedNote = note.trim();
  const canRequestRevision = trimmedNote.length >= MILESTONE_REVISION_NOTE_MIN_LENGTH;

  async function handleApprove() {
    const updated = await onReview(milestone.id, {
      decision: 'APPROVED',
      note: trimmedNote.length > 0 ? trimmedNote : undefined,
    });
    if (updated) {
      setNote('');
    }
  }

  async function handleRequestRevision() {
    if (!canRequestRevision) return;
    const updated = await onReview(milestone.id, {
      decision: 'REVISION',
      note: trimmedNote,
    });
    if (updated) {
      setNote('');
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Client Deliverable Review</h3>
        {milestone.deliverableUrl && (
          <p className="mt-1 text-xs">
            <span className="font-medium text-slate-600">Submitted link: </span>
            <a
              href={milestone.deliverableUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-indigo-600 underline hover:text-indigo-800"
            >
              {milestone.deliverableUrl}
            </a>
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor={`review-note-${milestone.id}`}
          className="block text-xs font-medium text-slate-700"
        >
          Review / Revision Note (required to request revision, min{' '}
          {MILESTONE_REVISION_NOTE_MIN_LENGTH} characters)
        </label>
        <textarea
          id={`review-note-${milestone.id}`}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add approval feedback or specify what needs revision..."
          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={reviewing}
          onClick={() => void handleApprove()}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {reviewing ? 'Saving...' : 'Approve Milestone'}
        </button>

        <button
          type="button"
          disabled={reviewing || !canRequestRevision}
          onClick={() => void handleRequestRevision()}
          className="rounded-md border border-amber-400 bg-amber-100 px-4 py-2 text-sm font-medium text-amber-950 hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Request Revision
        </button>
      </div>
    </div>
  );
}
