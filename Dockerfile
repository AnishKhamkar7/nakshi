# syntax=docker/dockerfile:1

FROM oven/bun:1.3.13-slim AS bun-bin

FROM node:22-bookworm-slim AS base
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun
RUN ln -sf /usr/local/bin/bun /usr/local/bin/bunx

# Install workspace dependencies
FROM base AS deps
COPY package.json bun.lock turbo.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/internal/package.json ./apps/internal/package.json
COPY packages/auth/package.json ./packages/auth/package.json
COPY packages/eslint-config/package.json ./packages/eslint-config/package.json

RUN bun install --frozen-lockfile

# Development target (used with bind mounts in docker-compose.yml)
FROM deps AS dev
ENV NODE_ENV=development
ENV NEXT_TELEMETRY_DISABLED=1

COPY docker/dev-entrypoint.sh /usr/local/bin/dev-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/dev-entrypoint.sh && chmod +x /usr/local/bin/dev-entrypoint.sh

ENTRYPOINT ["/usr/local/bin/dev-entrypoint.sh"]
CMD ["bun", "run", "dev"]

# Production build stage
FROM deps AS builder
ENV NEXT_TELEMETRY_DISABLED=1
# Build-time placeholders so Next.js route collection succeeds without runtime secrets
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV BETTER_AUTH_URL=http://localhost:3001
ENV BETTER_AUTH_SECRET=build-time-placeholder-secret-change-at-runtime
ENV GOOGLE_CLIENT_ID=build-placeholder
ENV GOOGLE_CLIENT_SECRET=build-placeholder

COPY . .
RUN bun run db:generate
RUN bun run build

# Production static website (apps/web)
FROM nginx:1.27-alpine AS web-prod
COPY --from=builder /app/apps/web/out /usr/share/nginx/html
EXPOSE 80

# Production internal inventory app (apps/internal)
FROM base AS internal-prod
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder /app/package.json /app/bun.lock /app/turbo.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/internal ./apps/internal

COPY docker/prod-entrypoint.sh /usr/local/bin/prod-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/prod-entrypoint.sh && chmod +x /usr/local/bin/prod-entrypoint.sh \
  && mkdir -p /app/apps/internal/uploads/inventory

WORKDIR /app
EXPOSE 3001
ENTRYPOINT ["/usr/local/bin/prod-entrypoint.sh"]
CMD ["bun", "run", "--cwd", "apps/internal", "start"]
