function resolvePublicUrl(value: string | undefined, devDefault: string, name: string): string {
  if (value && value.trim().length > 0) {
    return value.trim();
  }
  if (process.env.NODE_ENV === 'production' && typeof window !== 'undefined') {
    throw new Error(`Missing required public environment variable: ${name}`);
  }
  return devDefault;
}

export const API_BASE_URL = resolvePublicUrl(
  process.env.NEXT_PUBLIC_API_URL,
  'http://localhost:4000',
  'NEXT_PUBLIC_API_URL',
);

export const MATCHING_API_BASE_URL = resolvePublicUrl(
  process.env.NEXT_PUBLIC_MATCHING_API_URL,
  'http://localhost:8000',
  'NEXT_PUBLIC_MATCHING_API_URL',
);
