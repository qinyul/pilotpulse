'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  MilestoneDetail,
  PilotHoursLedgerSummary,
  PilotSlaSnapshot,
  ReviewMilestoneInput,
} from '@pilotpulse/shared';
import { useAuthRedirect } from '@/hooks/useAuthRedirect';
import {
  fetchClientPilotMilestones,
  fetchClientPilotSla,
  fetchClientPilots,
  fetchPilotHoursSummary,
  reviewMilestoneDeliverable,
} from '@/lib/api/clientDashboard';
import type {
  ClientPilotOverview,
  DeliverableReviewActionState,
} from '@/types/clientDashboard';

export function useClientPilotTracker() {
  const { withAccessToken } = useAuthRedirect();

  const [pilots, setPilots] = useState<ClientPilotOverview[]>([]);
  const [selectedPilotId, setSelectedPilotId] = useState<string | null>(null);
  const [pilotsLoading, setPilotsLoading] = useState(true);
  const [pilotsError, setPilotsError] = useState<string | null>(null);

  const [hoursSummary, setHoursSummary] = useState<PilotHoursLedgerSummary | null>(null);
  const [milestones, setMilestones] = useState<MilestoneDetail[]>([]);
  const [sla, setSla] = useState<PilotSlaSnapshot | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [reviewState, setReviewState] = useState<DeliverableReviewActionState>({
    milestoneId: null,
    submitting: false,
    error: null,
    feedback: null,
  });

  const loadPilots = useCallback(async () => {
    setPilotsLoading(true);
    setPilotsError(null);
    try {
      const data = await withAccessToken((token) => fetchClientPilots(token));
      if (!data) return;
      setPilots(data);
      setSelectedPilotId((prev) => {
        if (prev && data.some((p) => p.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      setPilotsError(err instanceof Error ? err.message : 'Failed to load pilots.');
    } finally {
      setPilotsLoading(false);
    }
  }, [withAccessToken]);

  useEffect(() => {
    void loadPilots();
  }, [loadPilots]);

  const selectedPilot = pilots.find((p) => p.id === selectedPilotId) ?? null;

  const loadPilotDetails = useCallback(
    async (pilot: ClientPilotOverview, silent = false) => {
      if (!silent) {
        setDetailsLoading(true);
      }
      setDetailsError(null);
      try {
        const result = await withAccessToken(async (token) => {
          const [summaryData, milestonesData, slaData] = await Promise.all([
            fetchPilotHoursSummary(token, pilot.id),
            fetchClientPilotMilestones(token, pilot.id),
            pilot.status === 'CURATING'
              ? fetchClientPilotSla(token, pilot.id).catch(() => null)
              : Promise.resolve(null),
          ]);
          return { summaryData, milestonesData, slaData };
        });

        if (!result) return;
        setHoursSummary(result.summaryData);
        setMilestones(result.milestonesData);
        setSla(result.slaData);
      } catch (err) {
        setDetailsError(
          err instanceof Error ? err.message : 'Failed to load pilot sprint details.',
        );
      } finally {
        if (!silent) {
          setDetailsLoading(false);
        }
      }
    },
    [withAccessToken],
  );

  useEffect(() => {
    if (!selectedPilot) {
      setHoursSummary(null);
      setMilestones([]);
      setSla(null);
      return;
    }
    void loadPilotDetails(selectedPilot);
  }, [selectedPilot, loadPilotDetails]);

  const reviewDeliverable = useCallback(
    async (milestoneId: string, payload: ReviewMilestoneInput): Promise<boolean> => {
      setReviewState({
        milestoneId,
        submitting: true,
        error: null,
        feedback: null,
      });

      try {
        const updated = await withAccessToken((token) =>
          reviewMilestoneDeliverable(token, milestoneId, payload),
        );
        if (!updated) return false;

        setReviewState({
          milestoneId: null,
          submitting: false,
          error: null,
          feedback: {
            type: 'success',
            message:
              payload.decision === 'APPROVED'
                ? `Approved "${updated.title}".`
                : `Requested revision on "${updated.title}".`,
          },
        });

        if (selectedPilot) {
          await loadPilotDetails(selectedPilot, true);
        }
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to submit review.';
        setReviewState({
          milestoneId,
          submitting: false,
          error: message,
          feedback: { type: 'error', message },
        });
        return false;
      }
    },
    [loadPilotDetails, selectedPilot, withAccessToken],
  );

  return {
    pilots,
    selectedPilot,
    selectedPilotId,
    setSelectedPilotId,
    pilotsLoading,
    pilotsError,
    reloadPilots: loadPilots,
    hoursSummary,
    milestones,
    sla,
    detailsLoading,
    detailsError,
    reloadDetails: selectedPilot ? () => loadPilotDetails(selectedPilot) : undefined,
    reviewState,
    reviewDeliverable,
  };
}
