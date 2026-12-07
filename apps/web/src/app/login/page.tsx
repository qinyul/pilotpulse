'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FRONTEND_ROUTES } from '@pilotpulse/shared';
import { signInWithPassword } from '@/lib/auth';
import { sanitizeReturnTo } from '@/lib/routing';

const QUERY_ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed:
    'Authentication link could not be verified or has expired. Please sign in or request a new link.',
  profile_not_provisioned:
    'Your account is not linked to a PilotPulse profile yet. Please contact support.',
};

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnToParam = searchParams.get('returnTo');
  const queryErrorCode = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const queryErrorMessage = queryErrorCode
    ? (QUERY_ERROR_MESSAGES[queryErrorCode] ?? 'Authentication failed.')
    : null;
  const displayError = error ?? queryErrorMessage;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await signInWithPassword(email, password);
      const destination = returnToParam
        ? sanitizeReturnTo(returnToParam, FRONTEND_ROUTES.protected.dashboard_root)
        : FRONTEND_ROUTES.protected.dashboard_root;
      router.push(destination);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to PilotPulse</h1>
          <p className="mt-1 text-sm text-slate-600">
            Access your client, talent, or admin workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <Link
                href={FRONTEND_ROUTES.public.forgot_password}
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          {displayError && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
            >
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Don&apos;t have an account?{' '}
          <Link href={FRONTEND_ROUTES.public.register} className="font-medium text-slate-900 hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-6 py-12 text-sm text-slate-500">Loading...</main>}>
      <LoginForm />
    </Suspense>
  );
}
