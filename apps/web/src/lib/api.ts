import { API_ENDPOINTS } from '@pilotpulse/shared';
import { API_BASE_URL } from '@/lib/config';
import type { HealthResponse, PilotRequestItem } from '@/types/api';
import type { CreatePilotRequestPayload } from '@/types/pilot-intake';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  const payload = await response.json();
  if (!response.ok) {
    const message = payload?.error?.message ?? `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload as T;
}

export const apiClient = {
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>(API_ENDPOINTS.health);
  },

  listPilots(accessToken: string): Promise<{ data: PilotRequestItem[] }> {
    return requestJson<{ data: PilotRequestItem[] }>(API_ENDPOINTS.pilots.base, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  },

  createPilotRequest(
    payload: CreatePilotRequestPayload,
    accessToken: string,
  ): Promise<{ data: PilotRequestItem }> {
    return requestJson<{ data: PilotRequestItem }>(API_ENDPOINTS.pilots.base, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
  },
};
