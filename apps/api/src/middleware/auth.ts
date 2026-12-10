import { NextFunction, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import type { CachedPermissions } from '../types/auth';
import { AppError } from './errorHandler';

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ADMIN_ALL_PERMISSION = 'system.admin_all';
const PERMISSION_CACHE_TTL_MS = 30_000;

const rolePermissionCache = new Map<UserRole, CachedPermissions>();

export function clearPermissionCache(): void {
  rolePermissionCache.clear();
}

async function getPermissionsForRole(role: UserRole): Promise<Set<string>> {
  const now = Date.now();
  const cached = rolePermissionCache.get(role);
  if (cached && cached.expiresAt > now) {
    return cached.permissions;
  }

  const rows = await prisma.rolePermission.findMany({
    where: { role },
    select: { permission: true },
  });

  const permissions = new Set(rows.map((row) => row.permission));
  rolePermissionCache.set(role, {
    permissions,
    expiresAt: now + PERMISSION_CACHE_TTL_MS,
  });

  return permissions;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or invalid Authorization header'));
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      next(new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired'));
      return;
    }

    const dbUser = await prisma.user.findUnique({
      where: { supabaseUserId: data.user.id },
      select: { id: true, email: true, role: true, organizationId: true },
    });

    if (!dbUser) {
      next(new AppError(403, 'USER_NOT_PROVISIONED', 'Account is not linked to a PilotPulse profile'));
      return;
    }

    req.user = {
      sub: dbUser.id,
      supabaseUserId: data.user.id,
      email: dbUser.email,
      role: dbUser.role,
      organizationId: dbUser.organizationId,
    };

    next();
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Failed to verify Supabase access token'));
  }
}

export function requirePermission(permission: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    try {
      const permissions = await getPermissionsForRole(req.user.role);
      if (permissions.has(ADMIN_ALL_PERMISSION) || permissions.has(permission)) {
        next();
        return;
      }

      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions for this resource'));
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient permissions for this resource'));
      return;
    }

    next();
  };
}

export function requireOrganization(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user?.organizationId) {
    next(new AppError(400, 'MISSING_ORGANIZATION', 'User must belong to an organization'));
    return;
  }

  next();
}
