#!/bin/sh
set -e

echo "[entrypoint] Ensuring demo data is seeded if database is empty..."
attempts=0
until npx tsx scripts/seed.ts; do
  attempts=$((attempts + 1))
  if [ "$attempts" -ge 5 ]; then
    echo "[entrypoint] Seed failed after $attempts attempts, exiting."
    exit 1
  fi
  echo "[entrypoint] Waiting for MongoDB... retry $attempts/5"
  sleep 2
done

echo "[entrypoint] Starting Next.js server..."
exec npm run start -- -H 0.0.0.0 -p 3000
