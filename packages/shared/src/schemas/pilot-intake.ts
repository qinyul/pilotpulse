import { z } from 'zod';
import type { PilotDurationWeeks } from '../../types';

export const PILOT_TITLE_MIN_LENGTH = 5;
export const PILOT_TITLE_MAX_LENGTH = 100;
export const PILOT_DURATION_WEEKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const PILOT_MIN_REQUIRED_SKILLS = 1;

const ISO_DATE_PREFIX_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Validates that a string is a strict ISO 8601 date (YYYY-MM-DD or full ISO datetime)
 * and represents a real calendar date (e.g., rejects 2026-02-30 and 2026-13-01, accepts 2028-02-29).
 */
export function isValidIsoDateString(value: string): boolean {
  const match = ISO_DATE_PREFIX_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const PilotIntakeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(PILOT_TITLE_MIN_LENGTH, `Title must be at least ${PILOT_TITLE_MIN_LENGTH} characters`)
    .max(PILOT_TITLE_MAX_LENGTH, `Title must be at most ${PILOT_TITLE_MAX_LENGTH} characters`),
  duration_weeks: z
    .number()
    .int('Duration must be a whole number of weeks')
    .refine(
      (val): val is PilotDurationWeeks =>
        (PILOT_DURATION_WEEKS as readonly number[]).includes(val),
      {
        message: `Duration must be between ${PILOT_DURATION_WEEKS[0]} and ${PILOT_DURATION_WEEKS[PILOT_DURATION_WEEKS.length - 1]} weeks`,
      },
    ),
  budget_hours_cap: z
    .number()
    .finite('Budget hours cap must be a finite number')
    .positive('Budget hours cap must be greater than 0'),
  budget_usd_cap: z
    .number()
    .finite('Budget USD cap must be a finite number')
    .positive('Budget USD cap must be greater than 0'),
  required_skills: z
    .array(z.string().trim().min(1, 'Skill cannot be empty'))
    .min(
      PILOT_MIN_REQUIRED_SKILLS,
      `At least ${PILOT_MIN_REQUIRED_SKILLS} required skill must be provided`,
    ),
  target_start_date: z
    .string()
    .trim()
    .refine(isValidIsoDateString, {
      message: 'Target start date must be a valid ISO 8601 calendar date (YYYY-MM-DD)',
    }),
});
