import { describe, expect, it } from 'vitest';
import {
  MAX_EFFECTIVE_HOURLY_RATE_USD,
  MAX_WEEKLY_HOURS_WARNING_THRESHOLD,
  MIN_EFFECTIVE_HOURLY_RATE_USD,
  calculatePilotMetrics,
} from '@/lib/pilot-calculator';

describe('PP-109: calculatePilotMetrics (pure budget & hours calculator)', () => {
  it('computes rounded weekly hours, effective hourly rate, and weekly burn with no warnings for balanced inputs', () => {
    const metrics = calculatePilotMetrics({
      durationWeeks: 3,
      budgetHoursCap: 100,
      budgetUsdCap: 12500,
    });

    expect(metrics).toEqual({
      isValid: true,
      estimatedWeeklyHours: 33.33,
      effectiveHourlyRate: 125,
      estimatedWeeklyBurnUsd: 4166.67,
      warnings: [],
    });
  });

  it('returns isValid=false and null metrics for zero, negative, missing, NaN, or Infinity inputs', () => {
    const invalidInputs = [
      { durationWeeks: 0, budgetHoursCap: 40, budgetUsdCap: 5000 },
      { durationWeeks: -2, budgetHoursCap: 40, budgetUsdCap: 5000 },
      { durationWeeks: 4, budgetHoursCap: 0, budgetUsdCap: 5000 },
      { durationWeeks: 4, budgetHoursCap: 40, budgetUsdCap: -100 },
      { durationWeeks: Number.NaN, budgetHoursCap: 40, budgetUsdCap: 5000 },
      { durationWeeks: 4, budgetHoursCap: Number.POSITIVE_INFINITY, budgetUsdCap: 5000 },
      { durationWeeks: undefined, budgetHoursCap: null, budgetUsdCap: 5000 },
    ];

    for (const input of invalidInputs) {
      expect(calculatePilotMetrics(input)).toEqual({
        isValid: false,
        estimatedWeeklyHours: null,
        effectiveHourlyRate: null,
        estimatedWeeklyBurnUsd: null,
        warnings: [],
      });
    }
  });

  it('emits HIGH_WEEKLY_INTENSITY warning when estimatedWeeklyHours exceeds 40', () => {
    const metrics = calculatePilotMetrics({
      durationWeeks: 2,
      budgetHoursCap: 100,
      budgetUsdCap: 12000,
    });

    expect(metrics.estimatedWeeklyHours).toBe(50);
    expect(metrics.estimatedWeeklyHours).toBeGreaterThan(MAX_WEEKLY_HOURS_WARNING_THRESHOLD);
    expect(metrics.warnings.map((w) => w.code)).toContain('HIGH_WEEKLY_INTENSITY');
  });

  it('emits LOW_EFFECTIVE_RATE warning when effectiveHourlyRate is below $25/hr', () => {
    const metrics = calculatePilotMetrics({
      durationWeeks: 4,
      budgetHoursCap: 100,
      budgetUsdCap: 2000,
    });

    expect(metrics.effectiveHourlyRate).toBe(20);
    expect(metrics.effectiveHourlyRate).toBeLessThan(MIN_EFFECTIVE_HOURLY_RATE_USD);
    expect(metrics.warnings.map((w) => w.code)).toContain('LOW_EFFECTIVE_RATE');
  });

  it('emits HIGH_EFFECTIVE_RATE warning when effectiveHourlyRate exceeds $300/hr', () => {
    const metrics = calculatePilotMetrics({
      durationWeeks: 4,
      budgetHoursCap: 20,
      budgetUsdCap: 8000,
    });

    expect(metrics.effectiveHourlyRate).toBe(400);
    expect(metrics.effectiveHourlyRate).toBeGreaterThan(MAX_EFFECTIVE_HOURLY_RATE_USD);
    expect(metrics.warnings.map((w) => w.code)).toContain('HIGH_EFFECTIVE_RATE');
  });
});
