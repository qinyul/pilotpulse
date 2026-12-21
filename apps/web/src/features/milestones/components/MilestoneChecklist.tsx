'use client';

import { useState } from 'react';
import {
  usePilotMilestones,
  useReviewMilestone,
  useStartMilestone,
  useSubmitMilestone,
} from '@/hooks/useMilestones';
import { ClientMilestoneReview } from './ClientMilestoneReview';
import { MilestoneActivityTimeline } from './MilestoneActivityTimeline';
import { MilestoneStatusBadge } from './MilestoneStatusBadge';
import { TalentMilestoneActions } from './TalentMilestoneActions';
import type { MilestoneChecklistProps } from '../types';

export function MilestoneChecklist({
  pilotId,
  userRole,
  canUpdate = userRole === 'TALENT' || userRole === 'ADMIN',
  canReview = userRole === 'CLIENT' || userRole === 'ADMIN',
}: MilestoneChecklistProps) {
  const { milestones, loading, error, refetch, replaceMilestone } = usePilotMilestones(pilotId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const startMutation = useStartMilestone(replaceMilestone);
  const submitMutation = useSubmitMilestone(replaceMilestone);
  const reviewMutation = useReviewMilestone(replaceMilestone);

  const selectedMilestone =
    milestones.find((m) => m.id === selectedId) ?? milestones[0] ?? null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Milestones ({milestones.length})
            </h2>
            <p className="text-xs text-slate-500">Deliverables checklist &amp; status</p>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={loading}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        {loading && milestones.length === 0 ? (
          <div className="space-y-3" aria-label="Loading milestones">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-20 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : milestones.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            No milestones defined for this pilot yet.
          </div>
        ) : (
          <ul className="space-y-3">
            {milestones.map((milestone) => {
              const isSelected = milestone.id === selectedMilestone?.id;
              return (
                <li key={milestone.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(milestone.id)}
                    className={`w-full rounded-lg border p-4 text-left transition ${
                      isSelected
                        ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{milestone.title}</h3>
                      <MilestoneStatusBadge status={milestone.status} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      {milestone.dueDate && (
                        <span>Due {new Date(milestone.dueDate).toLocaleDateString()}</span>
                      )}
                      {milestone.deliverableUrl && (
                        <span className="font-medium text-indigo-600">Deliverable attached</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
        {selectedMilestone ? (
          <div className="space-y-6">
            <div className="border-b border-slate-200 pb-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {selectedMilestone.title}
                  </h2>
                  {selectedMilestone.dueDate && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Due {new Date(selectedMilestone.dueDate).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <MilestoneStatusBadge status={selectedMilestone.status} />
              </div>

              {selectedMilestone.description && (
                <p className="mt-3 text-sm text-slate-700">{selectedMilestone.description}</p>
              )}

              {selectedMilestone.deliverableUrl && (
                <p className="mt-3 text-xs">
                  <span className="font-medium text-slate-600">Current Deliverable: </span>
                  <a
                    href={selectedMilestone.deliverableUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-indigo-600 underline hover:text-indigo-800"
                  >
                    {selectedMilestone.deliverableUrl}
                  </a>
                </p>
              )}
            </div>

            <TalentMilestoneActions
              key={`talent-${selectedMilestone.id}-${selectedMilestone.updatedAt}`}
              milestone={selectedMilestone}
              canUpdate={canUpdate}
              starting={startMutation.pending}
              submitting={submitMutation.pending}
              error={startMutation.error ?? submitMutation.error}
              onStart={async (id) => {
                await startMutation.mutate(id);
              }}
              onSubmit={async (id, payload) => {
                await submitMutation.mutate(id, payload);
              }}
            />

            <ClientMilestoneReview
              key={`client-${selectedMilestone.id}-${selectedMilestone.updatedAt}`}
              milestone={selectedMilestone}
              canReview={canReview}
              reviewing={reviewMutation.pending}
              error={reviewMutation.error}
              onReview={async (id, payload) => {
                await reviewMutation.mutate(id, payload);
              }}
            />

            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Activity &amp; Review History
              </h3>
              <MilestoneActivityTimeline logs={selectedMilestone.activityLogs} />
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            Select a milestone to inspect deliverables and activity history.
          </div>
        )}
      </section>
    </div>
  );
}
