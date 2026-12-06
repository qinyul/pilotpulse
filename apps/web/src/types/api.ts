export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  timestamp: string;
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
