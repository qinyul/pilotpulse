# PilotPulse

Monorepo boilerplate for **PilotPulse** — an On-Demand Talent & Pilot Request Hub combining **TypeScript (Next.js + Node.js/Express + Prisma)** and **Python (Django 5 + Django REST Framework)** over a shared **PostgreSQL 16** database.

## Architecture Overview

```text
pilotpulse/
├── apps/
│   ├── web/                  # Next.js (App Router) + TypeScript + Tailwind CSS (:3000)
│   └── api/                  # Node.js + Express + TypeScript + Prisma (:4000)
├── packages/
│   └── shared/               # Shared YAML constants (constants.yaml) + typed TS loader
├── services/
│   └── matching/             # Python 3.12 + Django 5 + DRF (:8000)
├── docker-compose.yml        # Postgres 16 + api + matching + web
├── .env.example              # Shared environment template
└── .github/workflows/ci.yml  # Lint, typecheck, and unit tests
```

### Shared Constants (`packages/shared/constants.yaml`)

`packages/shared/constants.yaml` is the cross-service single source of truth for:
- **Roles:** `ROLES` (`ADMIN`, `CLIENT`, `TALENT`) and `REGISTRABLE_ROLES` (`CLIENT`, `TALENT`)
- **Frontend Routes:** `FRONTEND_ROUTES` (public auth routes, protected dashboard routes, and `role_dashboard_map`)
- **Backend API Endpoints:** `API_ENDPOINTS` (`/health`, `/api/pilots`, `/api/pilots/:id`, `/api/users/me`, `/api/matching/rank`)

TypeScript apps (`apps/web`, `apps/api`) consume `@pilotpulse/shared` (generated from `constants.yaml` via `cd packages/shared && npm run generate`), while Python/Go services can read `packages/shared/constants.yaml` directly via `yaml.safe_load`. Base URLs, origins, and secrets remain in environment variables centralized once per app (`src/lib/config.ts`, `src/lib/supabase/config.ts`, `src/config/env.ts`).

To enable the `pre-push` hook that blocks pushes when `constants.yaml` is out of sync with `generated/`:
```bash
git config core.hooksPath .githooks
```

### Key Architectural Decisions

1. **Single Database, Single Migration Owner:** `apps/api` (Prisma ORM) owns all PostgreSQL schema migrations (`apps/api/prisma/migrations`). `services/matching` (Django) reads the same tables using `managed = False` models to eliminate migration conflicts.
2. **Auth & RBAC:** `apps/api` issues JWT access tokens (`bcryptjs` password hashing) and enforces role checks (`CLIENT`, `TALENT`, `ADMIN`) plus organization scoping on pilot queries to prevent IDOR.
3. **Internal Service Security:** `services/matching` protects `/internal/pilots/*` endpoints with `X-Service-Key` or Supabase Bearer JWT verification (`audience="authenticated"`).
4. **Structured Logging & Safe Projections:** `apps/api` uses Pino with sensitive field redaction (`password`, `authorization`, `token`) and explicit Prisma `select` projections so `passwordHash` is never returned.

## Security & Defense-in-Depth RBAC Architecture

PilotPulse enforces role-based access control and multi-tenant isolation across **two independent layers** so the API remains portable and secure even if the database is migrated away from Supabase or RLS is bypassed:

1. **Layer 1 — Application Layer (Primary Guard in `apps/api`):**
   - `authenticate` verifies Supabase JWTs via `supabase.auth.getUser(token)` and hydrates `req.user` (`sub`, `supabaseUserId`, `role`, `organizationId`) from `public.users`.
   - `requirePermission(permission)` dynamically resolves caller permissions from `public.role_permissions` (with short-lived TTL caching and global `system.admin_all` override) and returns explicit `403 FORBIDDEN` responses.
   - Route handlers apply explicit tenant (`organizationId`) and role/status scoping (e.g., `CLIENT` scoped strictly to their own `organizationId`; `TALENT` restricted to `CURATING`/`ACTIVE_PILOT` reads and blocked from creating pilots).

2. **Layer 2 — Database Layer (PostgreSQL RLS Backstop):**
   - User-initiated Prisma queries run inside `withUserRls(supabaseUserId, fn)` (`apps/api/src/lib/prisma.ts`), which executes `SELECT set_config('request.jwt.claims', '{"sub":"...","role":"authenticated"}', true)` and `SET LOCAL ROLE authenticated` inside a single `prisma.$transaction`. Because both settings are transaction-local, caller identity never leaks across pooled connections.
   - `authenticated` holds table-level `SELECT, INSERT, UPDATE, DELETE` grants on domain tables and `SELECT`-only on `public.role_permissions`, ensuring `SET LOCAL ROLE authenticated` reaches RLS policies instead of failing at table ACLs.
   - `errorHandler` maps PostgreSQL `SQLSTATE 42501` (RLS policy violation or anti-escalation trigger) to HTTP `403 Forbidden` and Prisma `P2025` (missing or RLS-hidden record) to HTTP `404 Not Found`.

3. **Dynamic Permissions Matrix (`public.role_permissions`):**
   - Permissions for `ADMIN`, `CLIENT`, and `TALENT` are stored in one normalized table (`public.role_permissions`) and consumed by both `requirePermission(...)` in Express and `private.has_permission(text)` in PostgreSQL RLS policies.

4. **Anti-Escalation Trigger (`private.prevent_user_privilege_escalation()`):**
   - Runs as `SECURITY INVOKER` on `public.users` to prevent non-admin callers from mutating their own `role`, `organization_id`, or `supabase_user_id`, raising `SQLSTATE 42501` which `apps/api` maps cleanly to HTTP `403`.

### Database RLS Policies & Integrity Triggers (Onboarding Guide)

All user-initiated Prisma queries run inside `withUserRls(supabaseUserId, fn)`, which sets `request.jwt.claims` and `SET LOCAL ROLE authenticated` for the current transaction. If a query unexpectedly returns **0 rows** or throws **`403 Forbidden` (`SQLSTATE 42501`)**, check the active database policies and triggers below before debugging application code.

#### Active Row-Level Security (RLS) Policies

| Table | Policy Name | Operation | Who Can Access (`authenticated`) |
| :--- | :--- | :--- | :--- |
| `public.users` | `users_select_policy` | `SELECT` | Own row (`supabase_user_id = (select auth.uid())`) or `ADMIN` (`system.admin_all`). |
| `public.users` | `users_update_policy` | `UPDATE` | Own row or `ADMIN`. Protected fields blocked by trigger below. |
| `public.milestones` | `milestones_select_policy` | `SELECT` | `ADMIN`, or callers with `milestones.read` who belong to the milestone's `org_id` (`CLIENT`) **or** match `assigned_talent_id` (`TALENT`). |
| `public.milestones` | `milestones_insert_policy` | `INSERT` | `ADMIN` only. |
| `public.milestones` | `milestones_update_policy` | `UPDATE` | `ADMIN`, assigned `TALENT` (`milestones.update`), or own-org `CLIENT` (`milestones.review`). |
| `public.milestones` | `milestones_delete_policy` | `DELETE` | `ADMIN` only. |
| `public.milestone_activity_logs` | `milestone_activity_logs_select_policy` | `SELECT` | `ADMIN`, or callers with `milestones.read` scoped to own `org_id` or assigned milestone. |
| `public.milestone_activity_logs` | `milestone_activity_logs_insert_policy` | `INSERT` | `ADMIN`, assigned `TALENT` (`milestones.update`, allowed `entry_type`: `WORKFLOW`, `BILLABLE`, `NON_BILLABLE`, `OVER_CAP_PENDING`), or own-org `CLIENT` (`milestones.review`, strictly `entry_type = 'WORKFLOW'` only). `actor_id` must match caller's `public.users.id`. *(Append-only: `UPDATE`/`DELETE` revoked for `authenticated`.)* |
| `public.audit_logs` | `audit_logs_select_policy` | `SELECT` | `ADMIN` (`system.admin_all`) only. |
| `public.audit_logs` | `audit_logs_insert_policy` | `INSERT` | Any `authenticated` caller where `actor_id = (select private.current_user_id())` (prevents actor spoofing). *(Append-only: `UPDATE`/`DELETE`/`TRUNCATE` revoked for `anon` and `authenticated`.)* |

#### Active Anti-Escalation & Integrity Triggers (`SECURITY INVOKER`)

| Table | Trigger / Function | Enforced Rule (Non-Admins) |
| :--- | :--- | :--- |
| `public.users` | `trg_prevent_user_privilege_escalation` | Blocks `UPDATE` to `role`, `organization_id`, or `supabase_user_id` (`SQLSTATE 42501` → HTTP `403`). |
| `public.milestones` | `trg_prevent_milestone_field_escalation` | Blocks unauthorized column mutations (`org_id`, `pilot_id`, `assigned_talent_id`, `estimated_hours`, `title`, `due_date`), blocks `CLIENT` reviewers from mutating `logged_hours`, `non_billable_hours`, or `deliverable_url`, and blocks `TALENT` hour mutations on `APPROVED` milestones (`SQLSTATE 42501` → HTTP `403`). |
| `public.milestones` | `trg_enforce_pilot_billable_hours_cap` (`SECURITY DEFINER`) | Fast-paths `0h INSERT` and non-increasing `logged_hours UPDATE` without locking; otherwise locks parent `pilot_requests` (`FOR UPDATE`) and ensures `SUM(milestones.logged_hours) <= pilot_requests.hours_cap` across all sibling milestones (`SQLSTATE 23514` → HTTP `400`). |
| `public.pilot_requests` | `trg_prevent_pilot_hours_cap_underflow` (`SECURITY DEFINER`) | Blocks lowering `pilot_requests.hours_cap` below `SUM(milestones.logged_hours)` (`SQLSTATE 23514` → HTTP `400`), with an O(1) fast path when `hours_cap` is unchanged or increased. |
| `public.audit_logs` | `trg_prevent_audit_log_mutation` | Unconditionally blocks all `UPDATE` and `DELETE` operations on `public.audit_logs` for every role (`SQLSTATE 42501` → HTTP `403`), enforcing a strict append-only audit ledger. |

#### Quick RLS Debugging Tips
1. **Empty array `[]` or Prisma `P2025` (`404`) when the row exists in Studio/DB:** RLS `SELECT` policies silently filter out unauthorized rows rather than throwing an error. Verify the caller's `users.supabase_user_id`, `users.organization_id`, `milestones.assigned_talent_id`, and `public.role_permissions` grants.
2. **HTTP `403` / `SQLSTATE 42501` on `INSERT` or `UPDATE`:** Either a policy `WITH CHECK` failed or an anti-escalation trigger rejected a protected column mutation. Check the PostgreSQL exception message in API logs.
3. **Simulate a user locally in `psql`:**
   ```sql
   BEGIN;
   SELECT set_config('request.jwt.claims', '{"sub":"<supabase_user_uuid>","role":"authenticated"}', true);
   SET LOCAL ROLE authenticated;
   SELECT * FROM public.milestones;
   ROLLBACK;
   ```

## Next.js `@supabase/ssr` Auth & Role-Protected Middleware (`apps/web`)

`apps/web` uses `@supabase/ssr` for cookie-backed authentication across Server Components, Route Handlers, and Edge Middleware:

- **Required Environment Variables:** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Client Split (`apps/web/src/lib/supabase/`):**
  - `client.ts` (`createBrowserClient`) for Client Components.
  - `server.ts` (`createServerClient` with `next/headers` cookies) for Server Components and Route Handlers.
  - `middleware.ts` (`updateSession`) for refreshing auth cookies on every request and validating sessions strictly via `supabase.auth.getUser()`.
- **Auth Callback (`GET /auth/callback`):** Exchanges PKCE `code` (`exchangeCodeForSession`) or verifies email `token_hash` + `type` (`verifyOtp`), sanitizes `next`/`returnTo` against open redirects, routes recovery links to `/reset-password`, and falls back to `/login?error=auth_callback_failed`.
- **Auth UI & Role Portals:**
  - Public auth routes: `/login`, `/register`, `/forgot-password`, `/reset-password`.
  - Role-protected dashboards: `/dashboard/client` (`CLIENT`), `/dashboard/talent` (`TALENT`), and `/dashboard/admin` (`ADMIN`). Unauthenticated visitors are redirected to `/login?returnTo=...`, and authenticated users visiting another role's portal are redirected to their own role dashboard.
- **Client Pilot Intake & Live Calculator (`PP-109`):**
  - `/dashboard/client` renders `PilotIntakeForm` backed by React Hook Form + `zodResolver(PilotIntakeSchema)` from `@pilotpulse/shared` and a pure live budget/hours calculator (`apps/web/src/lib/pilot-calculator.ts`) computing weekly hours, effective hourly rate, weekly USD burn, and actionable threshold warnings.
- **Admin Pilot Curation Workbench (`PP-115`):**
  - `/dashboard/admin` is double-protected by Edge Middleware (`src/lib/supabase/middleware.ts`) and a Server Component layout guard (`src/app/dashboard/admin/layout.tsx` using `requireRoleSession(ROLES.ADMIN)`).
  - Encapsulated in `apps/web/src/features/admin-curation/`, it displays `CURATING` pilots sorted by 48-hour SLA urgency (`NEXT_PUBLIC_MATCHING_API_URL`), loads top 5 weighted talent recommendations, and supports one-click talent assignment (`POST /api/pilots/:id/assign` transitioning `CURATING` → `ACTIVE_PILOT`).

## Quick Start (Docker)

```bash
cp .env.example .env
docker compose up --build
```

This starts PostgreSQL 16, runs Prisma migrations + seed automatically, and brings up:
- **Web:** `http://localhost:3000`
- **Core API:** `http://localhost:4000/health`
- **Matching Service:** `http://localhost:8000/internal/health`

## Seed Credentials

All seeded accounts share the development password: `PilotPulse123!`

| Role | Email | Notes |
| --- | --- | --- |
| `ADMIN` | `admin@pilotpulse.dev` | Full platform visibility |
| `CLIENT` | `client@acme.dev` | Scoped to **Acme Ventures** (`2` seeded `CURATING` pilots) |
| `TALENT` | `talent1@pilotpulse.dev` | TypeScript, Next.js, Node.js, PostgreSQL, Docker |
| `TALENT` | `talent2@pilotpulse.dev` | Python, Django, PostgreSQL, Data Pipelines, Docker |

## API Map

### Core API (`apps/api` — `:4000`)
- `GET /health` — Service & database connectivity check
- `GET /api/pilots` — List pilot requests (organization-scoped for `CLIENT`)
- `POST /api/pilots` — Create a pilot request (`CLIENT` / `ADMIN` with org). Validates payload against `PilotIntakeSchema` from `@pilotpulse/shared`, strictly initializes `status: 'DRAFT'` (`curationDeadlineAt: null`), auto-populates `organizationId` & `createdById` from `req.user`, writes a `PILOT_CREATED` `audit_logs` record inside `withUserRls(...)`, and emits a `pilot.created` event to Redis (`REDIS_URL`, stream `PILOT_EVENTS_STREAM` default `pilotpulse:events` + Pub/Sub channel `pilot.created`) after commit.
- `PATCH /api/pilots/:id/status` — Transition a pilot request through the strict Pilot Lifecycle Finite State Machine (`CLIENT` own-org / `ADMIN`; `TALENT` forbidden):
  - **Allowed Transitions:** `DRAFT → CURATING | CANCELLED`, `CURATING → ACTIVE_PILOT | CANCELLED`, `ACTIVE_PILOT → COMPLETED | CANCELLED` (`COMPLETED` and `CANCELLED` are terminal).
  - **Guards & SLA Policy:** Illegal skips/reversals return `400 INVALID_STATUS_TRANSITION`; `CURATING → ACTIVE_PILOT` requires at least 1 confirmed `pilot_assignments` record (`400 MISSING_TALENT_ASSIGNMENT`) and remains permitted even when `curationDeadlineAt` is `BREACHED`; `DRAFT → CURATING` sets `curationDeadlineAt = now + 48h` UTC; concurrent updates return `409 CONCURRENT_STATUS_MODIFICATION`; all transitions persist `PILOT_STATUS_CHANGED` to `audit_logs` atomically inside `withUserRls(...)`.

### Matching Service (`services/matching` — `:8000`, FastAPI + `asyncpg`)
- **Read-Only Replica Pool:** Connects to `DATABASE_REPLICA_URL` (falling back to `DATABASE_URL`) using SQLAlchemy 2.0 async + `asyncpg` with `default_transaction_read_only = "on"` enforced at the PostgreSQL session level.
- **OpenAPI Docs:** Interactive Swagger UI live at `http://localhost:8000/docs` with HTTP Bearer JWT authorization.
- **Endpoints:**
  - `GET /health` & `GET /internal/health` — Async replica `SELECT 1` healthcheck (`503` when degraded)
  - `GET /api/matching/pilots/{pilot_id}` — Read-only pilot specification lookup (`ADMIN` JWT)
  - `GET /api/matching/talents` — Paginated read-only talent pool lookup (`ADMIN` JWT)
  - `GET /api/matching/pilot/{pilot_id}/recommendations` — Returns top 5 talent candidates ranked by deterministic weighted affinity score (**50%** skill match, **20%** hourly rate vs. budget, **20%** availability window, **10%** past pilot rating with neutral cold-start baseline) (`ADMIN` JWT)
  - `GET /api/pilots/{pilot_id}/sla` — 48-hour curation SLA countdown timer backed by Redis TTL cache (`REDIS_URL`, key `pilotpulse:sla:{pilot_id}`) with automatic PostgreSQL read-replica fallback (`ON_TRACK` > 12h, `APPROACHING_BREACH` <= 12h, `BREACHED` == 0s, or `NOT_STARTED`/`COMPLETED`/`CANCELLED` for non-`CURATING` pilots) (`ADMIN` JWT)
- **Automated SLA Breach Warning Worker (`PP-114`):**
  - `APScheduler` (`AsyncIOScheduler`) polls open `CURATING` pilots every `15` minutes (`SLA_ALERT_POLL_INTERVAL_MINUTES`, gated by `SLA_ALERT_WORKER_ENABLED`), dispatching idempotent **24h**, **12h**, and **2h** warnings to Slack (`SLACK_WEBHOOK_URL`) and Ops email via Resend (`RESEND_API_KEY`, `OPS_ALERT_EMAIL`, `RESEND_FROM_EMAIL`), deduplicated via Redis (`pilotpulse:sla:alert:{pilot_id}:{threshold}h`, 72h TTL) with `audit_logs` fallback and `SLA_BREACH_WARNING` audit persistence.

## Running Tests & Checks Locally

```bash
# Core API
cd apps/api && npm install && npx prisma generate && npm run typecheck && npm test

# Matching Service
cd services/matching && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && ruff check . && pytest

# Web App
cd apps/web && npm install && npm run typecheck && npm run lint
```
