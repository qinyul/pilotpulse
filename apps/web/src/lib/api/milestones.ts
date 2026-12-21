import {
  API_ENDPOINTS,
  buildApiPath,
  type MilestoneDetail,
  type ReviewMilestoneInput,
  type StartMilestoneInput,
  type SubmitMilestoneInput,
} from '@pilotpulse/shared';
import { API_BASE_URL } from '@/lib/config';

export class MilestoneApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'MilestoneApiError';
    this.status = status;
    this.code = code;
  }
}

async function authorizedMilestoneJson<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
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
      payload?.message ??
      `Request failed with status ${response.status}`;
    throw new MilestoneApiError(response.status, message, payload?.error?.code);
  }

  return payload as T;
}

export async function fetchPilotMilestones(
  token: string,
  pilotId: string,
): Promise<MilestoneDetail[]> {
  const path = buildApiPath(API_ENDPOINTS.pilots.milestones, { id: pilotId });
  const res = await authorizedMilestoneJson<{ data: MilestoneDetail[] }>(
    `${API_BASE_URL}${path}`,
    token,
  );
  return res.data;
}

export async function fetchMilestoneById(
  token: string,
  milestoneId: string,
): Promise<MilestoneDetail> {
  const path = buildApiPath(API_ENDPOINTS.milestones.by_id, { id: milestoneId });
  const res = await authorizedMilestoneJson<{ data: MilestoneDetail }>(
    `${API_BASE_URL}${path}`,
    token,
  );
  return res.data;
}

export async function startMilestoneRequest(
  token: string,
  milestoneId: string,
  body: StartMilestoneInput = {},
): Promise<MilestoneDetail> {
  const path = buildApiPath(API_ENDPOINTS.milestones.start, { id: milestoneId });
  const res = await authorizedMilestoneJson<{ data: MilestoneDetail }>(
    `${API_BASE_URL}${path}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function submitMilestoneRequest(
  token: string,
  milestoneId: string,
  body: SubmitMilestoneInput,
): Promise<MilestoneDetail> {
  const path = buildApiPath(API_ENDPOINTS.milestones.submit, { id: milestoneId });
  const res = await authorizedMilestoneJson<{ data: MilestoneDetail }>(
    `${API_BASE_URL}${path}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function reviewMilestoneRequest(
  token: string,
  milestoneId: string,
  body: ReviewMilestoneInput,
): Promise<MilestoneDetail> {
  const path = buildApiPath(API_ENDPOINTS.milestones.review, { id: milestoneId });
  const res = await authorizedMilestoneJson<{ data: MilestoneDetail }>(
    `${API_BASE_URL}${path}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}
