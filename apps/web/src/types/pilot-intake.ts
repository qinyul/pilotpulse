import type { PilotIntakePayload } from '@pilotpulse/shared';

export interface PilotCalculatorInput {
  durationWeeks: number | null | undefined;
  budgetHoursCap: number | null | undefined;
  budgetUsdCap: number | null | undefined;
}

export type PilotCalculatorWarningCode =
  | 'HIGH_WEEKLY_INTENSITY'
  | 'LOW_EFFECTIVE_RATE'
  | 'HIGH_EFFECTIVE_RATE';

export interface PilotCalculatorWarning {
  code: PilotCalculatorWarningCode;
  message: string;
}

export interface PilotMetrics {
  isValid: boolean;
  estimatedWeeklyHours: number | null;
  effectiveHourlyRate: number | null;
  estimatedWeeklyBurnUsd: number | null;
  warnings: PilotCalculatorWarning[];
}

export interface CreatePilotRequestPayload extends PilotIntakePayload {
  description?: string;
}

export interface PilotIntakeFormProps {
  onSubmit?: (payload: CreatePilotRequestPayload) => Promise<void>;
}
