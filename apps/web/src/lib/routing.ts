import { FRONTEND_ROUTES, ROLES, type UserRole } from '@pilotpulse/shared';
import type { RouteGuardDecision, RouteGuardInput } from '@/types/auth';

const ROLE_DASHBOARD_MAP: Readonly<Record<UserRole, string>> = FRONTEND_ROUTES.role_dashboard_map;

const AUTH_PAGES = new Set<string>([
  FRONTEND_ROUTES.public.login,
  FRONTEND_ROUTES.public.register,
]);

const VALID_ROLES = new Set<string>(Object.values(ROLES));

export function getRoleDashboardPath(role: UserRole): string {
  return ROLE_DASHBOARD_MAP[role];
}

export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLES.has(value);
}

/**
 * Sanitizes `returnTo` / `next` redirect targets against open-redirect attacks.
 * Allows only relative paths starting with a single `/` and rejects `//`,
 * backslashes, control characters, encoded control/backslash differentials, or external origins.
 */
export function sanitizeReturnTo(
  raw: string | null | undefined,
  fallback: string = FRONTEND_ROUTES.protected.dashboard_root,
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return fallback;
  if (trimmed.includes('://')) return fallback;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return fallback;

  try {
    const decoded = decodeURIComponent(trimmed);
    if (
      !decoded.startsWith('/') ||
      decoded.startsWith('//') ||
      decoded.includes('\\') ||
      decoded.includes('://') ||
      /[\x00-\x1f\x7f]/.test(decoded)
    ) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  return trimmed;
}

export function isProtectedDashboardPath(pathname: string): boolean {
  const root = FRONTEND_ROUTES.protected.dashboard_root;
  return pathname === root || pathname.startsWith(`${root}/`);
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.has(pathname);
}

function getRequiredRoleForPath(pathname: string): UserRole | null {
  const { client_dashboard, talent_dashboard, admin_dashboard } = FRONTEND_ROUTES.protected;
  if (pathname === client_dashboard || pathname.startsWith(`${client_dashboard}/`)) {
    return ROLES.CLIENT;
  }
  if (pathname === talent_dashboard || pathname.startsWith(`${talent_dashboard}/`)) {
    return ROLES.TALENT;
  }
  if (pathname === admin_dashboard || pathname.startsWith(`${admin_dashboard}/`)) {
    return ROLES.ADMIN;
  }
  return null;
}

/**
 * Pure role-based route guard evaluated by Next.js middleware and unit tests.
 */
export function evaluateRouteGuard(input: RouteGuardInput): RouteGuardDecision {
  const { pathname, search = '', isAuthenticated, role, returnToParam } = input;
  const loginPath = FRONTEND_ROUTES.public.login;
  const dashboardRoot = FRONTEND_ROUTES.protected.dashboard_root;

  if (isProtectedDashboardPath(pathname)) {
    if (!isAuthenticated) {
      const target = encodeURIComponent(`${pathname}${search}`);
      return {
        action: 'redirect',
        destination: `${loginPath}?returnTo=${target}`,
      };
    }

    if (!role) {
      return {
        action: 'redirect',
        destination: `${loginPath}?error=profile_not_provisioned`,
      };
    }

    if (pathname === dashboardRoot) {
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
    const destination = returnToParam
      ? sanitizeReturnTo(returnToParam, defaultTarget)
      : defaultTarget;
    return {
      action: 'redirect',
      destination,
    };
  }

  return { action: 'allow' };
}
