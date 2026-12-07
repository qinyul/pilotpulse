import { SHARED_CONSTANTS } from './generated/constants';
import type { PathParams, RegistrableRole, UserRole } from './types';

export type { PathParams, RegistrableRole, UserRole } from './types';

export const ROLES: Readonly<Record<UserRole, UserRole>> = SHARED_CONSTANTS.roles;

export const REGISTRABLE_ROLES: readonly RegistrableRole[] = SHARED_CONSTANTS.registrable_roles;

export const FRONTEND_ROUTES = SHARED_CONSTANTS.frontend_routes;

export const API_ENDPOINTS = SHARED_CONSTANTS.api_endpoints;

/**
 * Replaces `:param` placeholders in an API endpoint template with URL-encoded values.
 */
export function buildApiPath(template: string, params: PathParams): string {
  return template.replace(/:([a-zA-Z0-9_]+)/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined || value === null) {
      throw new Error(`Missing required path parameter "${key}" for template "${template}"`);
    }
    return encodeURIComponent(String(value));
  });
}
