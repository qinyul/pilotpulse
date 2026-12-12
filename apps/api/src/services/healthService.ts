import { healthRepository } from '../repositories/healthRepository';
import type { HealthStatusResult } from '../types/pilots';

export const healthService = {
  async getHealthStatus(): Promise<HealthStatusResult> {
    const dbOk = await healthRepository.pingDatabase();
    return {
      status: 'ok',
      service: 'pilotpulse-api',
      database: dbOk ? 'ok' : 'unavailable',
      timestamp: new Date().toISOString(),
    };
  },
};
