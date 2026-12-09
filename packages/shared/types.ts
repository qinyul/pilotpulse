import type { z } from 'zod';
import type { PILOT_DURATION_WEEKS, PilotIntakeSchema } from './src/schemas/pilot-intake';

export type UserRole = 'ADMIN' | 'CLIENT' | 'TALENT';

export type RegistrableRole = 'CLIENT' | 'TALENT';

export type PathParams = Record<string, string | number>;

export type PilotDurationWeeks = (typeof PILOT_DURATION_WEEKS)[number];

export type PilotIntakeInput = z.input<typeof PilotIntakeSchema>;

export type PilotIntakeOutput = z.output<typeof PilotIntakeSchema>;

export type PilotIntakePayload = PilotIntakeOutput;
