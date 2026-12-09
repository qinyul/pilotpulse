import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { FRONTEND_ROUTES } from "@pilotpulse/shared";
import {
  getRoleDashboardPath,
  isValidUserRole,
  sanitizeReturnTo,
} from "@/lib/routing";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "recovery",
  "signup",
  "email",
]);

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const nextParam = searchParams.get("next") ?? searchParams.get("returnTo");

  const supabase = await createServerSupabaseClient();
  let authSucceeded = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authSucceeded = !error;
  } else if (
    tokenHash &&
    typeParam &&
    ALLOWED_OTP_TYPES.has(typeParam as EmailOtpType)
  ) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: typeParam as EmailOtpType,
    });
    authSucceeded = !error;
  }

  if (!authSucceeded) {
    return NextResponse.redirect(
      new URL(
        `${FRONTEND_ROUTES.public.login}?error=auth_callback_failed`,
        origin,
      ),
    );
  }

  if (typeParam === "recovery") {
    return NextResponse.redirect(
      new URL(FRONTEND_ROUTES.public.reset_password, origin),
    );
  }

  if (nextParam) {
    const safeNext = sanitizeReturnTo(
      nextParam,
      FRONTEND_ROUTES.protected.dashboard_root,
    );
    return NextResponse.redirect(new URL(safeNext, origin));
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("supabase_user_id", user.id)
      .maybeSingle();

    if (profile && isValidUserRole(profile.role)) {
      return NextResponse.redirect(
        new URL(getRoleDashboardPath(profile.role), origin),
      );
    }
  }

  return NextResponse.redirect(
    new URL(FRONTEND_ROUTES.protected.dashboard_root, origin),
  );
}
