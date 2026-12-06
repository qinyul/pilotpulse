import type { Session, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import type { RegistrableRole } from '@/types/auth';

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<{ session: Session; user: User }> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    throw new Error(error?.message ?? 'Invalid email or password');
  }
  return { session: data.session, user: data.user };
}

export async function signUpWithPassword(params: {
  fullName: string;
  email: string;
  password: string;
  role: RegistrableRole;
  emailRedirectTo: string;
}): Promise<{ user: User | null; session: Session | null }> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      emailRedirectTo: params.emailRedirectTo,
      data: {
        full_name: params.fullName,
        role: params.role,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return { user: data.user, session: data.session };
}

export async function requestPasswordReset(email: string, redirectTo: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePassword(password: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    throw new Error(error.message);
  }
}

export async function getCurrentSession(): Promise<Session | null> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signOut(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
}
