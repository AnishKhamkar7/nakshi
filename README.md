# Nakshi Monorepo

A Bun and Turborepo workspace with two Next.js apps:

- `apps/web`: public, static website on port `3000`
- `apps/internal`: authenticated internal inventory app on port `3001`, using Better Auth, Prisma, and PostgreSQL
- `packages/auth`: shared Better Auth configuration and Prisma database client
- `packages/eslint-config`: shared ESLint configuration

## Run with Docker (recommended for dev & deployment)

1. Copy `.env.example` to `.env` and add your Google OAuth credentials (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) plus a random `BETTER_AUTH_SECRET`.
2. Start PostgreSQL, `web` (`3000`), and `internal` (`3001`) in development mode (with hot reload + automatic Prisma generation & migrations):

   ```sh
   docker compose up -d --build
   ```

   - Public website: `http://localhost:3000`
   - Internal inventory app: `http://localhost:3001`
   - Register `http://localhost:3001/api/auth/callback/google` as the Google OAuth redirect URI.

3. View logs or stop containers:

   ```sh
   docker compose logs -f internal
   docker compose down
   ```

4. Production / deployment build (`nginx` static site for `web`, production Next.js server for `internal`, persistent volumes for PostgreSQL and uploaded inventory photos):

   ```sh
   docker compose -f docker-compose.prod.yml up -d --build
   ```

## Run locally without Docker app containers

1. Install [Bun](https://bun.sh/) and Docker.
2. Copy `apps/internal/.env.example` to `apps/internal/.env` and add your Google OAuth credentials.
3. Install dependencies and start PostgreSQL:

   ```sh
   bun install
   docker compose up -d postgres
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

Run one app at a time with `bun run dev:web` or `bun run dev:internal`.
