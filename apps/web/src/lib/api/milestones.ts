import {
  API_ENDPOINTS,
  buildApiPath,
  type LogMilestoneHoursInput,
  type MilestoneActivityEntryType,
  type MilestoneCapSummary,
  type MilestoneDetail,
  type ReviewMilestoneInput,
  type StartMilestoneInput,
  type SubmitMilestoneInput,
} from '@pilotpulse/shared';
import { ApiError, authorizedJson } from '@/lib/api/client';
import { API_BASE_URL } from '@/lib/config';

export { ApiError as MilestoneApiError };

export async function fetchPilotMilestones(
  token: string,
  pilotId: string,
): Promise<MilestoneDetail[]> {
  const path = buildApiPath(API_ENDPOINTS.pilots.milestones, { id: pilotId });
  const res = await authorizedJson<{ data: MilestoneDetail[] }>(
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
  const res = await authorizedJson<{ data: MilestoneDetail }>(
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
  const res = await authorizedJson<{ data: MilestoneDetail }>(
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
  const res = await authorizedJson<{ data: MilestoneDetail }>(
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
  const res = await authorizedJson<{ data: MilestoneDetail }>(
    `${API_BASE_URL}${path}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
  return res.data;
}

export async function logMilestoneHoursRequest(
  token: string,
  milestoneId: string,
  body: LogMilestoneHoursInput,
): Promise<{
  milestone: MilestoneDetail;
  entryType: MilestoneActivityEntryType;
  capSummary: MilestoneCapSummary;
  remainingCapHours: number;
  pilotCapHours: number;
}> {
  const path = buildApiPath(API_ENDPOINTS.milestones.hours, { id: milestoneId });
  const res = await authorizedJson<{
    data: {
      milestone: MilestoneDetail;
      entryType: MilestoneActivityEntryType;
      capSummary: MilestoneCapSummary;
      remainingCapHours: number;
      pilotCapHours: number;
    };
  }>(`${API_BASE_URL}${path}`, token, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.data;
}
