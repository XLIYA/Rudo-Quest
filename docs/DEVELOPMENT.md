# Developer guide

[Back to Rudo Quest](../README.md) · [Local setup](../README.md#run-locally) · [Project permissions](SECURITY.md#project-permissions)

## Tech Stack

| Layer              | Technology                                                                           |
| ------------------ | ------------------------------------------------------------------------------------ |
| Framework          | [Next.js](https://nextjs.org) 16 (App Router, Route Handlers, webpack builds)        |
| UI                 | React 19, Tailwind CSS 4, Radix UI primitives, lucide-react, Sonner                  |
| Client state       | TanStack Query (the only global state; no task/project/profile stores)               |
| Validation         | Zod (route-handler payload validation)                                               |
| Database           | PostgreSQL (Supabase) via [Drizzle ORM](https://orm.drizzle.team)                    |
| Identity           | Supabase Auth with HTTP-only SSR cookies                                             |
| Storage            | Private Supabase Storage for profile assets and task attachments (signed URLs)       |
| Rate limiting      | Upstash Redis (production), bounded local fallback (development)                     |
| Background jobs    | Supabase Cron + Supabase Vault-stored credentials                                    |
| Push               | Web Push with VAPID keys (`web-push`)                                                |
| Errors & telemetry | Sentry (optional), Vercel Analytics + Speed Insights                                 |
| PWA                | Serwist service worker and Next.js manifest (`src/app/sw.ts`, `src/app/manifest.ts`) |
| Testing            | Vitest (unit + coverage thresholds), Testing Library, Playwright (E2E)               |
| CI/CD              | GitHub Actions, Vercel                                                               |

## Project Structure

```
src/
├── app/
│   ├── (app)/            # Protected, authenticated routes (dashboard, weekly, projects, …)
│   ├── (auth)/           # Public auth routes (sign in / sign up)
│   ├── api/              # Route Handlers: activity, auth, cron, dashboard, github,
│   │                     # me, notifications, projects, push, tasks, users, webhooks
│   ├── offline/          # Neutral offline fallback route
│   ├── globals.css       # Tailwind 4 entry + design tokens
│   ├── layout.tsx        # Root layout (fonts, providers, nonce-based CSP)
│   ├── manifest.ts       # PWA manifest
│   └── sw.ts             # Serwist service worker source
├── components/           # Shared UI: layout (AppShell), ui primitives, shared widgets
├── db/
│   ├── migrations/       # Hand-authored SQL migrations (deployment source of truth)
│   ├── drizzle/          # Drizzle-generated snapshots (isolated, not deployed)
│   ├── schema/           # Drizzle runtime schema
│   └── seeds/            # Development seed script
├── features/             # Feature screens: auth, dashboard, notifications, profile,
│                         # projects, tasks, weekly
├── hooks/                # Reusable React hooks
├── lib/                  # Typed API client, env loading, validation schemas, utilities
├── server/
│   ├── policies/         # Project authorization policy
│   ├── repositories/     # Drizzle data access
│   ├── services/         # Business logic
│   └── observability/    # Structured logging
├── supabase/             # Supabase-specific helpers
└── proxy.ts              # Request proxy with CSP nonces, frame denial,
                          # and security headers
tests/
└── e2e/                  # Playwright specs (public, local-auth, authenticated, collaboration)
```

## Environment Variables

Variables with the `NEXT_PUBLIC_` prefix are public and bundled into client JavaScript. **Every other variable is server-only** and must never be exposed to the browser.

| Variable                                                                                                                                  | Scope       |         Required         | Purpose                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----------- | :----------------------: | ------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                                                                                                                     | Public      |            ✅            | Canonical app URL for this environment (no trailing slash)                                              |
| `NEXT_PUBLIC_SUPABASE_URL`                                                                                                                | Public      |            ✅            | Supabase project URL                                                                                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`                                                                                                    | Public      |            ✅            | Supabase publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY` is the legacy fallback)                       |
| `SUPABASE_SECRET_KEY`                                                                                                                     | Server-only |            ✅            | Supabase secret key (`SUPABASE_SERVICE_ROLE_KEY` is the legacy fallback). Bypasses RLS — never expose   |
| `DATABASE_URL`                                                                                                                            | Server-only |            ✅            | PostgreSQL connection string (pooled/serverless string recommended, SSL enabled)                        |
| `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET` | Server-only | GitHub integration only  | GitHub App credentials (see [docs/GITHUB_APP_SETUP.md](GITHUB_APP_SETUP.md))                            |
| `GITHUB_TOKEN_ENCRYPTION_KEY`                                                                                                             | Server-only | GitHub integration only  | Dedicated key for AES-256-GCM encryption of pending GitHub user tokens (rotate = re-link installations) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                                      | Mixed       |    Push notifications    | VAPID key pair + contact URI (`npx web-push generate-vapid-keys --json`)                                |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                                      | Server-only | Production rate limiting | Without them, rate-limited routes fail closed with `INTEGRATION_NOT_CONFIGURED`                         |
| `CRON_SECRET`                                                                                                                             | Server-only | Scheduled notifications  | Bearer token for `/api/cron/notifications`, stored in Supabase Vault                                    |
| `NEXT_PUBLIC_SENTRY_DSN`                                                                                                                  | Public      |         Optional         | Browser/server error reporting                                                                          |
| `SENTRY_AUTH_TOKEN`                                                                                                                       | Server-only |         Optional         | Source-map upload during production builds                                                              |
| `SEED_ADMIN_*`                                                                                                                            | Server-only |      Dev seed only       | Local seed account. Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD before seeding.                        |
| `E2E_EMAIL`, `E2E_PASSWORD`, `PLAYWRIGHT_BASE_URL`                                                                                        | Test        |       Optional E2E       | Authenticated Playwright flows / remote targets                                                         |

Full per-variable sourcing instructions, Vercel environment mapping, and safe secret-rotation procedures live in [docs/VERCEL_ENVIRONMENT.md](VERCEL_ENVIRONMENT.md).

## Available Scripts

| Script                      | What it does                                          |
| --------------------------- | ----------------------------------------------------- |
| `npm run dev`               | Start the dev server (`next dev`)                     |
| `npm run build`             | Production build (`next build --webpack`)             |
| `npm start`                 | Serve the production build                            |
| `npm run lint`              | ESLint across the repo                                |
| `npm run typecheck`         | `tsc --noEmit`                                        |
| `npm test`                  | Vitest unit suite                                     |
| `npm run test:coverage`     | Vitest with coverage thresholds                       |
| `npm run test:watch`        | Vitest in watch mode                                  |
| `npm run format`            | Prettier check (CI gate)                              |
| `npm run format:write`      | Prettier write                                        |
| `npm run db:generate`       | Generate Drizzle migration snapshots (authoring aid)  |
| `npm run db:migrate`        | Apply hand-authored migrations (`src/db/migrate.mjs`) |
| `npm run db:seed`           | Seed development data                                 |
| `npm run dev:setup`         | `db:migrate` + `db:seed`                              |
| `npm run db:configure-cron` | Store the cron URL + `CRON_SECRET` in Supabase Vault  |
| `npm run icons`             | Regenerate PWA, light/dark iOS, and transparent logos |
| `npm run prepare`           | Install Husky git hooks (lint-staged on pre-commit)   |

## Database & Migrations

- The **runtime schema** is `src/db/schema/index.ts` (Drizzle). It encodes application rules as database constraints: status/role/priority CHECKs, one-owner-per-project partial unique index, single pending invitation per user/project, task-completion consistency, personal-task ownership, and optimistic `version` increments.
- Hand-authored SQL in `src/db/migrations/` is the **deployment source of truth**. Drizzle-generated snapshots live separately in `src/db/drizzle/`.
- The migration runner (`src/db/migrate.mjs`) serializes deployments with a PostgreSQL **advisory lock** and **rejects checksum drift** — it will refuse to run if a previously applied migration was modified.
- Apply migrations manually per environment:

```bash
npm run db:migrate                                   # local
node --env-file=.env.production src/db/migrate.mjs   # against production
```

> Migrations are **not** applied automatically by CI or the hosting platform. Running them against the target database is an explicit deployment step.

## Testing

**Unit tests** (Vitest + Testing Library, jsdom):

```bash
npm test                 # full suite
npm run test:coverage    # with coverage thresholds enforced
```

**E2E tests** (Playwright). The config boots its own `next dev --webpack` server on port 3000 and reuses an existing one locally:

```bash
npx playwright test --project=chromium   # desktop Chromium (CI project)
npx playwright test --project=mobile     # mobile viewport (Pixel 7)
```

Public smoke tests run without credentials. For the collaboration, board, and media scenarios use an isolated local Supabase instance with development seed credentials. Tests that require a separate signed-in account read `E2E_EMAIL` and `E2E_PASSWORD`. Check the Playwright summary for skipped scenarios.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`:

**`quality` job**

1. `npm ci`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run test:coverage`
5. `npm run format` (Prettier check)
6. `npm run build`
7. `npm audit --omit=dev` checks runtime dependencies
8. `git diff --check` — whitespace/conflict-marker guard

**`browser` job**

1. `npm ci`
2. `npx playwright install --with-deps chromium`
3. `npx playwright test --project=chromium`

Pre-commit, Husky + lint-staged run `eslint --fix` and `prettier --write` on staged files.

## Deployment

Rudo Quest is designed for **Vercel + Supabase**:

1. Create the Supabase project and configure Auth URL/redirects; verify the private `profile-assets` and `task-attachments` buckets after migration.
2. Add environment variables in Vercel Project Settings (Production/Preview/Development separately — see [docs/VERCEL_ENVIRONMENT.md](VERCEL_ENVIRONMENT.md)).
3. Attach Upstash Redis (Vercel Marketplace integration or manual REST credentials).
4. Register the GitHub App if using the integration (callback + webhook URLs point at `/api/github/installations/callback` and `/api/webhooks/github`).
5. Generate VAPID keys and set `CRON_SECRET`.
6. Back up the database and rehearse migrations in staging. Apply pending migrations to the intended database **before** deploying a release that depends on them.

   ```bash
   node --env-file=.env.production src/db/migrate.mjs
   ```

7. Store cron credentials in Supabase Vault:

   ```bash
   node --env-file=.env.production scripts/configure-supabase-cron.mjs
   ```

8. Deploy (`vercel --prod` or via Git integration) and run the post-deployment verification checklist (401s on unauthenticated `/api/me` and cron, 200 with `CRON_SECRET`, full user-flow smoke test).

Use **separate Supabase projects** (and ideally a separate GitHub App) for Development/Preview/Production so preview deployments never share production data.
