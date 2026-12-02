#!/bin/sh
set -e

echo "[api] Running Prisma migrations..."
npx prisma migrate deploy

echo "[api] Running Prisma seed..."
npx tsx prisma/seed.ts

echo "[api] Starting PilotPulse API server..."
exec node dist/server.js
