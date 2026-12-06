'use client';

import { FormEvent, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { apiClient } from '@/lib/api';
import { getCurrentSession, signInWithPassword, signOut } from '@/lib/auth';
import type { HealthResponse, PilotRequestItem } from '@/types/api';

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  const [email, setEmail] = useState('client@acme.dev');
  const [password, setPassword] = useState('PilotPulse123!');
  const [user, setUser] = useState<User | null>(null);
  const [pilots, setPilots] = useState<PilotRequestItem[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiClient
      .getHealth()
      .then(setHealth)
      .catch((err: Error) => setHealthError(err.message));

    getCurrentSession().then((session) => {
      if (session) {
        setUser(session.user);
        apiClient
          .listPilots(session.access_token)
          .then((res) => setPilots(res.data))
          .catch(() => void signOut());
      }
    });
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError(null);
    setLoading(true);

    try {
      const { session, user: signedInUser } = await signInWithPassword(email, password);
      setUser(signedInUser);

      const pilotsRes = await apiClient.listPilots(session.access_token);
      setPilots(pilotsRes.data);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await signOut();
    setUser(null);
    setPilots([]);
  }

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? 'User';
  const displayRole = (user?.app_metadata?.role as string | undefined) ?? 'AUTHENTICATED';

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <header className="mb-8 flex items-center justify-between border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">PilotPulse</h1>
          <p className="text-sm text-slate-600">
            On-Demand Talent &amp; Pilot Request Hub — Monorepo Status Shell
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            health?.status === 'ok'
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-rose-100 text-rose-800'
          }`}
        >
          {health?.status === 'ok' ? 'API Connected' : 'API Unreachable'}
        </span>
      </header>

      <section className="mb-8 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          API Health Check
        </h2>
        {health ? (
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Service</dt>
              <dd className="font-medium">{health.service}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="font-medium text-emerald-700">{health.status}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Database</dt>
              <dd className="font-medium">{health.database}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Checked</dt>
              <dd className="font-mono text-xs">{health.timestamp}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-rose-600">{healthError ?? 'Checking API health...'}</p>
        )}
      </section>

      {!user ? (
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-slate-900">
            Supabase Auth Login (signInWithPassword)
          </h2>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {authError && <p className="text-sm text-rose-600">{authError}</p>}
            <button
              type="submit"
              disabled={loading}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign in & Load Pilots'}
            </button>
          </form>
        </section>
      ) : (
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Pilot Requests (GET /api/pilots)
              </h2>
              <p className="text-sm text-slate-600">
                Signed in as <span className="font-medium">{displayName}</span> ({displayRole})
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>

          {pilots.length === 0 ? (
            <p className="text-sm text-slate-500">No pilot requests found for your scope.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {pilots.map((pilot) => (
                <li key={pilot.id} className="py-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium text-slate-900">{pilot.title}</h3>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {pilot.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{pilot.description}</p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
                    <span>Budget: {pilot.budgetHours}h</span>
                    <span>Skills: {pilot.requiredSkills.join(', ')}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
