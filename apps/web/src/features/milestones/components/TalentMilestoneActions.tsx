'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { submitMilestoneSchema, type SubmitMilestoneInput } from '@pilotpulse/shared';
import type { TalentMilestoneActionsProps } from '../types';

export function TalentMilestoneActions({
  milestone,
  canUpdate,
  starting,
  submitting,
  error,
  onStart,
  onSubmit,
}: TalentMilestoneActionsProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SubmitMilestoneInput>({
    resolver: zodResolver(submitMilestoneSchema),
    defaultValues: {
      deliverableUrl: milestone.deliverableUrl ?? '',
      note: '',
    },
  });

  if (!canUpdate) {
    return null;
  }

  const isReadOnly =
    milestone.status === 'SUBMITTED' ||
    milestone.status === 'APPROVED' ||
    milestone.status === 'COMPLETED';

  if (isReadOnly) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        {milestone.status === 'SUBMITTED'
          ? 'Deliverable submitted and awaiting client review.'
          : 'This milestone has been approved and is now read-only.'}
      </div>
    );
  }

  const canStart = milestone.status === 'PENDING' || milestone.status === 'REVISION';

  async function handleFormSubmit(values: SubmitMilestoneInput) {
    await onSubmit(milestone.id, values);
  }

  return (
    <div className="space-y-4">
      {milestone.status === 'REVISION' && milestone.latestRevisionNote && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-semibold">Revision Requested</p>
          <p className="mt-1 whitespace-pre-wrap">{milestone.latestRevisionNote}</p>
          {(milestone.latestRevisionBy || milestone.latestRevisionAt) && (
            <p className="mt-2 text-xs text-amber-800">
              {milestone.latestRevisionBy ? `By ${milestone.latestRevisionBy}` : ''}
              {milestone.latestRevisionAt
                ? ` · ${new Date(milestone.latestRevisionAt).toLocaleString()}`
                : ''}
            </p>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {canStart && (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3">
          <span className="text-xs text-slate-600">
            {milestone.status === 'PENDING'
              ? 'Ready to begin this milestone?'
              : 'Resume work on the requested revisions.'}
          </span>
          <button
            type="button"
            disabled={starting || submitting}
            onClick={() => void onStart(milestone.id)}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {starting ? 'Starting...' : 'Start Work'}
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-3">
        <div>
          <label
            htmlFor={`deliverable-url-${milestone.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Deliverable URL
          </label>
          <input
            id={`deliverable-url-${milestone.id}`}
            type="url"
            placeholder="https://github.com/org/repo/pull/42"
            {...register('deliverableUrl')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          {errors.deliverableUrl && (
            <p className="mt-1 text-xs text-rose-600">{errors.deliverableUrl.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor={`submission-note-${milestone.id}`}
            className="block text-xs font-medium text-slate-700"
          >
            Submission Note (optional)
          </label>
          <textarea
            id={`submission-note-${milestone.id}`}
            rows={3}
            placeholder="Summary of completed deliverable, test evidence, or notes for the client..."
            {...register('note')}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          {errors.note && <p className="mt-1 text-xs text-rose-600">{errors.note.message}</p>}
        </div>

        <button
          type="submit"
          disabled={submitting || starting}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting ? 'Submitting...' : 'Submit Deliverable'}
        </button>
      </form>
    </div>
  );
}
