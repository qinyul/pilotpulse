import { describe, expect, it } from 'vitest';
import { PilotIntakeSchema } from '@pilotpulse/shared';

describe('PP-109: PilotIntakeSchema form validation', () => {
  it('accepts a valid client pilot intake payload', () => {
    const result = PilotIntakeSchema.safeParse({
      title: 'Checkout Latency Optimization Pilot',
      duration_weeks: 4,
      budget_hours_cap: 80,
      budget_usd_cap: 10000,
      required_skills: ['TypeScript', 'Next.js'],
      target_start_date: '2026-12-20',
    });

    expect(result.success).toBe(true);
  });

  it('rejects empty skills, negative caps, and missing title/date with field-level errors', () => {
    const result = PilotIntakeSchema.safeParse({
      title: '',
      duration_weeks: 4,
      budget_hours_cap: -10,
      budget_usd_cap: -500,
      required_skills: [],
      target_start_date: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = result.error.flatten().fieldErrors;
      expect(errors.title?.length).toBeGreaterThan(0);
      expect(errors.budget_hours_cap?.length).toBeGreaterThan(0);
      expect(errors.budget_usd_cap?.length).toBeGreaterThan(0);
      expect(errors.required_skills?.length).toBeGreaterThan(0);
      expect(errors.target_start_date?.length).toBeGreaterThan(0);
    }
  });
});
