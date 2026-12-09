import type {
  PilotCalculatorInput,
  PilotCalculatorWarning,
  PilotMetrics,
} from '@/types/pilot-intake';

export const MAX_WEEKLY_HOURS_WARNING_THRESHOLD = 40;
export const MIN_EFFECTIVE_HOURLY_RATE_USD = 25;
export const MAX_EFFECTIVE_HOURLY_RATE_USD = 300;

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Pure calculator deriving weekly hours, effective hourly rate, weekly USD burn,
 * and actionable budget/intensity warnings for the Client Pilot Intake Form.
 */
export function calculatePilotMetrics(input: PilotCalculatorInput): PilotMetrics {
  const { durationWeeks, budgetHoursCap, budgetUsdCap } = input;

  if (
    !isPositiveFinite(durationWeeks) ||
    !isPositiveFinite(budgetHoursCap) ||
    !isPositiveFinite(budgetUsdCap)
  ) {
    return {
      isValid: false,
      estimatedWeeklyHours: null,
      effectiveHourlyRate: null,
      estimatedWeeklyBurnUsd: null,
      warnings: [],
    };
  }

  const estimatedWeeklyHours = roundTwoDecimals(budgetHoursCap / durationWeeks);
  const effectiveHourlyRate = roundTwoDecimals(budgetUsdCap / budgetHoursCap);
  const estimatedWeeklyBurnUsd = roundTwoDecimals(budgetUsdCap / durationWeeks);

  const warnings: PilotCalculatorWarning[] = [];

  if (estimatedWeeklyHours > MAX_WEEKLY_HOURS_WARNING_THRESHOLD) {
    warnings.push({
      code: 'HIGH_WEEKLY_INTENSITY',
      message: `Exceeds ${MAX_WEEKLY_HOURS_WARNING_THRESHOLD} hrs/week — consider adding a second contributor or extending duration.`,
    });
  }

  if (effectiveHourlyRate < MIN_EFFECTIVE_HOURLY_RATE_USD) {
    warnings.push({
      code: 'LOW_EFFECTIVE_RATE',
      message: `Effective rate is below $${MIN_EFFECTIVE_HOURLY_RATE_USD}/hr — this may limit vetted talent match quality.`,
    });
  }

  if (effectiveHourlyRate > MAX_EFFECTIVE_HOURLY_RATE_USD) {
    warnings.push({
      code: 'HIGH_EFFECTIVE_RATE',
      message: `Effective rate exceeds $${MAX_EFFECTIVE_HOURLY_RATE_USD}/hr — please double-check your hours cap vs. USD cap.`,
    });
  }

  return {
    isValid: true,
    estimatedWeeklyHours,
    effectiveHourlyRate,
    estimatedWeeklyBurnUsd,
    warnings,
  };
}
