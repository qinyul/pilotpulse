import {
  API_ENDPOINTS,
  buildApiPath,
  type MilestoneDetail,
  type PilotHoursLedgerSummary,
  type PilotSlaSnapshot,
  type ReviewMilestoneInput,
} from '@pilotpulse/shared';
import { authorizedJson } from '@/lib/api/client';
import { fetchPilotMilestones, reviewMilestoneRequest } from '@/lib/api/milestones';
import { API_BASE_URL, MATCHING_API_BASE_URL } from '@/lib/config';
import type { ClientPilotOverview } from '@/types/clientDashboard';

export async function fetchClientPilots(token: string): Promise<ClientPilotOverview[]> {
  const res = await authorizedJson<{ data: ClientPilotOverview[] }>(
    `${API_BASE_URL}${API_ENDPOINTS.pilots.base}`,
    token,
  );
  return res.data;
}

export async function fetchPilotHoursSummary(
  token: string,
  pilotId: string,
): Promise<PilotHoursLedgerSummary> {
  const path = buildApiPath(API_ENDPOINTS.pilots.hours_summary, { id: pilotId });
  const res = await authorizedJson<{ data: PilotHoursLedgerSummary }>(
    `${API_BASE_URL}${path}`,
    token,
  );
  return res.data;
}

export async function fetchClientPilotSla(
  token: string,
  pilotId: string,
): Promise<PilotSlaSnapshot> {
  const path = buildApiPath(API_ENDPOINTS.pilots.sla, { id: pilotId });
  return authorizedJson<PilotSlaSnapshot>(`${MATCHING_API_BASE_URL}${path}`, token);
}

export async function fetchClientPilotMilestones(
  token: string,
  pilotId: string,
): Promise<MilestoneDetail[]> {
  return fetchPilotMilestones(token, pilotId);
}

export async function reviewMilestoneDeliverable(
  token: string,
  milestoneId: string,
  payload: ReviewMilestoneInput,
): Promise<MilestoneDetail> {
  return reviewMilestoneRequest(token, milestoneId, payload);
}
