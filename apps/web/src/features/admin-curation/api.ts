import {
  API_ENDPOINTS,
  buildApiPath,
  type AssignTalentResponse,
  type CuratingPilot,
  type PilotRecommendationsResponse,
  type PilotSlaSnapshot,
} from '@pilotpulse/shared';
import { authorizedJson } from '@/lib/api/client';
import { API_BASE_URL, MATCHING_API_BASE_URL } from '@/lib/config';

export async function fetchCuratingPilots(token: string): Promise<CuratingPilot[]> {
  const url = `${API_BASE_URL}${API_ENDPOINTS.pilots.base}?status=CURATING`;
  const res = await authorizedJson<{ data: CuratingPilot[] }>(url, token);
  return res.data;
}

export async function fetchPilotSla(
  token: string,
  pilotId: string,
): Promise<PilotSlaSnapshot> {
  const path = buildApiPath(API_ENDPOINTS.pilots.sla, { id: pilotId });
  return authorizedJson<PilotSlaSnapshot>(`${MATCHING_API_BASE_URL}${path}`, token);
}

export async function fetchPilotRecommendations(
  token: string,
  pilotId: string,
): Promise<PilotRecommendationsResponse> {
  const path = buildApiPath(API_ENDPOINTS.matching.recommendations, { id: pilotId });
  return authorizedJson<PilotRecommendationsResponse>(`${MATCHING_API_BASE_URL}${path}`, token);
}

export async function assignTalentToPilot(
  token: string,
  pilotId: string,
  talentId: string,
  matchScore = 0,
): Promise<AssignTalentResponse> {
  const path = buildApiPath(API_ENDPOINTS.pilots.assign, { id: pilotId });
  return authorizedJson<AssignTalentResponse>(`${API_BASE_URL}${path}`, token, {
    method: 'POST',
    body: JSON.stringify({ talentId, matchScore }),
  });
}
