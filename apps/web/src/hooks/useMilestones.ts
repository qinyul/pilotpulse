'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  MilestoneDetail,
  ReviewMilestoneInput,
  StartMilestoneInput,
  SubmitMilestoneInput,
} from '@pilotpulse/shared';
import { useAuthRedirect } from '@/hooks/useAuthRedirect';
import {
  fetchPilotMilestones,
  reviewMilestoneRequest,
  startMilestoneRequest,
  submitMilestoneRequest,
} from '@/lib/api/milestones';

export function usePilotMilestones(pilotId: string) {
  const { withAccessToken } = useAuthRedirect();
  const [milestones, setMilestones] = useState<MilestoneDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await withAccessToken((token) => fetchPilotMilestones(token, pilotId));
      if (!data) return;
      setMilestones(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load milestones.');
    } finally {
      setLoading(false);
    }
  }, [pilotId, withAccessToken]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const replaceMilestone = useCallback((updated: MilestoneDetail) => {
    setMilestones((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  }, []);

  return { milestones, loading, error, refetch, replaceMilestone };
}

export function useStartMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  const { withAccessToken } = useAuthRedirect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (milestoneId: string, body?: StartMilestoneInput) => {
      setPending(true);
      setError(null);
      try {
        const updated = await withAccessToken((token) =>
          startMilestoneRequest(token, milestoneId, body),
        );
        if (!updated) return null;
        onSuccess?.(updated);
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to start milestone.';
        setError(msg);
        throw err;
      } finally {
        setPending(false);
      }
    },
    [onSuccess, withAccessToken],
  );

  return { mutate, pending, error };
}

export function useSubmitMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  const { withAccessToken } = useAuthRedirect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (milestoneId: string, body: SubmitMilestoneInput) => {
      setPending(true);
      setError(null);
      try {
        const updated = await withAccessToken((token) =>
          submitMilestoneRequest(token, milestoneId, body),
        );
        if (!updated) return null;
        onSuccess?.(updated);
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to submit deliverable.';
        setError(msg);
        throw err;
      } finally {
        setPending(false);
      }
    },
    [onSuccess, withAccessToken],
  );

  return { mutate, pending, error };
}

export function useReviewMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  const { withAccessToken } = useAuthRedirect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (milestoneId: string, body: ReviewMilestoneInput) => {
      setPending(true);
      setError(null);
      try {
        const updated = await withAccessToken((token) =>
          reviewMilestoneRequest(token, milestoneId, body),
        );
        if (!updated) return null;
        onSuccess?.(updated);
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to submit review.';
        setError(msg);
        throw err;
      } finally {
        setPending(false);
      }
    },
    [onSuccess, withAccessToken],
  );

  return { mutate, pending, error };
}
