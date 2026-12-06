import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  evaluateRouteGuard,
  isAuthPage,
  isProtectedDashboardPath,
  isValidUserRole,
} from '@/lib/routing';
import { getSupabaseConfig } from '@/lib/supabase/config';
import type { UserRole } from '@/types/auth';

function redirectWithCookies(request: NextRequest, response: NextResponse, destination: string) {
  const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
  response.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { url, anonKey } = getSupabaseConfig();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Always verify auth strictly via getUser() on the server/edge — never trust getSession()
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const needsRoleLookup = isProtectedDashboardPath(pathname) || isAuthPage(pathname);

  let role: UserRole | null = null;
  if (user && needsRoleLookup) {
    const { data: profile } = await supabase
      .from('users')
      .select('role')
      .eq('supabase_user_id', user.id)
      .maybeSingle();

    if (profile && isValidUserRole(profile.role)) {
      role = profile.role;
    }
  }

  const decision = evaluateRouteGuard({
    pathname,
    search: request.nextUrl.search,
    isAuthenticated: Boolean(user),
    role,
    returnToParam: request.nextUrl.searchParams.get('returnTo'),
  });

  if (decision.action === 'redirect' && decision.destination) {
    return redirectWithCookies(request, response, decision.destination);
  }

  return response;
}
