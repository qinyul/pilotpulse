import { API_ENDPOINTS, buildApiPath } from '@pilotpulse/shared';
import { API_BASE_URL, MATCHING_API_BASE_URL } from '@/lib/config';
import type {
  AssignTalentResponse,
  CuratingPilot,
  PilotRecommendationsResponse,
  PilotSlaSnapshot,
} from './types';

async function authorizedJson<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload?.error?.message ??
      payload?.detail ??
      payload?.message ??
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export async function fetchCuratingPilots(token: string): Promise<CuratingPilot[]> {
  const url = `${API_BASE_URL}${API_ENDPOINTS.pilots.base}?status=CURATING`;
  const res = await authorizedJson<{ data: CuratingPilot[] }>(url, token);
  return res.data.filter((pilot) => pilot.status === 'CURATING');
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
