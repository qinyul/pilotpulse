import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://pilotpulse:pilotpulse_dev_password@localhost:5432/pilotpulse?schema=public'),
  SUPABASE_URL: z.string().url().default('https://your-project-ref.supabase.co'),
  SUPABASE_ANON_KEY: z.string().min(1).default('your-supabase-anon-key'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_JWT_SECRET: z.string().min(1).default('your-supabase-jwt-secret'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MATCHING_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  INTERNAL_SERVICE_KEY: z.string().min(1).default('change-me-internal-service-key'),
  REDIS_URL: z.string().url().optional(),
  PILOT_EVENTS_STREAM: z.string().min(1).default('pilotpulse:events'),
});

export const env = envSchema.parse(process.env);
