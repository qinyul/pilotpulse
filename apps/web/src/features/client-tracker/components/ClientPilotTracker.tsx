"use client";

import { useClientPilotTracker } from "@/hooks/useClientPilotTracker";
import { CurationSlaBadge } from "./CurationSlaBadge";
import { DeliverableActionCenter } from "./DeliverableActionCenter";
import { PilotBudgetTracker } from "./PilotBudgetTracker";

const PILOT_STATUS_STYLES: Record<string, string> = {
  DRAFT: "border-slate-200 bg-slate-100 text-slate-700",
  CURATING: "border-amber-200 bg-amber-50 text-amber-900",
  ACTIVE_PILOT: "border-emerald-200 bg-emerald-50 text-emerald-800",
  COMPLETED: "border-indigo-200 bg-indigo-50 text-indigo-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-500",
};

export function ClientPilotTracker() {
  const {
    pilots,
    selectedPilot,
    selectedPilotId,
    setSelectedPilotId,
    pilotsLoading,
    pilotsError,
    reloadPilots,
    hoursSummary,
    milestones,
    sla,
    detailsLoading,
    detailsError,
    reloadDetails,
    reviewState,
    reviewDeliverable,
  } = useClientPilotTracker();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Live Pilot Tracker &amp; Sprint Progress
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Track active pilots, curation SLAs, billable hours burned, and
            deliverable approvals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reloadPilots()}
          disabled={pilotsLoading}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {pilotsLoading ? "Refreshing..." : "Refresh Pilots"}
        </button>
      </div>

      {pilotsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <span>{pilotsError}</span>
          <button
            type="button"
            onClick={() => void reloadPilots()}
            className="rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            Retry
          </button>
        </div>
      )}

      {pilotsLoading && pilots.length === 0 ? (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
          aria-label="Loading client pilots"
        >
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
      ) : pilots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            No active pilots yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Submit your first pilot brief below to start matching with vetted
            talent.
          </p>
          <a
            href="#pilot-intake-section"
            className="mt-4 inline-flex rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Create Pilot Intake
          </a>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {pilots.map((pilot) => {
              const isSelected = pilot.id === selectedPilotId;
              const statusStyle = PILOT_STATUS_STYLE_FALLBACK(pilot.status);
              return (
                <button
                  key={pilot.id}
                  type="button"
                  onClick={() => setSelectedPilotId(pilot.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {pilot.title}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusStyle}`}
                    >
                      {pilot.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {pilot.budgetHours}h cap
                    {pilot.matchedTalent?.fullName
                      ? ` · Matched: ${pilot.matchedTalent.fullName}`
                      : ""}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedPilot && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {selectedPilot.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {selectedPilot.description}
                  </p>
                </div>
                {selectedPilot.status === "CURATING" && (
                  <CurationSlaBadge
                    sla={sla}
                    curationDeadlineAt={selectedPilot.curationDeadlineAt}
                  />
                )}
              </div>

              {detailsError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                >
                  <span>{detailsError}</span>
                  {reloadDetails && (
                    <button
                      type="button"
                      onClick={() => void reloadDetails()}
                      className="rounded border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <PilotBudgetTracker
                summary={hoursSummary}
                milestones={milestones}
                loading={detailsLoading}
              />

              <DeliverableActionCenter
                milestones={milestones}
                loading={detailsLoading}
                reviewState={reviewState}
                onReview={reviewDeliverable}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PILOT_STATUS_STYLE_FALLBACK(status: string): string {
  return (
    PILOT_STATUS_STYLES[status] ??
    "border-slate-200 bg-slate-100 text-slate-700"
  );
}
