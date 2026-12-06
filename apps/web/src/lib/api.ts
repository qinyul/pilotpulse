import type { HealthResponse, PilotRequestItem } from '@/types/api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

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
    return requestJson<HealthResponse>('/health');
  },

  listPilots(accessToken: string): Promise<{ data: PilotRequestItem[] }> {
    return requestJson<{ data: PilotRequestItem[] }>('/api/pilots', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  },
};
