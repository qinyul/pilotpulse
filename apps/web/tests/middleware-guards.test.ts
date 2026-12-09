import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from '@pilotpulse/shared';
import { TEST_ORIGIN, makeRequest } from './helpers/auth-test-utils';

const { getUserMock, maybeSingleMock } = vi.hoisted(() => ({
  getUserMock: vi.fn(),
  maybeSingleMock: vi.fn(),
}));

const mockSupabaseClient = {
  auth: {
    getUser: getUserMock,
  },
  from: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: maybeSingleMock,
      })),
    })),
  })),
};

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => mockSupabaseClient),
}));

vi.mock('@/lib/supabase/config', () => ({
  getSupabaseConfig: () => ({
    url: 'https://test-project.supabase.co',
    anonKey: 'test-anon-key',
  }),
}));

import { config as middlewareConfig, middleware } from '@/middleware';

describe('Middleware Role Guards & Matcher Logic (#2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated /dashboard/client?tab=1 to /login with encoded returnTo (307)', async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: null } });

    const req = makeRequest('/dashboard/client?tab=1');
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      `${TEST_ORIGIN}/login?returnTo=%2Fdashboard%2Fclient%3Ftab%3D1`,
    );
  });

  it('redirects authenticated CLIENT requesting /dashboard/admin or /dashboard/talent back to /dashboard/client', async () => {
    for (const forbiddenPath of ['/dashboard/admin', '/dashboard/talent']) {
      getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-client-1' } } });
      maybeSingleMock.mockResolvedValueOnce({ data: { role: ROLES.CLIENT } });

      const req = makeRequest(forbiddenPath);
      const res = await middleware(req);

      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${TEST_ORIGIN}/dashboard/client`);
    }
  });

  it('redirects authenticated user with no public.users row to /login?error=profile_not_provisioned', async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'sb-orphan-1' } } });
    maybeSingleMock.mockResolvedValueOnce({ data: null });

    const req = makeRequest('/dashboard/client');
    const res = await middleware(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      `${TEST_ORIGIN}/login?error=profile_not_provisioned`,
    );
  });

  it('matcher regex protects /dashboard/admin even when query string ends with .png', () => {
    const matcherPattern = middlewareConfig.matcher[0];
    expect(matcherPattern).toBeDefined();

    const urlWithPngQuery = new URL(`${TEST_ORIGIN}/dashboard/admin?.png`);
    const regex = new RegExp(`^${matcherPattern}$`);
    expect(regex.test(urlWithPngQuery.pathname)).toBe(true);
    expect(regex.test('/_next/static/chunk.js')).toBe(false);
    expect(regex.test('/logo.png')).toBe(false);
  });
});
