import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<{ session: Session; user: User }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) {
    throw new Error(error?.message ?? 'Supabase authentication failed');
  }
  return { session: data.session, user: data.user };
}

export async function getCurrentSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
