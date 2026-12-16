'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FRONTEND_ROUTES, type TalentRecommendation } from '@pilotpulse/shared';
import { getCurrentSession } from '@/lib/auth';
import {
  UnauthorizedError,
  assignTalentToPilot,
  fetchCuratingPilots,
  fetchPilotRecommendations,
  fetchPilotSla,
} from '../api';
import type { PilotQueueItem } from '../types';
import { CuratingPilotQueue } from './CuratingPilotQueue';
import { SlaCountdownBadge } from './SlaCountdownBadge';
import { TalentRecommendationList } from './TalentRecommendationList';

const TICK_INTERVAL_MS = 60_000;

export function AdminCurationWorkbench() {
  const router = useRouter();
  const pathname = usePathname();
  const [queueItems, setQueueItems] = useState<PilotQueueItem[]>([]);
  const [selectedPilotId, setSelectedPilotId] = useState<string | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);

  const [recommendations, setRecommendations] = useState<TalentRecommendation[]>([]);
  const [targetHourlyRate, setTargetHourlyRate] = useState<string | null>(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);

  const [assigningTalentId, setAssigningTalentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [elapsedSecondsOffset, setElapsedSecondsOffset] = useState(0);

  const redirectToLogin = useCallback(() => {
    router.replace(`${FRONTEND_ROUTES.public.login}?returnTo=${encodeURIComponent(pathname)}`);
  }, [pathname, router]);

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    setQueueError(null);
    try {
      const session = await getCurrentSession();
      if (!session?.access_token) {
        redirectToLogin();
        return;
      }

      const pilots = await fetchCuratingPilots(session.access_token);
      const slaResults = await Promise.allSettled(
        pilots.map((pilot) => fetchPilotSla(session.access_token, pilot.id)),
      );

      if (
        slaResults.some(
          (res) => res.status === 'rejected' && res.reason instanceof UnauthorizedError,
        )
      ) {
        redirectToLogin();
        return;
      }

      const items: PilotQueueItem[] = pilots.map((pilot, idx) => {
        const res = slaResults[idx];
        return {
          pilot,
          sla: res && res.status === 'fulfilled' ? res.value : null,
        };
      });

      setQueueItems(items);
      setElapsedSecondsOffset(0);
      setSelectedPilotId((prev) => {
        if (prev && items.some((item) => item.pilot.id === prev)) return prev;
        return items[0]?.pilot.id ?? null;
      });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        redirectToLogin();
        return;
      }
      setQueueError(err instanceof Error ? err.message : 'Failed to load curation queue.');
    } finally {
      setQueueLoading(false);
    }
  }, [redirectToLogin]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // 1-minute client-side ticker to keep displayed SLA badges fresh
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSecondsOffset((prev) => prev + 60);
    }, TICK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!selectedPilotId) {
      setRecommendations([]);
      setTargetHourlyRate(null);
      return;
    }

    let cancelled = false;
    async function loadRecommendations(pilotId: string) {
      setRecsLoading(true);
      setRecsError(null);
      try {
        const session = await getCurrentSession();
        if (!session?.access_token) {
          redirectToLogin();
          return;
        }

        const res = await fetchPilotRecommendations(session.access_token, pilotId);
        if (!cancelled) {
          setRecommendations(res.recommendations);
          setTargetHourlyRate(res.target_hourly_rate);
        }
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          redirectToLogin();
          return;
        }
        if (!cancelled) {
          setRecsError(
            err instanceof Error ? err.message : 'Failed to load talent recommendations.',
          );
          setRecommendations([]);
        }
      } finally {
        if (!cancelled) {
          setRecsLoading(false);
        }
      }
    }

    void loadRecommendations(selectedPilotId);
    return () => {
      cancelled = true;
    };
  }, [selectedPilotId, redirectToLogin]);

  const selectedItem = queueItems.find((item) => item.pilot.id === selectedPilotId) ?? null;

  async function handleAssignTalent(talentId: string, matchScore: number) {
    if (!selectedItem) return;
    setAssigningTalentId(talentId);
    setFeedback(null);

    try {
      const session = await getCurrentSession();
      if (!session?.access_token) {
        redirectToLogin();
        return;
      }

      await assignTalentToPilot(session.access_token, selectedItem.pilot.id, talentId, matchScore);

      const assignedTitle = selectedItem.pilot.title;
      const remaining = queueItems.filter((item) => item.pilot.id !== selectedItem.pilot.id);
      setQueueItems(remaining);
      setSelectedPilotId(remaining[0]?.pilot.id ?? null);

      setFeedback({
        type: 'success',
        message: `Assigned talent to "${assignedTitle}" and transitioned pilot to ACTIVE_PILOT.`,
      });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        redirectToLogin();
        return;
      }
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to assign talent.',
      });
    } finally {
      setAssigningTalentId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Admin Curation Workbench
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Monitor 48-hour curation SLAs, review ranked talent recommendations, and assign talent in
          one click.
        </p>
      </div>

      {queueError && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {queueError}
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <CuratingPilotQueue
            items={queueItems}
            selectedPilotId={selectedPilotId}
            loading={queueLoading}
            elapsedSecondsOffset={elapsedSecondsOffset}
            onSelect={setSelectedPilotId}
            onRefresh={() => void loadQueue()}
          />
        </div>

        <div className="lg:col-span-7">
          {selectedItem ? (
            <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {selectedItem.pilot.title}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selectedItem.pilot.organization?.name ?? 'Organization'} &middot;{' '}
                      {selectedItem.pilot.budgetHours} hrs cap
                      {selectedItem.pilot.budgetUsdCap
                        ? ` · $${selectedItem.pilot.budgetUsdCap} USD cap`
                        : ''}
                    </p>
                  </div>
                  <SlaCountdownBadge
                    sla={selectedItem.sla}
                    elapsedSecondsOffset={elapsedSecondsOffset}
                  />
                </div>

                <p className="mt-3 text-sm text-slate-700">{selectedItem.pilot.description}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {selectedItem.pilot.requiredSkills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <TalentRecommendationList
                pilot={selectedItem.pilot}
                recommendations={recommendations}
                targetHourlyRate={targetHourlyRate}
                loading={recsLoading}
                error={recsError}
                assigningTalentId={assigningTalentId}
                onAssign={handleAssignTalent}
              />
            </section>
          ) : (
            <section className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Select a pilot from the CURATING queue to inspect its brief and ranked talent
              recommendations.
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
