const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'CLIENT' | 'TALENT' | 'ADMIN';
  organizationId: string | null;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface PilotRequestItem {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  requiredSkills: string[];
  budgetHours: number;
  status: 'DRAFT' | 'CURATING' | 'ACTIVE_PILOT' | 'COMPLETED';
  curationDeadlineAt: string | null;
  createdAt: string;
}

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

  login(email: string, password: string): Promise<LoginResponse> {
    return requestJson<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  listPilots(accessToken: string): Promise<{ data: PilotRequestItem[] }> {
    return requestJson<{ data: PilotRequestItem[] }>('/api/pilots', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  },
};
