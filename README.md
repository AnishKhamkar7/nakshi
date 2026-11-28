# Nakshi Monorepo

A Bun and Turborepo workspace with two Next.js apps:

- `apps/web`: public, static website on port `3000`
- `apps/internal`: authenticated internal app on port `3001`, using Better Auth and PostgreSQL
- `packages/auth`: shared Better Auth configuration and Prisma database client
- `packages/eslint-config`: shared ESLint configuration

## Run locally

1. Install [Bun](https://bun.sh/) and Docker.
2. Copy `apps/internal/.env.example` to `apps/internal/.env` and add your Google OAuth credentials.
3. Install dependencies and start PostgreSQL:

   ```sh
   bun install
   docker compose up -d
   ```

4. Generate Prisma and apply the migrations:

   ```sh
   bun run db:generate
   bun run db:deploy
   ```

5. Start both Next.js apps:

   ```sh
   bun run dev
   ```

The public website is at `http://localhost:3000`; the internal app is at `http://localhost:3001`. Register `http://localhost:3001/api/auth/callback/google` as the Google OAuth redirect URI.

Run one app at a time with `bun run dev:web` or `bun run dev:internal`.
