import type { RouteGuardDecision, RouteGuardInput, UserRole } from '@/types/auth';

const ROLE_DASHBOARD_MAP: Record<UserRole, string> = {
  CLIENT: '/dashboard/client',
  TALENT: '/dashboard/talent',
  ADMIN: '/dashboard/admin',
};

const AUTH_PAGES = new Set(['/login', '/register']);

export function getRoleDashboardPath(role: UserRole): string {
  return ROLE_DASHBOARD_MAP[role];
}

export function isValidUserRole(value: unknown): value is UserRole {
  return value === 'CLIENT' || value === 'TALENT' || value === 'ADMIN';
}

/**
 * Sanitizes `returnTo` / `next` redirect targets against open-redirect attacks.
 * Allows only relative paths starting with a single `/` and rejects `//`,
 * protocol-relative URLs, backslashes, or external origins.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (trimmed.includes('://')) return fallback;
  return trimmed;
}

export function isProtectedDashboardPath(pathname: string): boolean {
  return pathname === '/dashboard' || pathname.startsWith('/dashboard/');
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.has(pathname);
}

function getRequiredRoleForPath(pathname: string): UserRole | null {
  if (pathname === '/dashboard/client' || pathname.startsWith('/dashboard/client/')) {
    return 'CLIENT';
  }
  if (pathname === '/dashboard/talent' || pathname.startsWith('/dashboard/talent/')) {
    return 'TALENT';
  }
  if (pathname === '/dashboard/admin' || pathname.startsWith('/dashboard/admin/')) {
    return 'ADMIN';
  }
  return null;
}

/**
 * Pure role-based route guard evaluated by Next.js middleware and unit tests.
 */
export function evaluateRouteGuard(input: RouteGuardInput): RouteGuardDecision {
  const { pathname, search = '', isAuthenticated, role, returnToParam } = input;

  if (isProtectedDashboardPath(pathname)) {
    if (!isAuthenticated) {
      const target = encodeURIComponent(`${pathname}${search}`);
      return {
        action: 'redirect',
        destination: `/login?returnTo=${target}`,
      };
    }

    if (!role) {
      return {
        action: 'redirect',
        destination: '/login?error=profile_not_provisioned',
      };
    }

    if (pathname === '/dashboard') {
      return {
        action: 'redirect',
        destination: getRoleDashboardPath(role),
      };
    }

    const requiredRole = getRequiredRoleForPath(pathname);
    if (requiredRole && role !== requiredRole) {
      return {
        action: 'redirect',
        destination: getRoleDashboardPath(role),
      };
    }

    return { action: 'allow' };
  }

  if (isAuthenticated && AUTH_PAGES.has(pathname)) {
    if (!role) {
      return { action: 'allow' };
    }
    const defaultTarget = getRoleDashboardPath(role);
    const destination = returnToParam ? sanitizeReturnTo(returnToParam, defaultTarget) : defaultTarget;
    return {
      action: 'redirect',
      destination,
    };
  }

  return { action: 'allow' };
}
