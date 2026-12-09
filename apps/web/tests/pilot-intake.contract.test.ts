import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  PILOT_DURATION_WEEKS,
  PILOT_MIN_REQUIRED_SKILLS,
  PILOT_TITLE_MAX_LENGTH,
  PILOT_TITLE_MIN_LENGTH,
  PilotIntakeSchema,
  type PilotDurationWeeks,
  type PilotIntakeInput,
  type PilotIntakePayload,
} from '@pilotpulse/shared';

function buildValidIntake(overrides: Partial<PilotIntakeInput> = {}): PilotIntakeInput {
  return {
    title: 'Checkout Latency Optimization Pilot',
    duration_weeks: PILOT_DURATION_WEEKS[3],
    budget_hours_cap: 80,
    budget_usd_cap: 12000,
    required_skills: ['TypeScript', 'Next.js', 'PostgreSQL'],
    target_start_date: '2026-12-15',
    ...overrides,
  };
}

describe('PP-108 Frontend Contract: @pilotpulse/shared PilotIntakeSchema', () => {
  it('resolves shared schema, constants, and TypeScript types cleanly in apps/web', () => {
    expect(PILOT_TITLE_MIN_LENGTH).toBe(5);
    expect(PILOT_TITLE_MAX_LENGTH).toBe(100);
    expect(PILOT_DURATION_WEEKS).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(PILOT_MIN_REQUIRED_SKILLS).toBe(1);

    expectTypeOf<PilotDurationWeeks>().toEqualTypeOf<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>();
    expectTypeOf<PilotIntakeInput['duration_weeks']>().toEqualTypeOf<number>();
    expectTypeOf<PilotIntakePayload['duration_weeks']>().toEqualTypeOf<PilotDurationWeeks>();
  });

  it('enforces backend contract parity across all 6 fields', () => {
    const valid = PilotIntakeSchema.safeParse(buildValidIntake());
    expect(valid.success).toBe(true);

    // title boundaries
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ title: 'A'.repeat(PILOT_TITLE_MIN_LENGTH) }))
        .success,
    ).toBe(true);
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ title: 'B'.repeat(PILOT_TITLE_MAX_LENGTH) }))
        .success,
    ).toBe(true);
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ title: '   ' })).success).toBe(false);
    expect(
      PilotIntakeSchema.safeParse(
        buildValidIntake({ title: 'A'.repeat(PILOT_TITLE_MIN_LENGTH - 1) }),
      ).success,
    ).toBe(false);
    expect(
      PilotIntakeSchema.safeParse(
        buildValidIntake({ title: 'A'.repeat(PILOT_TITLE_MAX_LENGTH + 1) }),
      ).success,
    ).toBe(false);

    // duration_weeks
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ duration_weeks: 1 })).success).toBe(true);
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ duration_weeks: 8 })).success).toBe(true);
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ duration_weeks: 0 })).success).toBe(
      false,
    );
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ duration_weeks: 9 })).success).toBe(
      false,
    );
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ duration_weeks: 2.5 })).success).toBe(
      false,
    );
    expect(
      PilotIntakeSchema.safeParse(
        buildValidIntake({ duration_weeks: '4' as unknown as number }),
      ).success,
    ).toBe(false);

    // budget_hours_cap & budget_usd_cap
    for (const badCap of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        PilotIntakeSchema.safeParse(buildValidIntake({ budget_hours_cap: badCap })).success,
      ).toBe(false);
      expect(
        PilotIntakeSchema.safeParse(buildValidIntake({ budget_usd_cap: badCap })).success,
      ).toBe(false);
    }

    // required_skills
    expect(PilotIntakeSchema.safeParse(buildValidIntake({ required_skills: [] })).success).toBe(
      false,
    );
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ required_skills: ['   '] })).success,
    ).toBe(false);

    // target_start_date
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ target_start_date: '2026-12-15' })).success,
    ).toBe(true);
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ target_start_date: '2026-02-30' })).success,
    ).toBe(false);
    expect(
      PilotIntakeSchema.safeParse(buildValidIntake({ target_start_date: 'not-a-date' })).success,
    ).toBe(false);
  });

  it('returns structured field-level errors ready for React Hook Form binding (PP-109)', () => {
    const result = PilotIntakeSchema.safeParse({
      title: '   ',
      duration_weeks: 99,
      budget_hours_cap: 0,
      budget_usd_cap: -100,
      required_skills: [],
      target_start_date: '2026-02-30',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      expect(fieldErrors.title?.[0]).toBeTruthy();
      expect(fieldErrors.duration_weeks?.[0]).toBeTruthy();
      expect(fieldErrors.budget_hours_cap?.[0]).toBeTruthy();
      expect(fieldErrors.budget_usd_cap?.[0]).toBeTruthy();
      expect(fieldErrors.required_skills?.[0]).toBeTruthy();
      expect(fieldErrors.target_start_date?.[0]).toBeTruthy();
    }
  });
});
