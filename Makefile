.PHONY: help test test-web test-api pentest pentest-supabase supabase-start supabase-stop check shared-generate shared-check

help:
	@echo "PilotPulse Makefile targets:"
	@echo "  make test             - Run unit & pentest suites for apps/web and apps/api"
	@echo "  make test-web         - Run Vitest suite in apps/web"
	@echo "  make test-api         - Run Vitest suite in apps/api"
	@echo "  make pentest          - Run mocked security/pentest suites in apps/web and apps/api"
	@echo "  make pentest-supabase - Start local Supabase, apply Prisma migrations, and run live RLS/auth pentests"
	@echo "  make supabase-start   - Start local Supabase Docker stack"
	@echo "  make supabase-stop    - Stop local Supabase Docker stack"
	@echo "  make check            - Run shared constants check, typecheck, lint, and tests"
	@echo "  make shared-generate  - Regenerate packages/shared outputs from constants.yaml"
	@echo "  make shared-check     - Validate packages/shared outputs match constants.yaml"

test: test-web test-api

test-web:
	cd apps/web && npm test

test-api:
	cd apps/api && npm test

pentest:
	cd apps/web && npm test
	cd apps/api && npm test -- tests/pentest.rbac-idor.test.ts

supabase-start:
	cd apps/web && npm run supabase:start:lean

supabase-stop:
	cd apps/web && npm run supabase:stop:lean

pentest-supabase:
	cd apps/web && npm run supabase:start:lean
	@trap 'cd /Users/barqifuady/Documents/GitHub/pilotpulse/apps/web && npm run supabase:stop:lean' EXIT; \
	  eval "$$(npx supabase status -o env)" && \
	  cd apps/api && \
	  DATABASE_URL="$$DB_URL" npx prisma migrate deploy && \
	  RUN_SUPABASE_PENTEST=true \
	  SUPABASE_URL="$$API_URL" \
	  SUPABASE_ANON_KEY="$$ANON_KEY" \
	  SUPABASE_SERVICE_ROLE_KEY="$$SERVICE_ROLE_KEY" \
	  npm run test:pentest

shared-generate:
	cd packages/shared && npm run generate

shared-check:
	cd packages/shared && npm run check

check: shared-check
	cd apps/web && npm run typecheck && npm run lint && npm test
	cd apps/api && npm run typecheck && npm run lint && npm test
