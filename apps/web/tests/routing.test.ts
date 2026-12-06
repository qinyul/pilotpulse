import { describe, expect, it } from 'vitest';
import { evaluateRouteGuard, sanitizeReturnTo } from '@/lib/routing';

describe('sanitizeReturnTo (open-redirect protection)', () => {
  it('allows relative internal paths with query strings', () => {
    expect(sanitizeReturnTo('/dashboard/client?tab=active')).toBe('/dashboard/client?tab=active');
    expect(sanitizeReturnTo('/reset-password')).toBe('/reset-password');
  });

  it('rejects external URLs, protocol-relative URLs, and backslash bypasses', () => {
    expect(sanitizeReturnTo('https://evil.com/phish')).toBe('/dashboard');
    expect(sanitizeReturnTo('http://evil.com')).toBe('/dashboard');
    expect(sanitizeReturnTo('//evil.com/phish')).toBe('/dashboard');
    expect(sanitizeReturnTo('/\\evil.com')).toBe('/dashboard');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/dashboard');
    expect(sanitizeReturnTo(null)).toBe('/dashboard');
  });
});

describe('evaluateRouteGuard (role-based middleware routing)', () => {
  it('redirects unauthenticated users on protected routes to /login with encoded returnTo', () => {
    const decision = evaluateRouteGuard({
      pathname: '/dashboard/client',
      search: '?tab=active',
      isAuthenticated: false,
    });

    expect(decision).toEqual({
      action: 'redirect',
      destination: '/login?returnTo=%2Fdashboard%2Fclient%3Ftab%3Dactive',
    });
  });

  it('redirects unprovisioned authenticated users to /login?error=profile_not_provisioned', () => {
    const decision = evaluateRouteGuard({
      pathname: '/dashboard/client',
      isAuthenticated: true,
      role: null,
    });

    expect(decision).toEqual({
      action: 'redirect',
      destination: '/login?error=profile_not_provisioned',
    });
  });

  it('blocks CLIENT from /dashboard/admin and redirects to /dashboard/client', () => {
    const decision = evaluateRouteGuard({
      pathname: '/dashboard/admin',
      isAuthenticated: true,
      role: 'CLIENT',
    });

    expect(decision).toEqual({
      action: 'redirect',
      destination: '/dashboard/client',
    });
  });

  it('blocks TALENT from /dashboard/client and redirects to /dashboard/talent', () => {
    const decision = evaluateRouteGuard({
      pathname: '/dashboard/client',
      isAuthenticated: true,
      role: 'TALENT',
    });

    expect(decision).toEqual({
      action: 'redirect',
      destination: '/dashboard/talent',
    });
  });

  it('routes /dashboard index to the user role dashboard and allows matching role access', () => {
    expect(
      evaluateRouteGuard({
        pathname: '/dashboard',
        isAuthenticated: true,
        role: 'ADMIN',
      }),
    ).toEqual({
      action: 'redirect',
      destination: '/dashboard/admin',
    });

    expect(
      evaluateRouteGuard({
        pathname: '/dashboard/admin',
        isAuthenticated: true,
        role: 'ADMIN',
      }),
    ).toEqual({ action: 'allow' });
  });

  it('redirects authenticated users away from /login to sanitized returnTo or role dashboard', () => {
    expect(
      evaluateRouteGuard({
        pathname: '/login',
        isAuthenticated: true,
        role: 'CLIENT',
        returnToParam: '/dashboard/client?tab=active',
      }),
    ).toEqual({
      action: 'redirect',
      destination: '/dashboard/client?tab=active',
    });

    expect(
      evaluateRouteGuard({
        pathname: '/login',
        isAuthenticated: true,
        role: 'CLIENT',
        returnToParam: 'https://evil.com',
      }),
    ).toEqual({
      action: 'redirect',
      destination: '/dashboard/client',
    });
  });
});
