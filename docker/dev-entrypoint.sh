#!/bin/sh
set -e

if [ "${RUN_PRISMA_SYNC:-false}" = "true" ]; then
  echo "[nakshi] Generating Prisma client..."
  bun run db:generate

  echo "[nakshi] Applying database migrations..."
  bun run db:deploy
fi

exec "$@"
