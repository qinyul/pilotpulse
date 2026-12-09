import { SignOutButton } from '@/components/SignOutButton';
import type { DashboardShellProps } from '@/types/auth';

export function DashboardShell({
  title,
  subtitle,
  email,
  role,
  fullName,
  children,
}: DashboardShellProps) {
  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
              {role}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right text-sm">
            {fullName && <p className="font-medium text-slate-900">{fullName}</p>}
            <p className="text-slate-600">{email}</p>
          </div>
          <SignOutButton />
        </div>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Authenticated Workspace Shell
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Your session is verified via <code className="rounded bg-slate-100 px-1 py-0.5">@supabase/ssr</code>{' '}
          HTTP-only cookies and protected by role-based middleware.
        </p>
      </section>

      {children && <div className="mt-8">{children}</div>}
    </main>
  );
}
