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
} from '../index';

function makeValidPayload(overrides: Partial<PilotIntakeInput> = {}): PilotIntakeInput {
  return {
    title: 'Checkout Latency Optimization Pilot',
    duration_weeks: 4,
    budget_hours_cap: 80,
    budget_usd_cap: 12000,
    required_skills: ['TypeScript', 'Next.js', 'PostgreSQL'],
    target_start_date: '2026-12-15',
    ...overrides,
  };
}

describe('PP-108: PilotIntakeSchema validation & exports', () => {
  describe('valid payloads and exact boundaries', () => {
    it('accepts a typical valid payload and trims string fields', () => {
      const result = PilotIntakeSchema.safeParse(
        makeValidPayload({
          title: '  API Performance Audit  ',
          required_skills: ['  TypeScript  ', ' PostgreSQL '],
          target_start_date: ' 2026-12-15 ',
        }),
      );

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.title).toBe('API Performance Audit');
        expect(result.data.required_skills).toEqual(['TypeScript', 'PostgreSQL']);
        expect(result.data.target_start_date).toBe('2026-12-15');
      }
    });

    it('accepts exact boundary values for title length, duration_weeks, caps, skills, and leap-year date', () => {
      const minBoundary = PilotIntakeSchema.safeParse(
        makeValidPayload({
          title: 'A'.repeat(PILOT_TITLE_MIN_LENGTH),
          duration_weeks: PILOT_DURATION_WEEKS[0],
          budget_hours_cap: 0.5,
          budget_usd_cap: 1,
          required_skills: ['Go'],
          target_start_date: '2028-02-29',
        }),
      );
      expect(minBoundary.success).toBe(true);

      const maxBoundary = PilotIntakeSchema.safeParse(
        makeValidPayload({
          title: 'B'.repeat(PILOT_TITLE_MAX_LENGTH),
          duration_weeks: PILOT_DURATION_WEEKS[PILOT_DURATION_WEEKS.length - 1],
          target_start_date: '2026-12-15T09:00:00Z',
        }),
      );
      expect(maxBoundary.success).toBe(true);
      expect(PILOT_MIN_REQUIRED_SKILLS).toBe(1);
    });
  });

  describe('invalid payloads (negative cases)', () => {
    it.each(['', '     ', 'abcd', 'X'.repeat(101)])(
      'rejects invalid title: %j',
      (invalidTitle) => {
        const result = PilotIntakeSchema.safeParse(makeValidPayload({ title: invalidTitle }));
        expect(result.success).toBe(false);
      },
    );

    it.each([0, 9, -1, 2.5, '4' as unknown as PilotDurationWeeks])(
      'rejects invalid duration_weeks: %j',
      (invalidDuration) => {
        const result = PilotIntakeSchema.safeParse(
          makeValidPayload({ duration_weeks: invalidDuration }),
        );
        expect(result.success).toBe(false);
      },
    );

    it.each([0, -10, Number.NaN, Number.POSITIVE_INFINITY, '80' as unknown as number])(
      'rejects invalid budget_hours_cap and budget_usd_cap: %j',
      (invalidCap) => {
        expect(
          PilotIntakeSchema.safeParse(makeValidPayload({ budget_hours_cap: invalidCap })).success,
        ).toBe(false);
        expect(
          PilotIntakeSchema.safeParse(makeValidPayload({ budget_usd_cap: invalidCap })).success,
        ).toBe(false);
      },
    );

    it.each<unknown>([[], [''], ['   '], 'TypeScript'])(
      'rejects invalid required_skills: %j',
      (invalidSkills) => {
        const result = PilotIntakeSchema.safeParse(
          makeValidPayload({ required_skills: invalidSkills as string[] }),
        );
        expect(result.success).toBe(false);
      },
    );

    it.each(['', 'not-a-date', '2026-13-01', '2026-02-30', '2026-02-29', '12/09/2026'])(
      'rejects invalid target_start_date: %j',
      (invalidDate) => {
        const result = PilotIntakeSchema.safeParse(
          makeValidPayload({ target_start_date: invalidDate }),
        );
        expect(result.success).toBe(false);
      },
    );
  });

  describe('TypeScript type exports', () => {
    it('exports accurate inferred types matching the schema contract', () => {
      expectTypeOf<PilotDurationWeeks>().toEqualTypeOf<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8>();
      expectTypeOf<PilotIntakePayload>().toEqualTypeOf<{
        title: string;
        duration_weeks: PilotDurationWeeks;
        budget_hours_cap: number;
        budget_usd_cap: number;
        required_skills: string[];
        target_start_date: string;
      }>();
      expectTypeOf<PilotIntakeInput['duration_weeks']>().toEqualTypeOf<number>();
      expectTypeOf<PilotIntakePayload['duration_weeks']>().toEqualTypeOf<PilotDurationWeeks>();
    });
  });
});
