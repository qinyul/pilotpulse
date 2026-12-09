import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRONTEND_ROUTES, ROLES } from '@pilotpulse/shared';
import { sanitizeReturnTo } from '@/lib/routing';
import {
  MALICIOUS_REDIRECT_PAYLOADS,
  TEST_ORIGIN,
  makeRequest,
} from './helpers/auth-test-utils';

const {
  exchangeCodeForSessionMock,
  verifyOtpMock,
  getUserMock,
  maybeSingleMock,
} = vi.hoisted(() => ({
  exchangeCodeForSessionMock: vi.fn(),
  verifyOtpMock: vi.fn(),
  getUserMock: vi.fn(),
  maybeSingleMock: vi.fn(),
}));

const mockSupabaseClient = {
  auth: {
    exchangeCodeForSession: exchangeCodeForSessionMock,
    verifyOtp: verifyOtpMock,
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

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(async () => mockSupabaseClient),
}));

import { GET as authCallbackGet } from '@/app/auth/callback/route';

describe('Auth Callback: Open Redirect Differentials (#1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exchangeCodeForSessionMock.mockResolvedValue({ error: null });
    getUserMock.mockResolvedValue({ data: { user: { id: 'sb-user-1' } } });
    maybeSingleMock.mockResolvedValue({ data: { role: ROLES.CLIENT } });
  });

  it.each(MALICIOUS_REDIRECT_PAYLOADS)(
    'sanitizeReturnTo rejects malicious payload %s',
    (payload) => {
      expect(sanitizeReturnTo(payload)).toBe(FRONTEND_ROUTES.protected.dashboard_root);
    },
  );

  it.each(MALICIOUS_REDIRECT_PAYLOADS)(
    'GET /auth/callback?code=valid&next=%s resolves safely on own origin',
    async (payload) => {
      const req = makeRequest(`/auth/callback?code=valid&next=${encodeURIComponent(payload)}`);
      const res = await authCallbackGet(req);

      expect(res.status).toBe(307);
      const location = new URL(res.headers.get('location')!);
      expect(location.origin).toBe(TEST_ORIGIN);
      expect(location.pathname).toBe(FRONTEND_ROUTES.protected.dashboard_root);
    },
  );
});

describe('Auth Callback: OTP Type Confusion & Recovery (#5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects to /login?error=auth_callback_failed when code and token_hash are missing', async () => {
    const req = makeRequest('/auth/callback');
    const res = await authCallbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      `${TEST_ORIGIN}/login?error=auth_callback_failed`,
    );
    expect(exchangeCodeForSessionMock).not.toHaveBeenCalled();
    expect(verifyOtpMock).not.toHaveBeenCalled();
  });

  it('rejects disallowed OTP type (magiclink) without invoking verifyOtp', async () => {
    const req = makeRequest('/auth/callback?token_hash=abc&type=magiclink');
    const res = await authCallbackGet(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      `${TEST_ORIGIN}/login?error=auth_callback_failed`,
    );
    expect(verifyOtpMock).not.toHaveBeenCalled();
  });

  it('type=recovery ignores arbitrary next=/dashboard/admin and strictly routes to /reset-password', async () => {
    exchangeCodeForSessionMock.mockResolvedValueOnce({ error: null });

    const req = makeRequest('/auth/callback?code=valid-code&type=recovery&next=/dashboard/admin');
    const res = await authCallbackGet(req);

    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith('valid-code');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${TEST_ORIGIN}/reset-password`);
  });
});
