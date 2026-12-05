import { NextFunction, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { AppError } from './errorHandler';

export interface AuthUser {
  sub: string; // Internal Prisma User.id (keeps existing pilot/audit queries intact)
  supabaseUserId: string; // Supabase auth.users.id
  email: string;
  role: UserRole;
  organizationId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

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
