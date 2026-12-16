'use client';

import { useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FRONTEND_ROUTES } from '@pilotpulse/shared';
import { getCurrentSession } from '@/lib/auth';

export function isUnauthorizedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return 'status' in err && (err as { status?: unknown }).status === 401;
}

export function useAuthRedirect() {
  const router = useRouter();
  const pathname = usePathname();

  const redirectToLogin = useCallback(() => {
    router.replace(`${FRONTEND_ROUTES.public.login}?returnTo=${encodeURIComponent(pathname)}`);
  }, [pathname, router]);

  const withAccessToken = useCallback(
    async <T>(action: (accessToken: string) => Promise<T>): Promise<T | null> => {
      const session = await getCurrentSession();
      if (!session?.access_token) {
        redirectToLogin();
        return null;
      }

      try {
        return await action(session.access_token);
      } catch (err) {
        if (isUnauthorizedError(err)) {
          redirectToLogin();
          return null;
        }
        throw err;
      }
    },
    [redirectToLogin],
  );

  return { redirectToLogin, withAccessToken };
}
