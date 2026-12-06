import type { CookieOptions } from '@supabase/ssr';

export type UserRole = 'CLIENT' | 'TALENT' | 'ADMIN';

export interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

export type RegistrableRole = 'CLIENT' | 'TALENT';

export interface UserProfileSummary {
  email: string;
  role: UserRole;
  fullName: string | null;
}

export interface RouteGuardInput {
  pathname: string;
  search?: string;
  isAuthenticated: boolean;
  role?: UserRole | null;
  returnToParam?: string | null;
}

export interface RouteGuardDecision {
  action: 'allow' | 'redirect';
  destination?: string;
}

export interface DashboardShellProps {
  title: string;
  subtitle: string;
  email: string;
  role: UserRole;
  fullName?: string | null;
}
