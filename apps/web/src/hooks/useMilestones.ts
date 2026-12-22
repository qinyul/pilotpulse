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

function useMilestoneMutation<TArgs extends unknown[]>(
  requestFn: (token: string, ...args: TArgs) => Promise<MilestoneDetail>,
  fallbackErrorMessage: string,
  onSuccess?: (updated: MilestoneDetail) => void,
) {
  const { withAccessToken } = useAuthRedirect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (...args: TArgs): Promise<MilestoneDetail | null> => {
      setPending(true);
      setError(null);
      try {
        const updated = await withAccessToken((token) => requestFn(token, ...args));
        if (!updated) return null;
        onSuccess?.(updated);
        return updated;
      } catch (err) {
        setError(err instanceof Error ? err.message : fallbackErrorMessage);
        return null;
      } finally {
        setPending(false);
      }
    },
    [fallbackErrorMessage, onSuccess, requestFn, withAccessToken],
  );

  return { mutate, pending, error };
}

export function useStartMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  return useMilestoneMutation<[milestoneId: string, body?: StartMilestoneInput]>(
    startMilestoneRequest,
    'Failed to start milestone.',
    onSuccess,
  );
}

export function useSubmitMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  return useMilestoneMutation<[milestoneId: string, body: SubmitMilestoneInput]>(
    submitMilestoneRequest,
    'Failed to submit deliverable.',
    onSuccess,
  );
}

export function useReviewMilestone(onSuccess?: (updated: MilestoneDetail) => void) {
  return useMilestoneMutation<[milestoneId: string, body: ReviewMilestoneInput]>(
    reviewMilestoneRequest,
    'Failed to submit review.',
    onSuccess,
  );
}
