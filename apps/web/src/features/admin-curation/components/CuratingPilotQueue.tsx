'use client';

import { useMemo, useState } from 'react';
import type { CuratingPilotQueueProps, PilotQueueItem } from '../types';
import { SlaCountdownBadge } from './SlaCountdownBadge';

function urgencyScore(item: PilotQueueItem): number {
  if (item.sla?.sla_status === 'BREACHED') return -1;
  if (item.sla) return item.sla.remaining_seconds;
  if (item.pilot.curationDeadlineAt) {
    return new Date(item.pilot.curationDeadlineAt).getTime();
  }
  return Number.MAX_SAFE_INTEGER;
}

export function CuratingPilotQueue({
  items,
  selectedPilotId,
  loading,
  elapsedSecondsOffset,
  onSelect,
  onRefresh,
}: CuratingPilotQueueProps) {
  const [query, setQuery] = useState('');

  const filteredAndSorted = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = normalized
      ? items.filter(
          ({ pilot }) =>
            pilot.title.toLowerCase().includes(normalized) ||
            (pilot.organization?.name ?? '').toLowerCase().includes(normalized) ||
            pilot.requiredSkills.some((skill) => skill.toLowerCase().includes(normalized)),
        )
      : items;

    return [...filtered].sort((a, b) => urgencyScore(a) - urgencyScore(b));
  }, [items, query]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            CURATING Queue ({items.length})
          </h2>
          <p className="text-xs text-slate-500">Sorted by 48-hour SLA urgency</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="mb-4">
        <label htmlFor="pilot-queue-search" className="sr-only">
          Filter pilots
        </label>
        <input
          id="pilot-queue-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, org, or skill..."
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
      </div>

      {loading && items.length === 0 ? (
        <div className="space-y-3" aria-label="Loading curation queue">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          {items.length === 0
            ? 'No pilots are currently awaiting curation.'
            : 'No pilots match your search filter.'}
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredAndSorted.map(({ pilot, sla }) => {
            const isSelected = pilot.id === selectedPilotId;
            return (
              <li key={pilot.id}>
                <button
                  type="button"
                  onClick={() => onSelect(pilot.id)}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-50 ring-1 ring-slate-900'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{pilot.title}</h3>
                    <SlaCountdownBadge sla={sla} elapsedSecondsOffset={elapsedSecondsOffset} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {pilot.organization?.name ?? 'Organization'} &middot; {pilot.budgetHours} hrs
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {pilot.requiredSkills.slice(0, 4).map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
