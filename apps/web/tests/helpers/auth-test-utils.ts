import { NextRequest } from 'next/server';

export const TEST_ORIGIN = 'http://localhost:3000';

export const MALICIOUS_REDIRECT_PAYLOADS = [
  '//evil.com',
  '/\\evil.com',
  '/%09/evil.com',
  '/%0d%0a/evil.com',
  'https://evil.com',
  'http://evil.com/phish',
  '///evil.com',
] as const;

export function makeRequest(pathWithQuery: string, cookies?: Record<string, string>): NextRequest {
  const req = new NextRequest(`${TEST_ORIGIN}${pathWithQuery}`);
  if (cookies) {
    for (const [name, value] of Object.entries(cookies)) {
      req.cookies.set(name, value);
    }
  }
  return req;
}
