#!/bin/sh
set -e

if [ "${RUN_PRISMA_DEPLOY:-false}" = "true" ]; then
  echo "[nakshi] Applying production database migrations..."
  bun run db:deploy
fi

exec "$@"
