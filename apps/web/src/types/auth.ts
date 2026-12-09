import type { ReactNode } from 'react';
import type { RegistrableRole, UserRole } from '@pilotpulse/shared';

export type { RegistrableRole, UserRole };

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
  children?: ReactNode;
}
